#!/usr/bin/env node

import { Command } from 'commander';
import { CalendarService } from './services/calendar.service.js';
import { registerLoginCommand } from './commands/login.js';
import { registerLogoutCommand } from './commands/logout.js';
import { registerListCommand } from './commands/list.js';
import { registerAddCommand } from './commands/add.js';
import { registerEditCommand } from './commands/edit.js';
import { registerDeleteCommand } from './commands/delete.js';
import { registerSearchCommand } from './commands/search.js';
import { handleError } from './ui/errors.js';
import { CLIError } from './utils/errors.js';

export function createCLIProgram(calendarService: CalendarService): Command {
  const program = new Command();

  program
    .name('gcal')
    .description('Manage Google Calendar from your terminal')
    .version('1.0.0')
    .option('--verbose', 'Enable detailed error output and stack traces');

  // Register CLI commands
  registerLoginCommand(program, calendarService);
  registerLogoutCommand(program, calendarService);
  registerListCommand(program, calendarService);
  registerAddCommand(program, calendarService);
  registerEditCommand(program, calendarService);
  registerDeleteCommand(program, calendarService);
  registerSearchCommand(program, calendarService);

  return program;
}

export async function runCLI(calendarService: CalendarService, argv = process.argv): Promise<void> {
  const program = createCLIProgram(calendarService);
  try {
    await program.parseAsync(argv);
  } catch (error) {
    const opts = program.opts();
    handleError(error, opts.verbose);
  }
}

async function main() {
  // Entry point execution requires a concrete CalendarService provided by backend
  throw new CLIError(
    'No CalendarService implementation attached.',
    'Pass a concrete CalendarService instance to runCLI(service).'
  );
}

if (process.argv[1] && (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js') || process.argv[1].includes('gcal'))) {
  main().catch(err => handleError(err));
}
