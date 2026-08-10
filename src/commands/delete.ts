import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { promptConfirm } from '../ui/prompts.js';
import { formatHeaderDate, formatTime } from '../utils/dates.js';
import { validateEventId } from '../utils/validation.js';
import chalk from 'chalk';

export function registerDeleteCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('delete <eventId>')
    .description('Delete a calendar event')
    .option('--calendar <id>', 'Specify calendar ID', 'primary')
    .option('-y, --yes', 'Skip confirmation dialog')
    .action(async (eventIdArg, options) => {
      const eventId = validateEventId(eventIdArg);
      const existing = await calendarService.getEvent(eventId, options.calendar);

      output.plain(`\n${chalk.bold('Delete Event')}\n`);
      output.plain(chalk.bold(existing.title));
      output.plain(`${formatHeaderDate(existing.start)} · ${formatTime(existing.start)}`);
      output.plain('');
      output.warning('This action cannot be undone.');
      output.plain('');

      if (!options.yes) {
        const confirmed = await promptConfirm('Delete this event?', false);
        if (!confirmed) {
          output.info('Event deletion cancelled.');
          return;
        }
      }

      await calendarService.deleteEvent(eventId, options.calendar);
      output.success('Event deleted.');
    });
}
