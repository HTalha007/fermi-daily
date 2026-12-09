import './index.css';

import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  MAX_WIDTH_DECADES,
  TIMER_GRACE_SECONDS,
  computeTimeFactor,
  roundToSignificantDigits,
} from '../shared/scoring';
import type {
  ApiErrorResponse,
  GameStateResponse,
  StartQuestionResponse,
  SubmitEstimateResponse,
} from '../shared/types';
import { DaySummary } from './components/DaySummary';
import { LeaderboardView } from './components/LeaderboardView';
import { LogRangeSlider, type RangeDraft } from './components/LogRangeSlider';
import { RevealHistogram } from './components/RevealHistogram';
import { Scratchpad } from './components/Scratchpad';
import { StreakCircle } from './components/StreakCircle';
import { applyTheme, initTheme, type ThemeMode } from './theme';

type ViewMode = 'play' | 'summary' | 'leaderboard';

const EMPTY_DRAFT: RangeDraft = { low: null, high: null };

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const App = () => {
  const [theme, setTheme] = useState<ThemeMode>(() => initTheme());
  const [state, setState] = useState<GameStateResponse | null>(null);
  const [selectedPuzzle, setSelectedPuzzle] = useState<number | null>(null);
  const [switchingDay, setSwitchingDay] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const startedRequestsRef = useRef<Set<string>>(new Set());

  const [view, setView] = useState<ViewMode>('play');
  const [activeIndex, setActiveIndex] = useState(0);
  const [draftRanges, setDraftRanges] = useState<Record<string, RangeDraft>>({});
  const [draftErrors, setDraftErrors] = useState<Record<string, boolean>>({});
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [sliderResetVersion, setSliderResetVersion] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'ink' ? 'paper' : 'ink';
    setTheme(next);
    applyTheme(next);
  };

  const applyLoadedState = useCallback((data: GameStateResponse) => {
    setState(data);
    setSubmitError(null);

    const firstUnanswered = data.questions.findIndex((q) => !data.reveals[q.id]);
    if (firstUnanswered === -1 && data.completed) {
      setView('summary');
    } else {
      setActiveIndex(firstUnanswered === -1 ? 0 : firstUnanswered);
      setView('play');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const url =
      selectedPuzzle !== null
        ? `/api/state?mode=play&puzzle=${selectedPuzzle}`
        : '/api/state?mode=play';

    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as ApiErrorResponse | null;
          throw new Error(
            body?.message ?? `Failed to load game (HTTP ${res.status})`
          );
        }
        return (await res.json()) as GameStateResponse;
      })
      .then((data) => {
        if (!cancelled) {
          const localNow = Date.now();
          if (typeof data.serverNow === 'number') {
            setClockOffsetMs(data.serverNow - localNow);
          }
          setNowMs(localNow);
          applyLoadedState(data);
          setLoadError(null);
          setLoading(false);
          setSwitchingDay(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load Fermi Daily'
          );
          setLoading(false);
          setSwitchingDay(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyLoadedState, reloadNonce, selectedPuzzle]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleSelectPuzzle = (puzzleNumber: number) => {
    if (state && puzzleNumber === state.puzzleNumber) {
      setView(state.completed ? 'summary' : 'play');
      return;
    }
    setSwitchingDay(true);
    setSubmitError(null);
    setSelectedPuzzle(puzzleNumber);
  };

  const activeQuestion = state?.questions[activeIndex];
  const activeReveal = activeQuestion ? state?.reveals[activeQuestion.id] : undefined;
  const activePuzzleNumber = state?.puzzleNumber ?? null;
  const activeStartedAt =
    activeQuestion && state?.questionStarts
      ? state.questionStarts[activeQuestion.id]
      : undefined;

  // Lazily register question start on server the first time the player views an unanswered question
  useEffect(() => {
    if (
      view !== 'play' ||
      activePuzzleNumber === null ||
      !activeQuestion ||
      activeReveal ||
      activeStartedAt !== undefined
    ) {
      return;
    }

    const reqKey = `${activePuzzleNumber}:${activeQuestion.id}`;
    if (startedRequestsRef.current.has(reqKey)) return;
    startedRequestsRef.current.add(reqKey);

    let cancelled = false;
    fetch('/api/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        puzzleNumber: activePuzzleNumber,
        questionId: activeQuestion.id,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as StartQuestionResponse;
      })
      .then((payload) => {
        if (!cancelled && payload) {
          const localNow = Date.now();
          setClockOffsetMs(payload.serverNow - localNow);
          setNowMs(localNow);
          setState((prev) => {
            if (!prev || prev.puzzleNumber !== activePuzzleNumber) return prev;
            return {
              ...prev,
              questionStarts: {
                ...(prev.questionStarts ?? {}),
                [payload.questionId]: payload.startedAt,
              },
            };
          });
        }
      })
      .catch(() => {
        startedRequestsRef.current.delete(reqKey);
      });

    return () => {
      cancelled = true;
    };
  }, [activePuzzleNumber, activeQuestion, activeReveal, activeStartedAt, view]);

  // Lightweight 1-second display tick only while viewing an unanswered question
  const timerRunning =
    view === 'play' && Boolean(activeQuestion) && !activeReveal;
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const elapsedSeconds =
    activeStartedAt !== undefined
      ? Math.max(0, Math.floor((nowMs + clockOffsetMs - activeStartedAt) / 1000))
      : 0;
  const liveTimePct = Math.round(computeTimeFactor(elapsedSeconds) * 100);
  const inSoftDecay = elapsedSeconds > TIMER_GRACE_SECONDS;

  const draftKey =
    state && activeQuestion ? `${state.puzzleNumber}:${activeQuestion.id}` : '';
  const activeDraft = draftKey
    ? (draftRanges[draftKey] ?? EMPTY_DRAFT)
    : EMPTY_DRAFT;
  const activeHasInputError = draftKey ? Boolean(draftErrors[draftKey]) : false;

  const handleRangeChange = useCallback(
    (nextRange: RangeDraft, hasInputError: boolean) => {
      if (!draftKey) return;
      setDraftRanges((prev) => ({
        ...prev,
        [draftKey]: nextRange,
      }));
      setDraftErrors((prev) => ({
        ...prev,
        [draftKey]: hasInputError,
      }));
      if (!hasInputError) {
        setSubmitError(null);
      }
    },
    [draftKey]
  );

  const applyScratchpadBound = useCallback(
    (side: 'low' | 'high', rawVal: number) => {
      if (!activeQuestion || !Number.isFinite(rawVal) || rawVal <= 0) return;
      const clamped = Math.min(
        activeQuestion.sliderMax,
        Math.max(activeQuestion.sliderMin, roundToSignificantDigits(rawVal, 3))
      );

      const nextLow = side === 'low' ? clamped : activeDraft.low;
      const nextHigh = side === 'high' ? clamped : activeDraft.high;

      const hasRangeError =
        nextLow !== null &&
        nextHigh !== null &&
        (nextLow > nextHigh ||
          Math.log10(nextHigh / nextLow) > MAX_WIDTH_DECADES + 1e-9);

      handleRangeChange({ low: nextLow, high: nextHigh }, hasRangeError);
      setSliderResetVersion((v) => v + 1);
    },
    [activeDraft, activeQuestion, handleRangeChange]
  );

  const isDraftCompleteAndValid =
    activeDraft.low !== null &&
    activeDraft.high !== null &&
    activeDraft.low <= activeDraft.high &&
    Math.log10(activeDraft.high / activeDraft.low) <= MAX_WIDTH_DECADES + 1e-9;

  const canLockIn =
    Boolean(activeQuestion) &&
    isDraftCompleteAndValid &&
    !activeHasInputError &&
    !submitting &&
    !switchingDay;

  const handleLockIn = async () => {
    if (
      !state ||
      !activeQuestion ||
      activeDraft.low === null ||
      activeDraft.high === null ||
      !isDraftCompleteAndValid ||
      activeHasInputError ||
      submitting ||
      switchingDay
    ) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleNumber: state.puzzleNumber,
          questionId: activeQuestion.id,
          low: activeDraft.low,
          high: activeDraft.high,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as ApiErrorResponse | null;
        throw new Error(
          errBody?.message ?? `Submission failed (HTTP ${res.status})`
        );
      }

      const payload = (await res.json()) as SubmitEstimateResponse;
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          reveals: {
            ...prev.reveals,
            [payload.reveal.questionId]: payload.reveal,
          },
          isLate: payload.isLate,
          completed: payload.completed,
          totalScore: payload.totalScore,
          hitsCount: payload.hitsCount,
          streak: payload.streak,
          weekDays: payload.weekDays,
          calibration: payload.calibration,
          dailyStanding: payload.dailyStanding,
          shareText: payload.shareText,
        };
      });
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not submit estimate. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextStep = () => {
    if (!state) return;
    const nextUnanswered = state.questions.findIndex(
      (q, idx) => idx > activeIndex && !state.reveals[q.id]
    );
    if (nextUnanswered !== -1) {
      setActiveIndex(nextUnanswered);
      setSubmitError(null);
      return;
    }

    const anyUnanswered = state.questions.findIndex((q) => !state.reveals[q.id]);
    if (anyUnanswered !== -1) {
      setActiveIndex(anyUnanswered);
      setSubmitError(null);
      return;
    }

    setView('summary');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--fd-canvas)] text-[var(--fd-ink-muted)] flex items-center justify-center p-4">
        <p className="text-sm font-medium">Loading Fermi Daily…</p>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen bg-[var(--fd-canvas)] text-[var(--fd-ink)] flex flex-col items-center justify-center p-4 text-center gap-3">
        <p className="text-sm font-medium text-[var(--fd-miss)]">
          {loadError ?? 'Unable to load puzzle'}
        </p>
        <button
          type="button"
          onClick={handleRetryLoad}
          className="h-10 px-5 rounded-xl bg-[var(--fd-cta)] hover:bg-[var(--fd-cta-hover)] text-sm font-semibold text-[var(--fd-cta-ink)] cursor-pointer"
        >
          Try again
        </button>
      </div>
    );
  }

  const nextUnansweredExists = state.questions.some((q) => !state.reveals[q.id]);
  const answeredCount = Object.keys(state.reveals).length;
  const weekDays = state.weekDays ?? [];
  const activeWeekDay = weekDays.find(
    (d) => d.puzzleNumber === state.puzzleNumber
  );

  return (
    <div className="min-h-screen bg-[var(--fd-canvas)] text-[var(--fd-ink)] flex flex-col">
      {/* Clean Friendly Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--fd-border)] bg-[var(--fd-surface)]">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-[var(--fd-ink)] whitespace-nowrap leading-none">
              Fermi Daily{' '}
              <span
                translate="no"
                className="text-xs sm:text-sm font-semibold tabular-nums text-[var(--fd-accent-text)]"
              >
                #{state.puzzleNumber}
              </span>
            </h1>
            <span className="text-xs text-[var(--fd-ink-muted)] truncate hidden sm:inline">
              {state.dateLabel}
            </span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0 text-xs">
            <span
              translate="no"
              className="tabular-nums text-xs text-[var(--fd-ink-muted)] whitespace-nowrap mr-1"
            >
              Streak{' '}
              <strong className="text-[var(--fd-ink)]">
                {state.streak.current}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setView(state.completed ? 'summary' : 'play')}
              className={`h-9 px-2.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                view !== 'leaderboard'
                  ? 'bg-[var(--fd-inset)] text-[var(--fd-ink)] font-semibold'
                  : 'text-[var(--fd-ink-secondary)] hover:bg-[var(--fd-hover)] hover:text-[var(--fd-ink)]'
              }`}
            >
              {state.completed ? (
                'Results'
              ) : (
                <>
                  <span translate="no" className="sm:hidden">
                    {answeredCount}/{state.questions.length}
                  </span>
                  <span className="hidden sm:inline">
                    Play ({answeredCount}/{state.questions.length})
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setView('leaderboard')}
              className={`h-9 px-2.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                view === 'leaderboard'
                  ? 'bg-[var(--fd-inset)] text-[var(--fd-ink)] font-semibold'
                  : 'text-[var(--fd-ink-secondary)] hover:bg-[var(--fd-hover)] hover:text-[var(--fd-ink)]'
              }`}
            >
              <span className="sm:hidden">Ranks</span>
              <span className="hidden sm:inline">Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              title={
                theme === 'ink' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              aria-label={
                theme === 'ink' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="h-9 w-9 rounded-lg border border-[var(--fd-border)] hover:bg-[var(--fd-hover)] text-sm text-[var(--fd-ink-secondary)] hover:text-[var(--fd-ink)] flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'ink' ? '☀' : '☾'}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-4 pb-10 space-y-4">
        {/* 7-Day Weekly Streak Circle Strip (Always Visible on Play & Summary) */}
        {view !== 'leaderboard' && weekDays.length > 0 && (
          <section
            aria-label="Weekly streak and catch-up days"
            className="fd-card rounded-2xl px-3 py-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--fd-ink-muted)] px-1">
              <span className="font-medium text-[var(--fd-ink-secondary)]">
                Week progress
              </span>
              <span>● on time · ◐ catch-up</span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {weekDays.map((day) => {
                const isSelected = day.puzzleNumber === state.puzzleNumber;
                const isLocked = day.availability === 'locked';
                const statusDesc =
                  day.completion === 'live'
                    ? 'completed on time'
                    : day.completion === 'catchup'
                      ? 'completed in catch-up mode'
                      : day.availability === 'locked'
                        ? 'locked future day'
                        : day.availability === 'catchup'
                          ? 'open for catch-up'
                          : 'today live';

                return (
                  <button
                    key={day.puzzleNumber}
                    type="button"
                    disabled={isLocked || switchingDay}
                    onClick={() => handleSelectPuzzle(day.puzzleNumber)}
                    aria-label={`Day ${day.dayOfWeek}, ${statusDesc}`}
                    aria-current={isSelected ? 'date' : undefined}
                    className={`rounded-xl py-1.5 flex flex-col items-center gap-1 transition-all ${
                      isLocked
                        ? 'cursor-not-allowed opacity-55'
                        : isSelected
                          ? 'bg-[var(--fd-inset)] ring-1 ring-[var(--fd-accent)] cursor-pointer'
                          : 'hover:bg-[var(--fd-hover)] cursor-pointer'
                    }`}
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
                      className={`text-[10px] leading-none tabular-nums ${
                        isSelected
                          ? 'font-bold text-[var(--fd-ink)]'
                          : day.availability === 'live'
                            ? 'font-semibold text-[var(--fd-accent-text)]'
                            : 'font-medium text-[var(--fd-ink-muted)]'
                      }`}
                    >
                      D{day.dayOfWeek}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Clear Catch-Up Mode Banner */}
        {view !== 'leaderboard' && state.isLate && (
          <div
            className="rounded-xl px-3.5 py-2.5 text-xs leading-snug flex flex-wrap items-center justify-between gap-2 border"
            style={{
              backgroundColor: 'var(--fd-truth-tint)',
              borderColor: 'var(--fd-border)',
              color: 'var(--fd-ink)',
            }}
          >
            <span>
              <strong style={{ color: 'var(--fd-truth)' }}>
                Catch-up mode
                {activeWeekDay ? ` (Day ${activeWeekDay.dayOfWeek})` : ''}:
              </strong>{' '}
              Positive scores earn <strong>½ points</strong>, misses take{' '}
              <strong>2× penalty</strong>.
            </span>
            {state.puzzleNumber !== state.postPuzzleNumber && (
              <button
                type="button"
                onClick={() => handleSelectPuzzle(state.postPuzzleNumber)}
                className="font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
                style={{ color: 'var(--fd-truth)' }}
              >
                Back to today
              </button>
            )}
          </div>
        )}

        {view === 'leaderboard' ? (
          <LeaderboardView
            puzzleNumber={state.puzzleNumber}
            onBack={() => setView(state.completed ? 'summary' : 'play')}
          />
        ) : view === 'summary' && state.completed ? (
          <DaySummary
            state={state}
            onInspectQuestion={(idx) => {
              setActiveIndex(idx);
              setView('play');
            }}
            onSelectPuzzle={handleSelectPuzzle}
            onOpenLeaderboard={() => setView('leaderboard')}
          />
        ) : activeQuestion ? (
          <div
            className={`space-y-4 transition-opacity ${
              switchingDay ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            {/* Mobile-Safe 7-Question Switcher */}
            <div className="flex items-center gap-2">
              <div className="grid grid-cols-7 gap-1 flex-1 rounded-xl bg-[var(--fd-inset)] p-1">
                {state.questions.map((q, idx) => {
                  const rev = state.reveals[q.id];
                  const isCurrent = idx === activeIndex;
                  const dotColor = rev
                    ? rev.breakdown.hit
                      ? 'var(--fd-hit)'
                      : rev.breakdown.score > 0
                        ? 'var(--fd-truth)'
                        : 'var(--fd-miss)'
                    : null;

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        setSubmitError(null);
                      }}
                      aria-label={`Question ${idx + 1}${rev ? `, answered` : ''}`}
                      className={`h-10 rounded-lg text-xs font-semibold tabular-nums flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-[var(--fd-surface)] text-[var(--fd-ink)] shadow-xs'
                          : 'text-[var(--fd-ink-muted)] hover:text-[var(--fd-ink)]'
                      }`}
                    >
                      <span translate="no">
                        <span className="sm:hidden">{idx + 1}</span>
                        <span className="hidden sm:inline">Q{idx + 1}</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor: dotColor ?? 'transparent',
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              {state.completed && (
                <button
                  type="button"
                  onClick={() => setView('summary')}
                  className="h-12 px-3 rounded-xl border border-[var(--fd-border)] bg-[var(--fd-surface)] hover:bg-[var(--fd-hover)] text-xs font-semibold text-[var(--fd-accent-text)] shrink-0 transition-colors cursor-pointer"
                >
                  Results →
                </button>
              )}
            </div>

            {/* Clean Question Prompt */}
            <section key={`${state.puzzleNumber}-${activeQuestion.id}`} className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-medium text-[var(--fd-ink-muted)] whitespace-nowrap">
                    Question {activeQuestion.index} of {state.questions.length}
                  </span>
                  {!activeReveal && (
                    <span
                      translate="no"
                      title="0–30s: normal score. 30–90s: positive scores taper to 50%, miss penalties scale up to 2×."
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap transition-colors"
                      style={{
                        backgroundColor: inSoftDecay
                          ? 'var(--fd-truth-tint)'
                          : 'var(--fd-inset)',
                        color: inSoftDecay
                          ? 'var(--fd-truth)'
                          : 'var(--fd-ink-secondary)',
                      }}
                    >
                      {formatTimerClock(elapsedSeconds)} · {liveTimePct}%
                    </span>
                  )}
                </div>
                {!activeReveal && (
                  <button
                    type="button"
                    onClick={() => setScratchpadOpen((o) => !o)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                      scratchpadOpen
                        ? 'bg-[var(--fd-accent-tint)] text-[var(--fd-accent-text)] font-semibold'
                        : 'bg-[var(--fd-inset)] text-[var(--fd-ink-secondary)] hover:text-[var(--fd-ink)]'
                    }`}
                  >
                    {scratchpadOpen ? 'Hide calculator' : 'Calculator'}
                  </button>
                )}
              </div>

              <h2 className="font-display text-[21px] sm:text-[24px] font-bold leading-snug text-[var(--fd-ink)]">
                {activeQuestion.prompt}
              </h2>
            </section>

            {/* Interactive Stage: Slider vs Reveal */}
            {activeReveal ? (
              <div className="space-y-4">
                <RevealHistogram
                  key={`${state.puzzleNumber}-${activeQuestion.id}`}
                  question={activeQuestion}
                  reveal={activeReveal}
                />

                <button
                  type="button"
                  onClick={handleNextStep}
                  className="w-full h-12 rounded-xl bg-[var(--fd-cta)] hover:bg-[var(--fd-cta-hover)] active:scale-[0.99] text-[var(--fd-cta-ink)] font-semibold text-sm transition cursor-pointer"
                >
                  {nextUnansweredExists
                    ? 'Next question →'
                    : 'See day results →'}
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {scratchpadOpen && (
                  <Scratchpad
                    disabled={submitting}
                    onApplyLow={(val) => applyScratchpadBound('low', val)}
                    onApplyHigh={(val) => applyScratchpadBound('high', val)}
                  />
                )}

                <LogRangeSlider
                  key={`${state.puzzleNumber}-${activeQuestion.id}-${sliderResetVersion}`}
                  sliderMin={activeQuestion.sliderMin}
                  sliderMax={activeQuestion.sliderMax}
                  unit={activeQuestion.unit}
                  range={activeDraft}
                  disabled={submitting}
                  onChange={handleRangeChange}
                />

                {submitError && (
                  <p className="text-xs font-medium text-[var(--fd-miss)] bg-[var(--fd-miss-tint)] rounded-xl px-3.5 py-2.5">
                    {submitError}
                  </p>
                )}

                <div className="space-y-2 pt-0.5">
                  <button
                    type="button"
                    disabled={!canLockIn}
                    onClick={() => {
                      void handleLockIn();
                    }}
                    className="w-full h-12 rounded-xl bg-[var(--fd-cta)] hover:bg-[var(--fd-cta-hover)] active:scale-[0.99] disabled:opacity-35 disabled:cursor-not-allowed text-[var(--fd-cta-ink)] font-semibold text-sm transition cursor-pointer"
                  >
                    {submitting
                      ? 'Checking your guess…'
                      : activeDraft.low === null && activeDraft.high === null
                        ? 'Place your range to lock in'
                        : activeDraft.high === null
                          ? 'Set a maximum to lock in'
                          : activeDraft.low === null
                            ? 'Set a minimum to lock in'
                            : state.isLate
                              ? 'Lock in catch-up answer'
                              : 'Lock in answer'}
                  </button>
                  <p className="text-xs text-center text-[var(--fd-ink-muted)]">
                    Community guesses unlock right after you lock in.
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
