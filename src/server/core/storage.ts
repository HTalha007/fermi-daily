import { context, redis } from '@devvit/web/server';
import {
  QUESTIONS_PER_DAY,
  TOTAL_BANK_DAYS,
  getQuestionById,
  getQuestionsForDay,
  normalizeBankDay,
} from '../../shared/questions';
import {
  HISTOGRAM_BINS,
  buildShareText,
  computeCalibrationProfile,
  computeHistogramBin,
  computeStreakFromCompletedDays,
  estimateHistogramMedian,
  scoreEstimate,
} from '../../shared/scoring';
import type {
  CalibrationProfile,
  CommunityStats,
  DailyStanding,
  DayAvailability,
  DayCompletionStatus,
  LeaderboardEntry,
  LeaderboardPeriod,
  LeaderboardResponse,
  QuestionDefinition,
  QuestionReveal,
  ScoreResult,
  StreakInfo,
  WeekDaySummary,
} from '../../shared/types';

export type PostMeta = {
  dayIndex: number;
  puzzleNumber: number;
  dateLabel: string;
};

type StoredSubmission = {
  questionId: string;
  low: number;
  high: number;
  breakdown: ScoreResult;
  priorCount: number;
  priorHits: number;
  submittedAt: number;
};

const KEYS = {
  postMeta: (postId: string) => `fd:post:${postId}:meta`,
  puzzleCounter: 'fd:meta:puzzleCounter',
  schedDate: (utcDate: string) => `fd:sched:date:${utcDate}`,
  qStats: (puzzleNumber: number, qId: string) =>
    `fd:q:${puzzleNumber}:${qId}:stats`,
  qHist: (puzzleNumber: number, qId: string) =>
    `fd:q:${puzzleNumber}:${qId}:hist`,
  userPuzzle: (userId: string, puzzleNumber: number) =>
    `fd:u:${userId}:p:${puzzleNumber}`,
  userStarts: (userId: string, puzzleNumber: number) =>
    `fd:u:${userId}:p:${puzzleNumber}:starts`,
  userDayModes: (userId: string) => `fd:u:${userId}:daymode`,
  submitLocks: 'fd:locks:submit',
  userStreak: (userId: string) => `fd:u:${userId}:streak`,
  userCalibration: (userId: string) => `fd:u:${userId}:cal`,
  lbDay: (puzzleNumber: number) => `fd:lb:day:${puzzleNumber}`,
  lbMonth: (yearMonth: string) => `fd:lb:month:${yearMonth}`,
  lbAll: 'fd:lb:all',
  usernames: 'fd:users:names',
};

export function getUtcDateLabel(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getUtcYearMonth(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

export function getWeekWindow(postPuzzleNumber: number): {
  dayOfWeek: number;
  weekStart: number;
  weekEnd: number;
} {
  const safe = Math.max(1, Math.floor(postPuzzleNumber));
  const dayOfWeek = ((safe - 1) % TOTAL_BANK_DAYS) + 1;
  const weekStart = safe - (dayOfWeek - 1);
  return {
    dayOfWeek,
    weekStart,
    weekEnd: weekStart + TOTAL_BANK_DAYS - 1,
  };
}

export async function getLatestPublishedPuzzleNumber(): Promise<number> {
  const raw = await redis.get(KEYS.puzzleCounter);
  if (!raw) return 0;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function resolveTargetPuzzleForPost(
  postMeta: PostMeta,
  requestedPuzzle?: number
): { targetPuzzleNumber: number; targetDayIndex: number } {
  const { weekStart } = getWeekWindow(postMeta.puzzleNumber);
  const targetPuzzleNumber =
    requestedPuzzle !== undefined ? requestedPuzzle : postMeta.puzzleNumber;

  if (
    !Number.isInteger(targetPuzzleNumber) ||
    targetPuzzleNumber < weekStart ||
    targetPuzzleNumber > postMeta.puzzleNumber
  ) {
    throw new RangeError(
      `Puzzle #${String(targetPuzzleNumber)} is not open in this week's window (#${weekStart}–#${postMeta.puzzleNumber}).`
    );
  }

  const delta = targetPuzzleNumber - postMeta.puzzleNumber;
  const targetDayIndex = normalizeBankDay(postMeta.dayIndex + delta);
  return { targetPuzzleNumber, targetDayIndex };
}

export async function savePostMeta(
  postId: string,
  meta: PostMeta
): Promise<void> {
  await redis.set(KEYS.postMeta(postId), JSON.stringify(meta));
}

export async function resolvePostMeta(postId: string): Promise<PostMeta> {
  const pd = context.postData as Record<string, unknown> | undefined;
  if (
    pd &&
    typeof pd.dayIndex === 'number' &&
    typeof pd.puzzleNumber === 'number'
  ) {
    return {
      dayIndex: normalizeBankDay(pd.dayIndex),
      puzzleNumber: Math.max(1, Math.floor(pd.puzzleNumber)),
      dateLabel:
        typeof pd.dateLabel === 'string' && pd.dateLabel.length > 0
          ? pd.dateLabel
          : getUtcDateLabel(),
    };
  }

  const raw = await redis.get(KEYS.postMeta(postId));
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<PostMeta>;
      if (
        typeof parsed.dayIndex === 'number' &&
        typeof parsed.puzzleNumber === 'number'
      ) {
        return {
          dayIndex: normalizeBankDay(parsed.dayIndex),
          puzzleNumber: Math.max(1, Math.floor(parsed.puzzleNumber)),
          dateLabel:
            typeof parsed.dateLabel === 'string'
              ? parsed.dateLabel
              : getUtcDateLabel(),
        };
      }
    } catch {
      // Ignore malformed JSON and fall through to default
    }
  }

  return {
    dayIndex: 1,
    puzzleNumber: 1,
    dateLabel: getUtcDateLabel(),
  };
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export async function allocateNextPuzzleNumber(): Promise<number> {
  return await redis.incrBy(KEYS.puzzleCounter, 1);
}

export async function syncPuzzleCounterAtLeast(
  puzzleNumber: number
): Promise<void> {
  const target = Math.max(1, Math.floor(puzzleNumber));
  const raw = await redis.get(KEYS.puzzleCounter);
  const current = raw ? parseInt(raw, 10) || 0 : 0;
  if (current < target) {
    await redis.set(KEYS.puzzleCounter, String(target));
  }
}

export async function claimDailyScheduleSlot(
  utcDate: string
): Promise<boolean> {
  const res = await redis.set(KEYS.schedDate(utcDate), 'pending', {
    nx: true,
    expiration: new Date(Date.now() + 36 * 60 * 60 * 1000),
  });
  return res === 'OK';
}

export async function recordDailySchedulePost(
  utcDate: string,
  postId: string
): Promise<void> {
  await redis.set(KEYS.schedDate(utcDate), postId);
}

export async function cacheUsername(
  userId: string,
  username: string
): Promise<void> {
  if (!userId || !username) return;
  await redis.hSet(KEYS.usernames, { [userId]: username });
}

export async function recordQuestionStart(params: {
  userId: string;
  puzzleNumber: number;
  questionId: string;
}): Promise<{ startedAt: number; serverNow: number }> {
  const { userId, puzzleNumber, questionId } = params;
  const key = KEYS.userStarts(userId, puzzleNumber);
  const now = Date.now();

  await Promise.all([
    redis.hSetNX(key, questionId, String(now)),
    redis.hSetNX(key, '__openedAt', String(now)),
  ]);

  const raw = await redis.hGet(key, questionId);
  const parsed = raw ? parseInt(raw, 10) : now;
  const startedAt = Number.isFinite(parsed) && parsed > 0 ? parsed : now;
  return { startedAt, serverNow: Date.now() };
}

export async function getQuestionStarts(
  userId: string | undefined,
  puzzleNumber: number
): Promise<Record<string, number>> {
  if (!userId) return {};
  const raw = await redis.hGetAll(KEYS.userStarts(userId, puzzleNumber));
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === '__openedAt') continue;
    const ts = parseInt(v, 10);
    if (Number.isFinite(ts) && ts > 0) {
      out[k] = ts;
    }
  }
  return out;
}

async function getUserDayModes(
  userId: string | undefined
): Promise<Record<number, 'live' | 'catchup'>> {
  if (!userId) return {};
  const raw = await redis.hGetAll(KEYS.userDayModes(userId));
  const result: Record<number, 'live' | 'catchup'> = {};
  for (const [k, v] of Object.entries(raw)) {
    const pNum = parseInt(k, 10);
    if (Number.isInteger(pNum) && pNum >= 1 && (v === 'live' || v === 'catchup')) {
      result[pNum] = v;
    }
  }
  return result;
}

export async function getUserStreak(
  userId: string | undefined,
  referencePuzzleNumber?: number
): Promise<StreakInfo> {
  if (!userId) {
    return { current: 0, best: 0, lastDay: null, completedDays: 0 };
  }

  const dayModes = await getUserDayModes(userId);
  const completedNumbers = Object.keys(dayModes).map((k) => parseInt(k, 10));
  if (completedNumbers.length > 0) {
    return computeStreakFromCompletedDays(
      completedNumbers,
      referencePuzzleNumber
    );
  }

  // Fallback for legacy records written before daymode hash existed
  const hash = await redis.hGetAll(KEYS.userStreak(userId));
  const current = parseInt(hash.current ?? '0', 10) || 0;
  const best = parseInt(hash.best ?? '0', 10) || 0;
  const lastDay = hash.lastPuzzle ? parseInt(hash.lastPuzzle, 10) : null;
  const completedDays = parseInt(hash.completedDays ?? '0', 10) || 0;
  return {
    current,
    best,
    lastDay: Number.isFinite(lastDay) ? lastDay : null,
    completedDays,
  };
}

export async function getWeekDaysSummary(params: {
  userId: string | undefined;
  postPuzzleNumber: number;
  postDayIndex: number;
  latestCounter: number;
}): Promise<WeekDaySummary[]> {
  const { userId, postPuzzleNumber, postDayIndex, latestCounter } = params;
  const { weekStart } = getWeekWindow(postPuzzleNumber);
  const dayModes = await getUserDayModes(userId);

  const days = Array.from({ length: TOTAL_BANK_DAYS }, (_, idx) => {
    const dayOfWeek = idx + 1;
    const puzzleNumber = weekStart + idx;
    const availability: DayAvailability =
      puzzleNumber > postPuzzleNumber
        ? 'locked'
        : puzzleNumber < postPuzzleNumber ||
            (latestCounter > 0 && puzzleNumber < latestCounter)
          ? 'catchup'
          : 'live';
    const dayIndex = normalizeBankDay(
      postDayIndex + (puzzleNumber - postPuzzleNumber)
    );
    return { dayOfWeek, puzzleNumber, availability, dayIndex };
  });

  return await Promise.all(
    days.map(async (d) => {
      const questions = getQuestionsForDay(d.dayIndex);
      const totalQuestions = questions.length || QUESTIONS_PER_DAY;
      if (!userId || d.availability === 'locked') {
        return {
          dayOfWeek: d.dayOfWeek,
          puzzleNumber: d.puzzleNumber,
          availability: d.availability,
          completion: 'empty' as DayCompletionStatus,
          answeredCount: 0,
          totalQuestions,
          totalScore: 0,
        };
      }

      const userHash = await redis.hGetAll(
        KEYS.userPuzzle(userId, d.puzzleNumber)
      );
      let answeredCount = 0;
      let totalScore = 0;
      let anyLate = false;
      for (const q of questions) {
        const raw = userHash[q.id];
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as StoredSubmission;
          answeredCount += 1;
          totalScore += parsed.breakdown.score;
          if (parsed.breakdown.isLate) anyLate = true;
        } catch {
          // Ignore malformed entry
        }
      }

      let completion: DayCompletionStatus = dayModes[d.puzzleNumber] ?? 'empty';
      if (completion === 'empty' && answeredCount >= totalQuestions) {
        completion = anyLate ? 'catchup' : 'live';
      }

      return {
        dayOfWeek: d.dayOfWeek,
        puzzleNumber: d.puzzleNumber,
        availability: d.availability,
        completion,
        answeredCount,
        totalQuestions,
        totalScore,
      };
    })
  );
}

export async function getUserCalibration(
  userId: string | undefined
): Promise<CalibrationProfile> {
  if (!userId) {
    return computeCalibrationProfile({
      totalAnswered: 0,
      totalHits: 0,
      sumWidth: 0,
      sumSignedBias: 0,
    });
  }
  const hash = await redis.hGetAll(KEYS.userCalibration(userId));
  return computeCalibrationProfile({
    totalAnswered: parseInt(hash.answered ?? '0', 10) || 0,
    totalHits: parseInt(hash.hits ?? '0', 10) || 0,
    sumWidth: Number(hash.sumWidth ?? '0') || 0,
    sumSignedBias: Number(hash.sumSignedBias ?? '0') || 0,
  });
}

async function recordUserCalibration(
  userId: string,
  entry: { hit: boolean; widthDecades: number; signedBias: number }
): Promise<CalibrationProfile> {
  const key = KEYS.userCalibration(userId);
  const prev = await redis.hGetAll(key);
  const totalAnswered = (parseInt(prev.answered ?? '0', 10) || 0) + 1;
  const totalHits = (parseInt(prev.hits ?? '0', 10) || 0) + (entry.hit ? 1 : 0);
  const sumWidth = (Number(prev.sumWidth ?? '0') || 0) + entry.widthDecades;
  const sumSignedBias =
    (Number(prev.sumSignedBias ?? '0') || 0) + entry.signedBias;

  await redis.hSet(key, {
    answered: String(totalAnswered),
    hits: String(totalHits),
    sumWidth: sumWidth.toFixed(6),
    sumSignedBias: sumSignedBias.toFixed(6),
  });

  return computeCalibrationProfile({
    totalAnswered,
    totalHits,
    sumWidth,
    sumSignedBias,
  });
}

async function getDailyStanding(
  puzzleNumber: number,
  userId: string | undefined
): Promise<DailyStanding | null> {
  if (!userId) return null;
  const key = KEYS.lbDay(puzzleNumber);
  const [ascRank, totalPlayers] = await Promise.all([
    redis.zRank(key, userId),
    redis.zCard(key),
  ]);
  if (ascRank === undefined || totalPlayers <= 0) return null;
  const rank = Math.max(1, totalPlayers - ascRank);
  const topPercent = Math.max(
    1,
    Math.min(100, Math.round((rank / totalPlayers) * 100))
  );
  return { rank, totalPlayers, topPercent };
}

async function readCommunitySnapshot(
  puzzleNumber: number,
  question: QuestionDefinition
): Promise<{
  totalCount: number;
  totalHits: number;
  histogramBins: number[];
  medianEstimate: number | null;
}> {
  const [statsHash, histHash] = await Promise.all([
    redis.hGetAll(KEYS.qStats(puzzleNumber, question.id)),
    redis.hGetAll(KEYS.qHist(puzzleNumber, question.id)),
  ]);

  const totalCount = Math.max(0, parseInt(statsHash.n ?? '0', 10) || 0);
  const totalHits = Math.max(0, parseInt(statsHash.hits ?? '0', 10) || 0);

  const histogramBins = new Array<number>(HISTOGRAM_BINS).fill(0);
  for (let i = 0; i < HISTOGRAM_BINS; i++) {
    const raw = histHash[String(i)];
    if (raw) {
      histogramBins[i] = Math.max(0, parseInt(raw, 10) || 0);
    }
  }

  const medianEstimate = estimateHistogramMedian(
    histogramBins,
    question.sliderMin,
    question.sliderMax
  );

  return { totalCount, totalHits, histogramBins, medianEstimate };
}

function hydrateReveal(
  question: QuestionDefinition,
  stored: StoredSubmission,
  liveCommunity: {
    totalCount: number;
    totalHits: number;
    histogramBins: number[];
    medianEstimate: number | null;
  }
): QuestionReveal {
  const community: CommunityStats = {
    priorCount: stored.priorCount,
    priorHits: stored.priorHits,
    totalCount: liveCommunity.totalCount,
    totalHits: liveCommunity.totalHits,
    histogramBins: liveCommunity.histogramBins,
    medianEstimate: liveCommunity.medianEstimate,
  };

  const normalizedBreakdown: ScoreResult = {
    ...stored.breakdown,
    rawScore: stored.breakdown.rawScore ?? stored.breakdown.score,
    elapsedSeconds: stored.breakdown.elapsedSeconds ?? 0,
    timeFactor: stored.breakdown.timeFactor ?? 1,
    isLate: Boolean(stored.breakdown.isLate),
  };

  return {
    questionId: question.id,
    low: stored.low,
    high: stored.high,
    truth: question.truth,
    truthDisplay: question.truthDisplay,
    source: question.source,
    fermiHint: question.fermiHint,
    breakdown: normalizedBreakdown,
    community,
    submittedAt: stored.submittedAt,
  };
}

export async function getUserPuzzleSummary(params: {
  userId: string | undefined;
  dayIndex: number;
  puzzleNumber: number;
  postPuzzleNumber: number;
  postDayIndex: number;
  isLate: boolean;
  latestCounter: number;
}): Promise<{
  reveals: Record<string, QuestionReveal>;
  completed: boolean;
  totalScore: number;
  hitsCount: number;
  streak: StreakInfo;
  weekDays: WeekDaySummary[];
  calibration: CalibrationProfile;
  dailyStanding: DailyStanding | null;
  shareText: string;
}> {
  const {
    userId,
    dayIndex,
    puzzleNumber,
    postPuzzleNumber,
    postDayIndex,
    isLate,
    latestCounter,
  } = params;
  const questions = getQuestionsForDay(dayIndex);
  const referencePuzzle = Math.max(postPuzzleNumber, latestCounter);

  const weekDays = await getWeekDaysSummary({
    userId,
    postPuzzleNumber,
    postDayIndex,
    latestCounter,
  });

  if (!userId) {
    return {
      reveals: {},
      completed: false,
      totalScore: 0,
      hitsCount: 0,
      streak: { current: 0, best: 0, lastDay: null, completedDays: 0 },
      weekDays,
      calibration: computeCalibrationProfile({
        totalAnswered: 0,
        totalHits: 0,
        sumWidth: 0,
        sumSignedBias: 0,
      }),
      dailyStanding: null,
      shareText: '',
    };
  }

  const [userHash, streak, calibration] = await Promise.all([
    redis.hGetAll(KEYS.userPuzzle(userId, puzzleNumber)),
    getUserStreak(userId, referencePuzzle),
    getUserCalibration(userId),
  ]);

  const reveals: Record<string, QuestionReveal> = {};
  const orderedReveals: QuestionReveal[] = [];
  let totalScore = 0;
  let hitsCount = 0;
  let anyLateSubmission = false;

  await Promise.all(
    questions.map(async (q) => {
      const raw = userHash[q.id];
      if (!raw) return;
      try {
        const stored = JSON.parse(raw) as StoredSubmission;
        const live = await readCommunitySnapshot(puzzleNumber, q);
        reveals[q.id] = hydrateReveal(q, stored, live);
      } catch {
        // Ignore corrupted entry
      }
    })
  );

  for (const q of questions) {
    const rev = reveals[q.id];
    if (rev) {
      orderedReveals.push(rev);
      totalScore += rev.breakdown.score;
      if (rev.breakdown.hit) hitsCount += 1;
      if (rev.breakdown.isLate) anyLateSubmission = true;
    }
  }

  const completed = orderedReveals.length === questions.length;
  const dailyStanding = completed
    ? await getDailyStanding(puzzleNumber, userId)
    : null;

  const shareText = completed
    ? buildShareText({
        puzzleNumber,
        totalScore,
        hitsCount,
        totalQuestions: questions.length,
        streakCurrent: streak.current,
        orderedReveals,
        dailyStanding,
        isLate: anyLateSubmission || isLate,
      })
    : '';

  return {
    reveals,
    completed,
    totalScore,
    hitsCount,
    streak,
    weekDays,
    calibration,
    dailyStanding,
    shareText,
  };
}

export async function submitUserEstimate(params: {
  userId: string;
  username: string;
  dayIndex: number;
  puzzleNumber: number;
  postPuzzleNumber: number;
  postDayIndex: number;
  isLate: boolean;
  latestCounter: number;
  questionId: string;
  low: number;
  high: number;
}): Promise<{
  reveal: QuestionReveal;
  isLate: boolean;
  completed: boolean;
  totalScore: number;
  hitsCount: number;
  streak: StreakInfo;
  weekDays: WeekDaySummary[];
  calibration: CalibrationProfile;
  dailyStanding: DailyStanding | null;
  shareText: string;
  alreadySubmitted: boolean;
}> {
  const {
    userId,
    username,
    dayIndex,
    puzzleNumber,
    postPuzzleNumber,
    postDayIndex,
    isLate,
    latestCounter,
    questionId,
    low,
    high,
  } = params;

  const question = getQuestionById(dayIndex, questionId);
  if (!question) {
    throw new Error(`Unknown question "${questionId}" for day ${dayIndex}`);
  }

  if (
    !Number.isFinite(low) ||
    !Number.isFinite(high) ||
    low < question.sliderMin * 0.999 ||
    high > question.sliderMax * 1.001 ||
    low > high
  ) {
    throw new RangeError('Submitted range is outside valid slider bounds');
  }

  const userPuzzleKey = KEYS.userPuzzle(userId, puzzleNumber);
  const lockField = `${userId}:${puzzleNumber}:${questionId}`;
  const referencePuzzle = Math.max(postPuzzleNumber, latestCounter);

  const existingRaw = await redis.hGet(userPuzzleKey, questionId);
  if (existingRaw) {
    const summary = await getUserPuzzleSummary({
      userId,
      dayIndex,
      puzzleNumber,
      postPuzzleNumber,
      postDayIndex,
      isLate,
      latestCounter,
    });
    const existingReveal = summary.reveals[questionId];
    if (existingReveal) {
      return {
        reveal: existingReveal,
        isLate,
        completed: summary.completed,
        totalScore: summary.totalScore,
        hitsCount: summary.hitsCount,
        streak: summary.streak,
        weekDays: summary.weekDays,
        calibration: summary.calibration,
        dailyStanding: summary.dailyStanding,
        shareText: summary.shareText,
        alreadySubmitted: true,
      };
    }
  }

  const lockAcquired = await redis.hSetNX(KEYS.submitLocks, lockField, '1');
  if (lockAcquired === 0) {
    const summary = await getUserPuzzleSummary({
      userId,
      dayIndex,
      puzzleNumber,
      postPuzzleNumber,
      postDayIndex,
      isLate,
      latestCounter,
    });
    const existingReveal = summary.reveals[questionId];
    if (existingReveal) {
      return {
        reveal: existingReveal,
        isLate,
        completed: summary.completed,
        totalScore: summary.totalScore,
        hitsCount: summary.hitsCount,
        streak: summary.streak,
        weekDays: summary.weekDays,
        calibration: summary.calibration,
        dailyStanding: summary.dailyStanding,
        shareText: summary.shareText,
        alreadySubmitted: true,
      };
    }
    throw new ConflictError(
      'Submission already in progress. Please retry in a moment.'
    );
  }

  try {
    const statsKey = KEYS.qStats(puzzleNumber, questionId);
    const [prevStatsHash, startsHash] = await Promise.all([
      redis.hGetAll(statsKey),
      redis.hGetAll(KEYS.userStarts(userId, puzzleNumber)),
    ]);
    const prevCount = Math.max(0, parseInt(prevStatsHash.n ?? '0', 10) || 0);
    const prevHits = Math.min(
      prevCount,
      Math.max(0, parseInt(prevStatsHash.hits ?? '0', 10) || 0)
    );

    const rawStart = startsHash[questionId] ?? startsHash.__openedAt;
    const parsedStart = rawStart ? parseInt(rawStart, 10) : 0;
    const submittedAt = Date.now();
    const elapsedSeconds =
      Number.isFinite(parsedStart) && parsedStart > 0
        ? Math.max(0, Math.floor((submittedAt - parsedStart) / 1000))
        : 0;

    const breakdown = scoreEstimate({
      low,
      high,
      truth: question.truth,
      prevCount,
      prevHits,
      isLate,
      elapsedSeconds,
    });

    const stored: StoredSubmission = {
      questionId,
      low,
      high,
      breakdown,
      priorCount: prevCount,
      priorHits: prevHits,
      submittedAt,
    };

    const binIndex = computeHistogramBin(
      low,
      high,
      question.sliderMin,
      question.sliderMax,
      HISTOGRAM_BINS
    );

    const writes: Promise<unknown>[] = [
      redis.hSet(userPuzzleKey, { [questionId]: JSON.stringify(stored) }),
      redis.hIncrBy(statsKey, 'n', 1),
      redis.hIncrBy(
        KEYS.qHist(puzzleNumber, questionId),
        String(binIndex),
        1
      ),
      cacheUsername(userId, username),
    ];
    if (breakdown.hit) {
      writes.push(redis.hIncrBy(statsKey, 'hits', 1));
    }
    const midLog = (Math.log10(low) + Math.log10(high)) / 2;
    const signedBias = midLog - Math.log10(question.truth);
    const [, calibration] = await Promise.all([
      Promise.all(writes),
      recordUserCalibration(userId, {
        hit: breakdown.hit,
        widthDecades: breakdown.widthDecades,
        signedBias,
      }),
    ]);

    const questions = getQuestionsForDay(dayIndex);
    const updatedHash = await redis.hGetAll(userPuzzleKey);
    const allStored: StoredSubmission[] = [];
    for (const q of questions) {
      const raw = updatedHash[q.id];
      if (raw) {
        try {
          allStored.push(JSON.parse(raw) as StoredSubmission);
        } catch {
          // ignore
        }
      }
    }

    const completed = allStored.length === questions.length;
    const totalScore = allStored.reduce((sum, s) => sum + s.breakdown.score, 0);
    const hitsCount = allStored.filter((s) => s.breakdown.hit).length;
    const anyLateSubmission = allStored.some((s) => Boolean(s.breakdown.isLate));

    if (completed) {
      const newlyCompleted = await redis.hSetNX(
        userPuzzleKey,
        'completed',
        '1'
      );
      if (newlyCompleted === 1) {
        const monthKey = KEYS.lbMonth(getUtcYearMonth());
        const completionMode: 'live' | 'catchup' =
          anyLateSubmission || isLate ? 'catchup' : 'live';
        await Promise.all([
          redis.zAdd(KEYS.lbDay(puzzleNumber), {
            member: userId,
            score: totalScore,
          }),
          redis.zIncrBy(monthKey, userId, totalScore),
          redis.zIncrBy(KEYS.lbAll, userId, totalScore),
          redis.hSet(KEYS.userDayModes(userId), {
            [String(puzzleNumber)]: completionMode,
          }),
        ]);
      }
    }

    const [liveCommunity, dailyStanding, streak, weekDays] = await Promise.all([
      readCommunitySnapshot(puzzleNumber, question),
      completed
        ? getDailyStanding(puzzleNumber, userId)
        : Promise.resolve(null),
      getUserStreak(userId, referencePuzzle),
      getWeekDaysSummary({
        userId,
        postPuzzleNumber,
        postDayIndex,
        latestCounter,
      }),
    ]);
    const reveal = hydrateReveal(question, stored, liveCommunity);

    const orderedReveals: QuestionReveal[] = [];
    if (completed) {
      for (const q of questions) {
        const s = allStored.find((item) => item.questionId === q.id);
        if (s) {
          orderedReveals.push(
            q.id === question.id
              ? reveal
              : hydrateReveal(q, s, {
                  totalCount: s.priorCount + 1,
                  totalHits: s.priorHits + (s.breakdown.hit ? 1 : 0),
                  histogramBins: [],
                  medianEstimate: null,
                })
          );
        }
      }
    }

    const shareText = completed
      ? buildShareText({
          puzzleNumber,
          totalScore,
          hitsCount,
          totalQuestions: questions.length,
          streakCurrent: streak.current,
          orderedReveals,
          dailyStanding,
          isLate: anyLateSubmission || isLate,
        })
      : '';

    return {
      reveal,
      isLate,
      completed,
      totalScore,
      hitsCount,
      streak,
      weekDays,
      calibration,
      dailyStanding,
      shareText,
      alreadySubmitted: false,
    };
  } catch (err) {
    const saved = await redis.hGet(userPuzzleKey, questionId);
    if (!saved) {
      await redis.hDel(KEYS.submitLocks, [lockField]);
    }
    throw err;
  }
}

export async function getLeaderboard(params: {
  period: LeaderboardPeriod;
  puzzleNumber: number;
  subredditName: string;
  currentUserId: string | undefined;
}): Promise<LeaderboardResponse> {
  const { period, puzzleNumber, subredditName, currentUserId } = params;
  const yearMonth = getUtcYearMonth();

  const key =
    period === 'day'
      ? KEYS.lbDay(puzzleNumber)
      : period === 'month'
        ? KEYS.lbMonth(yearMonth)
        : KEYS.lbAll;

  const periodLabel =
    period === 'day'
      ? `Daily #${puzzleNumber}`
      : period === 'month'
        ? yearMonth
        : 'All-Time';

  const [topRaw, totalPlayers] = await Promise.all([
    redis.zRange(key, 0, 24, { by: 'rank', reverse: true }),
    redis.zCard(key),
  ]);

  const memberIds = topRaw.map((item) => item.member);
  if (currentUserId && !memberIds.includes(currentUserId)) {
    memberIds.push(currentUserId);
  }

  const usernameMap: Record<string, string> = {};
  if (memberIds.length > 0) {
    const names = await redis.hMGet(KEYS.usernames, memberIds);
    memberIds.forEach((id, idx) => {
      const name = names[idx];
      if (name) usernameMap[id] = name;
    });
  }

  const entries: LeaderboardEntry[] = topRaw.map((item, idx) => ({
    rank: idx + 1,
    userId: item.member,
    username: usernameMap[item.member] ?? 'redditor',
    score: Math.round(item.score),
    isCurrentUser: Boolean(currentUserId && item.member === currentUserId),
  }));

  let currentUser: LeaderboardEntry | null =
    entries.find((e) => e.isCurrentUser) ?? null;

  if (!currentUser && currentUserId && totalPlayers > 0) {
    const [ascRank, score] = await Promise.all([
      redis.zRank(key, currentUserId),
      redis.zScore(key, currentUserId),
    ]);
    if (ascRank !== undefined && score !== undefined) {
      currentUser = {
        rank: Math.max(1, totalPlayers - ascRank),
        userId: currentUserId,
        username: usernameMap[currentUserId] ?? 'you',
        score: Math.round(score),
        isCurrentUser: true,
      };
    }
  }

  return {
    period,
    scopeLabel: `r/${subredditName}`,
    periodLabel,
    entries,
    currentUser,
    totalPlayers,
  };
}
