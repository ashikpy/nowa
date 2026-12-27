import chalk from 'chalk';
import { format } from 'date-fns/format';
import { CalendarEvent, CalendarInfo } from '../types/calendar.js';
import { formatEventDuration, formatEventTime, formatHeaderDate, formatShortDateTime, formatTime } from '../utils/dates.js';
import { shortEventId } from '../utils/resolve.js';
import { padEndVisible, terminalWidth, truncateVisible, visibleWidth } from './text.js';

/** Inner width for boxed output: fits the terminal, between 60 and 110 columns. */
function boxInnerWidth(): number {
  return Math.min(110, Math.max(60, terminalWidth() - 2));
}

function boxLine(content: string, innerW: number, color = chalk.cyan): string {
  return color('│') + padEndVisible(content, innerW) + color('│');
}

export function formatEventList(
  events: CalendarEvent[],
  title = 'Upcoming events',
  options: { hintAll?: boolean } = {}
): string {
  if (events.length === 0) {
    return [
      '',
      chalk.bold.cyan(title),
      chalk.dim('─'.repeat(55)),
      chalk.yellow('  No events found for this view.'),
      chalk.dim('  Create one with: ') + chalk.green('nowa add "Meeting title" --at "tomorrow 3pm"'),
      chalk.dim('─'.repeat(55)),
      ''
    ].join('\n');
  }

  const lines: string[] = [];

  const totalCount = events.length === 1 ? '1 event' : `${events.length} events`;
  lines.push('');
  lines.push(`${chalk.bold.cyan(title)} ${chalk.dim(`(${totalCount})`)}`);
  lines.push('');

  // Group events by day
  const dateGroups: { [dateKey: string]: CalendarEvent[] } = {};
  const dateOrder: string[] = [];

  for (const event of events) {
    const dateKey = format(event.start, 'yyyy-MM-dd');
    if (!dateGroups[dateKey]) {
      dateGroups[dateKey] = [];
      dateOrder.push(dateKey);
    }
    dateGroups[dateKey].push(event);
  }

  // Column widths: the title column takes whatever room the terminal has left
  const timeW = 10;
  const durW = 13;
  const infoW = 14;
  const idW = 17;
  const innerW = boxInnerWidth();
  const titleW = Math.max(12, innerW - (timeW + durW + infoW + idW) - 4);
  const totalInnerW = timeW + titleW + durW + infoW + idW + 4;

  const cell = (text: string, width: number) => padEndVisible(' ' + truncateVisible(text, width - 2), width);
  const divider = (left: string, mid: string, right: string) =>
    chalk.cyan(left + [timeW, titleW, durW, infoW, idW].map((w) => '─'.repeat(w)).join(mid) + right);

  for (const dateKey of dateOrder) {
    const groupEvents = dateGroups[dateKey];
    const day = groupEvents[0].start;

    lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));
    const headerStr = `  ${formatHeaderDate(day)}  (${groupEvents.length} event${groupEvents.length === 1 ? '' : 's'})`;
    lines.push(boxLine(chalk.bold.white(headerStr), totalInnerW));
    lines.push(divider('├', '┬', '┤'));
    lines.push(
      chalk.cyan('│') +
        [
          cell('Time', timeW),
          cell('Title', titleW),
          cell('Length', durW),
          cell('Details', infoW),
          cell('ID', idW)
        ]
          .map((c) => chalk.dim(c))
          .join(chalk.cyan('│')) +
        chalk.cyan('│')
    );
    lines.push(divider('├', '┼', '┤'));

    for (const event of groupEvents) {
      const timeStr = formatEventTime(event);
      const isPM = timeStr.toUpperCase().includes('PM');
      const timeCell = event.allDay
        ? chalk.bold.cyan(cell(timeStr, timeW))
        : isPM
          ? chalk.bold.magenta(cell(timeStr, timeW))
          : chalk.bold.yellow(cell(timeStr, timeW));

      let detailText = '';
      if (event.meetLink) {
        detailText = 'Meet';
      } else if (event.location) {
        detailText = `@ ${event.location}`;
      } else if (event.calendarName) {
        detailText = event.calendarName;
      }

      lines.push(
        chalk.cyan('│') +
          timeCell +
          chalk.cyan('│') +
          chalk.bold.white(cell(event.title, titleW)) +
          chalk.cyan('│') +
          chalk.dim(cell(formatEventDuration(event), durW)) +
          chalk.cyan('│') +
          chalk.green(cell(detailText, infoW)) +
          chalk.cyan('│') +
          chalk.gray(cell(shortEventId(event.id), idW)) +
          chalk.cyan('│')
      );
    }

    lines.push(divider('└', '┴', '┘'));
    lines.push('');
  }

  lines.push(chalk.dim('Tip: use an ID from the list with ') + chalk.cyan('nowa edit <id>') + chalk.dim(' or ') + chalk.cyan('nowa delete <id>'));
  if (options.hintAll) {
    lines.push(chalk.dim('     ') + chalk.cyan('nowa list --week') + chalk.dim(' or ') + chalk.cyan('nowa list --all') + chalk.dim(' shows more.'));
  }
  lines.push('');

  return lines.join('\n');
}

export function formatCalendarList(calendars: CalendarInfo[]): string {
  if (calendars.length === 0) {
    return `${chalk.cyan('ℹ')} No calendars available.`;
  }

  const lines: string[] = [];
  lines.push(chalk.bold('Your calendars'));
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
  lines.push(chalk.dim('Use a name or ID with --calendar, e.g. ') + chalk.cyan('nowa today --calendar "Work"'));

  return lines.join('\n');
}

export function formatEventSummary(event: {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  description?: string;
  meetLink?: string;
  attendees?: string[];
}): string {
  const lines: string[] = [];
  lines.push(chalk.bold(event.title));
  lines.push(formatHeaderDate(event.start) + ' · ' + formatEventTime(event));
  lines.push(`Duration · ${formatEventDuration(event)}`);

  if (event.meetLink) {
    lines.push(`Google Meet · ${chalk.cyan(event.meetLink)}`);
  }
  if (event.attendees && event.attendees.length > 0) {
    lines.push(`Guests · ${event.attendees.join(', ')}`);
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
  const labelWidth = 16;
  const totalInnerW = boxInnerWidth();
  const maxContentWidth = totalInnerW - labelWidth - 1;

  lines.push('');
  lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));
  lines.push(boxLine(chalk.bold.white(' ' + truncateVisible(event.title, totalInnerW - 2)), totalInnerW));
  lines.push(chalk.cyan('├' + '─'.repeat(labelWidth) + '┬' + '─'.repeat(maxContentWidth) + '┤'));

  const addRow = (label: string, value: string, valueColorFn: (s: string) => string = chalk.white) => {
    const labelCell = padEndVisible(' ' + label, labelWidth);
    const maxValLen = maxContentWidth - 2;

    const valLines: string[] = [];
    for (const rawLine of value.split(/\r?\n/)) {
      const trimmed = rawLine.trimEnd();
      if (!trimmed) {
        valLines.push('');
        continue;
      }

      let currentLine = '';
      for (const w of trimmed.split(' ')) {
        if (!w) continue;
        const candidate = currentLine + (currentLine ? ' ' : '') + w;
        if (visibleWidth(candidate) <= maxValLen) {
          currentLine = candidate;
        } else {
          if (currentLine) valLines.push(currentLine);
          currentLine = truncateVisible(w, maxValLen);
        }
      }
      if (currentLine) valLines.push(currentLine);
    }

    if (valLines.length === 0) valLines.push('');

    for (let i = 0; i < valLines.length; i++) {
      const lCell = i === 0 ? labelCell : ' '.repeat(labelWidth);
      lines.push(
        chalk.cyan('│') +
          chalk.bold.cyan(lCell) +
          chalk.cyan('│') +
          valueColorFn(padEndVisible(' ' + valLines[i], maxContentWidth)) +
          chalk.cyan('│')
      );
    }
  };

  const dateTimeStr = event.allDay
    ? `${format(event.start, 'MMM d')} · All day (${formatEventDuration(event)})`
    : `${formatShortDateTime(event.start)} – ${formatTime(event.end)} (${formatEventDuration(event)})`;
  addRow('When', dateTimeStr, chalk.bold.yellow);

  if (event.meetLink) addRow('Google Meet', event.meetLink, chalk.cyan);
  if (event.attendees && event.attendees.length > 0) addRow('Guests', event.attendees.join(', '), chalk.green);
  if (event.location) addRow('Location', event.location, chalk.white);
  if (event.description) addRow('Description', event.description, chalk.white);
  addRow('ID', event.id, chalk.gray);

  lines.push(chalk.cyan('└' + '─'.repeat(labelWidth) + '┴' + '─'.repeat(maxContentWidth) + '┘'));
  lines.push('');

  return lines.join('\n');
}

export function formatSearchResults(events: CalendarEvent[], query: string): string {
  if (events.length === 0) {
    return [
      '',
      chalk.bold.cyan(`Search results for "${query}"`),
      chalk.dim('─'.repeat(55)),
      chalk.yellow(`  No events found matching "${query}" (searched from 90 days ago onward).`),
      chalk.dim('─'.repeat(55)),
      ''
    ].join('\n');
  }

  if (events.length === 1) {
    const header = chalk.bold.cyan(`Search result for "${query}"`);
    return `${header}\n${formatEventDetailsCard(events[0])}`;
  }

  return formatEventList(events, `Search results for "${query}"`);
}

export function formatMonthCalendarGrid(date: Date, events: CalendarEvent[]): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const monthName = format(date, 'MMMM yyyy');

  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const todayDate = now.getDate();

  // Count events per day (multi-day all-day events count on every day they cover)
  const dayEventCounts: { [day: number]: number } = {};
  for (const event of events) {
    const cursor = new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate());
    const last = event.allDay ? new Date(event.end.getTime() - 1) : event.start;
    while (cursor <= last) {
      if (cursor.getFullYear() === year && cursor.getMonth() === month) {
        const d = cursor.getDate();
        dayEventCounts[d] = (dayEventCounts[d] || 0) + 1;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const lines: string[] = [];
  const colWidth = 7;
  const totalInnerW = colWidth * 7 + 6;

  lines.push('');
  lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));
  lines.push(boxLine(chalk.bold.white(`  ${monthName}`), totalInnerW));
  lines.push(chalk.cyan('├' + ('─'.repeat(colWidth) + '┬').repeat(6) + '─'.repeat(colWidth) + '┤'));

  const daysOfWeek = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const dayHeaderRow = daysOfWeek.map((d) => chalk.bold.cyan(` ${d.padStart(4).padEnd(5)} `)).join(chalk.cyan('│'));
  lines.push(chalk.cyan('│') + dayHeaderRow + chalk.cyan('│'));
  lines.push(chalk.cyan('├' + ('─'.repeat(colWidth) + '┼').repeat(6) + '─'.repeat(colWidth) + '┤'));

  let isFirstRow = true;
  let currentDay = 1;

  while (currentDay <= daysInMonth) {
    const rowCells: string[] = [];
    for (let col = 0; col < 7; col++) {
      if ((isFirstRow && col < firstDayIndex) || currentDay > daysInMonth) {
        rowCells.push(' '.repeat(colWidth));
      } else {
        const isToday = isCurrentMonth && currentDay === todayDate;
        const count = dayEventCounts[currentDay] || 0;

        const numStr = String(currentDay).padStart(2) + (count > 0 ? '•' : ' ');
        const cellStr = ` ${numStr}   `;

        if (isToday) {
          rowCells.push(chalk.bgCyan.black.bold(cellStr));
        } else if (count > 0) {
          rowCells.push(chalk.bold.yellow(cellStr));
        } else {
          rowCells.push(chalk.dim(cellStr));
        }
        currentDay++;
      }
    }

    isFirstRow = false;
    lines.push(chalk.cyan('│') + rowCells.join(chalk.cyan('│')) + chalk.cyan('│'));

    if (currentDay <= daysInMonth) {
      lines.push(chalk.cyan('├' + ('─'.repeat(colWidth) + '┼').repeat(6) + '─'.repeat(colWidth) + '┤'));
    } else {
      lines.push(chalk.cyan('└' + ('─'.repeat(colWidth) + '┴').repeat(6) + '─'.repeat(colWidth) + '┘'));
    }
  }

  lines.push('');
  lines.push(chalk.dim('Legend: ') + chalk.bgCyan.black.bold(' Today ') + '  ' + chalk.yellow.bold(' 15• ') + chalk.dim(' Day with events'));
  lines.push('');

  return lines.join('\n');
}

export function formatDayTimelineBar(events: CalendarEvent[]): string {
  const lines: string[] = [];
  const hours = Array.from({ length: 13 }, (_, i) => i + 8); // 8 AM to 8 PM

  // Mark every hour slot an event touches (a 10:00–10:30 event marks 10am)
  const busyHours = new Set<number>();
  for (const event of events) {
    if (event.allDay) continue;
    const startH = event.start.getHours();
    const sameDay = event.end.toDateString() === event.start.toDateString();
    const endH = sameDay ? event.end.getHours() + (event.end.getMinutes() > 0 ? 1 : 0) : 24;
    for (let h = startH; h < Math.max(startH + 1, endH); h++) {
      busyHours.add(h);
    }
  }

  const hourLabels = hours.map((h) => {
    const period = h >= 12 ? 'p' : 'a';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return String(displayH).padStart(2, ' ') + period;
  });

  const slotBlocks = hours.map((h) => (busyHours.has(h) ? chalk.bold.yellow(' ■ ') : chalk.dim(' · ')));

  const labelRow = hourLabels.map((l) => l.padEnd(4)).join('');
  const slotRow = slotBlocks.join(' ') + ' ';
  const innerW = 52;

  const allDayCount = events.filter((e) => e.allDay).length;

  lines.push('');
  lines.push(chalk.bold.cyan("Today's free/busy (8 AM – 8 PM)"));
  lines.push(chalk.cyan('┌' + '─'.repeat(innerW + 2) + '┐'));
  lines.push(chalk.cyan('│ ') + chalk.bold.white(labelRow) + chalk.cyan(' │'));
  lines.push(chalk.cyan('│ ') + slotRow + chalk.cyan(' │'));
  lines.push(chalk.cyan('└' + '─'.repeat(innerW + 2) + '┘'));
  lines.push('  ' + chalk.bold.yellow('■') + ' Busy    ' + chalk.dim('·') + ' Free' + (allDayCount > 0 ? chalk.dim(`    (+${allDayCount} all-day)`) : ''));
  lines.push('');

  return lines.join('\n');
}

export function formatHelpShortcutCheatSheet(): string {
  const lines: string[] = [];
  const width = 62;

  lines.push(chalk.cyan('┌' + '─'.repeat(width) + '┐'));
  lines.push(boxLine(chalk.bold.white(' nowa TUI keys'), width));
  lines.push(chalk.cyan('├' + '─'.repeat(width) + '┤'));

  const addHotkey = (key: string, desc: string) => {
    lines.push(boxLine(chalk.bold.yellow(`  ${key.padEnd(16)}`) + chalk.dim(desc), width));
  };

  addHotkey('↑ / ↓', 'Move through menu items');
  addHotkey('Enter', 'Choose the highlighted item');
  addHotkey('Type letters', 'Filter the menu (e.g. "del" for Delete)');
  addHotkey('Ctrl + C', 'Back to main menu (exits from main menu)');
  addHotkey('"back"', 'Cancel a text prompt and go back');

  lines.push(chalk.cyan('└' + '─'.repeat(width) + '┘'));
  lines.push('');

  return lines.join('\n');
}
