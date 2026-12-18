import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatSearchResults } from '../ui/formatters.js';
import { output } from '../ui/output.js';
import { ValidationError } from '../utils/errors.js';
import { resolveCalendarId } from '../utils/resolve.js';

export function registerSearchCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('search <query...>')
    .description('Search events by keyword (from 90 days ago onward)')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .action(async (queryParts: string[], options) => {
      const query = (queryParts || []).join(' ').trim();
      if (!query) {
        throw new ValidationError('Please provide a search term.', 'Example: nowa search "standup"');
      }

      const calendarId = await resolveCalendarId(calendarService, options.calendar);
      const results = await calendarService.searchEvents(query, calendarId);
      output.plain(formatSearchResults(results, query));
    });
}
