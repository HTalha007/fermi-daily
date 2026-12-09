import type {
  BiasDirection,
  CalibrationLabel,
  CalibrationProfile,
  DailyStanding,
  QuestionReveal,
  ScoreInput,
  ScoreResult,
  StreakInfo,
} from './types';

export const MAX_WIDTH_DECADES = 3;
export const CLOSENESS_DECAY_DECADES = 0.08;
export const HISTOGRAM_BINS = 24;
export const TIMER_GRACE_SECONDS = 30;
export const TIMER_DECAY_SPAN_SECONDS = 60; // 30s -> 90s
export const TIMER_MIN_FACTOR = 0.5;
export const TIMER_MAX_MISS_MULTIPLIER = 2;

const WIDTH_EPSILON = 1e-9;

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

/**
 * Soft anti-Google timer multiplier for positive scores:
 * - 0..30s => 1.00 (100% full score)
 * - 30..90s => smooth linear taper from 1.00 down to 0.50
 * - 90s+ => 0.50 floor
 */
export function computeTimeFactor(elapsedSeconds: number): number {
  if (
    !Number.isFinite(elapsedSeconds) ||
    elapsedSeconds <= TIMER_GRACE_SECONDS
  ) {
    return 1;
  }
  const over = elapsedSeconds - TIMER_GRACE_SECONDS;
  const ratio = Math.min(1, over / TIMER_DECAY_SPAN_SECONDS);
  return 1 - (1 - TIMER_MIN_FACTOR) * ratio;
}

/**
 * Symmetric soft timer penalty multiplier for negative scores:
 * - 0..30s => 1.00 (normal penalty)
 * - 30..90s => smooth linear scale from 1.00 up to 2.00
 * - 90s+ => 2.00 (stacks uncapped with catch-up ×2)
 */
export function computeMissTimeFactor(elapsedSeconds: number): number {
  if (
    !Number.isFinite(elapsedSeconds) ||
    elapsedSeconds <= TIMER_GRACE_SECONDS
  ) {
    return 1;
  }
  const over = elapsedSeconds - TIMER_GRACE_SECONDS;
  const ratio = Math.min(1, over / TIMER_DECAY_SPAN_SECONDS);
  return 1 + (TIMER_MAX_MISS_MULTIPLIER - 1) * ratio;
}

/**
 * Pure Fermi Daily continuous log-distance scoring function shared by client and server.
 *
 * Eliminates the harsh hit/miss cliff while preserving calibration incentives:
 * - base(w) = max(10, 100 - 30 * w)
 * - closeness(d) = 1 if hit (d = 0), else exp(-d / 0.08)
 * - multiplier(p) = min(4, 1 + log2(1 / p)) where p = (hits + 1) / (n + 2)
 * - penalty(w, d) = 0 if hit, else min(30, 20 * d / (w + 0.5))
 * - score = round(base * closeness * multiplier - penalty * max(p, 0.25))
 */
export function scoreEstimate(input: ScoreInput): ScoreResult {
  const { low, high, truth, prevCount, prevHits } = input;

  if (
    !Number.isFinite(low) ||
    !Number.isFinite(high) ||
    !Number.isFinite(truth)
  ) {
    throw new RangeError('low, high, and truth must be finite numbers');
  }
  if (low <= 0 || high <= 0 || truth <= 0) {
    throw new RangeError('low, high, and truth must be strictly positive');
  }
  if (low > high) {
    throw new RangeError('low must be less than or equal to high');
  }
  if (
    !Number.isInteger(prevCount) ||
    !Number.isInteger(prevHits) ||
    prevCount < 0 ||
    prevHits < 0 ||
    prevHits > prevCount
  ) {
    throw new RangeError(
      'prevCount and prevHits must be non-negative integers with prevHits <= prevCount'
    );
  }

  const rawWidth = Math.log10(high / low);
  if (rawWidth > MAX_WIDTH_DECADES + WIDTH_EPSILON) {
    throw new RangeError(
      `Range width (${rawWidth.toFixed(2)} decades) exceeds maximum of ${MAX_WIDTH_DECADES} decades`
    );
  }
  const widthDecades = Math.min(MAX_WIDTH_DECADES, Math.max(0, rawWidth));

  const hit = low <= truth && truth <= high;
  const distanceDecades = hit
    ? 0
    : truth < low
      ? Math.log10(low / truth)
      : Math.log10(truth / high);

  const priorHitRate = (prevHits + 1) / (prevCount + 2);
  const baseScore = Math.max(10, 100 - 30 * widthDecades);
  const multiplier = Math.min(4, 1 + Math.log2(1 / priorHitRate));
  const closeness = hit ? 1 : Math.exp(-distanceDecades / CLOSENESS_DECAY_DECADES);
  const penalty = hit
    ? 0
    : Math.min(30, (20 * distanceDecades) / (widthDecades + 0.5));

  const isLate = Boolean(input.isLate);
  const elapsedSeconds =
    input.elapsedSeconds !== undefined && Number.isFinite(input.elapsedSeconds)
      ? Math.max(0, Math.floor(input.elapsedSeconds))
      : 0;

  const unroundedScore =
    baseScore * closeness * multiplier - penalty * Math.max(priorHitRate, 0.25);
  const rawScore = normalizeZero(Math.round(unroundedScore));

  // Symmetric soft timer: positive scores taper 1.0 -> 0.5; negative penalties scale 1.0 -> 2.0
  const timeFactor =
    rawScore < 0
      ? computeMissTimeFactor(elapsedSeconds)
      : computeTimeFactor(elapsedSeconds);
  const afterTime =
    rawScore !== 0 ? normalizeZero(Math.round(rawScore * timeFactor)) : 0;

  const score = isLate
    ? normalizeZero(
        afterTime > 0
          ? Math.round(afterTime * 0.5)
          : afterTime < 0
            ? afterTime * 2
            : 0
      )
    : afterTime;

  return {
    hit,
    widthDecades,
    distanceDecades,
    closeness,
    priorHitRate,
    baseScore,
    multiplier,
    penalty,
    rawScore,
    elapsedSeconds,
    timeFactor,
    isLate,
    score,
  };
}

/**
 * Maps a submitted [low, high] range onto a log-scale histogram bin using its
 * geometric midpoint: (log10(low) + log10(high)) / 2.
 */
export function computeHistogramBin(
  low: number,
  high: number,
  sliderMin: number,
  sliderMax: number,
  binCount: number = HISTOGRAM_BINS
): number {
  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const midLog = (Math.log10(low) + Math.log10(high)) / 2;
  const ratio = (midLog - minLog) / (maxLog - minLog);
  const clamped = Math.min(0.999999, Math.max(0, ratio));
  return Math.floor(clamped * binCount);
}

/**
 * Estimates the community median value from geometric-midpoint histogram bins.
 * Returns null if there are no community submissions yet.
 */
export function estimateHistogramMedian(
  bins: readonly number[],
  sliderMin: number,
  sliderMax: number
): number | null {
  const total = bins.reduce((sum, count) => sum + count, 0);
  if (total <= 0 || bins.length === 0) return null;

  const target = total / 2;
  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const binWidthLog = (maxLog - minLog) / bins.length;

  let cumulative = 0;
  for (let i = 0; i < bins.length; i++) {
    const count = bins[i] ?? 0;
    if (count <= 0) continue;
    if (cumulative + count >= target) {
      const withinBin = (target - cumulative) / count;
      const medianLog = minLog + (i + withinBin) * binWidthLog;
      return Math.pow(10, medianLog);
    }
    cumulative += count;
  }

  return Math.pow(10, (minLog + maxLog) / 2);
}

export function valueToLogPercent(
  value: number,
  sliderMin: number,
  sliderMax: number
): number {
  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const clampedVal = Math.min(sliderMax, Math.max(sliderMin, value));
  const pct = ((Math.log10(clampedVal) - minLog) / (maxLog - minLog)) * 100;
  return Math.min(100, Math.max(0, pct));
}

export function logPercentToValue(
  percent: number,
  sliderMin: number,
  sliderMax: number
): number {
  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const clampedPct = Math.min(100, Math.max(0, percent));
  const raw = Math.pow(10, minLog + (clampedPct / 100) * (maxLog - minLog));
  return roundToSignificantDigits(raw, 3);
}

export function roundToSignificantDigits(value: number, sigFigs: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const factor = Math.pow(10, sigFigs - 1 - magnitude);
  return Math.round(value * factor) / factor;
}

const SUPERSCRIPTS: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

function toSuperscript(exp: number): string {
  return String(exp)
    .split('')
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join('');
}

export function formatDisplayNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1e9 || abs < 1e-3) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = value / Math.pow(10, exp);
    const formattedMantissa = Number(mantissa.toPrecision(3)).toString();
    return `${formattedMantissa} × 10${toSuperscript(exp)}`;
  }
  if (abs >= 1000) {
    return Math.round(value).toLocaleString('en-US');
  }
  if (abs >= 10) {
    return Number(value.toPrecision(3)).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    });
  }
  return Number(value.toPrecision(3)).toString();
}

/**
 * Compact axis tick formatter designed to never collide on narrow mobile widths:
 * 0.001, 0.01, 0.1, 1, 10, 100, 1k, 10k, 100k, 1M, 10M, 100M, 1B, 10¹²...
 */
export function formatAxisTick(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  const exp = Math.round(Math.log10(value));
  const isCleanPower = Math.abs(Math.log10(value) - exp) < 1e-6;

  if (value >= 1e12 || value < 1e-3) {
    return isCleanPower ? `10${toSuperscript(exp)}` : formatDisplayNumber(value);
  }
  if (value >= 1e9) {
    return `${Number((value / 1e9).toPrecision(2))}B`;
  }
  if (value >= 1e6) {
    return `${Number((value / 1e6).toPrecision(2))}M`;
  }
  if (value >= 1e3) {
    return `${Number((value / 1e3).toPrecision(2))}k`;
  }
  if (value >= 1) {
    return String(Math.round(value));
  }
  return String(Number(value.toPrecision(2)));
}

export function generateLogTicks(
  sliderMin: number,
  sliderMax: number,
  maxTicks = 5
): number[] {
  const minExp = Math.ceil(Math.log10(sliderMin));
  const maxExp = Math.floor(Math.log10(sliderMax));
  const totalDecades = Math.max(0, maxExp - minExp);
  const step = Math.max(1, Math.ceil(totalDecades / Math.max(1, maxTicks - 1)));

  const ticks: number[] = [];
  for (let exp = minExp; exp <= maxExp; exp += step) {
    ticks.push(Math.pow(10, exp));
  }

  // Include maxExp endpoint if cleanly separated from previous tick
  const lastExp = minExp + Math.floor(totalDecades / step) * step;
  if (lastExp < maxExp && maxExp - lastExp >= Math.max(1, Math.ceil(step * 0.6))) {
    ticks.push(Math.pow(10, maxExp));
  }

  return ticks;
}

export function formatEditableNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  if (abs >= 1e9 || (abs > 0 && abs < 1e-3)) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = Number((value / Math.pow(10, exp)).toPrecision(3));
    return `${mantissa}e${exp}`;
  }
  if (abs >= 1000) {
    return String(Math.round(value));
  }
  return String(Number(value.toPrecision(3)));
}

/**
 * Parses human-friendly numeric strings including commas, SI suffixes (k/M/B/T),
 * and scientific notation (4.3e19, 10^6, 4.3*10^19).
 */
export function parseNumberInput(raw: string): number | null {
  const cleaned = raw.trim().replaceAll(',', '').replaceAll('_', '').replaceAll(' ', '');
  if (!cleaned) return null;

  // Match optional scientific caret form: e.g. 10^6 or 4.3x10^19 or 4.3*10^19
  const caretMatch = /^(?:(\d*\.?\d+)[x×*])?10\^([+-]?\d+)$/i.exec(cleaned);
  if (caretMatch) {
    const coeff = caretMatch[1] ? Number(caretMatch[1]) : 1;
    const exp = Number(caretMatch[2]);
    const val = coeff * Math.pow(10, exp);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  // Match SI suffix: k, m, b, t
  const suffixMatch = /^(\d*\.?\d+)([kmbt])$/i.exec(cleaned);
  if (suffixMatch) {
    const num = Number(suffixMatch[1]);
    const suffix = (suffixMatch[2] ?? '').toLowerCase();
    const mult =
      suffix === 'k'
        ? 1e3
        : suffix === 'm'
          ? 1e6
          : suffix === 'b'
            ? 1e9
            : 1e12;
    const val = num * mult;
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function formatSignedPoints(points: number): string {
  const rounded = normalizeZero(Math.round(points));
  return rounded >= 0 ? `+${rounded}` : `${rounded}`;
}

export function computeCalibrationProfile(params: {
  totalAnswered: number;
  totalHits: number;
  sumWidth: number;
  sumSignedBias: number;
}): CalibrationProfile {
  const totalAnswered = Math.max(0, Math.floor(params.totalAnswered));
  const totalHits = Math.min(totalAnswered, Math.max(0, Math.floor(params.totalHits)));

  if (totalAnswered === 0) {
    return {
      totalAnswered: 0,
      totalHits: 0,
      hitRate: 0,
      avgWidthDecades: 0,
      avgSignedBias: 0,
      biasDirection: 'balanced',
      label: 'Calibrating',
    };
  }

  const hitRate = totalHits / totalAnswered;
  const avgWidthDecades = Math.max(0, params.sumWidth / totalAnswered);
  const avgSignedBias = params.sumSignedBias / totalAnswered;

  if (totalAnswered < 3) {
    return {
      totalAnswered,
      totalHits,
      hitRate,
      avgWidthDecades,
      avgSignedBias,
      biasDirection: 'balanced',
      label: 'Calibrating',
    };
  }

  const biasDirection: BiasDirection =
    avgSignedBias < -0.15 ? 'low' : avgSignedBias > 0.15 ? 'high' : 'balanced';

  let label: CalibrationLabel;
  if (hitRate < 0.45) {
    label = 'Overconfident';
  } else if (hitRate >= 0.75 && avgWidthDecades > 1.6) {
    label = 'Cautious';
  } else {
    label = 'Well-calibrated';
  }

  return {
    totalAnswered,
    totalHits,
    hitRate,
    avgWidthDecades,
    avgSignedBias,
    biasDirection,
    label,
  };
}

export function computeStreakFromCompletedDays(
  completedPuzzleNumbers: Iterable<number>,
  referencePuzzleNumber?: number
): StreakInfo {
  const unique = Array.from(
    new Set(
      Array.from(completedPuzzleNumbers).filter(
        (n) => Number.isInteger(n) && n >= 1
      )
    )
  ).sort((a, b) => a - b);

  if (unique.length === 0) {
    return { current: 0, best: 0, lastDay: null, completedDays: 0 };
  }

  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    if ((unique[i] ?? 0) === (unique[i - 1] ?? 0) + 1) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  const completedSet = new Set(unique);
  const lastDay = unique[unique.length - 1] ?? null;

  let current = 0;
  if (referencePuzzleNumber !== undefined && referencePuzzleNumber >= 1) {
    let cursor = completedSet.has(referencePuzzleNumber)
      ? referencePuzzleNumber
      : completedSet.has(referencePuzzleNumber - 1)
        ? referencePuzzleNumber - 1
        : 0;
    while (cursor >= 1 && completedSet.has(cursor)) {
      current += 1;
      cursor -= 1;
    }
  } else {
    current = run;
  }

  return {
    current,
    best,
    lastDay,
    completedDays: unique.length,
  };
}

export function buildShareText(params: {
  puzzleNumber: number;
  totalScore: number;
  hitsCount: number;
  totalQuestions: number;
  streakCurrent: number;
  orderedReveals: readonly QuestionReveal[];
  dailyStanding?: DailyStanding | null;
  isLate?: boolean;
}): string {
  const {
    puzzleNumber,
    totalScore,
    hitsCount,
    totalQuestions,
    streakCurrent,
    orderedReveals,
    dailyStanding,
    isLate = false,
  } = params;

  const scoreStr = `${formatSignedPoints(totalScore)} pts`;
  const latePart = isLate ? ' (Catch-up)' : '';
  const streakPart = streakCurrent > 1 ? ` · ${streakCurrent}-day streak` : '';
  const standingPart =
    dailyStanding && dailyStanding.totalPlayers >= 3
      ? ` · Top ${dailyStanding.topPercent}%`
      : '';
  const header = `Fermi Daily #${puzzleNumber}${latePart} · ${scoreStr} · ${hitsCount}/${totalQuestions} on target${standingPart}${streakPart}`;

  if (orderedReveals.length === 0) {
    return header;
  }

  if (orderedReveals.length > 4) {
    const icons = orderedReveals
      .map((rev) =>
        rev.breakdown.hit ? '🎯' : rev.breakdown.score > 0 ? '≈' : '✕'
      )
      .join('');
    return `${header}\n${icons} (Q1–Q${orderedReveals.length})`;
  }

  const qLine = orderedReveals
    .map((rev, idx) => {
      const icon = rev.breakdown.hit
        ? '🎯'
        : rev.breakdown.score > 0
          ? '≈'
          : '✕';
      return `Q${idx + 1} ${icon} ${formatSignedPoints(rev.breakdown.score)}`;
    })
    .join(' | ');

  return `${header}\n${qLine}`;
}
