import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerLoginCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('login')
    .description('Connect to your Google Calendar account')
    .action(async () => {
      const isAuth = await calendarService.isAuthenticated();
      if (isAuth) {
        output.info('You are already connected to Google Calendar.');
        return;
      }

      output.plain('Connecting to Google Calendar...');
      try {
        await calendarService.login();
        output.success('Google Calendar connected successfully.');
      } catch (error) {
        output.error('Unable to connect to Google Calendar.\n\nPlease try again.');
      }
    });
}
