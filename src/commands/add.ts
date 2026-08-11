import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { handleAiEventCreation } from './ai.js';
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
    .option('--ai <prompt>', 'Use AI (NVIDIA NIM Llama 3.1) to parse natural language event prompt')
    .option('--date <date>', 'Event date (e.g. 2026-08-10, "today", "tomorrow", "Friday")')
    .option('--time <time>', 'Event start time (e.g. 10:00, 10:30am, 14:00)')
    .option('--at <datetime>', 'Event date and time combined (e.g. "tomorrow 3pm", "Friday 10:30am")')
    .option('--duration <time>', 'Event duration (e.g. "1h", "30m", "1.5h")', '1h')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('--location <place>', 'Event location')
    .option('--description <text>', 'Event description')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (titleArg, options) => {
      if (options.ai) {
        const fullPrompt = titleArg ? `${titleArg} ${options.ai}` : options.ai;
        await handleAiEventCreation(fullPrompt, calendarService, options);
        return;
      }

      let title: string;
      let start: Date;
      let end: Date;
      let location: string | undefined = options.location;
      let description: string | undefined = options.description;

      const hasExplicitDateOrTime = options.date || options.time || options.at;

      if (!titleArg && !hasExplicitDateOrTime) {
        // Full interactive prompt mode
        const result = await promptCreateEvent(titleArg);
        title = result.title;
        start = result.start;
        end = result.end;
        location = result.location;
        description = result.description;
      } else {
        title = validateTitle(titleArg || 'New Event');

        let dateTimeStr = 'today 09:00';
        if (options.at) {
          dateTimeStr = options.at;
        } else if (options.date || options.time) {
          const datePart = options.date || 'today';
          const timePart = options.time || '09:00';
          dateTimeStr = `${datePart} ${timePart}`;
        }

        start = parseDateTime(dateTimeStr);
        const durationMinutes = parseDurationMinutes(options.duration);
        end = addMinutes(start, durationMinutes);
      }

      // Show preview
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
      output.plain(`${chalk.bold(created.title)} ${chalk.dim(`(id: ${created.id})`)}`);
      output.plain(`${formatHeaderDate(created.start)} · ${formatTime(created.start)}`);
    });
}
