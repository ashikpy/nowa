import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerLoginCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('login')
    .description('Connect to your Google Calendar account')
    .option('-f, --force', 'Force re-authentication and overwrite existing login session')
    .action(async (options) => {
      if (!options.force) {
        const isAuth = await calendarService.isAuthenticated();
        if (isAuth) {
          output.info('Existing session found. Re-authenticating to update credentials...');
        }
      }

      // Always clear existing tokens on login attempt
      await calendarService.logout().catch(() => {});

      output.plain('Connecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Google Calendar connected successfully.');
      } catch (error: any) {
        output.error(`Unable to connect to Google Calendar: ${error?.message || error}\n\nPlease try again.`);
      }
    });
}
