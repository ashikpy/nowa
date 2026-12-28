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
    padLine(chalk.bold.white('One-time Google setup (about 10 minutes)')),
    sep,
    padLine('In Google Cloud Console ' + chalk.bold.yellow('console.cloud.google.com') + ':'),
    padLine('1. Create a project (any name, e.g. ' + chalk.bold.cyan('nowa') + ').'),
    padLine('2. APIs & Services, Library: enable ' + chalk.bold.white('Google Calendar API') + '.'),
    padLine('3. OAuth consent screen: choose ' + chalk.bold.white('External') + ', add your email.'),
    padLine('   ' + chalk.bold.yellow('Required:') + ' click ' + chalk.bold.white('Publish app') + ', or Google blocks your login.'),
    padLine('4. Credentials, Create credentials, ' + chalk.bold.white('OAuth client ID') + ','),
    padLine('   application type ' + chalk.bold.green('Desktop app') + '.'),
    padLine('5. Paste the Client ID and Client secret below.'),
    sep,
    padLine(chalk.dim('At login Google says it "hasn\'t verified this app". That is')),
    padLine(chalk.dim('expected for your own app: click Advanced, then Go to nowa.')),
    padLine(chalk.dim('Full guide: github.com/ashikpy/nowa#oauth-20-configuration')),
    bot
  ];

  return lines.join('\n');
}

export async function runSetupWizard(calendarService?: CalendarService): Promise<boolean> {
  console.log('\n' + chalk.bold.cyan('⚙️   nowa Interactive Setup Wizard (Bring Your Own Credentials)'));
  console.log(chalk.dim('nowa talks to Google with your own OAuth client, so your data stays between you and Google.\n'));

  console.log(renderSetupInstructionsBox() + '\n');

  const shouldOpenBrowser = await confirm({
    message: 'Would you like to open Google Cloud Console in your browser now?',
    default: true
  });

  if (shouldOpenBrowser) {
    // The Calendar API page also offers to create a project, so it is the right first stop
    const url = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com';
    console.log(chalk.cyan(`Opening ${url} in your browser...\n`));
    await open(url).catch(() => {});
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
