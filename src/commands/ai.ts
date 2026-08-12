import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { NvidiaNimService } from '../services/nvidia-nim.service.js';
import { output } from '../ui/output.js';
import { promptConfirm } from '../ui/prompts.js';
import { formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { parseEmails } from '../utils/validation.js';
import chalk from 'chalk';

export async function handleAiEventCreation(
  promptText: string,
  calendarService: CalendarService,
  options: {
    yes?: boolean;
    calendar?: string;
    meet?: string | boolean | (string | boolean)[];
    with?: string | string[];
    attendees?: string | string[];
    email?: string | string[];
  } = {}
): Promise<void> {
  output.info(`Parsing with NVIDIA NIM AI (Llama 3.1 70B)...`);

  const nimService = new NvidiaNimService();
  const parsedEvent = await nimService.parseEventInput(promptText);

  await processAndCreateParsedEvent(parsedEvent, promptText, calendarService, options, 'AI Generated Event (Llama 3.1 70B)');
}

export async function handleLocalEventCreation(
  promptText: string,
  calendarService: CalendarService,
  options: {
    yes?: boolean;
    calendar?: string;
    meet?: string | boolean;
    with?: string;
    attendees?: string;
    email?: string;
  } = {}
): Promise<void> {
  output.info(`Parsing with Local Natural Language Parser...`);

  const nimService = new NvidiaNimService();
  const parsedEvent = nimService.parseLocalEventInput(promptText);

  await processAndCreateParsedEvent(parsedEvent, promptText, calendarService, options, 'Parsed Calendar Event (Local Natural Language)');
}

async function processAndCreateParsedEvent(
  parsedEvent: any,
  promptText: string,
  calendarService: CalendarService,
  options: any,
  headerText: string
): Promise<void> {
  const { title, start, end, location, description } = parsedEvent;

  let createMeetLink = false;
  const emailInputs: (string | string[])[] = [];

  if (options.meet !== undefined) {
    createMeetLink = true;
    if (typeof options.meet === 'string' && options.meet.trim()) {
      emailInputs.push(options.meet);
    } else if (Array.isArray(options.meet)) {
      emailInputs.push(...options.meet.filter((e: any): e is string => typeof e === 'string'));
    }
  }

  if (options.email) emailInputs.push(options.email);
  if (options.with) emailInputs.push(options.with);
  if (options.attendees) emailInputs.push(options.attendees);

  const extractedEmails = promptText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (extractedEmails) {
    emailInputs.push(...extractedEmails);
  }

  const attendees = parseEmails(emailInputs);
  if (attendees.length > 0) {
    createMeetLink = true;
  }

  output.plain(`\n${chalk.bold(headerText)}\n`);
  output.plain(chalk.bold(title));
  output.plain(`${formatHeaderDate(start)} · ${formatTime(start)}`);
  output.plain(`Duration · ${formatDuration(start, end)}`);
  if (createMeetLink) output.plain(`Google Meet · ${chalk.cyan('Auto-generated link will be created')}`);
  if (attendees.length > 0) output.plain(`Attendees · ${attendees.join(', ')} ${chalk.dim('(Email invite will be sent)')}`);
  if (location) output.plain(`Location · ${location}`);
  if (description) output.plain(`Description · ${description}`);
  output.plain('');

  if (!options.yes) {
    const confirmed = await promptConfirm('Create this event?', true);
    if (!confirmed) {
      output.info('Event creation cancelled.');
      return;
    }
  }

  const created = await calendarService.createEvent({
    title,
    start,
    end,
    calendarId: options.calendar || 'primary',
    location,
    description,
    createMeetLink,
    attendees: attendees.length > 0 ? attendees : undefined
  });

  output.plain('');
  output.success('Event created');
  output.plain('');
  output.plain(`${chalk.bold(created.title)} ${chalk.dim(`(id: ${created.id})`)}`);
  output.plain(`${formatHeaderDate(created.start)} · ${formatTime(created.start)}`);
  if (created.meetLink) {
    output.plain(`Google Meet · ${chalk.cyan(created.meetLink)}`);
  }
  if (created.attendees && created.attendees.length > 0) {
    output.plain(`Attendees · ${created.attendees.join(', ')} ${chalk.dim('(Email invite sent)')}`);
  }
}

export function registerAiCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('ai <prompt...>')
    .description('Create calendar events using natural language AI (NVIDIA NIM Llama 3.1)')
    .option('--email <emails...>', 'Attendee email(s) to invite (supports multiple space or comma-separated emails)')
    .option('--meet [email...]', 'Auto-create Google Meet link and optionally invite recipient email(s)')
    .option('--with <emails...>', 'Comma-separated or space-separated attendee emails to invite')
    .option('--attendees <emails...>', 'Comma-separated or space-separated attendee emails to invite')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleAiEventCreation(promptText, calendarService, options);
    });

  program
    .command('parse <prompt...>')
    .alias('quick')
    .description('Create calendar events using instant local natural language parsing')
    .option('--email <emails>', 'Attendee email(s) to invite')
    .option('--meet [email]', 'Auto-create Google Meet link and optionally invite recipient email')
    .option('--with <emails>', 'Comma-separated attendee emails to invite')
    .option('--attendees <emails>', 'Comma-separated attendee emails to invite')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleLocalEventCreation(promptText, calendarService, options);
    });
}
