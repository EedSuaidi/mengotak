import { useEffect, useState } from 'react';

interface NumericInputProps {
  id?: string;
  className?: string;
  value: number;
  min: number;
  max: number;
  ariaLabel?: string;
  onCommit: (nextValue: number) => void;
}

/**
 * Controlled numeric input that allows clearing the field completely while typing
 * (e.g. Backspace -> empty -> "30") without prematurely clamping to min/fallback.
 * Commits immediately when a typed value is within [min, max], and clamps on blur/Enter.
 */
export function NumericInput({
  id,
  className,
  value,
  min,
  max,
  ariaLabel,
  onCommit,
}: NumericInputProps) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const commitFinal = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setDraft(String(value));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      className={className}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const digitsOnly = e.target.value.replace(/[^\d]/g, '');
        setDraft(digitsOnly);
        if (digitsOnly !== '') {
          const parsed = Number.parseInt(digitsOnly, 10);
          if (!Number.isNaN(parsed) && parsed >= min && parsed <= max && parsed !== value) {
            onCommit(parsed);
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitFinal(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitFinal(draft);
          e.currentTarget.blur();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(String(value));
          e.currentTarget.blur();
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const base = draft === '' ? value : Number.parseInt(draft, 10);
          const safeBase = Number.isNaN(base) ? value : base;
          const next = Math.max(
            min,
            Math.min(max, safeBase + (e.key === 'ArrowUp' ? step : -step)),
          );
          setDraft(String(next));
          if (next !== value) {
            onCommit(next);
          }
        }
      }}
    />
  );
}
