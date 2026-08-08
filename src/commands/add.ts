import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { promptConfirm, promptCreateEvent } from '../ui/prompts.js';
import { parseDateTime, parseDurationMinutes, formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { validateTitle } from '../utils/validation.js';
import { addMinutes } from 'date-fns';
import chalk from 'chalk';

export function registerAddCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('add [title]')
    .description('Create a calendar event')
    .option('--at <time>', 'Event date and time (e.g. "tomorrow 3pm", "Friday 10:30am")')
    .option('--duration <time>', 'Event duration (e.g. "1h", "30m")', '1h')
    .option('--calendar <name>', 'Calendar to use')
    .option('--location <place>', 'Event location')
    .option('--description <text>', 'Event description')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (titleArg, options) => {
      let title: string;
      let start: Date;
      let end: Date;
      let location: string | undefined = options.location;
      let description: string | undefined = options.description;

      if (!titleArg && !options.at) {
        // Full interactive mode
        const result = await promptCreateEvent(titleArg);
        title = result.title;
        start = result.start;
        end = result.end;
        location = result.location;
        description = result.description;
      } else {
        // Quick add / Flag mode
        title = validateTitle(titleArg || 'New Event');
        start = parseDateTime(options.at || 'today 9:00 AM');
        const durationMinutes = parseDurationMinutes(options.duration);
        end = addMinutes(start, durationMinutes);
      }

      // Show confirmation preview
      output.plain(`\n${chalk.bold('Create Event')}\n`);
      output.plain(chalk.bold(title));
      output.plain(`${formatHeaderDate(start)} · ${formatTime(start)}`);
      output.plain(`Duration · ${formatDuration(start, end)}`);
      if (location) output.plain(`Location · ${location}`);
      if (description) output.plain(`Description · ${description}`);
      output.plain('');

      if (!options.yes) {
        const confirmed = await promptConfirm('Create this event?', true);
        if (!confirmed) {
          output.info('Event creation cancelled.');
          return;
        }
      }

      const created = await calendarService.createEvent({
        title,
        start,
        end,
        calendarId: options.calendar,
        location,
        description
      });

      output.plain('');
      output.success('Event created');
      output.plain('');
      output.plain(chalk.bold(created.title));
      output.plain(`${formatHeaderDate(created.start)} · ${formatTime(created.start)}`);
    });
}
