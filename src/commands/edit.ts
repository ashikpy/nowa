import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { promptConfirm, promptEditEvent } from '../ui/prompts.js';
import { parseDateTime, parseDurationMinutes, formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { validateEventId, validateTitle } from '../utils/validation.js';
import { UpdateEventInput } from '../types/calendar.js';
import { addMinutes } from 'date-fns';
import chalk from 'chalk';

export function registerEditCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('edit <eventId>')
    .description('Edit an existing calendar event')
    .option('--title <text>', 'New event title')
    .option('--date <date>', 'New event date')
    .option('--time <time>', 'New event start time')
    .option('--at <datetime>', 'New event date and time combined')
    .option('--duration <time>', 'New event duration')
    .option('--location <place>', 'New event location')
    .option('--description <text>', 'New event description')
    .option('--calendar <id>', 'Specify calendar ID', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (eventIdArg, options) => {
      const eventId = validateEventId(eventIdArg);
      const existing = await calendarService.getEvent(eventId, options.calendar);

      let updateInput: UpdateEventInput = { calendarId: options.calendar };
      let updatedTitle = existing.title;
      let updatedStart = existing.start;
      let updatedEnd = existing.end;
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
        updatedLocation = result.location;
        updatedDescription = result.description;

        updateInput = {
          title: updatedTitle,
          start: updatedStart,
          end: updatedEnd,
          location: updatedLocation,
          description: updatedDescription,
          calendarId: options.calendar
        };
      } else {
        if (options.title) {
          updatedTitle = validateTitle(options.title);
          updateInput.title = updatedTitle;
        }

        if (options.at) {
          updatedStart = parseDateTime(options.at, existing.start);
          updateInput.start = updatedStart;
        } else if (options.date || options.time) {
          const datePart = options.date || 'today';
          const timePart = options.time || '09:00';
          updatedStart = parseDateTime(`${datePart} ${timePart}`, existing.start);
          updateInput.start = updatedStart;
        }

        if (options.duration) {
          const durMins = parseDurationMinutes(options.duration);
          updatedEnd = addMinutes(updatedStart, durMins);
          updateInput.end = updatedEnd;
        } else if ((options.at || options.date || options.time) && !options.duration) {
          const existingMins = Math.round((existing.end.getTime() - existing.start.getTime()) / (1000 * 60));
          updatedEnd = addMinutes(updatedStart, existingMins > 0 ? existingMins : 60);
          updateInput.end = updatedEnd;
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

      output.plain(`\n${chalk.bold('Edit Event')}\n`);
      output.plain(chalk.bold(updatedTitle));
      output.plain(`${formatHeaderDate(updatedStart)} · ${formatTime(updatedStart)}`);
      output.plain(`Duration · ${formatDuration(updatedStart, updatedEnd)}`);
      if (updatedLocation) output.plain(`Location · ${updatedLocation}`);
      if (updatedDescription) output.plain(`Description · ${updatedDescription}`);
      output.plain('');

      if (!options.yes) {
        const confirmed = await promptConfirm('Save these changes?', true);
        if (!confirmed) {
          output.info('Event update cancelled.');
          return;
        }
      }

      await calendarService.updateEvent(eventId, updateInput);
      output.success('Event updated successfully.');
    });
}
