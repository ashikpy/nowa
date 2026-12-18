import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { confirmAction, promptEditEvent } from '../ui/prompts.js';
import { printEventPreview } from '../ui/preview.js';
import { parseDateTime, parseDurationMinutes, combineEditDateTime } from '../utils/dates.js';
import { validateTitle } from '../utils/validation.js';
import { resolveCalendarId, resolveEvent } from '../utils/resolve.js';
import { UpdateEventInput } from '../types/calendar.js';
import { addDays } from 'date-fns/addDays';
import { addMinutes } from 'date-fns/addMinutes';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import chalk from 'chalk';

export function registerEditCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('edit <eventId>')
    .description('Edit an existing calendar event (full ID or the short ID shown in lists)')
    .option('--title <text>', 'New event title')
    .option('--date <date>', 'New date (keeps the current time)')
    .option('--time <time>', 'New start time (keeps the current date)')
    .option('--at <datetime>', 'New date and time combined (e.g. "tomorrow 3pm")')
    .option('--duration <time>', 'New duration (e.g. "30m", "1h30m"; keeps the current duration if omitted)')
    .option('--location <place>', 'New location ("" to clear)')
    .option('--description <text>', 'New description ("" to clear)')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (eventIdArg, options) => {
      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const existing = await resolveEvent(calendarService, eventIdArg, calendarId);
      const eventId = existing.id;

      let updateInput: UpdateEventInput = { calendarId };
      let updatedTitle = existing.title;
      let updatedStart = existing.start;
      let updatedEnd = existing.end;
      let updatedAllDay = !!existing.allDay;
      let updatedLocation = existing.location;
      let updatedDescription = existing.description;

      const hasFlagUpdates =
        options.title ||
        options.date ||
        options.time ||
        options.at ||
        options.duration ||
        options.location !== undefined ||
        options.description !== undefined;

      if (!hasFlagUpdates) {
        // Interactive edit mode
        const result = await promptEditEvent(existing);
        if (!result) {
          output.info('Event update cancelled.');
          return;
        }
        updatedTitle = result.title;
        updatedStart = result.start;
        updatedEnd = result.end;
        updatedAllDay = !!result.allDay;
        updatedLocation = result.location;
        updatedDescription = result.description;

        updateInput = {
          title: updatedTitle,
          start: updatedStart,
          end: updatedEnd,
          allDay: updatedAllDay,
          location: updatedLocation,
          description: updatedDescription,
          calendarId
        };
      } else {
        if (options.title) {
          updatedTitle = validateTitle(options.title);
          updateInput.title = updatedTitle;
        }

        const timeChanged = !!(options.at || options.time);
        const dateChanged = !!(options.at || options.date || options.time);

        if (options.at) {
          updatedStart = parseDateTime(options.at);
        } else if (options.date || options.time) {
          updatedStart = combineEditDateTime(existing.start, options.date, options.time);
        }

        if (existing.allDay && !timeChanged) {
          // Stay an all-day event: move the date and/or change the number of days
          if (options.date) {
            updatedStart = new Date(updatedStart.getFullYear(), updatedStart.getMonth(), updatedStart.getDate());
          }
          const days = options.duration
            ? Math.max(1, Math.round(parseDurationMinutes(options.duration) / 1440))
            : Math.max(1, differenceInCalendarDays(existing.end, existing.start));
          if (dateChanged || options.duration) {
            updatedEnd = addDays(updatedStart, days);
            updateInput.start = updatedStart;
            updateInput.end = updatedEnd;
            updateInput.allDay = true;
          }
        } else {
          if (existing.allDay && timeChanged) {
            updatedAllDay = false;
          }
          const existingMins = Math.round((existing.end.getTime() - existing.start.getTime()) / (1000 * 60));
          const durationMins = options.duration
            ? parseDurationMinutes(options.duration)
            : existing.allDay || existingMins <= 0
              ? 60
              : existingMins;

          if (dateChanged || options.duration) {
            updatedEnd = addMinutes(updatedStart, durationMins);
            updateInput.start = updatedStart;
            updateInput.end = updatedEnd;
            updateInput.allDay = false;
          }
        }

        if (options.location !== undefined) {
          updatedLocation = options.location;
          updateInput.location = updatedLocation;
        }

        if (options.description !== undefined) {
          updatedDescription = options.description;
          updateInput.description = updatedDescription;
        }
      }

      printEventPreview('Edit Event', {
        title: updatedTitle,
        start: updatedStart,
        end: updatedEnd,
        allDay: updatedAllDay,
        location: updatedLocation,
        description: updatedDescription
      });
      if (existing.attendees && existing.attendees.length > 0) {
        output.plain(chalk.dim(`Guests (${existing.attendees.length}) will be emailed about the change.\n`));
      }

      const confirmed = await confirmAction('Save these changes?', { yes: options.yes });
      if (!confirmed) {
        output.info('Event update cancelled.');
        return;
      }

      await calendarService.updateEvent(eventId, updateInput);
      output.success('Event updated.');
    });
}
