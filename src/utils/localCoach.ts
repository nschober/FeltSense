import type {
  CoachingStyle,
  GameFormat,
  OpponentArchetype,
  PokerAction,
  TableAnalysis,
} from '../types/poker';
import { ARCHETYPE_GUIDANCE } from './opponentTracker';
import { calculatePokerOdds, parseCardCode, type OddsResult } from './pokerOdds';

interface LocalCoachInput {
  heroCards: string[];
  boardCards: string[];
  potStr: string;
  toCallStr: string;
  effectiveStackStr?: string;
  heroPosition?: string;
  opponentsCount?: number;
  villainArchetype?: OpponentArchetype;
  gameFormat: GameFormat;
  coachingStyle: CoachingStyle;
}

function preflopHandScore(c1Code: string, c2Code: string): { score: number; notation: string } {
  const c1 = parseCardCode(c1Code);
  const c2 = parseCardCode(c2Code);
  if (!c1 || !c2) return { score: 0, notation: '' };
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const rChar = (r: number) =>
    r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : r === 10 ? 'T' : String(r);

  const notation =
    high === low
      ? `${rChar(high)}${rChar(low)}`
      : `${rChar(high)}${rChar(low)}${suited ? 's' : 'o'}`;

  if (high === low) {
    // AA=100, KK=96, QQ=92, JJ=87, TT=82, 99=76 ... 22=50
    return { score: 44 + high * 4, notation };
  }

  let base = high * 3.1 + low * 1.9 + (suited ? 7 : 0);
  const gap = high - low;
  if (gap === 1) base += 5;
  else if (gap === 2) base += 3;
  else if (gap >= 5) base -= 4;

  // Normalize roughly into 10..95
  const score = Math.max(10, Math.min(95, Math.round(((base - 14) / 62) * 85 + 10)));
  return { score, notation };
}

function positionTightnessThreshold(pos: string, format: GameFormat): number {
  const p = pos.toUpperCase();
  const baseOffset = format === 'Cash 9-Max' ? 6 : format === 'Spin & Go' ? -8 : 0;
  if (p.includes('UTG')) return 72 + baseOffset;
  if (p.includes('MP') || p.includes('HJ')) return 64 + baseOffset;
  if (p.includes('CO')) return 54 + baseOffset;
  if (p.includes('BTN') || p.includes('BU')) return 44 + baseOffset;
  if (p.includes('SB')) return 48 + baseOffset;
  return 52 + baseOffset; // BB or default
}

export function runLocalInstantCoach(input: LocalCoachInput): TableAnalysis {
  const odds: OddsResult = calculatePokerOdds({
    heroCardsRaw: input.heroCards,
    boardCardsRaw: input.boardCards,
    potStr: input.potStr,
    toCallStr: input.toCallStr,
    opponentsCount: input.opponentsCount ?? 1,
    villainArchetype: input.villainArchetype ?? 'Unknown',
    iterations: 900, // ~3ms execution
  });

  const pos = input.heroPosition || 'BTN';
  const archetype = input.villainArchetype || 'Unknown';
  const archGuide = ARCHETYPE_GUIDANCE[archetype];
  const facingBet = odds.toCallNumeric !== null && odds.toCallNumeric > 0;
  const potVal = odds.potNumeric ?? 0;
  const toCallVal = odds.toCallNumeric ?? 0;
  const spr =
    potVal > 0 && input.effectiveStackStr
      ? Number(((parseFloat(input.effectiveStackStr.replace(/[^0-9.]/g, '')) || 0) / potVal).toFixed(1))
      : null;

  let recommendedAction: PokerAction = 'CHECK';
  let sizing = 'N/A';
  let actionSummary = '';
  const reasoning: string[] = [];
  let leakWarning: string | null = null;

  if (!odds.valid) {
    return {
      tableDetected: false,
      gameType: input.gameFormat,
      stakes: 'Local Engine',
      street: 'Preflop',
      heroPosition: pos,
      heroCards: input.heroCards,
      boardCards: input.boardCards,
      potSize: input.potStr || '0',
      toCall: input.toCallStr || '0',
      effectiveStack: input.effectiveStackStr || '100 BB',
      potOddsPct: null,
      spr: null,
      estimatedEquityPct: null,
      recommendedAction: 'WAIT',
      sizing: 'N/A',
      confidence: 'Low',
      actionSummary: 'Select 2 valid hole cards to get instant local advice.',
      reasoning: [odds.error || 'Waiting for valid hole cards.'],
      alternativePlay: archGuide.strategy,
      leakWarning: null,
      tableNote: 'Local Instant Engine (<5ms)',
      opponents: [],
    };
  }

  const effectiveEquity = Number((odds.winPct + odds.tiePct * 0.5).toFixed(1));

  if (odds.street === 'Preflop') {
    const { score, notation } = preflopHandScore(input.heroCards[0], input.heroCards[1]);
    const openThreshold = positionTightnessThreshold(pos, input.gameFormat);
    const aggBonus = input.coachingStyle === 'Aggressive' ? -5 : 0;
    const reqEq = odds.requiredEquityPct ?? 0;

    if (!facingBet) {
      if (score >= openThreshold + aggBonus) {
        recommendedAction = 'RAISE';
        sizing = pos === 'SB' ? '3x open' : '2.5x open';
        actionSummary = `Open-raise ${notation} from ${pos} to ${sizing}.`;
        reasoning.push(`${notation} sits cleanly inside a profitable ${pos} opening range.`);
        reasoning.push(`Never open-limp here—take initiative and build the pot in position.`);
      } else {
        recommendedAction = 'FOLD';
        sizing = 'N/A';
        actionSummary = `Fold ${notation} from ${pos}; too weak to open profitably.`;
        reasoning.push(`${notation} underperforms from ${pos} against remaining players behind.`);
      }
    } else {
      // Facing open or 3-bet preflop
      if (score >= 85) {
        recommendedAction = 'RAISE';
        sizing = toCallVal > 0 ? `3x (${(toCallVal * 3).toFixed(1)})` : '3-bet';
        actionSummary = `3-bet/4-bet ${notation} for value with ${effectiveEquity}% equity.`;
        reasoning.push(`Premium holding (${notation}) dominates villain's continuing range.`);
      } else if (score >= openThreshold + 6 && (odds.evDeltaPct === null || odds.evDeltaPct >= -4)) {
        if (input.coachingStyle === 'Aggressive' && score >= 74) {
          recommendedAction = 'RAISE';
          sizing = '3-bet 3x';
          actionSummary = `3-bet ${notation} to isolate and deny equity.`;
        } else {
          recommendedAction = 'CALL';
          sizing = `${input.toCallStr}`;
          actionSummary = `Call ${input.toCallStr} with ${notation} (${effectiveEquity}% equity vs ${reqEq.toFixed(1)}% needed).`;
        }
        reasoning.push(`Strong playability postflop with ${effectiveEquity}% raw equity.`);
      } else if (odds.evDeltaPct !== null && odds.evDeltaPct >= 4 && reqEq <= 25) {
        recommendedAction = 'CALL';
        sizing = `${input.toCallStr}`;
        actionSummary = `Defend with a call getting favorable pot odds (${reqEq.toFixed(1)}% needed).`;
        reasoning.push(`Pot odds are cheap enough to realize equity with ${notation}.`);
      } else {
        recommendedAction = 'FOLD';
        sizing = 'N/A';
        actionSummary = `Fold ${notation} facing ${input.toCallStr}; dominated vs villain range.`;
        reasoning.push(`Calling offsuit/dominated hands out of position bleeds EV long term.`);
        if (score < 62 && toCallVal > 0) {
          leakWarning = `Avoid cold-calling opens with marginal hands like ${notation}—3-bet or fold.`;
        }
      }
    }
  } else {
    // Postflop Local Engine (Flop / Turn / River)
    const reqEq = odds.requiredEquityPct ?? 0;
    const edge = odds.evDeltaPct ?? 0;

    if (!facingBet) {
      if (odds.handTier === 'Monster' || odds.handTier === 'Strong') {
        recommendedAction = 'BET';
        sizing =
          archetype === 'Loose-Passive'
            ? '75% pot'
            : odds.street === 'Flop'
            ? '50% pot'
            : '66% pot';
        actionSummary = `Bet ${sizing} for value with ${odds.madeHandLabel} (${effectiveEquity}% equity).`;
        reasoning.push(`${odds.madeHandLabel} is ahead of most continuing ranges—build the pot.`);
        if (archetype === 'Loose-Passive') {
          reasoning.push(`Size up to 75% pot against Loose-Passive callers who hate folding.`);
        }
      } else if (odds.outsCount >= 8) {
        recommendedAction = input.coachingStyle === 'Balanced GTO' && odds.street === 'Turn' ? 'CHECK' : 'BET';
        sizing = recommendedAction === 'BET' ? '50% pot' : 'N/A';
        actionSummary =
          recommendedAction === 'BET'
            ? `Semi-bluff ${sizing} with ${odds.outsCount} outs (~${odds.ruleOf4And2Pct}% to hit).`
            : `Check to realize your ${odds.outsCount} outs cleanly.`;
        reasoning.push(`${odds.drawLabels.join(', ')} gives strong fold + showdown equity.`);
      } else if (odds.handTier === 'Made Hand') {
        recommendedAction = archetype === 'Loose-Passive' ? 'BET' : 'CHECK';
        sizing = recommendedAction === 'BET' ? '33% pot' : 'N/A';
        actionSummary =
          recommendedAction === 'BET'
            ? `Small thin-value bet (${sizing}) with ${odds.madeHandLabel}.`
            : `Check ${odds.madeHandLabel} to control pot size and induce bluffs.`;
        reasoning.push(`Medium-strength showdown hand plays best in small pots.`);
      } else {
        if (
          input.coachingStyle === 'Aggressive' &&
          archetype === 'Tight-Passive' &&
          odds.street === 'Flop'
        ) {
          recommendedAction = 'BET';
          sizing = '33% pot';
          actionSummary = `Small range c-bet (33% pot) to fold out Tight-Passive misses.`;
        } else {
          recommendedAction = 'CHECK';
          sizing = 'N/A';
          actionSummary = `Check and give up with ${odds.madeHandLabel}; save chips.`;
        }
        reasoning.push(`Low equity (${effectiveEquity}%) without strong backup draws.`);
      }
    } else {
      // Facing a bet postflop
      if (odds.handTier === 'Monster' || (odds.handTier === 'Strong' && effectiveEquity >= 72)) {
        if (archetype === 'Maniac' || archetype === 'Loose-Aggressive') {
          recommendedAction = 'CALL';
          sizing = input.toCallStr;
          actionSummary = `Call ${input.toCallStr} to trap aggressive villain with ${odds.madeHandLabel}.`;
          reasoning.push(`Let ${archetype} opponents keep firing bluffs on later streets.`);
        } else {
          recommendedAction = 'RAISE';
          sizing = `2.8x (${(toCallVal * 2.8).toFixed(1)})`;
          actionSummary = `Raise for value with ${odds.madeHandLabel} (${effectiveEquity}% equity).`;
          reasoning.push(`Strong equity edge (+${edge.toFixed(1)}%) justifies charging draws and top pair.`);
        }
      } else if (edge >= 2.5 || (odds.outsCount >= 9 && edge >= -5)) {
        recommendedAction = 'CALL';
        sizing = input.toCallStr;
        actionSummary = `Call ${input.toCallStr}: ${effectiveEquity}% equity beats ${reqEq.toFixed(
          1
        )}% pot odds.`;
        reasoning.push(
          `Direct +EV call (+${edge.toFixed(1)}% edge) with ${odds.madeHandLabel}${
            odds.outsCount > 0 ? ` and ${odds.outsCount} outs` : ''
          }.`
        );
        if (archetype === 'Tight-Passive' && odds.handTier === 'Made Hand') {
          leakWarning =
            'Watch out: Tight-Passive players rarely bluff-bet big on Turn/River—fold marginal bluff-catchers.';
        }
      } else if (edge > -3) {
        if (archetype === 'Tight-Passive') {
          recommendedAction = 'FOLD';
          sizing = 'N/A';
          actionSummary = `Exploitative fold vs Tight-Passive bet; their range is value-heavy.`;
        } else {
          recommendedAction = 'CALL';
          sizing = input.toCallStr;
          actionSummary = `Borderline call (${effectiveEquity}% vs ${reqEq.toFixed(1)}% needed).`;
        }
        reasoning.push(`Close to break-even mathematically; villain aggression decides the spot.`);
      } else {
        recommendedAction = 'FOLD';
        sizing = 'N/A';
        actionSummary = `Fold facing ${input.toCallStr}: need ${reqEq.toFixed(
          1
        )}% equity, have ${effectiveEquity}%.`;
        reasoning.push(
          `Unprofitable call (${edge.toFixed(1)}% equity deficit) against ${archetype} range.`
        );
      }
    }
  }

  reasoning.push(
    `Pot odds: ${
      odds.requiredEquityPct !== null ? `${odds.requiredEquityPct.toFixed(1)}% required` : 'No bet facing'
    } · Equity: ${effectiveEquity}%`
  );

  return {
    tableDetected: true,
    gameType: input.gameFormat,
    stakes: 'Local Engine',
    street: odds.street,
    heroPosition: pos,
    heroCards: input.heroCards,
    boardCards: input.boardCards,
    potSize: input.potStr || '0',
    toCall: input.toCallStr || '0',
    effectiveStack: input.effectiveStackStr || '100 BB',
    potOddsPct: odds.requiredEquityPct,
    spr,
    estimatedEquityPct: effectiveEquity,
    recommendedAction,
    sizing,
    confidence: 'High',
    actionSummary,
    reasoning: reasoning.slice(0, 4),
    alternativePlay: archGuide.strategy,
    leakWarning,
    tableNote: `Computed locally in <5ms (${odds.madeHandLabel})`,
    opponents: [],
  };
}
