import chalk from 'chalk';
import { CalendarEvent } from '../types/calendar.js';
import { output } from './output.js';
import { formatHeaderDate, formatTime, formatDuration, isInPast } from '../utils/dates.js';

export interface EventPreview {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  description?: string;
  meet?: boolean;
  attendees?: string[];
}

function whenLine(e: { start: Date; end: Date; allDay?: boolean }): string {
  if (e.allDay) return `${formatHeaderDate(e.start)} · All day`;
  return `${formatHeaderDate(e.start)} · ${formatTime(e.start)} – ${formatTime(e.end)}`;
}

/** Prints what is about to be created/changed, with a warning for past start times. */
export function printEventPreview(heading: string, e: EventPreview): void {
  output.plain(`\n${chalk.bold(heading)}\n`);
  output.plain(chalk.bold(e.title));
  output.plain(whenLine(e));
  output.plain(`Duration · ${formatDuration(e.start, e.end, e.allDay)}`);
  if (e.meet) output.plain(`Google Meet · ${chalk.cyan('a link will be created')}`);
  if (e.attendees && e.attendees.length > 0) {
    output.plain(`Guests · ${e.attendees.join(', ')} ${chalk.dim('(they will get an email invite)')}`);
  }
  if (e.location) output.plain(`Location · ${e.location}`);
  if (e.description) output.plain(`Description · ${e.description}`);
  if (!e.allDay && isInPast(e.start)) {
    output.plain('');
    output.warning('This start time is in the past.');
  }
  output.plain('');
}

/** Says who else, or which dates, a change affects. Returns true if it printed something. */
export function printChangeNotes(event: CalendarEvent, action: 'change' | 'delete'): boolean {
  const notes: string[] = [];
  if (event.attendees && event.attendees.length > 0) {
    notes.push(
      `Guests (${event.attendees.length}) will ${action === 'delete' ? 'get a cancellation email' : 'be emailed about the change'}.`
    );
  }
  if (event.repeats) notes.push(`This event repeats. Only this date will be ${action === 'delete' ? 'deleted' : 'changed'}.`);
  for (const note of notes) output.plain(chalk.dim(note));
  return notes.length > 0;
}

/** Prints the event as saved, including its ID for later edit/delete. */
export function printSavedEvent(message: string, created: CalendarEvent): void {
  output.plain('');
  output.success(message);
  output.plain('');
  output.plain(`${chalk.bold(created.title)} ${chalk.dim(`(id: ${created.id})`)}`);
  output.plain(whenLine(created));
  if (created.calendarName) output.plain(`Calendar · ${created.calendarName}`);
  if (created.meetLink) {
    output.plain(`Google Meet · ${chalk.cyan(created.meetLink)}`);
  }
  if (created.attendees && created.attendees.length > 0) {
    output.plain(`Guests · ${created.attendees.join(', ')} ${chalk.dim('(invites sent)')}`);
  }
}
