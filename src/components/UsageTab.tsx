import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Flame,
  Gauge,
  RefreshCw,
  Zap,
} from 'lucide-react';
import {
  AccountProfile,
  AccountUsageSnapshot,
  AggregatedUsageReport,
  SupportedLanguage,
} from '../types';
import { t } from '../i18n';

interface UsageTabProps {
  profiles: AccountProfile[];
  snapshots: AccountUsageSnapshot[];
  lang: SupportedLanguage;
  onRefreshLimits: () => Promise<void>;
  onFetchTokenDetails: (accountFilter: string) => Promise<AggregatedUsageReport>;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalMins = Math.floor(diff / 60_000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  return `${hours}h ${mins}m`;
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const UsageTab: React.FC<UsageTabProps> = ({
  profiles,
  snapshots,
  lang,
  onRefreshLimits,
  onFetchTokenDetails,
}) => {
  const [subView, setSubView] = useState<'limits' | 'tokens'>('limits');
  const [selectedTokenAccount, setSelectedTokenAccount] = useState<string>('all');
  const [tokenReport, setTokenReport] = useState<AggregatedUsageReport | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Per-minute live countdown update
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (subView === 'tokens') {
      void onFetchTokenDetails(selectedTokenAccount).then(setTokenReport);
    }
  }, [subView, selectedTokenAccount, onFetchTokenDetails]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefreshLimits();
      if (subView === 'tokens') {
        const rep = await onFetchTokenDetails(selectedTokenAccount);
        setTokenReport(rep);
      }
    } finally {
      setIsRefreshing(false);
      setNowMs(Date.now());
    }
  };

  const snapMap = new Map(snapshots.map((s) => [s.accountId, s]));
  const alertAccounts = profiles.filter((p) => {
    const s = snapMap.get(p.id);
    return (
      s &&
      (s.alert80Triggered ||
        s.alert95Triggered ||
        s.fiveHour.projectedDepletionBeforeReset ||
        s.weekly.projectedDepletionBeforeReset)
    );
  });

  const dayLabels = ['6d ago', '5d ago', '4d ago', '3d ago', '2d ago', 'Yesterday', 'Today'];
  const maxHeatTokens =
    tokenReport?.heatmap.reduce((acc, cell) => Math.max(acc, cell.tokens), 1) || 1;

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Refresh Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 rounded-xl border border-[#1D373D] bg-[#112226] p-1">
          <button
            onClick={() => setSubView('limits')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              subView === 'limits'
                ? 'bg-[#2DD4BF] text-[#081214]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            {t(lang, 'limitsLeftTitle')}
          </button>

          <button
            onClick={() => setSubView('tokens')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              subView === 'tokens'
                ? 'bg-[#2DD4BF] text-[#081214]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            {t(lang, 'tokenDetailsTitle')}
          </button>
        </div>

        <button
          onClick={handleManualRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1D373D] bg-[#112226] px-3.5 py-2 text-xs font-medium text-[#2DD4BF] transition hover:border-[#2DD4BF]/50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          {t(lang, 'refreshLimits')}
        </button>
      </div>

      {/* Warning Banners for 80% / 95% / Pace Depletion */}
      {alertAccounts.length > 0 && (
        <div className="space-y-2">
          {alertAccounts.map((acc) => {
            const s = snapMap.get(acc.id)!;
            const critical = s.alert95Triggered;
            return (
              <div
                key={acc.id}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
                  critical
                    ? 'border-red-500/50 bg-red-950/35 text-red-200'
                    : 'border-[#D97706]/50 bg-[#D97706]/15 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
                  <span>
                    <strong>{acc.name}</strong> ({acc.email}):{' '}
                    {critical
                      ? 'Critical 95%+ quota threshold reached.'
                      : s.alert80Triggered
                        ? '80%+ usage threshold reached.'
                        : 'Usage velocity is projected to deplete quota before reset.'}
                  </span>
                </div>
                <span className="font-mono text-[11px]">
                  5h: {s.fiveHour.leftPercent}% left · Weekly: {s.weekly.leftPercent}% left
                </span>
              </div>
            );
          })}
        </div>
      )}

      {subView === 'limits' ? (
        <>
          <p className="text-xs text-slate-400">
            Read directly from each profile’s own authenticated Claude session (sent only to Claude) · {t(lang, 'paceMarkerNote')}
          </p>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {profiles.map((profile) => {
              const snap = snapMap.get(profile.id);
              const updatedDate = snap ? new Date(snap.updatedAtMs) : new Date(nowMs);
              const hhmm = updatedDate.toTimeString().slice(0, 5);

              const fiveUsed = snap?.fiveHour.usedPercent ?? 0;
              const fiveLeft = snap?.fiveHour.leftPercent ?? 100;
              const fivePace = snap?.fiveHour.expectedPacePercent ?? 35;

              const weekUsed = snap?.weekly.usedPercent ?? 0;
              const weekLeft = snap?.weekly.leftPercent ?? 100;
              const weekPace = snap?.weekly.expectedPacePercent ?? 45;

              return (
                <div
                  key={profile.id}
                  className="rounded-xl border border-[#1D373D] bg-[#112226] p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-[#1D373D]/70 pb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#081214]"
                        style={{ backgroundColor: profile.color }}
                      >
                        {profile.badge}
                      </div>
                      <div>
                        <h3 className="font-semibold text-white">{profile.name}</h3>
                        <p className="text-xs text-slate-400">{profile.email}</p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        snap?.status === 'Live'
                          ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                          : 'bg-[#0B1619] text-slate-300'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
                      {snap?.status === 'Live' ? 'Live' : `Updated ${hhmm}`}
                    </span>
                  </div>

                  {/* 5-hour limit bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{t(lang, 'fiveHourLimit')}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#2DD4BF]">
                          {fiveLeft}% {t(lang, 'leftLabel')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {snap ? formatCountdown(snap.fiveHour.resetAtMs, nowMs) : '3h 20m'}
                        </span>
                      </div>
                    </div>

                    <div className="relative h-3 w-full overflow-visible rounded-full bg-[#0B1619]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${fiveUsed}%`,
                          backgroundColor: fiveUsed >= 80 ? '#D97706' : '#2DD4BF',
                        }}
                      />
                      {/* Vertical tick mark showing even usage pace */}
                      <div
                        className="absolute -top-1 h-5 w-0.5 bg-white shadow"
                        style={{ left: `${fivePace}%` }}
                        title={`Even pace marker: ${fivePace}%`}
                      />
                    </div>
                  </div>

                  {/* Weekly limit bar */}
                  <div className="mt-5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{t(lang, 'weeklyLimit')}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#2DD4BF]">
                          {weekLeft}% {t(lang, 'leftLabel')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {snap ? formatCountdown(snap.weekly.resetAtMs, nowMs) : '3d 14h'}
                        </span>
                      </div>
                    </div>

                    <div className="relative h-3 w-full overflow-visible rounded-full bg-[#0B1619]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${weekUsed}%`,
                          backgroundColor: weekUsed >= 80 ? '#D97706' : '#2DD4BF',
                        }}
                      />
                      {/* Vertical tick mark showing even usage pace */}
                      <div
                        className="absolute -top-1 h-5 w-0.5 bg-white shadow"
                        style={{ left: `${weekPace}%` }}
                        title={`Even pace marker: ${weekPace}%`}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* Token Details Sub-View */
        <div className="space-y-6">
          {/* Account Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedTokenAccount('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedTokenAccount === 'all'
                  ? 'bg-[#2DD4BF] text-[#081214]'
                  : 'border border-[#1D373D] bg-[#112226] text-slate-300 hover:text-white'
              }`}
            >
              All ({profiles.length} accounts)
            </button>
            {profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedTokenAccount(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  selectedTokenAccount === p.id
                    ? 'bg-[#2DD4BF] text-[#081214]'
                    : 'border border-[#1D373D] bg-[#112226] text-slate-300 hover:text-white'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                {p.email}
              </button>
            ))}
          </div>

          {/* 3 KPI Cards: Today, Last 7 days, Current 5-hour block */}
          {tokenReport && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  { label: t(lang, 'todayKpi'), data: tokenReport.today },
                  { label: t(lang, 'last7DaysKpi'), data: tokenReport.last_7_days },
                  { label: t(lang, 'currentBlockKpi'), data: tokenReport.current_5h_block },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-[#1D373D] bg-[#112226] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400">{card.label}</span>
                      <span className="rounded bg-[#0B1619] px-2 py-0.5 font-mono text-xs font-semibold text-[#D97706]">
                        ~${card.data.api_cost_usd.toFixed(2)} API eq.
                      </span>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-white">
                      {formatNumber(card.data.total_tokens)}{' '}
                      <span className="text-xs font-normal text-slate-400">tokens</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#1D373D]/70 pt-2.5 text-[11px] text-slate-300">
                      <div>Input: {formatNumber(card.data.input_tokens)}</div>
                      <div>Output: {formatNumber(card.data.output_tokens)}</div>
                      <div>Cache write: {formatNumber(card.data.cache_write_tokens)}</div>
                      <div>Cache read: {formatNumber(card.data.cache_read_tokens)}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Activity by hour · last 7 days Heatmap */}
              <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#2DD4BF]" />
                    <h3 className="text-sm font-semibold text-white">{t(lang, 'heatmapTitle')}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Claude Desktop usage counted on this PC (00:00 – 23:00)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <div className="min-w-[680px] space-y-1.5">
                    {Array.from({ length: 7 }, (_, dayIdx) => {
                      const rowCells = tokenReport.heatmap.filter((c) => c.day_index === dayIdx);
                      const dailySum = tokenReport.daily_totals[dayIdx] || 0;

                      return (
                        <div key={dayIdx} className="flex items-center gap-2">
                          <span className="w-16 shrink-0 text-[11px] text-slate-400">
                            {dayLabels[dayIdx]}
                          </span>
                          <div className="grid flex-1 grid-cols-24 gap-1" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
                            {Array.from({ length: 24 }, (_, hr) => {
                              const cell = rowCells.find((c) => c.hour === hr);
                              const tokens = cell?.tokens || 0;
                              const intensity = tokens === 0 ? 0 : Math.max(0.2, tokens / maxHeatTokens);
                              return (
                                <div
                                  key={hr}
                                  title={`${dayLabels[dayIdx]} ${String(hr).padStart(2, '0')}:00 — ${tokens.toLocaleString()} tokens`}
                                  className="h-4 rounded-sm border border-[#1D373D]/50 transition"
                                  style={{
                                    backgroundColor:
                                      tokens === 0
                                        ? '#0B1619'
                                        : `rgba(45, 212, 191, ${intensity.toFixed(2)})`,
                                  }}
                                />
                              );
                            })}
                          </div>
                          <span className="w-16 shrink-0 text-right font-mono text-[11px] text-slate-300">
                            {formatNumber(dailySum)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* By model · 7 days Breakdown */}
              <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Zap className="h-4 w-4 text-[#D97706]" />
                  <h3 className="text-sm font-semibold text-white">{t(lang, 'byModelTitle')}</h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#1D373D] text-slate-400">
                        <th className="py-2 font-medium">Model</th>
                        <th className="py-2 text-right font-medium">Total Tokens</th>
                        <th className="py-2 text-right font-medium">Input</th>
                        <th className="py-2 text-right font-medium">Output</th>
                        <th className="py-2 text-right font-medium">Cache Write</th>
                        <th className="py-2 text-right font-medium">Cache Read</th>
                        <th className="py-2 text-right font-medium">API Eq. Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D373D]/60">
                      {tokenReport.by_model.map((m) => (
                        <tr key={m.model} className="hover:bg-[#162C31]/50">
                          <td className="py-2.5 font-mono font-medium text-[#2DD4BF]">{m.model}</td>
                          <td className="py-2.5 text-right font-semibold text-white">
                            {m.total_tokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right text-slate-300">
                            {m.input_tokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right text-slate-300">
                            {m.output_tokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right text-slate-300">
                            {m.cache_write_tokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right text-slate-300">
                            {m.cache_read_tokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#D97706]">
                            ${m.api_cost_usd.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
