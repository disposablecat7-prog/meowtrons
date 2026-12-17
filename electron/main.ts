import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  screen,
  session,
} from 'electron';
import AdmZip from 'adm-zip';
import * as fs from 'fs';
import * as path from 'path';
import { StorageManager } from './storage';
import { TrayManager } from './tray';
import { AccountProfile, AppSettings, MeowtronBackupBundle, RunningInstanceInfo } from './types';
import { UsageTracker } from './usageTracker';

// IMPORTANT: Do NOT call app.requestSingleInstanceLock() here so users can run
// unlimited simultaneous Claude Desktop windows and multi-instance processes in parallel.

let storage: StorageManager;
let usageTracker: UsageTracker;
let trayManager: TrayManager;

let dashboardWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let isQuitting = false;

interface ManagedInstance {
  accountId: string;
  window: BrowserWindow;
  partition: string;
  storageDir: string;
  startedAt: number;
}

const runningInstances = new Map<string, ManagedInstance>();
let frontmostAccountId: string | null = null;

function isDevMode(): boolean {
  return !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL);
}

function getRendererEntryUrl(query?: Record<string, string>): string {
  const params = query ? `?${new URLSearchParams(query).toString()}` : '';
  if (isDevMode() && process.env.VITE_DEV_SERVER_URL) {
    return `${process.env.VITE_DEV_SERVER_URL}${params}`;
  }
  const indexPath = path.join(__dirname, '..', 'dist-renderer', 'index.html');
  return `file://${indexPath}${params}`;
}

function getRunningInstancesInfo(): RunningInstanceInfo[] {
  const list: RunningInstanceInfo[] = [];
  for (const [accountId, inst] of runningInstances.entries()) {
    if (inst.window.isDestroyed()) {
      runningInstances.delete(accountId);
      continue;
    }
    list.push({
      accountId,
      windowId: inst.window.id,
      isFocused: inst.window.isFocused() || frontmostAccountId === accountId,
      title: inst.window.getTitle(),
      url: inst.window.webContents.getURL(),
      partition: inst.partition,
      storageDir: inst.storageDir,
      startedAt: inst.startedAt,
    });
  }
  return list;
}

function syncTrayAndBroadcast(): void {
  const profiles = storage.getProfiles();
  const instances = getRunningInstancesInfo();
  const frontProfile =
    profiles.find((p) => p.id === frontmostAccountId) ||
    profiles.find((p) => instances.some((i) => i.accountId === p.id)) ||
    profiles[0];

  trayManager?.updateState(profiles, instances, frontProfile);

  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    dashboardWindow.webContents.send('meowtron:state-updated', {
      profiles,
      runningInstances: instances,
      usageSnapshots: usageTracker.getSnapshots(),
      pins: storage.getPins(),
      settings: storage.getSettings(),
      frontmostAccountId,
    });
  }
}

function createDashboardWindow(initialTab = 'accounts'): BrowserWindow {
  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    if (dashboardWindow.isMinimized()) dashboardWindow.restore();
    dashboardWindow.show();
    dashboardWindow.focus();
    dashboardWindow.webContents.send('meowtron:navigate-tab', initialTab);
    return dashboardWindow;
  }

  const icon = trayManager.createBadgeIcon('M', '#2DD4BF');
  dashboardWindow = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 980,
    minHeight: 660,
    title: 'Meowtron — Claude Desktop Multi-Instance Manager',
    backgroundColor: '#0B1619',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  void dashboardWindow.loadURL(getRendererEntryUrl({ view: 'dashboard', tab: initialTab }));

  dashboardWindow.on('close', (event) => {
    const settings = storage.getSettings();
    if (!isQuitting && settings.keepRunningInTray) {
      event.preventDefault();
      dashboardWindow?.hide();
    }
  });

  dashboardWindow.on('closed', () => {
    dashboardWindow = null;
  });

  return dashboardWindow;
}

function launchProfileInstance(
  accountId: string,
  options?: { initialPrompt?: string; bounds?: Electron.Rectangle }
): RunningInstanceInfo[] {
  const profile = storage.getProfileById(accountId);
  if (!profile) return getRunningInstancesInfo();

  const existing = runningInstances.get(accountId);
  if (existing && !existing.window.isDestroyed()) {
    if (existing.window.isMinimized()) existing.window.restore();
    existing.window.show();
    existing.window.focus();
    if (options?.bounds) {
      existing.window.setBounds(options.bounds);
    }
    if (options?.initialPrompt) {
      void injectPromptIntoClaudeWindow(existing.window, options.initialPrompt);
    }
    frontmostAccountId = accountId;
    syncTrayAndBroadcast();
    return getRunningInstancesInfo();
  }

  // Strictly isolated session partition & dedicated local storage folder per profile
  const partition = `persist:profile-${profile.id}`;
  const storageDir = storage.getProfileIsolatedDir(profile.id);
  const isolatedSession = session.fromPartition(partition);

  // Scope file/media permissions strictly per profile partition
  isolatedSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = ['clipboard-read', 'clipboard-sanitized-write', 'notifications', 'media', 'fullscreen'];
    callback(allowed.includes(permission));
  });

  const badgeIcon = trayManager.createBadgeIcon(profile.badge, profile.color);
  const instanceWindow = new BrowserWindow({
    width: options?.bounds?.width || 1140,
    height: options?.bounds?.height || 820,
    x: options?.bounds?.x,
    y: options?.bounds?.y,
    title: `${profile.name} (${profile.email}) · Claude Desktop [Meowtron]`,
    backgroundColor: '#0B1619',
    icon: badgeIcon,
    autoHideMenuBar: true,
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Reinforce custom titlebar accent badge + title prefix on every page navigation
  instanceWindow.webContents.on('page-title-updated', (e, title) => {
    e.preventDefault();
    instanceWindow.setTitle(`[${profile.badge}] ${profile.name} — ${title}`);
  });

  instanceWindow.webContents.on('did-finish-load', () => {
    void injectProfileChromeBanner(instanceWindow, profile, storageDir);
    if (options?.initialPrompt) {
      void injectPromptIntoClaudeWindow(instanceWindow, options.initialPrompt);
    }
  });

  // Persist sessionKey cookie into Windows Credential Manager / Electron safeStorage on change
  isolatedSession.cookies.on('changed', (_event, cookie, _cause, removed) => {
    if (!removed && cookie.domain?.includes('claude.ai') && cookie.name.includes('session')) {
      storage.storeEncryptedSessionCookie(profile.id, cookie.value);
    }
  });

  instanceWindow.on('focus', () => {
    frontmostAccountId = profile.id;
    storage.upsertProfile({ id: profile.id, name: profile.name, lastActiveAt: Date.now() });
    syncTrayAndBroadcast();
  });

  instanceWindow.on('close', (event) => {
    const settings = storage.getSettings();
    if (!isQuitting && settings.keepRunningInTray && instanceWindow.isMinimized()) {
      event.preventDefault();
      instanceWindow.hide();
    }
  });

  instanceWindow.on('closed', () => {
    runningInstances.delete(profile.id);
    if (frontmostAccountId === profile.id) {
      const next = Array.from(runningInstances.keys())[0] || null;
      frontmostAccountId = next;
    }
    syncTrayAndBroadcast();
  });

  const targetUrl = storage.getSettings().claudeWebUrl || 'https://claude.ai/new';
  void instanceWindow.loadURL(targetUrl);

  runningInstances.set(profile.id, {
    accountId: profile.id,
    window: instanceWindow,
    partition,
    storageDir,
    startedAt: Date.now(),
  });

  frontmostAccountId = profile.id;
  syncTrayAndBroadcast();
  return getRunningInstancesInfo();
}

async function injectProfileChromeBanner(
  win: BrowserWindow,
  profile: AccountProfile,
  storageDir: string
): Promise<void> {
  if (win.isDestroyed()) return;
  const safeName = JSON.stringify(profile.name);
  const safeEmail = JSON.stringify(profile.email);
  const safeBadge = JSON.stringify(profile.badge);
  const safeColor = JSON.stringify(profile.color);
  const safeFolderCount = profile.coworkFolders.length;
  const safeStorage = JSON.stringify(storageDir);

  const script = `
    (() => {
      if (document.getElementById('meowtron-profile-ribbon')) return;
      const bar = document.createElement('div');
      bar.id = 'meowtron-profile-ribbon';
      bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:26px;z-index:2147483647;background:#0B1619;border-bottom:2px solid ' + ${safeColor} + ';display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-family:system-ui,-apple-system,sans-serif;font-size:11px;color:#E2E8F0;user-select:none;';
      bar.innerHTML = '<div style="display:flex;align-items:center;gap:8px;">' +
        '<span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:4px;background:' + ${safeColor} + ';color:#081214;font-weight:800;font-size:10px;">' + ${safeBadge} + '</span>' +
        '<strong style="color:#FFFFFF;">' + ${safeName} + '</strong>' +
        '<span style="color:#94A3B8;">' + ${safeEmail} + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;color:#94A3B8;">' +
        '<span>Cowork Folders: <strong style="color:#2DD4BF;">${safeFolderCount}</strong></span>' +
        '<span title=' + ${safeStorage} + '>Isolated Partition</span>' +
        '</div>';
      document.body.style.paddingTop = '26px';
      document.body.appendChild(bar);
    })();
  `;
  try {
    await win.webContents.executeJavaScript(script);
  } catch {
    // Ignore cross-origin frame restrictions during initial redirect
  }
}

async function injectPromptIntoClaudeWindow(win: BrowserWindow, promptText: string): Promise<void> {
  if (win.isDestroyed()) return;
  const serialized = JSON.stringify(promptText);
  const script = `
    (() => {
      const text = ${serialized};
      const editable = document.querySelector('[contenteditable="true"], textarea');
      if (editable) {
        editable.focus();
        if (editable.tagName === 'TEXTAREA') {
          editable.value = text;
          editable.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          editable.textContent = text;
          editable.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
        }
      }
    })();
  `;
  try {
    await win.webContents.executeJavaScript(script);
  } catch {
    // Ignore if page still loading
  }
}

function launchSideBySide(accountIds: string[]): RunningInstanceInfo[] {
  const uniqueIds = Array.from(new Set(accountIds)).filter((id) => Boolean(storage.getProfileById(id)));
  if (uniqueIds.length === 0) return getRunningInstancesInfo();

  const display = screen.getPrimaryDisplay().workArea;
  const count = uniqueIds.length;
  const colWidth = Math.max(460, Math.floor(display.width / count));

  uniqueIds.forEach((id, index) => {
    launchProfileInstance(id, {
      bounds: {
        x: display.x + index * colWidth,
        y: display.y,
        width: colWidth,
        height: display.height,
      },
    });
  });

  return getRunningInstancesInfo();
}

function openQuickOverlay(mode: 'quickprompt' | 'quickask', preferredAccountId?: string): void {
  const targetAccountId =
    preferredAccountId || frontmostAccountId || storage.getProfiles()[0]?.id || 'work-primary';

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
  }

  const display = screen.getPrimaryDisplay().workArea;
  const width = 640;
  const height = mode === 'quickprompt' ? 280 : 210;

  overlayWindow = new BrowserWindow({
    width,
    height,
    x: Math.round(display.x + (display.width - width) / 2),
    y: Math.round(display.y + 110),
    frame: false,
    transparent: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0B1619',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void overlayWindow.loadURL(
    getRendererEntryUrl({
      view: 'overlay',
      mode,
      accountId: targetAccountId,
    })
  );

  overlayWindow.on('blur', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
    }
  });

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
}

function registerGlobalShortcuts(settings: AppSettings): void {
  globalShortcut.unregisterAll();
  if (settings.quickPromptShortcut) {
    try {
      globalShortcut.register(settings.quickPromptShortcut, () => openQuickOverlay('quickprompt'));
    } catch {
      // Invalid shortcut string ignored safely
    }
  }
  if (settings.quickAskShortcut) {
    try {
      globalShortcut.register(settings.quickAskShortcut, () => openQuickOverlay('quickask'));
    } catch {
      // Invalid shortcut string ignored safely
    }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('meowtron:bootstrap', () => ({
    profiles: storage.getProfiles(),
    runningInstances: getRunningInstancesInfo(),
    usageSnapshots: usageTracker.getSnapshots(),
    pins: storage.getPins(),
    settings: storage.getSettings(),
    frontmostAccountId,
  }));

  ipcMain.handle('meowtron:profile:upsert', (_e, profile: Partial<AccountProfile> & { name: string }) => {
    storage.upsertProfile(profile);
    syncTrayAndBroadcast();
    return storage.getProfiles();
  });

  ipcMain.handle('meowtron:profile:delete', (_e, profileId: string) => {
    const inst = runningInstances.get(profileId);
    if (inst && !inst.window.isDestroyed()) {
      inst.window.destroy();
    }
    runningInstances.delete(profileId);
    storage.deleteProfile(profileId);
    syncTrayAndBroadcast();
    return storage.getProfiles();
  });

  ipcMain.handle('meowtron:instance:launch', (_e, accountId: string, initialPrompt?: string) => {
    return launchProfileInstance(accountId, { initialPrompt });
  });

  ipcMain.handle('meowtron:instance:launch-side-by-side', (_e, accountIds: string[]) => {
    return launchSideBySide(accountIds);
  });

  ipcMain.handle('meowtron:instance:focus', (_e, accountId: string) => {
    const inst = runningInstances.get(accountId);
    if (inst && !inst.window.isDestroyed()) {
      if (inst.window.isMinimized()) inst.window.restore();
      inst.window.show();
      inst.window.focus();
      frontmostAccountId = accountId;
      syncTrayAndBroadcast();
    } else {
      launchProfileInstance(accountId);
    }
  });

  ipcMain.handle('meowtron:instance:close', (_e, accountId: string) => {
    const inst = runningInstances.get(accountId);
    if (inst && !inst.window.isDestroyed()) {
      inst.window.destroy();
    }
    runningInstances.delete(accountId);
    syncTrayAndBroadcast();
    return getRunningInstancesInfo();
  });

  ipcMain.handle('meowtron:profile:add-cowork-folder', async (_e, accountId: string) => {
    const res = await dialog.showOpenDialog({
      title: 'Select Local Cowork Folder for Isolated Profile',
      properties: ['openDirectory'],
    });
    if (!res.canceled && res.filePaths[0]) {
      storage.addCoworkFolder(accountId, res.filePaths[0]);
      syncTrayAndBroadcast();
    }
    return storage.getProfiles();
  });

  ipcMain.handle('meowtron:profile:remove-cowork-folder', (_e, accountId: string, folderPath: string) => {
    storage.removeCoworkFolder(accountId, folderPath);
    syncTrayAndBroadcast();
    return storage.getProfiles();
  });

  ipcMain.handle('meowtron:usage:refresh', async () => {
    const snaps = await usageTracker.refreshAllLimits();
    syncTrayAndBroadcast();
    return snaps;
  });

  ipcMain.handle('meowtron:usage:token-details', (_e, accountFilter: string) => {
    return usageTracker.getTokenDetails(accountFilter);
  });

  ipcMain.handle(
    'meowtron:usage:record',
    (_e, accountId: string, model: string, inputTokens: number, outputTokens: number) => {
      usageTracker.recordTokenEvent(
        accountId,
        model,
        inputTokens,
        outputTokens,
        Math.round(inputTokens * 0.25),
        Math.round(inputTokens * 1.4)
      );
      return usageTracker.getTokenDetails(accountId);
    }
  );

  ipcMain.handle('meowtron:pins:add', (_e, pin) => {
    storage.addPin(pin);
    syncTrayAndBroadcast();
    return storage.getPins();
  });

  ipcMain.handle('meowtron:pins:remove', (_e, pinId: string) => {
    storage.removePin(pinId);
    syncTrayAndBroadcast();
    return storage.getPins();
  });

  ipcMain.handle('meowtron:updates:apply-all', () => {
    const updatedCount = storage.updateAllOutdatedProfiles();
    syncTrayAndBroadcast();
    return { updatedCount, profiles: storage.getProfiles() };
  });

  ipcMain.handle('meowtron:settings:update', (_e, patch: Partial<AppSettings>) => {
    const next = storage.updateSettings(patch);
    registerGlobalShortcuts(next);
    app.setLoginItemSettings({ openAtLogin: next.launchOnStartup });
    syncTrayAndBroadcast();
    return next;
  });

  ipcMain.handle('meowtron:backup:export', async (_e, format: 'json' | 'zip') => {
    const bundle = storage.createBackupBundle();
    const defaultName = `meowtron-backup-${new Date().toISOString().slice(0, 10)}.${format}`;
    const res = await dialog.showSaveDialog({
      title: 'Export Meowtron Profiles, Pins & Settings',
      defaultPath: defaultName,
      filters:
        format === 'zip'
          ? [{ name: 'Meowtron Backup Archive', extensions: ['zip'] }]
          : [{ name: 'JSON Backup', extensions: ['json'] }],
    });

    if (res.canceled || !res.filePath) return { canceled: true };

    if (format === 'json') {
      fs.writeFileSync(res.filePath, JSON.stringify(bundle, null, 2), 'utf-8');
    } else {
      const zip = new AdmZip();
      zip.addFile('meowtron-backup.json', Buffer.from(JSON.stringify(bundle, null, 2), 'utf-8'));
      const logsDir = storage.getUsageLogsDir();
      if (fs.existsSync(logsDir)) {
        for (const f of fs.readdirSync(logsDir)) {
          if (f.endsWith('.jsonl')) {
            zip.addLocalFile(path.join(logsDir, f), 'usage-logs');
          }
        }
      }
      zip.writeZip(res.filePath);
    }

    return { canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('meowtron:backup:import', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Meowtron Backup (.json or .zip)',
      properties: ['openFile'],
      filters: [{ name: 'Meowtron Backup', extensions: ['json', 'zip'] }],
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };

    try {
      const selected = res.filePaths[0];
      let bundleRaw = '';
      if (selected.toLowerCase().endsWith('.zip')) {
        const zip = new AdmZip(selected);
        const entry = zip.getEntry('meowtron-backup.json');
        if (!entry) throw new Error('Archive missing meowtron-backup.json');
        bundleRaw = entry.getData().toString('utf-8');
      } else {
        bundleRaw = fs.readFileSync(selected, 'utf-8');
      }
      const parsed = JSON.parse(bundleRaw) as MeowtronBackupBundle;
      const stats = storage.restoreBackupBundle(parsed);
      syncTrayAndBroadcast();
      return { canceled: false, ...stats };
    } catch (err) {
      return { canceled: false, error: err instanceof Error ? err.message : 'Failed to parse backup' };
    }
  });

  ipcMain.handle('meowtron:overlay:open', (_e, mode: 'quickprompt' | 'quickask', accountId?: string) => {
    openQuickOverlay(mode, accountId);
  });

  ipcMain.handle(
    'meowtron:overlay:submit',
    (_e, payload: { accountId: string; prompt: string; mode: 'quickprompt' | 'quickask' }) => {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.close();
      }
      usageTracker.recordTokenEvent(payload.accountId, 'claude-3-7-sonnet', 420, 180, 0, 1200);
      launchProfileInstance(payload.accountId, { initialPrompt: payload.prompt });
    }
  );

  ipcMain.handle('meowtron:overlay:close', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
    }
  });
}

app.whenReady().then(() => {
  storage = new StorageManager();
  usageTracker = new UsageTracker(storage, () => {
    syncTrayAndBroadcast();
  });

  trayManager = new TrayManager({
    onFocusAccount: (accountId) => {
      const inst = runningInstances.get(accountId);
      if (inst && !inst.window.isDestroyed()) {
        if (inst.window.isMinimized()) inst.window.restore();
        inst.window.show();
        inst.window.focus();
        frontmostAccountId = accountId;
        syncTrayAndBroadcast();
      } else {
        launchProfileInstance(accountId);
      }
    },
    onLaunchAccount: (accountId) => {
      launchProfileInstance(accountId);
    },
    onOpenDashboard: (tab) => {
      createDashboardWindow(tab || 'accounts');
    },
    onOpenQuickPrompt: () => {
      openQuickOverlay('quickprompt');
    },
    onOpenQuickAsk: () => {
      openQuickOverlay('quickask');
    },
    onRefreshLimits: () => {
      void usageTracker.refreshAllLimits();
    },
    onQuitAll: () => {
      isQuitting = true;
      app.quit();
    },
  });

  const profiles = storage.getProfiles();
  trayManager.init(profiles[0]);
  registerIpcHandlers();
  registerGlobalShortcuts(storage.getSettings());
  usageTracker.start();

  createDashboardWindow('accounts');

  // Auto-launch any profiles configured with autoLaunch: true in parallel
  const autoLaunchIds = profiles.filter((p) => p.autoLaunch).map((p) => p.id);
  if (autoLaunchIds.length > 1) {
    launchSideBySide(autoLaunchIds);
  } else if (autoLaunchIds.length === 1) {
    launchProfileInstance(autoLaunchIds[0]);
  }

  syncTrayAndBroadcast();
});

app.on('window-all-closed', () => {
  const settings = storage?.getSettings();
  if (settings?.keepRunningInTray && !isQuitting) {
    // Keep background tray manager alive when all windows are closed/minimized
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  usageTracker?.stop();
  globalShortcut.unregisterAll();
  trayManager?.destroy();
});
