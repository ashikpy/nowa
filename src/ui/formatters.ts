import chalk from 'chalk';
import { CalendarEvent, CalendarInfo } from '../types/calendar.js';
import { formatDuration, formatHeaderDate, formatShortDateTime, formatTime } from '../utils/dates.js';

export function formatEventList(events: CalendarEvent[], title = 'Upcoming Events'): string {
  if (events.length === 0) {
    return `${chalk.cyan('ℹ')} No events found.\n\nCreate one with:\n\n  ${chalk.green('gcal add "Meeting Title"')}`;
  }

  const lines: string[] = [];
  lines.push(chalk.bold(title));
  lines.push(chalk.dim('─'.repeat(45)));
  lines.push('');

  // Group events by day header
  const groups: { [header: string]: CalendarEvent[] } = {};
  const headerOrder: string[] = [];

  for (const event of events) {
    const header = formatHeaderDate(event.start);
    if (!groups[header]) {
      groups[header] = [];
      headerOrder.push(header);
    }
    groups[header].push(event);
  }

  for (let i = 0; i < headerOrder.length; i++) {
    const header = headerOrder[i];
    lines.push(chalk.bold(header));
    lines.push('');

    const groupEvents = groups[header];
    for (const event of groupEvents) {
      const timeStr = formatTime(event.start);
      const durationStr = formatDuration(event.start, event.end);
      const idBadge = chalk.dim(`(id: ${event.id})`);

      lines.push(`${chalk.cyan(timeStr.padEnd(10))} ${chalk.bold(event.title)} ${idBadge}`);
      lines.push(`${' '.repeat(11)}${chalk.dim(durationStr)}`);
      if (event.meetLink) {
        lines.push(`${' '.repeat(11)}${chalk.cyan('📹 ' + event.meetLink)}`);
      }
      if (event.attendees && event.attendees.length > 0) {
        lines.push(`${' '.repeat(11)}${chalk.dim('👥 ' + event.attendees.join(', '))}`);
      }
      if (event.location) {
        lines.push(`${' '.repeat(11)}${chalk.dim('📍 ' + event.location)}`);
      }
      lines.push('');
    }
  }

  lines.push(chalk.dim('─'.repeat(45)));
  const countStr = events.length === 1 ? '1 event' : `${events.length} events`;
  lines.push(chalk.dim(countStr));

  return lines.join('\n');
}

export function formatCalendarList(calendars: CalendarInfo[]): string {
  if (calendars.length === 0) {
    return `${chalk.cyan('ℹ')} No calendars available.`;
  }

  const lines: string[] = [];
  lines.push(chalk.bold('Your Google Calendars'));
  lines.push(chalk.dim('─'.repeat(45)));
  lines.push('');

  for (const cal of calendars) {
    const primaryBadge = cal.primary ? chalk.green(' [Primary]') : '';
    lines.push(`${chalk.cyan('•')} ${chalk.bold(cal.summary)}${primaryBadge}`);
    lines.push(`  ${chalk.dim(`ID: ${cal.id}`)}`);
    if (cal.timeZone) {
      lines.push(`  ${chalk.dim(`Time Zone: ${cal.timeZone}`)}`);
    }
    lines.push('');
  }

  lines.push(chalk.dim('─'.repeat(45)));
  const countStr = calendars.length === 1 ? '1 calendar' : `${calendars.length} calendars`;
  lines.push(chalk.dim(countStr));

  return lines.join('\n');
}

export function formatEventSummary(event: {
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
  meetLink?: string;
  attendees?: string[];
}): string {
  const lines: string[] = [];
  lines.push(chalk.bold(event.title));
  lines.push(formatHeaderDate(event.start) + ' · ' + formatTime(event.start));
  lines.push(`Duration · ${formatDuration(event.start, event.end)}`);

  if (event.meetLink) {
    lines.push(`Google Meet · ${chalk.cyan(event.meetLink)}`);
  }
  if (event.attendees && event.attendees.length > 0) {
    lines.push(`Attendees · ${event.attendees.join(', ')}`);
  }
  if (event.location) {
    lines.push(`Location · ${event.location}`);
  }
  if (event.description) {
    lines.push(`Description · ${event.description}`);
  }

  return lines.join('\n');
}

export function formatSearchResults(events: CalendarEvent[], query: string): string {
  if (events.length === 0) {
    return `${chalk.cyan('ℹ')} No events found for "${query}".`;
  }

  const lines: string[] = [];
  lines.push(chalk.bold(`Search results for "${query}"`));
  lines.push('');

  events.forEach((event, index) => {
    lines.push(`${chalk.cyan(`${index + 1}.`)} ${chalk.bold(event.title)} ${chalk.dim(`(id: ${event.id})`)}`);
    lines.push(`   ${chalk.dim(formatShortDateTime(event.start))}`);
    if (event.meetLink) {
      lines.push(`   ${chalk.cyan('📹 ' + event.meetLink)}`);
    }
    if (event.attendees && event.attendees.length > 0) {
      lines.push(`   ${chalk.dim('👥 ' + event.attendees.join(', '))}`);
    }
    if (event.location) {
      lines.push(`   ${chalk.dim('📍 ' + event.location)}`);
    }
    lines.push('');
  });

  const countStr = events.length === 1 ? '1 result' : `${events.length} results`;
  lines.push(chalk.dim(countStr));

  return lines.join('\n');
}
