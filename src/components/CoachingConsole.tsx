import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ChatMessage,
  CoachingStyle,
  EngineMode,
  GameFormat,
  PokerAction,
  TableAnalysis,
} from '../types/poker';
import { PlayingCard } from './PlayingCard';

interface CoachingConsoleProps {
  analysis: TableAnalysis | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  engineMode: EngineMode;
  onEngineModeChange: (mode: EngineMode) => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  gameFormat: GameFormat;
  coachingStyle: CoachingStyle;
  onGameFormatChange: (fmt: GameFormat) => void;
  onCoachingStyleChange: (style: CoachingStyle) => void;
  fourColorDeck: boolean;
  onToggleFourColor: () => void;
  onDeepAnalyze: () => void;
  chatMessages: ChatMessage[];
  isAsking: boolean;
  onAskQuestion: (question: string) => void;
}

const ACTION_STYLES: Record<PokerAction, { text: string; bg: string; label: string }> = {
  RAISE: { text: 'text-emerald-300', bg: 'bg-emerald-500/15 border-emerald-500/40', label: 'Raise' },
  BET: { text: 'text-emerald-300', bg: 'bg-emerald-500/15 border-emerald-500/40', label: 'Bet' },
  ALL_IN: { text: 'text-emerald-200', bg: 'bg-emerald-500/20 border-emerald-400/50', label: 'All-In' },
  CALL: { text: 'text-sky-300', bg: 'bg-sky-500/15 border-sky-500/40', label: 'Call' },
  CHECK: { text: 'text-sky-300', bg: 'bg-sky-500/15 border-sky-500/40', label: 'Check' },
  FOLD: { text: 'text-rose-300', bg: 'bg-rose-500/15 border-rose-500/40', label: 'Fold' },
  WAIT: { text: 'text-amber-300', bg: 'bg-amber-500/15 border-amber-500/40', label: 'Wait' },
};

const QUICK_QUESTIONS = [
  'What if villain raises?',
  'Should I size up for value?',
  'What hands am I beating?',
];

export const CoachingConsole: React.FC<CoachingConsoleProps> = ({
  analysis,
  isAnalyzing,
  analysisError,
  engineMode,
  onEngineModeChange,
  voiceEnabled,
  onToggleVoice,
  gameFormat,
  coachingStyle,
  onGameFormatChange,
  onCoachingStyleChange,
  fourColorDeck,
  onToggleFourColor,
  onDeepAnalyze,
  chatMessages,
  isAsking,
  onAskQuestion,
}) => {
  const [questionInput, setQuestionInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim() || isAsking) return;
    onAskQuestion(questionInput.trim());
    setQuestionInput('');
  };

  const actionMeta = analysis
    ? ACTION_STYLES[analysis.recommendedAction] || ACTION_STYLES.WAIT
    : null;

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#121820] flex flex-col overflow-hidden">
      {/* Coaching Config Strip */}
      <div className="p-4 border-b border-slate-800/80 bg-[#10151D] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-100">Live Coach</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleFourColor}
              className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#0B0F14] text-xs text-slate-300 hover:text-white transition-colors"
            >
              {fourColorDeck ? '4-Color Deck' : '2-Color Deck'}
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-colors ${
                voiceEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#0B0F14] text-slate-400 hover:text-slate-200'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#0B0F14] border border-slate-800 p-0.5">
          {(
            [
              { id: 'builtin', label: 'Built-in AI' },
              { id: 'turbo', label: 'Cloud Turbo' },
              { id: 'deep', label: 'Cloud Deep' },
            ] as const
          ).map((eng) => (
            <button
              key={eng.id}
              type="button"
              onClick={() => onEngineModeChange(eng.id)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                engineMode === eng.id
                  ? 'bg-slate-800 text-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {eng.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Game format"
            value={gameFormat}
            onChange={(e) => onGameFormatChange(e.target.value as GameFormat)}
            className="h-8 rounded-md border border-slate-800 bg-[#0B0F14] px-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            {(['Cash 6-Max', 'Cash 9-Max', 'MTT', 'Spin & Go'] as const).map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt}
              </option>
            ))}
          </select>

          <select
            aria-label="Coaching style"
            value={coachingStyle}
            onChange={(e) => onCoachingStyleChange(e.target.value as CoachingStyle)}
            className="h-8 rounded-md border border-slate-800 bg-[#0B0F14] px-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            {(['Balanced GTO', 'Exploitative', 'Aggressive'] as const).map((style) => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Advice Body */}
      <div className="p-4 space-y-4 flex-1">
        {analysisError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {analysisError}
          </div>
        )}

        {isAnalyzing && !analysis && (
          <div className="space-y-3 animate-pulse">
            <div className="h-14 rounded-lg bg-slate-800/70" />
            <div className="h-4 w-3/4 rounded bg-slate-800/60" />
            <div className="h-4 w-5/6 rounded bg-slate-800/60" />
            <div className="h-4 w-2/3 rounded bg-slate-800/60" />
          </div>
        )}

        {!analysis && !isAnalyzing && (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">Ready to read your table</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Share your screen, paste a screenshot, or click a practice spot on the left to get
              real-time play recommendations and leak warnings.
            </p>
          </div>
        )}

        {analysis && (
          <>
            {/* Recommended Play Directive */}
            <div className={`rounded-lg border p-3.5 ${actionMeta?.bg}`}>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className={`text-xl font-bold tracking-tight ${actionMeta?.text}`}>
                    {actionMeta?.label}
                  </span>
                  {analysis.sizing && analysis.sizing !== 'N/A' && (
                    <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                      {analysis.sizing}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">
                  {analysis.confidence} confidence
                </span>
              </div>

              <p className="mt-1.5 text-sm text-slate-100 leading-snug">
                {analysis.actionSummary}
              </p>
            </div>

            {/* Table Readout Summary */}
            {analysis.tableDetected && (
              <div className="space-y-3 pb-3 border-b border-slate-800/80">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{analysis.gameType}</span>
                  <span aria-hidden="true">·</span>
                  <span>{analysis.street}</span>
                  <span aria-hidden="true">·</span>
                  <span>Hero {analysis.heroPosition}</span>
                  {analysis.stakes !== 'Unknown' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{analysis.stakes}</span>
                    </>
                  )}
                </div>

                {(analysis.heroCards.length > 0 || analysis.boardCards.length > 0) && (
                  <div className="flex flex-wrap items-center gap-4">
                    {analysis.heroCards.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 mr-1">Hero</span>
                        {analysis.heroCards.map((c, idx) => (
                          <PlayingCard
                            key={`coach-hero-${idx}-${c}`}
                            code={c}
                            size="sm"
                            fourColor={fourColorDeck}
                          />
                        ))}
                      </div>
                    )}
                    {analysis.boardCards.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 mr-1">Board</span>
                        {analysis.boardCards.map((c, idx) => (
                          <PlayingCard
                            key={`coach-board-${idx}-${c}`}
                            code={c}
                            size="sm"
                            fourColor={fourColorDeck}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div>
                    <div className="text-slate-500">Pot</div>
                    <div className="font-mono font-medium text-slate-200 tabular-nums mt-0.5">
                      {analysis.potSize}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">To Call</div>
                    <div className="font-mono font-medium text-slate-200 tabular-nums mt-0.5">
                      {analysis.toCall}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Eff. Stack</div>
                    <div className="font-mono font-medium text-slate-200 tabular-nums mt-0.5">
                      {analysis.effectiveStack}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Strategic Reasoning */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300">Why this play</h3>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onDeepAnalyze}
                  className="text-xs text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
                >
                  {isAnalyzing
                    ? 'Thinking...'
                    : engineMode === 'builtin'
                    ? 'Cloud Deep Read'
                    : 'Run deeper solver read'}
                </button>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                {analysis.reasoning.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
              {analysis.tableNote && (
                <p className="text-[11px] font-mono text-slate-400 pt-1 leading-relaxed">
                  {analysis.tableNote}
                </p>
              )}
            </div>

            {/* Exploitative Adjustment */}
            {analysis.alternativePlay && (
              <div className="pt-2 border-t border-slate-800/80">
                <div className="text-xs font-semibold text-slate-300 mb-1">
                  Exploitative Adjustment
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{analysis.alternativePlay}</p>
              </div>
            )}

            {/* Leak Warning */}
            {analysis.leakWarning && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-200 leading-relaxed">
                  <span className="font-semibold">Leak Alert: </span>
                  {analysis.leakWarning}
                </div>
              </div>
            )}
          </>
        )}

        {/* Follow-up Q&A */}
        <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
          <div className="text-xs font-semibold text-slate-300">Ask Coach About This Spot</div>

          {chatMessages.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-slate-800/80 text-slate-100 ml-6'
                      : 'bg-[#0B0F14] border border-slate-800 text-slate-300 mr-4 whitespace-pre-line'
                  }`}
                >
                  {msg.text}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isAsking}
                onClick={() => onAskQuestion(q)}
                className="px-2 py-1 rounded border border-slate-800 bg-[#0B0F14] text-[11px] text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Ask why, sizing, or villain range..."
              className="flex-1 h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={!questionInput.trim() || isAsking}
              aria-label="Send question"
              className="h-9 px-3 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
};
