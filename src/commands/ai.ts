import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { NvidiaNimService } from '../services/nvidia-nim.service.js';
import { output } from '../ui/output.js';
import { promptConfirm } from '../ui/prompts.js';
import { formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import chalk from 'chalk';

export async function handleAiEventCreation(
  promptText: string,
  calendarService: CalendarService,
  options: { yes?: boolean; calendar?: string } = {}
): Promise<void> {
  output.info(`Parsing with NVIDIA NIM AI (Llama 3.1 70B)...`);

  const nimService = new NvidiaNimService();
  const parsedEvent = await nimService.parseEventInput(promptText);

  const { title, start, end, location, description } = parsedEvent;

  // Show preview
  output.plain(`\n${chalk.bold('AI Generated Event')}\n`);
  output.plain(chalk.bold(title));
  output.plain(`${formatHeaderDate(start)} · ${formatTime(start)}`);
  output.plain(`Duration · ${formatDuration(start, end)}`);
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
    description
  });

  output.plain('');
  output.success('Event created');
  output.plain('');
  output.plain(`${chalk.bold(created.title)} ${chalk.dim(`(id: ${created.id})`)}`);
  output.plain(`${formatHeaderDate(created.start)} · ${formatTime(created.start)}`);
}

export function registerAiCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('ai <prompt...>')
    .description('Create calendar events using natural language AI (NVIDIA NIM Llama 3.1)')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleAiEventCreation(promptText, calendarService, options);
    });
}
