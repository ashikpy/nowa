import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';
import { resolveCalendarId } from '../utils/resolve.js';

export function registerTodayCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('today')
    .description('List events for today')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .action(async (options) => {
      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const events = await calendarService.getTodayEvents(calendarId);
      output.plain(formatEventList(events, "Today's events"));
    });
}
