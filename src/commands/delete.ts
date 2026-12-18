import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { output } from '../ui/output.js';
import { confirmAction } from '../ui/prompts.js';
import { formatHeaderDate, formatEventTime } from '../utils/dates.js';
import { resolveCalendarId, resolveEvent } from '../utils/resolve.js';
import chalk from 'chalk';

/** Shows the event, asks (default: No), deletes. Returns true if deleted. */
export async function confirmAndDeleteEvent(
  calendarService: CalendarService,
  event: CalendarEvent,
  calendarId: string,
  options: { yes?: boolean } = {}
): Promise<boolean> {
  output.plain(`\n${chalk.bold('Delete Event')}\n`);
  output.plain(chalk.bold(event.title));
  output.plain(`${formatHeaderDate(event.start)} · ${formatEventTime(event)}`);
  output.plain(chalk.dim(`id: ${event.id}`));
  output.plain('');
  if (event.attendees && event.attendees.length > 0) {
    output.plain(chalk.dim(`Guests (${event.attendees.length}) will get a cancellation email.`));
  }
  output.warning('This action cannot be undone.');
  output.plain('');

  const confirmed = await confirmAction(`Delete "${event.title}"?`, { yes: options.yes, defaultYes: false });
  if (!confirmed) {
    output.info('Event deletion cancelled.');
    return false;
  }

  await calendarService.deleteEvent(event.id, calendarId);
  output.success(`Deleted "${event.title}".`);
  return true;
}

export function registerDeleteCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('delete <eventId>')
    .description('Delete a calendar event (full ID or the short ID shown in lists)')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (eventIdArg, options) => {
      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const existing = await resolveEvent(calendarService, eventIdArg, calendarId);
      await confirmAndDeleteEvent(calendarService, existing, calendarId, { yes: options.yes });
    });
}
