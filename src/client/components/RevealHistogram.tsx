import React, { useState } from 'react';
import {
  formatAxisTick,
  formatDisplayNumber,
  formatSignedPoints,
  generateLogTicks,
  valueToLogPercent,
} from '../../shared/scoring';
import type { PublicQuestion, QuestionReveal } from '../../shared/types';

type RevealHistogramProps = {
  question: PublicQuestion;
  reveal: QuestionReveal;
};

export const RevealHistogram: React.FC<RevealHistogramProps> = ({
  question,
  reveal,
}) => {
  const [selectedBin, setSelectedBin] = useState<number | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const {
    breakdown,
    community,
    low,
    high,
    truth,
    truthDisplay,
    source,
    fermiHint,
  } = reveal;
  const bins = community.histogramBins;
  const maxBinCount = Math.max(0, ...bins);
  const scaleMax = Math.max(3, maxBinCount);

  const minLog = Math.log10(question.sliderMin);
  const maxLog = Math.log10(question.sliderMax);
  const binWidthLog = bins.length > 0 ? (maxLog - minLog) / bins.length : 1;

  const lowPct = valueToLogPercent(low, question.sliderMin, question.sliderMax);
  const highPct = valueToLogPercent(high, question.sliderMin, question.sliderMax);
  const truthPct = valueToLogPercent(truth, question.sliderMin, question.sliderMax);
  const medianPct =
    community.medianEstimate !== null
      ? valueToLogPercent(
          community.medianEstimate,
          question.sliderMin,
          question.sliderMax
        )
      : null;

  const priorHitPercent =
    community.priorCount > 0
      ? Math.round((community.priorHits / community.priorCount) * 100)
      : null;

  const isHit = breakdown.hit;
  const isCloseMiss = !isHit && breakdown.score > 0;
  const closeness = breakdown.closeness ?? (isHit ? 1 : 0);
  const statusColor = isHit
    ? 'var(--fd-hit)'
    : isCloseMiss
      ? 'var(--fd-truth)'
      : 'var(--fd-miss)';
  const statusLabel = isHit
    ? 'Spot on!'
    : isCloseMiss
      ? 'Close miss'
      : 'Missed';
  const bandTint = isHit
    ? 'var(--fd-hit-tint)'
    : isCloseMiss
      ? 'var(--fd-truth-tint)'
      : 'var(--fd-miss-tint)';

  const summarySentence = isHit
    ? `Your range (${formatDisplayNumber(low)} – ${formatDisplayNumber(high)}) covered the answer.`
    : truth > high
      ? `Your range (${formatDisplayNumber(low)} – ${formatDisplayNumber(high)}) was a bit low.`
      : `Your range (${formatDisplayNumber(low)} – ${formatDisplayNumber(high)}) was a bit high.`;

  const truthLabelClass =
    truthPct < 10
      ? 'left-0'
      : truthPct > 90
        ? 'right-0'
        : '-translate-x-1/2';

  const ticks = generateLogTicks(question.sliderMin, question.sliderMax, 5);
  const showCrowdDistribution = community.totalCount >= 2;

  let herdComparison: string | null = null;
  if (showCrowdDistribution && community.medianEstimate !== null) {
    const truthLog = Math.log10(truth);
    const myMidErr = Math.abs((Math.log10(low) + Math.log10(high)) / 2 - truthLog);
    const crowdErr = Math.abs(Math.log10(community.medianEstimate) - truthLog);
    const crowdFactor = Math.pow(10, crowdErr);
    const crowdFactorLabel =
      crowdFactor >= 10
        ? `${Math.round(crowdFactor)}×`
        : `${crowdFactor.toFixed(1)}×`;

    if (myMidErr + 0.03 < crowdErr) {
      herdComparison = `You beat the crowd — closer than the group median (${crowdFactorLabel} off).`;
    } else if (crowdErr + 0.03 < myMidErr) {
      herdComparison = `The group median (${formatDisplayNumber(community.medianEstimate)}) landed closer this round.`;
    } else {
      herdComparison = 'Your guess matched the group median closely.';
    }
  }

  const inspectedBin =
    selectedBin !== null && selectedBin >= 0 && selectedBin < bins.length
      ? {
          count: bins[selectedBin] ?? 0,
          lo: Math.pow(10, minLog + selectedBin * binWidthLog),
          hi: Math.pow(10, minLog + (selectedBin + 1) * binWidthLog),
          share:
            community.totalCount > 0
              ? Math.round(((bins[selectedBin] ?? 0) / community.totalCount) * 100)
              : 0,
        }
      : null;

  return (
    <div className="space-y-3.5 fd-reveal-enter">
      {/* Friendly Verdict Card */}
      <div className="fd-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{
                color: statusColor,
                backgroundColor: bandTint,
              }}
            >
              {statusLabel}
            </span>
            {breakdown.isLate && (
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  color: 'var(--fd-truth)',
                  backgroundColor: 'var(--fd-truth-tint)',
                }}
              >
                Catch-up · {breakdown.rawScore < 0 ? '2× penalty' : '½ pts'}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--fd-ink-muted)]">
            Actual answer
          </p>
          <p
            translate="no"
            className="mt-0.5 text-lg sm:text-xl font-display font-bold tabular-nums text-[var(--fd-ink)] break-words"
          >
            {truthDisplay}
          </p>
        </div>

        <div translate="no" className="text-right shrink-0 fd-score-settle">
          <p
            className="font-display text-4xl font-bold tabular-nums leading-none"
            style={{ color: statusColor }}
          >
            {formatSignedPoints(breakdown.score)}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--fd-ink-muted)]">
            points
          </p>
        </div>
      </div>

      {/* Clean 2-Track Distribution Card */}
      <div className="fd-card rounded-2xl p-4 space-y-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-[var(--fd-ink-secondary)]">
              {summarySentence}
            </p>
            {showCrowdDistribution && community.medianEstimate !== null && (
              <span
                translate="no"
                className="text-xs tabular-nums text-[var(--fd-ink-muted)]"
              >
                Median: {formatDisplayNumber(community.medianEstimate)}
              </span>
            )}
          </div>
          {herdComparison && (
            <p className="text-xs font-medium text-[var(--fd-ink)]">
              {herdComparison}
            </p>
          )}
        </div>

        {/* Dedicated Collision-Free Answer Callout Above Chart */}
        <div translate="no" className="relative h-5">
          <span
            style={{
              ...(truthPct >= 10 && truthPct <= 90
                ? { left: `${truthPct}%` }
                : {}),
              color: 'var(--fd-chart-answer)',
            }}
            className={`absolute bottom-0 ${truthLabelClass} text-[11px] font-semibold whitespace-nowrap`}
          >
            ▼ Answer
          </span>
        </div>

        <div className="relative rounded-xl border border-[var(--fd-border)] bg-[var(--fd-inset)] overflow-hidden divide-y divide-[var(--fd-border)]">
          {/* Track 1: Your Range */}
          <div className="relative h-12">
            <div
              style={{
                left: `${truthPct}%`,
                backgroundColor: 'var(--fd-chart-answer)',
              }}
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 z-20 fd-plumb-drop"
            />
            <span className="absolute top-1.5 left-2.5 text-[11px] font-medium text-[var(--fd-ink-muted)] z-10">
              You
            </span>

            <div className="absolute inset-x-0 bottom-3.5 h-px bg-[var(--fd-border-strong)]" />

            <div
              className="absolute bottom-2 h-3.5 rounded-full border-2 z-10"
              style={{
                left: `${lowPct}%`,
                width: `${Math.max(1.2, highPct - lowPct)}%`,
                backgroundColor: 'var(--fd-chart-you-tint)',
                borderColor: 'var(--fd-chart-you)',
              }}
            />
          </div>

          {/* Track 2: Community Guesses */}
          <div
            className="relative h-24"
            onMouseLeave={() => setSelectedBin(null)}
          >
            <span className="pointer-events-none absolute top-1.5 left-2.5 text-[11px] font-medium text-[var(--fd-ink-muted)] z-10">
              Community ({community.totalCount})
            </span>
            {showCrowdDistribution && !inspectedBin && (
              <span className="pointer-events-none absolute top-1.5 right-2.5 text-[11px] text-[var(--fd-ink-muted)] z-10">
                Tap a bar
              </span>
            )}

            {showCrowdDistribution ? (
              <>
                <div
                  style={{
                    left: `${truthPct}%`,
                    backgroundColor: 'var(--fd-chart-answer)',
                  }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 z-20 fd-plumb-drop"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-[33%] h-px bg-[var(--fd-border)] opacity-60" />
                <div className="pointer-events-none absolute inset-x-0 bottom-[66%] h-px bg-[var(--fd-border)] opacity-60" />

                <div className="absolute inset-x-0 bottom-0 top-6 flex items-end px-1 gap-[2px]">
                  {bins.map((count, idx) => {
                    const heightPct =
                      count > 0 ? Math.max(12, (count / scaleMax) * 100) : 0;
                    const isSelected = selectedBin === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={count === 0}
                        aria-label={
                          count > 0
                            ? `${count} player${count === 1 ? '' : 's'} around ${formatAxisTick(Math.pow(10, minLog + (idx + 0.5) * binWidthLog))}`
                            : undefined
                        }
                        onMouseEnter={() => {
                          if (count > 0) setSelectedBin(idx);
                        }}
                        onFocus={() => {
                          if (count > 0) setSelectedBin(idx);
                        }}
                        onClick={() => {
                          if (count > 0) {
                            setSelectedBin((prev) => (prev === idx ? null : idx));
                          }
                        }}
                        className={`flex-1 h-full flex items-end focus-visible:outline-2 focus-visible:outline-[var(--fd-accent)] focus-visible:outline-offset-[-1px] ${
                          count > 0 ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <span
                          className="w-full block rounded-t-sm fd-bar-rise transition-colors"
                          style={{
                            height: `${heightPct}%`,
                            animationDelay: `${idx * 10}ms`,
                            backgroundColor: isSelected
                              ? 'var(--fd-accent)'
                              : 'var(--fd-bar)',
                            opacity: count > 0 ? (isSelected ? 1 : 0.85) : 0,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {medianPct !== null && (
                  <div
                    style={{
                      left: `${medianPct}%`,
                      borderColor: 'var(--fd-median)',
                    }}
                    className="pointer-events-none absolute top-0 bottom-0 w-px border-l border-dashed z-10"
                  />
                )}
              </>
            ) : (
              <div className="h-full flex items-center justify-center px-4 pt-3 text-center">
                <p className="text-xs text-[var(--fd-ink-muted)]">
                  You’re first! Community bars appear once 2+ players answer.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Shared Edge-Safe Log Axis Labels */}
        <div
          translate="no"
          className="relative h-4 text-[11px] tabular-nums text-[var(--fd-ink-muted)]"
        >
          {ticks.map((tickVal) => {
            const pct = valueToLogPercent(
              tickVal,
              question.sliderMin,
              question.sliderMax
            );
            const alignClass =
              pct <= 4
                ? 'translate-x-0'
                : pct >= 96
                  ? '-translate-x-full'
                  : '-translate-x-1/2';
            return (
              <span
                key={tickVal}
                style={{ left: `${pct}%` }}
                className={`absolute ${alignClass} whitespace-nowrap`}
              >
                {formatAxisTick(tickVal)}
              </span>
            );
          })}
        </div>

        {/* Interactive Readout or Clean Legend + Source */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--fd-border)] text-xs text-[var(--fd-ink-muted)]">
          {inspectedBin ? (
            <span translate="no" className="tabular-nums text-[var(--fd-ink)]">
              <strong>
                {inspectedBin.count} player{inspectedBin.count === 1 ? '' : 's'}
              </strong>{' '}
              ({inspectedBin.share}%) guessed {formatAxisTick(inspectedBin.lo)} –{' '}
              {formatAxisTick(inspectedBin.hi)}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: 'var(--fd-chart-answer)' }}
                />
                Answer
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: 'var(--fd-chart-you)' }}
                />
                You
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block"
                  style={{ backgroundColor: 'var(--fd-bar)' }}
                />
                Community
              </span>
              {showCrowdDistribution && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 border-t border-dashed inline-block"
                    style={{ borderColor: 'var(--fd-median)' }}
                  />
                  Median
                </span>
              )}
            </div>
          )}
          <span className="truncate">Source: {source}</span>
        </div>
      </div>

      {/* Friendly How-to-Estimate Callout */}
      {fermiHint && (
        <div
          className="rounded-2xl px-4 py-3.5 space-y-1 border"
          style={{
            backgroundColor: 'var(--fd-accent-tint)',
            borderColor: 'var(--fd-border)',
          }}
        >
          <p className="text-xs font-semibold text-[var(--fd-accent-text)]">
            How to estimate it
          </p>
          <p className="text-xs text-[var(--fd-ink)] leading-relaxed">
            {fermiHint}
          </p>
        </div>
      )}

      {/* Collapsible Plain-English Score Breakdown */}
      <div className="fd-card rounded-2xl overflow-hidden text-xs">
        <button
          type="button"
          aria-expanded={breakdownOpen}
          onClick={() => setBreakdownOpen((open) => !open)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--fd-hover)] transition-colors cursor-pointer"
        >
          <span className="font-medium text-[var(--fd-ink-secondary)]">
            How your{' '}
            <strong translate="no" className="text-[var(--fd-ink)] tabular-nums">
              {formatSignedPoints(breakdown.score)} pts
            </strong>{' '}
            was calculated
          </span>
          <span
            aria-hidden="true"
            className="text-[var(--fd-ink-muted)] text-[11px] shrink-0"
          >
            {breakdownOpen ? '▲' : '▼'}
          </span>
        </button>

        {breakdownOpen && (
          <div className="px-4 pb-1 border-t border-[var(--fd-border)] divide-y divide-[var(--fd-border)]">
            <div className="py-2.5 flex items-baseline justify-between gap-3">
              <span className="text-[var(--fd-ink-secondary)]">
                Range precision
              </span>
              <span
                translate="no"
                className="font-medium tabular-nums text-[var(--fd-ink)]"
              >
                {breakdown.baseScore.toFixed(0)} base pts{' '}
                <span className="text-[var(--fd-ink-muted)]">
                  ({breakdown.widthDecades.toFixed(2)} log)
                </span>
              </span>
            </div>

            {!isHit && (
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <span className="text-[var(--fd-ink-secondary)]">
                  Closeness to answer
                </span>
                <span
                  translate="no"
                  className="font-medium tabular-nums text-[var(--fd-ink)]"
                >
                  {Math.round(closeness * 100)}%{' '}
                  <span className="text-[var(--fd-ink-muted)]">
                    ({breakdown.distanceDecades.toFixed(2)} log off)
                  </span>
                </span>
              </div>
            )}

            <div className="py-2.5 flex items-baseline justify-between gap-3">
              <span className="text-[var(--fd-ink-secondary)]">
                Difficulty bonus
              </span>
              <span
                translate="no"
                className="font-medium tabular-nums text-[var(--fd-ink)]"
              >
                {breakdown.multiplier.toFixed(2)}×{' '}
                <span className="text-[var(--fd-ink-muted)]">
                  {priorHitPercent !== null
                    ? `(${priorHitPercent}% got it)`
                    : '(first guess)'}
                </span>
              </span>
            </div>

            {!isHit && breakdown.penalty > 0 && (
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <span className="text-[var(--fd-ink-secondary)]">
                  Narrow-miss penalty
                </span>
                <span
                  translate="no"
                  className="font-medium tabular-nums text-[var(--fd-ink)]"
                >
                  -
                  {Math.round(
                    breakdown.penalty * Math.max(breakdown.priorHitRate, 0.25)
                  )}{' '}
                  pts
                </span>
              </div>
            )}

            {breakdown.elapsedSeconds > 0 && (
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <span className="text-[var(--fd-ink-secondary)]">
                  Response time
                </span>
                <span
                  translate="no"
                  className="font-medium tabular-nums"
                  style={{
                    color:
                      breakdown.rawScore < 0 && breakdown.timeFactor > 1
                        ? 'var(--fd-miss)'
                        : breakdown.rawScore > 0 && breakdown.timeFactor < 1
                          ? 'var(--fd-truth)'
                          : 'var(--fd-ink)',
                  }}
                >
                  {breakdown.elapsedSeconds}s{' '}
                  <span className="text-[var(--fd-ink-muted)]">
                    {breakdown.rawScore < 0 && breakdown.timeFactor > 1
                      ? `(×${breakdown.timeFactor.toFixed(2)} penalty · soft timer)`
                      : breakdown.rawScore > 0 && breakdown.timeFactor < 1
                        ? `(${Math.round(breakdown.timeFactor * 100)}% · soft timer)`
                        : '(100% normal)'}
                  </span>
                </span>
              </div>
            )}

            {breakdown.isLate && (
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <span className="text-[var(--fd-ink-secondary)]">
                  Catch-up adjustment
                </span>
                <span
                  translate="no"
                  className="font-medium tabular-nums"
                  style={{ color: 'var(--fd-truth)' }}
                >
                  {formatSignedPoints(
                    breakdown.rawScore !== 0
                      ? Math.round(breakdown.rawScore * breakdown.timeFactor)
                      : 0
                  )}{' '}
                  → {formatSignedPoints(breakdown.score)} pts{' '}
                  <span className="text-[var(--fd-ink-muted)]">
                    ({breakdown.rawScore < 0 ? '×2 penalty' : '×0.5'})
                  </span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
