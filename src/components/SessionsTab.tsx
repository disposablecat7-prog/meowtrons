import React, { useState } from 'react';
import {
  Crosshair,
  FolderKanban,
  Layers,
  MessageSquare,
  Pin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AccountProfile,
  PinnedItem,
  RunningInstanceInfo,
  SupportedLanguage,
} from '../types';
import { t } from '../i18n';

interface SessionsTabProps {
  profiles: AccountProfile[];
  runningInstances: RunningInstanceInfo[];
  pins: PinnedItem[];
  lang: SupportedLanguage;
  onFocusAccount: (id: string) => Promise<void>;
  onCloseAccount: (id: string) => Promise<void>;
  onAddPin: (pin: Omit<PinnedItem, 'id' | 'pinnedAt'>) => Promise<void>;
  onRemovePin: (pinId: string) => Promise<void>;
}

export const SessionsTab: React.FC<SessionsTabProps> = ({
  profiles,
  runningInstances,
  pins,
  lang,
  onFocusAccount,
  onCloseAccount,
  onAddPin,
  onRemovePin,
}) => {
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newType, setNewType] = useState<'chat' | 'project'>('chat');
  const [newAccountId, setNewAccountId] = useState<string>(profiles[0]?.id || 'work-primary');

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const visiblePins =
    filterAccount === 'all' ? pins : pins.filter((p) => p.accountId === filterAccount);

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await onAddPin({
      accountId: newAccountId || profiles[0]?.id || 'work-primary',
      title: newTitle.trim(),
      url: newUrl.trim() || 'https://claude.ai/new',
      type: newType,
    });
    setNewTitle('');
    setNewUrl('');
  };

  return (
    <div className="space-y-6">
      {/* Active Parallel Windows */}
      <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div className="flex items-center justify-between border-b border-[#1D373D] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#2DD4BF]" />
            <h2 className="text-sm font-semibold text-white">
              {t(lang, 'activeWindowsTitle')} ({runningInstances.length})
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Concurrent isolated BrowserWindow processes
          </span>
        </div>

        {runningInstances.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No Claude Desktop windows are open right now. Launch one or more accounts from the Accounts tab or system tray.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#1D373D]/60">
            {runningInstances.map((inst) => {
              const prof = profileMap.get(inst.accountId);
              return (
                <div
                  key={inst.accountId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-[#081214]"
                      style={{ backgroundColor: prof?.color || '#2DD4BF' }}
                    >
                      {prof?.badge || 'C'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">
                          {prof?.name || inst.title}
                        </span>
                        {inst.isFocused && (
                          <span className="rounded bg-[#2DD4BF]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#2DD4BF]">
                            Frontmost
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-slate-400">
                        {inst.partition} · Window #{inst.windowId}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onFocusAccount(inst.accountId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2DD4BF]/40 bg-[#0B1619] px-3 py-1.5 text-xs font-medium text-[#2DD4BF] hover:bg-[#162C31]"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      {t(lang, 'focusBtn')}
                    </button>
                    <button
                      onClick={() => onCloseAccount(inst.accountId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-900/50 bg-red-950/30 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-950/60"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t(lang, 'closeBtn')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Chats & Projects per Account */}
      <div className="rounded-xl border border-[#1D373D] bg-[#112226] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D373D] pb-3">
          <div className="flex items-center gap-2">
            <Pin className="h-4 w-4 text-[#D97706]" />
            <h2 className="text-sm font-semibold text-white">{t(lang, 'pinnedItemsTitle')}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setFilterAccount('all')}
              className={`rounded-md px-2.5 py-1 text-xs ${
                filterAccount === 'all'
                  ? 'bg-[#2DD4BF] font-semibold text-[#081214]'
                  : 'bg-[#0B1619] text-slate-300'
              }`}
            >
              All
            </button>
            {profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => setFilterAccount(p.id)}
                className={`rounded-md px-2.5 py-1 text-xs ${
                  filterAccount === p.id
                    ? 'bg-[#2DD4BF] font-semibold text-[#081214]'
                    : 'bg-[#0B1619] text-slate-300'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Add Pin Form */}
        <form onSubmit={handleCreatePin} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <select
            value={newAccountId}
            onChange={(e) => setNewAccountId(e.target.value)}
            className="rounded-lg border border-[#1D373D] bg-[#0B1619] px-2.5 py-2 text-xs text-white sm:col-span-3"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as 'chat' | 'project')}
            className="rounded-lg border border-[#1D373D] bg-[#0B1619] px-2.5 py-2 text-xs text-white sm:col-span-2"
          >
            <option value="chat">Chat</option>
            <option value="project">Project</option>
          </select>

          <input
            type="text"
            required
            placeholder="Chat or Project title..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 text-xs text-white sm:col-span-3"
          />

          <input
            type="text"
            placeholder="https://claude.ai/..."
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            className="rounded-lg border border-[#1D373D] bg-[#0B1619] px-3 py-2 text-xs text-white sm:col-span-2"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#2DD4BF] px-3 py-2 text-xs font-semibold text-[#081214] hover:bg-[#2DD4BF]/90 sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            {t(lang, 'addPinBtn')}
          </button>
        </form>

        {/* Pinned Items List */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {visiblePins.map((pin) => {
            const prof = profileMap.get(pin.accountId);
            return (
              <div
                key={pin.id}
                className="flex items-center justify-between rounded-lg border border-[#1D373D] bg-[#0B1619] p-3"
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  {pin.type === 'project' ? (
                    <FolderKanban className="h-4 w-4 shrink-0 text-[#D97706]" />
                  ) : (
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
                  )}
                  <div className="overflow-hidden">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-white">{pin.title}</span>
                      {prof && (
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#081214]"
                          style={{ backgroundColor: prof.color }}
                        >
                          {prof.name}
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-slate-400">{pin.url}</p>
                  </div>
                </div>

                <div className="ml-2 flex items-center gap-1.5">
                  <button
                    onClick={() => onFocusAccount(pin.accountId)}
                    className="rounded bg-[#112226] px-2 py-1 text-[11px] font-medium text-[#2DD4BF] hover:bg-[#162C31]"
                  >
                    Open
                  </button>
                  <button
                    onClick={() => onRemovePin(pin.id)}
                    className="rounded p-1 text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
