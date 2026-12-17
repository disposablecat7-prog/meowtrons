import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileJson,
  Globe,
  Keyboard,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AccountProfile, AppSettings, SupportedLanguage } from '../types';
import { t } from '../i18n';

interface SettingsTabProps {
  profiles: AccountProfile[];
  settings: AppSettings;
  lang: SupportedLanguage;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onToggleProfileAutoLaunch: (profile: AccountProfile) => Promise<void>;
  onExportBackup: (format: 'json' | 'zip') => Promise<{ canceled: boolean; filePath?: string }>;
  onImportBackup: () => Promise<{
    canceled: boolean;
    importedProfiles?: number;
    importedPins?: number;
    error?: string;
  }>;
  onTriggerOverlay: (mode: 'quickprompt' | 'quickask') => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  profiles,
  settings,
  lang,
  onUpdateSettings,
  onToggleProfileAutoLaunch,
  onExportBackup,
  onImportBackup,
  onTriggerOverlay,
}) => {
  const [quickPromptKey, setQuickPromptKey] = useState(settings.quickPromptShortcut);
  const [quickAskKey, setQuickAskKey] = useState(settings.quickAskShortcut);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const handleSaveShortcuts = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      quickPromptShortcut: quickPromptKey.trim(),
      quickAskShortcut: quickAskKey.trim(),
    });
    setStatusBanner('Global QuickPrompt & QuickAsk shortcuts updated.');
  };

  const handleExport = async (fmt: 'json' | 'zip') => {
    const res = await onExportBackup(fmt);
    if (!res.canceled && res.filePath) {
      setStatusBanner(`Exported Meowtron backup to ${res.filePath}`);
    }
  };

  const handleImport = async () => {
    const res = await onImportBackup();
    if (!res.canceled) {
      if (res.error) {
        setStatusBanner(`Import error: ${res.error}`);
      } else {
        setStatusBanner(
          `Imported ${res.importedProfiles ?? 0} profile(s) and ${res.importedPins ?? 0} pin(s).`
        );
      }
    }
  };

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-4 py-3 text-xs text-[#2DD4BF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* 4-Language i18n Switcher */}
      <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#2DD4BF]" />
          <h3 className="text-sm font-semibold text-white">{t(lang, 'settingsLanguage')}</h3>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { code: 'en', label: 'English (EN)' },
            { code: 'es', label: 'Español (ES)' },
            { code: 'fr', label: 'Français (FR)' },
            { code: 'de', label: 'Deutsch (DE)' },
          ].map((item) => (
            <button
              key={item.code}
              onClick={() => onUpdateSettings({ language: item.code as SupportedLanguage })}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                settings.language === item.code
                  ? 'border-[#2DD4BF] bg-[#2DD4BF]/15 text-[#2DD4BF]'
                  : 'border-[#1D373D] bg-[#0B1619] text-slate-300 hover:border-slate-500'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* QuickPrompt & QuickAsk Global Shortcuts */}
      <form
        onSubmit={handleSaveShortcuts}
        className="rounded-xl border border-[#1D373D] bg-[#112226] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#D97706]" />
            <h3 className="text-sm font-semibold text-white">{t(lang, 'settingsShortcuts')}</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTriggerOverlay('quickprompt')}
              className="inline-flex items-center gap-1 rounded-md border border-[#2DD4BF]/40 bg-[#0B1619] px-2.5 py-1 text-[11px] font-medium text-[#2DD4BF] hover:bg-[#162C31]"
            >
              <Sparkles className="h-3 w-3" />
              Test QuickPrompt
            </button>
            <button
              type="button"
              onClick={() => onTriggerOverlay('quickask')}
              className="inline-flex items-center gap-1 rounded-md border border-[#D97706]/40 bg-[#0B1619] px-2.5 py-1 text-[11px] font-medium text-[#D97706] hover:bg-[#162C31]"
            >
              <Sparkles className="h-3 w-3" />
              Test QuickAsk
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-300">
              QuickPrompt Accelerator
            </label>
            <input
              type="text"
              value={quickPromptKey}
              onChange={(e) => setQuickPromptKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 font-mono text-xs text-white focus:border-[#2DD4BF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">
              QuickAsk Accelerator
            </label>
            <input
              type="text"
              value={quickAskKey}
              onChange={(e) => setQuickAskKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 font-mono text-xs text-white focus:border-[#2DD4BF] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-[#2DD4BF] px-3.5 py-1.5 text-xs font-semibold text-[#081214] hover:bg-[#2DD4BF]/90"
          >
            Save Shortcuts
          </button>
        </div>
      </form>

      {/* Multi-Instance & Background Tray Controls */}
      <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#2DD4BF]" />
          <h3 className="text-sm font-semibold text-white">{t(lang, 'settingsMultiInstance')}</h3>
        </div>

        <div className="mt-3 space-y-2.5 text-xs text-slate-300">
          <label className="flex items-center justify-between rounded-lg bg-[#0B1619] px-3.5 py-2.5">
            <span>Keep all running instances & tray controller alive in background when minimized</span>
            <input
              type="checkbox"
              checked={settings.keepRunningInTray}
              onChange={(e) => onUpdateSettings({ keepRunningInTray: e.target.checked })}
              className="h-4 w-4 accent-[#2DD4BF]"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg bg-[#0B1619] px-3.5 py-2.5">
            <span>Launch Meowtron automatically when Windows starts</span>
            <input
              type="checkbox"
              checked={settings.launchOnStartup}
              onChange={(e) => onUpdateSettings({ launchOnStartup: e.target.checked })}
              className="h-4 w-4 accent-[#2DD4BF]"
            />
          </label>
        </div>

        <div className="mt-4">
          <p className="text-xs font-medium text-slate-300">
            Auto-launch selected profiles side-by-side at startup:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => onToggleProfileAutoLaunch(p)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                  p.autoLaunch
                    ? 'border-[#2DD4BF] bg-[#2DD4BF]/15 text-[#2DD4BF]'
                    : 'border-[#1D373D] bg-[#0B1619] text-slate-400'
                }`}
              >
                <span
                  className="flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-[#081214]"
                  style={{ backgroundColor: p.color }}
                >
                  {p.badge}
                </span>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Backup & Export (.JSON / .ZIP) */}
      <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div className="flex items-center gap-2">
          <Archive className="h-4 w-4 text-[#D97706]" />
          <h3 className="text-sm font-semibold text-white">{t(lang, 'settingsBackup')}</h3>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Export or restore profile configurations, pinned chats/projects, and settings as a portable{' '}
          <code className="text-slate-200">.json</code> or full{' '}
          <code className="text-slate-200">.zip</code> bundle (including local token telemetry logs).
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            onClick={() => handleExport('json')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1D373D] bg-[#0B1619] px-3.5 py-2 text-xs font-medium text-white hover:border-[#2DD4BF]"
          >
            <FileJson className="h-3.5 w-3.5 text-[#2DD4BF]" />
            {t(lang, 'exportJson')}
          </button>

          <button
            onClick={() => handleExport('zip')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1D373D] bg-[#0B1619] px-3.5 py-2 text-xs font-medium text-white hover:border-[#D97706]"
          >
            <Download className="h-3.5 w-3.5 text-[#D97706]" />
            {t(lang, 'exportZip')}
          </button>

          <button
            onClick={handleImport}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2DD4BF] px-3.5 py-2 text-xs font-semibold text-[#081214] hover:bg-[#2DD4BF]/90"
          >
            <Upload className="h-3.5 w-3.5" />
            {t(lang, 'importBackup')}
          </button>
        </div>
      </div>
    </div>
  );
};
