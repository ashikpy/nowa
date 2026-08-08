import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';

export function registerListCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('list')
    .description('List upcoming calendar events')
    .option('--today', 'Show events for today only')
    .option('--week', 'Show events for the next 7 days')
    .action(async (options) => {
      const events = await calendarService.listEvents({
        today: options.today,
        week: options.week
      });

      let title = 'Upcoming Events';
      if (options.today) title = 'Today\'s Events';
      else if (options.week) title = 'This Week\'s Events';

      output.plain(formatEventList(events, title));
    });
}
