export type GameFormat = 'Cash 6-Max' | 'Cash 9-Max' | 'MTT' | 'Spin & Go';

export type CoachingStyle = 'Balanced GTO' | 'Exploitative' | 'Aggressive';

export type WatchInterval = 'smart' | '2s' | '4s' | '8s' | '15s' | 'manual';

export type EngineMode = 'builtin' | 'turbo' | 'deep';

export type LayoutMode = 'normal' | 'fullscreen' | 'split-top';

export type PokerAction =
  | 'FOLD'
  | 'CHECK'
  | 'CALL'
  | 'BET'
  | 'RAISE'
  | 'ALL_IN'
  | 'WAIT';

export type OpponentArchetype =
  | 'Tight-Aggressive'
  | 'Loose-Aggressive'
  | 'Tight-Passive'
  | 'Loose-Passive'
  | 'Maniac'
  | 'Unknown';

export interface ObservedOpponent {
  seatOrName: string;
  position: string;
  stackBB: string;
  observedAction: string;
  street: string;
  impliedArchetype: OpponentArchetype;
  aggressionSignal: 'Passive' | 'Balanced' | 'Aggressive' | 'Hyper-Aggressive';
  loosenessSignal: 'Tight' | 'Normal' | 'Loose';
  exploitativeTip: string;
}

export interface OpponentProfile {
  id: string;
  name: string;
  position: string;
  archetype: OpponentArchetype;
  handsObserved: number;
  voluntaryActions: number; // VPIP-like counter
  aggressiveActions: number; // PFR / Bet / Raise counter
  passiveActions: number; // Call / Check / Limp counter
  foldActions: number;
  recentActions: Array<{
    timestamp: number;
    street: string;
    action: string;
  }>;
  notes: string;
  tailoredAdvice: string;
  lastUpdated: number;
}

export interface TableAnalysis {
  tableDetected: boolean;
  gameType: string;
  stakes: string;
  street: 'Preflop' | 'Flop' | 'Turn' | 'River' | 'Showdown' | 'Unknown';
  heroPosition: string;
  heroCards: string[];
  boardCards: string[];
  potSize: string;
  toCall: string;
  effectiveStack: string;
  potOddsPct: number | null;
  spr: number | null;
  estimatedEquityPct: number | null;
  recommendedAction: PokerAction;
  sizing: string;
  confidence: 'High' | 'Medium' | 'Low';
  actionSummary: string;
  reasoning: string[];
  alternativePlay: string;
  leakWarning: string | null;
  tableNote: string;
  opponents: ObservedOpponent[];
  detectedBoxes?: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    group: 'hero' | 'board';
  }>;
}

export interface HandLogEntry {
  id: string;
  timestamp: number;
  source: 'screen' | 'upload' | 'paste' | 'sample';
  thumbnailDataUrl: string;
  analysis: TableAnalysis;
  gameFormat: GameFormat;
  coachingStyle: CoachingStyle;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface LeakAuditReport {
  sessionSummary: string;
  strengths: string[];
  leaks: Array<{
    title: string;
    severity: 'High' | 'Medium' | 'Low';
    pattern: string;
    adjustment: string;
  }>;
  drillRecommendation: string;
}

export interface CropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}
