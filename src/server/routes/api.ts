import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  getQuestionById,
  getQuestionsForDay,
  toPublicQuestion,
} from '../../shared/questions';
import type {
  ApiErrorResponse,
  GameStateResponse,
  LeaderboardPeriod,
  StartQuestionRequest,
  StartQuestionResponse,
  SubmitEstimateRequest,
  SubmitEstimateResponse,
} from '../../shared/types';
import {
  ConflictError,
  cacheUsername,
  getLatestPublishedPuzzleNumber,
  getLeaderboard,
  getQuestionStarts,
  getUserPuzzleSummary,
  recordQuestionStart,
  resolvePostMeta,
  resolveTargetPuzzleForPost,
  submitUserEstimate,
} from '../core/storage';

export const api = new Hono();

api.get('/state', async (c) => {
  const { postId, userId, subredditName } = context;

  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is missing from Devvit context' },
      400
    );
  }

  const rawPuzzleParam = c.req.query('puzzle');
  const requestedPuzzle =
    rawPuzzleParam !== undefined && rawPuzzleParam !== ''
      ? Number(rawPuzzleParam)
      : undefined;
  const mode = c.req.query('mode');

  try {
    const [meta, username, latestCounter] = await Promise.all([
      resolvePostMeta(postId),
      reddit.getCurrentUsername().catch(() => undefined),
      getLatestPublishedPuzzleNumber(),
    ]);

    const { targetPuzzleNumber, targetDayIndex } = resolveTargetPuzzleForPost(
      meta,
      requestedPuzzle
    );
    const isLate =
      targetPuzzleNumber < meta.puzzleNumber ||
      (latestCounter > 0 && targetPuzzleNumber < latestCounter);

    const displayUsername = username ?? 'guest';
    if (userId && username) {
      await cacheUsername(userId, username);
    }

    const summary = await getUserPuzzleSummary({
      userId,
      dayIndex: targetDayIndex,
      puzzleNumber: targetPuzzleNumber,
      postPuzzleNumber: meta.puzzleNumber,
      postDayIndex: meta.dayIndex,
      isLate,
      latestCounter,
    });

    const questions = getQuestionsForDay(targetDayIndex).map(toPublicQuestion);

    // Only start the first unanswered question's timer in expanded play mode (never on splash feed card)
    if (mode === 'play' && userId) {
      const firstUnanswered = questions.find((q) => !summary.reveals[q.id]);
      if (firstUnanswered) {
        await recordQuestionStart({
          userId,
          puzzleNumber: targetPuzzleNumber,
          questionId: firstUnanswered.id,
        });
      }
    }

    const questionStarts = await getQuestionStarts(userId, targetPuzzleNumber);

    return c.json<GameStateResponse>({
      postId,
      subredditName: subredditName ?? 'reddit',
      username: displayUsername,
      dayIndex: targetDayIndex,
      puzzleNumber: targetPuzzleNumber,
      postPuzzleNumber: meta.puzzleNumber,
      isLate,
      dateLabel: meta.dateLabel,
      serverNow: Date.now(),
      questionStarts,
      weekDays: summary.weekDays,
      questions,
      reveals: summary.reveals,
      completed: summary.completed,
      totalScore: summary.totalScore,
      hitsCount: summary.hitsCount,
      streak: summary.streak,
      calibration: summary.calibration,
      dailyStanding: summary.dailyStanding,
      shareText: summary.shareText,
    });
  } catch (error) {
    const status = error instanceof RangeError ? 400 : 500;
    console.error(`GET /api/state failed for post ${postId}:`, error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message:
          error instanceof Error ? error.message : 'Failed to load game state',
      },
      status
    );
  }
});

api.post('/start', async (c) => {
  const { postId, userId } = context;

  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is missing from Devvit context' },
      400
    );
  }

  let body: Partial<StartQuestionRequest>;
  try {
    body = await c.req.json<Partial<StartQuestionRequest>>();
  } catch {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Invalid JSON request body' },
      400
    );
  }

  if (typeof body.questionId !== 'string' || !body.questionId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'questionId is required' },
      400
    );
  }

  const requestedPuzzle =
    typeof body.puzzleNumber === 'number' ? body.puzzleNumber : undefined;

  try {
    const meta = await resolvePostMeta(postId);
    const { targetPuzzleNumber, targetDayIndex } = resolveTargetPuzzleForPost(
      meta,
      requestedPuzzle
    );

    const question = getQuestionById(targetDayIndex, body.questionId);
    if (!question) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Unknown question for this day' },
        400
      );
    }

    if (!userId) {
      const now = Date.now();
      return c.json<StartQuestionResponse>(
        { questionId: question.id, startedAt: now, serverNow: now },
        200
      );
    }

    const { startedAt, serverNow } = await recordQuestionStart({
      userId,
      puzzleNumber: targetPuzzleNumber,
      questionId: question.id,
    });

    return c.json<StartQuestionResponse>(
      { questionId: question.id, startedAt, serverNow },
      200
    );
  } catch (error) {
    const status = error instanceof RangeError ? 400 : 500;
    console.error(`POST /api/start failed:`, error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message:
          error instanceof Error ? error.message : 'Could not start timer',
      },
      status
    );
  }
});

api.post('/submit', async (c) => {
  const { postId, userId } = context;

  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is missing from Devvit context' },
      400
    );
  }

  if (!userId) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message:
          'Please sign in to your Reddit account to submit an estimate and join the leaderboard.',
      },
      401
    );
  }

  let body: Partial<SubmitEstimateRequest>;
  try {
    body = await c.req.json<Partial<SubmitEstimateRequest>>();
  } catch {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Invalid JSON request body' },
      400
    );
  }

  if (
    typeof body.questionId !== 'string' ||
    typeof body.low !== 'number' ||
    typeof body.high !== 'number'
  ) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message: 'questionId, low, and high are required numeric fields',
      },
      400
    );
  }

  const requestedPuzzle =
    typeof body.puzzleNumber === 'number' ? body.puzzleNumber : undefined;

  try {
    const [meta, username, latestCounter] = await Promise.all([
      resolvePostMeta(postId),
      reddit.getCurrentUsername().catch(() => undefined),
      getLatestPublishedPuzzleNumber(),
    ]);

    const { targetPuzzleNumber, targetDayIndex } = resolveTargetPuzzleForPost(
      meta,
      requestedPuzzle
    );
    const isLate =
      targetPuzzleNumber < meta.puzzleNumber ||
      (latestCounter > 0 && targetPuzzleNumber < latestCounter);

    const result = await submitUserEstimate({
      userId,
      username: username ?? 'redditor',
      dayIndex: targetDayIndex,
      puzzleNumber: targetPuzzleNumber,
      postPuzzleNumber: meta.puzzleNumber,
      postDayIndex: meta.dayIndex,
      isLate,
      latestCounter,
      questionId: body.questionId,
      low: body.low,
      high: body.high,
    });

    return c.json<SubmitEstimateResponse>(result, 200);
  } catch (error) {
    const status =
      error instanceof RangeError
        ? 400
        : error instanceof ConflictError
          ? 409
          : 500;
    console.error(`POST /api/submit failed:`, error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Could not process submission',
      },
      status
    );
  }
});

api.get('/leaderboard', async (c) => {
  const { postId, userId, subredditName } = context;
  if (!postId) {
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'postId is missing from Devvit context' },
      400
    );
  }

  const rawPeriod = c.req.query('period');
  const period: LeaderboardPeriod =
    rawPeriod === 'month' || rawPeriod === 'all' ? rawPeriod : 'day';
  const rawPuzzleParam = c.req.query('puzzle');
  const requestedPuzzle =
    rawPuzzleParam !== undefined && rawPuzzleParam !== ''
      ? Number(rawPuzzleParam)
      : undefined;

  try {
    const meta = await resolvePostMeta(postId);
    const { targetPuzzleNumber } = resolveTargetPuzzleForPost(
      meta,
      requestedPuzzle
    );
    const board = await getLeaderboard({
      period,
      puzzleNumber: targetPuzzleNumber,
      subredditName: subredditName ?? 'reddit',
      currentUserId: userId,
    });
    return c.json(board, 200);
  } catch (error) {
    const status = error instanceof RangeError ? 400 : 500;
    console.error(`GET /api/leaderboard failed:`, error);
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        message:
          error instanceof Error ? error.message : 'Failed to load leaderboard',
      },
      status
    );
  }
});
