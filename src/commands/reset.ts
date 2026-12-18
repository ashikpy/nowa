import { Command } from 'commander';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { confirmAction } from '../ui/prompts.js';

export async function resetConfiguration(calendarService: CalendarService): Promise<boolean> {
  const configDir = path.join(os.homedir(), '.config', 'nowa');
  const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
  try {
    await calendarService.logout().catch(() => {});
    await fs.rm(configDir, { recursive: true, force: true });
    await fs.rm(legacyConfigDir, { recursive: true, force: true });
    return true;
  } catch (err: any) {
    output.error(`Failed to reset configuration: ${err?.message || err}`);
    process.exitCode = 1;
    return false;
  }
}

export function registerResetCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('reset')
    .description('Remove all stored credentials, tokens, and settings to start from scratch')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (options) => {
      output.warning('This deletes your saved Google OAuth credentials, login tokens and settings');
      output.plain('  (~/.config/nowa and ~/.config/gcal). Your calendar events are not touched.\n');

      const confirmed = await confirmAction('Reset nowa completely?', { yes: options.yes, defaultYes: false });
      if (!confirmed) {
        output.info('Reset cancelled.');
        return;
      }

      if (await resetConfiguration(calendarService)) {
        output.success('nowa has been reset. All stored credentials and tokens were removed.');
        output.plain('Run `nowa setup` whenever you are ready to configure nowa again.\n');
      }
    });
}
