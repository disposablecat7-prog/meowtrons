# Meowtron — Claude Desktop Multi-Instance Manager for Windows

Meowtron is a lightweight, multi-instance desktop manager and Windows system tray switcher built with **Electron**, **React**, **TypeScript**, **Tailwind CSS**, a size-optimized **Rust** helper binary (`meowtron-helper.exe`), and **`electron-builder`** (`nsis` installer + `portable` `.exe`).

## Project Structure

```text
meowtron/
├── package.json                 # Dependencies, build scripts, and electron-builder NSIS + Portable config
├── vite.config.ts               # Vite bundler for React renderer
├── tailwind.config.js           # Dark slate/teal theme tokens (#0B1619, #112226, #2DD4BF, #D97706)
├── postcss.config.js
├── tsconfig.json
├── index.html
├── build/
│   └── icon.ico                 # Multi-resolution Windows application icon (16x16 to 256x256)
├── scripts/
│   └── copy-native.js           # Copies compiled Rust release binary into native/bin/
├── native/                      # Size-optimized Rust native helper (opt-level="z", LTO, stripped)
│   ├── Cargo.toml
│   └── src/
│       ├── lib.rs               # Fast JSONL token log aggregator & 32x32 RGBA badge rasterizer
│       └── main.rs              # CLI entrypoint invoked by Electron main process
├── electron/
│   ├── tsconfig.json
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── storage.ts               # Isolated profile directories, Windows DPAPI safeStorage, backup/restore
│   ├── usageTracker.ts          # Direct per-session Claude quota polling, pace ticks, 80%/95% toasts
│   ├── tray.ts                  # Dynamic Windows tray badge switcher & parallel window launcher
│   ├── preload.ts               # Context-isolated IPC bridge (window.meowtron)
│   └── main.ts                  # Concurrent BrowserWindow manager (no single-instance lock)
└── src/
    ├── main.tsx
    ├── index.css
    ├── types.ts
    ├── i18n.ts                  # 4-language localization (English, Spanish, French, German)
    ├── App.tsx                  # Top icon navigation bar & view router
    └── components/
        ├── AccountsTab.tsx      # Create/edit profiles, launch side-by-side, Cowork folder isolation
        ├── UsageTab.tsx         # Limits Left (5h + Weekly + pace ticks) & Token Details heatmap
        ├── SessionsTab.tsx      # Active parallel windows & per-account pinned chats/projects
        ├── UpdatesTab.tsx       # Version matrix, outdated badges & confirmation-gated Update All
        ├── SettingsTab.tsx      # i18n switcher, global shortcuts, tray controls, JSON/ZIP backup
        └── QuickOverlay.tsx     # Floating QuickPrompt & QuickAsk input bound to active account
```

## Step-by-Step Windows Build Commands

Prerequisites on Windows 10/11 (x64):
- **Node.js 18+** (`node -v`)
- **Rust toolchain** (`rustup` / `cargo --version`) for compiling the lightweight native helper binary

```powershell
# 1. Install Node.js dependencies
npm install

# 2. Compile the size-optimized Rust helper, Electron main process, and React UI
npm run build

# 3. Package into Windows NSIS Installer and Portable .exe inside dist/
npm run dist:win
```

*(Optional: If building on a machine without Rust installed, run `npm run dist:win:no-rust` — Electron automatically uses its built-in TypeScript fallback for log aggregation and tray badge rasterization.)*

### Output Artifacts in `dist/`
- `dist/Meowtron-1.2.0-x64-nsis.exe` — Standard Windows NSIS installer with Desktop & Start Menu shortcuts
- `dist/Meowtron-1.2.0-portable.exe` — Standalone single-file portable Windows executable
