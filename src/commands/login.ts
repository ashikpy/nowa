import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';
import { AuthenticationError } from '../utils/errors.js';

export function registerLoginCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('login')
    .description('Connect to your Google Calendar account')
    .option('-f, --force', 'Sign in again even if a session exists (e.g. to switch accounts)')
    .action(async (options) => {
      const isAuth = await calendarService.isAuthenticated();

      if (isAuth && !options.force) {
        try {
          await calendarService.getTodayEvents();
          output.info('You are already logged in to Google Calendar and your session is active.');
          output.plain('Use `nowa login --force` to sign in again or switch accounts.\n');
          return;
        } catch (err: any) {
          if (err instanceof AuthenticationError) {
            output.warning('Your saved login has expired or was revoked. Signing in again...\n');
          } else {
            throw err;
          }
        }
      }

      output.plain('Connecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Google Calendar connected successfully.');
      } catch (error: any) {
        output.error(`Unable to connect to Google Calendar: ${error?.message || error}`);
        if (error?.suggestion) output.plain(`\n${error.suggestion}`);
        process.exitCode = 1;
      }
    });
}
