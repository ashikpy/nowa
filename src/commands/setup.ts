import { Command } from 'commander';
import { input, confirm } from '@inquirer/prompts';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import chalk from 'chalk';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export async function runSetupWizard(calendarService?: CalendarService): Promise<boolean> {
  console.log('\n' + chalk.bold.cyan('⚙️  gcal Interactive Setup Wizard'));
  console.log(chalk.gray('Configure your Google Calendar API credentials step-by-step.\n'));

  const configDir = path.join(os.homedir(), '.config', 'gcal');
  const configPath = path.join(configDir, 'config.json');

  let existingConfig: any = {};
  try {
    const data = await fs.readFile(configPath, 'utf-8');
    existingConfig = JSON.parse(data);
  } catch {
    // Config doesn't exist yet
  }

  const clientId = await input({
    message: 'Google OAuth Client ID:',
    default: existingConfig.clientId || undefined,
    validate: (val) => {
      if (!val || !val.trim()) return 'Client ID cannot be empty.';
      if (!val.includes('.apps.googleusercontent.com') && !val.includes('apps.googleusercontent.com')) {
        return 'Warning: Google Client IDs typically end with .apps.googleusercontent.com';
      }
      return true;
    }
  });

  const clientSecret = await input({
    message: 'Google OAuth Client Secret:',
    default: existingConfig.clientSecret || undefined,
    validate: (val) => {
      if (!val || !val.trim()) return 'Client Secret cannot be empty.';
      return true;
    }
  });

  const nvidiaApiKey = await input({
    message: 'NVIDIA API Key for AI features (Optional, press Enter to skip):',
    default: existingConfig.nvidiaApiKey || ''
  });

  const configData: Record<string, string> = {
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim()
  };

  if (nvidiaApiKey && nvidiaApiKey.trim()) {
    configData.nvidiaApiKey = nvidiaApiKey.trim();
  }

  try {
    await fs.mkdir(configDir, { recursive: true });
    await fs.writeFile(configPath, JSON.stringify(configData, null, 2), { mode: 0o600 });
    output.success(`Configuration saved securely to ${configPath}`);
  } catch (err: any) {
    output.error(`Failed to save configuration: ${err?.message || err}`);
    return false;
  }

  if (calendarService) {
    output.plain('');
    const shouldLogin = await confirm({
      message: 'Would you like to log in to your Google Calendar now?',
      default: true
    });

    if (shouldLogin) {
      output.plain('\nConnecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Setup & Google Calendar login completed successfully!');
      } catch (error: any) {
        output.error(`Unable to complete login: ${error?.message || error}`);
      }
    }
  }

  return true;
}

export function registerSetupCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('setup')
    .alias('config')
    .alias('init')
    .description('Interactive setup wizard to configure Google OAuth credentials & keys')
    .action(async () => {
      await runSetupWizard(calendarService);
    });
}
