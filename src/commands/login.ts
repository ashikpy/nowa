import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerLoginCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('login')
    .description('Connect to your Google Calendar account')
    .option('-f, --force', 'Force re-authentication and overwrite existing login session')
    .action(async (options) => {
      const isAuth = await calendarService.isAuthenticated();

      if (isAuth && !options.force) {
        output.info('You are already logged in to Google Calendar.');
        output.plain('Use `gcal login --force` if you want to re-authenticate or switch accounts.\n');
        return;
      }

      output.plain('Connecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Google Calendar connected successfully.');
      } catch (error: any) {
        output.error(`Unable to connect to Google Calendar: ${error?.message || error}\n\nPlease try again.`);
      }
    });
}
