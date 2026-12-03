import React, { useState } from 'react';
import { X } from 'lucide-react';
import { parseCardCode } from '../utils/pokerOdds';

interface PlayingCardProps {
  code: string;
  size?: 'sm' | 'md' | 'lg';
  fourColor?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
}

const SUIT_META = {
  s: { symbol: '♠', label: 'spades', twoColor: 'text-slate-900', fourColor: 'text-slate-900' },
  h: { symbol: '♥', label: 'hearts', twoColor: 'text-rose-600', fourColor: 'text-rose-600' },
  d: { symbol: '♦', label: 'diamonds', twoColor: 'text-rose-600', fourColor: 'text-sky-600' },
  c: { symbol: '♣', label: 'clubs', twoColor: 'text-slate-900', fourColor: 'text-emerald-700' },
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  code,
  size = 'md',
  fourColor = true,
  onClick,
  onRemove,
}) => {
  const parsed = parseCardCode(code);
  if (!parsed) {
    return (
      <span className="inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 font-mono text-xs text-slate-300">
        {code}
      </span>
    );
  }

  const rankLabel = parsed.rank === 10 ? '10' : code.slice(0, -1).toUpperCase();
  const suitInfo = SUIT_META[parsed.suit];
  const colorClass = fourColor ? suitInfo.fourColor : suitInfo.twoColor;

  const sizeClasses =
    size === 'sm'
      ? 'h-9 w-7 text-xs rounded'
      : size === 'lg'
      ? 'h-16 w-12 text-base rounded-lg'
      : 'h-12 w-9 text-sm rounded-md';

  return (
    <div className="relative inline-flex group">
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        aria-label={`${rankLabel} of ${suitInfo.label}`}
        className={`flex flex-col items-center justify-between bg-slate-100 border border-slate-300 shadow-sm select-none font-mono font-semibold leading-none py-1 transition-transform ${
          onClick ? 'cursor-pointer hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-emerald-400' : 'cursor-default'
        } ${sizeClasses} ${colorClass}`}
      >
        <span>{rankLabel}</span>
        <span className={size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-xl' : 'text-base'}>
          {suitInfo.symbol}
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${code}`}
          className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-slate-800 border border-slate-600 text-slate-200 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-rose-600"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
};

interface CardPickerModalProps {
  usedCards: string[];
  title: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
const SUITS: Array<{ code: 's' | 'h' | 'd' | 'c'; symbol: string; color: string }> = [
  { code: 's', symbol: '♠', color: 'text-slate-200' },
  { code: 'h', symbol: '♥', color: 'text-rose-400' },
  { code: 'd', symbol: '♦', color: 'text-sky-400' },
  { code: 'c', symbol: '♣', color: 'text-emerald-400' },
];

export const CardPickerPopover: React.FC<CardPickerModalProps> = ({
  usedCards,
  title,
  onSelect,
  onClose,
}) => {
  const [selectedRank, setSelectedRank] = useState<string>('A');
  const usedSet = new Set(usedCards.map((c) => c.toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#121820] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-slate-100">{title}</h4>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-2">1. Choose rank</p>
        <div className="grid grid-cols-7 gap-1.5 mb-4">
          {RANKS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedRank(r)}
              className={`h-9 rounded-md font-mono text-sm font-semibold border transition-colors ${
                selectedRank === r
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
              }`}
            >
              {r === 'T' ? '10' : r}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-400 mb-2">2. Choose suit</p>
        <div className="grid grid-cols-4 gap-2">
          {SUITS.map((s) => {
            const cardCode = `${selectedRank}${s.code}`;
            const isUsed = usedSet.has(cardCode.toLowerCase());
            return (
              <button
                key={s.code}
                type="button"
                disabled={isUsed}
                onClick={() => onSelect(cardCode)}
                className={`h-12 rounded-lg border font-mono text-lg flex items-center justify-center gap-1 transition-colors ${
                  isUsed
                    ? 'bg-slate-900/40 border-slate-800/60 text-slate-600 cursor-not-allowed'
                    : 'bg-slate-900 border-slate-700 hover:border-emerald-500 hover:bg-slate-800'
                } ${isUsed ? '' : s.color}`}
              >
                <span>{selectedRank === 'T' ? '10' : selectedRank}</span>
                <span>{s.symbol}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
