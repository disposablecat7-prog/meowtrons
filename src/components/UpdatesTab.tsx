import React, { useState } from 'react';
import { ArrowUpCircle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { AccountProfile, AppSettings, SupportedLanguage } from '../types';
import { t } from '../i18n';

interface UpdatesTabProps {
  profiles: AccountProfile[];
  settings: AppSettings;
  lang: SupportedLanguage;
  onUpdateAllProfiles: () => Promise<{ updatedCount: number; profiles: AccountProfile[] }>;
}

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  profiles,
  settings,
  lang,
  onUpdateAllProfiles,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);

  const outdatedProfiles = profiles.filter((p) => p.claudeVersion !== settings.latestClaudeVersion);

  const handleConfirmUpdateAll = async () => {
    const res = await onUpdateAllProfiles();
    setConfirmOpen(false);
    setLastResult(`Updated ${res.updatedCount} profile(s) to Claude Desktop v${settings.latestClaudeVersion}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">{t(lang, 'updatesTitle')}</h2>
            {outdatedProfiles.length > 0 && (
              <span className="rounded-full bg-[#D97706] px-2.5 py-0.5 text-xs font-bold text-[#081214]">
                {outdatedProfiles.length} outdated
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Latest Claude Desktop runtime target:{' '}
            <span className="font-mono font-semibold text-[#2DD4BF]">
              v{settings.latestClaudeVersion}
            </span>
          </p>
        </div>

        <button
          disabled={outdatedProfiles.length === 0}
          onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2DD4BF] px-4 py-2 text-xs font-semibold text-[#081214] transition hover:bg-[#2DD4BF]/90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowUpCircle className="h-4 w-4" />
          {t(lang, 'updateAllBtn')} ({outdatedProfiles.length})
        </button>
      </div>

      {lastResult && (
        <div className="flex items-center gap-2 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-4 py-3 text-xs text-[#2DD4BF]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{lastResult}</span>
        </div>
      )}

      {/* Confirmation Prompt before applying Update All */}
      {confirmOpen && (
        <div className="rounded-xl border border-[#D97706]/60 bg-[#D97706]/15 p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-white">
                Confirm Profile Runtime & Partition Upgrade
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Upgrade {outdatedProfiles.length} profile partition(s) to Claude Desktop{' '}
                <span className="font-mono text-[#2DD4BF]">v{settings.latestClaudeVersion}</span>?
                All signed-in sessions, cookies, and Cowork folder grants remain intact.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={handleConfirmUpdateAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2DD4BF] px-3.5 py-1.5 text-xs font-semibold text-[#081214]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Confirm & Update All
                </button>
                <button
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-lg border border-[#1D373D] bg-[#0B1619] px-3.5 py-1.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Per-Account Version Matrix */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {profiles.map((p) => {
          const isLatest = p.claudeVersion === settings.latestClaudeVersion;
          return (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-[#1D373D] bg-[#112226] p-4"
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#081214]"
                  style={{ backgroundColor: p.color }}
                >
                  {p.badge}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">{p.name}</h3>
                  <p className="text-xs text-slate-400">{p.email}</p>
                </div>
              </div>

              <div className="text-right">
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    isLatest
                      ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                      : 'bg-[#D97706]/20 text-[#D97706]'
                  }`}
                >
                  v{p.claudeVersion}
                </span>
                <p className="mt-1 text-[11px] text-slate-400">
                  {isLatest ? 'Up to date' : `Update available → v${settings.latestClaudeVersion}`}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
