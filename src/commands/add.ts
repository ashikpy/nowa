import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { confirmAction, promptCreateEvent } from '../ui/prompts.js';
import { printEventPreview, printSavedEvent } from '../ui/preview.js';
import { parseDateTime, parseDurationMinutes } from '../utils/dates.js';
import { validateTitle, parseEmails } from '../utils/validation.js';
import { resolveCalendarId } from '../utils/resolve.js';
import { addMinutes } from 'date-fns/addMinutes';
import { parseNaturalEvent } from '../utils/nl-parser.js';

/** Collects attendee emails from --meet [emails], --email, --with and --attendees. */
export function collectAttendees(options: any): { createMeetLink: boolean; attendees: string[] } {
  let createMeetLink = false;
  const emailInputs: (string | string[])[] = [];

  if (options.meet !== undefined && options.meet !== false) {
    createMeetLink = true;
    if (typeof options.meet === 'string' && options.meet.trim()) {
      emailInputs.push(options.meet);
    } else if (Array.isArray(options.meet)) {
      emailInputs.push(...options.meet.filter((e: string | boolean): e is string => typeof e === 'string'));
    }
  }

  if (options.email) emailInputs.push(options.email);
  if (options.with) emailInputs.push(options.with);
  if (options.attendees) emailInputs.push(options.attendees);

  return { createMeetLink, attendees: parseEmails(emailInputs) };
}

export function registerAddCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('add [title]')
    .description('Create a calendar event')
    .option('--meet [email...]', 'Add a Google Meet link and optionally invite recipient email(s)')
    .option('--email <emails...>', 'Guest email(s) to invite (space or comma-separated)')
    .option('--with <emails...>', 'Guest emails to invite')
    .option('--attendees <emails...>', 'Guest emails to invite')
    .option('--date <date>', 'Event date (e.g. 2026-08-10, "today", "tomorrow", "Friday")')
    .option('--time <time>', 'Event start time (e.g. 10:00, 10:30am, 14:00)')
    .option('--at <datetime>', 'Event date and time combined (e.g. "tomorrow 3pm", "next Friday 10:30am")')
    .option('--duration <time>', 'Event duration (e.g. "1h", "30m", "1h30m")', '1h')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('--location <place>', 'Event location')
    .option('--description <text>', 'Event description')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (titleArg, options, command: Command) => {
      const calendarId = await resolveCalendarId(calendarService, options.calendar);

      let title: string;
      let start: Date;
      let end: Date;
      let allDay = false;
      let location: string | undefined = options.location;
      let description: string | undefined = options.description;

      const { createMeetLink, attendees } = collectAttendees(options);
      const hasExplicitDateOrTime = options.date || options.time || options.at;

      if (!titleArg && !hasExplicitDateOrTime) {
        // Full interactive prompt mode
        const result = await promptCreateEvent(titleArg);
        if (!result) {
          output.info('Event creation cancelled.');
          return;
        }
        title = result.title;
        start = result.start;
        end = result.end;
        allDay = !!result.allDay;
        location = result.location;
        description = result.description;
      } else if (titleArg && !hasExplicitDateOrTime && !parseNaturalEvent(titleArg).timeGuessed) {
        // "nowa add lunch with Sam tomorrow 1pm": read the date and time from the title
        const parsed = parseNaturalEvent(titleArg);
        title = validateTitle(parsed.title);
        start = parsed.start;
        end = command.getOptionValueSource('duration') === 'cli'
          ? addMinutes(start, parseDurationMinutes(options.duration))
          : parsed.end;
        location = location ?? parsed.location;
        for (const email of parsed.emails ?? []) {
          if (!attendees.includes(email)) attendees.push(email);
        }
      } else {
        title = validateTitle(titleArg || (attendees.length > 0 ? `Meeting with ${attendees[0]}` : 'New Event'));

        let dateTimeStr = 'today 09:00';
        if (options.at) {
          dateTimeStr = options.at;
        } else if (options.date || options.time) {
          const datePart = options.date || 'today';
          const timePart = options.time || '09:00';
          dateTimeStr = `${datePart} ${timePart}`;
        }

        if (!hasExplicitDateOrTime) {
          output.info('No date or time found: using today at 9:00 AM. Add one to the title or use --at "tomorrow 3pm".');
        }

        start = parseDateTime(dateTimeStr);
        const durationMinutes = parseDurationMinutes(options.duration);
        end = addMinutes(start, durationMinutes);
      }

      if (createMeetLink || attendees.length > 0) calendarService.assertCanInvite?.();

      printEventPreview('Create Event', {
        title,
        start,
        end,
        allDay,
        location,
        description,
        meet: createMeetLink,
        attendees
      });

      const confirmed = await confirmAction('Create this event?', { yes: options.yes });
      if (!confirmed) {
        output.info('Event creation cancelled.');
        return;
      }

      const created = await calendarService.createEvent({
        title,
        start,
        end,
        allDay,
        calendarId,
        location,
        description,
        createMeetLink,
        attendees: attendees.length > 0 ? attendees : undefined
      });

      printSavedEvent('Event created', created);
    });
}
