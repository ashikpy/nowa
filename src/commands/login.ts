import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerLoginCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('login')
    .description('Connect to your Google Calendar account')
    .option('-f, --force', 'Force re-authentication and overwrite existing login session')
    .action(async (options) => {
      let isAuth = await calendarService.isAuthenticated();

      if (isAuth && !options.force) {
        try {
          await calendarService.getTodayEvents();
          output.info('You are already logged in to Google Calendar and your session is active.');
          output.plain('Use `nowa login --force` if you want to re-authenticate or switch accounts.\n');
          return;
        } catch (err: any) {
          const msg = err?.message || String(err);
          if (
            msg.includes('invalid_grant') ||
            msg.includes('401') ||
            msg.toLowerCase().includes('unauthorized') ||
            msg.toLowerCase().includes('invalid credentials')
          ) {
            output.warning('Your saved login session has expired or been revoked. Re-authenticating now...\n');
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
        output.error(`Unable to connect to Google Calendar: ${error?.message || error}\n\nPlease try again.`);
      }
    });
}
