import React, { useRef, useState } from 'react';
import { evaluateFermiExpression } from '../../shared/mathExpr';
import { formatDisplayNumber } from '../../shared/scoring';

type ScratchpadProps = {
  disabled?: boolean;
  onApplyLow: (value: number) => void;
  onApplyHigh: (value: number) => void;
};

const QUICK_KEYS: readonly { label: string; insert: string }[] = [
  { label: '×', insert: '*' },
  { label: '÷', insert: '/' },
  { label: '+', insert: '+' },
  { label: '-', insert: '-' },
  { label: '^', insert: '^' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: 'k', insert: 'k' },
  { label: 'M', insert: 'M' },
  { label: 'e', insert: 'e' },
];

export const Scratchpad: React.FC<ScratchpadProps> = ({
  disabled = false,
  onApplyLow,
  onApplyHigh,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [expr, setExpr] = useState('');
  const [lastApplied, setLastApplied] = useState<'low' | 'high' | null>(null);
  const trimmed = expr.trim();
  const result = trimmed ? evaluateFermiExpression(trimmed) : null;
  const isPositiveValid = result !== null && result > 0;

  const insertToken = (token: string) => {
    if (disabled) return;
    const input = inputRef.current;
    const start = input?.selectionStart ?? expr.length;
    const end = input?.selectionEnd ?? expr.length;
    const next = expr.slice(0, start) + token + expr.slice(end);
    setExpr(next);
    setLastApplied(null);

    if (input) {
      const nextPos = start + token.length;
      window.requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
      });
    }
  };

  const handleBackspace = () => {
    if (disabled || !expr) return;
    const input = inputRef.current;
    const start = input?.selectionStart ?? expr.length;
    const end = input?.selectionEnd ?? expr.length;

    let next: string;
    let nextPos: number;
    if (start !== end) {
      next = expr.slice(0, start) + expr.slice(end);
      nextPos = start;
    } else if (start > 0) {
      next = expr.slice(0, start - 1) + expr.slice(end);
      nextPos = start - 1;
    } else {
      return;
    }

    setExpr(next);
    setLastApplied(null);
    if (input) {
      window.requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
      });
    }
  };

  const handleSet = (side: 'low' | 'high') => {
    if (!isPositiveValid) return;
    if (side === 'low') {
      onApplyLow(result);
    } else {
      onApplyHigh(result);
    }
    setLastApplied(side);
  };

  return (
    <div className="fd-card rounded-2xl p-3.5 sm:p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--fd-ink-secondary)]">
          Quick calculator
        </span>
        {expr && (
          <button
            type="button"
            onClick={() => {
              setExpr('');
              setLastApplied(null);
            }}
            className="text-[var(--fd-ink-muted)] hover:text-[var(--fd-ink)] font-medium cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        value={expr}
        onChange={(e) => {
          setExpr(e.target.value);
          setLastApplied(null);
        }}
        placeholder="e.g. 50 * 25 * 2 or 150M / 300k"
        aria-label="Quick math expression"
        className="w-full h-11 px-3 rounded-xl bg-[var(--fd-inset)] border border-[var(--fd-border)] text-[var(--fd-ink)] font-mono text-sm tabular-nums focus:outline-none focus:border-[var(--fd-accent)] focus:bg-[var(--fd-surface)] transition-colors"
      />

      <div
        translate="no"
        className="grid grid-cols-11 gap-1"
        role="toolbar"
        aria-label="Math operators"
      >
        {QUICK_KEYS.map((key) => (
          <button
            key={key.label}
            type="button"
            disabled={disabled}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => insertToken(key.insert)}
            className="h-9 rounded-lg border border-[var(--fd-border)] bg-[var(--fd-inset)] hover:bg-[var(--fd-hover)] active:scale-95 text-xs font-semibold text-[var(--fd-ink)] flex items-center justify-center transition cursor-pointer"
          >
            {key.label}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-label="Backspace"
          onPointerDown={(e) => e.preventDefault()}
          onClick={handleBackspace}
          className="h-9 rounded-lg border border-[var(--fd-border)] bg-[var(--fd-inset)] hover:bg-[var(--fd-hover)] active:scale-95 text-xs text-[var(--fd-ink-secondary)] flex items-center justify-center transition cursor-pointer"
        >
          ⌫
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
        <span translate="no" className="tabular-nums text-[var(--fd-ink-secondary)]">
          {!trimmed ? (
            <span className="text-[var(--fd-ink-muted)]">
              Work out rough math, then send it to Min or Max
            </span>
          ) : result !== null ? (
            <>
              Result:{' '}
              <strong className="text-sm text-[var(--fd-ink)]">
                {formatDisplayNumber(result)}
              </strong>
            </>
          ) : (
            <span className="text-[var(--fd-ink-muted)]">
              Finish typing to calculate
            </span>
          )}
        </span>

        {isPositiveValid && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSet('low')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                lastApplied === 'low'
                  ? 'border-[var(--fd-accent)] text-[var(--fd-accent-text)] bg-[var(--fd-accent-tint)]'
                  : 'border-[var(--fd-border-strong)] bg-[var(--fd-surface)] hover:bg-[var(--fd-hover)] text-[var(--fd-ink)]'
              }`}
            >
              {lastApplied === 'low' ? 'Set as Min ✓' : 'Use as Min'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSet('high')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                lastApplied === 'high'
                  ? 'border-[var(--fd-accent)] text-[var(--fd-accent-text)] bg-[var(--fd-accent-tint)]'
                  : 'border-[var(--fd-border-strong)] bg-[var(--fd-surface)] hover:bg-[var(--fd-hover)] text-[var(--fd-ink)]'
              }`}
            >
              {lastApplied === 'high' ? 'Set as Max ✓' : 'Use as Max'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
