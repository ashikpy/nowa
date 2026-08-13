import chalk from 'chalk';
import { format } from 'date-fns';
import { CalendarEvent, CalendarInfo } from '../types/calendar.js';
import { formatDuration, formatHeaderDate, formatShortDateTime, formatTime } from '../utils/dates.js';

export function formatEventList(events: CalendarEvent[], title = 'Upcoming Events'): string {
  if (events.length === 0) {
    return [
      '',
      chalk.bold.cyan(`🗓️   ${title}`),
      chalk.dim('─'.repeat(55)),
      chalk.yellow('  ℹ  No events found for this view.'),
      chalk.dim('  Create one with: ') + chalk.green('gcal add "Meeting Title"'),
      chalk.dim('─'.repeat(55)),
      ''
    ].join('\n');
  }

  const lines: string[] = [];

  const totalCount = events.length === 1 ? '1 event' : `${events.length} events`;
  lines.push('');
  lines.push(`${chalk.bold.cyan(`🗓️   ${title.toUpperCase()}`)} ${chalk.dim(`(${totalCount})`)}`);
  lines.push('');

  // Group events by Date (DD-MONTH-YYYY)
  const dateGroups: { [dateKey: string]: CalendarEvent[] } = {};
  const dateOrder: string[] = [];

  for (const event of events) {
    const dateKey = format(event.start, 'dd-MMMM-yyyy').toUpperCase();
    if (!dateGroups[dateKey]) {
      dateGroups[dateKey] = [];
      dateOrder.push(dateKey);
    }
    dateGroups[dateKey].push(event);
  }

  const timeW = 11;
  const titleW = 32;
  const durW = 11;
  const detailW = 14;

  const totalInnerW = timeW + 1 + titleW + 1 + durW + 1 + detailW;

  for (const dateKey of dateOrder) {
    const groupEvents = dateGroups[dateKey];

    // Top border
    lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));
    // Date Header
    const headerStr = `  📅  ${dateKey} (${groupEvents.length} event${groupEvents.length === 1 ? '' : 's'})`;
    lines.push(chalk.cyan('│') + chalk.bold.white(headerStr.padEnd(totalInnerW)) + chalk.cyan('│'));
    // Header divider
    lines.push(
      chalk.cyan(
        '├' +
          '─'.repeat(timeW) +
          '┬' +
          '─'.repeat(titleW) +
          '┬' +
          '─'.repeat(durW) +
          '┬' +
          '─'.repeat(detailW) +
          '┤'
      )
    );

    for (const event of groupEvents) {
      const timeStr = formatTime(event.start);
      const plainTimeCell = (' ' + timeStr).padEnd(timeW);
      const isPM = timeStr.toUpperCase().includes('PM');
      const timeCell = isPM
        ? chalk.bold.magenta(plainTimeCell)
        : chalk.bold.yellow(plainTimeCell);

      const truncTitle =
        event.title.length > titleW - 3
          ? event.title.slice(0, titleW - 4) + '…'
          : event.title;
      const titleCell = (' ' + truncTitle).padEnd(titleW);

      const durationStr = formatDuration(event.start, event.end);
      const durCell = (' ' + durationStr).padEnd(durW);

      let detailText = '';
      if (event.meetLink) {
        detailText = '📹 Meet';
      } else if (event.location) {
        detailText = `📍 ${event.location.slice(0, 8)}`;
      } else {
        detailText = `id: ${event.id.slice(0, 7)}`;
      }
      const detailCell = (' ' + detailText).padEnd(detailW);

      lines.push(
        chalk.cyan('│') +
          timeCell +
          chalk.cyan('│') +
          chalk.bold.white(titleCell) +
          chalk.cyan('│') +
          chalk.dim(durCell) +
          chalk.cyan('│') +
          chalk.green(detailCell) +
          chalk.cyan('│')
      );
    }

    // Bottom border
    lines.push(
      chalk.cyan(
        '└' +
          '─'.repeat(timeW) +
          '┴' +
          '─'.repeat(titleW) +
          '┴' +
          '─'.repeat(durW) +
          '┴' +
          '─'.repeat(detailW) +
          '┘'
      )
    );
    lines.push('');
  }

  lines.push(chalk.dim('💡 Tip: Run ') + chalk.cyan('gcal list --all') + chalk.dim(' to view all upcoming events.'));
  lines.push('');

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

export function formatEventDetailsCard(event: CalendarEvent): string {
  const lines: string[] = [];
  const labelWidth = 17;
  const maxContentWidth = 65;
  const totalInnerW = labelWidth + 1 + maxContentWidth;

  const truncTitle = event.title.length > 45 ? event.title.slice(0, 42) + '...' : event.title;
  const headerTitle = ` 📌  ${truncTitle}`;
  const idStr = `id: ${event.id.slice(0, 10)} `;
  const spaceCount = Math.max(1, totalInnerW - headerTitle.length - idStr.length);
  const spacePad = ' '.repeat(spaceCount);

  lines.push('');
  lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));
  lines.push(
    chalk.cyan('│') +
      chalk.bold.white(headerTitle) +
      spacePad +
      chalk.dim(idStr) +
      chalk.cyan('│')
  );
  lines.push(chalk.cyan('├' + '─'.repeat(labelWidth) + '┬' + '─'.repeat(maxContentWidth) + '┤'));

  const addRow = (label: string, value: string, valueColorFn: (s: string) => string = chalk.white) => {
    const labelCell = (' ' + label).padEnd(labelWidth);
    const maxValLen = maxContentWidth - 2;

    const rawLines = value.split(/\r?\n/);
    const valLines: string[] = [];

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trimEnd();
      if (!trimmed) {
        valLines.push('');
        continue;
      }

      const words = trimmed.split(' ');
      let currentLine = '';

      for (const w of words) {
        if (!w) continue;
        if ((currentLine + (currentLine ? ' ' : '') + w).length <= maxValLen) {
          currentLine += (currentLine ? ' ' : '') + w;
        } else {
          if (currentLine) {
            valLines.push(currentLine);
          }
          currentLine = w;
        }
      }
      if (currentLine) {
        valLines.push(currentLine);
      }
    }

    if (valLines.length === 0) valLines.push('');

    for (let i = 0; i < valLines.length; i++) {
      const lCell = i === 0 ? labelCell : ' '.repeat(labelWidth);
      const vCell = (' ' + valLines[i]).padEnd(maxContentWidth);
      lines.push(
        chalk.cyan('│') +
          chalk.bold.cyan(lCell) +
          chalk.cyan('│') +
          valueColorFn(vCell) +
          chalk.cyan('│')
      );
    }
  };

  const dateTimeStr = `${formatShortDateTime(event.start)} – ${formatTime(event.end)} (${formatDuration(event.start, event.end)})`;
  addRow('📅  Date & Time', dateTimeStr, chalk.bold.yellow);

  if (event.meetLink) {
    addRow('📹  Google Meet', event.meetLink, chalk.cyan);
  }

  if (event.attendees && event.attendees.length > 0) {
    addRow('👥  Attendees', event.attendees.join(', '), chalk.green);
  }

  if (event.location) {
    addRow('📍  Location', event.location, chalk.white);
  }

  if (event.description) {
    addRow('📝  Description', event.description, chalk.white);
  }

  lines.push(chalk.cyan('└' + '─'.repeat(labelWidth) + '┴' + '─'.repeat(maxContentWidth) + '┘'));
  lines.push('');

  return lines.join('\n');
}

export function formatSearchResults(events: CalendarEvent[], query: string): string {
  if (events.length === 0) {
    return [
      '',
      chalk.bold.cyan(`🔍   SEARCH RESULTS FOR "${query.toUpperCase()}"`),
      chalk.dim('─'.repeat(55)),
      chalk.yellow(`  ℹ  No events found matching "${query}".`),
      chalk.dim('─'.repeat(55)),
      ''
    ].join('\n');
  }

  if (events.length === 1) {
    const header = chalk.bold.cyan(`🔍   SEARCH RESULT FOR "${query.toUpperCase()}"`);
    return `${header}\n${formatEventDetailsCard(events[0])}`;
  }

  return formatEventList(events, `SEARCH RESULTS FOR "${query.toUpperCase()}"`);
}
