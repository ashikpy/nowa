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
import { registerAiCommand, handleAiEventCreation } from './commands/ai.js';
import { registerMeetCommand } from './commands/meet.js';
import { handleError } from './ui/errors.js';
import { output } from './ui/output.js';
import { promptConfirm } from './ui/prompts.js';
import { formatHeaderDate, formatTime } from './utils/dates.js';
import { parseEmails } from './utils/validation.js';
import chalk from 'chalk';

export function createCLIProgram(calendarService?: CalendarService): Command {
  const program = new Command();
  const service = calendarService || new GoogleCalendarService();

  program
    .name('gcal')
    .description('Manage Google Calendar from your terminal')
    .version('1.0.0')
    .argument('[prompt...]', 'Natural language prompt to parse with AI')
    .option('--verbose', 'Enable detailed error output and stack traces')
    .option('--ai <prompt>', 'Create calendar event using natural language AI (NVIDIA NIM Llama 3.1)')
    .option('--meet [email]', 'Auto-create a Google Meet event and optionally email recipient')
    .option('--email <email>', 'Attendee email(s) to invite')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts: string[], options) => {
      const positionalPrompt = promptParts && promptParts.length > 0 ? promptParts.join(' ') : undefined;
      const aiPrompt = options.ai || positionalPrompt;

      if (aiPrompt) {
        await handleAiEventCreation(aiPrompt, service, {
          yes: options.yes,
          meet: options.meet,
          email: options.email
        });
      } else if (options.meet !== undefined || options.email !== undefined) {
        const emailInputs: string[] = [];
        if (typeof options.meet === 'string' && options.meet.trim()) {
          emailInputs.push(options.meet);
        }
        if (options.email) {
          emailInputs.push(options.email);
        }

        const attendees = parseEmails(emailInputs.join(','));
        const title = attendees.length > 0 ? `Google Meet with ${attendees.join(', ')}` : 'Google Meet';
        const now = new Date();
        const start = new Date(now.getTime() + 10 * 60 * 1000);
        const end = new Date(start.getTime() + 30 * 60 * 1000);

        const created = await service.createEvent({
          title,
          start,
          end,
          createMeetLink: true,
          attendees: attendees.length > 0 ? attendees : undefined
        });

        output.success('Google Meet created & invite sent successfully!');
        output.plain('');
        output.plain(`${chalk.bold('Title:')} ${created.title}`);
        if (created.meetLink) {
          output.plain(`${chalk.bold('Meet Link:')} ${chalk.cyan(created.meetLink)}`);
        }
        if (created.attendees && created.attendees.length > 0) {
          output.plain(`${chalk.bold('Sent To:')} ${created.attendees.join(', ')}`);
        }
      } else {
        program.outputHelp();
      }
    });

  // Register CLI commands
  registerLoginCommand(program, service);
  registerLogoutCommand(program, service);
  registerTodayCommand(program, service);
  registerUpcomingCommand(program, service);
  registerListCommand(program, service);
  registerAddCommand(program, service);
  registerMeetCommand(program, service);
  registerEditCommand(program, service);
  registerDeleteCommand(program, service);
  registerSearchCommand(program, service);
  registerCalendarsCommand(program, service);
  registerAiCommand(program, service);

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
