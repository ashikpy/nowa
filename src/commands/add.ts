import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { handleAiEventCreation } from './ai.js';
import { output } from '../ui/output.js';
import { promptConfirm, promptCreateEvent } from '../ui/prompts.js';
import { parseDateTime, parseDurationMinutes, formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { validateTitle, parseEmails, isValidEmail } from '../utils/validation.js';
import { addMinutes } from 'date-fns';
import chalk from 'chalk';

export function registerAddCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('add [title]')
    .description('Create a calendar event')
    .option('--ai <prompt>', 'Use AI (NVIDIA NIM Llama 3.1) to parse natural language event prompt')
    .option('--meet [email...]', 'Auto-create Google Meet link and optionally invite recipient email(s)')
    .option('--email <emails...>', 'Attendee email(s) to invite (supports multiple space or comma-separated emails)')
    .option('--with <emails...>', 'Attendee emails to invite')
    .option('--attendees <emails...>', 'Attendee emails to invite')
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

      let createMeetLink = false;
      const emailInputs: (string | string[])[] = [];

      if (options.meet !== undefined) {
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

      const attendees = parseEmails(emailInputs);
      if (attendees.length > 0) {
        createMeetLink = true;
      }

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
        location = result.location;
        description = result.description;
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

        start = parseDateTime(dateTimeStr);
        const durationMinutes = parseDurationMinutes(options.duration);
        end = addMinutes(start, durationMinutes);
      }

      // Show preview
      output.plain(`\n${chalk.bold('Create Event')}\n`);
      output.plain(chalk.bold(title));
      output.plain(`${formatHeaderDate(start)} · ${formatTime(start)}`);
      output.plain(`Duration · ${formatDuration(start, end)}`);
      if (createMeetLink) output.plain(`Google Meet · ${chalk.cyan('Auto-generated link will be created')}`);
      if (attendees.length > 0) output.plain(`Attendees · ${attendees.join(', ')} ${chalk.dim('(Email invite will be sent)')}`);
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
        description,
        createMeetLink,
        attendees: attendees.length > 0 ? attendees : undefined
      });

      output.plain('');
      output.success('Event created');
      output.plain('');
      output.plain(`${chalk.bold(created.title)} ${chalk.dim(`(id: ${created.id})`)}`);
      output.plain(`${formatHeaderDate(created.start)} · ${formatTime(created.start)}`);
      if (created.meetLink) {
        output.plain(`Google Meet · ${chalk.cyan(created.meetLink)}`);
      }
      if (created.attendees && created.attendees.length > 0) {
        output.plain(`Attendees · ${created.attendees.join(', ')} ${chalk.dim('(Email invite sent)')}`);
      }
    });
}
