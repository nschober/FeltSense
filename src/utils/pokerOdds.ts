import type { OpponentArchetype } from '../types/poker';

export type Suit = 's' | 'h' | 'd' | 'c';

export interface ParsedCard {
  rank: number; // 2..14 (14 = Ace)
  suit: Suit;
  code: string; // e.g. "Ah"
}

export interface OddsResult {
  valid: boolean;
  error?: string;
  heroCards: ParsedCard[];
  boardCards: ParsedCard[];
  street: 'Preflop' | 'Flop' | 'Turn' | 'River';
  madeHandCategory: string;
  madeHandLabel: string;
  handTier: 'Monster' | 'Strong' | 'Made Hand' | 'Draw' | 'Marginal' | 'Air';
  winPct: number;
  tiePct: number;
  losePct: number;
  outsCount: number;
  drawLabels: string[];
  ruleOf4And2Pct: number | null;
  potNumeric: number | null;
  toCallNumeric: number | null;
  requiredEquityPct: number | null;
  evDeltaPct: number | null;
  callVerdict: 'Profitable Call (+EV)' | 'Marginal / Break-Even' | 'Fold (-EV)' | 'No Bet Facing';
  iterations: number;
}

const RANK_MAP: Record<string, number> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const RANK_CHARS: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'T',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const RANK_NAMES_PLURAL: Record<number, string> = {
  2: 'Twos',
  3: 'Threes',
  4: 'Fours',
  5: 'Fives',
  6: 'Sixes',
  7: 'Sevens',
  8: 'Eights',
  9: 'Nines',
  10: 'Tens',
  11: 'Jacks',
  12: 'Queens',
  13: 'Kings',
  14: 'Aces',
};

const RANK_NAMES_SINGULAR: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'Ten',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export function parseCardCode(raw: string): ParsedCard | null {
  const cleaned = raw.trim().replace(/♠/g, 's').replace(/♥/g, 'h').replace(/♦/g, 'd').replace(/♣/g, 'c');
  const match = cleaned.match(/^(10|[2-9TJQKA])([shdc])$/i);
  if (!match) return null;
  const rank = RANK_MAP[match[1].toUpperCase()];
  const suit = match[2].toLowerCase() as Suit;
  if (!rank) return null;
  return {
    rank,
    suit,
    code: `${RANK_CHARS[rank]}${suit}`,
  };
}

export function parseMoneyOrBB(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) ? val : null;
}

const FULL_DECK: ParsedCard[] = (() => {
  const suits: Suit[] = ['s', 'h', 'd', 'c'];
  const deck: ParsedCard[] = [];
  for (let r = 2; r <= 14; r++) {
    for (const s of suits) {
      deck.push({ rank: r, suit: s, code: `${RANK_CHARS[r]}${s}` });
    }
  }
  return deck;
})();

export function getAllCardCodes(): string[] {
  return FULL_DECK.map((c) => c.code);
}

// Fast 5-to-7 card evaluator returning numeric score (higher is better) and category index (0..8)
function evaluateBest5(cards: ParsedCard[]): { category: number; score: number; topRanks: number[] } {
  const rankCounts = new Int32Array(15);
  const suitCounts: Record<Suit, ParsedCard[]> = { s: [], h: [], d: [], c: [] };

  for (const c of cards) {
    rankCounts[c.rank]++;
    suitCounts[c.suit].push(c);
  }

  // Check flush
  let flushCards: ParsedCard[] | null = null;
  for (const s of ['s', 'h', 'd', 'c'] as Suit[]) {
    if (suitCounts[s].length >= 5) {
      flushCards = suitCounts[s].slice().sort((a, b) => b.rank - a.rank);
      break;
    }
  }

  const getStraightHigh = (ranksArr: number[]): number => {
    const uniq = Array.from(new Set(ranksArr)).sort((a, b) => b - a);
    if (uniq.includes(14)) uniq.push(1);
    let run = 1;
    for (let i = 0; i < uniq.length - 1; i++) {
      if (uniq[i] - 1 === uniq[i + 1]) {
        run++;
        if (run >= 5) {
          return uniq[i - 3];
        }
      } else {
        run = 1;
      }
    }
    return 0;
  };

  if (flushCards) {
    const sfHigh = getStraightHigh(flushCards.map((c) => c.rank));
    if (sfHigh > 0) {
      return {
        category: 8,
        score: 8_000_000 + sfHigh,
        topRanks: [sfHigh],
      };
    }
  }

  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  const singles: number[] = [];

  for (let r = 14; r >= 2; r--) {
    const count = rankCounts[r];
    if (count === 4) quads.push(r);
    else if (count === 3) trips.push(r);
    else if (count === 2) pairs.push(r);
    else if (count === 1) singles.push(r);
  }

  const encodeKickers = (arr: number[], maxCount: number): number => {
    let val = 0;
    for (let i = 0; i < maxCount; i++) {
      val = val * 15 + (arr[i] ?? 0);
    }
    return val;
  };

  if (quads.length > 0) {
    const q = quads[0];
    const kicker = cards
      .filter((c) => c.rank !== q)
      .map((c) => c.rank)
      .sort((a, b) => b - a)[0] ?? 0;
    return {
      category: 7,
      score: 7_000_000 + q * 15 + kicker,
      topRanks: [q, kicker],
    };
  }

  if (trips.length >= 2 || (trips.length === 1 && pairs.length >= 1)) {
    const t = trips[0];
    const p = trips.length >= 2 ? trips[1] : pairs[0];
    return {
      category: 6,
      score: 6_000_000 + t * 15 + p,
      topRanks: [t, p],
    };
  }

  if (flushCards) {
    const top5 = flushCards.slice(0, 5).map((c) => c.rank);
    return {
      category: 5,
      score: 5_000_000 + encodeKickers(top5, 5),
      topRanks: top5,
    };
  }

  const straightHigh = getStraightHigh(cards.map((c) => c.rank));
  if (straightHigh > 0) {
    return {
      category: 4,
      score: 4_000_000 + straightHigh,
      topRanks: [straightHigh],
    };
  }

  if (trips.length === 1) {
    const t = trips[0];
    const kickers = singles.slice(0, 2);
    return {
      category: 3,
      score: 3_000_000 + t * 225 + encodeKickers(kickers, 2),
      topRanks: [t, ...kickers],
    };
  }

  if (pairs.length >= 2) {
    const p1 = pairs[0];
    const p2 = pairs[1];
    const rest = [...pairs.slice(2), ...singles].sort((a, b) => b - a);
    const k = rest[0] ?? 0;
    return {
      category: 2,
      score: 2_000_000 + p1 * 225 + p2 * 15 + k,
      topRanks: [p1, p2, k],
    };
  }

  if (pairs.length === 1) {
    const p = pairs[0];
    const kickers = singles.slice(0, 3);
    return {
      category: 1,
      score: 1_000_000 + p * 3375 + encodeKickers(kickers, 3),
      topRanks: [p, ...kickers],
    };
  }

  const top5 = singles.slice(0, 5);
  return {
    category: 0,
    score: encodeKickers(top5, 5),
    topRanks: top5,
  };
}

const CATEGORY_NAMES = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
];

function describeMadeHand(
  hero: ParsedCard[],
  board: ParsedCard[]
): { category: string; label: string; tier: OddsResult['handTier'] } {
  if (board.length === 0) {
    const [a, b] = hero.slice().sort((x, y) => y.rank - x.rank);
    const suited = a.suit === b.suit;
    if (a.rank === b.rank) {
      const tier: OddsResult['handTier'] = a.rank >= 11 ? 'Monster' : a.rank >= 7 ? 'Strong' : 'Made Hand';
      return {
        category: 'Pocket Pair',
        label: `Pocket ${RANK_NAMES_PLURAL[a.rank]}`,
        tier,
      };
    }
    const label = `${RANK_CHARS[a.rank]}${RANK_CHARS[b.rank]}${suited ? ' suited' : ' offsuit'}`;
    const tier: OddsResult['handTier'] =
      a.rank === 14 && b.rank >= 12
        ? 'Strong'
        : a.rank >= 12 && b.rank >= 10
        ? 'Made Hand'
        : 'Marginal';
    return { category: 'Preflop Hand', label, tier };
  }

  const evalRes = evaluateBest5([...hero, ...board]);
  const boardSorted = board.slice().sort((a, b) => b.rank - a.rank);
  const topBoardRank = boardSorted[0].rank;
  const catName = CATEGORY_NAMES[evalRes.category];

  if (evalRes.category === 8) {
    const isRoyal = evalRes.topRanks[0] === 14;
    return {
      category: isRoyal ? 'Royal Flush' : 'Straight Flush',
      label: isRoyal ? 'Royal Flush' : `Straight Flush (${RANK_NAMES_SINGULAR[evalRes.topRanks[0]]}-high)`,
      tier: 'Monster',
    };
  }
  if (evalRes.category === 7) {
    return {
      category: catName,
      label: `Four of a Kind, ${RANK_NAMES_PLURAL[evalRes.topRanks[0]]}`,
      tier: 'Monster',
    };
  }
  if (evalRes.category === 6) {
    return {
      category: catName,
      label: `Full House, ${RANK_NAMES_PLURAL[evalRes.topRanks[0]]} full of ${RANK_NAMES_PLURAL[evalRes.topRanks[1]]}`,
      tier: 'Monster',
    };
  }
  if (evalRes.category === 5) {
    return {
      category: catName,
      label: `${RANK_NAMES_SINGULAR[evalRes.topRanks[0]]}-High Flush`,
      tier: 'Strong',
    };
  }
  if (evalRes.category === 4) {
    return {
      category: catName,
      label: `${RANK_NAMES_SINGULAR[evalRes.topRanks[0]]}-High Straight`,
      tier: 'Strong',
    };
  }
  if (evalRes.category === 3) {
    const heroPair = hero[0].rank === hero[1].rank && hero[0].rank === evalRes.topRanks[0];
    return {
      category: catName,
      label: heroPair
        ? `Set of ${RANK_NAMES_PLURAL[evalRes.topRanks[0]]}`
        : `Trips, ${RANK_NAMES_PLURAL[evalRes.topRanks[0]]}`,
      tier: 'Strong',
    };
  }
  if (evalRes.category === 2) {
    return {
      category: catName,
      label: `Two Pair, ${RANK_NAMES_PLURAL[evalRes.topRanks[0]]} & ${RANK_NAMES_PLURAL[evalRes.topRanks[1]]}`,
      tier: 'Strong',
    };
  }
  if (evalRes.category === 1) {
    const pairRank = evalRes.topRanks[0];
    const isPocket = hero[0].rank === hero[1].rank && hero[0].rank === pairRank;
    if (isPocket && pairRank > topBoardRank) {
      return {
        category: 'Overpair',
        label: `Overpair (${RANK_NAMES_PLURAL[pairRank]})`,
        tier: 'Strong',
      };
    }
    const heroHitsPair = hero.some((c) => c.rank === pairRank);
    if (heroHitsPair && pairRank === topBoardRank) {
      const kicker = hero.find((c) => c.rank !== pairRank)?.rank ?? 0;
      const kickerNote = kicker >= 12 ? ', Top Kicker' : '';
      return {
        category: 'Top Pair',
        label: `Top Pair (${RANK_NAMES_PLURAL[pairRank]}${kickerNote})`,
        tier: kicker >= 11 ? 'Strong' : 'Made Hand',
      };
    }
    if (heroHitsPair) {
      return {
        category: 'One Pair',
        label: `Pair of ${RANK_NAMES_PLURAL[pairRank]}`,
        tier: 'Made Hand',
      };
    }
    return {
      category: 'Board Pair',
      label: `Board Pair (${RANK_NAMES_PLURAL[pairRank]})`,
      tier: 'Marginal',
    };
  }

  return {
    category: 'High Card',
    label: `${RANK_NAMES_SINGULAR[evalRes.topRanks[0]]}-High`,
    tier: 'Air',
  };
}

function computeDrawsAndOuts(
  hero: ParsedCard[],
  board: ParsedCard[],
  remainingDeck: ParsedCard[]
): { outsCount: number; drawLabels: string[] } {
  if (board.length < 3 || board.length >= 5) {
    return { outsCount: 0, drawLabels: [] };
  }

  const all = [...hero, ...board];
  const currentEval = evaluateBest5(all);
  const drawLabels: string[] = [];

  // Flush draw check (4 of a suit, hero holds at least 1 of that suit)
  const suitGroups: Record<Suit, ParsedCard[]> = { s: [], h: [], d: [], c: [] };
  for (const c of all) suitGroups[c.suit].push(c);
  for (const s of ['s', 'h', 'd', 'c'] as Suit[]) {
    if (suitGroups[s].length === 4 && hero.some((c) => c.suit === s)) {
      const hasAce = hero.some((c) => c.suit === s && c.rank === 14);
      drawLabels.push(hasAce ? 'Nut Flush Draw (9 outs)' : 'Flush Draw (9 outs)');
    }
  }

  // Exact improving outs: cards in remaining deck that strictly upgrade category to Straight, Flush, Trips/Two Pair, or Top Pair
  const improvingCards = new Set<string>();
  const boardHigh = Math.max(...board.map((c) => c.rank));

  let straightDrawCount = 0;
  for (const card of remainingDeck) {
    const nextEval = evaluateBest5([...all, card]);
    // Upgrade to Straight (4) or Flush (5) or Full House+ (6+)
    if (nextEval.category > currentEval.category && nextEval.category >= 4) {
      improvingCards.add(card.code);
      if (nextEval.category === 4 && currentEval.category < 4) {
        straightDrawCount++;
      }
    } else if (
      currentEval.category === 0 &&
      nextEval.category === 1 &&
      hero.some((h) => h.rank === card.rank && h.rank > boardHigh)
    ) {
      // Overcard outs to top pair
      improvingCards.add(card.code);
    } else if (
      currentEval.category === 1 &&
      nextEval.category >= 2 &&
      hero.some((h) => h.rank === card.rank)
    ) {
      // One pair upgrading to two pair or set
      improvingCards.add(card.code);
    }
  }

  if (straightDrawCount >= 8) {
    drawLabels.push('Open-Ended Straight Draw (8+ outs)');
  } else if (straightDrawCount >= 4) {
    drawLabels.push('Gutshot Straight Draw (4 outs)');
  }

  const overcards = hero.filter((h) => h.rank > boardHigh).length;
  if (currentEval.category === 0 && overcards > 0) {
    drawLabels.push(`${overcards} Overcard${overcards > 1 ? 's' : ''} (${overcards * 3} outs)`);
  }

  return {
    outsCount: improvingCards.size,
    drawLabels,
  };
}

// Fast heuristic preflop hand strength score (0..100) for villain range filtering
function preflopPercentile(c1: ParsedCard, c2: ParsedCard): number {
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  if (high === low) {
    // Pocket pairs: AA=99, 22=50
    return 46 + (high / 14) * 53;
  }
  let score = (high * 2.6 + low * 1.4) + (suited ? 5 : 0);
  const gap = high - low;
  if (gap <= 2) score += 3;
  // Normalize roughly to 0..95
  return Math.min(95, Math.max(5, ((score - 12) / 48) * 90));
}

function getArchetypeMinPercentile(archetype: OpponentArchetype): number {
  switch (archetype) {
    case 'Tight-Passive':
      return 84; // ~16% tightest range
    case 'Tight-Aggressive':
      return 76; // ~24% solid TAG range
    case 'Loose-Aggressive':
      return 62; // ~38% wide LAG range
    case 'Loose-Passive':
      return 50; // ~50% calling station
    case 'Maniac':
      return 32; // ~68% very wide
    default:
      return 0; // 100% random range
  }
}

export function calculatePokerOdds(params: {
  heroCardsRaw: string[];
  boardCardsRaw: string[];
  potStr: string;
  toCallStr: string;
  opponentsCount?: number;
  villainArchetype?: OpponentArchetype;
  iterations?: number;
}): OddsResult {
  const heroCards = params.heroCardsRaw.map(parseCardCode).filter((c): c is ParsedCard => c !== null);
  const boardCards = params.boardCardsRaw.map(parseCardCode).filter((c): c is ParsedCard => c !== null);

  const emptyResult = (error: string): OddsResult => ({
    valid: false,
    error,
    heroCards,
    boardCards,
    street: 'Preflop',
    madeHandCategory: '—',
    madeHandLabel: 'Select 2 hero cards',
    handTier: 'Marginal',
    winPct: 0,
    tiePct: 0,
    losePct: 0,
    outsCount: 0,
    drawLabels: [],
    ruleOf4And2Pct: null,
    potNumeric: parseMoneyOrBB(params.potStr),
    toCallNumeric: parseMoneyOrBB(params.toCallStr),
    requiredEquityPct: null,
    evDeltaPct: null,
    callVerdict: 'No Bet Facing',
    iterations: 0,
  });

  if (heroCards.length !== 2) {
    return emptyResult('Need 2 valid hole cards to compute live odds.');
  }

  const allSelected = [...heroCards, ...boardCards];
  const uniqueSet = new Set(allSelected.map((c) => c.code));
  if (uniqueSet.size !== allSelected.length) {
    return emptyResult('Duplicate card detected across hero hand and board.');
  }
  if (boardCards.length === 1 || boardCards.length === 2 || boardCards.length > 5) {
    return emptyResult('Board must have 0, 3, 4, or 5 cards.');
  }

  const remainingDeck = FULL_DECK.filter((c) => !uniqueSet.has(c.code));
  const street: OddsResult['street'] =
    boardCards.length === 0
      ? 'Preflop'
      : boardCards.length === 3
      ? 'Flop'
      : boardCards.length === 4
      ? 'Turn'
      : 'River';

  const made = describeMadeHand(heroCards, boardCards);
  const draws = computeDrawsAndOuts(heroCards, boardCards, remainingDeck);

  const ruleOf4And2Pct =
    street === 'Flop' && draws.outsCount > 0
      ? Math.min(100, draws.outsCount * 4)
      : street === 'Turn' && draws.outsCount > 0
      ? Math.min(100, draws.outsCount * 2)
      : null;

  const opponentsCount = Math.max(1, Math.min(5, params.opponentsCount ?? 1));
  const minPct = getArchetypeMinPercentile(params.villainArchetype ?? 'Unknown');
  const iterations = params.iterations ?? 1400;
  const neededBoard = 5 - boardCards.length;

  let wins = 0;
  let ties = 0;
  const deckLen = remainingDeck.length;

  for (let iter = 0; iter < iterations; iter++) {
    // Partial Fisher-Yates shuffle for only needed cards
    const indices = new Int32Array(deckLen);
    for (let k = 0; k < deckLen; k++) indices[k] = k;

    let cursor = 0;
    const drawNext = (): ParsedCard => {
      const swapIdx = cursor + Math.floor(Math.random() * (deckLen - cursor));
      const tmp = indices[cursor];
      indices[cursor] = indices[swapIdx];
      indices[swapIdx] = tmp;
      const card = remainingDeck[indices[cursor]];
      cursor++;
      return card;
    };

    // Draw runout
    const simBoard = boardCards.slice();
    for (let b = 0; b < neededBoard; b++) {
      simBoard.push(drawNext());
    }

    const heroScore = evaluateBest5([...heroCards, ...simBoard]).score;
    let bestVillainScore = -1;

    for (let v = 0; v < opponentsCount; v++) {
      let v1 = drawNext();
      let v2 = drawNext();

      // Reject & redraw up to 4 tries if outside villain archetype preflop range
      if (minPct > 0 && cursor + 2 < deckLen) {
        let attempts = 0;
        while (preflopPercentile(v1, v2) < minPct && attempts < 4 && cursor + 2 < deckLen) {
          v1 = drawNext();
          v2 = drawNext();
          attempts++;
        }
      }

      const vScore = evaluateBest5([v1, v2, ...simBoard]).score;
      if (vScore > bestVillainScore) bestVillainScore = vScore;
    }

    if (heroScore > bestVillainScore) wins++;
    else if (heroScore === bestVillainScore) ties++;
  }

  const winPct = Number(((wins / iterations) * 100).toFixed(1));
  const tiePct = Number(((ties / iterations) * 100).toFixed(1));
  const losePct = Number(Math.max(0, 100 - winPct - tiePct).toFixed(1));
  const effectiveEquity = winPct + tiePct * 0.5;

  const potNumeric = parseMoneyOrBB(params.potStr);
  const toCallNumeric = parseMoneyOrBB(params.toCallStr);

  let requiredEquityPct: number | null = null;
  let evDeltaPct: number | null = null;
  let callVerdict: OddsResult['callVerdict'] = 'No Bet Facing';

  if (potNumeric !== null && toCallNumeric !== null && toCallNumeric > 0 && potNumeric + toCallNumeric > 0) {
    requiredEquityPct = Number(((toCallNumeric / (potNumeric + toCallNumeric)) * 100).toFixed(1));
    evDeltaPct = Number((effectiveEquity - requiredEquityPct).toFixed(1));
    if (evDeltaPct >= 2.5) callVerdict = 'Profitable Call (+EV)';
    else if (evDeltaPct <= -2.5) callVerdict = 'Fold (-EV)';
    else callVerdict = 'Marginal / Break-Even';
  }

  let handTier = made.tier;
  if (handTier === 'Air' && draws.outsCount >= 8) {
    handTier = 'Draw';
  }

  return {
    valid: true,
    heroCards,
    boardCards,
    street,
    madeHandCategory: made.category,
    madeHandLabel: made.label,
    handTier,
    winPct,
    tiePct,
    losePct,
    outsCount: draws.outsCount,
    drawLabels: draws.drawLabels,
    ruleOf4And2Pct,
    potNumeric,
    toCallNumeric,
    requiredEquityPct,
    evDeltaPct,
    callVerdict,
    iterations,
  };
}
