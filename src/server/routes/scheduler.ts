import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { createFermiPost } from '../core/post';
import {
  claimDailyScheduleSlot,
  getUtcDateLabel,
  recordDailySchedulePost,
} from '../core/storage';

export const schedulerRoutes = new Hono();

schedulerRoutes.post('/daily-post', async (c) => {
  try {
    const input = await c.req.json<TaskRequest>().catch(() => null);
    const utcDate = getUtcDateLabel();

    const claimed = await claimDailyScheduleSlot(utcDate);
    if (!claimed) {
      console.log(
        `Daily post scheduler skipped: already posted for ${utcDate}`
      );
      return c.json<TaskResponse>({}, 200);
    }

    const { post, meta } = await createFermiPost();
    await recordDailySchedulePost(utcDate, post.id);

    console.log(
      `Scheduled Fermi Daily #${meta.puzzleNumber} (Day ${meta.dayIndex}) created: ${post.id} (task: ${input?.name ?? 'daily-fermi-post'})`
    );

    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error('Error in daily-post scheduler task:', error);
    return c.json({ error: 'Failed to create scheduled daily post' }, 500);
  }
});
