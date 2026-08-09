import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  celebrate,
  CELEBRATE_EVENT,
  getCelebrationIntensity,
  setCelebrationIntensity,
} from './celebrate';

describe('celebrate event bus', () => {
  it('dispatches a window event with count and type', () => {
    const listener = vi.fn();
    window.addEventListener(CELEBRATE_EVENT, listener);
    celebrate(30, 'golden');
    window.removeEventListener(CELEBRATE_EVENT, listener);

    expect(listener).toHaveBeenCalledTimes(1);
    const event = listener.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toEqual({ count: 30, type: 'golden' });
  });

  it('defaults to count 44 and confetti type', () => {
    const listener = vi.fn();
    window.addEventListener(CELEBRATE_EVENT, listener);
    celebrate();
    const event = listener.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toEqual({ count: 44, type: 'confetti' });
    window.removeEventListener(CELEBRATE_EVENT, listener);
  });
});

describe('celebration intensity', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to full', () => {
    expect(getCelebrationIntensity('c1')).toBe('full');
    expect(getCelebrationIntensity(undefined)).toBe('full');
    expect(getCelebrationIntensity(null)).toBe('full');
  });

  it('round-trips set and get', () => {
    setCelebrationIntensity('c1', 'subtle');
    expect(getCelebrationIntensity('c1')).toBe('subtle');
    setCelebrationIntensity('c1', 'off');
    expect(getCelebrationIntensity('c1')).toBe('off');
    setCelebrationIntensity('c1', 'full');
    expect(getCelebrationIntensity('c1')).toBe('full');
  });

  it('rejects invalid stored values', () => {
    localStorage.setItem('duo:celebration-intensity:c1', 'loud');
    expect(getCelebrationIntensity('c1')).toBe('full');
  });

  it('is isolated per couple', () => {
    setCelebrationIntensity('c1', 'off');
    expect(getCelebrationIntensity('c2')).toBe('full');
  });
});
