import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatCalendarList } from '../ui/formatters.js';
import { output } from '../ui/output.js';

export function registerCalendarsCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('calendars')
    .description('List your Google Calendars (use a name or ID with --calendar)')
    .action(async () => {
      const calendars = await calendarService.listCalendars();
      output.plain(formatCalendarList(calendars));
    });
}
