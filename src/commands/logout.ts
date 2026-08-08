import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerLogoutCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('logout')
    .description('Disconnect from your Google Calendar account')
    .action(async () => {
      const isAuth = await calendarService.isAuthenticated();
      if (!isAuth) {
        output.info('You are not currently logged in.');
        return;
      }

      await calendarService.logout();
      output.success('Successfully logged out.');
    });
}
