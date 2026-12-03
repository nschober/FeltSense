import type {
  ObservedOpponent,
  OpponentArchetype,
  OpponentProfile,
} from '../types/poker';

export const ARCHETYPE_GUIDANCE: Record<
  OpponentArchetype,
  { summary: string; strategy: string; toneClass: string }
> = {
  'Tight-Aggressive': {
    summary: 'Selective preflop ranges, fires c-bets and barreling selectively with strong equity.',
    strategy: 'Respect turn/river raises. Float dry flops in position and 3-bet light vs late steals.',
    toneClass: 'text-sky-400',
  },
  'Loose-Aggressive': {
    summary: 'Wide VPIP, high 3-bet and barrel frequency, applies constant pressure.',
    strategy: 'Widen bluff-catching ranges with top/middle pair. Trap with monsters and 4-bet linear.',
    toneClass: 'text-amber-400',
  },
  'Tight-Passive': {
    summary: 'Plays very few hands and rarely bluffs or raises without the nuts.',
    strategy: 'Steal their blinds relentlessly. Over-fold whenever they wake up with aggression.',
    toneClass: 'text-slate-300',
  },
  'Loose-Passive': {
    summary: 'Calls too wide preflop and postflop (calling station), chases weak draws.',
    strategy: 'Never bluff-catch or fire multi-street bluffs. Value bet thin and size up strong hands.',
    toneClass: 'text-emerald-400',
  },
  Maniac: {
    summary: 'Hyper-loose and hyper-aggressive across every street with polarized/random holdings.',
    strategy: 'Tighten opens slightly, call down lighter with bluff-catchers, let them hang themselves.',
    toneClass: 'text-rose-400',
  },
  Unknown: {
    summary: 'Insufficient hands observed yet to establish reliable frequency leaks.',
    strategy: 'Default to solid balanced ranges until showdown or multi-street actions appear.',
    toneClass: 'text-slate-400',
  },
};

function classifyArchetypeFromStats(
  profile: OpponentProfile,
  fallback: OpponentArchetype
): OpponentArchetype {
  if (profile.handsObserved < 2) {
    return fallback;
  }
  const vpip = profile.voluntaryActions / profile.handsObserved;
  const aggRatio =
    profile.voluntaryActions > 0
      ? profile.aggressiveActions / profile.voluntaryActions
      : 0;

  if (vpip >= 0.55 && aggRatio >= 0.65) return 'Maniac';
  if (vpip >= 0.32 && aggRatio >= 0.5) return 'Loose-Aggressive';
  if (vpip >= 0.32 && aggRatio < 0.5) return 'Loose-Passive';
  if (vpip < 0.32 && aggRatio >= 0.5) return 'Tight-Aggressive';
  if (vpip < 0.32 && aggRatio < 0.5) return 'Tight-Passive';
  return fallback;
}

export function mergeObservedOpponents(
  existing: OpponentProfile[],
  observed: ObservedOpponent[]
): OpponentProfile[] {
  if (!observed || observed.length === 0) return existing;

  const map = new Map<string, OpponentProfile>();
  for (const item of existing) {
    map.set(item.id, item);
  }

  const now = Date.now();

  for (const obs of observed) {
    const cleanName = (obs.seatOrName || obs.position || 'Seat').trim();
    const id = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const actionLower = (obs.observedAction || '').toLowerCase();

    const isFold = actionLower.includes('fold');
    const isAgg =
      actionLower.includes('raise') ||
      actionLower.includes('bet') ||
      actionLower.includes('3-bet') ||
      actionLower.includes('all-in') ||
      actionLower.includes('shove');
    const isPassive =
      actionLower.includes('call') ||
      actionLower.includes('limp') ||
      actionLower.includes('check');
    const isVoluntary = isAgg || (isPassive && !actionLower.includes('check'));

    const prev = map.get(id);
    if (prev) {
      // Avoid double-counting identical back-to-back action within 5 seconds
      const last = prev.recentActions[0];
      const duplicateRecent =
        last &&
        now - last.timestamp < 6000 &&
        last.action.toLowerCase() === obs.observedAction.toLowerCase() &&
        last.street.toLowerCase() === obs.street.toLowerCase();

      const updated: OpponentProfile = {
        ...prev,
        position: obs.position && obs.position !== 'Unknown' ? obs.position : prev.position,
        handsObserved: duplicateRecent ? prev.handsObserved : prev.handsObserved + 1,
        voluntaryActions:
          duplicateRecent || !isVoluntary ? prev.voluntaryActions : prev.voluntaryActions + 1,
        aggressiveActions:
          duplicateRecent || !isAgg ? prev.aggressiveActions : prev.aggressiveActions + 1,
        passiveActions:
          duplicateRecent || !isPassive || isFold
            ? prev.passiveActions
            : prev.passiveActions + 1,
        foldActions: duplicateRecent || !isFold ? prev.foldActions : prev.foldActions + 1,
        recentActions: duplicateRecent
          ? prev.recentActions
          : [
              { timestamp: now, street: obs.street || 'Unknown', action: obs.observedAction },
              ...prev.recentActions,
            ].slice(0, 8),
        tailoredAdvice: obs.exploitativeTip || prev.tailoredAdvice,
        lastUpdated: now,
      };
      updated.archetype = classifyArchetypeFromStats(updated, obs.impliedArchetype);
      map.set(id, updated);
    } else {
      const created: OpponentProfile = {
        id,
        name: cleanName,
        position: obs.position || 'Unknown',
        archetype: obs.impliedArchetype || 'Unknown',
        handsObserved: 1,
        voluntaryActions: isVoluntary ? 1 : 0,
        aggressiveActions: isAgg ? 1 : 0,
        passiveActions: isPassive && !isFold ? 1 : 0,
        foldActions: isFold ? 1 : 0,
        recentActions: obs.observedAction
          ? [{ timestamp: now, street: obs.street || 'Unknown', action: obs.observedAction }]
          : [],
        notes: '',
        tailoredAdvice:
          obs.exploitativeTip ||
          ARCHETYPE_GUIDANCE[obs.impliedArchetype || 'Unknown'].strategy,
        lastUpdated: now,
      };
      map.set(id, created);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.lastUpdated - a.lastUpdated);
}

export function formatOpponentSummaryForPrompt(opponents: OpponentProfile[]): string {
  if (opponents.length === 0) return '';
  return opponents
    .slice(0, 8)
    .map((o) => {
      const vpipPct =
        o.handsObserved > 0 ? Math.round((o.voluntaryActions / o.handsObserved) * 100) : 0;
      const pfrPct =
        o.handsObserved > 0 ? Math.round((o.aggressiveActions / o.handsObserved) * 100) : 0;
      return `- ${o.name} (${o.position}): ${o.archetype}, ${o.handsObserved} spots, VPIP~${vpipPct}%, Agg~${pfrPct}%, recent: ${o.recentActions
        .slice(0, 2)
        .map((a) => `${a.street} ${a.action}`)
        .join(', ')}`;
    })
    .join('\n');
}
