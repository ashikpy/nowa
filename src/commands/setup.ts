import { Command } from 'commander';
import { input, confirm, password } from '@inquirer/prompts';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import chalk from 'chalk';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

import open from 'open';

import { visibleWidth as getDisplayWidth } from '../ui/text.js';

function renderSetupInstructionsBox(innerWidth = 62): string {
  const top = chalk.cyan(`┌${'─'.repeat(innerWidth + 2)}┐`);
  const sep = chalk.cyan(`├${'─'.repeat(innerWidth + 2)}┤`);
  const bot = chalk.cyan(`└${'─'.repeat(innerWidth + 2)}┘`);

  const padLine = (content: string) => {
    const visLen = getDisplayWidth(content);
    const pad = Math.max(0, innerWidth - visLen);
    return chalk.cyan('│ ') + content + ' '.repeat(pad) + chalk.cyan(' │');
  };

  const lines = [
    top,
    padLine(chalk.bold.white('🚀 HOW TO GET FREE GOOGLE OAUTH CREDENTIALS (30s):')),
    sep,
    padLine('1. Go to Google Cloud Console:'),
    padLine('   ' + chalk.bold.yellow('https://console.cloud.google.com/apis/credentials')),
    padLine('2. Click ' + chalk.bold.white('"+ CREATE CREDENTIALS"') + ' ➔ ' + chalk.bold.white('"OAuth client ID"')),
    padLine('3. Select Application type: ' + chalk.bold.green('"Desktop App"') + ' (name it ' + chalk.bold.cyan('"nowa"') + ')'),
    padLine('4. Copy and paste your Client ID & Secret below!'),
    sep,
    padLine(chalk.dim('Tip: in "OAuth consent screen", click "Publish app" so Google')),
    padLine(chalk.dim('does not log you out every 7 days (Testing mode does).')),
    bot
  ];

  return lines.join('\n');
}

export async function runSetupWizard(calendarService?: CalendarService): Promise<boolean> {
  console.log('\n' + chalk.bold.cyan('⚙️   nowa Interactive Setup Wizard (Bring Your Own Credentials)'));
  console.log(chalk.dim('Configure your personal Google OAuth Desktop credentials in 30 seconds.\n'));

  console.log(renderSetupInstructionsBox() + '\n');

  const shouldOpenBrowser = await confirm({
    message: 'Would you like to open Google Cloud Console in your browser now?',
    default: true
  });

  if (shouldOpenBrowser) {
    console.log(chalk.cyan('Opening https://console.cloud.google.com/apis/credentials in your browser...\n'));
    await open('https://console.cloud.google.com/apis/credentials').catch(() => {});
  }

  const configDir = path.join(os.homedir(), '.config', 'nowa');
  const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
  const configPath = path.join(configDir, 'config.json');

  let existingConfig: Record<string, any> = {};
  for (const p of [configPath, path.join(legacyConfigDir, 'config.json')]) {
    try {
      const data = await fs.readFile(p, 'utf-8');
      existingConfig = JSON.parse(data);
      if (existingConfig.clientId) break;
    } catch {
      // Ignore
    }
  }

  const clientId = (
    await input({
      message: 'Google OAuth Client ID:',
      default: existingConfig.clientId || undefined,
      validate: (val) => {
        if (!val || !val.trim()) return 'Client ID cannot be empty.';
        return true;
      }
    })
  ).trim();

  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    output.warning('Google Client IDs usually end with ".apps.googleusercontent.com". Double-check you copied the Client ID.');
  }

  const hasSecret = !!existingConfig.clientSecret;
  const clientSecretInput = await password({
    message: hasSecret ? 'Google OAuth Client Secret (press Enter to keep the saved one):' : 'Google OAuth Client Secret:',
    mask: '*',
    validate: (val) => {
      if ((!val || !val.trim()) && !hasSecret) return 'Client Secret cannot be empty.';
      return true;
    }
  });
  const clientSecret = clientSecretInput.trim() || existingConfig.clientSecret;

  // Keep any other settings already in the file (an old NVIDIA key is no longer used)
  const configData: Record<string, any> = { ...existingConfig, clientId, clientSecret };
  delete configData.nvidiaApiKey;

  try {
    await fs.mkdir(configDir, { recursive: true });
    await fs.writeFile(configPath, JSON.stringify(configData, null, 2), { mode: 0o600 });
    output.success(`Configuration saved to ${configPath} (readable only by you)`);
  } catch (err: any) {
    output.error(`Failed to save configuration: ${err?.message || err}`);
    process.exitCode = 1;
    return false;
  }

  if (calendarService) {
    output.plain('');
    const shouldLogin = await confirm({
      message: 'Would you like to connect and log in to your Google Calendar now?',
      default: true
    });

    if (shouldLogin) {
      output.plain('\nConnecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Setup & Google Calendar authentication completed successfully!');
      } catch (error: any) {
        output.error(`Unable to complete login: ${error?.message || error}`);
        if (error?.suggestion) output.plain(`\n${error.suggestion}`);
        process.exitCode = 1;
        return false;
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
