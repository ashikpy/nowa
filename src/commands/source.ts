import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { parseSource } from '../services/source.js';
import { output } from '../ui/output.js';
import { savePrefs } from '../utils/prefs.js';

const LABELS = { mac: 'Mac Calendar', google: 'Google Calendar' };

export function registerSourceCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('source [name]')
    .description('Show or choose where events come from: mac or google')
    .action(async (name?: string) => {
      if (!name) {
        output.plain(`Events come from: ${LABELS[calendarService.source ?? 'google']}`);
        output.plain('Change it with `nowa source mac` or `nowa source google`.');
        return;
      }
      const source = parseSource(name);
      await savePrefs({ source });
      output.success(`Events now come from ${LABELS[source]}.`);
    });
}
