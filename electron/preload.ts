import { contextBridge, ipcRenderer } from 'electron';
import {
  AccountProfile,
  AccountUsageSnapshot,
  AggregatedUsageReport,
  AppSettings,
  PinnedItem,
  RunningInstanceInfo,
} from './types';

export interface MeowtronAPI {
  getBootstrapState: () => Promise<{
    profiles: AccountProfile[];
    runningInstances: RunningInstanceInfo[];
    usageSnapshots: AccountUsageSnapshot[];
    pins: PinnedItem[];
    settings: AppSettings;
    frontmostAccountId: string | null;
  }>;
  upsertProfile: (profile: Partial<AccountProfile> & { name: string }) => Promise<AccountProfile[]>;
  deleteProfile: (profileId: string) => Promise<AccountProfile[]>;
  launchAccountWindow: (accountId: string, initialPrompt?: string) => Promise<RunningInstanceInfo[]>;
  launchSelectedAccountsSideBySide: (accountIds: string[]) => Promise<RunningInstanceInfo[]>;
  focusAccountWindow: (accountId: string) => Promise<void>;
  closeAccountWindow: (accountId: string) => Promise<RunningInstanceInfo[]>;
  addCoworkFolder: (accountId: string) => Promise<AccountProfile[]>;
  removeCoworkFolder: (accountId: string, folderPath: string) => Promise<AccountProfile[]>;
  refreshLimits: () => Promise<AccountUsageSnapshot[]>;
  getTokenDetails: (accountFilter: string) => Promise<AggregatedUsageReport>;
  recordSimulatedUsage: (accountId: string, model: string, inputTokens: number, outputTokens: number) => Promise<AggregatedUsageReport>;
  addPin: (pin: Omit<PinnedItem, 'id' | 'pinnedAt'>) => Promise<PinnedItem[]>;
  removePin: (pinId: string) => Promise<PinnedItem[]>;
  updateAllProfilesVersion: () => Promise<{ updatedCount: number; profiles: AccountProfile[] }>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  exportBackup: (format: 'json' | 'zip') => Promise<{ canceled: boolean; filePath?: string }>;
  importBackup: () => Promise<{ canceled: boolean; importedProfiles?: number; importedPins?: number; error?: string }>;
  openOverlay: (mode: 'quickprompt' | 'quickask', accountId?: string) => Promise<void>;
  submitOverlayPrompt: (payload: { accountId: string; prompt: string; mode: 'quickprompt' | 'quickask' }) => Promise<void>;
  closeOverlay: () => Promise<void>;
  onStateChanged: (callback: (payload: unknown) => void) => () => void;
  onNavigateTab: (callback: (tab: string) => void) => () => void;
}

const api: MeowtronAPI = {
  getBootstrapState: () => ipcRenderer.invoke('meowtron:bootstrap'),
  upsertProfile: (profile) => ipcRenderer.invoke('meowtron:profile:upsert', profile),
  deleteProfile: (profileId) => ipcRenderer.invoke('meowtron:profile:delete', profileId),
  launchAccountWindow: (accountId, initialPrompt) =>
    ipcRenderer.invoke('meowtron:instance:launch', accountId, initialPrompt),
  launchSelectedAccountsSideBySide: (accountIds) =>
    ipcRenderer.invoke('meowtron:instance:launch-side-by-side', accountIds),
  focusAccountWindow: (accountId) => ipcRenderer.invoke('meowtron:instance:focus', accountId),
  closeAccountWindow: (accountId) => ipcRenderer.invoke('meowtron:instance:close', accountId),
  addCoworkFolder: (accountId) => ipcRenderer.invoke('meowtron:profile:add-cowork-folder', accountId),
  removeCoworkFolder: (accountId, folderPath) =>
    ipcRenderer.invoke('meowtron:profile:remove-cowork-folder', accountId, folderPath),
  refreshLimits: () => ipcRenderer.invoke('meowtron:usage:refresh'),
  getTokenDetails: (accountFilter) => ipcRenderer.invoke('meowtron:usage:token-details', accountFilter),
  recordSimulatedUsage: (accountId, model, inputTokens, outputTokens) =>
    ipcRenderer.invoke('meowtron:usage:record', accountId, model, inputTokens, outputTokens),
  addPin: (pin) => ipcRenderer.invoke('meowtron:pins:add', pin),
  removePin: (pinId) => ipcRenderer.invoke('meowtron:pins:remove', pinId),
  updateAllProfilesVersion: () => ipcRenderer.invoke('meowtron:updates:apply-all'),
  updateSettings: (patch) => ipcRenderer.invoke('meowtron:settings:update', patch),
  exportBackup: (format) => ipcRenderer.invoke('meowtron:backup:export', format),
  importBackup: () => ipcRenderer.invoke('meowtron:backup:import'),
  openOverlay: (mode, accountId) => ipcRenderer.invoke('meowtron:overlay:open', mode, accountId),
  submitOverlayPrompt: (payload) => ipcRenderer.invoke('meowtron:overlay:submit', payload),
  closeOverlay: () => ipcRenderer.invoke('meowtron:overlay:close'),
  onStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, data: unknown) => callback(data);
    ipcRenderer.on('meowtron:state-updated', listener);
    return () => ipcRenderer.removeListener('meowtron:state-updated', listener);
  },
  onNavigateTab: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, tab: string) => callback(tab);
    ipcRenderer.on('meowtron:navigate-tab', listener);
    return () => ipcRenderer.removeListener('meowtron:navigate-tab', listener);
  },
};

contextBridge.exposeInMainWorld('meowtron', api);
