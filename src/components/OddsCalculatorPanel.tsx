import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Plus, RefreshCw, Users, Zap } from 'lucide-react';
import type { OpponentArchetype, OpponentProfile, TableAnalysis } from '../types/poker';
import { calculatePokerOdds } from '../utils/pokerOdds';
import { CardPickerPopover, PlayingCard } from './PlayingCard';

interface OddsCalculatorPanelProps {
  analysis: TableAnalysis | null;
  opponents: OpponentProfile[];
  selectedArchetype: OpponentArchetype;
  onSelectArchetype: (arch: OpponentArchetype) => void;
  fourColorDeck: boolean;
  onRunLocalAdvice: (params: {
    heroCards: string[];
    boardCards: string[];
    potStr: string;
    toCallStr: string;
    heroPosition: string;
    opponentsCount: number;
    villainArchetype: OpponentArchetype;
  }) => void;
}

const ARCHETYPES: OpponentArchetype[] = [
  'Unknown',
  'Tight-Aggressive',
  'Loose-Aggressive',
  'Tight-Passive',
  'Loose-Passive',
  'Maniac',
];

export const OddsCalculatorPanel: React.FC<OddsCalculatorPanelProps> = ({
  analysis,
  opponents,
  selectedArchetype,
  onSelectArchetype,
  fourColorDeck,
  onRunLocalAdvice,
}) => {
  const [heroCards, setHeroCards] = useState<string[]>(['Ah', 'Kd']);
  const [boardCards, setBoardCards] = useState<string[]>(['Qs', 'Jd', '4c']);
  const [potInput, setPotInput] = useState<string>('24.50');
  const [toCallInput, setToCallInput] = useState<string>('9.00');
  const [heroPosition, setHeroPosition] = useState<string>('BTN');
  const [opponentsCount, setOpponentsCount] = useState<number>(1);
  const [pickerTarget, setPickerTarget] = useState<{
    group: 'hero' | 'board';
    index: number;
  } | null>(null);
  const [simSeed, setSimSeed] = useState(0);

  // Sync automatically whenever a new vision table frame analysis arrives with detected cards
  useEffect(() => {
    if (!analysis || !analysis.tableDetected || analysis.stakes === 'Local Engine') return;
    if (analysis.heroCards && analysis.heroCards.length === 2) {
      setHeroCards(analysis.heroCards);
    }
    if (analysis.boardCards) {
      setBoardCards(analysis.boardCards.slice(0, 5));
    }
    if (analysis.potSize && analysis.potSize !== 'Unknown') {
      setPotInput(analysis.potSize.replace(/[^0-9.]/g, '') || '0');
    }
    if (analysis.toCall && analysis.toCall !== 'Unknown') {
      setToCallInput(analysis.toCall.replace(/[^0-9.]/g, '') || '0');
    }
    if (analysis.heroPosition && analysis.heroPosition !== 'Unknown') {
      setHeroPosition(analysis.heroPosition);
    }
  }, [analysis]);

  const odds = useMemo(() => {
    void simSeed;
    return calculatePokerOdds({
      heroCardsRaw: heroCards,
      boardCardsRaw: boardCards,
      potStr: potInput,
      toCallStr: toCallInput,
      opponentsCount,
      villainArchetype: selectedArchetype,
      iterations: 1600,
    });
  }, [heroCards, boardCards, potInput, toCallInput, opponentsCount, selectedArchetype, simSeed]);

  const usedCards = [...heroCards, ...boardCards];

  const handleCardPicked = (code: string) => {
    if (!pickerTarget) return;
    if (pickerTarget.group === 'hero') {
      const next = [...heroCards];
      next[pickerTarget.index] = code;
      setHeroCards(next);
    } else {
      const next = [...boardCards];
      if (pickerTarget.index >= next.length) {
        next.push(code);
      } else {
        next[pickerTarget.index] = code;
      }
      setBoardCards(next);
    }
    setPickerTarget(null);
  };

  const verdictColor =
    odds.callVerdict === 'Profitable Call (+EV)'
      ? 'text-emerald-400'
      : odds.callVerdict === 'Fold (-EV)'
      ? 'text-rose-400'
      : odds.callVerdict === 'Marginal / Break-Even'
      ? 'text-amber-400'
      : 'text-slate-300';

  const tierColor =
    odds.handTier === 'Monster' || odds.handTier === 'Strong'
      ? 'text-emerald-400'
      : odds.handTier === 'Made Hand' || odds.handTier === 'Draw'
      ? 'text-sky-400'
      : odds.handTier === 'Marginal'
      ? 'text-amber-400'
      : 'text-slate-400';

  return (
    <section className="rounded-xl border border-slate-800 bg-[#121820] p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <Calculator className="w-4 h-4 text-emerald-400 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-100">Real-Time Odds & Hand Strength</h3>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {odds.street} · {odds.iterations.toLocaleString()} sims
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onRunLocalAdvice({
                heroCards,
                boardCards,
                potStr: potInput,
                toCallStr: toCallInput,
                heroPosition,
                opponentsCount,
                villainArchetype: selectedArchetype,
              })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/50 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          >
            <Zap className="w-3 h-3" />
            <span>Instant Local Advice</span>
          </button>

          <button
            type="button"
            onClick={() => setSimSeed((s) => s + 1)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Recalculate</span>
          </button>
        </div>
      </div>

      {/* Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="text-xs text-slate-400 mb-2 flex items-center justify-between">
            <span>Hero Hand (click card to edit)</span>
            <span className={`font-medium ${tierColor}`}>{odds.madeHandCategory}</span>
          </div>
          <div className="flex items-center gap-2">
            {[0, 1].map((idx) => (
              <PlayingCard
                key={`hero-${idx}`}
                code={heroCards[idx] || 'As'}
                fourColor={fourColorDeck}
                onClick={() => setPickerTarget({ group: 'hero', index: idx })}
              />
            ))}
            <div className="ml-2 min-w-0">
              <div className="text-sm font-semibold text-slate-100 truncate">
                {odds.madeHandLabel}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {odds.drawLabels.length > 0
                  ? odds.drawLabels.join(' · ')
                  : odds.street === 'River'
                  ? 'Final 5-card showdown strength'
                  : 'No active combo/flush/straight draws'}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400 mb-2 flex items-center justify-between">
            <span>Board Cards</span>
            {boardCards.length > 0 && (
              <button
                type="button"
                onClick={() => setBoardCards([])}
                className="text-slate-500 hover:text-slate-300 transition-colors"
              >
                Clear Board
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {boardCards.map((c, idx) => (
              <PlayingCard
                key={`board-${idx}-${c}`}
                code={c}
                fourColor={fourColorDeck}
                onClick={() => setPickerTarget({ group: 'board', index: idx })}
                onRemove={() => setBoardCards((prev) => prev.filter((_, i) => i !== idx))}
              />
            ))}
            {boardCards.length < 5 && (
              <button
                type="button"
                onClick={() => setPickerTarget({ group: 'board', index: boardCards.length })}
                aria-label="Add board card"
                className="h-12 w-9 rounded-md border border-dashed border-slate-700 bg-slate-900/60 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/60 flex items-center justify-center transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {!odds.valid && odds.error && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {odds.error}
        </div>
      )}

      {/* Equity & Pot Odds Comparison */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
        <div>
          <div className="text-xs text-slate-400">Win Equity</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-emerald-400 mt-0.5">
            {odds.valid ? `${odds.winPct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            {odds.valid ? `Tie ${odds.tiePct.toFixed(1)}%` : 'Select cards'}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Pot Odds Needed</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-100 mt-0.5">
            {odds.requiredEquityPct !== null ? `${odds.requiredEquityPct.toFixed(1)}%` : '0.0%'}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            {odds.potNumeric !== null && odds.toCallNumeric !== null && odds.toCallNumeric > 0
              ? `${(odds.potNumeric / odds.toCallNumeric).toFixed(1)} : 1 ratio`
              : 'Facing no bet'}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Outs / Rule of 4&2</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-sky-400 mt-0.5">
            {odds.outsCount > 0 ? `${odds.outsCount} outs` : '0 outs'}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            {odds.ruleOf4And2Pct !== null ? `~${odds.ruleOf4And2Pct}% to hit` : 'Made or river'}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Call Decision</div>
          <div className={`text-sm font-semibold mt-1 ${verdictColor}`}>{odds.callVerdict}</div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
            {odds.evDeltaPct !== null
              ? `${odds.evDeltaPct >= 0 ? '+' : ''}${odds.evDeltaPct.toFixed(1)}% equity edge`
              : 'Check or bet'}
          </div>
        </div>
      </div>

      {/* Equity Visual Bar */}
      {odds.valid && (
        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden flex">
            <div
              className="bg-emerald-500 h-full transition-all duration-200"
              style={{ width: `${odds.winPct}%` }}
            />
            <div
              className="bg-sky-400 h-full transition-all duration-200"
              style={{ width: `${odds.tiePct}%` }}
            />
            <div
              className="bg-slate-700 h-full transition-all duration-200"
              style={{ width: `${odds.losePct}%` }}
            />
          </div>
          {odds.requiredEquityPct !== null && (
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
              <span>Your equity: {(odds.winPct + odds.tiePct * 0.5).toFixed(1)}%</span>
              <span>Break-even threshold: {odds.requiredEquityPct.toFixed(1)}%</span>
            </div>
          )}
        </div>
      )}

      {/* Interactive Bet / Position / Villain Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-800/80">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Position</span>
          <select
            value={heroPosition}
            onChange={(e) => setHeroPosition(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Pot Size</span>
          <input
            type="text"
            value={potInput}
            onChange={(e) => setPotInput(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-2.5 font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Bet to Call</span>
          <input
            type="text"
            value={toCallInput}
            onChange={(e) => setToCallInput(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-2.5 font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>Villains</span>
          </span>
          <select
            value={opponentsCount}
            onChange={(e) => setOpponentsCount(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'Opponent' : 'Opponents'}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 col-span-2 sm:col-span-1">
          <span className="text-[11px] text-slate-400">Villain Range</span>
          <select
            value={selectedArchetype}
            onChange={(e) => onSelectArchetype(e.target.value as OpponentArchetype)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F14] px-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {ARCHETYPES.map((arch) => (
              <option key={arch} value={arch}>
                {arch === 'Unknown' ? 'Any Hand (100%)' : arch}
              </option>
            ))}
            {opponents.length > 0 && (
              <optgroup label="Tracked Opponents">
                {opponents.map((o) => (
                  <option key={o.id} value={o.archetype}>
                    {o.name} ({o.archetype})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      </div>

      {pickerTarget && (
        <CardPickerPopover
          title={
            pickerTarget.group === 'hero'
              ? `Select Hero Card ${pickerTarget.index + 1}`
              : `Select Board Card ${pickerTarget.index + 1}`
          }
          usedCards={usedCards}
          onSelect={handleCardPicked}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </section>
  );
};
