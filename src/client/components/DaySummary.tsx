import React, { useState } from 'react';
import { formatDisplayNumber, formatSignedPoints } from '../../shared/scoring';
import type { GameStateResponse } from '../../shared/types';

type DaySummaryProps = {
  state: GameStateResponse;
  onInspectQuestion: (index: number) => void;
  onSelectPuzzle: (puzzleNumber: number) => void;
  onOpenLeaderboard: () => void;
};

export const DaySummary: React.FC<DaySummaryProps> = ({
  state,
  onInspectQuestion,
  onSelectPuzzle,
  onOpenLeaderboard,
}) => {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>(
    'idle'
  );

  const handleCopyShare = async () => {
    try {
      if (
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(state.shareText);
        setCopyStatus('copied');
        window.setTimeout(() => setCopyStatus('idle'), 2500);
        return;
      }
      setCopyStatus('fallback');
    } catch {
      setCopyStatus('fallback');
    }
  };

  const { calibration, dailyStanding } = state;
  const showStanding =
    dailyStanding !== null && dailyStanding.totalPlayers >= 3;
  const biasText =
    calibration.totalAnswered < 3
      ? 'Need 3+ answers'
      : calibration.biasDirection === 'low'
        ? 'Tends low'
        : calibration.biasDirection === 'high'
          ? 'Tends high'
          : 'Balanced';

  const nextUnfinishedDay = (state.weekDays ?? []).find(
    (d) =>
      d.availability !== 'locked' &&
      d.completion === 'empty' &&
      d.puzzleNumber !== state.puzzleNumber
  );

  return (
    <div className="space-y-4 fd-reveal-enter">
      {/* Friendly Daily Result Hero Card */}
      <section className="fd-card rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p
                translate="no"
                className="text-xs font-medium text-[var(--fd-ink-muted)]"
              >
                Daily #{state.puzzleNumber} · {state.dateLabel}
              </p>
              {state.isLate && (
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    color: 'var(--fd-truth)',
                    backgroundColor: 'var(--fd-truth-tint)',
                  }}
                >
                  Catch-up
                </span>
              )}
            </div>
            <p
              translate="no"
              className="mt-1.5 font-display text-4xl sm:text-5xl font-bold tabular-nums text-[var(--fd-ink)] leading-none fd-score-settle"
            >
              {formatSignedPoints(state.totalScore)}
              <span className="ml-1.5 text-base font-medium text-[var(--fd-ink-muted)]">
                pts
              </span>
            </p>
            {showStanding && (
              <p className="mt-2.5 text-xs tabular-nums text-[var(--fd-ink-secondary)]">
                Rank #{dailyStanding.rank} of {dailyStanding.totalPlayers} ·{' '}
                <strong className="text-[var(--fd-accent-text)] whitespace-nowrap">
                  Top {dailyStanding.topPercent}%
                </strong>{' '}
                <span className="whitespace-nowrap">
                  in r/{state.subredditName}
                </span>
              </p>
            )}
          </div>

          <div
            translate="no"
            className="text-right tabular-nums text-xs space-y-1.5 shrink-0"
          >
            <p className="inline-block rounded-full bg-[var(--fd-inset)] px-2.5 py-1 font-semibold text-[var(--fd-ink)]">
              {state.hitsCount}/{state.questions.length} on target
            </p>
            <p className="text-[var(--fd-ink-muted)]">
              Streak {state.streak.current} · Best {state.streak.best}
            </p>
          </div>
        </div>
      </section>

      {/* Optional Catch-Up Jump Card */}
      {nextUnfinishedDay && (
        <button
          type="button"
          onClick={() => onSelectPuzzle(nextUnfinishedDay.puzzleNumber)}
          className="w-full fd-card rounded-2xl px-4 py-3.5 hover:bg-[var(--fd-hover)] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--fd-ink)]">
              {nextUnfinishedDay.availability === 'live'
                ? `Play today’s Day ${nextUnfinishedDay.dayOfWeek} puzzle`
                : `Catch up on Day ${nextUnfinishedDay.dayOfWeek}`}
            </p>
            <p className="mt-0.5 text-xs text-[var(--fd-ink-muted)]">
              {nextUnfinishedDay.availability === 'live'
                ? 'Full points + full streak circle'
                : 'Earns ½ points on hits (2× miss penalty) + half streak circle'}
            </p>
          </div>
          <span className="text-sm font-semibold text-[var(--fd-accent-text)] shrink-0">
            Play →
          </span>
        </button>
      )}

      {/* Clean 7-Question Recap Card */}
      <section className="fd-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--fd-border)] flex items-center justify-between text-xs font-semibold text-[var(--fd-ink-secondary)]">
          <span>Your answers ({state.questions.length})</span>
          <span className="font-normal text-[var(--fd-ink-muted)]">
            Tap any to review
          </span>
        </div>

        <div className="divide-y divide-[var(--fd-border)]">
          {state.questions.map((q, idx) => {
            const rev = state.reveals[q.id];
            if (!rev) return null;
            const scoreColor = rev.breakdown.hit
              ? 'var(--fd-hit)'
              : rev.breakdown.score > 0
                ? 'var(--fd-truth)'
                : 'var(--fd-miss)';
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onInspectQuestion(idx)}
                className="w-full min-h-[54px] text-left px-4 py-2.5 hover:bg-[var(--fd-hover)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--fd-ink)] truncate">
                    <span
                      translate="no"
                      className="text-xs font-semibold text-[var(--fd-ink-muted)] mr-1.5"
                    >
                      Q{idx + 1}
                    </span>
                    {q.prompt}
                  </p>
                  <p
                    translate="no"
                    className="mt-0.5 text-xs tabular-nums text-[var(--fd-ink-muted)] truncate"
                  >
                    You: {formatDisplayNumber(rev.low)} –{' '}
                    {formatDisplayNumber(rev.high)} · Answer: {rev.truthDisplay}
                  </p>
                </div>
                <span
                  translate="no"
                  className="shrink-0 text-sm font-bold tabular-nums"
                  style={{ color: scoreColor }}
                >
                  {formatSignedPoints(rev.breakdown.score)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Friendly Personal Style Stats */}
      <section className="fd-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--fd-ink-secondary)]">
            Your estimation style
          </span>
          <span
            translate="no"
            className="tabular-nums text-[var(--fd-ink-muted)]"
          >
            {calibration.totalAnswered} answered
          </span>
        </div>

        <div className="grid grid-cols-[0.9fr_0.9fr_1.45fr] gap-2 text-center">
          <div className="rounded-xl bg-[var(--fd-inset)] px-2 py-2.5">
            <p className="text-[11px] text-[var(--fd-ink-muted)]">Accuracy</p>
            <p
              translate="no"
              className="mt-1 font-display text-lg font-bold tabular-nums text-[var(--fd-ink)] leading-none"
            >
              {calibration.totalAnswered > 0
                ? `${Math.round(calibration.hitRate * 100)}%`
                : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--fd-inset)] px-2 py-2.5">
            <p className="text-[11px] text-[var(--fd-ink-muted)]">Avg spread</p>
            <p
              translate="no"
              className="mt-1 font-display text-lg font-bold tabular-nums text-[var(--fd-ink)] leading-none"
            >
              {calibration.totalAnswered > 0
                ? `${calibration.avgWidthDecades.toFixed(1)}`
                : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--fd-inset)] px-2 py-2.5">
            <p className="text-[11px] text-[var(--fd-ink-muted)]">Tendency</p>
            <p className="mt-1 text-xs font-semibold text-[var(--fd-ink)] whitespace-nowrap">
              {calibration.label}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--fd-ink-muted)]">
              {biasText}
            </p>
          </div>
        </div>
      </section>

      {/* Clean Share Card */}
      <section className="fd-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--fd-ink-secondary)]">
            Share your result
          </span>
          <button
            type="button"
            onClick={() => {
              void handleCopyShare();
            }}
            className="h-9 px-3.5 rounded-lg bg-[var(--fd-cta)] hover:bg-[var(--fd-cta-hover)] text-[var(--fd-cta-ink)] text-xs font-semibold transition-colors cursor-pointer"
          >
            {copyStatus === 'copied' ? 'Copied ✓' : 'Copy result'}
          </button>
        </div>

        <textarea
          readOnly
          rows={3}
          value={state.shareText}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Shareable game summary text"
          className="w-full rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border)] px-3 py-2.5 text-xs font-mono leading-relaxed tabular-nums text-[var(--fd-ink)] focus:outline-none focus:border-[var(--fd-accent)] resize-none overflow-hidden"
        />

        {copyStatus === 'fallback' && (
          <p className="text-xs text-[var(--fd-truth)]">
            Clipboard is blocked here — select and copy the box above.
          </p>
        )}
      </section>

      <button
        type="button"
        onClick={onOpenLeaderboard}
        className="w-full h-12 rounded-xl border border-[var(--fd-border-strong)] bg-[var(--fd-surface)] hover:bg-[var(--fd-hover)] text-[var(--fd-ink)] font-semibold text-sm transition-colors cursor-pointer"
      >
        View leaderboard →
      </button>
    </div>
  );
};
