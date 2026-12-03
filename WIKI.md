# FeltSense Wiki — Complete Guide & Reference

**MIT License** · Designed by **IFixBrokeStuff** · Coded by **Gemini 4 Hydrogen**

FeltSense is a standalone poker coaching application that watches your poker table, reads your cards and pot odds in real time, profiles opponents by betting patterns, and delivers instant GTO and exploitative play recommendations.

---

## 1. What FeltSense Does

FeltSense combines four real-time tools inside one self-contained desktop or browser window:

1. **Built-in AI Table Reader (`src/utils/builtInVision.ts`)**: Bundled offline Tesseract LSTM OCR and Canvas card-geometry detection read hole cards (including overlapping cards), flop/turn/river board cards (2-color and 4-color decks), pot sizes, call amounts, and seat actions with no API key required.
2. **Real-Time Odds & Hand Strength Calculator (`src/utils/pokerOdds.ts`)**: Evaluates exact 5–7 card hand strength, counts clean drawing outs (Flush, Open-Ended Straight, Gutshot, Overcards) with Rule of 4 and 2 hit rates, and runs archetype-weighted Monte Carlo simulations to compare your win/tie equity against pot odds.
3. **Opponent Archetype Profiler (`src/utils/opponentTracker.ts`)**: Automatically logs raises, bets, calls, and limps across analyzed spots, calculates VPIP and Aggression %, classifies players into **Tight-Aggressive**, **Loose-Aggressive**, **Tight-Passive**, **Loose-Passive**, or **Maniac**, and updates tailored exploit tips.
4. **Hand Log & Session Leak Review**: Stores analyzed spots locally so you can search/filter by street, reload any spot onto the table, or run a Session Leak Audit.

---

## 2. Workspace Layout Designs

Switch between the 3 layouts at any time using the **Layout** selector above the Live Table workspace (or via **Layout** in the desktop app menu):

| Layout Mode | How It Works | Best For |
| :--- | :--- | :--- |
| **Normal Screen** | Balanced two-column desk (`1440px` centered): Table Feed, Odds Calculator, and Opponent Profiler on the left; sticky Live Coach on the right. | Standard single-table review or dual-monitor setups. |
| **Full Screen** | Expands edge-to-edge across the entire viewport and enters native fullscreen mode, arranging Odds Calculator and Opponent Profiler side-by-side beneath the table feed. | Large monitors and deep study sessions. |
| **Split Screen (Poker Game on Top)** | Pins the **Poker Table Feed on top** and docks Live Coach, Odds Calculator, and Opponent Profiler in a 3-column strip underneath. In the Windows desktop app, FeltSense also docks to the bottom 46% of your monitor with `alwaysOnTop` disabled so your live poker game window stays on top in the upper half. | Playing live on a single monitor while seeing both the poker game and FeltSense at once. |

---

## 3. Quick Start: Watching a Live Poker Table

### Connecting Your Table
- **Desktop App (`.exe`)**: Click **Share Screen** and pick your poker table window or monitor from the built-in window picker.
- **Web Browser**: Click **Share Screen** and select the poker tab or window. If running inside an embedded preview iframe, click **Open in New Tab** first so browser screen-capture permissions work.
- **Screenshots & Practice Spots**: Drag-and-drop any PNG/JPG screenshot, press `Ctrl+V` anywhere to paste from clipboard, or click one of the 3 practice spots in the empty state.

### Cropping for Highest Accuracy
If you share a whole monitor or play multiple tables:
1. Click **Crop Table** in the Table Feed toolbar.
2. Drag a box tightly around a single poker table.
3. FeltSense highlights recognized **hero cards (green)** and **board cards (blue)** directly over the preview stage.

### Watch Cadence
- **Auto**: Smart frame-diff polling triggers a fresh analysis whenever new cards appear or betting buttons change.
- **2s / 4s / 8s / 15s**: Fixed timer capture.
- **Manual**: Captures only when you click **Analyze Frame** or press **`Space`** / **`A`**.

---

## 4. Vision Engines (Built-in AI vs Cloud Modes)

- **Built-in AI (Default)**: 100% local and offline using bundled `/tesseract` WASM + English traineddata. Ideal for low-latency play without cloud credentials.
- **Cloud Turbo / Cloud Deep**: Optional server-side vision modes using `@google/genai` (requires `GEMINI_API_KEY` on the server) or a local Ollama vision model (`LOCAL_VISION_URL` in `.env`) for heavily stylized tables.

---

## 5. Real-Time Poker Odds & Hand Strength Calculator

Every analyzed frame automatically populates **Hero Cards**, **Board Cards**, **Pot**, and **To Call**:
- Click any card slot to swap cards manually (4-color or 2-color deck) and click **Update Local Advice** for sub-5ms coaching.
- **Required Equity**: Computed as `To Call / (Pot + To Call) * 100`.
- **EV Edge**: `Hero Equity % - Required Equity %`. Positive edge indicates a profitable call; negative edge warns of an unprofitable chase unless implied odds justify it.

---

## 6. Opponent Archetypes & Tailored Exploits

| Archetype | Typical Signal | How FeltSense Exploits Them |
| :--- | :--- | :--- |
| **Tight-Aggressive (TAG)** | Low VPIP, high Aggression | Respect turn/river raises with one pair; steal blinds frequently. |
| **Loose-Aggressive (LAG)** | High VPIP, high Aggression | Trap with strong top-pair+ hands; call down lighter on dry runouts. |
| **Tight-Passive (Nit)** | Low VPIP, low Aggression | C-bet dry flops aggressively; over-fold marginal bluff-catchers vs raises. |
| **Loose-Passive (Station)** | High VPIP, low Aggression | Cut back on bluffs; size value bets larger (66–80% pot). |
| **Maniac** | Very high VPIP & 3-bet/raise rate | Tighten preflop, then call down strong top-pair+ hands to catch bluffs. |

Click **Target Range** on any opponent to sync their range straight into the Odds Calculator.

---

## 7. Shortcuts, Voice & Windows Installer

- **`Space` / `A`**: Analyze current frame immediately.
- **`Ctrl+V`**: Paste screenshot from clipboard.
- **Voice On/Off**: Speaks recommended action and sizing aloud.
- **Windows Installer (`.exe`)**:
  ```powershell
  npm install
  npm run dist:win
  ```
  Or double-click `build-windows-installer.bat` on Windows to produce `release\FeltSense Setup 1.0.0.exe`.
