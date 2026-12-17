import React, { useState } from 'react';
import {
  CheckSquare,
  Columns,
  Edit3,
  FolderPlus,
  Play,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  X,
  Crosshair,
} from 'lucide-react';
import { AccountProfile, RunningInstanceInfo, SupportedLanguage } from '../types';
import { t } from '../i18n';

interface AccountsTabProps {
  profiles: AccountProfile[];
  runningInstances: RunningInstanceInfo[];
  lang: SupportedLanguage;
  onUpsertProfile: (profile: Partial<AccountProfile> & { name: string }) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onLaunch: (id: string) => Promise<void>;
  onLaunchSideBySide: (ids: string[]) => Promise<void>;
  onFocus: (id: string) => Promise<void>;
  onClose: (id: string) => Promise<void>;
  onAddCoworkFolder: (id: string) => Promise<void>;
  onRemoveCoworkFolder: (id: string, folder: string) => Promise<void>;
}

const ACCENT_PRESETS = ['#2DD4BF', '#D97706', '#38BDF8', '#A78BFA', '#F472B6', '#34D399'];

export const AccountsTab: React.FC<AccountsTabProps> = ({
  profiles,
  runningInstances,
  lang,
  onUpsertProfile,
  onDeleteProfile,
  onLaunch,
  onLaunchSideBySide,
  onFocus,
  onClose,
  onAddCoworkFolder,
  onRemoveCoworkFolder,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => profiles.slice(0, 2).map((p) => p.id));
  const [editingProfile, setEditingProfile] = useState<Partial<AccountProfile> | null>(null);

  const runningMap = new Map(runningInstances.map((r) => [r.accountId, r]));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile?.name?.trim()) return;
    await onUpsertProfile({
      ...editingProfile,
      name: editingProfile.name.trim(),
      badge: (editingProfile.badge || editingProfile.name.trim()[0] || 'C').slice(0, 1).toUpperCase(),
    });
    setEditingProfile(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">{t(lang, 'tabAccounts')}</h1>
          <p className="text-xs text-slate-400">
            Unlimited isolated Claude Desktop partitions (<code className="text-[#2DD4BF]">persist:profile-&lt;id&gt;</code>) · {runningInstances.length} running concurrently
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedIds.length >= 2 && (
            <button
              onClick={() => onLaunchSideBySide(selectedIds)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2DD4BF]/40 bg-[#112226] px-3.5 py-2 text-xs font-medium text-[#2DD4BF] transition hover:bg-[#162C31]"
            >
              <Columns className="h-3.5 w-3.5" />
              {t(lang, 'launchAllSelected')} ({selectedIds.length})
            </button>
          )}

          <button
            onClick={() =>
              setEditingProfile({
                name: '',
                email: '',
                badge: 'C',
                color: '#2DD4BF',
                language: lang,
                autoLaunch: false,
              })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#2DD4BF] px-3.5 py-2 text-xs font-semibold text-[#081214] transition hover:bg-[#2DD4BF]/90"
          >
            <Plus className="h-3.5 w-3.5" />
            {t(lang, 'addAccount')}
          </button>
        </div>
      </div>

      {/* Profile Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {profiles.map((profile) => {
          const running = runningMap.get(profile.id);
          const isSelected = selectedIds.includes(profile.id);

          return (
            <div
              key={profile.id}
              className="flex flex-col justify-between rounded-xl border border-[#1D373D] bg-[#112226] p-4 shadow-sm transition hover:border-[#2DD4BF]/40"
            >
              <div>
                {/* Top Card Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleSelect(profile.id)}
                      className="text-slate-400 hover:text-[#2DD4BF]"
                      title="Select for side-by-side launch"
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-[#2DD4BF]" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-base font-bold text-[#081214] shadow-inner"
                      style={{ backgroundColor: profile.color }}
                    >
                      {profile.badge}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-white">{profile.name}</h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            running
                              ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              running ? 'bg-[#2DD4BF] animate-pulse' : 'bg-slate-500'
                            }`}
                          />
                          {running ? t(lang, 'runningBadge') : t(lang, 'stoppedBadge')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">{profile.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setEditingProfile({ ...profile })}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-[#162C31] hover:text-white"
                      title={t(lang, 'editBtn')}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteProfile(profile.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-950/50 hover:text-red-400"
                      title={t(lang, 'deleteBtn')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Isolation & Session Metadata */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded bg-[#0B1619] px-2 py-1 text-slate-300">
                    <ShieldCheck className="h-3 w-3 text-[#2DD4BF]" />
                    safeStorage DPAPI
                  </span>
                  <span className="rounded bg-[#0B1619] px-2 py-1 uppercase text-slate-300">
                    {profile.language}
                  </span>
                  <span className="rounded bg-[#0B1619] px-2 py-1 font-mono text-slate-400">
                    v{profile.claudeVersion}
                  </span>
                </div>

                {/* Isolated Cowork Local Folders */}
                <div className="mt-3 border-t border-[#1D373D]/70 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">
                      {t(lang, 'coworkFolders')} ({profile.coworkFolders.length})
                    </span>
                    <button
                      onClick={() => onAddCoworkFolder(profile.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2DD4BF] hover:underline"
                    >
                      <FolderPlus className="h-3 w-3" />
                      + Folder
                    </button>
                  </div>

                  {profile.coworkFolders.length > 0 ? (
                    <div className="mt-1.5 space-y-1">
                      {profile.coworkFolders.map((folder) => (
                        <div
                          key={folder}
                          className="flex items-center justify-between rounded bg-[#0B1619] px-2 py-1 text-[11px] text-slate-300"
                        >
                          <span className="truncate font-mono" title={folder}>
                            {folder}
                          </span>
                          <button
                            onClick={() => onRemoveCoworkFolder(profile.id, folder)}
                            className="ml-2 text-slate-500 hover:text-red-400"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      No local folders scoped to this profile partition.
                    </p>
                  )}
                </div>
              </div>

              {/* Window Controls */}
              <div className="mt-4 flex items-center gap-2 border-t border-[#1D373D]/70 pt-3">
                {!running ? (
                  <button
                    onClick={() => onLaunch(profile.id)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2DD4BF] px-3 py-1.5 text-xs font-semibold text-[#081214] transition hover:bg-[#2DD4BF]/90"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {t(lang, 'launchBtn')}
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => onFocus(profile.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2DD4BF]/40 bg-[#0B1619] px-3 py-1.5 text-xs font-medium text-[#2DD4BF] transition hover:bg-[#162C31]"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      {t(lang, 'focusBtn')}
                    </button>
                    <button
                      onClick={() => onClose(profile.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-950/60"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t(lang, 'closeBtn')}
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Profile Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-md rounded-xl border border-[#1D373D] bg-[#112226] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1D373D] pb-3">
              <h2 className="text-base font-semibold text-white">
                {editingProfile.id ? 'Edit Claude Profile' : 'Create Isolated Claude Profile'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300">Account Name</label>
                <input
                  type="text"
                  required
                  value={editingProfile.name || ''}
                  onChange={(e) =>
                    setEditingProfile({
                      ...editingProfile,
                      name: e.target.value,
                      badge: editingProfile.badge || e.target.value.slice(0, 1).toUpperCase(),
                    })
                  }
                  placeholder="e.g. Enterprise Claude"
                  className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 text-sm text-white focus:border-[#2DD4BF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Email Label</label>
                <input
                  type="email"
                  required
                  value={editingProfile.email || ''}
                  onChange={(e) => setEditingProfile({ ...editingProfile, email: e.target.value })}
                  placeholder="name@domain.com"
                  className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 text-sm text-white focus:border-[#2DD4BF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Tray Badge</label>
                  <input
                    type="text"
                    maxLength={1}
                    value={editingProfile.badge || ''}
                    onChange={(e) =>
                      setEditingProfile({ ...editingProfile, badge: e.target.value.toUpperCase() })
                    }
                    className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 text-center font-bold uppercase text-white focus:border-[#2DD4BF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">Accent Color</label>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setEditingProfile({ ...editingProfile, color: hex })}
                        className={`h-6 w-6 rounded-full border-2 ${
                          editingProfile.color === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">Language</label>
                  <select
                    value={editingProfile.language || 'en'}
                    onChange={(e) =>
                      setEditingProfile({
                        ...editingProfile,
                        language: e.target.value as SupportedLanguage,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#1D373D] bg-[#0B1619] px-2.5 py-2 text-xs text-white focus:border-[#2DD4BF] focus:outline-none"
                  >
                    <option value="en">English</option>
                    <option value="es">Español</option>
                    <option value="fr">Français</option>
                    <option value="de">Deutsch</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(editingProfile.autoLaunch)}
                  onChange={(e) =>
                    setEditingProfile({ ...editingProfile, autoLaunch: e.target.checked })
                  }
                  className="rounded border-[#1D373D] bg-[#0B1619] text-[#2DD4BF]"
                />
                Auto-launch this profile window together at startup
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#1D373D] pt-3">
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="rounded-lg border border-[#1D373D] px-3.5 py-1.5 text-xs text-slate-300 hover:bg-[#162C31]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2DD4BF] px-4 py-1.5 text-xs font-semibold text-[#081214] hover:bg-[#2DD4BF]/90"
              >
                Save Profile
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
