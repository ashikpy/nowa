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
import { output } from './ui/output.js';

export function createCLIProgram(calendarService?: CalendarService): Command {
  const program = new Command();

  program
    .name('gcal')
    .description('Manage Google Calendar from your terminal')
    .version('1.0.0')
    .option('--verbose', 'Enable detailed error output and stack traces');

  // Placeholder service if none attached yet
  const service = calendarService || {
    async login() { output.info('Google Calendar API backend pending integration by backend engineer.'); },
    async logout() { output.info('Google Calendar API backend pending integration by backend engineer.'); },
    async isAuthenticated() { return false; },
    async listEvents() { output.info('Google Calendar API backend pending integration by backend engineer.'); return []; },
    async getEvent() { throw new Error('Backend service pending integration.'); },
    async createEvent() { output.info('Google Calendar API backend pending integration by backend engineer.'); return {} as any; },
    async updateEvent() { output.info('Google Calendar API backend pending integration by backend engineer.'); return {} as any; },
    async deleteEvent() { output.info('Google Calendar API backend pending integration by backend engineer.'); },
    async searchEvents() { output.info('Google Calendar API backend pending integration by backend engineer.'); return []; }
  };

  // Register CLI commands
  registerLoginCommand(program, service);
  registerLogoutCommand(program, service);
  registerListCommand(program, service);
  registerAddCommand(program, service);
  registerEditCommand(program, service);
  registerDeleteCommand(program, service);
  registerSearchCommand(program, service);

  return program;
}

export async function runCLI(calendarService?: CalendarService, argv = process.argv): Promise<void> {
  const program = createCLIProgram(calendarService);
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

if (process.argv[1] && (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js') || process.argv[1].includes('gcal'))) {
  main().catch(err => handleError(err));
}
