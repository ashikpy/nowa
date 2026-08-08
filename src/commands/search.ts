import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { formatSearchResults } from '../ui/formatters.js';
import { output } from '../ui/output.js';
import { ValidationError } from '../utils/errors.js';

export function registerSearchCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('search <query>')
    .description('Search calendar events by keyword')
    .action(async (query: string) => {
      if (!query || !query.trim()) {
        throw new ValidationError('Please provide a search term.', 'Example: gcal search "project"');
      }

      const results = await calendarService.searchEvents(query.trim());
      output.plain(formatSearchResults(results, query.trim()));
    });
}
