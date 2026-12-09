import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  MAX_WIDTH_DECADES,
  formatAxisTick,
  formatDisplayNumber,
  formatEditableNumber,
  generateLogTicks,
  logPercentToValue,
  parseNumberInput,
  roundToSignificantDigits,
  valueToLogPercent,
} from '../../shared/scoring';

export type RangeDraft = {
  low: number | null;
  high: number | null;
};

type LogRangeSliderProps = {
  sliderMin: number;
  sliderMax: number;
  unit: string;
  range: RangeDraft;
  disabled?: boolean;
  onChange: (nextRange: RangeDraft, hasInputError: boolean) => void;
};

type ActiveDrag =
  | { kind: 'low' }
  | { kind: 'high' }
  | { kind: 'auto'; startClientX: number }
  | { kind: 'pan'; halfWidthPct: number }
  | null;

type RulerTick = {
  pct: number;
  major: boolean;
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/**
 * Generates authentic logarithmic slide-rule graduation ticks (major decades + nonlinear minor subdivisions).
 */
function buildSlideRuleMarks(sliderMin: number, sliderMax: number): RulerTick[] {
  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const totalDecades = maxLog - minLog;
  const minExp = Math.floor(minLog);
  const maxExp = Math.ceil(maxLog);

  const marks: RulerTick[] = [];
  if (totalDecades > 12) {
    // Huge scientific scales (e.g. 1e6 - 1e30): every 3rd decade major, every single decade minor
    for (let exp = minExp; exp <= maxExp; exp += 1) {
      const pct = ((exp - minLog) / totalDecades) * 100;
      if (pct >= -0.1 && pct <= 100.1) {
        marks.push({
          pct: clamp(pct, 0, 100),
          major: (exp - minExp) % 3 === 0,
        });
      }
    }
    return marks;
  }

  const minorMultipliers = totalDecades <= 5 ? [2, 3, 4, 5, 6, 8] : [2, 5];

  for (let exp = minExp; exp <= maxExp; exp += 1) {
    const majorPct = ((exp - minLog) / totalDecades) * 100;
    if (majorPct >= -0.1 && majorPct <= 100.1) {
      marks.push({ pct: clamp(majorPct, 0, 100), major: true });
    }
    if (exp < maxExp) {
      for (const m of minorMultipliers) {
        const subLog = exp + Math.log10(m);
        const subPct = ((subLog - minLog) / totalDecades) * 100;
        if (subPct > 0.5 && subPct < 99.5) {
          marks.push({ pct: subPct, major: false });
        }
      }
    }
  }
  return marks;
}

export const LogRangeSlider: React.FC<LogRangeSliderProps> = ({
  sliderMin,
  sliderMax,
  unit,
  range,
  disabled = false,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag>(null);

  const [editingField, setEditingField] = useState<'low' | 'high' | null>(null);
  const [lowDraftText, setLowDraftText] = useState(() =>
    range.low !== null ? formatEditableNumber(range.low) : ''
  );
  const [highDraftText, setHighDraftText] = useState(() =>
    range.high !== null ? formatEditableNumber(range.high) : ''
  );
  const [inputNotice, setInputNotice] = useState<string | null>(null);
  const [hasSyntaxError, setHasSyntaxError] = useState(false);

  const minLog = Math.log10(sliderMin);
  const maxLog = Math.log10(sliderMax);
  const totalDecades = maxLog - minLog;
  const maxWidthPercent = (MAX_WIDTH_DECADES / totalDecades) * 100;

  const hasLow = range.low !== null;
  const hasHigh = range.high !== null;
  const hasBoth = hasLow && hasHigh;

  const orderInvalid = hasBoth && range.low! > range.high!;
  const widthDecades =
    hasBoth && !orderInvalid
      ? Math.max(0, Math.log10(range.high! / range.low!))
      : 0;
  const widthInvalid =
    hasBoth && !orderInvalid && widthDecades > MAX_WIDTH_DECADES + 1e-9;
  const isCompleteValid = hasBoth && !orderInvalid && !widthInvalid;

  const lowPct =
    range.low !== null ? valueToLogPercent(range.low, sliderMin, sliderMax) : 0;
  const highPct =
    range.high !== null
      ? valueToLogPercent(range.high, sliderMin, sliderMax)
      : 0;
  const atMaxWidth = isCompleteValid && widthDecades >= MAX_WIDTH_DECADES - 0.02;

  const derivedRangeError = orderInvalid
    ? 'Minimum must be smaller than or equal to maximum.'
    : widthInvalid
      ? `Range is too wide (max 1,000× spread / ${MAX_WIDTH_DECADES.toFixed(0)} decades).`
      : null;

  const visibleNotice = inputNotice ?? derivedRangeError;
  const isBlockingNotice = hasSyntaxError || derivedRangeError !== null;

  const lowDisplayValue =
    editingField === 'low' || hasSyntaxError
      ? lowDraftText
      : range.low !== null
        ? formatEditableNumber(range.low)
        : '';
  const highDisplayValue =
    editingField === 'high' || hasSyntaxError
      ? highDraftText
      : range.high !== null
        ? formatEditableNumber(range.high)
        : '';

  const rulerMarks = useMemo(
    () => buildSlideRuleMarks(sliderMin, sliderMax),
    [sliderMin, sliderMax]
  );

  const commitTrackRange = useCallback(
    (nextLowPct: number, nextHighPct: number, anchor: 'low' | 'high') => {
      let nextLow = clamp(
        logPercentToValue(nextLowPct, sliderMin, sliderMax),
        sliderMin,
        sliderMax
      );
      let nextHigh = clamp(
        logPercentToValue(nextHighPct, sliderMin, sliderMax),
        nextLow,
        sliderMax
      );

      if (Math.log10(nextHigh / nextLow) > MAX_WIDTH_DECADES) {
        if (anchor === 'low') {
          nextHigh = roundToSignificantDigits(
            Math.min(sliderMax, nextLow * Math.pow(10, MAX_WIDTH_DECADES)),
            3
          );
        } else {
          nextLow = roundToSignificantDigits(
            Math.max(sliderMin, nextHigh / Math.pow(10, MAX_WIDTH_DECADES)),
            3
          );
        }
      }

      setLowDraftText(formatEditableNumber(nextLow));
      setHighDraftText(formatEditableNumber(nextHigh));
      setInputNotice(null);
      setHasSyntaxError(false);
      onChange({ low: nextLow, high: nextHigh }, false);
    },
    [onChange, sliderMax, sliderMin]
  );

  const commitSingleTrackBound = useCallback(
    (side: 'low' | 'high', pct: number) => {
      const val = clamp(
        logPercentToValue(pct, sliderMin, sliderMax),
        sliderMin,
        sliderMax
      );
      if (side === 'low') {
        setLowDraftText(formatEditableNumber(val));
        setInputNotice(null);
        setHasSyntaxError(false);
        onChange({ low: val, high: null }, false);
      } else {
        setHighDraftText(formatEditableNumber(val));
        setInputNotice(null);
        setHasSyntaxError(false);
        onChange({ low: null, high: val }, false);
      }
    },
    [onChange, sliderMax, sliderMin]
  );

  const updateDragFromClientX = useCallback(
    (clientX: number, drag: Exclude<ActiveDrag, null>) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;

      const rawPct = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);

      if (drag.kind === 'auto') {
        const dx = clientX - drag.startClientX;
        if (Math.abs(dx) < 3) return;
        const resolved: ActiveDrag =
          dx < 0 ? { kind: 'low' } : { kind: 'high' };
        setActiveDrag(resolved);
        let nextLowPct = lowPct;
        let nextHighPct = highPct;
        if (resolved.kind === 'low') {
          nextLowPct = Math.min(rawPct, nextHighPct);
          if (nextHighPct - nextLowPct > maxWidthPercent) {
            nextHighPct = Math.min(100, nextLowPct + maxWidthPercent);
          }
          commitTrackRange(nextLowPct, nextHighPct, 'low');
        } else {
          nextHighPct = Math.max(rawPct, nextLowPct);
          if (nextHighPct - nextLowPct > maxWidthPercent) {
            nextLowPct = Math.max(0, nextHighPct - maxWidthPercent);
          }
          commitTrackRange(nextLowPct, nextHighPct, 'high');
        }
        return;
      }

      if (drag.kind === 'pan') {
        const half = Math.min(drag.halfWidthPct, maxWidthPercent / 2);
        let nextLowPct = rawPct - half;
        let nextHighPct = rawPct + half;
        if (nextLowPct < 0) {
          nextLowPct = 0;
          nextHighPct = Math.min(100, half * 2);
        }
        if (nextHighPct > 100) {
          nextHighPct = 100;
          nextLowPct = Math.max(0, 100 - half * 2);
        }
        commitTrackRange(nextLowPct, nextHighPct, 'low');
        return;
      }

      if (drag.kind === 'low' && !hasHigh) {
        commitSingleTrackBound('low', rawPct);
        return;
      }
      if (drag.kind === 'high' && !hasLow) {
        commitSingleTrackBound('high', rawPct);
        return;
      }

      let nextLowPct = lowPct;
      let nextHighPct = highPct;

      if (drag.kind === 'low') {
        nextLowPct = Math.min(rawPct, nextHighPct);
        if (nextHighPct - nextLowPct > maxWidthPercent) {
          nextHighPct = Math.min(100, nextLowPct + maxWidthPercent);
        }
        commitTrackRange(nextLowPct, nextHighPct, 'low');
      } else {
        nextHighPct = Math.max(rawPct, nextLowPct);
        if (nextHighPct - nextLowPct > maxWidthPercent) {
          nextLowPct = Math.max(0, nextHighPct - maxWidthPercent);
        }
        commitTrackRange(nextLowPct, nextHighPct, 'high');
      }
    },
    [
      commitSingleTrackBound,
      commitTrackRange,
      hasHigh,
      hasLow,
      highPct,
      lowPct,
      maxWidthPercent,
    ]
  );

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const clickPct = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);

    setEditingField(null);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (!hasLow && !hasHigh) {
      const halfWidthPct = Math.min(
        (0.4 / totalDecades) * 100,
        maxWidthPercent / 2
      );
      const drag: ActiveDrag = { kind: 'pan', halfWidthPct };
      setActiveDrag(drag);
      updateDragFromClientX(e.clientX, drag);
      return;
    }

    if (hasLow && !hasHigh) {
      const nextLowPct = Math.min(lowPct, clickPct);
      const nextHighPct = Math.max(lowPct, clickPct);
      const clampedHighPct = Math.min(nextHighPct, nextLowPct + maxWidthPercent);
      const drag: ActiveDrag =
        clickPct >= lowPct ? { kind: 'high' } : { kind: 'low' };
      setActiveDrag(drag);
      commitTrackRange(
        nextLowPct,
        clampedHighPct,
        clickPct >= lowPct ? 'low' : 'high'
      );
      return;
    }

    if (!hasLow && hasHigh) {
      const nextLowPct = Math.min(highPct, clickPct);
      const nextHighPct = Math.max(highPct, clickPct);
      const clampedLowPct = Math.max(nextLowPct, nextHighPct - maxWidthPercent);
      const drag: ActiveDrag =
        clickPct <= highPct ? { kind: 'low' } : { kind: 'high' };
      setActiveDrag(drag);
      commitTrackRange(
        clampedLowPct,
        nextHighPct,
        clickPct <= highPct ? 'high' : 'low'
      );
      return;
    }

    const distToLow = Math.abs(clickPct - lowPct);
    const distToHigh = Math.abs(clickPct - highPct);
    const chosen: ActiveDrag =
      distToLow === distToHigh
        ? clickPct < lowPct
          ? { kind: 'low' }
          : { kind: 'high' }
        : distToLow < distToHigh
          ? { kind: 'low' }
          : { kind: 'high' };

    setActiveDrag(chosen);
    updateDragFromClientX(e.clientX, chosen);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !activeDrag) return;
    updateDragFromClientX(e.clientX, activeDrag);
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDrag) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Pointer capture may already be released
      }
      setActiveDrag(null);
    }
  };

  const reconcileManualInputs = (
    nextLowStr: string,
    nextHighStr: string,
    commitFormatting: boolean
  ) => {
    const lowTrim = nextLowStr.trim();
    const highTrim = nextHighStr.trim();

    if (!lowTrim && !highTrim) {
      setInputNotice(null);
      setHasSyntaxError(false);
      onChange({ low: null, high: null }, false);
      return;
    }

    const parsedLow = lowTrim ? parseNumberInput(lowTrim) : null;
    const parsedHigh = highTrim ? parseNumberInput(highTrim) : null;

    if ((lowTrim && parsedLow === null) || (highTrim && parsedHigh === null)) {
      setInputNotice('Enter positive numbers (e.g. 250, 2.5M, 4.3e19).');
      setHasSyntaxError(true);
      onChange(range, true);
      return;
    }

    let notice: string | null = null;
    const clampedLow =
      parsedLow !== null ? clamp(parsedLow, sliderMin, sliderMax) : null;
    const clampedHigh =
      parsedHigh !== null ? clamp(parsedHigh, sliderMin, sliderMax) : null;

    if (
      (parsedLow !== null && (parsedLow < sliderMin || parsedLow > sliderMax)) ||
      (parsedHigh !== null && (parsedHigh < sliderMin || parsedHigh > sliderMax))
    ) {
      notice = `Clamped to scale bounds (${formatDisplayNumber(sliderMin)} – ${formatDisplayNumber(sliderMax)}).`;
    }

    if (commitFormatting) {
      if (clampedLow !== null) setLowDraftText(formatEditableNumber(clampedLow));
      if (clampedHigh !== null) setHighDraftText(formatEditableNumber(clampedHigh));
    }

    setInputNotice(notice);
    setHasSyntaxError(false);

    const hasRangeError =
      clampedLow !== null &&
      clampedHigh !== null &&
      (clampedLow > clampedHigh ||
        Math.log10(clampedHigh / clampedLow) > MAX_WIDTH_DECADES + 1e-9);

    onChange({ low: clampedLow, high: clampedHigh }, hasRangeError);
  };

  const handleKeyNudge = useCallback(
    (side: 'low' | 'high', e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      const stepDecades = e.shiftKey ? 0.25 : 0.05;
      const stepPct = (stepDecades / totalDecades) * 100;

      let deltaPct = 0;
      let snapTo: 'min' | 'max' | null = null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') deltaPct = -stepPct;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') deltaPct = stepPct;
      else if (e.key === 'Home') snapTo = 'min';
      else if (e.key === 'End') snapTo = 'max';
      else return;

      e.preventDefault();

      if (side === 'low' && !hasHigh) {
        const nextPct =
          snapTo === 'min'
            ? 0
            : snapTo === 'max'
              ? 100
              : clamp(lowPct + deltaPct, 0, 100);
        commitSingleTrackBound('low', nextPct);
        return;
      }
      if (side === 'high' && !hasLow) {
        const nextPct =
          snapTo === 'min'
            ? 0
            : snapTo === 'max'
              ? 100
              : clamp(highPct + deltaPct, 0, 100);
        commitSingleTrackBound('high', nextPct);
        return;
      }

      let nextLowPct = lowPct;
      let nextHighPct = highPct;

      if (side === 'low') {
        const target =
          snapTo === 'min'
            ? Math.max(0, nextHighPct - maxWidthPercent)
            : snapTo === 'max'
              ? nextHighPct
              : clamp(nextLowPct + deltaPct, 0, nextHighPct);
        nextLowPct = target;
        if (nextHighPct - nextLowPct > maxWidthPercent) {
          nextHighPct = Math.min(100, nextLowPct + maxWidthPercent);
        }
        commitTrackRange(nextLowPct, nextHighPct, 'low');
      } else {
        const target =
          snapTo === 'min'
            ? nextLowPct
            : snapTo === 'max'
              ? Math.min(100, nextLowPct + maxWidthPercent)
              : clamp(nextHighPct + deltaPct, nextLowPct, 100);
        nextHighPct = target;
        if (nextHighPct - nextLowPct > maxWidthPercent) {
          nextLowPct = Math.max(0, nextHighPct - maxWidthPercent);
        }
        commitTrackRange(nextLowPct, nextHighPct, 'high');
      }
    },
    [
      commitSingleTrackBound,
      commitTrackRange,
      disabled,
      hasHigh,
      hasLow,
      highPct,
      lowPct,
      maxWidthPercent,
      totalDecades,
    ]
  );

  const ticks = generateLogTicks(sliderMin, sliderMax, 5);
  const inputKeyboardMode = sliderMax >= 1e9 ? 'text' : 'decimal';
  const handlesStacked =
    hasBoth && Math.abs(highPct - lowPct) < 2.2 && activeDrag === null;
  const potentialBase = isCompleteValid
    ? Math.round(Math.max(10, 100 - 30 * widthDecades))
    : null;
  const spreadLabel = !isCompleteValid
    ? null
    : widthDecades < 0.05
      ? 'Exact point'
      : widthDecades <= 0.75
        ? 'Tight range'
        : widthDecades <= 1.75
          ? 'Medium range'
          : 'Wide range';

  const handleClearRange = () => {
    if (disabled) return;
    setEditingField(null);
    setLowDraftText('');
    setHighDraftText('');
    setInputNotice(null);
    setHasSyntaxError(false);
    onChange({ low: null, high: null }, false);
  };

  return (
    <div className="fd-card rounded-2xl p-4 sm:p-5 space-y-4 select-none">
      {/* Friendly Range Summary Header */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium text-[var(--fd-ink-muted)]">
              Your range ({unit})
            </p>
            {(hasLow || hasHigh) && !disabled && (
              <button
                type="button"
                onClick={handleClearRange}
                className="text-xs font-medium text-[var(--fd-ink-muted)] hover:text-[var(--fd-ink)] underline underline-offset-2 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <p
            translate="no"
            className="mt-1 text-xl font-display font-bold tabular-nums text-[var(--fd-ink)] leading-tight break-words"
          >
            {hasLow || hasHigh ? (
              <>
                <span
                  className={
                    hasLow ? 'text-[var(--fd-ink)]' : 'text-[var(--fd-ink-muted)]'
                  }
                >
                  {range.low !== null ? formatDisplayNumber(range.low) : '?'}
                </span>
                <span className="mx-1.5 text-[var(--fd-ink-muted)] font-normal">
                  –
                </span>
                <span
                  className={
                    hasHigh ? 'text-[var(--fd-ink)]' : 'text-[var(--fd-ink-muted)]'
                  }
                >
                  {range.high !== null ? formatDisplayNumber(range.high) : '?'}
                </span>
              </>
            ) : (
              <span className="text-sm font-sans font-normal text-[var(--fd-ink-muted)]">
                Tap or drag the scale below
              </span>
            )}
          </p>
        </div>

        <div translate="no" className="text-right tabular-nums shrink-0">
          {potentialBase !== null && spreadLabel ? (
            <>
              <p
                className="text-xs font-semibold"
                style={{
                  color: atMaxWidth
                    ? 'var(--fd-truth)'
                    : 'var(--fd-accent-text)',
                }}
              >
                {spreadLabel}
              </p>
              <p className="mt-0.5 text-xs text-[var(--fd-ink-muted)]">
                Base <strong className="text-[var(--fd-ink)]">{potentialBase} pts</strong>
                {' · '}
                {widthDecades.toFixed(1)}/{MAX_WIDTH_DECADES.toFixed(0)} log
              </p>
            </>
          ) : (
            <p className="text-xs text-[var(--fd-ink-muted)]">
              {hasLow && !hasHigh
                ? 'Now set a maximum'
                : !hasLow && hasHigh
                  ? 'Now set a minimum'
                  : 'Tighter = more points'}
            </p>
          )}
        </div>
      </div>

      {/* Friendly Logarithmic Slide-Rule Track */}
      <div className="px-2 space-y-1">
        {!hasLow && !hasHigh && (
          <p className="text-center text-[11px] font-medium text-[var(--fd-ink-muted)] whitespace-nowrap">
            Tap or drag anywhere on the ruler to start
          </p>
        )}

        <div
          ref={trackRef}
          role="group"
          aria-label="Logarithmic slide rule range slider"
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
          className={`relative h-12 flex items-center touch-none ${
            disabled ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          {/* Rounded Slide-Rule Channel with Authentic Logarithmic Graduations */}
          <div className="w-full h-7 rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border-strong)] relative overflow-hidden">
            {rulerMarks.map((mark, idx) => (
              <span
                key={idx}
                style={{
                  left: `${mark.pct}%`,
                  backgroundColor: mark.major
                    ? 'var(--fd-border-strong)'
                    : 'var(--fd-tick-minor)',
                }}
                className={`pointer-events-none absolute bottom-0 w-px ${
                  mark.major ? 'h-3.5' : 'h-2'
                }`}
              />
            ))}

            {/* Translucent Teal Active Interval Window (ticks remain visible through it) */}
            {isCompleteValid && (
              <div
                className="absolute inset-y-0 border-x-2 border-[var(--fd-accent)]"
                style={{
                  left: `${lowPct}%`,
                  width: `${Math.max(1.2, highPct - lowPct)}%`,
                  backgroundColor: 'var(--fd-accent-tint)',
                }}
              >
                <div className="absolute inset-x-0 top-0 h-[3px] bg-[var(--fd-accent)]" />
              </div>
            )}
          </div>

          {/* Low Circular Thumb Handle */}
          {hasLow && (
            <button
              type="button"
              role="slider"
              aria-label="Minimum estimate handle"
              aria-valuemin={sliderMin}
              aria-valuemax={range.high ?? sliderMax}
              aria-valuenow={range.low ?? sliderMin}
              aria-valuetext={
                range.low !== null ? formatDisplayNumber(range.low) : undefined
              }
              disabled={disabled}
              onKeyDown={(e) => handleKeyNudge('low', e)}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (disabled) return;
                setEditingField(null);
                trackRef.current?.setPointerCapture(e.pointerId);
                if (hasBoth && Math.abs(highPct - lowPct) < 8) {
                  setActiveDrag({ kind: 'auto', startClientX: e.clientX });
                } else {
                  setActiveDrag({ kind: 'low' });
                }
              }}
              style={{ left: `${lowPct}%` }}
              className={`group absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center focus:outline-none ${
                activeDrag?.kind === 'low' ? 'z-30' : 'z-20'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full bg-[var(--fd-surface)] border-[3px] border-[var(--fd-accent)] shadow-sm flex items-center justify-center transition-transform group-focus-visible:ring-2 group-focus-visible:ring-[var(--fd-accent)] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[var(--fd-surface)] ${
                  handlesStacked ? 'opacity-0 group-focus-visible:opacity-100' : ''
                } ${activeDrag?.kind === 'low' ? 'scale-115' : 'group-hover:scale-105'}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fd-accent)]" />
              </span>
            </button>
          )}

          {/* High Circular Thumb Handle */}
          {hasHigh && (
            <button
              type="button"
              role="slider"
              aria-label="Maximum estimate handle"
              aria-valuemin={range.low ?? sliderMin}
              aria-valuemax={sliderMax}
              aria-valuenow={range.high ?? sliderMax}
              aria-valuetext={
                range.high !== null ? formatDisplayNumber(range.high) : undefined
              }
              disabled={disabled}
              onKeyDown={(e) => handleKeyNudge('high', e)}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (disabled) return;
                setEditingField(null);
                trackRef.current?.setPointerCapture(e.pointerId);
                if (hasBoth && Math.abs(highPct - lowPct) < 8) {
                  setActiveDrag({ kind: 'auto', startClientX: e.clientX });
                } else {
                  setActiveDrag({ kind: 'high' });
                }
              }}
              style={{ left: `${highPct}%` }}
              className={`group absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center focus:outline-none ${
                activeDrag?.kind === 'high' ? 'z-30' : 'z-20'
              }`}
            >
              <span
                className={`${
                  handlesStacked ? 'w-7 h-6' : 'w-6 h-6'
                } rounded-full bg-[var(--fd-surface)] border-[3px] border-[var(--fd-accent)] shadow-sm flex items-center justify-center transition-transform group-focus-visible:ring-2 group-focus-visible:ring-[var(--fd-accent)] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[var(--fd-surface)] ${
                  activeDrag?.kind === 'high' ? 'scale-115' : 'group-hover:scale-105'
                }`}
              >
                <span
                  className={
                    handlesStacked
                      ? 'w-2.5 h-1.5 rounded-full bg-[var(--fd-accent)]'
                      : 'w-1.5 h-1.5 rounded-full bg-[var(--fd-accent)]'
                  }
                />
              </span>
            </button>
          )}
        </div>

        {/* Edge-Safe Compact Log Axis Labels */}
        <div
          translate="no"
          className="relative h-4 text-[11px] tabular-nums text-[var(--fd-ink-muted)]"
        >
          {ticks.map((tickVal) => {
            const pct = valueToLogPercent(tickVal, sliderMin, sliderMax);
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
      </div>

      {/* Friendly Direct Inputs */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <label className="block">
          <span className="block text-xs font-medium text-[var(--fd-ink-secondary)] mb-1.5">
            Minimum
          </span>
          <input
            type="text"
            inputMode={inputKeyboardMode}
            disabled={disabled}
            value={lowDisplayValue}
            onFocus={() => {
              setEditingField('low');
              if (!hasSyntaxError) {
                setLowDraftText(
                  range.low !== null ? formatEditableNumber(range.low) : ''
                );
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setLowDraftText(nextVal);
              const currentHigh =
                editingField !== 'high' && !hasSyntaxError
                  ? range.high !== null
                    ? formatEditableNumber(range.high)
                    : ''
                  : highDraftText;
              reconcileManualInputs(nextVal, currentHigh, false);
            }}
            onBlur={() => {
              setEditingField(null);
              const currentHigh = !hasSyntaxError
                ? range.high !== null
                  ? formatEditableNumber(range.high)
                  : ''
                : highDraftText;
              reconcileManualInputs(lowDraftText, currentHigh, true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder={`e.g. ${formatAxisTick(sliderMin)}`}
            className="w-full h-11 px-3 rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border)] text-[var(--fd-ink)] text-sm font-medium tabular-nums focus:outline-none focus:border-[var(--fd-accent)] focus:bg-[var(--fd-surface)] transition-colors"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-medium text-[var(--fd-ink-secondary)] mb-1.5">
            Maximum
          </span>
          <input
            type="text"
            inputMode={inputKeyboardMode}
            disabled={disabled}
            value={highDisplayValue}
            onFocus={() => {
              setEditingField('high');
              if (!hasSyntaxError) {
                setHighDraftText(
                  range.high !== null ? formatEditableNumber(range.high) : ''
                );
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setHighDraftText(nextVal);
              const currentLow =
                editingField !== 'low' && !hasSyntaxError
                  ? range.low !== null
                    ? formatEditableNumber(range.low)
                    : ''
                  : lowDraftText;
              reconcileManualInputs(currentLow, nextVal, false);
            }}
            onBlur={() => {
              setEditingField(null);
              const currentLow = !hasSyntaxError
                ? range.low !== null
                  ? formatEditableNumber(range.low)
                  : ''
                : lowDraftText;
              reconcileManualInputs(currentLow, highDraftText, true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder={`e.g. ${formatAxisTick(sliderMax)}`}
            className="w-full h-11 px-3 rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border)] text-[var(--fd-ink)] text-sm font-medium tabular-nums focus:outline-none focus:border-[var(--fd-accent)] focus:bg-[var(--fd-surface)] transition-colors"
          />
        </label>
      </div>

      {visibleNotice && (
        <p
          className="text-xs font-medium rounded-lg px-3 py-2"
          style={{
            color: isBlockingNotice ? 'var(--fd-miss)' : 'var(--fd-truth)',
            backgroundColor: isBlockingNotice
              ? 'var(--fd-miss-tint)'
              : 'var(--fd-truth-tint)',
          }}
        >
          {visibleNotice}
        </p>
      )}
    </div>
  );
};
