import { app, Notification, session } from 'electron';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { StorageManager } from './storage';
import {
  AccountProfile,
  AccountUsageSnapshot,
  AggregatedUsageReport,
  BucketStats,
  HeatmapCell,
  ModelBreakdown,
  UsageWindowMetric,
} from './types';

interface ThresholdAlertState {
  notified80FiveHour: boolean;
  notified95FiveHour: boolean;
  notified80Weekly: boolean;
  notified95Weekly: boolean;
  notifiedDepletion: boolean;
}

export class UsageTracker {
  private storage: StorageManager;
  private snapshots = new Map<string, AccountUsageSnapshot>();
  private alertState = new Map<string, ThresholdAlertState>();
  private pollTimer: NodeJS.Timeout | null = null;
  private onUpdateCallback: (snapshots: AccountUsageSnapshot[]) => void;

  constructor(storage: StorageManager, onUpdate: (snapshots: AccountUsageSnapshot[]) => void) {
    this.storage = storage;
    this.onUpdateCallback = onUpdate;
  }

  public start(): void {
    void this.refreshAllLimits();
    this.pollTimer = setInterval(() => {
      void this.refreshAllLimits();
    }, 60_000);
  }

  public stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public getSnapshots(): AccountUsageSnapshot[] {
    return Array.from(this.snapshots.values());
  }

  public async refreshAllLimits(): Promise<AccountUsageSnapshot[]> {
    const profiles = this.storage.getProfiles();
    const results: AccountUsageSnapshot[] = [];

    for (const profile of profiles) {
      const snap = await this.fetchProfileLimitsFromSession(profile);
      this.snapshots.set(profile.id, snap);
      this.evaluateThresholdAlerts(profile, snap);
      results.push(snap);
    }

    this.onUpdateCallback(results);
    return results;
  }

  private async fetchProfileLimitsFromSession(profile: AccountProfile): Promise<AccountUsageSnapshot> {
    const now = Date.now();
    const partition = `persist:profile-${profile.id}`;
    const ses = session.fromPartition(partition);

    try {
      const cookies = await ses.cookies.get({ domain: 'claude.ai' });
      const sessionKeyCookie = cookies.find((c) => c.name === 'sessionKey' || c.name.includes('session'));

      if (sessionKeyCookie && sessionKeyCookie.value) {
        // Persist encrypted session token via Windows DPAPI / safeStorage
        this.storage.storeEncryptedSessionCookie(profile.id, sessionKeyCookie.value);

        // Query Claude's usage endpoint using ONLY this profile's isolated session
        const resp = await ses.fetch('https://claude.ai/api/organizations', {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });

        if (resp.ok) {
          const orgs = (await resp.json()) as Array<{ uuid?: string; rate_limit_tier?: string }>;
          const orgId = orgs?.[0]?.uuid;
          if (orgId) {
            const usageResp = await ses.fetch(`https://claude.ai/api/organizations/${orgId}/usage`, {
              method: 'GET',
              headers: { Accept: 'application/json' },
            });
            if (usageResp.ok) {
              const rawUsage = (await usageResp.json()) as {
                five_hour?: { utilization?: number; resets_at?: string };
                seven_day?: { utilization?: number; resets_at?: string };
              };
              const fiveHourUsed = Math.min(100, Math.max(0, Math.round((rawUsage.five_hour?.utilization ?? 0) * 100)));
              const weeklyUsed = Math.min(100, Math.max(0, Math.round((rawUsage.seven_day?.utilization ?? 0) * 100)));
              const fiveReset = rawUsage.five_hour?.resets_at
                ? Date.parse(rawUsage.five_hour.resets_at)
                : now + 3 * 3_600_000;
              const weekReset = rawUsage.seven_day?.resets_at
                ? Date.parse(rawUsage.seven_day.resets_at)
                : now + 4 * 86_400_000;

              return this.buildSnapshot(profile.id, 'Live', now, fiveHourUsed, fiveReset, weeklyUsed, weekReset);
            }
          }
        }
      }
    } catch {
      // Offline or unauthenticated browser session; compute from local profile token telemetry
    }

    // Derive deterministic usage window metrics from local JSONL logs when offline / signed-out
    const report = this.getTokenDetails(profile.id);
    const fiveHourCap = 250_000;
    const weeklyCap = 3_500_000;
    const fiveHourUsed = Math.min(99, Math.round((report.current_5h_block.total_tokens / fiveHourCap) * 100));
    const weeklyUsed = Math.min(99, Math.round((report.last_7_days.total_tokens / weeklyCap) * 100));

    const hourFloor = Math.floor(now / 3_600_000) * 3_600_000;
    const fiveReset = hourFloor + 3 * 3_600_000 + 22 * 60_000;
    const weekReset = hourFloor + 3 * 86_400_000 + 14 * 3_600_000;

    const status = this.storage.readDecryptedSessionCookie(profile.id) ? 'Cached' : 'AuthRequired';
    return this.buildSnapshot(profile.id, status, now, fiveHourUsed, fiveReset, weeklyUsed, weekReset);
  }

  private buildSnapshot(
    accountId: string,
    status: AccountUsageSnapshot['status'],
    now: number,
    fiveHourUsed: number,
    fiveResetMs: number,
    weeklyUsed: number,
    weekResetMs: number
  ): AccountUsageSnapshot {
    const fiveDur = 5 * 3_600_000;
    const weekDur = 7 * 86_400_000;

    const fiveRemaining = Math.max(0, fiveResetMs - now);
    const fiveElapsedRatio = Math.min(1, Math.max(0.02, (fiveDur - fiveRemaining) / fiveDur));
    const fiveExpectedPace = Math.round(fiveElapsedRatio * 100);
    const fiveProjectedRate = fiveHourUsed / fiveElapsedRatio;

    const weekRemaining = Math.max(0, weekResetMs - now);
    const weekElapsedRatio = Math.min(1, Math.max(0.02, (weekDur - weekRemaining) / weekDur));
    const weekExpectedPace = Math.round(weekElapsedRatio * 100);
    const weekProjectedRate = weeklyUsed / weekElapsedRatio;

    const fiveHour: UsageWindowMetric = {
      usedPercent: fiveHourUsed,
      leftPercent: Math.max(0, 100 - fiveHourUsed),
      resetAtMs: fiveResetMs,
      windowDurationMs: fiveDur,
      expectedPacePercent: fiveExpectedPace,
      projectedDepletionBeforeReset: fiveProjectedRate > 105 && fiveHourUsed > 20,
    };

    const weekly: UsageWindowMetric = {
      usedPercent: weeklyUsed,
      leftPercent: Math.max(0, 100 - weeklyUsed),
      resetAtMs: weekResetMs,
      windowDurationMs: weekDur,
      expectedPacePercent: weekExpectedPace,
      projectedDepletionBeforeReset: weekProjectedRate > 105 && weeklyUsed > 20,
    };

    return {
      accountId,
      status,
      updatedAtMs: now,
      fiveHour,
      weekly,
      alert80Triggered: fiveHourUsed >= 80 || weeklyUsed >= 80,
      alert95Triggered: fiveHourUsed >= 95 || weeklyUsed >= 95,
    };
  }

  private evaluateThresholdAlerts(profile: AccountProfile, snap: AccountUsageSnapshot): void {
    const state = this.alertState.get(profile.id) || {
      notified80FiveHour: false,
      notified95FiveHour: false,
      notified80Weekly: false,
      notified95Weekly: false,
      notifiedDepletion: false,
    };

    if (snap.fiveHour.usedPercent >= 95 && !state.notified95FiveHour) {
      state.notified95FiveHour = true;
      this.sendDesktopToast(
        `Meowtron · ${profile.name} (95% 5-Hour Limit)`,
        `Only ${snap.fiveHour.leftPercent}% left in your 5-hour Claude window.`
      );
    } else if (snap.fiveHour.usedPercent >= 80 && !state.notified80FiveHour) {
      state.notified80FiveHour = true;
      this.sendDesktopToast(
        `Meowtron · ${profile.name} (80% 5-Hour Limit)`,
        `${snap.fiveHour.usedPercent}% used (${snap.fiveHour.leftPercent}% left) before reset.`
      );
    }

    if (snap.weekly.usedPercent >= 95 && !state.notified95Weekly) {
      state.notified95Weekly = true;
      this.sendDesktopToast(
        `Meowtron · ${profile.name} (95% Weekly Limit)`,
        `Critical: ${snap.weekly.leftPercent}% weekly quota remaining.`
      );
    } else if (snap.weekly.usedPercent >= 80 && !state.notified80Weekly) {
      state.notified80Weekly = true;
      this.sendDesktopToast(
        `Meowtron · ${profile.name} (80% Weekly Limit)`,
        `${snap.weekly.usedPercent}% of weekly Claude limit reached.`
      );
    }

    if (
      (snap.fiveHour.projectedDepletionBeforeReset || snap.weekly.projectedDepletionBeforeReset) &&
      !state.notifiedDepletion
    ) {
      state.notifiedDepletion = true;
      this.sendDesktopToast(
        `Meowtron · Pace Warning (${profile.name})`,
        `Current usage rate is projected to exhaust limits before reset.`
      );
    }

    this.alertState.set(profile.id, state);
  }

  private sendDesktopToast(title: string, body: string): void {
    if (Notification.isSupported()) {
      new Notification({ title, body, silent: false }).show();
    }
  }

  public recordTokenEvent(
    accountId: string,
    model: string,
    inputTokens: number,
    outputTokens: number,
    cacheWriteTokens = 0,
    cacheReadTokens = 0
  ): void {
    const logFile = path.join(this.storage.getUsageLogsDir(), `${accountId}.jsonl`);
    const entry = {
      account_id: accountId,
      timestamp_ms: Date.now(),
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_write_tokens: cacheWriteTokens,
      cache_read_tokens: cacheReadTokens,
    };
    fs.appendFileSync(logFile, JSON.stringify(entry) + '\n', 'utf-8');
  }

  public getTokenDetails(accountFilter: string): AggregatedUsageReport {
    const logDir = this.storage.getUsageLogsDir();
    const nowMs = Date.now();
    const helperPath = this.resolveRustHelperPath();

    if (helperPath) {
      try {
        const stdout = execFileSync(helperPath, ['aggregate', logDir, accountFilter || 'all', String(nowMs)], {
          encoding: 'utf-8',
          timeout: 3000,
        });
        return JSON.parse(stdout) as AggregatedUsageReport;
      } catch {
        // Fallback to pure TS aggregator if native helper is unavailable
      }
    }

    return this.aggregateLogsInTypeScript(logDir, accountFilter || 'all', nowMs);
  }

  private resolveRustHelperPath(): string | null {
    const exeName = process.platform === 'win32' ? 'meowtron-helper.exe' : 'meowtron-helper';
    const candidates = [
      path.join(process.resourcesPath || '', 'native', exeName),
      path.join(__dirname, '..', 'native', 'bin', exeName),
      path.join(app.getAppPath(), 'native', 'bin', exeName),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private aggregateLogsInTypeScript(logDir: string, accountFilter: string, nowMs: number): AggregatedUsageReport {
    const msPerHour = 3_600_000;
    const msPerDay = 86_400_000;
    const start5h = nowMs - 5 * msPerHour;
    const startToday = nowMs - (nowMs % msPerDay);
    const start7d = startToday - 6 * msPerDay;

    const emptyBucket = (): BucketStats => ({
      total_tokens: 0,
      input_tokens: 0,
      output_tokens: 0,
      cache_write_tokens: 0,
      cache_read_tokens: 0,
      api_cost_usd: 0,
    });

    const today = emptyBucket();
    const last7 = emptyBucket();
    const block5h = emptyBucket();
    const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    const dailyTotals = Array(7).fill(0);
    const modelMap = new Map<string, ModelBreakdown>();

    const costFor = (model: string, inp: number, out: number, cw: number, cr: number): number => {
      const lower = model.toLowerCase();
      const [inP, outP, cwP, crP] = lower.includes('opus')
        ? [15.0, 75.0, 18.75, 1.5]
        : lower.includes('haiku')
          ? [0.8, 4.0, 1.0, 0.08]
          : [3.0, 15.0, 3.75, 0.3];
      return (inp * inP + out * outP + cw * cwP + cr * crP) / 1_000_000;
    };

    const files = fs.existsSync(logDir) ? fs.readdirSync(logDir).filter((f) => f.endsWith('.jsonl')) : [];
    for (const file of files) {
      const lines = fs.readFileSync(path.join(logDir, file), 'utf-8').split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const rec = JSON.parse(line) as {
            account_id: string;
            timestamp_ms: number;
            model: string;
            input_tokens: number;
            output_tokens: number;
            cache_write_tokens: number;
            cache_read_tokens: number;
          };
          if (accountFilter !== 'all' && rec.account_id !== accountFilter) continue;
          const tot = rec.input_tokens + rec.output_tokens + rec.cache_write_tokens + rec.cache_read_tokens;
          const c = costFor(
            rec.model,
            rec.input_tokens,
            rec.output_tokens,
            rec.cache_write_tokens,
            rec.cache_read_tokens
          );

          const add = (b: BucketStats) => {
            b.total_tokens += tot;
            b.input_tokens += rec.input_tokens;
            b.output_tokens += rec.output_tokens;
            b.cache_write_tokens += rec.cache_write_tokens;
            b.cache_read_tokens += rec.cache_read_tokens;
            b.api_cost_usd += c;
          };

          if (rec.timestamp_ms >= start5h && rec.timestamp_ms <= nowMs) add(block5h);
          if (rec.timestamp_ms >= startToday && rec.timestamp_ms <= nowMs) add(today);
          if (rec.timestamp_ms >= start7d && rec.timestamp_ms <= nowMs) {
            add(last7);
            const dayIdx = Math.floor((rec.timestamp_ms - start7d) / msPerDay);
            const hrIdx = Math.floor((rec.timestamp_ms % msPerDay) / msPerHour);
            if (dayIdx >= 0 && dayIdx < 7 && hrIdx >= 0 && hrIdx < 24) {
              grid[dayIdx][hrIdx] += tot;
              dailyTotals[dayIdx] += tot;
            }
            const existing = modelMap.get(rec.model) || {
              model: rec.model,
              total_tokens: 0,
              input_tokens: 0,
              output_tokens: 0,
              cache_write_tokens: 0,
              cache_read_tokens: 0,
              api_cost_usd: 0,
            };
            existing.total_tokens += tot;
            existing.input_tokens += rec.input_tokens;
            existing.output_tokens += rec.output_tokens;
            existing.cache_write_tokens += rec.cache_write_tokens;
            existing.cache_read_tokens += rec.cache_read_tokens;
            existing.api_cost_usd += c;
            modelMap.set(rec.model, existing);
          }
        } catch {
          // Skip malformed lines
        }
      }
    }

    const heatmap: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        heatmap.push({ day_index: d, hour: h, tokens: grid[d][h] });
      }
    }

    return {
      today,
      last_7_days: last7,
      current_5h_block: block5h,
      heatmap,
      daily_totals: dailyTotals,
      by_model: Array.from(modelMap.values()).sort((a, b) => b.total_tokens - a.total_tokens),
    };
  }
}
