import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { promptConfirm } from '../ui/prompts.js';
import { parseDateTime, parseDurationMinutes, formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { validateTitle, parseEmails, isValidEmail } from '../utils/validation.js';
import { addMinutes } from 'date-fns';
import chalk from 'chalk';

export function registerMeetCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('meet [target...]')
    .description('Quickly create a Google Meet event and send email invite to recipient')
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

      let rawTitle = titleParts.join(' ').trim();
      if (!rawTitle) {
        if (attendees.length > 0) {
          rawTitle = `Google Meet with ${attendees.join(', ')}`;
        } else {
          rawTitle = 'Google Meet';
        }
      }

      const title = validateTitle(rawTitle);

      let dateTimeStr = 'today 09:00';
      if (options.at) {
        dateTimeStr = options.at;
      } else if (options.date || options.time) {
        const datePart = options.date || 'today';
        const timePart = options.time || '09:00';
        dateTimeStr = `${datePart} ${timePart}`;
      }

      const start = parseDateTime(dateTimeStr);
      const durationMinutes = parseDurationMinutes(options.duration);
      const end = addMinutes(start, durationMinutes);

      // Show preview
      output.plain(`\n${chalk.bold('Create Google Meet')}\n`);
      output.plain(chalk.bold(title));
      output.plain(`${formatHeaderDate(start)} · ${formatTime(start)}`);
      output.plain(`Duration · ${formatDuration(start, end)}`);
      output.plain(`Google Meet · ${chalk.cyan('Auto-generated link will be created')}`);
      if (attendees.length > 0) {
        output.plain(`Attendees · ${attendees.join(', ')} ${chalk.dim('(Email invite will be sent)')}`);
      }
      if (options.location) output.plain(`Location · ${options.location}`);
      if (options.description) output.plain(`Description · ${options.description}`);
      output.plain('');

      if (!options.yes) {
        const confirmed = await promptConfirm('Create Google Meet event?', true);
        if (!confirmed) {
          output.info('Google Meet creation cancelled.');
          return;
        }
      }

      const created = await calendarService.createEvent({
        title,
        start,
        end,
        calendarId: options.calendar,
        location: options.location,
        description: options.description,
        createMeetLink: true,
        attendees: attendees.length > 0 ? attendees : undefined
      });

      output.plain('');
      output.success('Google Meet event created');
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
