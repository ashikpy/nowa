import { Command } from 'commander';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import chalk from 'chalk';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerStatusCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('status')
    .alias('health')
    .description('Check gcal configuration and connection health status')
    .action(async () => {
      output.plain('\n' + chalk.bold('📊 gcal System & Connection Status\n'));

      const configDir = path.join(os.homedir(), '.config', 'gcal');
      const configPath = path.join(configDir, 'config.json');
      const tokenPath = path.join(configDir, 'tokens.json');

      let hasConfig = false;
      let clientIdConfigured = false;
      let hasNvidiaKey = false;

      try {
        const data = await fs.readFile(configPath, 'utf-8');
        const parsed = JSON.parse(data);
        hasConfig = true;
        if (parsed.clientId && !parsed.clientId.includes('your-client-id')) {
          clientIdConfigured = true;
        }
        if (parsed.nvidiaApiKey) {
          hasNvidiaKey = true;
        }
      } catch {
        // Config missing
      }

      if (process.env.GCAL_CLIENT_ID && process.env.GCAL_CLIENT_SECRET) {
        clientIdConfigured = true;
      }
      if (process.env.NVIDIA_API_KEY) {
        hasNvidiaKey = true;
      }

      const isAuth = await calendarService.isAuthenticated().catch(() => false);

      // Render output
      output.plain(`${chalk.bold('1. OAuth Credentials:')}  ${clientIdConfigured ? chalk.green('✔ Configured') : chalk.red('✖ Missing (Run `gcal setup`)')}`);
      if (hasConfig) {
        output.plain(`   ${chalk.gray(`Config file: ${configPath}`)}`);
      }

      output.plain(`${chalk.bold('2. Google Account:')}      ${isAuth ? chalk.green('✔ Connected & Authenticated') : chalk.yellow('⚡ Not Logged In (Run `gcal login`)')}`);
      if (isAuth) {
        output.plain(`   ${chalk.gray(`Tokens stored: ${tokenPath}`)}`);
      }

      output.plain(`${chalk.bold('3. AI Event Parser:')}     ${hasNvidiaKey ? chalk.green('✔ NVIDIA NIM API Enabled') : chalk.cyan('ℹ Using Smart Local Chrono Parser')}`);

      output.plain('');
    });
}
