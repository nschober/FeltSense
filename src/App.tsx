import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Columns2,
  Download,
  Maximize2,
  Monitor,
  MonitorOff,
  Rows2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  CoachingStyle,
  CropRect,
  EngineMode,
  GameFormat,
  HandLogEntry,
  LayoutMode,
  LeakAuditReport,
  OpponentArchetype,
  OpponentProfile,
  TableAnalysis,
  WatchInterval,
} from './types/poker';
import {
  ARCHETYPE_GUIDANCE,
  formatOpponentSummaryForPrompt,
  mergeObservedOpponents,
} from './utils/opponentTracker';
import { runLocalInstantCoach } from './utils/localCoach';
import { analyzeTableWithBuiltInAI, warmUpBuiltInVision } from './utils/builtInVision';
import { renderSamplePokerTableDataUrl } from './utils/sampleTableRenderer';
import { ScreenWatcher } from './components/ScreenWatcher';
import { OddsCalculatorPanel } from './components/OddsCalculatorPanel';
import { OpponentTrackerPanel } from './components/OpponentTrackerPanel';
import { CoachingConsole } from './components/CoachingConsole';
import { HandLogView } from './components/HandLogView';
import { LeakReviewView } from './components/LeakReviewView';
import { WikiView } from './components/WikiView';

type ActiveView = 'live' | 'log' | 'leaks' | 'wiki';

declare global {
  interface Window {
    feltsenseDesktop?: {
      isDesktop: boolean;
      setLayoutMode: (mode: LayoutMode) => Promise<LayoutMode>;
      onLayoutChanged?: (handler: (mode: LayoutMode) => void) => () => void;
    };
  }
}

const STORAGE_OPPONENTS_KEY = 'feltsense_opponents_v1';
const STORAGE_HANDS_KEY = 'feltsense_hands_v1';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('live');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('normal');
  const [engineMode, setEngineMode] = useState<EngineMode>('builtin');
  const [gameFormat, setGameFormat] = useState<GameFormat>('Cash 6-Max');
  const [coachingStyle, setCoachingStyle] = useState<CoachingStyle>('Balanced GTO');
  const [watchInterval, setWatchInterval] = useState<WatchInterval>('smart');
  const [fourColorDeck, setFourColorDeck] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'credits' | 'installer' | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Screen capture & image state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastFrameSignatureRef = useRef<Uint8ClampedArray | null>(null);
  const lastAutoTriggerRef = useRef<number>(0);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [lastCaptureTime, setLastCaptureTime] = useState<number | null>(null);

  // Analysis & coaching state
  const [analysis, setAnalysis] = useState<TableAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);

  // Persistent session state
  const [opponents, setOpponents] = useState<OpponentProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_OPPONENTS_KEY);
      return saved ? (JSON.parse(saved) as OpponentProfile[]) : [];
    } catch {
      return [];
    }
  });

  const [hands, setHands] = useState<HandLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HANDS_KEY);
      return saved ? (JSON.parse(saved) as HandLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedArchetype, setSelectedArchetype] = useState<OpponentArchetype>('Unknown');
  const [leakReport, setLeakReport] = useState<LeakAuditReport | null>(null);
  const [isGeneratingAudit, setIsGeneratingAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OPPONENTS_KEY, JSON.stringify(opponents.slice(0, 30)));
    } catch {
      // ignore storage quota
    }
  }, [opponents]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HANDS_KEY, JSON.stringify(hands.slice(0, 40)));
    } catch {
      // ignore storage quota
    }
  }, [hands]);

  useEffect(() => {
    if (engineMode === 'builtin') {
      void warmUpBuiltInVision().catch((err) => {
        setAnalysisError(
          err instanceof Error
            ? `Built-in AI vision failed to load: ${err.message}`
            : 'Built-in AI vision engine failed to initialize.'
        );
      });
    }
  }, [engineMode]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  useEffect(() => {
    const unsub = window.feltsenseDesktop?.onLayoutChanged?.((mode) => {
      setLayoutMode(mode);
    });
    return () => {
      unsub?.();
    };
  }, []);

  const enteredNativeFullscreenRef = useRef(false);

  useEffect(() => {
    const onFsChange = () => {
      if (document.fullscreenElement) {
        enteredNativeFullscreenRef.current = true;
      } else if (enteredNativeFullscreenRef.current) {
        enteredNativeFullscreenRef.current = false;
        setLayoutMode((prev) => (prev === 'fullscreen' ? 'normal' : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleLayoutChange = useCallback((nextMode: LayoutMode) => {
    setLayoutMode(nextMode);
    if (window.feltsenseDesktop?.setLayoutMode) {
      void window.feltsenseDesktop.setLayoutMode(nextMode).catch(() => {});
      return;
    }
    if (typeof document !== 'undefined') {
      if (nextMode === 'fullscreen') {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } else if (document.fullscreenElement) {
        enteredNativeFullscreenRef.current = false;
        void document.exitFullscreen?.().catch(() => {});
      }
    }
  }, []);

  const speakDirective = useCallback(
    (text: string) => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.08;
      window.speechSynthesis.speak(utterance);
    },
    [voiceEnabled]
  );

  const captureVideoDataUrl = useCallback(
    (maxWidth = 1280, useCrop = true): { dataUrl: string; thumbUrl: string } | null => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;

      const activeRect = useCrop ? cropRect : null;
      const sx = activeRect ? Math.floor(activeRect.x * video.videoWidth) : 0;
      const sy = activeRect ? Math.floor(activeRect.y * video.videoHeight) : 0;
      const sw = activeRect
        ? Math.max(64, Math.floor(activeRect.width * video.videoWidth))
        : video.videoWidth;
      const sh = activeRect
        ? Math.max(64, Math.floor(activeRect.height * video.videoHeight))
        : video.videoHeight;

      const scale = Math.min(1, maxWidth / sw);
      const dw = Math.round(sw * scale);
      const dh = Math.round(sh * scale);

      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

      // Compact thumbnail for hand log storage
      const thumbCanvas = document.createElement('canvas');
      const tw = 320;
      const th = Math.round((dh / dw) * tw);
      thumbCanvas.width = tw;
      thumbCanvas.height = th;
      const tctx = thumbCanvas.getContext('2d');
      tctx?.drawImage(canvas, 0, 0, tw, th);
      const thumbUrl = thumbCanvas.toDataURL('image/jpeg', 0.65);

      return { dataUrl, thumbUrl };
    },
    [cropRect]
  );

  const runAnalysisOnDataUrl = useCallback(
    async (
      dataUrl: string,
      thumbUrl: string,
      source: 'screen' | 'upload' | 'paste' | 'sample',
      deepMode = false
    ) => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      setLastCaptureTime(Date.now());

      try {
        let nextAnalysis: TableAnalysis;

        if (engineMode === 'builtin' && !deepMode) {
          const builtInRes = await analyzeTableWithBuiltInAI({
            dataUrl,
            gameFormat,
            coachingStyle,
          });
          nextAnalysis = builtInRes.analysis;
        } else {
          const mimeMatch = dataUrl.match(/^data:(image\/\w+);base64,/);
          const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
          const useDeep = deepMode || engineMode === 'deep';

          const resp = await fetch('/api/poker/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: dataUrl,
              mimeType,
              gameFormat,
              coachingStyle,
              opponentSummary: formatOpponentSummaryForPrompt(opponents),
              deepMode: useDeep,
            }),
          });

          const payload = (await resp.json()) as { analysis?: TableAnalysis; error?: string };
          if (!resp.ok || !payload.analysis) {
            throw new Error(payload.error || 'Failed to analyze poker table.');
          }
          nextAnalysis = payload.analysis;
        }

        setAnalysis(nextAnalysis);

        if (nextAnalysis.tableDetected) {
          // Update tracked opponents
          if (nextAnalysis.opponents && nextAnalysis.opponents.length > 0) {
            setOpponents((prev) => mergeObservedOpponents(prev, nextAnalysis.opponents));
            const primaryVillain = nextAnalysis.opponents.find(
              (o) =>
                !o.observedAction.toLowerCase().includes('fold') &&
                o.impliedArchetype !== 'Unknown'
            );
            if (primaryVillain) {
              setSelectedArchetype(primaryVillain.impliedArchetype);
            }
          }

          // Log hand snapshot
          const entry: HandLogEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
            source,
            thumbnailDataUrl: thumbUrl,
            analysis: nextAnalysis,
            gameFormat,
            coachingStyle,
          };
          setHands((prev) => [entry, ...prev].slice(0, 60));

          if (nextAnalysis.recommendedAction !== 'WAIT') {
            speakDirective(
              `${nextAnalysis.recommendedAction}. ${
                nextAnalysis.sizing && nextAnalysis.sizing !== 'N/A' ? nextAnalysis.sizing + '. ' : ''
              }${nextAnalysis.actionSummary}`
            );
          }
        }
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to analyze frame.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [coachingStyle, engineMode, gameFormat, opponents, speakDirective]
  );

  const handleAnalyzeCurrentFrame = useCallback(
    (source: 'screen' | 'upload' | 'paste' | 'sample', deepMode = false) => {
      if (isAnalyzing) return;
      if (isStreaming) {
        const cap = captureVideoDataUrl(deepMode ? 1280 : 896);
        if (!cap) return;
        setPreviewImageUrl(cap.dataUrl);
        void runAnalysisOnDataUrl(cap.dataUrl, cap.thumbUrl, 'screen', deepMode);
      } else if (previewImageUrl) {
        void runAnalysisOnDataUrl(previewImageUrl, previewImageUrl, source, deepMode);
      }
    },
    [captureVideoDataUrl, isAnalyzing, isStreaming, previewImageUrl, runAnalysisOnDataUrl]
  );

  const stopScreenShare = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    lastFrameSignatureRef.current = null;
    setIsStreaming(false);
  }, []);

  const startScreenShare = useCallback(async () => {
    setStreamError(null);
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setStreamError(
        inIframe
          ? 'Screen sharing is blocked inside this embedded preview iframe by browser Permissions-Policy. Open FeltSense in a new browser tab (or run the FeltSense desktop app) to share your screen, or paste/upload a screenshot.'
          : 'Screen capture is not supported in this browser. Try Chrome, Edge, or Firefox, or paste/upload a table screenshot.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }

      setActiveView('live');
      setIsStreaming(true);
      setCropRect(null);
      lastFrameSignatureRef.current = null;
      lastAutoTriggerRef.current = 0;

      // Capture first frame right after video dimensions become ready
      window.setTimeout(() => {
        const cap = captureVideoDataUrl(896, false);
        if (cap) {
          lastAutoTriggerRef.current = Date.now();
          setPreviewImageUrl(cap.dataUrl);
          void runAnalysisOnDataUrl(cap.dataUrl, cap.thumbUrl, 'screen', false);
        }
      }, 450);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : String(err);
      const isPolicyOrPermission =
        name === 'NotAllowedError' ||
        msg.toLowerCase().includes('disallowed') ||
        msg.toLowerCase().includes('permissions policy') ||
        msg.toLowerCase().includes('permission') ||
        msg.toLowerCase().includes('denied');

      if (inIframe && isPolicyOrPermission) {
        setStreamError(
          'Your browser blocked screen sharing because this preview runs inside an embedded iframe without display-capture permission. Open FeltSense in a new tab or use the desktop app to enable live screen capture.'
        );
      } else if (isPolicyOrPermission) {
        setStreamError(
          'Screen share permission was cancelled or denied. Click Share Screen again and pick a window/tab, or paste (Ctrl+V) a screenshot.'
        );
      } else {
        setStreamError(
          `Could not start screen sharing (${msg || 'unknown error'}). Try opening in a new tab or pasting a screenshot.`
        );
      }
    }
  }, [stopScreenShare]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Auto-watch loop (smart pixel delta or fixed interval)
  useEffect(() => {
    if (!isStreaming || watchInterval === 'manual') return;

    const computeFrameChanged = (): boolean => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0) return false;
      const sx = cropRect ? Math.floor(cropRect.x * video.videoWidth) : 0;
      const sy = cropRect ? Math.floor(cropRect.y * video.videoHeight) : 0;
      const sw = cropRect
        ? Math.max(32, Math.floor(cropRect.width * video.videoWidth))
        : video.videoWidth;
      const sh = cropRect
        ? Math.max(32, Math.floor(cropRect.height * video.videoHeight))
        : video.videoHeight;

      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 80;
      sampleCanvas.height = 45;
      const ctx = sampleCanvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 80, 45);
      const data = ctx.getImageData(0, 0, 80, 45).data;

      const prev = lastFrameSignatureRef.current;
      lastFrameSignatureRef.current = new Uint8ClampedArray(data);
      if (!prev) return true;

      let diffPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        const delta =
          Math.abs(data[i] - prev[i]) +
          Math.abs(data[i + 1] - prev[i + 1]) +
          Math.abs(data[i + 2] - prev[i + 2]);
        if (delta > 28) diffPixels++;
      }
      const changeRatio = diffPixels / (80 * 45);
      return changeRatio > 0.008;
    };

    const delayMs =
      watchInterval === '2s'
        ? 2000
        : watchInterval === '4s'
        ? 4000
        : watchInterval === '8s'
        ? 8000
        : watchInterval === '15s'
        ? 15000
        : 750;

    const timer = window.setInterval(() => {
      if (isAnalyzing) return;
      const now = Date.now();
      if (watchInterval === 'smart') {
        if (now - lastAutoTriggerRef.current < 1200) return;
        if (computeFrameChanged()) {
          lastAutoTriggerRef.current = now;
          handleAnalyzeCurrentFrame('screen', false);
        }
      } else {
        lastAutoTriggerRef.current = now;
        handleAnalyzeCurrentFrame('screen', false);
      }
    }, delayMs);

    return () => window.clearInterval(timer);
  }, [cropRect, handleAnalyzeCurrentFrame, isAnalyzing, isStreaming, watchInterval]);

  // Global hotkey: press 'A' or Space (outside form fields) to analyze immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'a' || e.key === 'A' || e.code === 'Space') {
        if (isStreaming || previewImageUrl) {
          e.preventDefault();
          handleAnalyzeCurrentFrame(isStreaming ? 'screen' : 'upload', false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnalyzeCurrentFrame, isStreaming, previewImageUrl]);

  const handleUploadOrPaste = useCallback(
    (dataUrl: string, source: 'upload' | 'paste' | 'sample') => {
      stopScreenShare();
      setPreviewImageUrl(dataUrl);
      setChatMessages([]);
      void runAnalysisOnDataUrl(dataUrl, dataUrl, source, false);
    },
    [runAnalysisOnDataUrl, stopScreenShare]
  );

  const handleLoadSampleSpot = useCallback(
    (spotId: string) => {
      const dataUrl = renderSamplePokerTableDataUrl(spotId);
      if (!dataUrl) return;
      handleUploadOrPaste(dataUrl, 'sample');
    },
    [handleUploadOrPaste]
  );

  const handleAskQuestion = async (question: string) => {
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: question,
      timestamp: Date.now(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setIsAsking(true);

    try {
      if (engineMode === 'builtin') {
        const lowerQ = question.toLowerCase();
        const eq = analysis?.estimatedEquityPct;
        const potOdds = analysis?.potOddsPct;
        const archGuide = ARCHETYPE_GUIDANCE[selectedArchetype];
        let localAnswer = '';

        if (!analysis || !analysis.tableDetected) {
          localAnswer =
            'Load a table spot or edit your cards in the Odds Calculator first, then ask about sizing, equity, or facing a raise.';
        } else if (lowerQ.includes('raise') || lowerQ.includes('3-bet') || lowerQ.includes('shove')) {
          localAnswer =
            eq !== null && eq !== undefined && eq >= 62
              ? `With ${eq.toFixed(1)}% estimated equity, you are strong enough to continue or get stacks in against ${selectedArchetype} ranges. Against Tight-Passive opponents, tighten down to two pair+ if they raise turn/river.`
              : `Facing a raise with ${eq !== null && eq !== undefined ? `${eq.toFixed(1)}% equity` : 'your current holding'}, compare your pot odds (${potOdds ?? '—'}%) and avoid paying off Tight-Passive raises without strong two pair+ or combo draws.`;
        } else if (lowerQ.includes('size') || lowerQ.includes('value') || lowerQ.includes('bet')) {
          localAnswer = `${archGuide.strategy} Current pot is ${analysis.potSize} and your recommended line is ${analysis.recommendedAction} (${analysis.sizing}).`;
        } else {
          localAnswer = `${analysis.actionSummary} ${analysis.reasoning.join(' ')} Against ${selectedArchetype}: ${archGuide.strategy}`;
        }

        const modelMsg: ChatMessage = {
          id: `${Date.now()}-m`,
          role: 'model',
          text: localAnswer,
          timestamp: Date.now(),
        };
        setChatMessages((prev) => [...prev, modelMsg]);
        return;
      }

      const spotSummary = analysis
        ? `Street: ${analysis.street}, Hero ${analysis.heroPosition} with ${analysis.heroCards.join(
            ' '
          )}, Board: ${analysis.boardCards.join(' ') || 'None'}, Pot: ${
            analysis.potSize
          }, To Call: ${analysis.toCall}, Recommended: ${analysis.recommendedAction} ${
            analysis.sizing
          } (${analysis.actionSummary})`
        : 'No table snapshot analyzed yet.';

      const resp = await fetch('/api/poker/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          imageBase64: previewImageUrl || undefined,
          mimeType: 'image/jpeg',
          spotSummary,
          gameFormat,
          coachingStyle,
          history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const payload = (await resp.json()) as { answer?: string; error?: string };
      if (!resp.ok || !payload.answer) {
        throw new Error(payload.error || 'Could not answer question.');
      }

      const modelMsg: ChatMessage = {
        id: `${Date.now()}-m`,
        role: 'model',
        text: payload.answer,
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `${Date.now()}-e`,
        role: 'model',
        text: err instanceof Error ? err.message : 'Unable to get coaching response.',
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsAsking(false);
    }
  };

  const handleGenerateLeakAudit = async () => {
    setIsGeneratingAudit(true);
    setAuditError(null);
    try {
      if (engineMode === 'builtin') {
        const total = hands.length;
        const aggCount = hands.filter((h) =>
          ['RAISE', 'BET', 'ALL_IN'].includes(h.analysis.recommendedAction)
        ).length;
        const foldCount = hands.filter((h) => h.analysis.recommendedAction === 'FOLD').length;
        const flagged = hands.filter((h) => Boolean(h.analysis.leakWarning));
        const passiveOpps = opponents.filter((o) => o.archetype === 'Loose-Passive').length;
        const nitOpps = opponents.filter((o) => o.archetype === 'Tight-Passive').length;

        const leaks: LeakAuditReport['leaks'] = [];
        if (flagged.length > 0) {
          leaks.push({
            title: 'Recurring Table Leak Warnings',
            severity: flagged.length >= 3 ? 'High' : 'Medium',
            pattern: `Detected ${flagged.length} spot(s) with explicit leak flags, such as: ${flagged[0].analysis.leakWarning}`,
            adjustment: 'Eliminate cold-calls out of position and open-raise instead of limping.',
          });
        }
        if (total >= 3 && aggCount / total < 0.3) {
          leaks.push({
            title: 'Low Postflop / Preflop Initiative',
            severity: 'Medium',
            pattern: `Only ${Math.round((aggCount / total) * 100)}% of your logged spots favored betting or raising.`,
            adjustment: 'Attack more dry flops in position with range c-bets and semi-bluff strong draws.',
          });
        }
        if (passiveOpps > 0) {
          leaks.push({
            title: 'Missed Thin Value vs Loose-Passive Players',
            severity: 'Low',
            pattern: `Tracked ${passiveOpps} Loose-Passive opponent(s) at your table.`,
            adjustment: 'Size value bets up (66–80% pot) with top pair+ and cut back on multi-street bluffs.',
          });
        }
        if (leaks.length === 0) {
          leaks.push({
            title: 'Pot Odds Discipline Check',
            severity: 'Low',
            pattern: `Reviewed ${total} spot(s) (${Math.round((foldCount / Math.max(1, total)) * 100)}% fold lines).`,
            adjustment: 'Keep comparing exact equity vs required pot odds on Turn and River decisions.',
          });
        }

        setLeakReport({
          sessionSummary: `Built-in local audit across ${total} analyzed spot(s) and ${opponents.length} tracked opponent(s) in ${gameFormat}.`,
          strengths: [
            `Tracked ${opponents.length} opponent profile(s) to guide range adjustments.`,
            `${Math.round((aggCount / Math.max(1, total)) * 100)}% aggressive value/semi-bluff opportunities identified.`,
            nitOpps > 0
              ? `Spotted ${nitOpps} Tight-Passive player(s) to target with blind steals.`
              : 'Consistent pot-odds and equity discipline across logged streets.',
          ],
          leaks,
          drillRecommendation:
            'Run 15 minutes reviewing Turn equity vs pot odds in the Real-Time Odds Calculator against Tight-Passive and Loose-Passive ranges.',
        });
        return;
      }

      const compactHands = hands.map((h) => ({
        street: h.analysis.street,
        heroPosition: h.analysis.heroPosition,
        heroCards: h.analysis.heroCards,
        boardCards: h.analysis.boardCards,
        potSize: h.analysis.potSize,
        toCall: h.analysis.toCall,
        recommendedAction: h.analysis.recommendedAction,
        sizing: h.analysis.sizing,
        leakWarning: h.analysis.leakWarning,
        actionSummary: h.analysis.actionSummary,
      }));

      const resp = await fetch('/api/poker/leak-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hands: compactHands,
          opponents,
          gameFormat,
          coachingStyle,
        }),
      });

      const payload = (await resp.json()) as { report?: LeakAuditReport; error?: string };
      if (!resp.ok || !payload.report) {
        throw new Error(payload.error || 'Failed to generate leak audit.');
      }
      setLeakReport(payload.report);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Failed to generate leak audit.');
    } finally {
      setIsGeneratingAudit(false);
    }
  };

  const handleInspectHand = (entry: HandLogEntry) => {
    stopScreenShare();
    setPreviewImageUrl(entry.thumbnailDataUrl);
    setAnalysis(entry.analysis);
    setChatMessages([]);
    setActiveView('live');
  };

  const headerInnerWidth = layoutMode === 'fullscreen' ? 'w-full' : 'max-w-[1440px] mx-auto';
  const mainContainerClass =
    layoutMode === 'fullscreen'
      ? 'flex-1 w-full px-4 sm:px-6 py-4'
      : layoutMode === 'split-top'
      ? 'flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-5 py-3'
      : 'flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5';

  const screenWatcherNode = (
    <ScreenWatcher
      isStreaming={isStreaming}
      isAnalyzing={isAnalyzing}
      watchInterval={watchInterval}
      onWatchIntervalChange={setWatchInterval}
      onStartShare={startScreenShare}
      onStopShare={stopScreenShare}
      videoRef={videoRef}
      previewImageUrl={previewImageUrl}
      cropRect={cropRect}
      onCropChange={setCropRect}
      onAnalyzeFrame={handleAnalyzeCurrentFrame}
      onUploadOrPasteImage={handleUploadOrPaste}
      onLoadSampleSpot={handleLoadSampleSpot}
      streamError={streamError}
      lastCaptureTime={lastCaptureTime}
      detectedBoxes={analysis?.detectedBoxes}
      tableDetected={analysis ? analysis.tableDetected : null}
      compactStage={layoutMode === 'split-top'}
    />
  );

  const oddsPanelNode = (
    <OddsCalculatorPanel
      analysis={analysis}
      opponents={opponents}
      selectedArchetype={selectedArchetype}
      onSelectArchetype={setSelectedArchetype}
      fourColorDeck={fourColorDeck}
      onRunLocalAdvice={(params) => {
        const localResult = runLocalInstantCoach({
          ...params,
          gameFormat,
          coachingStyle,
        });
        setAnalysis(localResult);
        setAnalysisError(null);
        if (localResult.recommendedAction !== 'WAIT') {
          speakDirective(
            `${localResult.recommendedAction}. ${
              localResult.sizing && localResult.sizing !== 'N/A'
                ? localResult.sizing + '. '
                : ''
            }${localResult.actionSummary}`
          );
        }
      }}
    />
  );

  const opponentPanelNode = (
    <OpponentTrackerPanel
      opponents={opponents}
      selectedArchetype={selectedArchetype}
      onSyncToOdds={(arch) => setSelectedArchetype(arch)}
      onUpdateArchetype={(id, arch) =>
        setOpponents((prev) =>
          prev.map((o) =>
            o.id === id
              ? {
                  ...o,
                  archetype: arch,
                  tailoredAdvice: ARCHETYPE_GUIDANCE[arch].strategy,
                }
              : o
          )
        )
      }
      onUpdateNote={(id, notes) =>
        setOpponents((prev) => prev.map((o) => (o.id === id ? { ...o, notes } : o)))
      }
      onAddManualOpponent={(name, position, archetype) => {
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        setOpponents((prev) => [
          {
            id: `${id}-${Date.now()}`,
            name,
            position,
            archetype,
            handsObserved: 1,
            voluntaryActions: 1,
            aggressiveActions:
              archetype.includes('Aggressive') || archetype === 'Maniac' ? 1 : 0,
            passiveActions: archetype.includes('Passive') ? 1 : 0,
            foldActions: 0,
            recentActions: [],
            notes: '',
            tailoredAdvice: ARCHETYPE_GUIDANCE[archetype].strategy,
            lastUpdated: Date.now(),
          },
          ...prev,
        ]);
      }}
      onRemoveOpponent={(id) =>
        setOpponents((prev) => prev.filter((o) => o.id !== id))
      }
      onClearOpponents={() => setOpponents([])}
    />
  );

  const coachingConsoleNode = (
    <CoachingConsole
      analysis={analysis}
      isAnalyzing={isAnalyzing}
      analysisError={analysisError}
      engineMode={engineMode}
      onEngineModeChange={setEngineMode}
      voiceEnabled={voiceEnabled}
      onToggleVoice={() => {
        if (voiceEnabled && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        setVoiceEnabled((v) => !v);
      }}
      gameFormat={gameFormat}
      coachingStyle={coachingStyle}
      onGameFormatChange={setGameFormat}
      onCoachingStyleChange={setCoachingStyle}
      fourColorDeck={fourColorDeck}
      onToggleFourColor={() => setFourColorDeck((v) => !v)}
      onDeepAnalyze={() =>
        handleAnalyzeCurrentFrame(isStreaming ? 'screen' : 'upload', true)
      }
      chatMessages={chatMessages}
      isAsking={isAsking}
      onAskQuestion={handleAskQuestion}
    />
  );

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-slate-800/80 bg-[#0D1218]">
        <div className={`${headerInnerWidth} px-4 sm:px-6 h-14 flex items-center justify-between gap-8`}>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('live');
            }}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            FeltSense
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'live', label: 'Live Table' },
                { id: 'log', label: 'Hand Log' },
                { id: 'leaks', label: 'Leak Review' },
                { id: 'wiki', label: 'Wiki' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeView === tab.id
                    ? 'text-slate-100 border-emerald-500'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-800 bg-[#121820] text-slate-300 hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Menu</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-800 bg-[#121820] shadow-2xl z-50 overflow-hidden"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveModal('installer');
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-200 hover:bg-slate-800/70 flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Windows Installer (.exe)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveModal('credits');
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-200 hover:bg-slate-800/70 transition-colors border-t border-slate-800/80"
                  >
                    About &amp; MIT License
                  </button>

                  <div className="px-3.5 py-2.5 border-t border-slate-800/80 bg-[#0D1218] text-[11px] leading-relaxed text-slate-400">
                    <div className="font-semibold text-slate-200">Credits</div>
                    <div>Designed by IFixBrokeStuff</div>
                    <div>Coded by Gemini 4 Hydrogen</div>
                    <div className="text-slate-500 mt-0.5">MIT License · v1.0.0</div>
                  </div>
                </div>
              )}
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={stopScreenShare}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500/15 border border-rose-500/50 text-rose-300 hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <MonitorOff className="w-3.5 h-3.5" />
                <span>Stop Sharing</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startScreenShare}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Share Screen</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className={mainContainerClass}>
        {activeView === 'live' && (
          <div className="space-y-4">
            {/* Workspace Layout Design Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#10151D] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-medium text-slate-200">Workspace Layout</span>
                <span aria-hidden="true">·</span>
                <span>
                  {layoutMode === 'split-top'
                    ? 'Poker game stays on top · coach, odds, and profiler docked below'
                    : layoutMode === 'fullscreen'
                    ? 'Full-width monitor view with side-by-side odds & opponent tools'
                    : 'Standard two-column coaching desk'}
                </span>
              </div>

              <div
                role="group"
                aria-label="Workspace layout design"
                className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F14] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => handleLayoutChange('normal')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    layoutMode === 'normal'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Normal</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLayoutChange('fullscreen')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    layoutMode === 'fullscreen'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Full Screen</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLayoutChange('split-top')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    layoutMode === 'split-top'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Rows2 className="w-3.5 h-3.5" />
                  <span>Split · Game on Top</span>
                </button>
              </div>
            </div>

            {layoutMode === 'split-top' ? (
              <div>
                {/* Top Half: Poker Game pinned on top */}
                <div className="sticky top-0 z-30 bg-[#0B0F14] pb-3 border-b border-slate-800/90">
                  {screenWatcherNode}
                </div>

                {/* Bottom Half: Coach, Odds Calculator, and Opponent Profiler underneath */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 items-start">
                  <div className="lg:col-span-4">{coachingConsoleNode}</div>
                  <div className="lg:col-span-4">{oddsPanelNode}</div>
                  <div className="lg:col-span-4">{opponentPanelNode}</div>
                </div>
              </div>
            ) : layoutMode === 'fullscreen' ? (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div className="xl:col-span-8 space-y-5">
                  {screenWatcherNode}
                  <div className="grid grid-cols-1 2xl:grid-cols-2 gap-5 items-start">
                    {oddsPanelNode}
                    {opponentPanelNode}
                  </div>
                </div>
                <div className="xl:col-span-4 xl:sticky xl:top-4">{coachingConsoleNode}</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 space-y-5">
                  {screenWatcherNode}
                  {oddsPanelNode}
                  {opponentPanelNode}
                </div>
                <div className="lg:col-span-4 lg:sticky lg:top-5">{coachingConsoleNode}</div>
              </div>
            )}
          </div>
        )}

        {activeView === 'log' && (
          <HandLogView
            hands={hands}
            fourColorDeck={fourColorDeck}
            onInspectHand={handleInspectHand}
            onClearHands={() => setHands([])}
          />
        )}

        {activeView === 'leaks' && (
          <LeakReviewView
            hands={hands}
            opponents={opponents}
            report={leakReport}
            isGenerating={isGeneratingAudit}
            error={auditError}
            onGenerateReport={handleGenerateLeakAudit}
          />
        )}

        {activeView === 'wiki' && <WikiView />}
      </main>

      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#121820] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-slate-100">
                {activeModal === 'installer'
                  ? 'FeltSense Windows Desktop Installer'
                  : 'About FeltSense & Credits'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === 'installer' ? (
              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <p>
                  FeltSense includes a standalone Electron desktop shell and Windows NSIS installer
                  configuration so it runs in its own window with native poker-table capture and
                  no browser required.
                </p>
                <div className="rounded-lg bg-[#0B0F14] border border-slate-800 p-3 font-mono text-[11px] text-emerald-300 space-y-1">
                  <div>1. Download/clone project on Windows (Node.js 20+)</div>
                  <div>2. Double-click build-windows-installer.bat</div>
                  <div>   — or run: npm install &amp;&amp; npm run dist:win</div>
                  <div>3. Install via release\FeltSense Setup 1.0.0.exe</div>
                </div>
                <p className="text-slate-400">
                  To launch the desktop window immediately after building without packaging an
                  installer, run <span className="font-mono text-slate-200">npm run electron:start</span>.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <div>
                  <div className="text-sm font-semibold text-slate-100">FeltSense v1.0.0</div>
                  <div className="text-slate-400 mt-0.5">
                    Built-in AI screen poker coach, real-time odds calculator, and opponent profiler.
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0F14] border border-slate-800 p-3 space-y-1">
                  <div>
                    <span className="text-slate-400">Designed by:</span>{' '}
                    <span className="font-semibold text-slate-100">IFixBrokeStuff</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Coded by:</span>{' '}
                    <span className="font-semibold text-slate-100">Gemini 4 Hydrogen</span>
                  </div>
                  <div>
                    <span className="text-slate-400">License:</span>{' '}
                    <span className="font-mono text-emerald-400">MIT License (Copyright © 2026 IFixBrokeStuff)</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
