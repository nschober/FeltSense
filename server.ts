import http from 'http';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'API key is not configured. Check Settings > Secrets.',
    };
  }
  if (rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached. Slow down the Auto-Watch interval or retry in a few seconds.',
    };
  }
  if (rawMessage.includes('400') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      message: 'Invalid API key or malformed request. Check Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Failed to reach Gemini coaching service.',
  };
}

const TABLE_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tableDetected: {
      type: Type.BOOLEAN,
      description: 'True if a poker table (cards, pot, seats, or poker UI) is clearly visible in the image.',
    },
    gameType: {
      type: Type.STRING,
      description: 'Game variant such as No-Limit Holdem, PLO, Short Deck, or Unknown.',
    },
    stakes: {
      type: Type.STRING,
      description: 'Visible stakes or blind levels (e.g. $0.25/$0.50 or 500/1000) or Unknown.',
    },
    street: {
      type: Type.STRING,
      description: 'One of: Preflop, Flop, Turn, River, Showdown, Unknown.',
    },
    heroPosition: {
      type: Type.STRING,
      description: 'Hero seat position if determinable from dealer button (e.g. BTN, CO, HJ, MP, UTG, SB, BB, or Unknown).',
    },
    heroCards: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Hero hole cards in standard 2-char notation like Ah, Kd, Ts, 7c. Empty array if not visible.',
    },
    boardCards: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Community board cards in standard 2-char notation like Qs, Jd, 4c. Empty array if preflop or not visible.',
    },
    potSize: {
      type: Type.STRING,
      description: 'Total pot size shown on screen (e.g. $24.50 or 18.5 BB).',
    },
    toCall: {
      type: Type.STRING,
      description: 'Amount hero needs to call right now (e.g. $8.00 or 0).',
    },
    effectiveStack: {
      type: Type.STRING,
      description: 'Effective stack depth (hero or active villain stack in $ or BB).',
    },
    potOddsPct: {
      type: Type.NUMBER,
      description: 'Numeric pot odds percentage required to call (toCall / (pot + toCall) * 100), or null if no bet to call.',
      nullable: true,
    },
    spr: {
      type: Type.NUMBER,
      description: 'Stack-to-Pot Ratio (effectiveStack / potSize), or null if unknown.',
      nullable: true,
    },
    estimatedEquityPct: {
      type: Type.NUMBER,
      description: 'Estimated hero hand equity percentage (0-100) vs typical villain range in this spot, or null.',
      nullable: true,
    },
    recommendedAction: {
      type: Type.STRING,
      description: 'One of: FOLD, CHECK, CALL, BET, RAISE, ALL_IN, WAIT.',
    },
    sizing: {
      type: Type.STRING,
      description: 'Recommended bet/raise sizing (e.g. 66% pot (~$16), 2.5x open, Check/Fold, N/A).',
    },
    confidence: {
      type: Type.STRING,
      description: 'One of: High, Medium, Low.',
    },
    actionSummary: {
      type: Type.STRING,
      description: 'Crisp 1-sentence actionable coaching directive suitable for quick reading or voice callout.',
    },
    reasoning: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 concise strategic bullets covering hand strength, board texture, pot odds, and villain range.',
    },
    alternativePlay: {
      type: Type.STRING,
      description: 'Exploitative adjustment or mixed-frequency alternative based on player pool tendencies.',
    },
    leakWarning: {
      type: Type.STRING,
      description: 'Specific warning if a common poker leak is present in this spot (e.g. open-limping, cold-calling 3-bets OOP), or null.',
      nullable: true,
    },
    tableNote: {
      type: Type.STRING,
      description: 'Brief note on table dynamics, active players, or screen clarity.',
    },
    opponents: {
      type: Type.ARRAY,
      description: 'Active or notable opponents visible at the table with their observed actions and inferred archetype.',
      items: {
        type: Type.OBJECT,
        properties: {
          seatOrName: {
            type: Type.STRING,
            description: 'Player screen name or seat label (e.g. Villain_99 or Seat 3).',
          },
          position: {
            type: Type.STRING,
            description: 'Table position relative to dealer button (UTG, MP, CO, BTN, SB, BB, or Seat #).',
          },
          stackBB: {
            type: Type.STRING,
            description: 'Visible stack size in BB or currency.',
          },
          observedAction: {
            type: Type.STRING,
            description: 'What the player just did or has posted (e.g. Raised 3x, Limped, Bet 75% pot, Folded, Check-called).',
          },
          street: {
            type: Type.STRING,
            description: 'Street of the observed action (Preflop, Flop, Turn, River).',
          },
          impliedArchetype: {
            type: Type.STRING,
            description: 'One of: Tight-Aggressive, Loose-Aggressive, Tight-Passive, Loose-Passive, Maniac, Unknown.',
          },
          aggressionSignal: {
            type: Type.STRING,
            description: 'One of: Passive, Balanced, Aggressive, Hyper-Aggressive.',
          },
          loosenessSignal: {
            type: Type.STRING,
            description: 'One of: Tight, Normal, Loose.',
          },
          exploitativeTip: {
            type: Type.STRING,
            description: 'Short tailored strategic tip against this opponent.',
          },
        },
        required: [
          'seatOrName',
          'position',
          'stackBB',
          'observedAction',
          'street',
          'impliedArchetype',
          'aggressionSignal',
          'loosenessSignal',
          'exploitativeTip',
        ],
      },
    },
  },
  required: [
    'tableDetected',
    'gameType',
    'stakes',
    'street',
    'heroPosition',
    'heroCards',
    'boardCards',
    'potSize',
    'toCall',
    'effectiveStack',
    'recommendedAction',
    'sizing',
    'confidence',
    'actionSummary',
    'reasoning',
    'alternativePlay',
    'tableNote',
    'opponents',
  ],
};

const LEAK_AUDIT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sessionSummary: {
      type: Type.STRING,
      description: '2-3 sentence summary of the player session spots and overall strategic profile.',
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2-3 positive tendencies observed across the hands.',
    },
    leaks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'High, Medium, or Low' },
          pattern: { type: Type.STRING },
          adjustment: { type: Type.STRING },
        },
        required: ['title', 'severity', 'pattern', 'adjustment'],
      },
    },
    drillRecommendation: {
      type: Type.STRING,
      description: 'One focused practice drill to run before the next session.',
    },
  },
  required: ['sessionSummary', 'strengths', 'leaks', 'drillRecommendation'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/poker/analyze', async (req, res) => {
    const startedAt = Date.now();
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        gameFormat = 'Cash 6-Max',
        coachingStyle = 'Balanced GTO',
        opponentSummary = '',
        deepMode = false,
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        gameFormat?: string;
        coachingStyle?: string;
        opponentSummary?: string;
        deepMode?: boolean;
      };

      if (!imageBase64) {
        res.status(400).json({ error: 'Missing imageBase64 payload.' });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

      const systemInstruction = `You are a fast real-time poker coach reading a live poker table screenshot.
Format: ${gameFormat}. Style: ${coachingStyle}.
1. If no poker table is visible, set tableDetected=false, recommendedAction="WAIT".
2. Read exact card ranks (2-9,T,J,Q,K,A) and suits (s,h,d,c). Handle 4-color decks (green=c, blue=d, red=h, black=s) accurately.
3. Extract potSize, toCall, effectiveStack, heroPosition, and active opponent actions/archetypes (Tight-Aggressive, Loose-Aggressive, Tight-Passive, Loose-Passive, Maniac, Unknown).
4. Give a decisive recommendedAction, sizing, and concise actionSummary (<18 words).`;

      const promptText = opponentSummary
        ? `Read this table frame. Tracked opponents:\n${opponentSummary}`
        : `Read this poker table frame and give immediate action advice.`;

      // Optional 100% local Ollama vision endpoint when running locally with LOCAL_VISION_URL
      const localVisionUrl = process.env.LOCAL_VISION_URL?.trim();
      if (localVisionUrl) {
        const localModel = process.env.LOCAL_VISION_MODEL?.trim() || 'qwen2.5vl:7b';
        const localResp = await fetch(localVisionUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: localModel,
            stream: false,
            format: 'json',
            messages: [
              {
                role: 'system',
                content: `${systemInstruction}\nReturn strict JSON matching: tableDetected (boolean), gameType, stakes, street, heroPosition, heroCards (string[]), boardCards (string[]), potSize, toCall, effectiveStack, potOddsPct (number|null), spr (number|null), estimatedEquityPct (number|null), recommendedAction (FOLD|CHECK|CALL|BET|RAISE|ALL_IN|WAIT), sizing, confidence (High|Medium|Low), actionSummary, reasoning (string[]), alternativePlay, leakWarning (string|null), tableNote, opponents (array).`,
              },
              {
                role: 'user',
                content: promptText,
                images: [cleanBase64],
              },
            ],
          }),
        });

        if (!localResp.ok) {
          throw new Error(`Local vision server returned ${localResp.status}.`);
        }

        const localData = (await localResp.json()) as {
          message?: { content?: string };
          response?: string;
        };
        const rawLocal = (localData.message?.content ?? localData.response ?? '{}').trim();
        const parsedLocal = JSON.parse(rawLocal);
        res.json({
          analysis: parsedLocal,
          latencyMs: Date.now() - startedAt,
          engine: `local:${localModel}`,
        });
        return;
      }

      const ai = getAiClient();
      const modelName = deepMode ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';
      const thinkingLevel = deepMode ? ThinkingLevel.MEDIUM : ThinkingLevel.MINIMAL;

      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: TABLE_ANALYSIS_SCHEMA,
          thinkingConfig: {
            thinkingLevel,
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        analysis: parsed,
        latencyMs: Date.now() - startedAt,
        engine: deepMode ? 'deep' : 'turbo',
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/poker/ask', async (req, res) => {
    try {
      const {
        question,
        imageBase64,
        mimeType = 'image/jpeg',
        spotSummary,
        gameFormat = 'Cash 6-Max',
        coachingStyle = 'Balanced GTO',
        history = [],
      } = req.body as {
        question?: string;
        imageBase64?: string;
        mimeType?: string;
        spotSummary?: string;
        gameFormat?: string;
        coachingStyle?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
      };

      if (!question?.trim()) {
        res.status(400).json({ error: 'Question cannot be empty.' });
        return;
      }

      const ai = getAiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType,
            data: imageBase64.replace(/^data:image\/\w+;base64,/, ''),
          },
        });
      }

      const historyBlock = history
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Player' : 'Coach'}: ${m.text}`)
        .join('\n');

      parts.push({
        text: `Game context: ${gameFormat} (${coachingStyle})
Spot summary: ${spotSummary || 'Current table spot'}
${historyBlock ? `Conversation so far:\n${historyBlock}\n` : ''}
Player question: ${question}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction:
            'You are a sharp, concise poker coach answering follow-up questions about a specific hand or opponent. Give concrete ranges, sizing math, and exploitative adjustments in 2-4 crisp paragraphs or bullets. Never use filler.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      res.json({ answer: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/poker/leak-audit', async (req, res) => {
    try {
      const {
        hands = [],
        opponents = [],
        gameFormat = 'Cash 6-Max',
        coachingStyle = 'Balanced GTO',
      } = req.body as {
        hands?: Array<Record<string, unknown>>;
        opponents?: Array<Record<string, unknown>>;
        gameFormat?: string;
        coachingStyle?: string;
      };

      if (!hands.length) {
        res.status(400).json({ error: 'Log at least one analyzed hand before generating a leak audit.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this poker session (${gameFormat}, ${coachingStyle}) and build a structured leak audit.
Analyzed hands (${hands.length}):
${JSON.stringify(hands.slice(0, 25))}

Tracked opponents (${opponents.length}):
${JSON.stringify(opponents.slice(0, 12))}`,
        config: {
          systemInstruction:
            'You are a poker performance coach auditing a session log. Identify real recurring leaks, strengths, and concrete study drills grounded strictly in the provided hands and opponent dynamics.',
          responseMimeType: 'application/json',
          responseSchema: LEAK_AUDIT_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const report = JSON.parse(rawText);
      res.json({ report });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FeltSense Poker Coach server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
