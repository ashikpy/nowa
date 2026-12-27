import { Command } from 'commander';
import { addDays } from 'date-fns/addDays';
import { CalendarService } from '../services/calendar.service.js';
import { formatEventList } from '../ui/formatters.js';
import { output } from '../ui/output.js';
import { resolveCalendarId } from '../utils/resolve.js';

export function registerListCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('list')
    .alias('ls')
    .description('List calendar events (defaults to today; --week for 7 days, --all for everything upcoming)')
    .option('-a, --all', 'Show all upcoming events (next 12 months)')
    .option('--today', 'Show events for today only')
    .option('--week', 'Show events for the next 7 days')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .action(async (options) => {
      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const showAll = options.all;
      const showWeek = options.week;
      const showToday = options.today || (!showAll && !showWeek);

      let events = [];
      if (showAll) {
        const now = new Date();
        events = await calendarService.listEvents({ calendarId, timeMin: now, timeMax: addDays(now, 365) });
      } else {
        events = await calendarService.listEvents({
          calendarId,
          today: showToday,
          week: showWeek
        });
      }

      let title = "Today's events";
      if (showAll) title = 'All upcoming events';
      else if (showWeek) title = "This week's events";

      output.plain(formatEventList(events, title, { hintAll: !showAll }));
      // Only Google cuts the list off
      if (showAll && events.length >= 250 && calendarService.source !== 'mac') {
        output.warning('Showing the first 250 events only. Use --week or `nowa upcoming --days <n>` for a shorter range.');
      }
    });
}
