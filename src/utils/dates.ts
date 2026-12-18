import { addDays } from 'date-fns/addDays';
import { addMinutes } from 'date-fns/addMinutes';
import { setHours } from 'date-fns/setHours';
import { setMinutes } from 'date-fns/setMinutes';
import { setSeconds } from 'date-fns/setSeconds';
import { setMilliseconds } from 'date-fns/setMilliseconds';
import { format } from 'date-fns/format';
import { isSameDay } from 'date-fns/isSameDay';
import { parse } from 'date-fns/parse';
import { isValid } from 'date-fns/isValid';
import { differenceInMinutes } from 'date-fns/differenceInMinutes';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import * as chrono from 'chrono-node';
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

const DATE_TIME_EXAMPLES =
  'Examples:\n\n  tomorrow 3pm\n  Friday 10:30am\n  next Monday 9am\n  Dec 20 2pm\n  2026-08-15 14:30';

function dateError(): ValidationError {
  return new ValidationError("I couldn't understand that date or time.", DATE_TIME_EXAMPLES);
}

function atTime(date: Date, hours: number, minutes: number): Date {
  return setMilliseconds(setSeconds(setHours(setMinutes(date, minutes), hours), 0), 0);
}

/**
 * Parses time string like "3pm", "10:30am", "14:30", "3:00 PM", "noon", "midnight"
 */
export function parseTimeString(timeStr: string): { hours: number; minutes: number } | null {
  const clean = timeStr.trim().toLowerCase().replace(/^at\s+/, '');

  if (clean === 'noon' || clean === 'midday') return { hours: 12, minutes: 0 };
  if (clean === 'midnight') return { hours: 0, minutes: 0 };

  // 12-hour format with am/pm (e.g., "3pm", "10:30am", "3:00 pm", "3 p.m.")
  const ampmMatch = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)$/);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    const period = ampmMatch[3].replace(/\./g, '');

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
 * Parses a YYYY-MM-DD string as a LOCAL date (midnight local time).
 * `new Date("2026-08-15")` would be UTC midnight, which lands on the wrong
 * day/time for anyone not in UTC.
 */
export function parseLocalDate(value: string, referenceDate: Date = new Date()): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = parse(value, 'yyyy-MM-dd', referenceDate);
  return isValid(parsed) ? parsed : null;
}

/**
 * Natural date/time parsing function for CLI input.
 * Supports:
 * - "today", "tomorrow", "Friday" (date only defaults to 9:00 AM)
 * - "today 3pm", "tomorrow at 10:30am", "Friday 14:30"
 * - "2026-08-15 14:30", "2026-08-15"
 * - Anything chrono understands: "next friday 3pm", "Dec 20 2pm", "in 2 hours"
 */
export function parseDateTime(input: string, referenceDate: Date = new Date()): Date {
  if (!input || !input.trim()) {
    throw dateError();
  }

  const raw = input.trim().replace(/\s+/g, ' ');
  const parts = raw.split(' ');
  const datePart = parts[0].toLowerCase();
  const timePart = parts.slice(1).join(' ').replace(/^at\s+/i, '');

  const base = setMilliseconds(setSeconds(new Date(referenceDate), 0), 0);
  let targetDate: Date | null = null;

  if (datePart === 'today') {
    targetDate = base;
  } else if (datePart === 'tomorrow') {
    targetDate = addDays(base, 1);
  } else if (WEEKDAYS[datePart] !== undefined) {
    // Same weekday as today means today (matches the natural-language parser)
    const daysToAdd = (WEEKDAYS[datePart] - base.getDay() + 7) % 7;
    targetDate = addDays(base, daysToAdd);
  } else {
    targetDate = parseLocalDate(parts[0], base);
  }

  if (targetDate) {
    if (!timePart) {
      return atTime(targetDate, 9, 0);
    }
    const parsedTime = parseTimeString(timePart);
    if (parsedTime) {
      return atTime(targetDate, parsedTime.hours, parsedTime.minutes);
    }
  }

  // Fallback: full natural-language parsing ("next friday 3pm", "Dec 20 2pm")
  const results = chrono.parse(raw, base, { forwardDate: true });
  if (results.length > 0) {
    const result = results[0];
    const leftover = raw
      .replace(result.text, ' ')
      .replace(/\b(?:at|on)\b/gi, ' ')
      .trim();
    if (!leftover) {
      let date = result.start.date();
      if (!result.start.isCertain('hour')) {
        date = atTime(date, 9, 0);
      }
      return setMilliseconds(setSeconds(date, 0), 0);
    }
  }

  throw dateError();
}

/**
 * Builds a new start time for `edit`: a missing date keeps the event's date,
 * a missing time keeps the event's time.
 */
export function combineEditDateTime(existing: Date, dateStr?: string, timeStr?: string): Date {
  if (dateStr && timeStr) {
    return parseDateTime(`${dateStr} ${timeStr}`);
  }
  if (dateStr) {
    const day = parseDateTime(dateStr);
    return atTime(day, existing.getHours(), existing.getMinutes());
  }
  if (timeStr) {
    return parseDateTime(`${format(existing, 'yyyy-MM-dd')} ${timeStr}`);
  }
  return existing;
}

/**
 * Parses duration strings into total minutes.
 * Supports: "30m", "1h", "1.5h", "1h30m", "1 hour 30 minutes", "90 min", "1:30", "2d"
 */
export function parseDurationMinutes(input: string): number {
  if (!input || !input.trim()) {
    return 60; // Default 1 hour
  }

  const clean = input.trim().toLowerCase();
  const examples = 'Examples: 30m, 1h, 1.5h, 1h30m, 1:30';

  // "1:30" -> 1 hour 30 minutes
  const colonMatch = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (colonMatch) {
    const total = parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
    if (total <= 0) throw new ValidationError('Duration must be greater than zero.', examples);
    return total;
  }

  if (/^\d+(?:\.\d+)?$/.test(clean)) {
    throw new ValidationError(
      `Add a unit to the duration "${input.trim()}".`,
      `Did you mean ${clean}m or ${clean}h?\n\n${examples}`
    );
  }

  const unitRe = /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|hr|h|minutes?|mins?|min|m)(?![a-z])/g;
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = unitRe.exec(clean)) !== null) {
    matched = true;
    const value = parseFloat(match[1]);
    const unit = match[2];
    if (unit.startsWith('d')) total += value * 24 * 60;
    else if (unit.startsWith('h')) total += value * 60;
    else total += value;
  }

  const leftover = clean.replace(unitRe, ' ').replace(/\b(?:and)\b/g, ' ').replace(/[\s,]+/g, '');
  if (!matched || leftover) {
    throw new ValidationError(`I couldn't understand the duration "${input.trim()}".`, examples);
  }

  const minutes = Math.round(total);
  if (minutes <= 0) {
    throw new ValidationError('Duration must be greater than zero.', examples);
  }
  return minutes;
}

/**
 * Start/end for an "instant" meeting: next 5-minute mark at least 2 minutes out, 30 minutes long.
 */
export function instantMeetingWindow(now: Date = new Date(), durationMinutes = 30): { start: Date; end: Date } {
  const soon = addMinutes(now, 2);
  const roundedMinutes = Math.ceil(soon.getMinutes() / 5) * 5;
  const start = setMilliseconds(setSeconds(setMinutes(soon, 0), 0), 0);
  const startRounded = addMinutes(start, roundedMinutes);
  return { start: startRounded, end: addMinutes(startRounded, durationMinutes) };
}

export function isInPast(date: Date, now: Date = new Date()): boolean {
  return date.getTime() < now.getTime() - 60 * 1000;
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
 * Formats time string (e.g., "10:00 AM", "2:30 PM")
 */
export function formatTime(date: Date): string {
  return format(date, 'h:mm a');
}

/**
 * Time label for an event: "All day" for all-day events.
 */
export function formatEventTime(event: { start: Date; allDay?: boolean }): string {
  return event.allDay ? 'All day' : formatTime(event.start);
}

/**
 * Formats short date (e.g., "Aug 10 · 3:00 PM")
 */
export function formatShortDateTime(date: Date): string {
  return format(date, 'MMM d · h:mm a');
}

/**
 * Formats duration between start and end date into human-readable string
 * e.g., "30 minutes", "1 hour", "1.5 hours", "2 days"
 */
export function formatDuration(start: Date, end: Date, allDay = false): string {
  if (allDay) {
    const days = Math.max(1, differenceInCalendarDays(end, start));
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  const diff = differenceInMinutes(end, start);
  if (diff < 60) {
    return `${diff} ${diff === 1 ? 'minute' : 'minutes'}`;
  }
  const hours = diff / 60;
  if (hours % 1 === 0) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const whole = Math.floor(hours);
  const mins = diff - whole * 60;
  return `${whole}h ${mins}m`;
}

export function formatEventDuration(event: { start: Date; end: Date; allDay?: boolean }): string {
  return formatDuration(event.start, event.end, event.allDay);
}
