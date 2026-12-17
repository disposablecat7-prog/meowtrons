import { app, Menu, nativeImage, NativeImage, Tray } from 'electron';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { AccountProfile, RunningInstanceInfo } from './types';

export interface TrayCallbacks {
  onFocusAccount: (accountId: string) => void;
  onLaunchAccount: (accountId: string) => void;
  onOpenDashboard: (tab?: string) => void;
  onOpenQuickPrompt: () => void;
  onOpenQuickAsk: () => void;
  onRefreshLimits: () => void;
  onQuitAll: () => void;
}

export class TrayManager {
  private tray: Tray | null = null;
  private callbacks: TrayCallbacks;
  private currentBadgeKey = '';

  constructor(callbacks: TrayCallbacks) {
    this.callbacks = callbacks;
  }

  public init(initialProfile?: AccountProfile): void {
    const letter = initialProfile?.badge || 'M';
    const color = initialProfile?.color || '#2DD4BF';
    const icon = this.createBadgeIcon(letter, color);
    this.currentBadgeKey = `${letter}:${color}`;

    this.tray = new Tray(icon);
    this.tray.setToolTip('Meowtron · Multi-Instance Claude Manager');
    this.tray.on('click', () => {
      this.tray?.popUpContextMenu();
    });
    this.tray.on('double-click', () => {
      this.callbacks.onOpenDashboard('accounts');
    });
  }

  public updateState(
    profiles: AccountProfile[],
    runningInstances: RunningInstanceInfo[],
    frontmostProfile?: AccountProfile
  ): void {
    if (!this.tray) return;

    const activeProfile = frontmostProfile || profiles[0];
    const letter = activeProfile?.badge || 'M';
    const color = activeProfile?.color || '#2DD4BF';
    const nextKey = `${letter}:${color}`;

    if (nextKey !== this.currentBadgeKey) {
      this.currentBadgeKey = nextKey;
      this.tray.setImage(this.createBadgeIcon(letter, color));
    }

    const tooltipSuffix = activeProfile ? ` · Front: ${activeProfile.name}` : '';
    this.tray.setToolTip(`Meowtron (${runningInstances.length} running)${tooltipSuffix}`);

    const runningMap = new Map(runningInstances.map((inst) => [inst.accountId, inst]));

    const switchItems: Electron.MenuItemConstructorOptions[] =
      runningInstances.length > 0
        ? runningInstances.map((inst) => {
            const prof = profiles.find((p) => p.id === inst.accountId);
            const label = prof ? `[${prof.badge}] ${prof.name} (${prof.email})` : inst.title;
            return {
              label: `${inst.isFocused ? '● ' : '○ '}Switch to ${label}`,
              click: () => this.callbacks.onFocusAccount(inst.accountId),
            };
          })
        : [{ label: 'No Claude windows currently running', enabled: false }];

    const launchItems: Electron.MenuItemConstructorOptions[] = profiles.map((prof) => {
      const isRunning = runningMap.has(prof.id);
      return {
        label: isRunning
          ? `Open Another / Focus [${prof.badge}] ${prof.name}`
          : `Launch [${prof.badge}] ${prof.name} Alongside`,
        click: () => this.callbacks.onLaunchAccount(prof.id),
      };
    });

    const contextMenu = Menu.buildFromTemplate([
      {
        label: `Meowtron · Active: ${activeProfile ? activeProfile.name : 'Manager'}`,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: `Running Windows (${runningInstances.length})`,
        submenu: switchItems,
      },
      {
        label: 'Launch Account Window',
        submenu: launchItems.length > 0 ? launchItems : [{ label: 'Create a profile first', enabled: false }],
      },
      { type: 'separator' },
      {
        label: 'Open Meowtron Dashboard',
        click: () => this.callbacks.onOpenDashboard('accounts'),
      },
      {
        label: 'QuickPrompt Overlay',
        click: () => this.callbacks.onOpenQuickPrompt(),
      },
      {
        label: 'QuickAsk Floating Input',
        click: () => this.callbacks.onOpenQuickAsk(),
      },
      {
        label: 'Refresh Limits Now',
        click: () => this.callbacks.onRefreshLimits(),
      },
      { type: 'separator' },
      {
        label: 'Quit Meowtron & Close Instances',
        click: () => this.callbacks.onQuitAll(),
      },
    ]);

    this.tray.setContextMenu(contextMenu);
  }

  public createBadgeIcon(letter: string, hexColor: string): NativeImage {
    const cleanLetter = (letter || 'M').slice(0, 1).toUpperCase();
    const helperPath = this.resolveRustHelperPath();
    if (helperPath) {
      try {
        const rgbaBuffer = execFileSync(helperPath, ['badge', cleanLetter, hexColor], {
          timeout: 1500,
        });
        if (rgbaBuffer.length === 32 * 32 * 4) {
          return nativeImage.createFromBuffer(rgbaBuffer, { width: 32, height: 32 });
        }
      } catch {
        // Fallback to pure JS RGBA rasterizer
      }
    }

    const rgba = this.renderBadgeRgbaFallback(cleanLetter, hexColor);
    return nativeImage.createFromBuffer(rgba, { width: 32, height: 32 });
  }

  private resolveRustHelperPath(): string | null {
    const exeName = process.platform === 'win32' ? 'meowtron-helper.exe' : 'meowtron-helper';
    const candidates = [
      path.join(process.resourcesPath || '', 'native', exeName),
      path.join(__dirname, '..', 'native', 'bin', exeName),
      path.join(app.getAppPath(), 'native', 'bin', exeName),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) return candidate;
    }
    return null;
  }

  private renderBadgeRgbaFallback(letter: string, hexColor: string): Buffer {
    const size = 32;
    const buf = Buffer.alloc(size * size * 4);
    const clean = hexColor.replace('#', '');
    const r = parseInt(clean.slice(0, 2) || '2D', 16) || 45;
    const g = parseInt(clean.slice(2, 4) || 'D4', 16) || 212;
    const b = parseInt(clean.slice(4, 6) || 'BF', 16) || 191;

    const glyphs: Record<string, number[]> = {
      A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
      B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
      C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
      D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
      E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
      F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
      G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
      H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
      I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
      J: [0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0c],
      K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
      L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
      M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
      N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
      O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
      P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
      Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
      R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
      S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
      T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
      U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
      V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
      W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
      X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
      Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
      Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
    };
    const bitmap = glyphs[letter] || glyphs.M;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const dx = x < 6 ? 6 - x : x >= size - 6 ? x - (size - 7) : 0;
        const dy = y < 6 ? 6 - y : y >= size - 6 ? y - (size - 7) : 0;
        const dist = Math.hypot(dx, dy);
        if (dist <= 6.2) {
          const alpha = dist > 5.2 ? Math.max(0, Math.min(255, Math.round((6.2 - dist) * 255))) : 255;
          const border = dist > 4.6;
          buf[idx] = border ? Math.round(r * 0.65) : r;
          buf[idx + 1] = border ? Math.round(g * 0.65) : g;
          buf[idx + 2] = border ? Math.round(b * 0.65) : b;
          buf[idx + 3] = alpha;

          if (x >= 8 && x < 23 && y >= 5 && y < 26) {
            const gx = Math.floor((x - 8) / 3);
            const gy = Math.floor((y - 5) / 3);
            if (((bitmap[gy] >> (4 - gx)) & 1) === 1) {
              buf[idx] = 255;
              buf[idx + 1] = 255;
              buf[idx + 2] = 255;
              buf[idx + 3] = 255;
            }
          }
        }
      }
    }
    return buf;
  }

  public destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}
