import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  Cat,
  Layers,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AccountProfile,
  AccountUsageSnapshot,
  AggregatedUsageReport,
  AppSettings,
  PinnedItem,
  RunningInstanceInfo,
} from './types';
import { t } from './i18n';
import { AccountsTab } from './components/AccountsTab';
import { UsageTab } from './components/UsageTab';
import { SessionsTab } from './components/SessionsTab';
import { UpdatesTab } from './components/UpdatesTab';
import { SettingsTab } from './components/SettingsTab';
import { QuickOverlay } from './components/QuickOverlay';

type TabKey = 'accounts' | 'usage' | 'sessions' | 'updates' | 'settings';

const FALLBACK_SETTINGS: AppSettings = {
  language: 'en',
  quickPromptShortcut: 'CommandOrControl+Shift+Space',
  quickAskShortcut: 'CommandOrControl+Alt+K',
  keepRunningInTray: true,
  launchOnStartup: false,
  latestClaudeVersion: '0.8.4',
  claudeWebUrl: 'https://claude.ai/new',
};

export const App: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const viewMode = params.get('view') || 'dashboard';
  const overlayMode = (params.get('mode') as 'quickprompt' | 'quickask') || 'quickprompt';
  const overlayAccountId = params.get('accountId') || 'work-primary';
  const initialTab = (params.get('tab') as TabKey) || 'accounts';

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [profiles, setProfiles] = useState<AccountProfile[]>([]);
  const [runningInstances, setRunningInstances] = useState<RunningInstanceInfo[]>([]);
  const [usageSnapshots, setUsageSnapshots] = useState<AccountUsageSnapshot[]>([]);
  const [pins, setPins] = useState<PinnedItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);

  useEffect(() => {
    if (!window.meowtron) return;

    void window.meowtron.getBootstrapState().then((data) => {
      setProfiles(data.profiles);
      setRunningInstances(data.runningInstances);
      setUsageSnapshots(data.usageSnapshots);
      setPins(data.pins);
      setSettings(data.settings);
    });

    const unsubState = window.meowtron.onStateChanged((data) => {
      if (data.profiles) setProfiles(data.profiles);
      if (data.runningInstances) setRunningInstances(data.runningInstances);
      if (data.usageSnapshots) setUsageSnapshots(data.usageSnapshots);
      if (data.pins) setPins(data.pins);
      if (data.settings) setSettings(data.settings);
    });

    const unsubNav = window.meowtron.onNavigateTab((tab) => {
      if (['accounts', 'usage', 'sessions', 'updates', 'settings'].includes(tab)) {
        setActiveTab(tab as TabKey);
      }
    });

    return () => {
      unsubState();
      unsubNav();
    };
  }, []);

  const handleFetchTokenDetails = useCallback(async (accountFilter: string): Promise<AggregatedUsageReport> => {
    if (window.meowtron) {
      return window.meowtron.getTokenDetails(accountFilter);
    }
    return {
      today: { total_tokens: 0, input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0, api_cost_usd: 0 },
      last_7_days: { total_tokens: 0, input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0, api_cost_usd: 0 },
      current_5h_block: { total_tokens: 0, input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0, api_cost_usd: 0 },
      heatmap: [],
      daily_totals: [0, 0, 0, 0, 0, 0, 0],
      by_model: [],
    };
  }, []);

  if (viewMode === 'overlay') {
    return (
      <QuickOverlay
        mode={overlayMode}
        profiles={profiles}
        initialAccountId={overlayAccountId}
      />
    );
  }

  const lang = settings.language;
  const outdatedCount = profiles.filter((p) => p.claudeVersion !== settings.latestClaudeVersion).length;

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'accounts', label: t(lang, 'tabAccounts'), icon: <Users className="h-4 w-4" />, badge: runningInstances.length || undefined },
    { key: 'usage', label: t(lang, 'tabUsage'), icon: <Activity className="h-4 w-4" /> },
    { key: 'sessions', label: t(lang, 'tabSessions'), icon: <Layers className="h-4 w-4" /> },
    { key: 'updates', label: t(lang, 'tabUpdates'), icon: <ArrowUpCircle className="h-4 w-4" />, badge: outdatedCount || undefined },
    { key: 'settings', label: t(lang, 'tabSettings'), icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#0B1619] text-slate-100">
      {/* Top Icon Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1D373D] bg-[#0B1619]/95 px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2DD4BF] to-[#1A8A7D] text-[#081214] shadow-md">
              <Cat className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">Meowtron</span>
                <span className="rounded bg-[#112226] px-1.5 py-0.5 font-mono text-[10px] text-[#2DD4BF]">
                  v1.2.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{t(lang, 'appTagline')}</p>
            </div>
          </div>

          {/* 5 Primary Navigation Tabs */}
          <nav className="flex items-center gap-1.5 rounded-xl border border-[#1D373D] bg-[#112226] p-1">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={`relative inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-[#2DD4BF] font-semibold text-[#081214] shadow-sm'
                      : 'text-slate-300 hover:bg-[#162C31] hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        active
                          ? 'bg-[#081214] text-[#2DD4BF]'
                          : item.key === 'updates'
                            ? 'bg-[#D97706] text-[#081214]'
                            : 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* QuickPrompt / QuickAsk Header Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.meowtron?.openOverlay('quickprompt')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D373D] bg-[#112226] px-3 py-1.5 text-xs font-medium text-[#2DD4BF] transition hover:border-[#2DD4BF]/50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              QuickPrompt
            </button>
            <button
              onClick={() => window.meowtron?.openOverlay('quickask')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D373D] bg-[#112226] px-3 py-1.5 text-xs font-medium text-[#D97706] transition hover:border-[#D97706]/50"
            >
              QuickAsk
            </button>
          </div>
        </div>
      </header>

      {/* Main Tab Body */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">
        {activeTab === 'accounts' && (
          <AccountsTab
            profiles={profiles}
            runningInstances={runningInstances}
            lang={lang}
            onUpsertProfile={async (prof) => {
              if (window.meowtron) setProfiles(await window.meowtron.upsertProfile(prof));
            }}
            onDeleteProfile={async (id) => {
              if (window.meowtron) setProfiles(await window.meowtron.deleteProfile(id));
            }}
            onLaunch={async (id) => {
              if (window.meowtron) setRunningInstances(await window.meowtron.launchAccountWindow(id));
            }}
            onLaunchSideBySide={async (ids) => {
              if (window.meowtron) {
                setRunningInstances(await window.meowtron.launchSelectedAccountsSideBySide(ids));
              }
            }}
            onFocus={async (id) => {
              if (window.meowtron) await window.meowtron.focusAccountWindow(id);
            }}
            onClose={async (id) => {
              if (window.meowtron) setRunningInstances(await window.meowtron.closeAccountWindow(id));
            }}
            onAddCoworkFolder={async (id) => {
              if (window.meowtron) setProfiles(await window.meowtron.addCoworkFolder(id));
            }}
            onRemoveCoworkFolder={async (id, folder) => {
              if (window.meowtron) setProfiles(await window.meowtron.removeCoworkFolder(id, folder));
            }}
          />
        )}

        {activeTab === 'usage' && (
          <UsageTab
            profiles={profiles}
            snapshots={usageSnapshots}
            lang={lang}
            onRefreshLimits={async () => {
              if (window.meowtron) setUsageSnapshots(await window.meowtron.refreshLimits());
            }}
            onFetchTokenDetails={handleFetchTokenDetails}
          />
        )}

        {activeTab === 'sessions' && (
          <SessionsTab
            profiles={profiles}
            runningInstances={runningInstances}
            pins={pins}
            lang={lang}
            onFocusAccount={async (id) => {
              if (window.meowtron) await window.meowtron.focusAccountWindow(id);
            }}
            onCloseAccount={async (id) => {
              if (window.meowtron) setRunningInstances(await window.meowtron.closeAccountWindow(id));
            }}
            onAddPin={async (pin) => {
              if (window.meowtron) setPins(await window.meowtron.addPin(pin));
            }}
            onRemovePin={async (pinId) => {
              if (window.meowtron) setPins(await window.meowtron.removePin(pinId));
            }}
          />
        )}

        {activeTab === 'updates' && (
          <UpdatesTab
            profiles={profiles}
            settings={settings}
            lang={lang}
            onUpdateAllProfiles={async () => {
              if (window.meowtron) {
                const res = await window.meowtron.updateAllProfilesVersion();
                setProfiles(res.profiles);
                return res;
              }
              return { updatedCount: 0, profiles };
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            profiles={profiles}
            settings={settings}
            lang={lang}
            onUpdateSettings={async (patch) => {
              if (window.meowtron) setSettings(await window.meowtron.updateSettings(patch));
            }}
            onToggleProfileAutoLaunch={async (prof) => {
              if (window.meowtron) {
                setProfiles(
                  await window.meowtron.upsertProfile({
                    ...prof,
                    autoLaunch: !prof.autoLaunch,
                  })
                );
              }
            }}
            onExportBackup={async (fmt) => {
              if (window.meowtron) return window.meowtron.exportBackup(fmt);
              return { canceled: true };
            }}
            onImportBackup={async () => {
              if (window.meowtron) return window.meowtron.importBackup();
              return { canceled: true };
            }}
            onTriggerOverlay={async (mode) => {
              if (window.meowtron) await window.meowtron.openOverlay(mode);
            }}
          />
        )}
      </main>
    </div>
  );
};
