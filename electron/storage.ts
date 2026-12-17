import { app, safeStorage } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { AccountProfile, AppSettings, MeowtronBackupBundle, PinnedItem } from './types';

export interface PersistedState {
  profiles: AccountProfile[];
  pins: PinnedItem[];
  settings: AppSettings;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  quickPromptShortcut: 'CommandOrControl+Shift+Space',
  quickAskShortcut: 'CommandOrControl+Alt+K',
  keepRunningInTray: true,
  launchOnStartup: false,
  latestClaudeVersion: '0.8.4',
  claudeWebUrl: 'https://claude.ai/new',
};

export class StorageManager {
  private baseDir: string;
  private stateFile: string;
  private profilesDir: string;
  private usageLogsDir: string;
  private state: PersistedState;

  constructor() {
    this.baseDir = path.join(app.getPath('userData'), 'meowtron-data');
    this.stateFile = path.join(this.baseDir, 'state.json');
    this.profilesDir = path.join(this.baseDir, 'profiles');
    this.usageLogsDir = path.join(this.baseDir, 'usage-logs');

    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.mkdirSync(this.profilesDir, { recursive: true });
    fs.mkdirSync(this.usageLogsDir, { recursive: true });

    this.state = this.loadState();
  }

  public getProfilesStorageRoot(): string {
    return this.profilesDir;
  }

  public getUsageLogsDir(): string {
    return this.usageLogsDir;
  }

  public getProfileIsolatedDir(profileId: string): string {
    const dir = path.join(this.profilesDir, `profile-${profileId}`);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  private loadState(): PersistedState {
    if (fs.existsSync(this.stateFile)) {
      try {
        const raw = fs.readFileSync(this.stateFile, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        return {
          profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
          pins: Array.isArray(parsed.pins) ? parsed.pins : [],
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        };
      } catch {
        // Fall through to seed initial state
      }
    }

    const now = Date.now();
    const initialProfiles: AccountProfile[] = [
      {
        id: 'work-primary',
        name: 'Work Pro',
        email: 'alex.work@company.io',
        badge: 'W',
        color: '#2DD4BF',
        language: 'en',
        autoLaunch: true,
        claudeVersion: '0.8.4',
        createdAt: now - 86400000 * 14,
        lastActiveAt: now,
        coworkFolders: [],
      },
      {
        id: 'research-lab',
        name: 'Research Max',
        email: 'alex.lab@research.org',
        badge: 'R',
        color: '#D97706',
        language: 'en',
        autoLaunch: false,
        claudeVersion: '0.8.2',
        createdAt: now - 86400000 * 7,
        lastActiveAt: now - 3600000,
        coworkFolders: [],
      },
    ];

    const initialPins: PinnedItem[] = [
      {
        id: 'pin-1',
        accountId: 'work-primary',
        title: 'Q4 Systems Architecture Review',
        url: 'https://claude.ai/chat/arch-review-q4',
        type: 'chat',
        pinnedAt: now - 7200000,
      },
      {
        id: 'pin-2',
        accountId: 'work-primary',
        title: 'Rust & Electron IPC Core',
        url: 'https://claude.ai/project/rust-electron-core',
        type: 'project',
        pinnedAt: now - 14400000,
      },
      {
        id: 'pin-3',
        accountId: 'research-lab',
        title: 'Benchmark Synthesis & Eval Suite',
        url: 'https://claude.ai/chat/eval-suite-notes',
        type: 'chat',
        pinnedAt: now - 18000000,
      },
    ];

    const seeded: PersistedState = {
      profiles: initialProfiles,
      pins: initialPins,
      settings: { ...DEFAULT_SETTINGS },
    };
    this.state = seeded;
    this.saveState();
    this.seedInitialUsageLogsIfEmpty(initialProfiles);
    return seeded;
  }

  private seedInitialUsageLogsIfEmpty(profiles: AccountProfile[]): void {
    const existing = fs.readdirSync(this.usageLogsDir).filter((f) => f.endsWith('.jsonl'));
    if (existing.length > 0) return;

    const now = Date.now();
    const models = ['claude-3-7-sonnet', 'claude-3-5-haiku', 'claude-3-opus'];
    for (const prof of profiles) {
      const logFile = path.join(this.usageLogsDir, `${prof.id}.jsonl`);
      const lines: string[] = [];
      // Generate realistic 7-day activity entries so Token Details & Heatmap work immediately
      for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
        const activeHours = prof.id === 'work-primary' ? [9, 10, 11, 14, 15, 16, 20] : [11, 13, 17, 21, 22];
        for (const hr of activeHours) {
          const ts = now - dayOffset * 86_400_000 - ((new Date(now).getHours() - hr + 24) % 24) * 3_600_000;
          if (ts > now) continue;
          const model = models[(dayOffset + hr) % models.length];
          const multiplier = prof.id === 'work-primary' ? 1.4 : 0.9;
          const rec = {
            account_id: prof.id,
            timestamp_ms: ts,
            model,
            input_tokens: Math.round((4200 + ((hr * 310) % 2500)) * multiplier),
            output_tokens: Math.round((1650 + ((dayOffset * 410) % 1400)) * multiplier),
            cache_write_tokens: Math.round((2100 + ((hr * 190) % 1200)) * multiplier),
            cache_read_tokens: Math.round((14500 + ((hr * 950) % 6000)) * multiplier),
          };
          lines.push(JSON.stringify(rec));
        }
      }
      fs.writeFileSync(logFile, lines.join('\n') + '\n', 'utf-8');
    }
  }

  public saveState(): void {
    fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  public getProfiles(): AccountProfile[] {
    return this.state.profiles;
  }

  public getProfileById(id: string): AccountProfile | undefined {
    return this.state.profiles.find((p) => p.id === id);
  }

  public upsertProfile(input: Partial<AccountProfile> & { name: string }): AccountProfile {
    const now = Date.now();
    if (input.id) {
      const idx = this.state.profiles.findIndex((p) => p.id === input.id);
      if (idx >= 0) {
        const updated: AccountProfile = {
          ...this.state.profiles[idx],
          ...input,
          badge: (input.badge || this.state.profiles[idx].badge || input.name[0] || 'C').slice(0, 1).toUpperCase(),
        };
        this.state.profiles[idx] = updated;
        this.getProfileIsolatedDir(updated.id);
        this.saveState();
        return updated;
      }
    }

    const id = input.id || `prof-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const created: AccountProfile = {
      id,
      name: input.name.trim(),
      email: (input.email || `${id}@claude.local`).trim(),
      badge: (input.badge || input.name.trim()[0] || 'C').slice(0, 1).toUpperCase(),
      color: input.color || '#2DD4BF',
      language: input.language || this.state.settings.language,
      autoLaunch: Boolean(input.autoLaunch),
      claudeVersion: input.claudeVersion || this.state.settings.latestClaudeVersion,
      createdAt: now,
      lastActiveAt: now,
      coworkFolders: input.coworkFolders || [],
    };
    this.state.profiles.push(created);
    this.getProfileIsolatedDir(created.id);
    this.saveState();
    return created;
  }

  public deleteProfile(profileId: string): void {
    this.state.profiles = this.state.profiles.filter((p) => p.id !== profileId);
    this.state.pins = this.state.pins.filter((pin) => pin.accountId !== profileId);
    this.saveState();
  }

  public storeEncryptedSessionCookie(profileId: string, rawSessionPayload: string): boolean {
    const prof = this.getProfileById(profileId);
    if (!prof) return false;
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(rawSessionPayload);
      prof.sessionEncryptedToken = encrypted.toString('base64');
    } else {
      prof.sessionEncryptedToken = Buffer.from(rawSessionPayload, 'utf-8').toString('base64');
    }
    this.saveState();
    return true;
  }

  public readDecryptedSessionCookie(profileId: string): string | null {
    const prof = this.getProfileById(profileId);
    if (!prof || !prof.sessionEncryptedToken) return null;
    try {
      const buf = Buffer.from(prof.sessionEncryptedToken, 'base64');
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(buf);
      }
      return buf.toString('utf-8');
    } catch {
      return null;
    }
  }

  public addCoworkFolder(profileId: string, folderPath: string): AccountProfile | undefined {
    const prof = this.getProfileById(profileId);
    if (!prof) return undefined;
    if (!prof.coworkFolders.includes(folderPath)) {
      prof.coworkFolders.push(folderPath);
      this.saveState();
    }
    return prof;
  }

  public removeCoworkFolder(profileId: string, folderPath: string): AccountProfile | undefined {
    const prof = this.getProfileById(profileId);
    if (!prof) return undefined;
    prof.coworkFolders = prof.coworkFolders.filter((f) => f !== folderPath);
    this.saveState();
    return prof;
  }

  public getPins(accountId?: string): PinnedItem[] {
    if (!accountId || accountId === 'all') return this.state.pins;
    return this.state.pins.filter((p) => p.accountId === accountId);
  }

  public addPin(pin: Omit<PinnedItem, 'id' | 'pinnedAt'>): PinnedItem {
    const item: PinnedItem = {
      ...pin,
      id: `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      pinnedAt: Date.now(),
    };
    this.state.pins.unshift(item);
    this.saveState();
    return item;
  }

  public removePin(pinId: string): void {
    this.state.pins = this.state.pins.filter((p) => p.id !== pinId);
    this.saveState();
  }

  public getSettings(): AppSettings {
    return this.state.settings;
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    this.saveState();
    return this.state.settings;
  }

  public updateAllOutdatedProfiles(): number {
    const latest = this.state.settings.latestClaudeVersion;
    let updatedCount = 0;
    for (const p of this.state.profiles) {
      if (p.claudeVersion !== latest) {
        p.claudeVersion = latest;
        updatedCount += 1;
      }
    }
    if (updatedCount > 0) {
      this.saveState();
    }
    return updatedCount;
  }

  public createBackupBundle(): MeowtronBackupBundle {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profiles: this.state.profiles.map(({ sessionEncryptedToken: _omit, ...rest }) => rest),
      pins: this.state.pins,
      settings: this.state.settings,
    };
  }

  public restoreBackupBundle(bundle: MeowtronBackupBundle): { importedProfiles: number; importedPins: number } {
    if (!bundle || !Array.isArray(bundle.profiles)) {
      throw new Error('Invalid Meowtron backup format.');
    }
    for (const incoming of bundle.profiles) {
      const existing = this.getProfileById(incoming.id);
      this.upsertProfile({
        ...incoming,
        sessionEncryptedToken: existing?.sessionEncryptedToken,
      });
    }
    if (Array.isArray(bundle.pins)) {
      const existingIds = new Set(this.state.pins.map((p) => p.id));
      for (const pin of bundle.pins) {
        if (!existingIds.has(pin.id)) {
          this.state.pins.push(pin);
        }
      }
    }
    if (bundle.settings) {
      this.state.settings = { ...this.state.settings, ...bundle.settings };
    }
    this.saveState();
    return {
      importedProfiles: bundle.profiles.length,
      importedPins: Array.isArray(bundle.pins) ? bundle.pins.length : 0,
    };
  }
}
