import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';

export function registerTodayCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('today')
    .description('List events for today')
    .option('--calendar <id>', 'Specify calendar ID', 'primary')
    .action(async (options) => {
      const events = await calendarService.getTodayEvents(options.calendar);
      output.plain(formatEventList(events, "Today's Events"));
    });
}
