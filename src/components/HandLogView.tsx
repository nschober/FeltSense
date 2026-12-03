import React, { useMemo, useState } from 'react';
import { History, Search, Trash2 } from 'lucide-react';
import type { HandLogEntry, PokerAction } from '../types/poker';
import { PlayingCard } from './PlayingCard';

interface HandLogViewProps {
  hands: HandLogEntry[];
  fourColorDeck: boolean;
  onInspectHand: (entry: HandLogEntry) => void;
  onClearHands: () => void;
}

const ACTION_COLOR: Record<PokerAction, string> = {
  RAISE: 'text-emerald-400',
  BET: 'text-emerald-400',
  ALL_IN: 'text-emerald-300',
  CALL: 'text-sky-400',
  CHECK: 'text-sky-400',
  FOLD: 'text-rose-400',
  WAIT: 'text-amber-400',
};

export const HandLogView: React.FC<HandLogViewProps> = ({
  hands,
  fourColorDeck,
  onInspectHand,
  onClearHands,
}) => {
  const [search, setSearch] = useState('');
  const [streetFilter, setStreetFilter] = useState<string>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hands.filter((h) => {
      if (streetFilter !== 'All' && h.analysis.street !== streetFilter) return false;
      if (!q) return true;
      const haystack = [
        h.analysis.heroCards.join(' '),
        h.analysis.boardCards.join(' '),
        h.analysis.actionSummary,
        h.analysis.recommendedAction,
        h.analysis.heroPosition,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [hands, search, streetFilter]);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#121820] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/80 bg-[#10151D]">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100">Session Hand Log</h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {hands.length} {hands.length === 1 ? 'spot' : 'spots'} recorded
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cards or advice..."
              className="h-8 w-48 rounded-md border border-slate-800 bg-[#0B0F14] pl-8 pr-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B0F14] p-0.5">
            {['All', 'Preflop', 'Flop', 'Turn', 'River'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStreetFilter(st)}
                className={`px-2 py-1 text-xs rounded transition-colors ${
                  streetFilter === st
                    ? 'bg-slate-800 text-emerald-400 font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {hands.length > 0 && (
            <button
              type="button"
              onClick={onClearHands}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-800 bg-[#0B0F14] text-xs text-slate-400 hover:text-rose-400 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {hands.length === 0 ? (
        <div className="py-16 text-center px-6">
          <p className="text-sm font-medium text-slate-300">No hands logged yet</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Every table snapshot analyzed from your screen, clipboard, or practice spots appears here
            so you can revisit tough decisions after the session.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          No logged hands match your current filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-[11px] font-medium text-slate-400 bg-[#0F141B]">
                <th className="py-2.5 px-4">Time</th>
                <th className="py-2.5 px-3">Street</th>
                <th className="py-2.5 px-3">Pos</th>
                <th className="py-2.5 px-3">Hero</th>
                <th className="py-2.5 px-3">Board</th>
                <th className="py-2.5 px-3 text-right">Pot</th>
                <th className="py-2.5 px-3">Advice</th>
                <th className="py-2.5 px-4">Coaching Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filtered.map((entry) => (
                <tr
                  key={entry.id}
                  onClick={() => onInspectHand(entry)}
                  className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 whitespace-nowrap">
                    {entry.analysis.street}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                    {entry.analysis.heroPosition}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      {entry.analysis.heroCards.length > 0 ? (
                        entry.analysis.heroCards.map((c, i) => (
                          <PlayingCard
                            key={`${entry.id}-h-${i}`}
                            code={c}
                            size="sm"
                            fourColor={fourColorDeck}
                          />
                        ))
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      {entry.analysis.boardCards.length > 0 ? (
                        entry.analysis.boardCards.map((c, i) => (
                          <PlayingCard
                            key={`${entry.id}-b-${i}`}
                            code={c}
                            size="sm"
                            fourColor={fourColorDeck}
                          />
                        ))
                      ) : (
                        <span className="text-slate-500">Preflop</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                    {entry.analysis.potSize}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        ACTION_COLOR[entry.analysis.recommendedAction] || 'text-slate-200'
                      }`}
                    >
                      {entry.analysis.recommendedAction}
                    </span>
                    {entry.analysis.sizing && entry.analysis.sizing !== 'N/A' && (
                      <span className="ml-1.5 font-mono text-slate-400">
                        {entry.analysis.sizing}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 max-w-md truncate">
                    {entry.analysis.actionSummary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
