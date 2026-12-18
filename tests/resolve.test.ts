import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveCalendarId, resolveEvent, shortEventId } from '../src/utils/resolve.js';
import { EventNotFoundError, ValidationError } from '../src/utils/errors.js';
import { FakeCalendar, at, freezeTime, makeEvent } from './helpers.js';

describe('shortEventId', () => {
  it('uses the first 8 characters', () => {
    expect(shortEventId('abc123def456ghi')).toBe('abc123de');
  });

  it('keeps the date of a recurring instance', () => {
    expect(shortEventId('abcdefghijkl_20261222T100000Z')).toBe('abcdef_20261222');
  });
});

describe('resolveEvent', () => {
  beforeEach(() => freezeTime(at(2026, 12, 16, 10)));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const cal = new FakeCalendar([
    makeEvent('abc123def456', 'Standup', at(2026, 12, 17, 9)),
    makeEvent('abc999zzz', 'Retro', at(2026, 12, 18, 9)),
    makeEvent('recur1234567_20261222T033000Z', 'Weekly', at(2026, 12, 22, 9)),
    makeEvent('recur1234567_20261229T033000Z', 'Weekly', at(2026, 12, 29, 9))
  ]);

  it('finds an event by full ID', async () => {
    expect((await resolveEvent(cal, 'abc123def456', 'primary')).title).toBe('Standup');
  });

  it('finds an event by the short ID shown in lists', async () => {
    expect((await resolveEvent(cal, 'abc123de', 'primary')).title).toBe('Standup');
  });

  it('tells recurring instances apart', async () => {
    const e = await resolveEvent(cal, 'recur1_20261229', 'primary');
    expect(e.start).toEqual(at(2026, 12, 29, 9));
  });

  it('refuses an ambiguous prefix', async () => {
    await expect(resolveEvent(cal, 'abc', 'primary')).rejects.toBeInstanceOf(ValidationError);
  });

  it('reports an unknown ID', async () => {
    await expect(resolveEvent(cal, 'nope1234', 'primary')).rejects.toBeInstanceOf(EventNotFoundError);
  });
});

describe('resolveCalendarId', () => {
  const cal = new FakeCalendar();

  it('passes primary and IDs through', async () => {
    expect(await resolveCalendarId(cal, 'primary')).toBe('primary');
    expect(await resolveCalendarId(cal, 'x@group.calendar.google.com')).toBe('x@group.calendar.google.com');
  });

  it('accepts a calendar name, ignoring case', async () => {
    expect(await resolveCalendarId(cal, 'work')).toBe('work123@group.calendar.google.com');
  });

  it('lists calendars when the name is unknown', async () => {
    await expect(resolveCalendarId(cal, 'Gym')).rejects.toThrow(/No calendar named "Gym"/);
  });
});
