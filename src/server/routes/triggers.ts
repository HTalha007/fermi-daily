import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createFermiPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const { post, meta } = await createFermiPost({
      dayIndex: 1,
      puzzleNumber: 1,
    });
    const input = await c.req.json<OnAppInstallRequest>();

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Fermi Daily #${meta.puzzleNumber} created in r/${context.subredditName} (${post.id}, trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating initial Fermi Daily post:`, error);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create initial post',
      },
      400
    );
  }
});
