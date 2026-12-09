import React, { useEffect, useState } from 'react';
import { formatSignedPoints } from '../../shared/scoring';
import type { LeaderboardPeriod, LeaderboardResponse } from '../../shared/types';

type LeaderboardViewProps = {
  puzzleNumber?: number;
  onBack: () => void;
};

const PERIOD_TABS: { id: LeaderboardPeriod; label: string }[] = [
  { id: 'day', label: 'Today' },
  { id: 'month', label: 'This month' },
  { id: 'all', label: 'All-time' },
];

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  puzzleNumber,
  onBack,
}) => {
  const [period, setPeriod] = useState<LeaderboardPeriod>('day');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loading = !error && (!data || data.period !== period);

  useEffect(() => {
    let cancelled = false;
    const query = puzzleNumber
      ? `/api/leaderboard?period=${period}&puzzle=${puzzleNumber}`
      : `/api/leaderboard?period=${period}`;

    fetch(query)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as LeaderboardResponse;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to load leaderboard'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [period, puzzleNumber]);

  const handleSelectPeriod = (nextPeriod: LeaderboardPeriod) => {
    setError(null);
    setPeriod(nextPeriod);
  };

  const currentUserInTop =
    data?.currentUser !== null &&
    data?.entries.some((entry) => entry.isCurrentUser);

  return (
    <div className="space-y-4">
      {/* Friendly Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold text-[var(--fd-ink)] leading-tight">
            Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fd-ink-muted)] truncate">
            {data
              ? `${data.scopeLabel} · ${data.periodLabel}`
              : 'Subreddit rankings'}
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3 rounded-xl border border-[var(--fd-border)] bg-[var(--fd-surface)] hover:bg-[var(--fd-hover)] text-xs font-medium text-[var(--fd-ink)] shrink-0 transition-colors cursor-pointer"
        >
          ← Back
        </button>
      </div>

      {/* Rounded Segmented Period Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--fd-inset)] p-1">
        {PERIOD_TABS.map((tab) => {
          const active = period === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectPeriod(tab.id)}
              className={`h-9 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--fd-surface)] text-[var(--fd-ink)] shadow-xs'
                  : 'text-[var(--fd-ink-muted)] hover:text-[var(--fd-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Clean Rankings Card */}
      <section className="fd-card rounded-2xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--fd-border)] grid grid-cols-[36px_1fr_auto] items-center text-xs font-medium text-[var(--fd-ink-muted)]">
          <span>#</span>
          <span>Player</span>
          <span className="text-right">Score</span>
        </div>

        {loading ? (
          <div className="px-4 py-8 text-center text-xs text-[var(--fd-ink-muted)]">
            Loading rankings…
          </div>
        ) : error ? (
          <div className="px-4 py-8 text-center text-xs text-[var(--fd-miss)]">
            Could not load rankings: {error}
          </div>
        ) : !data || data.entries.length === 0 ? (
          <div className="px-4 py-8 text-center space-y-1">
            <p className="text-sm font-semibold text-[var(--fd-ink)]">
              No scores yet
            </p>
            <p className="text-xs text-[var(--fd-ink-muted)]">
              Finish today’s puzzle to join the leaderboard.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--fd-border)]">
            {data.entries.map((entry) => (
              <div
                key={entry.userId}
                className={`px-4 py-3 grid grid-cols-[36px_1fr_auto] items-center gap-2 text-sm ${
                  entry.isCurrentUser ? 'bg-[var(--fd-accent-tint)]' : ''
                }`}
              >
                <span
                  translate="no"
                  className="text-xs font-semibold tabular-nums"
                  style={{
                    color:
                      entry.rank === 1
                        ? 'var(--fd-truth)'
                        : entry.isCurrentUser
                          ? 'var(--fd-accent-text)'
                          : 'var(--fd-ink-muted)',
                  }}
                >
                  {entry.rank}
                </span>
                <span
                  className={`truncate ${
                    entry.isCurrentUser
                      ? 'font-semibold text-[var(--fd-ink)]'
                      : 'text-[var(--fd-ink-secondary)]'
                  }`}
                >
                  u/{entry.username}
                </span>
                <span
                  translate="no"
                  className="font-semibold tabular-nums text-[var(--fd-ink)] text-right"
                >
                  {formatSignedPoints(entry.score)}
                </span>
              </div>
            ))}

            {data.currentUser && !currentUserInTop && (
              <div className="px-4 py-3 grid grid-cols-[36px_1fr_auto] items-center gap-2 text-sm border-t-2 border-[var(--fd-border-strong)] bg-[var(--fd-accent-tint)]">
                <span
                  translate="no"
                  className="text-xs font-semibold tabular-nums text-[var(--fd-accent-text)]"
                >
                  {data.currentUser.rank}
                </span>
                <span className="font-semibold text-[var(--fd-ink)] truncate">
                  u/{data.currentUser.username}
                </span>
                <span
                  translate="no"
                  className="font-semibold tabular-nums text-[var(--fd-ink)] text-right"
                >
                  {formatSignedPoints(data.currentUser.score)}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {data && data.totalPlayers > 0 && (
        <p
          translate="no"
          className="text-right text-xs tabular-nums text-[var(--fd-ink-muted)]"
        >
          {data.totalPlayers} ranked {data.totalPlayers === 1 ? 'player' : 'players'}
        </p>
      )}
    </div>
  );
};
