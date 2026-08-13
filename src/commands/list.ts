import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';

export function registerListCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('list')
    .alias('ls')
    .description('List calendar events (defaults to today; use --all for all upcoming events)')
    .option('-a, --all', 'Show all upcoming events instead of today only')
    .option('--today', 'Show events for today only')
    .option('--week', 'Show events for the next 7 days')
    .action(async (options) => {
      const showAll = options.all;
      const showWeek = options.week;
      const showToday = options.today || (!showAll && !showWeek);

      let events = [];
      if (showAll) {
        events = await calendarService.listEvents({});
      } else {
        events = await calendarService.listEvents({
          today: showToday,
          week: showWeek
        });
      }

      let title = 'Today\'s Events';
      if (showAll) title = 'All Upcoming Events';
      else if (showWeek) title = 'This Week\'s Events';

      output.plain(formatEventList(events, title));
    });
}
