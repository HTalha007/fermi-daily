import { reddit } from '@devvit/web/server';
import { normalizeBankDay } from '../../shared/questions';
import {
  allocateNextPuzzleNumber,
  getUtcDateLabel,
  savePostMeta,
  syncPuzzleCounterAtLeast,
  type PostMeta,
} from './storage';

export async function createFermiPost(options?: {
  dayIndex?: number;
  puzzleNumber?: number;
}): Promise<{ post: Awaited<ReturnType<typeof reddit.submitCustomPost>>; meta: PostMeta }> {
  const puzzleNumber =
    options?.puzzleNumber && options.puzzleNumber >= 1
      ? Math.floor(options.puzzleNumber)
      : options?.dayIndex && options.dayIndex >= 1
        ? Math.floor(options.dayIndex)
        : await allocateNextPuzzleNumber();

  const dayIndex = normalizeBankDay(options?.dayIndex ?? puzzleNumber);
  const dateLabel = getUtcDateLabel();

  const meta: PostMeta = {
    dayIndex,
    puzzleNumber,
    dateLabel,
  };

  const post = await reddit.submitCustomPost({
    title: `Fermi Daily #${puzzleNumber} — Calibrate your uncertainty`,
    entry: 'default',
    postData: meta,
    textFallback: {
      text: `Fermi Daily #${puzzleNumber}: Open this post on Reddit Web or Mobile to submit your 7 log-scale estimation ranges and see how you compare against the community.`,
    },
  });

  await Promise.all([
    savePostMeta(post.id, meta),
    syncPuzzleCounterAtLeast(puzzleNumber),
  ]);

  return { post, meta };
}
