export type SupportedLanguage = 'en' | 'es' | 'fr' | 'de';

export interface AccountProfile {
  id: string;
  name: string;
  email: string;
  badge: string; // Single letter
  color: string; // Hex color
  language: SupportedLanguage;
  autoLaunch: boolean;
  claudeVersion: string;
  createdAt: number;
  lastActiveAt: number;
  coworkFolders: string[];
  sessionEncryptedToken?: string; // Base64 safeStorage encrypted blob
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
  usedPercent: number; // 0..100
  leftPercent: number; // 0..100
  resetAtMs: number;
  windowDurationMs: number;
  expectedPacePercent: number; // 0..100 even pace marker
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

export interface MeowtronBackupBundle {
  schemaVersion: number;
  exportedAt: string;
  profiles: Omit<AccountProfile, 'sessionEncryptedToken'>[];
  pins: PinnedItem[];
  settings: AppSettings;
}
