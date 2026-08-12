import { Command } from 'commander';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerResetCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('reset')
    .description('Reset all stored credentials, tokens, and configuration to start from scratch')
    .action(async () => {
      const configDir = path.join(os.homedir(), '.config', 'gcal');
      try {
        await calendarService.logout().catch(() => {});
        await fs.rm(configDir, { recursive: true, force: true });
        output.success('gcal has been completely reset. All stored credentials and tokens have been removed.');
        output.plain('Run `gcal setup` whenever you are ready to configure gcal again.\n');
      } catch (err: any) {
        output.error(`Failed to reset configuration directory: ${err?.message || err}`);
      }
    });
}
