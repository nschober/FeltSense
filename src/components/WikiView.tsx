import React, { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';

interface WikiSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  blocks: Array<{
    heading?: string;
    body?: string;
    bullets?: string[];
    code?: string;
  }>;
}

const WIKI_SECTIONS: WikiSection[] = [
  {
    id: 'overview',
    number: '01',
    title: 'What FeltSense Does',
    summary:
      'FeltSense is an all-in-one live poker coach, real-time odds calculator, and opponent profiler that runs locally or inside its own standalone Windows desktop window.',
    blocks: [
      {
        body: 'Built to sit beside or underneath your poker table without needing third-party trackers or cloud API keys, FeltSense combines four tightly integrated modules into a single self-contained app:',
        bullets: [
          'Built-in AI Table Reader: Uses an offline OCR and suit-geometry engine bundled directly inside the app to read hole cards, community board cards, pot size, call amount, and table actions straight from your screen or clipboard.',
          'Real-Time Poker Odds & Hand Strength Calculator: Evaluates exact 5-to-7 card made hands, counts clean outs, computes Rule of 4 and 2 percentages, and simulates Monte Carlo win/tie equity adjusted for your opponent’s archetype.',
          'Opponent Archetype Profiler: Automatically records raises, bets, calls, and limps across hands, calculates VPIP and Aggression frequencies, classifies players (TAG, LAG, Tight-Passive, Loose-Passive, Maniac), and feeds tailored exploit guidance straight into your live decision.',
          'Hand Log & Session Leak Review: Saves snapshots of every analyzed decision so you can filter by street, inspect past spots, and generate an actionable leak audit after your session.',
        ],
      },
    ],
  },
  {
    id: 'layouts',
    number: '02',
    title: 'Three Workspace Layout Designs',
    summary:
      'Switch between Normal Screen, Full Screen, and Split (Poker Game on Top) right above the Live Table workspace or from the Electron Layout menu.',
    blocks: [
      {
        heading: '1. Normal Screen',
        body: 'A balanced two-column desktop workspace (1440px max width). Your Table Feed, Real-Time Odds Calculator, and Opponent Profiler sit on the left while the Live Coach console stays sticky on the right.',
      },
      {
        heading: '2. Full Screen',
        body: 'Expands edge-to-edge across your entire monitor and triggers native browser/desktop fullscreen mode. Odds Calculator and Opponent Profiler arrange side-by-side beneath the wider table feed so widescreen monitors show everything without scrolling.',
      },
      {
        heading: '3. Split Screen (Poker Game on Top)',
        body: 'Designed specifically so you can see both your poker game and FeltSense simultaneously while keeping the poker game on top:',
        bullets: [
          'Inside the FeltSense app: Pins the live Poker Table Feed at the very top of the window (sticky) with a quick action banner, while placing Live Coach, Odds Calculator, and Opponent Profiler in a horizontal three-panel dock right underneath.',
          'Inside the Windows Desktop App (.exe): Automatically unpins FeltSense from Always-On-Top (so your poker client window always stays on top when you click to act) and docks FeltSense neatly into the bottom 46% of your screen, leaving the entire top 54% unobstructed for your poker table.',
        ],
      },
    ],
  },
  {
    id: 'quickstart',
    number: '03',
    title: 'Quick Start: Watching a Live Table',
    summary:
      'Capture any poker window, paste screenshots, or test with built-in practice tables in seconds.',
    blocks: [
      {
        heading: 'Step 1 — Connect Your Table',
        bullets: [
          'Desktop App (Recommended): Click Share Screen in the top right and select your poker client window or monitor from the native FeltSense source picker.',
          'Web Browser: Click Share Screen and select the poker tab or window. If you are viewing inside an embedded preview iframe, click Open in New Tab first so browser screen-capture permissions work.',
          'Quick Snapshots & Practice: Drag-and-drop an image file, press Ctrl+V anywhere to paste a screenshot, or click one of the three practice table spots to see instant coaching immediately.',
        ],
      },
      {
        heading: 'Step 2 — Use Crop Table for Accurate Reads',
        body: 'If you share an entire monitor or have multiple tables open, click Crop Table in the Table Feed toolbar and drag a tight box around a single poker table. Cropping boosts card OCR accuracy and focuses pixel-change detection purely on that table.',
      },
      {
        heading: 'Step 3 — Choose Watch Cadence',
        bullets: [
          'Auto (Smart Watch): Continuously compares frames at low CPU cost and triggers a fresh read whenever new cards are dealt or action buttons change.',
          '2s / 4s / 8s / 15s: Polls the shared region on a fixed timer.',
          'Manual: Only analyzes when you click Analyze Frame or press Space / A.',
        ],
      },
    ],
  },
  {
    id: 'engines',
    number: '04',
    title: 'Built-in AI vs Cloud Vision Engines',
    summary:
      'Runs 100% offline out of the box with Built-in AI, with optional Cloud Turbo and Cloud Deep modes.',
    blocks: [
      {
        bullets: [
          'Built-in AI (Default, Offline): Uses bundled Tesseract LSTM OCR and Canvas pixel-geometry detection—including overlapping hole cards, touching board cards, and 2-color or 4-color solid decks. Zero external API keys or internet requests required.',
          'Cloud Turbo / Cloud Deep: Optional server-side vision modes (requires GEMINI_API_KEY in server environment, or LOCAL_VISION_URL for a local Ollama vision model such as qwen2.5vl:7b) for reading heavily stylized tables or complex multi-way side pots.',
          'Diagnostic Overlay: Green boxes highlight detected hero hole cards and sky-blue boxes highlight community board cards directly over the Table Feed so you can immediately verify what FeltSense is reading.',
        ],
      },
    ],
  },
  {
    id: 'odds',
    number: '05',
    title: 'Real-Time Odds & Hand Strength Calculator',
    summary:
      'Calculates made-hand rank, outs, pot odds, equity edge, and instant EV recommendations—automatically from screen reads or manually via card clicks.',
    blocks: [
      {
        bullets: [
          'Automatic Sync & Manual Override: Whenever a frame is read, Hero cards, Board cards, Pot, and To Call sync directly into the calculator. Click any card slot to swap cards manually and press Update Local Advice to recalculate in under 5 milliseconds.',
          'Hand Strength & Outs: Displays your exact made hand (e.g., Top Two Pair, Set, Nut Flush) and counts clean outs to a Flush, Open-Ended Straight, Gutshot, or Overcards along with Rule of 4 and 2 hit probabilities.',
          'Pot Odds vs Equity Edge: Compares your Required Equity (Call / (Pot + Call)) against simulated Win + 0.5*Tie equity weighted by the selected opponent archetype, showing your exact +EV or -EV percentage edge.',
        ],
      },
    ],
  },
  {
    id: 'opponents',
    number: '06',
    title: 'Opponent Profiler & Archetype Exploits',
    summary:
      'Tracks betting tendencies across hands and converts raw frequencies into concrete exploitative strategy.',
    blocks: [
      {
        bullets: [
          'Tight-Aggressive (TAG): Selective range, aggressive when entering pots. Avoid paying off large turn/river raises with one-pair hands; attack their blinds with wide steals.',
          'Loose-Aggressive (LAG): Wide opening and bluffing range. Trap with strong top-pair+ hands, let them barrel into you, and call down lighter on dry boards.',
          'Tight-Passive (Nit): Only enters pots with premiums and rarely bluffs. C-bet high frequency on dry flops when checked to, and fold marginal bluff-catchers immediately when they raise.',
          'Loose-Passive (Calling Station): Calls too wide with weak draws and bottom pairs. Stop bluffing multi-street and size your value bets up (66–80% pot) with strong hands.',
          'Maniac: Hyper-aggressive raises with any two cards. Tighten up preflop, avoid folding strong top pair, and let them punt chips into your made hands.',
        ],
        body: 'Click Target Range on any tracked player card to lock their archetype range directly into the Real-Time Odds Calculator and Live Coach.',
      },
    ],
  },
  {
    id: 'shortcuts-install',
    number: '07',
    title: 'Shortcuts, Voice Coaching & Windows Installer',
    summary:
      'Run hands-free with audio directives, review leaks after sessions, and package into a standalone Windows .exe.',
    blocks: [
      {
        bullets: [
          'Space or A: Instantly capture and analyze the current frame.',
          'Ctrl+V: Paste any poker table screenshot directly from your clipboard.',
          'Voice On/Off: Reads recommended plays and sizing aloud using built-in speech synthesis so you do not have to look away from the felt.',
          '4-Color / 2-Color Deck Toggle: Switches display card suits between 4-color (black spades, red hearts, blue diamonds, green clubs) and classic 2-color.',
        ],
      },
      {
        heading: 'Building the Windows Desktop Installer (.exe)',
        body: 'FeltSense ships with an Electron desktop shell and Windows NSIS installer configuration under the MIT License (Designed by IFixBrokeStuff, Coded by Gemini 4 Hydrogen):',
        code: 'npm install\nnpm run dist:win\n# Or double-click build-windows-installer.bat on Windows',
      },
    ],
  },
];

export const WikiView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(WIKI_SECTIONS[0].id);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WIKI_SECTIONS;
    return WIKI_SECTIONS.filter((sec) => {
      const text = [
        sec.title,
        sec.summary,
        ...sec.blocks.map((b) => [b.heading, b.body, ...(b.bullets || []), b.code].join(' ')),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [query]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Contents Index */}
      <aside className="lg:col-span-3 lg:sticky lg:top-5 rounded-xl border border-slate-800 bg-[#121820] p-4 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800/80">
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100">FeltSense Wiki</h2>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guide..."
            className="w-full h-8 rounded-md border border-slate-800 bg-[#0B0F14] pl-8 pr-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <nav className="space-y-1" aria-label="Wiki chapters">
          {filteredSections.map((sec) => (
            <a
              key={sec.id}
              href={`#wiki-${sec.id}`}
              onClick={() => setActiveId(sec.id)}
              className={`flex items-baseline gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                activeId === sec.id
                  ? 'bg-slate-800/90 text-emerald-400 font-medium'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
              }`}
            >
              <span className="font-mono tabular-nums text-[11px] text-slate-500">{sec.number}.</span>
              <span className="truncate">{sec.title}</span>
            </a>
          ))}
        </nav>

        <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-500 leading-relaxed">
          <div>Designed by IFixBrokeStuff</div>
          <div>Coded by Gemini 4 Hydrogen</div>
          <div className="mt-0.5">MIT License</div>
        </div>
      </aside>

      {/* Right Documentation Body */}
      <div className="lg:col-span-9 space-y-5">
        <header className="rounded-xl border border-slate-800 bg-[#121820] p-6">
          <div className="text-xs text-slate-400 mb-1.5">
            Documentation · Live Poker Coach · MIT License
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            FeltSense User Guide &amp; Reference Wiki
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-3xl">
            Everything FeltSense does—from offline Built-in AI card reading and the three workspace
            layouts (including Split Screen keeping your poker game on top) to live Monte Carlo
            equity, opponent profiling, and packaging the Windows desktop installer.
          </p>
        </header>

        {filteredSections.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#121820] p-10 text-center text-xs text-slate-400">
            No wiki sections matched &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredSections.map((sec) => (
            <article
              key={sec.id}
              id={`wiki-${sec.id}`}
              className="rounded-xl border border-slate-800 bg-[#121820] p-6 space-y-4 scroll-mt-5"
            >
              <div className="pb-3 border-b border-slate-800/80">
                <h2 className="text-lg font-semibold text-slate-100">
                  <span className="font-mono tabular-nums text-emerald-400 mr-2">{sec.number}.</span>
                  {sec.title}
                </h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">{sec.summary}</p>
              </div>

              <div className="space-y-4">
                {sec.blocks.map((block, bIdx) => (
                  <div key={bIdx} className="space-y-2">
                    {block.heading && (
                      <h3 className="text-sm font-semibold text-slate-200">{block.heading}</h3>
                    )}
                    {block.body && (
                      <p className="text-sm text-slate-300 leading-relaxed">{block.body}</p>
                    )}
                    {block.bullets && (
                      <ul className="space-y-1.5 text-sm text-slate-300 leading-relaxed list-disc pl-5">
                        {block.bullets.map((item, iIdx) => (
                          <li key={iIdx}>{item}</li>
                        ))}
                      </ul>
                    )}
                    {block.code && (
                      <pre className="rounded-lg border border-slate-800 bg-[#0B0F14] p-3.5 text-xs font-mono text-emerald-300 overflow-x-auto">
                        {block.code}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
