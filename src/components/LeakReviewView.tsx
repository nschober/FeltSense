import React from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, RefreshCw } from 'lucide-react';
import type { HandLogEntry, LeakAuditReport, OpponentProfile } from '../types/poker';

interface LeakReviewViewProps {
  hands: HandLogEntry[];
  opponents: OpponentProfile[];
  report: LeakAuditReport | null;
  isGenerating: boolean;
  error: string | null;
  onGenerateReport: () => void;
}

export const LeakReviewView: React.FC<LeakReviewViewProps> = ({
  hands,
  opponents,
  report,
  isGenerating,
  error,
  onGenerateReport,
}) => {
  const aggressiveHands = hands.filter((h) =>
    ['RAISE', 'BET', 'ALL_IN'].includes(h.analysis.recommendedAction)
  ).length;
  const leakWarningsCount = hands.filter((h) => Boolean(h.analysis.leakWarning)).length;

  return (
    <div className="space-y-6">
      {/* Session Summary Metrics */}
      <section className="rounded-xl border border-slate-800 bg-[#121820] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Session Leak Audit</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Synthesizes your captured hands and opponent dynamics into concrete study adjustments.
            </p>
          </div>

          <button
            type="button"
            disabled={isGenerating || hands.length === 0}
            onClick={onGenerateReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Auditing Session...' : 'Generate Leak Audit'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
          <div>
            <div className="text-xs text-slate-400">Hands Analyzed</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-100 mt-1">
              {hands.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Aggressive Lines</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-400 mt-1">
              {hands.length > 0 ? `${Math.round((aggressiveHands / hands.length) * 100)}%` : '0%'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Leak Flags Spotted</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-amber-400 mt-1">
              {leakWarningsCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Opponents Profiled</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-sky-400 mt-1">
              {opponents.length}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!report && !isGenerating && (
        <section className="rounded-xl border border-slate-800 bg-[#121820] p-10 text-center">
          <ClipboardList className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-200">
            {hands.length === 0
              ? 'Analyze at least one hand first'
              : 'Ready to audit your session'}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
            {hands.length === 0
              ? 'Capture hands from your live table or test the practice spots, then return here for a personalized leak breakdown.'
              : 'Click "Generate Leak Audit" above to review recurring strategic patterns across your logged hands.'}
          </p>
        </section>
      )}

      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#121820] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-100">Detected Leaks & Adjustments</h3>
            <div className="divide-y divide-slate-800/80">
              {report.leaks.map((leak, idx) => (
                <div key={idx} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle
                        className={`w-4 h-4 shrink-0 ${
                          leak.severity === 'High'
                            ? 'text-rose-400'
                            : leak.severity === 'Medium'
                            ? 'text-amber-400'
                            : 'text-sky-400'
                        }`}
                      />
                      <span className="text-sm font-semibold text-slate-100">{leak.title}</span>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        leak.severity === 'High'
                          ? 'text-rose-400'
                          : leak.severity === 'Medium'
                          ? 'text-amber-400'
                          : 'text-sky-400'
                      }`}
                    >
                      {leak.severity} priority
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{leak.pattern}</p>
                  <p className="text-xs text-emerald-300 leading-relaxed">
                    Adjustment: {leak.adjustment}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#121820] p-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-100 mb-2">Session Overview</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{report.sessionSummary}</p>
            </div>

            <div className="pt-4 border-t border-slate-800/80">
              <h4 className="text-xs font-semibold text-slate-200 mb-2">Solid Habits</h4>
              <ul className="space-y-2">
                {report.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-800/80">
              <h4 className="text-xs font-semibold text-slate-200 mb-1.5">Recommended Drill</h4>
              <p className="text-xs text-slate-300 leading-relaxed">{report.drillRecommendation}</p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
