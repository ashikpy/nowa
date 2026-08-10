import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';

export function registerUpcomingCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('upcoming')
    .description('List upcoming events for the next 7 days')
    .option('--days <number>', 'Number of days ahead to search', '7')
    .option('--calendar <id>', 'Specify calendar ID', 'primary')
    .action(async (options) => {
      const days = parseInt(options.days, 10) || 7;
      const events = await calendarService.getUpcomingEvents(options.calendar, days);
      output.plain(formatEventList(events, `Upcoming Events (Next ${days} Days)`));
    });
}
