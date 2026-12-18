import { describe, expect, it } from 'vitest';
import { parseNaturalEvent } from '../src/utils/nl-parser.js';
import { at } from './helpers.js';

// Wednesday 16 Dec 2026, 10:00 local time
const NOW = at(2026, 12, 16, 10, 0);

describe('parseNaturalEvent', () => {
  it('reads title, time and location', () => {
    const r = parseNaturalEvent('Lunch with Sarah tomorrow at 1pm at Cafe Rio', NOW);
    expect(r.title).toBe('Lunch with Sarah');
    expect(r.start).toEqual(at(2026, 12, 17, 13, 0));
    expect(r.end).toEqual(at(2026, 12, 17, 14, 0));
    expect(r.location).toBe('Cafe Rio');
    expect(r.timeGuessed).toBe(false);
  });

  it('keeps numbers in the title', () => {
    const r = parseNaturalEvent('Q3 review at 4pm in Room 12', NOW);
    expect(r.title).toBe('Q3 review');
    expect(r.location).toBe('Room 12');
    expect(r.start).toEqual(at(2026, 12, 16, 16, 0));
  });

  it('takes emails out of the title', () => {
    const r = parseNaturalEvent('make a meeting with bob@x.com friday 3pm', NOW);
    expect(r.title).toBe('Meeting');
    expect(r.emails).toEqual(['bob@x.com']);
    expect(r.start).toEqual(at(2026, 12, 18, 15, 0));
  });

  it('strips command words', () => {
    expect(parseNaturalEvent('schedule standup tomorrow 9am', NOW).title).toBe('Standup');
  });

  it('reads time ranges', () => {
    const r = parseNaturalEvent('Team sync tomorrow 3pm to 4:30pm', NOW);
    expect(r.start).toEqual(at(2026, 12, 17, 15, 0));
    expect(r.end).toEqual(at(2026, 12, 17, 16, 30));
  });

  it("reads o'clock phrases", () => {
    expect(parseNaturalEvent("dinner tomorrow 8 o'clock at night", NOW).start).toEqual(at(2026, 12, 17, 20, 0));
  });

  it('flags a guessed time when none is given', () => {
    const r = parseNaturalEvent('Call mom', NOW);
    expect(r.title).toBe('Call mom');
    expect(r.timeGuessed).toBe(true);
    expect(r.start).toEqual(at(2026, 12, 16, 10, 15));
  });
});
