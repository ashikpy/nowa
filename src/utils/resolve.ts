import { addDays } from 'date-fns/addDays';
import { subDays } from 'date-fns/subDays';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { EventNotFoundError, ValidationError } from './errors.js';
import { validateEventId } from './validation.js';
import { formatShortDateTime } from './dates.js';

/**
 * Accepts a calendar ID ("primary", "team@group.calendar.google.com") or a
 * calendar name as shown in `nowa calendars`, and returns the calendar ID.
 */
export async function resolveCalendarId(service: CalendarService, idOrName?: string): Promise<string> {
  const value = (idOrName || 'primary').trim();
  if (!value || value === 'primary' || value.includes('@')) {
    return value || 'primary';
  }

  const calendars = await service.listCalendars();
  const byId = calendars.find((c) => c.id === value);
  if (byId) return byId.id;

  const byName = calendars.filter((c) => c.summary.toLowerCase() === value.toLowerCase());
  if (byName.length === 1) return byName[0].id;

  const list = calendars.map((c) => `  ${c.summary}  (${c.id})`).join('\n');
  if (byName.length > 1) {
    throw new ValidationError(
      `More than one calendar is named "${value}".`,
      `Use the calendar ID instead:\n\n${list}`
    );
  }
  throw new ValidationError(`No calendar named "${value}".`, `Your calendars:\n\n${list}`);
}

/**
 * Short, stable ID shown in lists. Recurring instances keep their date suffix so
 * each occurrence stays distinguishable: "abc123_20261218".
 */
export function shortEventId(id: string): string {
  const [base, instance] = id.split('_');
  return instance ? `${base.slice(0, 6)}_${instance.slice(0, 8)}` : id.slice(0, 8);
}

/**
 * Finds an event by its full ID, or by the short ID / ID prefix shown in lists.
 */
export async function resolveEvent(
  service: CalendarService,
  idOrPrefix: string,
  calendarId: string
): Promise<CalendarEvent> {
  const id = validateEventId(idOrPrefix);

  try {
    return await service.getEvent(id, calendarId);
  } catch (err) {
    if (!(err instanceof EventNotFoundError)) throw err;
  }

  const now = new Date();
  const events = await service.listEvents({
    calendarId,
    timeMin: subDays(now, 30),
    timeMax: addDays(now, 365)
  });
  const matches = events.filter((e) => e.id.startsWith(id) || shortEventId(e.id) === id);

  if (matches.length === 1) return matches[0];
  if (matches.length === 0) throw new EventNotFoundError(id);

  throw new ValidationError(
    `The ID "${id}" matches ${matches.length} events.`,
    'Use more of the ID:\n\n' +
      matches
        .slice(0, 10)
        .map((e) => `  ${e.id}  ${e.title} (${formatShortDateTime(e.start)})`)
        .join('\n')
  );
}
