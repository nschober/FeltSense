interface SampleSeat {
  name: string;
  stack: string;
  posLabel: string;
  action?: string;
  bet?: string;
  isDealer?: boolean;
  x: number;
  y: number;
}

interface SampleSpec {
  stakes: string;
  pot: string;
  heroCards: string[];
  boardCards: string[];
  heroBet?: string;
  heroStack: string;
  toCallButton: string;
  seats: SampleSeat[];
}

const SAMPLES: Record<string, SampleSpec> = {
  'btn-cbet': {
    stakes: 'NL50 · $0.25/$0.50 · 6-Max',
    pot: '$24.50',
    heroCards: ['Ah', 'Kd'],
    boardCards: ['Qs', 'Jd', '4c'],
    heroBet: '$4.50',
    heroStack: '$48.20',
    toCallButton: 'Call $9.00',
    seats: [
      { name: 'Grinder_88', stack: '$52.10', posLabel: 'SB', action: 'Folded', x: 160, y: 220 },
      { name: 'VortexLag', stack: '$61.40', posLabel: 'BB', action: 'Check-Raise $13.50', bet: '$13.50', x: 320, y: 105 },
      { name: 'NitKing_92', stack: '$44.00', posLabel: 'UTG', action: 'Folded', x: 640, y: 105 },
      { name: 'SteadyEddie', stack: '$39.75', posLabel: 'CO', action: 'Folded', x: 800, y: 220 },
      { name: 'Hero', stack: '$48.20', posLabel: 'BTN', isDealer: true, x: 480, y: 455 },
    ],
  },
  'co-draw': {
    stakes: 'NL100 · $0.50/$1.00 · 6-Max',
    pot: '$42.00',
    heroCards: ['As', '7s'],
    boardCards: ['Ks', '9s', '3d', '2c'],
    heroStack: '$94.50',
    toCallButton: 'Call $26.00',
    seats: [
      { name: 'RiverRat77', stack: '$112.00', posLabel: 'BTN', isDealer: true, action: 'Folded', x: 760, y: 375 },
      { name: 'TightTom', stack: '$86.30', posLabel: 'SB', action: 'Folded', x: 200, y: 365 },
      { name: 'Station_Mike', stack: '$148.20', posLabel: 'BB', action: 'Bet $26.00', bet: '$26.00', x: 240, y: 135 },
      { name: 'EuroPro', stack: '$104.00', posLabel: 'UTG', action: 'Folded', x: 690, y: 135 },
      { name: 'Hero', stack: '$94.50', posLabel: 'CO', x: 480, y: 455 },
    ],
  },
  'bb-river': {
    stakes: 'NL100 · $0.50/$1.00 · 6-Max',
    pot: '$68.00',
    heroCards: ['Qc', 'Jc'],
    boardCards: ['Qh', '8d', '5s', '2h', 'Tc'],
    heroStack: '$79.00',
    toCallButton: 'Call $48.00',
    seats: [
      { name: 'BluffMachine', stack: '$134.80', posLabel: 'BTN', isDealer: true, action: 'Bet $48.00', bet: '$48.00', x: 765, y: 245 },
      { name: 'QuietPaul', stack: '$98.00', posLabel: 'UTG', action: 'Folded', x: 240, y: 140 },
      { name: 'Aria_24', stack: '$102.50', posLabel: 'CO', action: 'Folded', x: 700, y: 130 },
      { name: 'Hero', stack: '$79.00', posLabel: 'BB', x: 480, y: 455 },
    ],
  },
};

function drawCard(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const rank = code.slice(0, -1).replace('T', '10');
  const suit = code.slice(-1);
  const suitSymbol =
    suit === 's' ? '♠' : suit === 'h' ? '♥' : suit === 'd' ? '♦' : '♣';
  const color =
    suit === 'h'
      ? '#dc2626'
      : suit === 'd'
      ? '#0284c7'
      : suit === 'c'
      ? '#059669'
      : '#0f172a';

  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(rank, x + 7, y + 24);

  ctx.font = '26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(suitSymbol, x + w / 2, y + h - 16);
  ctx.restore();
}

export function renderSamplePokerTableDataUrl(spotId: string): string {
  const spec = SAMPLES[spotId] || SAMPLES['btn-cbet'];
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, 960, 540);

  // Top table banner
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px sans-serif';
  ctx.fillText(spec.stakes, 24, 30);

  // Poker table rail & felt
  ctx.save();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(480, 275, 360, 170, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(480, 275, 336, 148, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Pot label
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(410, 175, 140, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Pot: ${spec.pot}`, 480, 196);

  // Board cards
  const cardW = 54;
  const cardH = 76;
  const totalW = spec.boardCards.length * (cardW + 8) - 8;
  const startX = 480 - totalW / 2;
  spec.boardCards.forEach((c, idx) => {
    drawCard(ctx, c, startX + idx * (cardW + 8), 225, cardW, cardH);
  });

  // Seats
  for (const seat of spec.seats) {
    if (seat.name === 'Hero') continue;
    ctx.save();
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = seat.bet ? '#f59e0b' : '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(seat.x - 75, seat.y - 28, 150, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${seat.name} (${seat.posLabel})`, seat.x, seat.y - 6);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(seat.stack, seat.x, seat.y + 13);

    if (seat.action) {
      ctx.fillStyle = seat.action.includes('Fold') ? '#64748b' : '#fbbf24';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(seat.action, seat.x, seat.y + 44);
    }

    if (seat.isDealer) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(seat.x + 62, seat.y - 20, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('D', seat.x + 62, seat.y - 16);
    }
    ctx.restore();
  }

  // Hero cards & seat
  drawCard(ctx, spec.heroCards[0], 422, 368, 54, 76);
  drawCard(ctx, spec.heroCards[1], 484, 368, 54, 76);

  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(395, 452, 170, 48, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  const heroSeat = spec.seats.find((s) => s.name === 'Hero');
  ctx.fillText(`Hero (${heroSeat?.posLabel || 'BTN'})`, 480, 473);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(spec.heroStack, 480, 491);

  if (heroSeat?.isDealer) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(558, 456, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('D', 558, 460);
  }

  // Action buttons bottom right
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(620, 465, 90, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Fold', 665, 489);

  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.roundRect(720, 465, 105, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(spec.toCallButton, 772, 489);

  ctx.fillStyle = '#059669';
  ctx.beginPath();
  ctx.roundRect(835, 465, 100, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Raise', 885, 489);

  return canvas.toDataURL('image/jpeg', 0.92);
}
