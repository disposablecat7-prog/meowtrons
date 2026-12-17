export type SupportedLanguage = 'en' | 'es' | 'fr' | 'de';

export interface AccountProfile {
  id: string;
  name: string;
  email: string;
  badge: string;
  color: string;
  language: SupportedLanguage;
  autoLaunch: boolean;
  claudeVersion: string;
  createdAt: number;
  lastActiveAt: number;
  coworkFolders: string[];
}

export interface PinnedItem {
  id: string;
  accountId: string;
  title: string;
  url: string;
  type: 'chat' | 'project';
  pinnedAt: number;
}

export interface UsageWindowMetric {
  usedPercent: number;
  leftPercent: number;
  resetAtMs: number;
  windowDurationMs: number;
  expectedPacePercent: number;
  projectedDepletionBeforeReset: boolean;
}

export interface AccountUsageSnapshot {
  accountId: string;
  status: 'Live' | 'Cached' | 'AuthRequired';
  updatedAtMs: number;
  fiveHour: UsageWindowMetric;
  weekly: UsageWindowMetric;
  alert80Triggered: boolean;
  alert95Triggered: boolean;
}

export interface BucketStats {
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  api_cost_usd: number;
}

export interface HeatmapCell {
  day_index: number;
  hour: number;
  tokens: number;
}

export interface ModelBreakdown {
  model: string;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  api_cost_usd: number;
}

export interface AggregatedUsageReport {
  today: BucketStats;
  last_7_days: BucketStats;
  current_5h_block: BucketStats;
  heatmap: HeatmapCell[];
  daily_totals: number[];
  by_model: ModelBreakdown[];
}

export interface RunningInstanceInfo {
  accountId: string;
  windowId: number;
  isFocused: boolean;
  title: string;
  url: string;
  partition: string;
  storageDir: string;
  startedAt: number;
}

export interface AppSettings {
  language: SupportedLanguage;
  quickPromptShortcut: string;
  quickAskShortcut: string;
  keepRunningInTray: boolean;
  launchOnStartup: boolean;
  latestClaudeVersion: string;
  claudeWebUrl: string;
}

declare global {
  interface Window {
    meowtron?: {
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
      recordSimulatedUsage: (
        accountId: string,
        model: string,
        inputTokens: number,
        outputTokens: number
      ) => Promise<AggregatedUsageReport>;
      addPin: (pin: Omit<PinnedItem, 'id' | 'pinnedAt'>) => Promise<PinnedItem[]>;
      removePin: (pinId: string) => Promise<PinnedItem[]>;
      updateAllProfilesVersion: () => Promise<{ updatedCount: number; profiles: AccountProfile[] }>;
      updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
      exportBackup: (format: 'json' | 'zip') => Promise<{ canceled: boolean; filePath?: string }>;
      importBackup: () => Promise<{
        canceled: boolean;
        importedProfiles?: number;
        importedPins?: number;
        error?: string;
      }>;
      openOverlay: (mode: 'quickprompt' | 'quickask', accountId?: string) => Promise<void>;
      submitOverlayPrompt: (payload: {
        accountId: string;
        prompt: string;
        mode: 'quickprompt' | 'quickask';
      }) => Promise<void>;
      closeOverlay: () => Promise<void>;
      onStateChanged: (callback: (payload: any) => void) => () => void;
      onNavigateTab: (callback: (tab: string) => void) => () => void;
    };
  }
}
