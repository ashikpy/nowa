import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';
import { resolveCalendarId } from '../utils/resolve.js';
import { ValidationError } from '../utils/errors.js';

export function registerUpcomingCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('upcoming')
    .description('List upcoming events (next 7 days by default)')
    .option('--days <number>', 'Number of days ahead to show', '7')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .action(async (options) => {
      const days = Number(options.days);
      if (!Number.isInteger(days) || days < 1 || days > 366) {
        throw new ValidationError(`--days must be a whole number from 1 to 366 (got "${options.days}").`);
      }
      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const events = await calendarService.getUpcomingEvents(calendarId, days);
      output.plain(formatEventList(events, `Upcoming events (next ${days} ${days === 1 ? 'day' : 'days'})`));
    });
}
