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

export function formatMonthCalendarGrid(date: Date, events: CalendarEvent[]): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const monthName = format(date, 'MMMM yyyy').toUpperCase();

  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const todayDate = now.getDate();

  // Count events per day
  const dayEventCounts: { [day: number]: number } = {};
  for (const event of events) {
    if (event.start.getFullYear() === year && event.start.getMonth() === month) {
      const d = event.start.getDate();
      dayEventCounts[d] = (dayEventCounts[d] || 0) + 1;
    }
  }

  const lines: string[] = [];
  const colWidth = 7;
  const totalInnerW = colWidth * 7 + 6; // 55 chars inside border

  lines.push('');
  lines.push(chalk.cyan('┌' + '─'.repeat(totalInnerW) + '┐'));

  // Visual padding for header line (emoji 📅 takes 2 terminal columns)
  const headerTitle = `  📅 ${monthName}`;
  const headerVisLen = 5 + monthName.length; // 2 spaces + 2 emoji cols + 1 space + monthName
  const padRightLen = Math.max(1, totalInnerW - headerVisLen);
  const headerLineStr = headerTitle + ' '.repeat(padRightLen);

  lines.push(chalk.cyan('│') + chalk.bold.white(headerLineStr) + chalk.cyan('│'));
  lines.push(chalk.cyan('├' + ('─'.repeat(colWidth) + '┬').repeat(6) + '─'.repeat(colWidth) + '┤'));

  // Day headers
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

        let numStr = String(currentDay).padStart(2);
        if (count > 0) {
          numStr += `•`;
        } else {
          numStr += ' ';
        }

        const cellStr = ` ${numStr}   `;
        let cellContent = cellStr;

        if (isToday) {
          cellContent = chalk.bgCyan.black.bold(cellStr);
        } else if (count > 0) {
          cellContent = chalk.bold.yellow(cellStr);
        } else {
          cellContent = chalk.dim(cellStr);
        }

        rowCells.push(cellContent);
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
  lines.push(
    chalk.dim('Legend: ') +
      chalk.bgCyan.black.bold(' Today ') +
      '  ' +
      chalk.yellow.bold(' 15• ') +
      chalk.dim(' Day with Events')
  );
  lines.push('');

  return lines.join('\n');
}

export function formatDayTimelineBar(events: CalendarEvent[]): string {
  const lines: string[] = [];
  const hours = Array.from({ length: 13 }, (_, i) => i + 8); // 8 AM (8) to 8 PM (20)

  // Map events to active hour slots
  const busyHours = new Set<number>();
  for (const event of events) {
    const startH = event.start.getHours();
    const endH = Math.max(startH + 1, event.end.getHours());
    for (let h = startH; h < endH; h++) {
      busyHours.add(h);
    }
  }

  const hourLabels = hours.map((h) => {
    const period = h >= 12 ? 'p' : 'a';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return String(displayH).padStart(2, '0') + period;
  });

  const slotBlocks = hours.map((h) => {
    if (busyHours.has(h)) {
      return chalk.bold.yellow(' ■ ');
    }
    return chalk.dim(' · ');
  });

  const labelRow = hourLabels.map((l) => l.padEnd(4)).join('');
  const slotRow = slotBlocks.join(' ') + ' ';

  const innerW = 52; // exact character width for 13 slots

  lines.push('');
  lines.push(chalk.bold.cyan('📊  TODAY\'S TIME BLOCK SCHEDULE (08:00 - 20:00)'));
  lines.push(chalk.cyan('┌' + '─'.repeat(innerW + 2) + '┐'));
  lines.push(chalk.cyan('│ ') + chalk.bold.white(labelRow) + chalk.cyan(' │'));
  lines.push(chalk.cyan('│ ') + slotRow + chalk.cyan(' │'));
  lines.push(chalk.cyan('└' + '─'.repeat(innerW + 2) + '┘'));
  lines.push(
    '  ' +
      chalk.bold.yellow('■') +
      ' Scheduled Event (Busy)    ' +
      chalk.dim('·') +
      ' Free Slot'
  );
  lines.push('');

  return lines.join('\n');
}

export function formatHelpShortcutCheatSheet(): string {
  const lines: string[] = [];
  const width = 60;

  lines.push(chalk.cyan('┌' + '─'.repeat(width) + '┐'));
  lines.push(
    chalk.cyan('│') +
      chalk.bold.white(' ❓  GCAL TUI KEYBOARD SHORTCUTS & NAVIGATION CHEAT SHEET').padEnd(width) +
      chalk.cyan('│')
  );
  lines.push(chalk.cyan('├' + '─'.repeat(width) + '┤'));

  const addHotkey = (key: string, desc: string) => {
    const kCell = chalk.bold.yellow(`  ${key.padEnd(16)}`);
    const dCell = desc.padEnd(width - 18);
    lines.push(chalk.cyan('│') + kCell + chalk.dim(dCell) + chalk.cyan('│'));
  };

  addHotkey('↑ / ↓ or j / k', 'Navigate up/down through menu items');
  addHotkey('Enter', 'Select current highlighted menu choice');
  addHotkey('Start typing', 'Instantly filter & search menu items');
  addHotkey('Ctrl + C', 'Back to previous view / Exit TUI');
  addHotkey('n', 'Shortcut: Quick AI Natural Language scheduling');
  addHotkey('t', 'Shortcut: View Today\'s Schedule');
  addHotkey('u', 'Shortcut: View Upcoming Events');
  addHotkey('m', 'Shortcut: Open Visual Month Calendar Grid');

  lines.push(chalk.cyan('└' + '─'.repeat(width) + '┘'));
  lines.push('');

  return lines.join('\n');
}

