import * as chrono from 'chrono-node';
import { startOfDay } from 'date-fns/startOfDay';
import { endOfDay } from 'date-fns/endOfDay';
import { addDays } from 'date-fns/addDays';
import { format } from 'date-fns/format';
import { setHours } from 'date-fns/setHours';
import { setMinutes } from 'date-fns/setMinutes';
import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { parseNaturalEvent, ParsedEvent } from '../utils/nl-parser.js';
import { output } from '../ui/output.js';
import { confirmAction, pickEvent, promptEditEvent } from '../ui/prompts.js';
import { printEventPreview, printSavedEvent } from '../ui/preview.js';
import { formatHeaderDate, formatEventTime, formatTime, formatTime as fmtTime } from '../utils/dates.js';
import { parseEmails } from '../utils/validation.js';
import { ValidationError } from '../utils/errors.js';
import { resolveCalendarId } from '../utils/resolve.js';
import { formatEventList, formatSearchResults } from '../ui/formatters.js';
import { confirmAndDeleteEvent } from './delete.js';
import { collectAttendees } from './add.js';
import chalk from 'chalk';

interface PromptOptions {
  yes?: boolean;
  calendar?: string;
  meet?: string | boolean | (string | boolean)[];
  with?: string | string[];
  attendees?: string | string[];
  email?: string | string[];
}

// Intent detection. Verbs that are also common event titles ("Cancel gym call",
// "Move-out party", "Change oil") are "soft": they only act on an existing event
// when one matches, otherwise the prompt is treated as a new event.
const SEARCH_PREFIX =
  /^(?:search|find|look\s*up|lookup|details|tell me|show me|give me|what is|what's|whats|when is|when's|whens|where is|where's|do i have|is there|are there|check (?:my|the|calendar|schedule))\b/i;
const SEARCH_ANYWHERE = /\b(?:details (?:for|of|about)|info (?:for|about|on)|tell me about|show details|view details)\b/i;
const LIST_PREFIX = /^(?:show|list|view)\b/i;
const LIST_ANYWHERE = /\b(?:what'?s on|what is on|my schedule|my events|my calendar|my agenda)\b/i;

const STRONG_DELETE = /^(?:delete|trash|erase)\b/i;
const SOFT_DELETE = /^(?:cancel|remove|drop|clear)\b/i;
const DELETE_VERB_RE = /^(?:delete|trash|erase|cancel|remove|drop|clear)(?:\s+(?:my|the|event|events|meeting))*\s+/i;

const STRONG_EDIT = /^(?:edit|modify|update|reschedule|postpone)\b/i;
const SOFT_EDIT = /^(?:move|change|shift|adjust|push)\b/i;
const EDIT_VERB_RE = /^(?:edit|modify|update|reschedule|postpone|move|change|shift|adjust|push)(?:\s+(?:my|the|event|events|meeting))*\s+/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTerm(e: CalendarEvent, term: string): boolean {
  const hay = `${e.title} ${e.description || ''} ${e.location || ''}`.toLowerCase();
  if (hay.includes(term)) return true;
  const tokens = term.split(/\s+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => hay.includes(t));
}

/**
 * Finds existing events a prompt refers to. Only returns events that match the
 * words in the prompt; with a date but no words, returns that day's events.
 * Never falls back to "any event".
 */
async function findTargetEvents(term: string, calendarId: string, service: CalendarService): Promise<CalendarEvent[]> {
  const parsed = chrono.parse(term, new Date(), { forwardDate: true });
  let clean = term;
  let dayEvents: CalendarEvent[] | null = null;

  if (parsed.length > 0) {
    const d = parsed[0].start.date();
    dayEvents = await service.listEvents({ calendarId, timeMin: startOfDay(d), timeMax: endOfDay(d) });
    clean = clean.replace(new RegExp(`${escapeRegExp(parsed[0].text)}(?:'s|s)?`, 'i'), ' ');
  }

  clean = clean
    .replace(/\b(?:events?|meetings?|my|the|on|at|for|from|today'?s|tomorrow'?s)\b/gi, ' ')
    .replace(/['"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!clean) {
    return dayEvents ?? [];
  }

  const pool = dayEvents ?? (await service.getUpcomingEvents(calendarId, 60));
  return pool.filter((e) => matchesTerm(e, clean));
}

/**
 * Works out the new start/end for "move X to <when>": a time alone keeps the
 * event's date, a date alone keeps the event's time, and the length is kept.
 */
function resolveRescheduleTime(newWhen: string, target: CalendarEvent): { start: Date; end: Date } {
  const result = chrono.parse(newWhen, new Date(), { forwardDate: true })[0];
  if (!result) {
    throw new ValidationError(`I couldn't understand the new time "${newWhen}".`, 'Examples: "3pm", "Friday", "tomorrow 10am"');
  }

  const parsed = result.start.date();
  const hasDate = result.start.isCertain('day') || result.start.isCertain('weekday');
  const hasTime = result.start.isCertain('hour');

  let start = new Date(target.start);
  if (hasDate) {
    start = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), target.start.getHours(), target.start.getMinutes());
  }
  if (hasTime) {
    start = setMinutes(setHours(start, parsed.getHours()), parsed.getMinutes());
  }

  const length = result.end
    ? result.end.date().getTime() - result.start.date().getTime()
    : target.end.getTime() - target.start.getTime();
  return { start, end: new Date(start.getTime() + Math.max(length, 15 * 60 * 1000)) };
}

async function handleSearchOrList(promptText: string, p: string, calendarId: string, service: CalendarService): Promise<void> {
  const isSearch = SEARCH_PREFIX.test(p) || SEARCH_ANYWHERE.test(p);

  let timeMin: Date | undefined = undefined;
  let timeMax: Date | undefined = undefined;
  let title = 'Calendar events';

  const isAll = /\b(?:all|everything|upcoming)\b/i.test(p);
  const isWeek = /\b(?:week|next 7 days)\b/i.test(p);

  const parsedDates = chrono.parse(promptText, new Date(), { forwardDate: true });
  let dateMatchedText = '';

  if (isAll) {
    timeMin = new Date();
    timeMax = addDays(timeMin, 365);
    title = 'All upcoming events';
  } else if (isWeek) {
    const now = new Date();
    timeMin = startOfDay(now);
    timeMax = endOfDay(addDays(now, 7));
    title = "This week's events";
  } else if (parsedDates && parsedDates.length > 0) {
    const result = parsedDates[0];
    dateMatchedText = result.text;
    const targetDate = result.start.date();
    timeMin = startOfDay(targetDate);
    timeMax = endOfDay(result.end ? result.end.date() : targetDate);

    const isToday = format(targetDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
    const isTomorrow = format(targetDate, 'yyyy-MM-dd') === format(addDays(new Date(), 1), 'yyyy-MM-dd');

    if (isToday) title = "Today's events";
    else if (isTomorrow) title = "Tomorrow's events";
    else title = `Events for ${format(targetDate, 'EEEE, MMMM d')}`;
  } else if (!isSearch) {
    const now = new Date();
    timeMin = startOfDay(now);
    timeMax = endOfDay(now);
    title = "Today's events";
  }

  // Extract search query if any
  let query = promptText;
  if (dateMatchedText) {
    query = query.replace(new RegExp(escapeRegExp(dateMatchedText) + "(?:'s|s)?", 'gi'), ' ');
  }
  query = query
    .replace(/^(?:tell\s+me\s+about|tell\s+me\s+for|tell\s+me|show\s+me\s+about|show\s+me|give\s+me\s+info\s+about|give\s+me\s+details\s+about|give\s+me|what's\s+about|whats\s+about|what\s+is\s+about|what's|whats|what\s+is|when's|whens|when\s+is|where's|wheres|where\s+is|who's|whos|who\s+is|do\s+i\s+have|is\s+there|are\s+there|check\s+my|check\s+the|check|show\s+details\s+for|show\s+details\s+of|view\s+details\s+for|get\s+details\s+for|details\s+for|details\s+of|details\s+about|details\s+on|show\s+info\s+for|show\s+info\s+about|info\s+for|info\s+about|info\s+on|search\s+for|search|find|look\s*up|show\s+events?\s+for|show\s+events?\s+with|show\s+events?\s+about|show\s+schedule\s+for|show|list|view)\s+/gi, ' ')
    .replace(/\b(?:what'?s\s+on|what\s+is\s+on)\b/gi, ' ')
    .replace(/\b(?:details|info|events?|schedule|calendar|agenda|about|all|everything|upcoming|this\s+week|next\s+week|week)\b/gi, ' ')
    .replace(/(?:^|\s)['"‘’]?(?:for|of|about|on|with|at|the|my|me|a|an|s|'s|any)['"‘’]?(?=\s|$)/gi, ' ')
    .replace(/['"‘’?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (query.length > 0) {
    if (timeMin && timeMax) {
      const events = await service.listEvents({ timeMin, timeMax, calendarId });
      const matching = events.filter((e) => matchesTerm(e, query.toLowerCase()));
      if (matching.length > 0) {
        output.plain(formatSearchResults(matching, query));
        return;
      }
      output.info(`Nothing matching "${query}" in that range. Searching all recent and upcoming events...`);
    }

    const searchResults = await service.searchEvents(query, calendarId);
    output.plain(formatSearchResults(searchResults, query));
    return;
  }

  const events = await service.listEvents({ timeMin, timeMax, calendarId });
  output.plain(formatEventList(events, title));
}

/** Returns false when nothing matched a soft verb, so the prompt becomes a new event. */
async function handleDelete(promptText: string, soft: boolean, calendarId: string, service: CalendarService, options: PromptOptions): Promise<boolean> {
  const targetTerm = promptText.replace(DELETE_VERB_RE, '').trim();
  if (!targetTerm) {
    throw new ValidationError('Say which event to delete.', 'Example: nowa "delete standup tomorrow"');
  }

  const candidates = await findTargetEvents(targetTerm, calendarId, service);
  if (candidates.length === 0) {
    if (soft) return false;
    output.warning(`No event matches "${targetTerm}". Nothing was deleted.`);
    output.plain(chalk.dim('Run `nowa list --week` to see events, then `nowa delete <id>`.'));
    return true;
  }

  if (soft) {
    output.plain(chalk.dim(`(To create a new event called "${promptText}" instead, use: nowa add "${promptText}")`));
  }

  const target = await pickEvent(candidates, 'delete', { yes: options.yes, term: targetTerm });
  if (!target) {
    output.info('Deletion cancelled.');
    return true;
  }

  await confirmAndDeleteEvent(service, target, calendarId, { yes: options.yes });
  return true;
}

/** Returns false when nothing matched a soft verb, so the prompt becomes a new event. */
async function handleEdit(promptText: string, soft: boolean, calendarId: string, service: CalendarService, options: PromptOptions): Promise<boolean> {
  const withoutVerb = promptText.replace(EDIT_VERB_RE, '').trim();
  const toMatch = withoutVerb.match(/^(.*?)\s+to\s+(.+)$/i);
  const targetTerm = (toMatch ? toMatch[1] : withoutVerb).trim();
  const newWhen = toMatch ? toMatch[2].trim() : '';

  if (!targetTerm) {
    if (soft) return false;
    throw new ValidationError('Say which event to change.', 'Example: nowa "move standup to 3pm"');
  }

  const candidates = await findTargetEvents(targetTerm, calendarId, service);
  if (candidates.length === 0) {
    if (soft) return false;
    output.warning(`No event matches "${targetTerm}". Nothing was changed.`);
    output.plain(chalk.dim('Run `nowa list --week` to see events, then `nowa edit <id>`.'));
    return true;
  }

  const target = await pickEvent(candidates, 'edit', { yes: options.yes, term: targetTerm });
  if (!target) {
    output.info('Edit cancelled.');
    return true;
  }

  if (newWhen) {
    const { start, end } = resolveRescheduleTime(newWhen, target);

    output.plain(`\n${chalk.bold('Reschedule Event')}\n`);
    output.plain(chalk.bold(target.title));
    output.plain(`From: ${formatHeaderDate(target.start)} · ${formatEventTime(target)}`);
    output.plain(`To:   ${formatHeaderDate(start)} · ${fmtTime(start)} – ${formatTime(end)}`);
    if (target.attendees && target.attendees.length > 0) {
      output.plain(chalk.dim(`Guests (${target.attendees.length}) will be emailed about the change.`));
    }
    output.plain('');

    const confirmed = await confirmAction('Reschedule this event?', { yes: options.yes });
    if (!confirmed) {
      output.info('Reschedule cancelled.');
      return true;
    }

    await service.updateEvent(target.id, { start, end, allDay: false, calendarId });
    output.success(`"${target.title}" rescheduled.`);
    return true;
  }

  if (options.yes || !process.stdin.isTTY) {
    throw new ValidationError('Say what to change.', `Example: nowa "move ${targetTerm} to 3pm", or nowa edit ${target.id} --time 3pm`);
  }

  const updated = await promptEditEvent(target);
  if (!updated) {
    output.info('Edit cancelled.');
    return true;
  }
  await service.updateEvent(target.id, { ...updated, calendarId });
  output.success('Event updated.');
  return true;
}

export async function handleNaturalLanguagePrompt(
  promptText: string,
  calendarService: CalendarService,
  options: PromptOptions = {}
): Promise<void> {
  const text = promptText.trim();
  const p = text.toLowerCase();
  const calendarId = await resolveCalendarId(calendarService, options.calendar);
  const opts = { ...options, calendar: calendarId };

  // 1. Search / list
  if (SEARCH_PREFIX.test(p) || SEARCH_ANYWHERE.test(p) || LIST_PREFIX.test(p) || LIST_ANYWHERE.test(p)) {
    await handleSearchOrList(text, p, calendarId, calendarService);
    return;
  }

  // 2. Delete
  if (STRONG_DELETE.test(p) || SOFT_DELETE.test(p)) {
    const handled = await handleDelete(text, !STRONG_DELETE.test(p), calendarId, calendarService, opts);
    if (handled) return;
  }

  // 3. Edit / reschedule
  if (STRONG_EDIT.test(p) || SOFT_EDIT.test(p)) {
    const handled = await handleEdit(text, !STRONG_EDIT.test(p), calendarId, calendarService, opts);
    if (handled) return;
  }

  // 4. Default: create an event
  await handleLocalEventCreation(text, calendarService, opts);
}

export async function handleLocalEventCreation(
  promptText: string,
  calendarService: CalendarService,
  options: PromptOptions = {}
): Promise<void> {
  await processAndCreateParsedEvent(parseNaturalEvent(promptText), calendarService, options);
}

async function processAndCreateParsedEvent(
  parsedEvent: ParsedEvent,
  calendarService: CalendarService,
  options: PromptOptions
): Promise<void> {
  const { title, start, end, location, description } = parsedEvent;

  const { createMeetLink, attendees: flagAttendees } = collectAttendees(options);
  const attendees = parseEmails([...flagAttendees, ...(parsedEvent.emails || [])]);

  if (parsedEvent.timeGuessed) {
    output.warning(`No date or time found in your request, so it is set for ${formatHeaderDate(start)} at ${formatTime(start)}.`);
  }

  printEventPreview('New event', {
    title,
    start,
    end,
    location,
    description,
    meet: createMeetLink,
    attendees
  });

  const confirmed = await confirmAction('Create this event?', { yes: options.yes });
  if (!confirmed) {
    output.info('Event creation cancelled.');
    return;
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

  printSavedEvent('Event created', created);
}

export function registerNaturalCommand(program: Command, calendarService: CalendarService): void {
  // `nowa ai` used to call NVIDIA AI. It is gone; without this, "ai" would end up in the event title.
  program
    .command('ai <prompt...>', { hidden: true })
    .allowUnknownOption()
    .action(() => {
      throw new ValidationError(
        'AI parsing has been removed from nowa.',
        'Use the built-in parser instead: nowa "lunch with Sam tomorrow 1pm"'
      );
    });

  program
    .command('parse <prompt...>')
    .alias('quick')
    .description('Create, find, move or delete events from a plain-English request')
    .option('--email <emails...>', 'Guest email(s) to invite (space or comma-separated)')
    .option('--meet [email...]', 'Add a Google Meet link and optionally invite recipient email(s)')
    .option('--with <emails...>', 'Guest emails to invite')
    .option('--attendees <emails...>', 'Guest emails to invite')
    .option('--calendar <id>', 'Calendar ID or name', 'primary')
    .option('-y, --yes', 'Skip the confirmation prompt')
    .action(async (promptParts, options) => {
      const promptText = promptParts.join(' ');
      await handleNaturalLanguagePrompt(promptText, calendarService, options);
    });
}
