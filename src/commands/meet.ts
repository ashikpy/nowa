import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { output } from '../ui/output.js';
import { confirmAction } from '../ui/prompts.js';
import { printEventPreview, printSavedEvent } from '../ui/preview.js';
import { parseDateTime, parseDurationMinutes, instantMeetingWindow } from '../utils/dates.js';
import { validateTitle, parseEmails, isValidEmail } from '../utils/validation.js';
import { resolveCalendarId } from '../utils/resolve.js';
import { addMinutes } from 'date-fns/addMinutes';
import { parseNaturalEvent } from '../utils/nl-parser.js';

/**
 * Shared flow for creating a Google Meet event: preview, confirm, create, print.
 * Used by `nowa meet` and `nowa --meet`.
 */
export async function createMeetEvent(
  calendarService: CalendarService,
  input: {
    title?: string;
    attendees: string[];
    start?: Date;
    end?: Date;
    calendarId?: string;
    location?: string;
    description?: string;
    yes?: boolean;
  }
): Promise<CalendarEvent | null> {
  calendarService.assertCanInvite?.();
  const window = input.start && input.end ? { start: input.start, end: input.end } : instantMeetingWindow();
  const title = validateTitle(
    input.title || (input.attendees.length > 0 ? `Google Meet with ${input.attendees.join(', ')}` : 'Google Meet')
  );

  printEventPreview('Create Google Meet', {
    title,
    start: window.start,
    end: window.end,
    meet: true,
    attendees: input.attendees,
    location: input.location,
    description: input.description
  });

  const confirmed = await confirmAction(
    input.attendees.length > 0 ? 'Create this meeting and send the invites?' : 'Create this meeting?',
    { yes: input.yes }
  );
  if (!confirmed) {
    output.info('Google Meet creation cancelled.');
    return null;
  }

  const created = await calendarService.createEvent({
    title,
    start: window.start,
    end: window.end,
    calendarId: input.calendarId || 'primary',
    location: input.location,
    description: input.description,
    createMeetLink: true,
    attendees: input.attendees.length > 0 ? input.attendees : undefined
  });

  printSavedEvent('Google Meet event created', created);
  return created;
}

export function registerMeetCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('meet [target...]')
    .description('Create a Google Meet event (starts in a few minutes unless you give a time) and invite guests')
    .option('--email <emails...>', 'Guest email(s) to invite (space or comma-separated)')
    .option('--with <emails...>', 'Guest emails to invite')
    .option('--attendees <emails...>', 'Guest emails to invite')
    .option('--date <date>', 'Event date (e.g. 2026-08-10, "today", "tomorrow", "Friday")')
    .option('--time <time>', 'Event start time (e.g. 10:00, 10:30am, 14:00)')
    .option('--at <datetime>', 'Event date and time combined (e.g. "tomorrow 3pm", "Friday 10:30am")')
    .option('--duration <time>', 'Event duration (default: 30m for instant meetings, 1h otherwise)')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('--location <place>', 'Event location')
    .option('--description <text>', 'Event description')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (targetParts: string[] = [], options) => {
      const emailInputs: (string | string[])[] = [];
      const titleParts: string[] = [];

      for (const part of targetParts) {
        if (isValidEmail(part)) {
          emailInputs.push(part);
        } else {
          titleParts.push(part);
        }
      }

      if (options.email) emailInputs.push(options.email);
      if (options.with) emailInputs.push(options.with);
      if (options.attendees) emailInputs.push(options.attendees);

      const attendees = parseEmails(emailInputs);
      const calendarId = await resolveCalendarId(calendarService, options.calendar);

      let title = titleParts.join(' ').trim() || undefined;
      let start: Date | undefined;
      let end: Date | undefined;
      const parsed = title && !(options.at || options.date || options.time) ? parseNaturalEvent(title) : undefined;
      if (parsed && !parsed.timeGuessed) {
        // "nowa meet design sync friday 11am": read the date and time from the title
        title = parsed.title;
        start = parsed.start;
        end = options.duration ? addMinutes(start, parseDurationMinutes(options.duration)) : parsed.end;
      } else if (options.at || options.date || options.time) {
        const dateTimeStr = options.at || `${options.date || 'today'} ${options.time || '09:00'}`;
        start = parseDateTime(dateTimeStr);
        end = addMinutes(start, parseDurationMinutes(options.duration || '1h'));
      } else if (options.duration) {
        const window = instantMeetingWindow(new Date(), parseDurationMinutes(options.duration));
        start = window.start;
        end = window.end;
      }

      await createMeetEvent(calendarService, {
        title,
        attendees,
        start,
        end,
        calendarId,
        location: options.location,
        description: options.description,
        yes: options.yes
      });
    });
}
