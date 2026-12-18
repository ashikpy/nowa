import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleNaturalLanguagePrompt } from '../src/commands/natural.js';
import { ValidationError } from '../src/utils/errors.js';
import { FakeCalendar, at, freezeTime, makeEvent } from './helpers.js';

// Wednesday 16 Dec 2026, 10:00 local time
const NOW = at(2026, 12, 16, 10, 0);

function calendar() {
  return new FakeCalendar([
    makeEvent('standup1', 'Standup', at(2026, 12, 17, 9, 0), 30),
    makeEvent('gymclass1', 'Gym class', at(2026, 12, 18, 18, 0), 60)
  ]);
}

describe('plain-English requests', () => {
  beforeEach(() => freezeTime(NOW));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deletes the event that matches', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('delete standup tomorrow', cal, { yes: true });
    expect(cal.deleted).toEqual(['standup1']);
    expect(cal.created).toHaveLength(0);
  });

  it('deletes nothing when no event matches', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('delete dentist', cal, { yes: true });
    expect(cal.deleted).toHaveLength(0);
    expect(cal.created).toHaveLength(0);
  });

  it('never deletes an unrelated event on the same day', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('delete dentist tomorrow', cal, { yes: true });
    expect(cal.deleted).toHaveLength(0);
  });

  it('treats "cancel ..." as a new event when nothing matches', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('Cancel insurance call friday 2pm', cal, { yes: true });
    expect(cal.deleted).toHaveLength(0);
    expect(cal.created).toHaveLength(1);
    expect(cal.created[0].start).toEqual(at(2026, 12, 18, 14, 0));
  });

  it('cancels a matching event', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('cancel gym class', cal, { yes: true });
    expect(cal.deleted).toEqual(['gymclass1']);
  });

  it('moves an event to a new time on the same day, keeping its length', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('move standup to 3pm', cal, { yes: true });
    expect(cal.updated).toHaveLength(1);
    expect(cal.updated[0].id).toBe('standup1');
    expect(cal.updated[0].input.start).toEqual(at(2026, 12, 17, 15, 0));
    expect(cal.updated[0].input.end).toEqual(at(2026, 12, 17, 15, 30));
  });

  it('moves an event to a new day, keeping its time', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('reschedule standup to friday', cal, { yes: true });
    expect(cal.updated[0].input.start).toEqual(at(2026, 12, 18, 9, 0));
  });

  it('refuses to guess between several matches', async () => {
    const cal = new FakeCalendar([
      makeEvent('s1', 'Standup', at(2026, 12, 17, 9), 30),
      makeEvent('s2', 'Standup', at(2026, 12, 18, 9), 30)
    ]);
    await expect(handleNaturalLanguagePrompt('delete standup', cal, { yes: true })).rejects.toBeInstanceOf(ValidationError);
    expect(cal.deleted).toHaveLength(0);
  });

  it('creates an event with location and guests', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('Lunch with sam@example.com tomorrow 1pm at Cafe Rio', cal, { yes: true });
    expect(cal.created).toHaveLength(1);
    const e = cal.created[0];
    expect(e.title).toBe('Lunch');
    expect(e.location).toBe('Cafe Rio');
    expect(e.attendees).toEqual(['sam@example.com']);
    expect(e.createMeetLink).toBeFalsy();
  });

  it('only lists events for a "show" request', async () => {
    const cal = calendar();
    await handleNaturalLanguagePrompt('show my events tomorrow', cal, { yes: true });
    expect(cal.created).toHaveLength(0);
    expect(cal.deleted).toHaveLength(0);
    expect(cal.updated).toHaveLength(0);
  });

  it('needs --yes when no terminal is attached', async () => {
    const cal = calendar();
    const err = await handleNaturalLanguagePrompt('Lunch tomorrow 1pm', cal, {}).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.suggestion).toMatch(/--yes/);
    expect(cal.created).toHaveLength(0);
  });
});
