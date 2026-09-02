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
    .description('Check nowa configuration and connection health status')
    .action(async () => {
      output.plain('\n' + chalk.bold('📊 nowa System & Connection Status\n'));

      const configDir = path.join(os.homedir(), '.config', 'nowa');
      const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
      const configPath = path.join(configDir, 'config.json');
      const tokenPath = path.join(configDir, 'tokens.json');

      let hasConfig = false;
      let activeConfigPath = configPath;
      let clientIdConfigured = false;
      let hasNvidiaKey = false;

      for (const p of [configPath, path.join(legacyConfigDir, 'config.json')]) {
        try {
          const data = await fs.readFile(p, 'utf-8');
          const parsed = JSON.parse(data);
          hasConfig = true;
          activeConfigPath = p;
          if (parsed.clientId && !parsed.clientId.includes('your-client-id')) {
            clientIdConfigured = true;
          }
          if (parsed.nvidiaApiKey) {
            hasNvidiaKey = true;
          }
          break;
        } catch {
          // Config missing
        }
      }

      if ((process.env.NOWA_CLIENT_ID && process.env.NOWA_CLIENT_SECRET) || (process.env.GCAL_CLIENT_ID && process.env.GCAL_CLIENT_SECRET)) {
        clientIdConfigured = true;
      }
      if (process.env.NVIDIA_API_KEY) {
        hasNvidiaKey = true;
      }

      const isAuth = await calendarService.isAuthenticated().catch(() => false);

      // Render output
      output.plain(`${chalk.bold('1. OAuth Credentials:')}  ${clientIdConfigured ? chalk.green('✔ Configured') : chalk.red('✖ Missing (Run `nowa setup`)')}`);
      if (hasConfig) {
        output.plain(`   ${chalk.gray(`Config file: ${activeConfigPath}`)}`);
      }

      output.plain(`${chalk.bold('2. Google Account:')}      ${isAuth ? chalk.green('✔ Connected & Authenticated') : chalk.yellow('⚡ Not Logged In (Run `nowa login`)')}`);
      if (isAuth) {
        output.plain(`   ${chalk.gray(`Tokens stored: ${tokenPath}`)}`);
      }

      output.plain(`${chalk.bold('3. AI Event Parser:')}     ${hasNvidiaKey ? chalk.green('✔ NVIDIA NIM API Enabled') : chalk.cyan('ℹ Using Smart Local Chrono Parser')}`);

      output.plain('');
    });
}
