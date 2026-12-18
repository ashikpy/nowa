import { input as inputPrompt, confirm as confirmPrompt, select as selectPrompt } from '@inquirer/prompts';
import { CalendarEvent } from '../types/calendar.js';
import { parseDateTime, parseDurationMinutes, formatTime, formatShortDateTime } from '../utils/dates.js';
import { validateTitle } from '../utils/validation.js';
import { ValidationError } from '../utils/errors.js';
import { addDays } from 'date-fns/addDays';
import { addMinutes } from 'date-fns/addMinutes';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { format } from 'date-fns/format';

export interface EventPromptResult {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  description?: string;
}

function isInteractive(): boolean {
  return !!process.stdin.isTTY && !!process.stdout.isTTY;
}

export async function promptConfirm(message: string, defaultYes = true): Promise<boolean> {
  return await confirmPrompt({
    message,
    default: defaultYes
  });
}

/**
 * Asks for confirmation unless --yes was given. Without a terminal to ask in,
 * fails with a hint instead of hanging or guessing.
 */
export async function confirmAction(message: string, options: { yes?: boolean; defaultYes?: boolean } = {}): Promise<boolean> {
  if (options.yes) return true;
  if (!isInteractive()) {
    throw new ValidationError('This action needs confirmation, but no terminal is attached.', 'Re-run with --yes to skip the confirmation.');
  }
  return promptConfirm(message, options.defaultYes ?? true);
}

/**
 * Lets the user choose one of several matching events. Returns null if they cancel.
 * Without a terminal (or with --yes), several matches is an error, never a guess.
 */
export async function pickEvent(
  matches: CalendarEvent[],
  verb: string,
  options: { yes?: boolean; term?: string } = {}
): Promise<CalendarEvent | null> {
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  const label = (e: CalendarEvent) =>
    `${e.title} · ${e.allDay ? `${format(e.start, 'MMM d')} · All day` : formatShortDateTime(e.start)}`;

  if (options.yes || !isInteractive()) {
    throw new ValidationError(
      `${matches.length} events match${options.term ? ` "${options.term}"` : ''}. Not choosing one automatically.`,
      matches.slice(0, 10).map((e) => `  ${e.id}  ${label(e)}`).join('\n') +
        `\n\nBe more specific, or use the ID: nowa ${verb} <id>`
    );
  }

  const choice = await selectPrompt<string>({
    message: `${matches.length} events match. Which one do you want to ${verb}?`,
    choices: [
      ...matches.slice(0, 25).map((e) => ({ name: label(e), value: e.id })),
      { name: 'Cancel', value: '__cancel__' }
    ]
  });
  if (choice === '__cancel__') return null;
  return matches.find((e) => e.id === choice) || null;
}

const validateDateTime = (dateStr: string) => (timeStr: string) => {
  try {
    parseDateTime(`${dateStr} ${timeStr}`);
    return true;
  } catch {
    return 'I couldn\'t understand that time. Try "3pm", "10:30am" or "14:30".';
  }
};

const validateDate = (val: string) => {
  try {
    parseDateTime(val);
    return true;
  } catch {
    return 'I couldn\'t understand that date. Try "today", "tomorrow", "Friday" or "2026-08-15".';
  }
};

const validateDuration = (val: string) => {
  try {
    parseDurationMinutes(val);
    return true;
  } catch (err: any) {
    return err?.message || 'Try "30m", "1h" or "1h30m".';
  }
};

export async function promptCreateEvent(initialTitle?: string): Promise<EventPromptResult | null> {
  console.log('\nCreate Event (type "back" to cancel)\n');

  const title = await inputPrompt({
    message: 'Event title:',
    default: initialTitle,
    validate: (val) => {
      if (!val || !val.trim()) return 'Event title cannot be empty.';
      return true;
    }
  });

  if (title.trim().toLowerCase() === 'back' || title.trim().toLowerCase() === 'cancel') {
    return null;
  }

  const dateStr = await inputPrompt({
    message: 'Date:',
    default: 'today',
    validate: validateDate
  });

  const timeStr = await inputPrompt({
    message: 'Time (or "all day"):',
    default: '9:00 AM',
    validate: (val) => (/^all[\s-]?day$/i.test(val.trim()) ? true : validateDateTime(dateStr)(val))
  });

  const allDay = /^all[\s-]?day$/i.test(timeStr.trim());

  const durationStr = await inputPrompt({
    message: 'Duration:',
    default: allDay ? '1d' : '1 hour',
    validate: validateDuration
  });

  const location = await inputPrompt({
    message: 'Location (optional):'
  });

  const description = await inputPrompt({
    message: 'Description (optional):'
  });

  const durationMinutes = parseDurationMinutes(durationStr);
  let start: Date;
  let end: Date;
  if (allDay) {
    start = parseDateTime(dateStr);
    start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    end = addDays(start, Math.max(1, Math.round(durationMinutes / 1440)));
  } else {
    start = parseDateTime(`${dateStr} ${timeStr}`);
    end = addMinutes(start, durationMinutes);
  }

  return {
    title: validateTitle(title),
    start,
    end,
    allDay,
    location: location?.trim() || undefined,
    description: description?.trim() || undefined
  };
}

export async function promptEditEvent(event: CalendarEvent): Promise<EventPromptResult | null> {
  console.log('\nEdit Event (press Enter to keep a value, type "back" to cancel)\n');

  const title = await inputPrompt({
    message: 'Title:',
    default: event.title,
    validate: (val) => {
      if (!val || !val.trim()) return 'Event title cannot be empty.';
      return true;
    }
  });

  if (title.trim().toLowerCase() === 'back' || title.trim().toLowerCase() === 'cancel') {
    return null;
  }

  const dateStr = await inputPrompt({
    message: 'Date:',
    default: format(event.start, 'yyyy-MM-dd'),
    validate: validateDate
  });

  const timeStr = await inputPrompt({
    message: 'Time (or "all day"):',
    default: event.allDay ? 'all day' : formatTime(event.start),
    validate: (val) => (/^all[\s-]?day$/i.test(val.trim()) ? true : validateDateTime(dateStr)(val))
  });

  const allDay = /^all[\s-]?day$/i.test(timeStr.trim());

  const initialDurationStr = event.allDay
    ? `${Math.max(1, differenceInCalendarDays(event.end, event.start))}d`
    : `${Math.round((event.end.getTime() - event.start.getTime()) / (1000 * 60))}m`;

  const durationStr = await inputPrompt({
    message: 'Duration:',
    default: allDay === !!event.allDay ? initialDurationStr : allDay ? '1d' : '1h',
    validate: validateDuration
  });

  const location = await inputPrompt({
    message: 'Location:',
    default: event.location || ''
  });

  const description = await inputPrompt({
    message: 'Description:',
    default: event.description || ''
  });

  const durationMinutes = parseDurationMinutes(durationStr);
  let start: Date;
  let end: Date;
  if (allDay) {
    const day = parseDateTime(dateStr);
    start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    end = addDays(start, Math.max(1, Math.round(durationMinutes / 1440)));
  } else {
    start = parseDateTime(`${dateStr} ${timeStr}`);
    end = addMinutes(start, durationMinutes);
  }

  return {
    title: validateTitle(title),
    start,
    end,
    allDay,
    // Empty string clears the field on Google's side
    location: location?.trim() ?? '',
    description: description?.trim() ?? ''
  };
}
