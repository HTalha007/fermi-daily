import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createFermiPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const { post, meta } = await createFermiPost();
    return c.json<UiResponse>(
      {
        showToast: `Created Fermi Daily #${meta.puzzleNumber}!`,
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating Fermi Daily post:`, error);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create Fermi Daily post',
      },
      400
    );
  }
});

menu.post('/create-day-form', (c) => {
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'createDayForm',
        form: {
          title: 'Create Fermi Daily Post',
          description:
            'Choose which day from the 7-day (49-question) weekly bank to publish for this subreddit.',
          acceptLabel: 'Create Post',
          fields: [
            {
              type: 'select',
              name: 'dayIndex',
              label: 'Question Bank Day',
              required: true,
              defaultValue: ['1'],
              options: [
                {
                  label: "Day 1 — Earth–Moon, Bones, Rubik's Cube + 4 more",
                  value: '1',
                },
                {
                  label: 'Day 2 — Sunlight, Olympic Pool, Burj Khalifa + 4 more',
                  value: '2',
                },
                {
                  label: 'Day 3 — UN States, Age of Earth, Challenger Deep + 4 more',
                  value: '3',
                },
                {
                  label: 'Day 4 — Everest, A4 Paper, Eiffel Tower + 4 more',
                  value: '4',
                },
                {
                  label: 'Day 5 — 1 AU, Human Cells, Nile, Poker Hands + 3 more',
                  value: '5',
                },
                {
                  label: 'Day 6 — Earth Circumference, ISS, Blue Whale + 4 more',
                  value: '6',
                },
                {
                  label: 'Day 7 — Proxima Centauri, Escape Velocity, Genome + 4 more',
                  value: '7',
                },
              ],
            },
          ],
        },
      },
    },
    200
  );
});
