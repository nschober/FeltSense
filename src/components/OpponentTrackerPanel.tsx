import React, { useState } from 'react';
import { Crosshair, Plus, Trash2, UserCheck } from 'lucide-react';
import type { OpponentArchetype, OpponentProfile } from '../types/poker';
import { ARCHETYPE_GUIDANCE } from '../utils/opponentTracker';

interface OpponentTrackerPanelProps {
  opponents: OpponentProfile[];
  selectedArchetype: OpponentArchetype;
  onSyncToOdds: (archetype: OpponentArchetype) => void;
  onUpdateArchetype: (id: string, archetype: OpponentArchetype) => void;
  onUpdateNote: (id: string, notes: string) => void;
  onAddManualOpponent: (name: string, position: string, archetype: OpponentArchetype) => void;
  onRemoveOpponent: (id: string) => void;
  onClearOpponents: () => void;
}

const ARCHETYPES: OpponentArchetype[] = [
  'Tight-Aggressive',
  'Loose-Aggressive',
  'Tight-Passive',
  'Loose-Passive',
  'Maniac',
  'Unknown',
];

export const OpponentTrackerPanel: React.FC<OpponentTrackerPanelProps> = ({
  opponents,
  selectedArchetype,
  onSyncToOdds,
  onUpdateArchetype,
  onUpdateNote,
  onAddManualOpponent,
  onRemoveOpponent,
  onClearOpponents,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPos, setNewPos] = useState('BTN');
  const [newArch, setNewArch] = useState<OpponentArchetype>('Loose-Passive');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddManualOpponent(newName.trim(), newPos, newArch);
    setNewName('');
    setShowAddForm(false);
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#121820] p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-100">Opponent Profiler</h3>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {opponents.length} {opponents.length === 1 ? 'player' : 'players'} tracked
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Seat</span>
          </button>
          {opponents.length > 0 && (
            <button
              type="button"
              onClick={onClearOpponents}
              className="px-2 py-1 text-xs text-slate-500 hover:text-rose-400 transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-[#0B0F14] border border-slate-800"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Player / Seat name"
            className="h-9 rounded-md border border-slate-700 bg-[#121820] px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <select
            value={newPos}
            onChange={(e) => setNewPos(e.target.value)}
            className="h-9 rounded-md border border-slate-700 bg-[#121820] px-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={newArch}
            onChange={(e) => setNewArch(e.target.value as OpponentArchetype)}
            className="h-9 rounded-md border border-slate-700 bg-[#121820] px-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {ARCHETYPES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-9 rounded-md bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors"
          >
            Track Player
          </button>
        </form>
      )}

      {opponents.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400 leading-relaxed">
          As you analyze hands on screen, FeltSense automatically logs each opponent&apos;s raises,
          limps, and calls to classify them as Tight-Aggressive, Loose-Passive, LAG, Nit, or Maniac.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {opponents.map((opp) => {
            const vpip =
              opp.handsObserved > 0
                ? Math.round((opp.voluntaryActions / opp.handsObserved) * 100)
                : 0;
            const agg =
              opp.voluntaryActions > 0
                ? Math.round((opp.aggressiveActions / opp.voluntaryActions) * 100)
                : 0;
            const guide = ARCHETYPE_GUIDANCE[opp.archetype] || ARCHETYPE_GUIDANCE.Unknown;
            const isExpanded = expandedId === opp.id;

            return (
              <div key={opp.id} className="py-3 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-100 truncate">{opp.name}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-xs text-slate-400">{opp.position}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className={`text-xs font-medium ${guide.toneClass}`}>
                        {opp.archetype}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs font-mono tabular-nums text-slate-400">
                      <span>{opp.handsObserved} spots</span>
                      <span className="text-slate-600" aria-hidden="true">/</span>
                      <span>VPIP {vpip}%</span>
                      <span className="text-slate-600" aria-hidden="true">/</span>
                      <span>Agg {agg}%</span>
                      {opp.recentActions[0] && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-sans text-slate-300 truncate max-w-[230px]">
                            Last: {opp.recentActions[0].street} — {opp.recentActions[0].action}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSyncToOdds(opp.archetype)}
                      title="Use this opponent's range in the Odds Calculator"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                        selectedArchetype === opp.archetype
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>Target Range</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : opp.id)}
                      className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#0B0F14] text-xs text-slate-300 hover:text-white transition-colors"
                    >
                      {isExpanded ? 'Hide' : 'Exploit'}
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                  {opp.tailoredAdvice || guide.strategy}
                </p>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-800/70 space-y-2.5 text-xs">
                    <div className="text-slate-400">{guide.summary}</div>

                    {opp.recentActions.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] text-slate-500">Observed Action Log</div>
                        <div className="space-y-1">
                          {opp.recentActions.map((act, idx) => (
                            <div
                              key={`${act.timestamp}-${idx}`}
                              className="flex items-center justify-between text-xs text-slate-300 font-mono"
                            >
                              <span>
                                {act.street}: {act.action}
                              </span>
                              <span className="text-slate-500 tabular-nums">
                                {new Date(act.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-500">Override Archetype</span>
                        <select
                          value={opp.archetype}
                          onChange={(e) =>
                            onUpdateArchetype(opp.id, e.target.value as OpponentArchetype)
                          }
                          className="h-8 rounded-md border border-slate-700 bg-[#0B0F14] px-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                        >
                          {ARCHETYPES.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-500">Player Note</span>
                        <input
                          type="text"
                          value={opp.notes}
                          onChange={(e) => onUpdateNote(opp.id, e.target.value)}
                          placeholder="e.g. Over-folds to turn barrels"
                          className="h-8 rounded-md border border-slate-700 bg-[#0B0F14] px-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onRemoveOpponent(opp.id)}
                        className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove player</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
