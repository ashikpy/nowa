import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  combineEditDateTime,
  formatDuration,
  instantMeetingWindow,
  parseDateTime,
  parseDurationMinutes,
  parseLocalDate
} from '../src/utils/dates.js';
import { at } from './helpers.js';

// Wednesday 16 Dec 2026, 10:00 local time
const NOW = at(2026, 12, 16, 10, 0);

describe('parseDateTime', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ['2026-08-15', at(2026, 8, 15, 9, 0)],
    ['2026-08-15 14:00', at(2026, 8, 15, 14, 0)],
    ['tomorrow', at(2026, 12, 17, 9, 0)],
    ['tomorrow at 3pm', at(2026, 12, 17, 15, 0)],
    ['3pm', at(2026, 12, 16, 15, 0)],
    ['noon', at(2026, 12, 16, 12, 0)],
    ['friday 10am', at(2026, 12, 18, 10, 0)],
    ['wednesday', at(2026, 12, 16, 9, 0)],
    ['next friday 3pm', at(2026, 12, 25, 15, 0)],
    ['dec 20 3pm', at(2026, 12, 20, 15, 0)]
  ])('reads %j in local time', (input, expected) => {
    expect(parseDateTime(input, NOW)).toEqual(expected);
  });

  it('rejects text that is not a date', () => {
    expect(() => parseDateTime('gibberish xyz', NOW)).toThrow(/couldn't understand/);
  });
});

describe('parseLocalDate', () => {
  it('does not shift ISO dates through UTC', () => {
    const d = parseLocalDate('2026-08-15')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 7, 15, 0]);
  });
});

describe('parseDurationMinutes', () => {
  it.each([
    ['30m', 30],
    ['45 min', 45],
    ['1h', 60],
    ['1h30m', 90],
    ['90m', 90],
    ['1:30', 90],
    ['1 hour 30 minutes', 90],
    ['2d', 2880]
  ])('%j is %i minutes', (input, minutes) => {
    expect(parseDurationMinutes(input)).toBe(minutes);
  });

  it('asks for a unit on a bare number', () => {
    expect(() => parseDurationMinutes('2')).toThrow(/unit/);
  });

  it('rejects nonsense', () => {
    expect(() => parseDurationMinutes('abc')).toThrow(/couldn't understand/);
  });
});

describe('combineEditDateTime', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const existing = at(2026, 12, 22, 10, 0);

  it('keeps the date when only the time changes', () => {
    expect(combineEditDateTime(existing, undefined, '3pm')).toEqual(at(2026, 12, 22, 15, 0));
  });

  it('keeps the time when only the date changes', () => {
    expect(combineEditDateTime(existing, 'friday')).toEqual(at(2026, 12, 18, 10, 0));
  });
});

describe('instantMeetingWindow', () => {
  it('starts on a 5-minute mark at least 2 minutes from now', () => {
    const { start, end } = instantMeetingWindow(at(2026, 12, 16, 10, 4));
    expect(start).toEqual(at(2026, 12, 16, 10, 10));
    expect(end).toEqual(at(2026, 12, 16, 10, 40));
  });
});

describe('formatDuration', () => {
  it('counts all-day events in days', () => {
    expect(formatDuration(at(2026, 1, 1), at(2026, 1, 3), true)).toBe('2 days');
  });
});

describe('formatDuration for timed events', () => {
  it.each([
    [30, '30 minutes'],
    [60, '1 hour'],
    [90, '1h 30m'],
    [120, '2 hours']
  ])('%i minutes reads %j', (minutes, text) => {
    const start = at(2026, 1, 1, 9);
    expect(formatDuration(start, new Date(start.getTime() + minutes * 60000))).toBe(text);
  });
});
