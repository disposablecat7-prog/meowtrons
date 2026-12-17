import React, { useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { AccountProfile } from '../types';

interface QuickOverlayProps {
  mode: 'quickprompt' | 'quickask';
  profiles: AccountProfile[];
  initialAccountId: string;
}

export const QuickOverlay: React.FC<QuickOverlayProps> = ({
  mode,
  profiles,
  initialAccountId,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState(
    initialAccountId || profiles[0]?.id || 'work-primary'
  );
  const [prompt, setPrompt] = useState('');

  const activeProfile = profiles.find((p) => p.id === selectedAccountId) || profiles[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (window.meowtron) {
      await window.meowtron.submitOverlayPrompt({
        accountId: selectedAccountId,
        prompt: prompt.trim(),
        mode,
      });
    }
  };

  return (
    <div className="flex h-screen flex-col justify-between border-2 border-[#2DD4BF]/60 bg-[#0B1619] p-4 text-slate-100 shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#1D373D] pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#2DD4BF]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#2DD4BF]">
            {mode === 'quickprompt' ? 'Meowtron QuickPrompt' : 'Meowtron QuickAsk'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="rounded-md border border-[#1D373D] bg-[#112226] px-2.5 py-1 text-xs font-medium text-white focus:border-[#2DD4BF] focus:outline-none"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.badge}] {p.name} ({p.email})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => window.meowtron?.closeOverlay()}
            className="rounded p-1 text-slate-400 hover:bg-[#112226] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-1 flex-col justify-between gap-3">
        <textarea
          autoFocus
          rows={mode === 'quickprompt' ? 5 : 2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || mode === 'quickask')) {
              e.preventDefault();
              void handleSubmit(e);
            } else if (e.key === 'Escape') {
              void window.meowtron?.closeOverlay();
            }
          }}
          placeholder={
            mode === 'quickprompt'
              ? 'Compose multi-line prompt to inject directly into the selected Claude instance (Ctrl+Enter to send)...'
              : 'Ask Claude a fast question in the active profile window (Enter to send)...'
          }
          className="w-full flex-1 resize-none rounded-lg border border-[#1D373D] bg-[#112226] p-3 text-sm text-white placeholder-slate-500 focus:border-[#2DD4BF] focus:outline-none"
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            {activeProfile && (
              <>
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-[#081214]"
                  style={{ backgroundColor: activeProfile.color }}
                >
                  {activeProfile.badge}
                </span>
                <span>Bound to {activeProfile.name}</span>
              </>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2DD4BF] px-4 py-1.5 text-xs font-semibold text-[#081214] hover:bg-[#2DD4BF]/90"
          >
            <Send className="h-3.5 w-3.5" />
            Send to Claude
          </button>
        </div>
      </form>
    </div>
  );
};
