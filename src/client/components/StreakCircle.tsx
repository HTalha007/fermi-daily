import React from 'react';
import type { DayAvailability, DayCompletionStatus } from '../../shared/types';

type StreakCircleProps = {
  completion: DayCompletionStatus;
  availability: DayAvailability;
  inProgress?: boolean;
  size?: number;
};

/**
 * Visual daily streak circle:
 * - 'live'    => Full solid circle (completed on time)
 * - 'catchup' => Half-filled circle (completed late in catch-up mode)
 * - 'empty'   => Hollow circle (unplayed; subtle dot if partially answered; dimmed if future/locked)
 */
export const StreakCircle: React.FC<StreakCircleProps> = ({
  completion,
  availability,
  inProgress = false,
  size = 18,
}) => {
  const isLocked = availability === 'locked';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={isLocked ? 'opacity-35' : undefined}
    >
      {completion === 'live' ? (
        <circle cx="10" cy="10" r="8" fill="var(--fd-accent)" />
      ) : completion === 'catchup' ? (
        <>
          <path d="M 10 2 A 8 8 0 0 0 10 18 Z" fill="var(--fd-accent)" />
          <circle
            cx="10"
            cy="10"
            r="7.25"
            stroke="var(--fd-accent)"
            strokeWidth="1.5"
          />
        </>
      ) : (
        <>
          <circle
            cx="10"
            cy="10"
            r="7.25"
            stroke={
              availability === 'live'
                ? 'var(--fd-accent)'
                : 'var(--fd-border-strong)'
            }
            strokeWidth={availability === 'live' ? '1.75' : '1.5'}
          />
          {inProgress && (
            <circle cx="10" cy="10" r="2.75" fill="var(--fd-accent)" />
          )}
        </>
      )}
    </svg>
  );
};
