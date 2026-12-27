import { Command } from 'commander';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import chalk from 'chalk';
import { CalendarService } from '../services/calendar.service.js';
import { MacCalendarService } from '../services/mac-calendar.service.js';
import { output } from '../ui/output.js';
import { AuthenticationError } from '../utils/errors.js';

/** Prints configuration and connection health. Verifies the login with a real API call. */
export async function printStatus(calendarService: CalendarService): Promise<void> {
  output.plain('\n' + chalk.bold('nowa status\n'));

  if (calendarService instanceof MacCalendarService) {
    const permission = await calendarService.permission();
    const access =
      permission === 'allowed'
        ? chalk.green('✔ Allowed')
        : permission === 'not-asked'
          ? chalk.yellow('Not asked yet (run `nowa today`)')
          : chalk.red('✖ Not allowed (System Settings > Privacy & Security > Calendars)');
    output.plain(`${chalk.bold('1. Events from:')}      Mac Calendar`);
    output.plain(`${chalk.bold('2. Calendar access:')}  ${access}\n`);
    return;
  }

  const configDir = path.join(os.homedir(), '.config', 'nowa');
  const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
  const configPath = path.join(configDir, 'config.json');
  const tokenPath = path.join(configDir, 'tokens.json');

  let activeConfigPath: string | null = null;
  for (const p of [configPath, path.join(legacyConfigDir, 'config.json')]) {
    try {
      await fs.access(p);
      activeConfigPath = p;
      break;
    } catch {
      // Config missing
    }
  }

  const clientIdConfigured = calendarService.hasCredentialsConfig ? await calendarService.hasCredentialsConfig() : true;

  let accountLine: string;
  const hasTokens = await calendarService.isAuthenticated().catch(() => false);
  if (!hasTokens) {
    accountLine = chalk.yellow('Not logged in (run `nowa login`)');
  } else {
    try {
      await calendarService.getTodayEvents();
      accountLine = chalk.green('✔ Connected');
    } catch (err: any) {
      accountLine =
        err instanceof AuthenticationError
          ? chalk.red('✖ Login expired or revoked (run `nowa login --force`)')
          : chalk.yellow(`⚠ Could not reach Google Calendar: ${err?.message || err}`);
    }
  }

  output.plain(`${chalk.bold('1. OAuth credentials:')}  ${clientIdConfigured ? chalk.green('✔ Configured') : chalk.red('✖ Missing (run `nowa setup`)')}`);
  if (activeConfigPath) {
    output.plain(`   ${chalk.gray(`Config file: ${activeConfigPath}`)}`);
  }

  output.plain(`${chalk.bold('2. Google account:')}     ${accountLine}`);
  if (hasTokens) {
    output.plain(`   ${chalk.gray(`Tokens stored: ${tokenPath}`)}`);
  }


  output.plain('');
}

export function registerStatusCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('status')
    .alias('health')
    .description('Check nowa configuration and connection health')
    .action(async () => {
      await printStatus(calendarService);
    });
}
