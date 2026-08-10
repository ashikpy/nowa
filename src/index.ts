#!/usr/bin/env node

import { Command } from 'commander';
import { CalendarService } from './services/calendar.service.js';
import { GoogleCalendarService } from './services/google-calendar.service.js';
import { registerLoginCommand } from './commands/login.js';
import { registerLogoutCommand } from './commands/logout.js';
import { registerTodayCommand } from './commands/today.js';
import { registerUpcomingCommand } from './commands/upcoming.js';
import { registerListCommand } from './commands/list.js';
import { registerAddCommand } from './commands/add.js';
import { registerEditCommand } from './commands/edit.js';
import { registerDeleteCommand } from './commands/delete.js';
import { registerSearchCommand } from './commands/search.js';
import { registerCalendarsCommand } from './commands/calendars.js';
import { handleError } from './ui/errors.js';

export function createCLIProgram(calendarService?: CalendarService): Command {
  const program = new Command();

  program
    .name('gcal')
    .description('Manage Google Calendar from your terminal')
    .version('1.0.0')
    .option('--verbose', 'Enable detailed error output and stack traces');

  const service = calendarService || new GoogleCalendarService();

  // Register CLI commands
  registerLoginCommand(program, service);
  registerLogoutCommand(program, service);
  registerTodayCommand(program, service);
  registerUpcomingCommand(program, service);
  registerListCommand(program, service);
  registerAddCommand(program, service);
  registerEditCommand(program, service);
  registerDeleteCommand(program, service);
  registerSearchCommand(program, service);
  registerCalendarsCommand(program, service);

  return program;
}

export async function runCLI(calendarService?: CalendarService, argv = process.argv): Promise<void> {
  const service = calendarService || new GoogleCalendarService();
  const program = createCLIProgram(service);

  try {
    await program.parseAsync(argv);
  } catch (error) {
    const opts = program.opts();
    handleError(error, opts.verbose);
  }
}

async function main() {
  await runCLI();
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js') || process.argv[1].includes('gcal'))
) {
  main().catch((err) => handleError(err));
}
