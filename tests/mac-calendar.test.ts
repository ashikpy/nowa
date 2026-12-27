import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCLIProgram } from '../src/cli.js';
import { MacEvent, MacEventInput, MacResponse } from '../src/mac/helper.js';
import { MacCalendarService } from '../src/services/mac-calendar.service.js';
import { resolveSource } from '../src/services/source.js';
import { formatEventList } from '../src/ui/formatters.js';
import { savePrefs } from '../src/utils/prefs.js';
import { FakeCalendar, at, freezeTime } from './helpers.js';

const NOW = at(2026, 12, 16, 10, 0);

function macEvent(id: string, title: string, start: Date, extra: Partial<MacEvent> = {}): MacEvent {
  const epoch = start.getTime() / 1000;
  return { id, title, allDay: false, start: epoch, end: epoch + 3600, calendarId: 'cal-home', attendees: [], ...extra };
}

function service(events: MacEvent[], answer: Partial<MacResponse> = {}) {
  const calls: string[][] = [];
  const inputs: (MacEventInput | undefined)[] = [];
  const mac = new MacCalendarService(async (args, input) => {
    calls.push(args);
    inputs.push(input);
    return {
      permission: 'allowed',
      calendars: [
        { id: 'cal-home', title: 'Home', account: 'iCloud' },
        { id: 'cal-work', title: 'sam@example.com', account: 'Google' }
      ],
      events,
      ...answer
    };
  });
  const run = (...args: string[]) => createCLIProgram(mac).parseAsync(['node', 'nowa', ...args]);
  return { mac, calls, inputs, run };
}

describe('Mac Calendar', () => {
  beforeEach(() => freezeTime(NOW));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks for the whole local day and sorts events from every calendar', async () => {
    const { mac, calls } = service([
      macEvent('b', 'Late', at(2026, 12, 16, 15), { calendarId: 'cal-work' }),
      macEvent('a', 'Early', at(2026, 12, 16, 9))
    ]);
    const events = await mac.getTodayEvents('primary');

    expect(events.map((e) => e.title)).toEqual(['Early', 'Late']);
    expect(events.map((e) => e.calendarName)).toEqual(['Home', 'sam@example.com']);
    expect(calls[0][0]).toBe('--from');
    expect(Number(calls[0][1])).toBe(at(2026, 12, 16).getTime() / 1000);
    expect(Number(calls[0][3])).toBeCloseTo(at(2026, 12, 17).getTime() / 1000, 1);
  });

  it('keeps all-day events on their local dates', async () => {
    const { mac } = service([
      macEvent('h', 'Holiday', at(2026, 12, 16), { allDay: true, startDate: '2026-12-16', endDate: '2026-12-18' })
    ]);
    const [event] = await mac.getTodayEvents();
    expect(event.allDay).toBe(true);
    expect(event.start).toEqual(at(2026, 12, 16));
    expect(event.end).toEqual(at(2026, 12, 18));
  });

  it('filters by calendar name or ID, including names that look like emails', async () => {
    const { mac } = service([
      macEvent('a', 'Dinner', at(2026, 12, 16, 19)),
      macEvent('b', 'Review', at(2026, 12, 16, 11), { calendarId: 'cal-work' })
    ]);
    expect((await mac.getTodayEvents('Sam@example.com')).map((e) => e.title)).toEqual(['Review']);
    expect((await mac.getTodayEvents('cal-home')).map((e) => e.title)).toEqual(['Dinner']);
    await expect(mac.getTodayEvents('Nope')).rejects.toThrow('No calendar named "Nope"');
  });

  it('finds the Meet link in the notes', async () => {
    const { mac } = service([
      macEvent('a', 'Sync', at(2026, 12, 16, 11), { notes: 'Join: https://meet.google.com/abc-defg-hij\nBye' })
    ]);
    expect((await mac.getTodayEvents())[0].meetLink).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('searches title, place and notes, ignoring case', async () => {
    const { mac } = service([
      macEvent('a', 'Lunch with Sam', at(2026, 12, 18, 13), { location: 'Cafe Rio' }),
      macEvent('b', 'Dentist', at(2026, 12, 19, 13))
    ]);
    expect((await mac.searchEvents('sam RIO')).map((e) => e.id)).toEqual(['a']);
  });

  it('explains how to allow access when macOS refuses', async () => {
    const { mac } = service([], { permission: 'denied' });
    await expect(mac.getTodayEvents()).rejects.toMatchObject({
      message: 'nowa is not allowed to use your Mac Calendar.',
      suggestion: expect.stringContaining('System Settings')
    });
  });

  it('adds an event to the default calendar', async () => {
    const { calls, inputs, run } = service([macEvent('new', 'lunch', at(2026, 12, 17, 13))]);
    await run('add', 'lunch tomorrow 1pm at Cafe Rio', '--yes');
    expect(calls).toEqual([['--create']]);
    expect(inputs[0]).toMatchObject({
      title: 'Lunch',
      location: 'Cafe Rio',
      allDay: false,
      start: at(2026, 12, 17, 13).getTime() / 1000,
      end: at(2026, 12, 17, 14).getTime() / 1000
    });
    expect(inputs[0]?.calendarId).toBeUndefined();
  });

  it('adds an event to the calendar named with --calendar', async () => {
    const { calls, inputs, run } = service([macEvent('new', 'lunch', at(2026, 12, 17, 13))]);
    await run('add', 'lunch tomorrow 1pm', '--calendar', 'sam@example.com', '--yes');
    expect(calls.at(-1)).toEqual(['--create']);
    expect(inputs.at(-1)?.calendarId).toBe('cal-work');
  });

  it('sends all-day events as dates', async () => {
    const { mac, inputs } = service([macEvent('new', 'Trip', at(2026, 12, 20))]);
    await mac.createEvent({ title: 'Trip', start: at(2026, 12, 20), end: at(2026, 12, 22), allDay: true });
    expect(inputs[0]).toMatchObject({ allDay: true, startDate: '2026-12-20', endDate: '2026-12-22' });
    expect(inputs[0]?.start).toBeUndefined();
  });

  it('edits only the fields that were given', async () => {
    const { calls, inputs, run } = service([macEvent('abc', 'Dinner', at(2026, 12, 18, 19))]);
    await run('edit', 'abc', '--title', 'Supper', '--yes');
    expect(calls.at(-1)).toEqual(['--update', 'abc']);
    expect(JSON.parse(JSON.stringify(inputs.at(-1)))).toEqual({ title: 'Supper' });
  });

  it('moves an event from plain English and keeps its length', async () => {
    const { calls, inputs, run } = service([macEvent('abc', 'Dinner', at(2026, 12, 18, 19))]);
    await run('move dinner to 8pm', '--yes');
    expect(calls.at(-1)).toEqual(['--update', 'abc']);
    expect(inputs.at(-1)).toMatchObject({
      start: at(2026, 12, 18, 20).getTime() / 1000,
      end: at(2026, 12, 18, 21).getTime() / 1000
    });
  });

  it('deletes one date of a repeating event by its short ID, and says so', async () => {
    const { calls, run } = service([
      macEvent('CF3D5228-1_20261217T033000Z', 'Standup', at(2026, 12, 17, 9), { repeats: true }),
      macEvent('CF3D5228-1_20261218T033000Z', 'Standup', at(2026, 12, 18, 9), { repeats: true })
    ]);
    await run('delete', 'CF3D52_20261218', '--yes');
    expect(calls.at(-1)).toEqual(['--delete', 'CF3D5228-1_20261218T033000Z']);
    const printed = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(printed).toContain('Only this date will be deleted');
  });

  it('explains why the Mac refused a change', async () => {
    const readOnly = service([], { code: 'read-only', error: 'The calendar "Birthdays" is read-only.' });
    await expect(readOnly.mac.deleteEvent('abc')).rejects.toMatchObject({
      message: 'The calendar "Birthdays" is read-only.',
      suggestion: expect.stringContaining('--calendar')
    });
    const gone = service([], { code: 'not-found' });
    await expect(gone.mac.updateEvent('abc', { title: 'x' })).rejects.toThrow('"abc" was not found');
  });

  it.each([
    ['meet', 'sync friday 11am', '--yes'],
    ['add', 'lunch tomorrow 1pm', '--meet', '--yes'],
    ['add', 'lunch tomorrow 1pm', '--email', 'sam@example.com', '--yes'],
    ['lunch with sam@example.com tomorrow 1pm', '--yes'],
    ['--meet', 'sam@example.com', '--yes']
  ])('leaves Meet links and invites to Google: nowa %s %s', async (...args) => {
    const { calls, run } = service([]);
    await expect(run(...args)).rejects.toThrow('need Google Calendar');
    expect(calls.filter((c) => c[0] === '--create')).toHaveLength(0);
  });

  it('still answers plain-English questions', async () => {
    const { mac, calls } = service([]);
    await createCLIProgram(mac).parseAsync(['node', 'nowa', "what's on tomorrow"]);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('shows the calendar name in lists', async () => {
    const { mac } = service([macEvent('a', 'Dinner', at(2026, 12, 16, 19))]);
    const text = formatEventList(await mac.getTodayEvents(), 'Today');
    expect(text).toContain('Home');
  });
});

describe('choosing the calendar source', () => {
  let home: string;
  const google = (configured: boolean, loggedIn: boolean) => {
    const cal = new FakeCalendar();
    cal.isAuthenticated = async () => loggedIn as true;
    return Object.assign(cal, { hasCredentialsConfig: async () => configured });
  };

  beforeEach(async () => {
    home = await fs.mkdtemp(path.join(os.tmpdir(), 'nowa-test-'));
    vi.stubEnv('HOME', home);
    vi.stubEnv('NOWA_SOURCE', '');
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.rm(home, { recursive: true, force: true });
  });

  it('uses the Mac when Google was never set up', async () => {
    expect(await resolveSource(google(false, false), () => true)).toBe('mac');
  });

  it('keeps Google for people who already use it', async () => {
    expect(await resolveSource(google(true, false), () => true)).toBe('google');
    expect(await resolveSource(google(false, true), () => true)).toBe('google');
  });

  it('uses Google where Mac Calendar is not available', async () => {
    await savePrefs({ source: 'mac' });
    expect(await resolveSource(google(false, false), () => false)).toBe('google');
  });

  it('follows the saved choice, and NOWA_SOURCE over it', async () => {
    await savePrefs({ source: 'mac' });
    expect(await resolveSource(google(true, true), () => true)).toBe('mac');
    vi.stubEnv('NOWA_SOURCE', 'google');
    expect(await resolveSource(google(true, true), () => true)).toBe('google');
  });
});
