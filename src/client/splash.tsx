import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QUESTIONS_PER_DAY } from '../shared/questions';
import { formatSignedPoints } from '../shared/scoring';
import type { GameStateResponse } from '../shared/types';
import { StreakCircle } from './components/StreakCircle';
import { initTheme } from './theme';

initTheme();

export const Splash = () => {
  const [state, setState] = useState<GameStateResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/state?mode=splash')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as GameStateResponse;
      })
      .then((json) => {
        if (!cancelled) {
          setState(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const answeredCount = state ? Object.keys(state.reveals).length : 0;
  const totalQuestions = state ? state.questions.length : QUESTIONS_PER_DAY;
  const completed = state?.completed ?? false;
  const weekDays = state?.weekDays ?? [];
  const openCatchUpCount = weekDays.filter(
    (d) => d.availability === 'catchup' && d.completion === 'empty'
  ).length;

  const ctaLabel = completed
    ? openCatchUpCount > 0
      ? `View results · ${openCatchUpCount} catch-up day${openCatchUpCount === 1 ? '' : 's'} open`
      : 'See your results & ranks'
    : answeredCount > 0
      ? `Continue puzzle (${answeredCount}/${totalQuestions})`
      : "Play today's puzzle";

  return (
    <div className="min-h-screen w-full bg-[var(--fd-canvas)] text-[var(--fd-ink)] flex items-center justify-center p-4">
      <div className="w-full max-w-md fd-card rounded-2xl p-5 space-y-4">
        {/* Friendly Header with Range-Target Emblem + Logarithmic Slide-Rule Divider */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                aria-hidden="true"
                className="w-10 h-10 rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border)] flex items-center justify-center shrink-0"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <line
                    x1="3"
                    y1="14"
                    x2="21"
                    y2="14"
                    stroke="var(--fd-border-strong)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line
                    x1="6"
                    y1="14"
                    x2="18"
                    y2="14"
                    stroke="var(--fd-accent)"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="6"
                    cy="14"
                    r="2.5"
                    fill="var(--fd-surface)"
                    stroke="var(--fd-accent)"
                    strokeWidth="2"
                  />
                  <circle
                    cx="18"
                    cy="14"
                    r="2.5"
                    fill="var(--fd-surface)"
                    stroke="var(--fd-accent)"
                    strokeWidth="2"
                  />
                  <circle cx="13" cy="8" r="2.2" fill="var(--fd-truth)" />
                </svg>
              </div>
              <div className="min-w-0">
                <p
                  translate="no"
                  className="text-xs font-medium text-[var(--fd-ink-muted)]"
                >
                  {state ? `Daily #${state.puzzleNumber}` : 'Daily puzzle'}
                  {state?.dateLabel ? ` · ${state.dateLabel}` : ''}
                </p>
                <h1 className="mt-0.5 font-display text-2xl font-bold text-[var(--fd-ink)] leading-tight">
                  Fermi Daily
                </h1>
              </div>
            </div>

            <div
              translate="no"
              className="shrink-0 rounded-xl bg-[var(--fd-inset)] px-3 py-1.5 text-right tabular-nums"
            >
              <p className="text-[11px] text-[var(--fd-ink-muted)] leading-none">
                Streak
              </p>
              <p className="mt-1 text-base font-bold text-[var(--fd-ink)] leading-none">
                {loading ? '—' : (state?.streak.current ?? 0)}
              </p>
            </div>
          </div>

          {/* Adapted Signature Logarithmic Slide-Rule Hairline */}
          <div
            aria-hidden="true"
            className="relative h-2.5 border-b border-[var(--fd-border)]"
          >
            {[0, 30.1, 47.7, 60.2, 69.9, 77.8, 84.5, 90.3, 95.4, 100].map(
              (pct, i) => (
                <span
                  key={pct}
                  style={{ left: `${pct}%` }}
                  className={`absolute bottom-0 w-px rounded-t-full ${
                    i === 0 || i === 9
                      ? 'h-2.5 bg-[var(--fd-accent)]'
                      : i === 2 || i === 5
                        ? 'h-1.5 bg-[var(--fd-border-strong)]'
                        : 'h-1 bg-[var(--fd-tick-minor)]'
                  }`}
                />
              )
            )}
          </div>
        </div>

        {/* Clear 1-Line Pitch */}
        <p className="text-sm leading-relaxed text-[var(--fd-ink-secondary)]">
          Estimate {totalQuestions} surprising real-world numbers. Tighter
          ranges score higher, and missed days this week stay open for catch-up.
        </p>

        {/* 7-Day Weekly Streak Circle Strip */}
        {weekDays.length > 0 && (
          <div className="rounded-xl bg-[var(--fd-inset)] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--fd-ink-muted)]">
              <span className="font-medium text-[var(--fd-ink-secondary)]">
                This week’s streak
              </span>
              <span>● on time · ◐ catch-up</span>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekDays.map((day) => (
                <div
                  key={day.puzzleNumber}
                  className="flex flex-col items-center gap-1"
                >
                  <StreakCircle
                    completion={day.completion}
                    availability={day.availability}
                    inProgress={
                      day.completion === 'empty' && day.answeredCount > 0
                    }
                    size={18}
                  />
                  <span
                    translate="no"
                    className={`text-[10px] font-medium tabular-nums ${
                      day.availability === 'live'
                        ? 'text-[var(--fd-ink)] font-semibold'
                        : day.availability === 'locked'
                          ? 'text-[var(--fd-ink-muted)] opacity-50'
                          : 'text-[var(--fd-ink-muted)]'
                    }`}
                  >
                    D{day.dayOfWeek}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7 Compact Question Progress Indicators */}
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: totalQuestions }, (_, idx) => {
            const q = state?.questions[idx];
            const rev = q ? state?.reveals[q.id] : undefined;
            const isNext = !loading && !rev && idx === answeredCount;
            const tileBg = rev
              ? rev.breakdown.hit
                ? 'var(--fd-hit-tint)'
                : rev.breakdown.score > 0
                  ? 'var(--fd-truth-tint)'
                  : 'var(--fd-miss-tint)'
              : isNext
                ? 'var(--fd-accent-tint)'
                : 'var(--fd-inset)';
            const valueColor = rev
              ? rev.breakdown.hit
                ? 'var(--fd-hit)'
                : rev.breakdown.score > 0
                  ? 'var(--fd-truth)'
                  : 'var(--fd-miss)'
              : isNext
                ? 'var(--fd-accent-text)'
                : 'var(--fd-ink-muted)';

            return (
              <div
                key={idx}
                style={{ backgroundColor: tileBg }}
                className="rounded-lg py-2 text-center"
              >
                <p
                  translate="no"
                  className="text-[10px] font-semibold tabular-nums text-[var(--fd-ink-muted)]"
                >
                  Q{idx + 1}
                </p>
                <p
                  translate="no"
                  className="mt-0.5 text-xs font-bold leading-none"
                  style={{ color: valueColor }}
                >
                  {loading
                    ? '·'
                    : rev
                      ? rev.breakdown.hit
                        ? '✓'
                        : rev.breakdown.score > 0
                          ? '≈'
                          : '✕'
                      : isNext
                        ? '•'
                        : '·'}
                </p>
              </div>
            );
          })}
        </div>

        {/* Completed Summary Line */}
        {completed && state && (
          <div className="flex items-baseline justify-between gap-2 pt-0.5 text-sm tabular-nums">
            <span className="text-[var(--fd-ink-secondary)]">
              {state.hitsCount}/{totalQuestions} on target
              {state.dailyStanding && state.dailyStanding.totalPlayers >= 3
                ? ` · Top ${state.dailyStanding.topPercent}%`
                : ''}
            </span>
            <span className="font-display text-lg font-bold text-[var(--fd-ink)]">
              {formatSignedPoints(state.totalScore)} pts
            </span>
          </div>
        )}

        {/* Friendly High-Contrast Primary CTA */}
        <button
          type="button"
          onClick={(e) => {
            void requestExpandedMode(e.nativeEvent, 'game');
          }}
          className="w-full h-12 rounded-xl bg-[var(--fd-cta)] hover:bg-[var(--fd-cta-hover)] active:scale-[0.99] text-[var(--fd-cta-ink)] font-semibold text-sm transition cursor-pointer"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
