import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  Crop,
  ExternalLink,
  Monitor,
  MonitorOff,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CropRect, TableAnalysis, WatchInterval } from '../types/poker';

interface ScreenWatcherProps {
  isStreaming: boolean;
  isAnalyzing: boolean;
  watchInterval: WatchInterval;
  onWatchIntervalChange: (val: WatchInterval) => void;
  onStartShare: () => void;
  onStopShare: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  previewImageUrl: string | null;
  cropRect: CropRect | null;
  onCropChange: (rect: CropRect | null) => void;
  onAnalyzeFrame: (source: 'screen' | 'upload' | 'paste' | 'sample', deepMode?: boolean) => void;
  onUploadOrPasteImage: (dataUrl: string, source: 'upload' | 'paste' | 'sample') => void;
  onLoadSampleSpot: (spotId: string) => void;
  streamError: string | null;
  lastCaptureTime: number | null;
  detectedBoxes?: TableAnalysis['detectedBoxes'];
  tableDetected?: boolean | null;
  compactStage?: boolean;
}

const SAMPLE_SPOTS = [
  {
    id: 'btn-cbet',
    label: 'BTN Top Pair vs Check-Raise',
    detail: 'Ah Kd on Qs Jd 4c · $24.50 pot',
  },
  {
    id: 'co-draw',
    label: 'CO Nut Flush Draw on Turn',
    detail: 'As 7s on Ks 9s 3d 2c · $42.00 pot',
  },
  {
    id: 'bb-river',
    label: 'BB River Bluff-Catch vs LAG',
    detail: 'Qc Jc on Qh 8d 5s 2h Tc · $68.00 pot',
  },
];

export const ScreenWatcher: React.FC<ScreenWatcherProps> = ({
  isStreaming,
  isAnalyzing,
  watchInterval,
  onWatchIntervalChange,
  onStartShare,
  onStopShare,
  videoRef,
  previewImageUrl,
  cropRect,
  onCropChange,
  onAnalyzeFrame,
  onUploadOrPasteImage,
  onLoadSampleSpot,
  streamError,
  lastCaptureTime,
  detectedBoxes,
  tableDetected,
  compactStage = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cropMode, setCropMode] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [draftRect, setDraftRect] = useState<CropRect | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const getNormalizedCoords = useCallback((clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const box = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
    return { x, y };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropMode) return;
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    setDragStart(pt);
    setDraftRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropMode || !dragStart) return;
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    setDraftRect({
      x: Math.min(dragStart.x, pt.x),
      y: Math.min(dragStart.y, pt.y),
      width: Math.abs(pt.x - dragStart.x),
      height: Math.abs(pt.y - dragStart.y),
    });
  };

  const handlePointerUp = () => {
    if (!cropMode || !dragStart) return;
    if (draftRect && draftRect.width > 0.08 && draftRect.height > 0.08) {
      onCropChange(draftRect);
    }
    setDragStart(null);
    setDraftRect(null);
    setCropMode(false);
  };

  const handleFile = useCallback(
    (file: File, source: 'upload' | 'paste') => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onUploadOrPasteImage(reader.result, source);
        }
      };
      reader.readAsDataURL(file);
    },
    [onUploadOrPasteImage]
  );

  // Global paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            handleFile(blob, 'paste');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFile]);

  const activeCrop = draftRect || cropRect;

  return (
    <section className="flex flex-col rounded-xl border border-slate-800 bg-[#121820] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/90 bg-[#10151D]">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap shrink-0">
            Table Feed
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400 truncate">
            {isStreaming
              ? cropRect
                ? 'Live screen · Cropped region active'
                : 'Live screen · Full capture'
              : previewImageUrl
              ? 'Snapshot loaded'
              : 'Waiting for screen share or screenshot'}
          </span>
          {lastCaptureTime && (
            <>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-xs font-mono tabular-nums text-slate-500 hidden sm:inline whitespace-nowrap shrink-0">
                {new Date(lastCaptureTime).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Auto-watch cadence selector */}
          <div className="flex items-center gap-1 rounded-lg bg-[#0B0F14] border border-slate-800 p-0.5">
            {(
              [
                { id: 'smart', label: 'Auto' },
                { id: '2s', label: '2s' },
                { id: '4s', label: '4s' },
                { id: '8s', label: '8s' },
                { id: '15s', label: '15s' },
                { id: 'manual', label: 'Manual' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onWatchIntervalChange(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  watchInterval === opt.id
                    ? 'bg-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isStreaming && (
            <>
              <button
                type="button"
                onClick={() => setCropMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  cropMode
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>{cropMode ? 'Draw Box' : 'Crop Table'}</span>
              </button>
              {cropRect && (
                <button
                  type="button"
                  onClick={() => onCropChange(null)}
                  title="Reset table crop"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-900 text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </>
          )}

          {(isStreaming || previewImageUrl) && (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => onAnalyzeFrame(isStreaming ? 'screen' : 'upload', false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{isAnalyzing ? 'Reading...' : 'Analyze Frame'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Persistent error banner if screen share fails while a snapshot is loaded */}
      {streamError && (isStreaming || previewImageUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          <span className="flex-1 min-w-[200px]">{streamError}</span>
          {typeof window !== 'undefined' && window.self !== window.top && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in New Tab</span>
            </a>
          )}
        </div>
      )}

      {/* Video / Snapshot Stage */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f, 'upload');
        }}
        className={`relative w-full bg-[#070A0E] flex items-center justify-center overflow-hidden select-none ${
          compactStage ? 'h-[34vh] min-h-[220px] max-h-[380px]' : 'aspect-video'
        } ${cropMode ? 'cursor-crosshair' : ''} ${
          isDraggingFile ? 'ring-2 ring-inset ring-emerald-500' : ''
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-contain ${isStreaming ? 'block' : 'hidden'}`}
        />

        {!isStreaming && previewImageUrl && (
          <img
            src={previewImageUrl}
            alt="Poker table snapshot"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        )}

        {/* Detected card boxes overlay */}
        {!cropMode && detectedBoxes && detectedBoxes.length > 0 && (isStreaming || previewImageUrl) && (
          <div className="absolute inset-0 pointer-events-none">
            {detectedBoxes.map((box, idx) => {
              const ox = isStreaming && cropRect ? cropRect.x + box.x * cropRect.width : box.x;
              const oy = isStreaming && cropRect ? cropRect.y + box.y * cropRect.height : box.y;
              const ow = isStreaming && cropRect ? box.w * cropRect.width : box.w;
              const oh = isStreaming && cropRect ? box.h * cropRect.height : box.h;
              const isHero = box.group === 'hero';
              return (
                <div
                  key={`${box.group}-${box.label}-${idx}`}
                  className={`absolute border-2 rounded-sm ${
                    isHero ? 'border-emerald-400/90 bg-emerald-400/10' : 'border-sky-400/90 bg-sky-400/10'
                  }`}
                  style={{
                    left: `${ox * 100}%`,
                    top: `${oy * 100}%`,
                    width: `${ow * 100}%`,
                    height: `${oh * 100}%`,
                  }}
                >
                  <span
                    className={`absolute -top-5 left-0 px-1 py-0.5 rounded font-mono text-[10px] font-bold leading-none ${
                      isHero ? 'bg-emerald-500 text-slate-950' : 'bg-sky-400 text-slate-950'
                    }`}
                  >
                    {box.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Crop selection rectangle overlay */}
        {activeCrop && isStreaming && (
          <div
            className="absolute border-2 border-emerald-400 bg-emerald-400/10 pointer-events-none"
            style={{
              left: `${activeCrop.x * 100}%`,
              top: `${activeCrop.y * 100}%`,
              width: `${activeCrop.width * 100}%`,
              height: `${activeCrop.height * 100}%`,
            }}
          >
            <span className="absolute -top-6 left-0 bg-emerald-500 text-slate-950 font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded">
              Table Focus Region
            </span>
          </div>
        )}

        {cropMode && isStreaming && (
          <div className="absolute inset-x-0 top-3 flex justify-center pointer-events-none">
            <div className="rounded-lg bg-slate-950/90 border border-emerald-500/60 px-3 py-1.5 text-xs text-emerald-300">
              Drag across the poker table window to isolate cards and pot
            </div>
          </div>
        )}

        {isStreaming && !cropRect && !cropMode && tableDetected === false && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
            <div className="flex items-center gap-3 rounded-lg bg-slate-950/90 border border-amber-500/50 px-3.5 py-2 text-xs text-amber-200 shadow-lg">
              <span>No cards locked yet — isolate just your poker window for reliable reads.</span>
              <button
                type="button"
                onClick={() => setCropMode(true)}
                className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 whitespace-nowrap"
              >
                Crop Table
              </button>
            </div>
          </div>
        )}

        {/* Empty state */}
        {!isStreaming && !previewImageUrl && (
          <div className="flex flex-col items-center justify-center text-center px-6 py-8 max-w-xl">
            <div className="h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-4 text-emerald-400">
              <Monitor className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-100 mb-2">
              Share your poker table to start live coaching
            </h3>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">
              Pick any poker client window or browser tab. FeltSense reads hole cards, board runouts,
              pot odds, and opponent tendencies in real time. You can also press{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs text-slate-200">
                Ctrl+V
              </kbd>{' '}
              or drop a screenshot here.
            </p>

            {streamError && (
              <div className="w-full mb-5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 text-left flex flex-wrap items-center justify-between gap-3">
                <span className="flex-1 min-w-[200px] leading-relaxed">{streamError}</span>
                {typeof window !== 'undefined' && window.self !== window.top && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in New Tab</span>
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 mb-7">
              <button
                type="button"
                onClick={onStartShare}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors"
              >
                <Monitor className="w-4 h-4" />
                <span>Share Screen</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-sm font-medium hover:border-slate-500 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Screenshot</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f, 'upload');
              }}
            />

            {/* Sample practice spots */}
            <div className="w-full pt-5 border-t border-slate-800/80">
              <p className="text-xs text-slate-500 mb-2.5 flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Or test the vision coach on a practice table spot:</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SAMPLE_SPOTS.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onLoadSampleSpot(spot.id)}
                    className="text-left rounded-lg border border-slate-800 bg-[#121820] hover:border-emerald-500/50 hover:bg-slate-900 px-3 py-2 transition-colors"
                  >
                    <div className="text-xs font-medium text-slate-200 truncate">{spot.label}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {spot.detail}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom utility strip */}
      {(isStreaming || previewImageUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-800/80 bg-[#10151D] text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f, 'upload');
              }}
            />
            <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-500">
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste screenshot anytime (Ctrl+V)</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isStreaming ? (
              <button
                type="button"
                onClick={onStopShare}
                className="inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300 font-medium transition-colors"
              >
                <MonitorOff className="w-3.5 h-3.5" />
                <span>Stop Sharing</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartShare}
                className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Switch to Live Screen</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
