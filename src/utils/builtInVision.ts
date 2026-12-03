import { createWorker, PSM, type Worker } from 'tesseract.js';
import type {
  CoachingStyle,
  GameFormat,
  ObservedOpponent,
  OpponentArchetype,
  TableAnalysis,
} from '../types/poker';
import { runLocalInstantCoach } from './localCoach';

let cardWorkerPromise: Promise<Worker> | null = null;
let textWorkerPromise: Promise<Worker> | null = null;

function getTesseractPaths() {
  if (typeof window === 'undefined') {
    return {};
  }
  const base = window.location.origin;
  return {
    workerPath: `${base}/tesseract/worker.min.js`,
    corePath: `${base}/tesseract`,
    langPath: `${base}/tesseract`,
    workerBlobURL: false,
  };
}

async function getCardWorker(): Promise<Worker> {
  if (!cardWorkerPromise) {
    cardWorkerPromise = (async () => {
      const worker = await createWorker('eng', 1, getTesseractPaths());
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789AKQJT',
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
      });
      return worker;
    })().catch((err) => {
      cardWorkerPromise = null;
      throw err;
    });
  }
  return cardWorkerPromise;
}

async function getTextWorker(): Promise<Worker> {
  if (!textWorkerPromise) {
    textWorkerPromise = (async () => {
      const worker = await createWorker('eng', 1, getTesseractPaths());
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      });
      return worker;
    })().catch((err) => {
      textWorkerPromise = null;
      throw err;
    });
  }
  return textWorkerPromise;
}

export async function warmUpBuiltInVision(): Promise<void> {
  await Promise.all([getCardWorker(), getTextWorker()]);
}

interface CardBox {
  x: number;
  y: number;
  w: number;
  h: number;
  darkBg?: boolean;
}

function loadImageToCanvas(dataUrl: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('Could not initialize 2D canvas context.'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('Failed to decode captured image frame.'));
    img.src = dataUrl;
  });
}

// Split wide touching/overlapping card clusters horizontally into individual card boxes
function splitWideCardBlob(box: CardBox, maxExpectedCards: number): CardBox[] {
  const aspect = box.w / Math.max(1, box.h);
  if (aspect <= 0.96) {
    return [box];
  }

  // Two overlapping or side-by-side cards
  if (aspect <= 1.88 || (maxExpectedCards === 2 && aspect <= 2.35)) {
    const overlapWidth = Math.round(box.w * 0.56);
    const secondX = box.x + Math.round(box.w * 0.44);
    return [
      { x: box.x, y: box.y, w: overlapWidth, h: box.h, darkBg: box.darkBg },
      {
        x: secondX,
        y: box.y,
        w: Math.max(12, box.x + box.w - secondX),
        h: box.h,
        darkBg: box.darkBg,
      },
    ];
  }

  // Reject ultra-wide white bars when only looking for 2 hero cards
  if (maxExpectedCards === 2) {
    return [];
  }

  // 3..5 touching board cards
  if (aspect > 4.9) {
    return [];
  }
  const estimated = Math.min(maxExpectedCards, Math.max(3, Math.round(box.w / (box.h * 0.72))));
  const sliceW = Math.round(box.w / estimated);
  const res: CardBox[] = [];
  for (let i = 0; i < estimated; i++) {
    res.push({
      x: box.x + i * sliceW,
      y: box.y,
      w: i === estimated - 1 ? box.x + box.w - (box.x + i * sliceW) : sliceW,
      h: box.h,
      darkBg: box.darkBg,
    });
  }
  return res;
}

// Detect bright/off-white playing card rectangles (including overlapping cards)
function detectCardBoxesInZone(
  imgData: ImageData,
  zone: { x0: number; y0: number; x1: number; y1: number },
  maxCards: number,
  mode: 'white' | 'solid4color' = 'white'
): CardBox[] {
  const { width, height, data } = imgData;
  const zx0 = Math.max(0, Math.floor(zone.x0 * width));
  const zy0 = Math.max(0, Math.floor(zone.y0 * height));
  const zx1 = Math.min(width - 1, Math.floor(zone.x1 * width));
  const zy1 = Math.min(height - 1, Math.floor(zone.y1 * height));

  const zw = zx1 - zx0 + 1;
  const zh = zy1 - zy0 + 1;
  if (zw <= 12 || zh <= 12) return [];

  const mask = new Uint8Array(zw * zh);
  for (let y = 0; y < zh; y++) {
    const py = zy0 + y;
    for (let x = 0; x < zw; x++) {
      const px = zx0 + x;
      const idx = (py * width + px) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      if (mode === 'white') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum >= 150 && spread <= 68) {
          mask[y * zw + x] = 1;
        }
      } else {
        // Solid 4-color poker deck faces (blue diamonds, red hearts, green clubs)
        const isBlueCard = b > 125 && b - r > 40 && b > g + 15;
        const isRedCard = r > 135 && r - g > 45 && r - b > 45;
        const isGreenCard = g > 110 && g - r > 35 && g - b > 20;
        if (isBlueCard || isRedCard || isGreenCard) {
          mask[y * zw + x] = 1;
        }
      }
    }
  }

  const visited = new Uint8Array(zw * zh);
  const rawBoxes: CardBox[] = [];
  const queue = new Int32Array(zw * zh);

  const minW = Math.max(14, Math.floor(width * 0.015));
  const maxW = Math.floor(width * (maxCards >= 3 ? 0.72 : 0.45));
  const minH = Math.max(20, Math.floor(height * 0.03));
  const maxH = Math.floor(height * 0.34);
  const minHOverW = maxCards >= 3 ? 0.18 : 0.42;

  for (let y = 0; y < zh; y += 2) {
    for (let x = 0; x < zw; x += 2) {
      const start = y * zw + x;
      if (!mask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % zw;
        const cy = (cur / zw) | 0;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx > 0) {
          const n = cur - 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx + 1 < zw) {
          const n = cur + 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - zw;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy + 1 < zh) {
          const n = cur + zw;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const hOverW = bh / Math.max(1, bw);
      const fill = area / Math.max(1, bw * bh);

      if (
        bw >= minW &&
        bw <= maxW &&
        bh >= minH &&
        bh <= maxH &&
        hOverW >= minHOverW &&
        hOverW <= 2.25 &&
        fill >= 0.36
      ) {
        rawBoxes.push({
          x: zx0 + minX,
          y: zy0 + minY,
          w: bw,
          h: bh,
          darkBg: mode === 'solid4color',
        });
      }
    }
  }

  rawBoxes.sort((a, b) => a.x - b.x);
  const splitBoxes: CardBox[] = [];
  for (const box of rawBoxes) {
    splitBoxes.push(...splitWideCardBlob(box, maxCards));
  }

  // Prefer boxes shaped like playing cards (w/h near 0.72) and keep up to maxCards + 4 for OCR validation
  const limit = maxCards + 4;
  if (splitBoxes.length > limit) {
    splitBoxes.sort((a, b) => {
      const scoreA = a.h * a.w / (1 + Math.abs(a.w / Math.max(1, a.h) - 0.72) * 4);
      const scoreB = b.h * b.w / (1 + Math.abs(b.w / Math.max(1, b.h) - 0.72) * 4);
      return scoreB - scoreA;
    });
    return splitBoxes.slice(0, limit).sort((a, b) => a.x - b.x);
  }
  return splitBoxes;
}

// Classify suit by analyzing colored ink pixels or solid card background
function detectCardSuit(srcCanvas: HTMLCanvasElement, box: CardBox): 's' | 'h' | 'd' | 'c' {
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 's';

  const img = ctx.getImageData(box.x, box.y, box.w, box.h);
  const { data, width, height } = img;

  let redCount = 0;
  let blueCount = 0;
  let greenCount = 0;
  let darkCount = 0;

  let bgRed = 0;
  let bgBlue = 0;
  let bgGreen = 0;

  const pipStartY = Math.floor(height * 0.34);
  const pipPixels: Array<{ x: number; y: number }> = [];

  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (box.darkBg) {
        if (b > 120 && b - r > 35) bgBlue++;
        else if (r > 130 && r - g > 40) bgRed++;
        else if (g > 105 && g - r > 30) bgGreen++;
      }

      if (r > 165 && g > 165 && b > 165) continue;

      if (b - r > 28 && b > g + 8) {
        blueCount++;
      } else if (g - r > 20 && g > b + 5) {
        greenCount++;
      } else if (r - g > 34 && r - b > 34) {
        redCount++;
      } else if (r < 125 && g < 125 && b < 125) {
        darkCount++;
      }

      if (y >= pipStartY) {
        pipPixels.push({ x, y });
      }
    }
  }

  if (box.darkBg) {
    if (bgBlue >= bgRed && bgBlue >= bgGreen && bgBlue > 20) return 'd';
    if (bgGreen >= bgRed && bgGreen >= bgBlue && bgGreen > 20) return 'c';
    if (bgRed > 20) return 'h';
  }

  // 4-color deck unambiguous signals
  if (blueCount > 10 && blueCount >= redCount * 0.45) return 'd';
  if (greenCount > 10 && greenCount >= redCount * 0.45) return 'c';

  if (redCount > darkCount && redCount > 8) {
    if (pipPixels.length > 10) {
      let minY = height;
      let maxY = 0;
      let minX = width;
      let maxX = 0;
      for (const p of pipPixels) {
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      }
      const pw = maxX - minX + 1;
      const ph = maxY - minY + 1;
      const topRowBand = minY + Math.max(1, Math.floor(ph * 0.22));
      const midXStart = minX + pw * 0.42;
      const midXEnd = minX + pw * 0.58;
      let topCenterHits = 0;
      let topSideHits = 0;
      for (const p of pipPixels) {
        if (p.y <= topRowBand) {
          if (p.x >= midXStart && p.x <= midXEnd) topCenterHits++;
          else topSideHits++;
        }
      }
      if (topSideHits > topCenterHits * 1.3) return 'h';
      return 'd';
    }
    return 'h';
  }

  if (pipPixels.length > 10) {
    let minY = height;
    let maxY = 0;
    for (const p of pipPixels) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const ph = maxY - minY + 1;
    const upperY = minY + ph * 0.25;
    const midY = minY + ph * 0.55;
    const upperXs: number[] = [];
    const midXs: number[] = [];
    for (const p of pipPixels) {
      if (Math.abs(p.y - upperY) <= 2) upperXs.push(p.x);
      if (Math.abs(p.y - midY) <= 2) midXs.push(p.x);
    }
    const upperSpan =
      upperXs.length > 0 ? Math.max(...upperXs) - Math.min(...upperXs) : 0;
    const midSpan = midXs.length > 0 ? Math.max(...midXs) - Math.min(...midXs) : 1;
    if (upperSpan / Math.max(1, midSpan) < 0.42) return 's';
    return 'c';
  }

  return 's';
}

function normalizeRankOcr(raw: string): string | null {
  const cleaned = raw.replace(/[^0-9A-Z]/gi, '').toUpperCase();
  if (!cleaned) return null;
  if (cleaned.includes('10') || cleaned === 'T' || cleaned === 'I0' || cleaned === '1O') {
    return 'T';
  }
  const first = cleaned[0];
  if (first === '0') return 'Q';
  if (first === '1') return 'T';
  if ('AKQJT98765432'.includes(first)) return first;
  return null;
}

async function ocrCornerSubregion(
  srcCanvas: HTMLCanvasElement,
  cropX: number,
  cropY: number,
  cropW: number,
  cropH: number,
  worker: Worker,
  lightTextOnDarkBg = false
): Promise<string | null> {
  const scale = 3;
  const pad = 16;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW * scale + pad * 2;
  outCanvas.height = cropH * scale + pad * 2;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    srcCanvas,
    cropX,
    cropY,
    cropW,
    cropH,
    pad,
    pad,
    cropW * scale,
    cropH * scale
  );

  const img = ctx.getImageData(0, 0, outCanvas.width, outCanvas.height);
  const d = img.data;

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  if (lightTextOnDarkBg) {
    const threshold = Math.max(135, minLum + (maxLum - minLum) * 0.52);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // White rank ink becomes black (0), darker card fill becomes white (255)
      const v = lum > threshold ? 0 : 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
  } else {
    const threshold = Math.min(200, Math.max(115, minLum + (maxLum - minLum) * 0.58));
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum < threshold ? 0 : 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const res = await worker.recognize(outCanvas);
  return normalizeRankOcr(res.data.text);
}

async function readCardRank(
  srcCanvas: HTMLCanvasElement,
  box: CardBox,
  worker: Worker
): Promise<string | null> {
  // Primary: top-left rank corner sized to fit double-digit "10" while excluding lower suit pip
  const tight = await ocrCornerSubregion(
    srcCanvas,
    box.x + Math.floor(box.w * 0.03),
    box.y + Math.floor(box.h * 0.03),
    Math.max(12, Math.floor(box.w * 0.62)),
    Math.max(12, Math.floor(box.h * 0.36)),
    worker,
    Boolean(box.darkBg)
  );
  if (tight) return tight;

  // Fallback: slightly taller corner for oversized-rank decks
  return ocrCornerSubregion(
    srcCanvas,
    box.x + Math.floor(box.w * 0.03),
    box.y + Math.floor(box.h * 0.03),
    Math.max(14, Math.floor(box.w * 0.72)),
    Math.max(14, Math.floor(box.h * 0.48)),
    worker,
    Boolean(box.darkBg)
  );
}

async function readZoneText(
  srcCanvas: HTMLCanvasElement,
  zone: { x0: number; y0: number; x1: number; y1: number },
  worker: Worker
): Promise<string> {
  const sx = Math.floor(zone.x0 * srcCanvas.width);
  const sy = Math.floor(zone.y0 * srcCanvas.height);
  const sw = Math.max(20, Math.floor((zone.x1 - zone.x0) * srcCanvas.width));
  const sh = Math.max(20, Math.floor((zone.y1 - zone.y0) * srcCanvas.height));

  const scale = 2;
  const c = document.createElement('canvas');
  c.width = sw * scale;
  c.height = sh * scale;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';

  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, c.width, c.height);

  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    // Use perceptual luminance so white text on blue/green/red buttons stays distinct from button fill
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum > 165 ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const res = await worker.recognize(c);
  return res.data.text || '';
}

function extractMoneyValue(text: string, keywordRegex: RegExp): string | null {
  const match = text.match(keywordRegex);
  if (!match) return null;
  const num = match[1]?.replace(/,/g, '');
  return num ? `$${num}` : null;
}

function parseOpponentsFromTableText(text: string): ObservedOpponent[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const opponents: ObservedOpponent[] = [];
  const actionPattern = /(check-?raise|raise|bet|call|fold|all-?in|limp)/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.toLowerCase().includes('hero')) continue;
    const actMatch = line.match(actionPattern);
    if (!actMatch) continue;

    const actionWord = actMatch[1];
    const amountMatch = line.match(/\$?\d+(?:\.\d+)?/);
    const observedAction = amountMatch
      ? `${actionWord} $${amountMatch[0].replace('$', '')}`
      : actionWord;

    const nameCandidate =
      (i > 0 && !lines[i - 1].match(actionPattern) ? lines[i - 1] : '') || line;
    const posMatch = nameCandidate.match(/\b(UTG|MP|HJ|CO|BTN|SB|BB)\b/i);
    const position = posMatch ? posMatch[1].toUpperCase() : 'Seat';

    const cleanName = nameCandidate
      .replace(/\(?(UTG|MP|HJ|CO|BTN|SB|BB)\)?/gi, '')
      .replace(/\$\d+(?:\.\d+)?/g, '')
      .replace(/[^a-zA-Z0-9_ -]/g, '')
      .trim()
      .slice(0, 18);

    const lowerAct = actionWord.toLowerCase();
    const isAgg = lowerAct.includes('raise') || lowerAct.includes('bet') || lowerAct.includes('all');
    const isPassive = lowerAct.includes('call') || lowerAct.includes('limp');

    const impliedArchetype: OpponentArchetype = isAgg
      ? 'Loose-Aggressive'
      : isPassive
      ? 'Loose-Passive'
      : 'Unknown';

    opponents.push({
      seatOrName: cleanName || `Player (${position})`,
      position,
      stackBB: '—',
      observedAction,
      street: 'Table',
      impliedArchetype,
      aggressionSignal: isAgg ? 'Aggressive' : 'Passive',
      loosenessSignal: isPassive ? 'Loose' : 'Normal',
      exploitativeTip: isAgg
        ? 'Respect multi-street aggression or trap with strong made hands.'
        : isPassive
        ? 'Avoid bluffing; bet strong value hands larger.'
        : 'Continue observing showdown frequencies.',
    });
  }

  return opponents.slice(0, 5);
}

export async function analyzeTableWithBuiltInAI(params: {
  dataUrl: string;
  gameFormat: GameFormat;
  coachingStyle: CoachingStyle;
  fallbackHeroPosition?: string;
}): Promise<{ analysis: TableAnalysis; latencyMs: number }> {
  const startedAt = performance.now();
  const canvas = await loadImageToCanvas(params.dataUrl);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not read canvas image data.');
  }

  const fullImgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Detect card rectangles in Board and Hero zones (supports overlapping hole & board cards)
  let boardBoxes = detectCardBoxesInZone(
    fullImgData,
    { x0: 0.16, y0: 0.22, x1: 0.84, y1: 0.58 },
    5,
    'white'
  );
  if (boardBoxes.length === 0) {
    boardBoxes = detectCardBoxesInZone(
      fullImgData,
      { x0: 0.16, y0: 0.22, x1: 0.84, y1: 0.58 },
      5,
      'solid4color'
    );
  }

  let heroBoxes = detectCardBoxesInZone(
    fullImgData,
    { x0: 0.2, y0: 0.55, x1: 0.8, y1: 0.95 },
    2,
    'white'
  );
  if (heroBoxes.length < 2) {
    heroBoxes = detectCardBoxesInZone(
      fullImgData,
      { x0: 0.04, y0: 0.46, x1: 0.96, y1: 0.98 },
      2,
      'white'
    );
  }
  if (heroBoxes.length < 2) {
    heroBoxes = detectCardBoxesInZone(
      fullImgData,
      { x0: 0.04, y0: 0.46, x1: 0.96, y1: 0.98 },
      2,
      'solid4color'
    );
  }

  const [cardWorker, textWorker] = await Promise.all([getCardWorker(), getTextWorker()]);

  const detectedBoxes: NonNullable<TableAnalysis['detectedBoxes']> = [];

  const readCards = async (
    boxes: CardBox[],
    group: 'hero' | 'board',
    maxKeep: number
  ): Promise<string[]> => {
    const out: string[] = [];
    for (const box of boxes) {
      if (out.length >= maxKeep) break;
      const rank = await readCardRank(canvas, box, cardWorker);
      if (rank) {
        const suit = detectCardSuit(canvas, box);
        const code = `${rank}${suit}`;
        if (!out.includes(code)) {
          out.push(code);
          detectedBoxes.push({
            x: box.x / canvas.width,
            y: box.y / canvas.height,
            w: box.w / canvas.width,
            h: box.h / canvas.height,
            label: code,
            group,
          });
        }
      }
    }
    return out;
  };

  const heroCards = await readCards(heroBoxes, 'hero', 2);
  const boardCards = await readCards(boardBoxes, 'board', 5);

  const [potText, actionText, upperTableText] = await Promise.all([
    readZoneText(canvas, { x0: 0.2, y0: 0.16, x1: 0.8, y1: 0.46 }, textWorker),
    readZoneText(canvas, { x0: 0.3, y0: 0.66, x1: 0.99, y1: 0.99 }, textWorker),
    readZoneText(canvas, { x0: 0.04, y0: 0.08, x1: 0.96, y1: 0.55 }, textWorker),
  ]);

  const potSize =
    extractMoneyValue(potText, /Pot\s*[: ]*\$?\s*(\d+(?:[.,]\d+)?)/i) ||
    extractMoneyValue(potText, /\$\s*(\d+(?:[.,]\d+)?)/) ||
    '0';

  const toCall =
    extractMoneyValue(actionText, /Call\s*\$?\s*(\d+(?:[.,]\d+)?)/i) ||
    extractMoneyValue(actionText, /Bet\s*\$?\s*(\d+(?:[.,]\d+)?)/i) ||
    '0';

  const heroPosMatch = actionText.match(/\b(UTG|MP|HJ|CO|BTN|SB|BB)\b/i);
  const heroPosition = heroPosMatch
    ? heroPosMatch[1].toUpperCase()
    : params.fallbackHeroPosition || 'BTN';

  const opponents = parseOpponentsFromTableText(upperTableText);
  const primaryArchetype: OpponentArchetype =
    opponents.find((o) => o.impliedArchetype !== 'Unknown')?.impliedArchetype || 'Unknown';

  const localAnalysis = runLocalInstantCoach({
    heroCards,
    boardCards,
    potStr: potSize,
    toCallStr: toCall,
    heroPosition,
    opponentsCount: Math.max(
      1,
      opponents.filter((o) => !o.observedAction.toLowerCase().includes('fold')).length
    ),
    villainArchetype: primaryArchetype,
    gameFormat: params.gameFormat,
    coachingStyle: params.coachingStyle,
  });

  const latencyMs = Math.round(performance.now() - startedAt);
  const tableDetected = heroCards.length === 2 || boardCards.length >= 3;
  const partialBoardSummary =
    heroCards.length < 2 && boardCards.length >= 3
      ? `Locked board (${boardCards.join(' ')}), waiting on 2 hole cards — drag Crop Table around your table or pick hole cards below.`
      : localAnalysis.actionSummary;

  return {
    latencyMs,
    analysis: {
      ...localAnalysis,
      actionSummary: partialBoardSummary,
      tableDetected,
      stakes: 'Built-in AI',
      confidence: heroCards.length === 2 ? 'High' : heroCards.length === 1 ? 'Medium' : 'Low',
      opponents,
      detectedBoxes,
      tableNote: tableDetected
        ? `Built-in AI locked ${heroCards.length} hero + ${boardCards.length} board cards in ${latencyMs}ms`
        : `Found ${heroBoxes.length} hero / ${boardBoxes.length} board shapes (${heroCards.join(', ') || 'none'} read) in ${latencyMs}ms. Drag Crop Table around just the poker table if cards are small or off-center.`,
    },
  };
}
