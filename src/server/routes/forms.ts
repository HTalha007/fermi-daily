import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createFermiPost } from '../core/post';

type CreateDayFormValues = {
  dayIndex?: string[] | string;
};

export const forms = new Hono();

forms.post('/create-day-submit', async (c) => {
  try {
    const body = await c.req.json<CreateDayFormValues>();
    const rawValue = Array.isArray(body.dayIndex)
      ? body.dayIndex[0]
      : body.dayIndex;
    const parsedDay = parseInt(rawValue ?? '1', 10);
    const dayIndex =
      Number.isFinite(parsedDay) && parsedDay >= 1 ? parsedDay : 1;

    const { post, meta } = await createFermiPost({
      dayIndex,
      puzzleNumber: dayIndex,
    });

    return c.json<UiResponse>(
      {
        showToast: `Published Fermi Daily #${meta.puzzleNumber} (Day ${meta.dayIndex})!`,
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error('Error handling createDayForm submission:', error);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post for selected day.',
      },
      400
    );
  }
});
