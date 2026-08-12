import { 
  addDays, 
  setHours, 
  setMinutes, 
  setSeconds, 
  setMilliseconds, 
  format, 
  isSameDay, 
  parse, 
  isValid, 
  differenceInMinutes 
} from 'date-fns';
import { ValidationError } from './errors.js';

const WEEKDAYS: { [key: string]: number } = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6
};

/**
 * Parses time string like "3pm", "10:30am", "14:30", "3:00 PM"
 */
function parseTimeString(timeStr: string): { hours: number; minutes: number } | null {
  const clean = timeStr.trim().toLowerCase();

  // 12-hour format with am/pm (e.g., "3pm", "10:30am", "3:00 pm")
  const ampmMatch = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    const period = ampmMatch[3];

    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) {
      return null;
    }

    if (period === 'pm' && hours < 12) {
      hours += 12;
    } else if (period === 'am' && hours === 12) {
      hours = 0;
    }

    return { hours, minutes };
  }

  // 24-hour format (e.g., "14:30", "09:00")
  const militaryTimeMatch = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (militaryTimeMatch) {
    const hours = parseInt(militaryTimeMatch[1], 10);
    const minutes = parseInt(militaryTimeMatch[2], 10);

    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
      return null;
    }

    return { hours, minutes };
  }

  return null;
}

/**
 * Natural date/time parsing function for CLI input.
 * Supports:
 * - "today", "tomorrow", "Friday"
 * - "today 3pm", "tomorrow 10:30am", "Friday 14:30"
 * - "2026-08-15 14:30", "2026-08-15"
 */
export function parseDateTime(input: string, referenceDate: Date = new Date()): Date {
  if (!input || !input.trim()) {
    throw new ValidationError(
      "I couldn't understand that date or time.",
      'Examples:\n\n  tomorrow 3pm\n  Friday 10:30am\n  2026-08-15 14:30'
    );
  }

  const raw = input.trim();
  const parts = raw.split(/\s+/);
  const datePart = parts[0].toLowerCase();
  const timePart = parts.slice(1).join(' ');

  let targetDate: Date = setMilliseconds(setSeconds(new Date(referenceDate), 0), 0);

  // Determine date component
  if (datePart === 'today') {
    // Keep reference date's day
  } else if (datePart === 'tomorrow') {
    targetDate = addDays(targetDate, 1);
  } else if (WEEKDAYS[datePart] !== undefined) {
    const targetDay = WEEKDAYS[datePart];
    const currentDay = targetDate.getDay();
    let daysToAdd = targetDay - currentDay;
    if (daysToAdd <= 0) {
      daysToAdd += 7; // Next occurrence
    }
    targetDate = addDays(targetDate, daysToAdd);
  } else {
    // Try standard ISO / Date string
    const parsedDirect = new Date(raw);
    if (isValid(parsedDirect) && !isNaN(parsedDirect.getTime())) {
      return parsedDirect;
    }

    // Try parsing date part as YYYY-MM-DD
    const isoParsed = parse(parts[0], 'yyyy-MM-dd', targetDate);
    if (isValid(isoParsed) && !isNaN(isoParsed.getTime())) {
      targetDate = isoParsed;
    } else {
      throw new ValidationError(
        "I couldn't understand that date or time.",
        'Examples:\n\n  tomorrow 3pm\n  Friday 10:30am\n  2026-08-15 14:30'
      );
    }
  }

  // Determine time component if provided
  if (timePart) {
    const parsedTime = parseTimeString(timePart);
    if (!parsedTime) {
      throw new ValidationError(
        "I couldn't understand that date or time.",
        'Examples:\n\n  tomorrow 3pm\n  Friday 10:30am\n  2026-08-15 14:30'
      );
    }
    targetDate = setHours(setMinutes(targetDate, parsedTime.minutes), parsedTime.hours);
  } else if (datePart === 'today' || datePart === 'tomorrow' || WEEKDAYS[datePart] !== undefined) {
    // Default to 9:00 AM if only day is given
    targetDate = setHours(setMinutes(targetDate, 0), 9);
  }

  return targetDate;
}

/**
 * Parses duration strings into total minutes.
 * Supports: "30m", "1h", "1.5h", "30 min", "1 hour", "90 minutes"
 */
export function parseDurationMinutes(input: string): number {
  if (!input || !input.trim()) {
    return 60; // Default 1 hour
  }

  const clean = input.trim().toLowerCase();

  // e.g. "1.5h", "1h", "2 hours", "1.5 hours"
  const hourMatch = clean.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)$/);
  if (hourMatch) {
    const hours = parseFloat(hourMatch[1]);
    if (hours <= 0 || isNaN(hours)) {
      throw new ValidationError('Duration must be greater than zero.');
    }
    return Math.round(hours * 60);
  }

  // e.g. "30m", "45 min", "90 minutes"
  const minMatch = clean.match(/^(\d+)\s*(?:m|min|mins|minute|minutes)$/);
  if (minMatch) {
    const mins = parseInt(minMatch[1], 10);
    if (mins <= 0 || isNaN(mins)) {
      throw new ValidationError('Duration must be greater than zero.');
    }
    return mins;
  }

  // Pure number fallback (treated as minutes)
  const num = parseFloat(clean);
  if (!isNaN(num) && num > 0) {
    return Math.round(num);
  }

  throw new ValidationError('Duration must be greater than zero.', 'Examples: 30m, 1h, 1.5h');
}

/**
 * Formats date header string for list view
 * Examples: "Today · August 8", "Tomorrow · August 9", "Friday · August 14"
 */
export function formatHeaderDate(date: Date, referenceDate: Date = new Date()): string {
  if (isSameDay(date, referenceDate)) {
    return `Today · ${format(date, 'MMMM d')}`;
  }
  if (isSameDay(date, addDays(referenceDate, 1))) {
    return `Tomorrow · ${format(date, 'MMMM d')}`;
  }
  if (date.getFullYear() !== referenceDate.getFullYear()) {
    return format(date, 'EEEE · MMMM d, yyyy');
  }
  return format(date, 'EEEE · MMMM d');
}

/**
 * Formats time string (e.g., "10:00 AM", "02:30 PM")
 */
export function formatTime(date: Date): string {
  return format(date, 'hh:mm a');
}

/**
 * Formats short date (e.g., "Aug 10 · 3:00 PM")
 */
export function formatShortDateTime(date: Date): string {
  return format(date, 'MMM d · h:mm a');
}

/**
 * Formats duration between start and end date into human-readable string
 * e.g., "30 minutes", "1 hour", "1.5 hours"
 */
export function formatDuration(start: Date, end: Date): string {
  const diff = differenceInMinutes(end, start);
  if (diff < 60) {
    return `${diff} ${diff === 1 ? 'minute' : 'minutes'}`;
  }
  const hours = diff / 60;
  if (hours % 1 === 0) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  return `${hours.toFixed(1)} hours`;
}
