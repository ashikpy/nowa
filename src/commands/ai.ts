import * as chrono from 'chrono-node';
import { startOfDay, endOfDay, addDays, format } from 'date-fns';
import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { NvidiaNimService } from '../services/nvidia-nim.service.js';
import { output } from '../ui/output.js';
import { promptConfirm, promptEditEvent } from '../ui/prompts.js';
import { formatHeaderDate, formatTime, formatDuration } from '../utils/dates.js';
import { parseEmails } from '../utils/validation.js';
import { formatEventList, formatSearchResults } from '../ui/formatters.js';
import chalk from 'chalk';

export async function handleNaturalLanguagePrompt(
  promptText: string,
  calendarService: CalendarService,
  options: {
    yes?: boolean;
    calendar?: string;
    meet?: string | boolean | (string | boolean)[];
    with?: string | string[];
    attendees?: string | string[];
    email?: string | string[];
    ai?: boolean;
  } = {}
): Promise<void> {
  const p = promptText.trim().toLowerCase();

  // 1. Check for SEARCH / DETAILS / FIND or LIST / SHOW / VIEW intent
  const isSearchOrDetails =
    p.startsWith('search') ||
    p.startsWith('find') ||
    p.startsWith('lookup') ||
    p.startsWith('details') ||
    p.startsWith('tell me') ||
    p.startsWith('show me') ||
    p.startsWith('give me') ||
    p.startsWith('what is') ||
    p.startsWith('what\'s') ||
    p.startsWith('whats') ||
    p.startsWith('when is') ||
    p.startsWith('when\'s') ||
    p.startsWith('whens') ||
    p.startsWith('where is') ||
    p.startsWith('where\'s') ||
    p.startsWith('do i have') ||
    p.startsWith('is there') ||
    p.startsWith('are there') ||
    p.startsWith('check') ||
    p.includes('details for') ||
    p.includes('details of') ||
    p.includes('details about') ||
    p.includes('info for') ||
    p.includes('info about') ||
    p.includes('info on') ||
    p.includes('tell me about') ||
    p.includes('tell me') ||
    p.includes('show details') ||
    p.includes('view details');

  const isListOrShow =
    p.startsWith('show') ||
    p.startsWith('list') ||
    p.startsWith('view') ||
    p.startsWith('get') ||
    p.includes('what\'s on') ||
    p.includes('whats on') ||
    p.includes('what is on') ||
    p.includes('my schedule') ||
    p.includes('my events');

  if (isSearchOrDetails || isListOrShow) {
    let timeMin: Date | undefined = undefined;
    let timeMax: Date | undefined = undefined;
    let title = "Calendar Events";

    const isAll = /\b(all|everything|upcoming)\b/i.test(p);
    const isWeek = /\b(week|this week|next 7 days|next week)\b/i.test(p);

    const parsedDates = chrono.parse(promptText, new Date());
    let dateMatchedText = '';

    if (isAll) {
      title = "All Upcoming Events";
    } else if (isWeek) {
      const now = new Date();
      timeMin = startOfDay(now);
      timeMax = endOfDay(addDays(now, 7));
      title = "This Week's Events";
    } else if (parsedDates && parsedDates.length > 0) {
      const result = parsedDates[0];
      dateMatchedText = result.text;
      const targetDate = result.start.date();
      timeMin = startOfDay(targetDate);
      timeMax = endOfDay(result.end ? result.end.date() : targetDate);

      const isToday = format(targetDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
      const isTomorrow = format(targetDate, 'yyyy-MM-dd') === format(addDays(new Date(), 1), 'yyyy-MM-dd');

      if (isToday) title = "Today's Events";
      else if (isTomorrow) title = "Tomorrow's Events";
      else title = `Events for ${format(targetDate, 'dd-MMMM-yyyy').toUpperCase()}`;
    } else if (isListOrShow && !isSearchOrDetails) {
      const now = new Date();
      timeMin = startOfDay(now);
      timeMax = endOfDay(now);
      title = "Today's Events";
    }

    // Extract search query if any
    let query = promptText;
    if (dateMatchedText) {
      query = query.replace(new RegExp(dateMatchedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s|s)?", 'gi'), ' ');
    }
    query = query
      .replace(/^(?:tell\s+me\s+about|tell\s+me\s+for|tell\s+me|show\s+me\s+about|show\s+me|give\s+me\s+info\s+about|give\s+me\s+details\s+about|give\s+me|what's\s+about|whats\s+about|what\s+is\s+about|what's|whats|what\s+is|when's|whens|when\s+is|where's|wheres|where\s+is|who's|whos|who\s+is|do\s+i\s+have|is\s+there|are\s+there|check\s+out|check|show\s+details\s+for|show\s+details\s+of|view\s+details\s+for|get\s+details\s+for|details\s+for|details\s+of|details\s+about|details\s+on|show\s+info\s+for|show\s+info\s+about|info\s+for|info\s+about|info\s+on|search\s+for|search|find|lookup|show\s+events?\s+for|show\s+events?\s+with|show\s+events?\s+about|show\s+schedule\s+for|what's\s+on\s+my\s+schedule|whats\s+on\s+my\s+schedule|what\s+is\s+on\s+my\s+schedule|my\s+schedule|my\s+events|show|list|view|get)\s+/gi, ' ')
      .replace(/\b(?:details|info|events?|schedule|calendar|about)\b/gi, ' ')
      .replace(/(?:^|\s)['"'\u2018\u2019]?(?:for|of|about|on|with|at|the|my|me|a|an|s|'s)['"'\u2018\u2019]?(?=\s|$)/gi, ' ')
      .replace(/['"'\u2018\u2019]/g, ' ')
      .trim();

    if (query.length > 0 && !isAll) {
      if (timeMin && timeMax) {
        const events = await calendarService.listEvents({
          timeMin,
          timeMax,
          calendarId: options.calendar || 'primary'
        });

        const qLower = query.toLowerCase();
        const qTokens = qLower.split(/\s+/).filter((t) => t.length > 0);

        const matching = events.filter((e) => {
          const titleL = e.title.toLowerCase();
          const descL = (e.description || '').toLowerCase();
          const locL = (e.location || '').toLowerCase();
          return (
            titleL.includes(qLower) ||
            descL.includes(qLower) ||
            locL.includes(qLower) ||
            qTokens.every((tok) => titleL.includes(tok) || descL.includes(tok) || locL.includes(tok))
          );
        });

        if (matching.length > 0) {
          output.plain(formatSearchResults(matching, query));
          return;
        }

        // If no matches on that specific day, search across all upcoming events
        const searchResults = await calendarService.searchEvents(query, options.calendar || 'primary');
        if (searchResults.length > 0) {
          output.plain(formatSearchResults(searchResults, query));
          return;
        }

        output.warning(`No events found matching "${query}".`);
        return;
      } else {
        const searchResults = await calendarService.searchEvents(query, options.calendar || 'primary');
        if (searchResults.length > 0) {
          output.plain(formatSearchResults(searchResults, query));
          return;
        }

        output.warning(`No events found matching "${query}".`);
        return;
      }
    }

    const events = await calendarService.listEvents({
      timeMin,
      timeMax,
      calendarId: options.calendar || 'primary'
    });

    output.plain(formatEventList(events, title));
    return;
  }

  // 3. Check for DELETE / CANCEL / REMOVE intent
  const isDeleteIntent =
    p.startsWith('delete') ||
    p.startsWith('cancel') ||
    p.startsWith('remove') ||
    p.startsWith('drop') ||
    p.startsWith('clear') ||
    p.startsWith('erase') ||
    p.startsWith('trash');

  if (isDeleteIntent) {
    const targetTerm = promptText.replace(/^(?:delete|cancel|remove|drop|clear|erase|trash)(?:\s+my|\s+the|\s+event|\s+events)?\s+/i, '').trim();

    output.info(`Searching for upcoming event matching "${targetTerm || 'event'}" to delete...`);

    let matches: CalendarEvent[] = [];
    const parsedDates = chrono.parse(targetTerm || promptText, new Date());

    if (parsedDates && parsedDates.length > 0) {
      const targetDate = parsedDates[0].start.date();
      const dayEvents = await calendarService.listEvents({
        timeMin: startOfDay(targetDate),
        timeMax: endOfDay(targetDate),
        calendarId: options.calendar || 'primary'
      });

      const cleanTerm = targetTerm
        .replace(new RegExp(parsedDates[0].text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s|s)?", 'gi'), '')
        .replace(/\b(?:events?|my|the)\b/gi, '')
        .trim()
        .toLowerCase();

      if (cleanTerm.length > 0) {
        matches = dayEvents.filter((e) =>
          e.title.toLowerCase().includes(cleanTerm) ||
          (e.description && e.description.toLowerCase().includes(cleanTerm)) ||
          (e.location && e.location.toLowerCase().includes(cleanTerm))
        );
      }

      if (matches.length === 0 && dayEvents.length > 0) {
        matches = dayEvents;
      }
    }

    if (matches.length === 0) {
      const upcomingEvents = await calendarService.getUpcomingEvents(options.calendar || 'primary', 30);
      const termLower = targetTerm.toLowerCase();
      if (termLower.length > 0) {
        matches = upcomingEvents.filter((e) =>
          e.title.toLowerCase().includes(termLower) ||
          (e.description && e.description.toLowerCase().includes(termLower)) ||
          (e.location && e.location.toLowerCase().includes(termLower))
        );
      }
      if (matches.length === 0 && upcomingEvents.length > 0) {
        matches = upcomingEvents;
      }
    }

    if (matches.length === 0) {
      output.warning(`No upcoming events found matching "${targetTerm || promptText}".`);
      return;
    }

    const target = matches[0];
    if (matches.length > 1) {
      output.info(`Found ${matches.length} matching events. Selecting: '${target.title}' (${formatHeaderDate(target.start)} · ${formatTime(target.start)})...`);
    }

    output.plain(`\n${chalk.bold.red('Delete Event Preview:')}`);
    output.plain(`${chalk.bold(target.title)} (${formatHeaderDate(target.start)} · ${formatTime(target.start)})`);

    if (!options.yes) {
      const confirmed = await promptConfirm(`Are you sure you want to delete '${target.title}'?`, true);
      if (!confirmed) {
        output.info('Deletion cancelled.');
        return;
      }
    }

    await calendarService.deleteEvent(target.id, options.calendar || 'primary');
    output.success(`Event '${target.title}' deleted successfully.`);
    return;
  }

  // 4. Check for EDIT / RESCHEDULE / MOVE / UPDATE intent
  const isEditIntent =
    p.startsWith('edit') ||
    p.startsWith('modify') ||
    p.startsWith('update') ||
    p.startsWith('reschedule') ||
    p.startsWith('move') ||
    p.startsWith('change') ||
    p.startsWith('adjust') ||
    p.startsWith('postpone') ||
    p.startsWith('shift') ||
    p.includes('edit event') ||
    p.includes('edit my event') ||
    p.includes('edit todays event') ||
    p.includes('edit today\'s event');

  if (isEditIntent) {
    const parts = promptText.split(/\s+to\s+/i);
    let targetTerm = '';
    let newTimePrompt = '';

    if (parts.length >= 2) {
      targetTerm = parts[0].replace(/^(?:edit|modify|update|reschedule|move|change|adjust|postpone|shift)(?:\s+my|\s+the|\s+event|\s+events)?\s+/i, '').trim();
      newTimePrompt = parts.slice(1).join(' to ').trim();
    } else {
      targetTerm = promptText.replace(/^(?:edit|modify|update|reschedule|move|change|adjust|postpone|shift)(?:\s+my|\s+the|\s+event|\s+events)?\s+/i, '').trim();
    }

    let matches: CalendarEvent[] = [];
    const parsedDates = chrono.parse(targetTerm || promptText, new Date());

    if (parsedDates && parsedDates.length > 0) {
      const targetDate = parsedDates[0].start.date();
      const dayEvents = await calendarService.listEvents({
        timeMin: startOfDay(targetDate),
        timeMax: endOfDay(targetDate),
        calendarId: options.calendar || 'primary'
      });

      const cleanTerm = targetTerm
        .replace(new RegExp(parsedDates[0].text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s|s)?", 'gi'), '')
        .replace(/\b(?:events?|my|the)\b/gi, '')
        .trim()
        .toLowerCase();

      if (cleanTerm.length > 0) {
        matches = dayEvents.filter((e) =>
          e.title.toLowerCase().includes(cleanTerm) ||
          (e.description && e.description.toLowerCase().includes(cleanTerm)) ||
          (e.location && e.location.toLowerCase().includes(cleanTerm))
        );
      }

      if (matches.length === 0 && dayEvents.length > 0) {
        matches = dayEvents;
      }
    }

    if (matches.length === 0) {
      const upcomingEvents = await calendarService.getUpcomingEvents(options.calendar || 'primary', 30);
      const termLower = targetTerm.toLowerCase();
      if (termLower.length > 0) {
        matches = upcomingEvents.filter((e) =>
          e.title.toLowerCase().includes(termLower) ||
          (e.description && e.description.toLowerCase().includes(termLower)) ||
          (e.location && e.location.toLowerCase().includes(termLower))
        );
      }
      if (matches.length === 0 && upcomingEvents.length > 0) {
        matches = upcomingEvents;
      }
    }

    if (matches.length === 0) {
      output.warning(`No upcoming events found matching "${targetTerm || promptText}".`);
      return;
    }

    const target = matches[0];
    if (matches.length > 1) {
      output.info(`Found ${matches.length} matching events. Selecting: '${target.title}' (${formatHeaderDate(target.start)} · ${formatTime(target.start)})...`);
    }

    if (newTimePrompt) {
      const nimService = new NvidiaNimService();
      const parsedNew = nimService.parseLocalEventInput(newTimePrompt, target.start);

      output.plain(`\n${chalk.bold.cyan('Reschedule Event Preview:')}`);
      output.plain(`${chalk.bold(target.title)}`);
      output.plain(`From: ${formatHeaderDate(target.start)} · ${formatTime(target.start)}`);
      output.plain(`To:   ${formatHeaderDate(parsedNew.start)} · ${formatTime(parsedNew.start)}`);

      if (!options.yes) {
        const confirmed = await promptConfirm('Confirm reschedule?', true);
        if (!confirmed) {
          output.info('Reschedule cancelled.');
          return;
        }
      }

      await calendarService.updateEvent(target.id, {
        start: parsedNew.start,
        end: parsedNew.end,
        calendarId: options.calendar || 'primary'
      });

      output.success(`Event '${target.title}' rescheduled successfully.`);
      return;
    } else {
      const updated = await promptEditEvent(target);
      if (updated) {
        await calendarService.updateEvent(target.id, { ...updated, calendarId: options.calendar || 'primary' });
        output.success('Event updated successfully.');
      }
      return;
    }
  }

  // 5. Default: CREATE Event
  if (options.ai) {
    await handleAiEventCreation(promptText, calendarService, options);
  } else {
    await handleLocalEventCreation(promptText, calendarService, options);
  }
}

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
    meet?: string | boolean | (string | boolean)[];
    with?: string | string[];
    attendees?: string | string[];
    email?: string | string[];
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
    .description('Process calendar operations using natural language AI (NVIDIA NIM Llama 3.1)')
    .option('--email <emails...>', 'Attendee email(s) to invite (supports multiple space or comma-separated emails)')
    .option('--meet [email...]', 'Auto-create Google Meet link and optionally invite recipient email(s)')
    .option('--with <emails...>', 'Comma-separated or space-separated attendee emails to invite')
    .option('--attendees <emails...>', 'Comma-separated or space-separated attendee emails to invite')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleNaturalLanguagePrompt(promptText, calendarService, { ...options, ai: true });
    });

  program
    .command('parse <prompt...>')
    .alias('quick')
    .description('Process calendar operations using instant natural language intent parsing')
    .option('--email <emails>', 'Attendee email(s) to invite')
    .option('--meet [email]', 'Auto-create Google Meet link and optionally invite recipient email')
    .option('--with <emails>', 'Comma-separated attendee emails to invite')
    .option('--attendees <emails>', 'Comma-separated attendee emails to invite')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Bypass confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleNaturalLanguagePrompt(promptText, calendarService, options);
    });
}
