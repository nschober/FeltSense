# FeltSense — Desktop Poker Coach

**MIT License** · Designed by **IFixBrokeStuff** · Coded by **Gemini 4 Hydrogen**

FeltSense is a standalone poker coaching app with a **built-in AI card & pot reader** (`tesseract.js` + Canvas suit recognition), a real-time Monte Carlo odds & hand strength calculator, and an opponent archetype profiler—all bundled in one package with no browser or external API key required. See **[WIKI.md](./WIKI.md)** (or the **Wiki** tab inside the app) for full documentation on layouts, live capture, and strategy tools.

## Build & Install the Windows App (`.exe`)

Run on Windows (Node.js `v20+` installed):

1. Double-click `build-windows-installer.bat` (or run in PowerShell / Command Prompt):
   ```bash
   npm install
   npm run dist:win
   ```
2. Run the generated installer inside `release\FeltSense Setup 1.0.0.exe` (or the portable binary `release\FeltSense 1.0.0.exe`).
3. Launch **FeltSense** from your Desktop or Start Menu—it opens in its own standalone window with a native poker-table screen picker and **Help → About FeltSense & Credits**.

## Run Directly in Desktop Window (Dev)
```bash
npm run electron:start
```

## Run Local Web Server
```bash
npm run dev
```
