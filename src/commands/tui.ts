import { search, input, confirm } from '@inquirer/prompts';
import { Command } from 'commander';
import chalk from 'chalk';
import open from 'open';
import { endOfMonth } from 'date-fns/endOfMonth';
import { format } from 'date-fns/format';
import { startOfMonth } from 'date-fns/startOfMonth';
import { CalendarService } from '../services/calendar.service.js';
import { CalendarEvent } from '../types/calendar.js';
import { displayLogoBanner, SUPPORTED_PALETTES } from '../ui/banner.js';
import {
  formatEventList,
  formatCalendarList,
  formatSearchResults,
  formatMonthCalendarGrid,
  formatDayTimelineBar,
  formatHelpShortcutCheatSheet
} from '../ui/formatters.js';
import { promptCreateEvent, promptEditEvent } from '../ui/prompts.js';
import { printChangeNotes, printEventPreview, printSavedEvent } from '../ui/preview.js';
import { handleLocalEventCreation } from './natural.js';
import { runSetupWizard } from './setup.js';
import { printStatus } from './status.js';
import { resetConfiguration } from './reset.js';
import { confirmAndDeleteEvent } from './delete.js';
import { createMeetEvent } from './meet.js';
import { output } from '../ui/output.js';
import { parseEmails } from '../utils/validation.js';
import { AuthenticationError, ValidationError } from '../utils/errors.js';
import { loadPrefs, savePrefs } from '../utils/prefs.js';

let activeTheme = 'sunset';
let activeCalendar = 'primary';
let themeFromFlag = false;

// Today's event count shown in the header, cached so the menu doesn't hit the network every time
let todayCountCache: { value: number; calendar: string; at: number } | null = null;
const TODAY_COUNT_TTL_MS = 60 * 1000;

function clearConsole(): void {
  // Clear the visible screen only; keep the terminal's scrollback
  process.stdout.write('\x1B[2J\x1B[H');
}

function invalidateTodayCount(): void {
  todayCountCache = null;
}

async function renderTuiHeader(calendarService: CalendarService): Promise<void> {
  clearConsole();
  let todayCount: number | undefined = undefined;
  const fresh = todayCountCache && todayCountCache.calendar === activeCalendar && Date.now() - todayCountCache.at < TODAY_COUNT_TTL_MS;
  if (fresh) {
    todayCount = todayCountCache!.value;
  } else {
    try {
      const todayEvents = await calendarService.getTodayEvents(activeCalendar);
      todayCount = todayEvents.length;
      todayCountCache = { value: todayCount, calendar: activeCalendar, at: Date.now() };
    } catch {
      // Offline or not logged in: leave the count out rather than showing a wrong 0
    }
  }

  await displayLogoBanner({
    text: 'NOWA',
    palette: activeTheme,
    subtitle: 'Terminal Calendar Dashboard',
    calendarId: activeCalendar,
    todayCount
  });
}

function isSigintError(err: any): boolean {
  if (!err) return false;
  return (
    err.name === 'ExitPromptError' ||
    String(err.message || err).includes('SIGINT') ||
    String(err.message || err).includes('User force closed')
  );
}

async function pause(message = 'Press Enter to return to the main menu...'): Promise<void> {
  await input({ message });
}

function highlightMatch(text: string, query?: string): string {
  if (!query || !query.trim()) return text;
  const q = query.trim();
  const index = text.toLowerCase().indexOf(q.toLowerCase());
  if (index === -1) return text;

  const before = text.slice(0, index);
  const match = text.slice(index, index + q.length);
  const after = text.slice(index + q.length);

  return `${before}${chalk.bgHex('#0284c7').white.bold(match)}${after}`;
}

function createSearchChoices<T extends string>(
  choices: { name: string; value: T; disabled?: boolean | string }[],
  term?: string
) {
  if (!term || !term.trim()) {
    return choices;
  }
  const q = term.trim().toLowerCase();
  const filtered = choices.filter((c) => c.name.toLowerCase().includes(q) || c.value.toLowerCase().includes(q));

  if (filtered.length === 0) {
    return [{ name: chalk.dim('No matching items found'), value: 'NONE' as T, disabled: true }];
  }

  return filtered.map((c) => ({
    ...c,
    name: highlightMatch(c.name, term)
  }));
}

function eventChoiceLabel(e: CalendarEvent): string {
  const when = e.allDay ? `${format(e.start, 'EEE MMM d')} · All day` : format(e.start, 'EEE MMM d · h:mm a');
  return `${e.title} (${when})`;
}

async function selectEvent(message: string, events: CalendarEvent[]): Promise<CalendarEvent | null> {
  const selectedId = await search<string>({
    message,
    source: async (term) =>
      createSearchChoices(
        [
          { name: '⬅️  Back to Main Menu', value: 'BACK' },
          ...events.map((e) => ({ name: eventChoiceLabel(e), value: e.id }))
        ],
        term
      )
  });
  if (selectedId === 'BACK') return null;
  return events.find((e) => e.id === selectedId) || null;
}

/** Ask for guest emails, re-asking until they are valid. "back" cancels. */
async function promptEmails(message: string): Promise<string[] | null> {
  const raw = await input({
    message,
    validate: (val) => {
      const v = val.trim().toLowerCase();
      if (!v || v === 'back' || v === 'cancel') return true;
      try {
        parseEmails(val);
        return true;
      } catch (err: any) {
        return err?.message || 'Invalid email address.';
      }
    }
  });
  const v = raw.trim().toLowerCase();
  if (v === 'back' || v === 'cancel') return null;
  return parseEmails(raw);
}

async function createEventInteractively(calendarService: CalendarService): Promise<void> {
  const eventData = await promptCreateEvent();
  if (!eventData) {
    output.info('Event creation cancelled.');
    return;
  }

  const addMeet = calendarService.source !== 'mac' && (await confirm({ message: 'Add a Google Meet link?', default: false }));

  printEventPreview('Create Event', { ...eventData, meet: addMeet });
  const ok = await confirm({ message: 'Create this event?', default: true });
  if (!ok) {
    output.info('Event creation cancelled.');
    return;
  }

  output.info('Saving event...');
  const created = await calendarService.createEvent({
    ...eventData,
    calendarId: activeCalendar,
    createMeetLink: addMeet
  });
  invalidateTodayCount();
  printSavedEvent('Event created', created);
}

async function editEventInteractively(calendarService: CalendarService, target: CalendarEvent): Promise<void> {
  const updated = await promptEditEvent(target);
  if (!updated) {
    output.info('Edit cancelled.');
    return;
  }
  printEventPreview('Edit Event', updated);
  printChangeNotes(target, 'change');
  const ok = await confirm({ message: 'Save these changes?', default: true });
  if (!ok) {
    output.info('Edit cancelled.');
    return;
  }
  output.info('Updating event...');
  await calendarService.updateEvent(target.id, { ...updated, calendarId: activeCalendar });
  invalidateTodayCount();
  output.success('Event updated.');
}

const MAIN_MENU_CHOICES = [
  { name: '📅 Today\'s Schedule', value: 'today' },
  { name: '🔮 Upcoming Events', value: 'upcoming' },
  { name: '🗓️  Month Grid', value: 'grid' },
  { name: '📊 Day Schedule & Free/Busy Bar', value: 'timeline' },
  { name: '⚡ Quick Schedule (Natural Language)', value: 'ai' },
  { name: '📹 Instant Google Meet Room', value: 'meet' },
  { name: '➕ Create New Event', value: 'add' },
  { name: '✏️  Edit Event', value: 'edit' },
  { name: '🗑️  Delete Event', value: 'delete' },
  { name: '🔍 Search Events', value: 'search' },
  { name: '📆 View & Switch Calendars', value: 'calendars' },
  { name: '❓ Keyboard Shortcuts & Help', value: 'help' },
  { name: '📊 System & Auth Status', value: 'status' },
  { name: '⚙️  Setup Credentials Wizard', value: 'setup' },
  { name: '🎨 Change TUI Theme & Palette', value: 'theme' },
  { name: '🔑 Re-authenticate / Login', value: 'login' },
  { name: '🔒 Logout / Disconnect', value: 'logout' },
  { name: '🔄 Reset Configuration', value: 'reset' },
  { name: '🚪 Exit TUI', value: 'exit' }
];

/** Left out when events come from the Mac Calendar: it has no Meet links and no login. */
const GOOGLE_ONLY_ACTIONS = ['meet', 'setup', 'login', 'logout'];

async function loadSessionPrefs(isMac: boolean): Promise<void> {
  const prefs = await loadPrefs();
  if (!themeFromFlag && prefs.theme && SUPPORTED_PALETTES.some((p) => p.name === prefs.theme)) {
    activeTheme = prefs.theme;
  }
  activeCalendar = (isMac ? prefs.macCalendar : prefs.calendar) || activeCalendar;
}

export async function startTuiSession(calendarService: CalendarService): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new ValidationError('The TUI needs an interactive terminal.', 'Run `nowa --help` to see the commands you can use in scripts.');
  }

  const isMac = calendarService.source === 'mac';
  const menuChoices = isMac ? MAIN_MENU_CHOICES.filter((c) => !GOOGLE_ONLY_ACTIONS.includes(c.value)) : MAIN_MENU_CHOICES;
  await loadSessionPrefs(isMac);
  let running = true;

  try {
    const hasConfig = calendarService.hasCredentialsConfig ? await calendarService.hasCredentialsConfig() : true;
    if (!hasConfig) {
      clearConsole();
      await displayLogoBanner({ text: 'SETUP REQUIRED', palette: activeTheme });
      console.log(chalk.yellow('⚙️  Google OAuth credentials are not configured yet.\n'));

      const doSetup = await confirm({
        message: 'Would you like to run the interactive setup wizard now?',
        default: true
      });

      if (!doSetup) {
        console.log(chalk.dim('\nnowa needs Google OAuth credentials before it can show your calendar.'));
        console.log(chalk.dim('Run `nowa setup` when you are ready.\n'));
        return;
      }
      const saved = await runSetupWizard(calendarService);
      if (!saved) {
        await pause('Press Enter to continue...');
      }
    }

    const isAuthed = await calendarService.isAuthenticated();
    if (!isAuthed) {
      clearConsole();
      await displayLogoBanner({ text: 'LOGIN REQUIRED', palette: activeTheme });
      console.log(chalk.yellow('⚠️  You are not logged in to Google Calendar.\n'));

      const doLogin = await confirm({
        message: 'Would you like to log in to Google Calendar now?',
        default: true
      });

      if (!doLogin) {
        console.log(chalk.dim('\nRun `nowa login` when you are ready.\n'));
        return;
      }
      try {
        await calendarService.login();
        output.success('Successfully connected to Google Calendar!');
        await pause('Press Enter to open the dashboard...');
      } catch (err: any) {
        if (isSigintError(err)) throw err;
        output.error(`Login failed: ${err.message}`);
        if (err?.suggestion) console.log(chalk.dim(`\n${err.suggestion}\n`));
        return;
      }
    }
  } catch (err: any) {
    if (isSigintError(err)) {
      console.log(chalk.dim('\nGoodbye! 👋\n'));
      return;
    }
    throw err;
  }

  while (running) {
    let action: string;
    try {
      await renderTuiHeader(calendarService);

      action = await search({
        message: 'Select action (type to filter, Ctrl+C to exit):',
        source: async (term) => createSearchChoices(menuChoices, term)
      });
    } catch (err: any) {
      if (isSigintError(err)) {
        console.log(chalk.dim('\nGoodbye! 👋\n'));
        running = false;
        break;
      }
      continue;
    }

    try {
      switch (action) {
        case 'today': {
          clearConsole();
          await displayLogoBanner({ text: 'TODAY', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getTodayEvents(activeCalendar);
          console.log(formatDayTimelineBar(events));
          console.log(formatEventList(events, "Today's timeline"));
          console.log('');

          const meetEvents = events.filter((e) => e.meetLink);
          const nextAction = await search({
            message: 'Action:',
            source: async (term) =>
              createSearchChoices(
                [
                  { name: '⬅️  Back to Main Menu', value: 'BACK' },
                  ...(meetEvents.length > 0 ? [{ name: '📹 Join a Google Meet from today', value: 'JOIN_MEET' }] : []),
                  { name: '➕ Create an event', value: 'ADD' }
                ],
                term
              )
          });

          if (nextAction === 'JOIN_MEET' && meetEvents.length > 0) {
            const selectedMeet = await search({
              message: 'Select meeting to open in browser:',
              source: async (term) =>
                createSearchChoices(
                  [
                    { name: '⬅️  Back to Main Menu', value: 'BACK' },
                    ...meetEvents.map((e) => ({ name: `${eventChoiceLabel(e)} ${e.meetLink}`, value: e.meetLink! }))
                  ],
                  term
                )
            });
            if (selectedMeet && selectedMeet !== 'BACK') {
              console.log(chalk.cyan(`Opening ${selectedMeet}...`));
              await open(selectedMeet);
            }
          } else if (nextAction === 'ADD') {
            await createEventInteractively(calendarService);
            await pause();
          }
          break;
        }

        case 'grid': {
          let targetDate = new Date();
          let viewingGrid = true;
          while (viewingGrid) {
            clearConsole();
            await displayLogoBanner({ text: 'MONTH GRID', palette: activeTheme, calendarId: activeCalendar });
            const monthEvents = await calendarService.listEvents({
              calendarId: activeCalendar,
              timeMin: startOfMonth(targetDate),
              timeMax: endOfMonth(targetDate)
            });
            console.log(formatMonthCalendarGrid(targetDate, monthEvents));

            const gridChoice = await search({
              message: 'Month navigation:',
              source: async (term) =>
                createSearchChoices(
                  [
                    { name: '▶️  Next Month', value: 'NEXT' },
                    { name: '◀️  Previous Month', value: 'PREV' },
                    { name: '📌 Jump to Current Month', value: 'TODAY' },
                    { name: '📋 List this month\'s events', value: 'LIST' },
                    { name: '⬅️  Back to Main Menu', value: 'BACK' }
                  ],
                  term
                )
            });

            if (gridChoice === 'PREV') {
              targetDate = new Date(targetDate.getFullYear(), targetDate.getMonth() - 1, 1);
            } else if (gridChoice === 'NEXT') {
              targetDate = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 1);
            } else if (gridChoice === 'TODAY') {
              targetDate = new Date();
            } else if (gridChoice === 'LIST') {
              console.log(formatEventList(monthEvents, `Events in ${format(targetDate, 'MMMM yyyy')}`));
              await pause('Press Enter to return to the grid...');
            } else {
              viewingGrid = false;
            }
          }
          break;
        }

        case 'timeline': {
          clearConsole();
          await displayLogoBanner({ text: 'SCHEDULE BAR', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getTodayEvents(activeCalendar);
          console.log(formatDayTimelineBar(events));
          console.log(formatEventList(events, "Today's schedule"));
          await pause();
          break;
        }

        case 'help': {
          clearConsole();
          await displayLogoBanner({ text: 'HELP', palette: activeTheme, calendarId: activeCalendar });
          console.log(formatHelpShortcutCheatSheet());
          await pause();
          break;
        }

        case 'upcoming': {
          clearConsole();
          await displayLogoBanner({ text: 'UPCOMING', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getUpcomingEvents(activeCalendar, 7);
          console.log(formatEventList(events, 'Upcoming events (next 7 days)'));
          console.log('');

          if (events.length === 0) {
            await pause();
            break;
          }

          const nextAction = await search({
            message: 'Action:',
            source: async (term) =>
              createSearchChoices(
                [
                  { name: '⬅️  Back to Main Menu', value: 'BACK' },
                  { name: '✏️  Edit an Event', value: 'EDIT' },
                  { name: '🗑️  Delete an Event', value: 'DELETE' }
                ],
                term
              )
          });

          if (nextAction === 'EDIT') {
            const target = await selectEvent('Select event to edit:', events);
            if (target) {
              await editEventInteractively(calendarService, target);
              await pause();
            }
          } else if (nextAction === 'DELETE') {
            const target = await selectEvent('Select event to delete:', events);
            if (target) {
              await confirmAndDeleteEvent(calendarService, target, activeCalendar);
              invalidateTodayCount();
              await pause();
            }
          }
          break;
        }

        case 'ai': {
          clearConsole();
          await displayLogoBanner({ text: 'QUICK ADD', palette: activeTheme, calendarId: activeCalendar });
          console.log(chalk.cyan('Describe the event in plain English (or type "back" to return).'));
          console.log(chalk.dim('Example: "Lunch with Sarah tomorrow at 1pm at Cafe Rio"\n'));

          const promptText = await input({
            message: 'Event:',
            validate: (val) => (val && val.trim() ? true : 'Please describe the event, or type "back".')
          });

          if (promptText.trim().toLowerCase() === 'back' || promptText.trim().toLowerCase() === 'cancel') {
            break;
          }

          const meetOption =
            !isMac &&
            (await confirm({
              message: 'Add a Google Meet link?',
              default: false
            }));

          const invitees = isMac ? [] : await promptEmails('Guest emails to invite (optional, press Enter to skip):');
          if (invitees === null) break;

          console.log('');
          await handleLocalEventCreation(promptText.trim(), calendarService, {
            calendar: activeCalendar,
            meet: meetOption ? true : undefined,
            email: invitees.length > 0 ? invitees : undefined
          });
          invalidateTodayCount();

          console.log('');
          await pause();
          break;
        }

        case 'meet': {
          clearConsole();
          await displayLogoBanner({ text: 'MEET', palette: activeTheme, calendarId: activeCalendar });
          console.log(chalk.cyan('Create a Google Meet that starts in a few minutes.'));
          console.log('');

          const attendees = await promptEmails('Guest emails (optional, comma-separated, "back" to return):');
          if (attendees === null) break;

          const created = await createMeetEvent(calendarService, { attendees, calendarId: activeCalendar });
          invalidateTodayCount();

          if (created?.meetLink) {
            const openNow = await confirm({
              message: 'Open Google Meet in your browser now?',
              default: true
            });
            if (openNow) {
              await open(created.meetLink);
            }
          }

          console.log('');
          await pause();
          break;
        }

        case 'add': {
          clearConsole();
          await displayLogoBanner({ text: 'ADD EVENT', palette: activeTheme, calendarId: activeCalendar });
          await createEventInteractively(calendarService);
          console.log('');
          await pause();
          break;
        }

        case 'edit': {
          clearConsole();
          await displayLogoBanner({ text: 'EDIT EVENT', palette: activeTheme, calendarId: activeCalendar });

          const upcomingEvents = await calendarService.getUpcomingEvents(activeCalendar, 60);
          if (upcomingEvents.length === 0) {
            output.warning('No events in the next 60 days to edit.');
            await pause();
            break;
          }

          const target = await selectEvent('Select event to edit (type to filter):', upcomingEvents);
          if (!target) break;

          await editEventInteractively(calendarService, target);
          console.log('');
          await pause();
          break;
        }

        case 'delete': {
          clearConsole();
          await displayLogoBanner({ text: 'DELETE', palette: activeTheme, calendarId: activeCalendar });

          const upcomingEvents = await calendarService.getUpcomingEvents(activeCalendar, 60);
          if (upcomingEvents.length === 0) {
            output.warning('No events in the next 60 days to delete.');
            await pause();
            break;
          }

          const target = await selectEvent('Select event to delete (type to filter):', upcomingEvents);
          if (!target) break;

          await confirmAndDeleteEvent(calendarService, target, activeCalendar);
          invalidateTodayCount();
          console.log('');
          await pause();
          break;
        }

        case 'search': {
          clearConsole();
          await displayLogoBanner({ text: 'SEARCH', palette: activeTheme, calendarId: activeCalendar });

          const searchQuery = await input({
            message: 'Search for (or "back" to return):',
            validate: (val) => (val && val.trim() ? true : 'Search term cannot be empty')
          });

          if (searchQuery.trim().toLowerCase() === 'back' || searchQuery.trim().toLowerCase() === 'cancel') {
            break;
          }

          const results = await calendarService.searchEvents(searchQuery.trim(), activeCalendar);
          console.log(formatSearchResults(results, searchQuery.trim()));
          console.log('');

          await pause();
          break;
        }

        case 'calendars': {
          clearConsole();
          await displayLogoBanner({ text: 'CALENDARS', palette: activeTheme, calendarId: activeCalendar });

          const calendars = await calendarService.listCalendars();
          console.log(formatCalendarList(calendars));
          console.log('');

          if (calendars.length > 1) {
            const selectedCal = await search<string>({
              message: 'Switch active calendar or return (type to filter):',
              source: async (term) =>
                createSearchChoices(
                  [
                    { name: '⬅️  Keep active calendar & Back', value: 'BACK' },
                    ...(isMac ? [{ name: `All calendars${activeCalendar === 'primary' ? ' (active)' : ''}`, value: 'primary' }] : []),
                    ...calendars.map((c) => ({
                      name: `${c.summary}${c.primary ? ' [Primary]' : ''}${c.id === activeCalendar || (c.primary && activeCalendar === 'primary') ? ' (active)' : ''}`,
                      value: c.id
                    }))
                  ],
                  term
                )
            });

            if (selectedCal !== 'BACK') {
              const chosen = calendars.find((c) => c.id === selectedCal);
              activeCalendar = chosen?.primary ? 'primary' : selectedCal;
              invalidateTodayCount();
              await savePrefs(isMac ? { macCalendar: activeCalendar } : { calendar: activeCalendar }).catch(() => {});
              output.success(`Active calendar set to: ${chosen?.summary || (isMac ? 'All calendars' : activeCalendar)} (remembered for next time)`);
              await pause();
            }
          } else {
            await pause();
          }
          break;
        }

        case 'status': {
          clearConsole();
          await displayLogoBanner({ text: 'STATUS', palette: activeTheme, calendarId: activeCalendar });
          await printStatus(calendarService);
          await pause();
          break;
        }

        case 'setup': {
          clearConsole();
          await displayLogoBanner({ text: 'SETUP', palette: activeTheme });
          await runSetupWizard(calendarService);
          invalidateTodayCount();
          console.log('');
          await pause();
          break;
        }

        case 'theme': {
          clearConsole();
          await displayLogoBanner({ text: 'THEMES', palette: activeTheme, calendarId: activeCalendar });

          const newPalette = await search<string>({
            message: 'Select color palette (type to filter):',
            source: async (term) =>
              createSearchChoices(
                [
                  { name: '⬅️  Keep current theme & Back', value: 'BACK' },
                  ...SUPPORTED_PALETTES.map((p) => ({
                    name: `${p.label}${p.name === activeTheme ? ' (current)' : ''}`,
                    value: p.name
                  }))
                ],
                term
              )
          });

          if (newPalette !== 'BACK') {
            activeTheme = newPalette;
            await savePrefs({ theme: activeTheme }).catch(() => {});
            clearConsole();
            await displayLogoBanner({ text: 'THEMES', palette: activeTheme, calendarId: activeCalendar });
            output.success(`Theme set to: ${activeTheme} (remembered for next time)`);
            await pause();
          }
          break;
        }

        case 'login': {
          clearConsole();
          await displayLogoBanner({ text: 'LOGIN', palette: activeTheme });
          try {
            await calendarService.login();
            invalidateTodayCount();
            output.success('Successfully connected to Google Calendar!');
          } catch (err: any) {
            if (isSigintError(err)) throw err;
            output.error(`Login failed: ${err.message}`);
            if (err?.suggestion) console.log(chalk.dim(`\n${err.suggestion}`));
          }
          console.log('');
          await pause();
          break;
        }

        case 'logout': {
          clearConsole();
          await displayLogoBanner({ text: 'LOGOUT', palette: activeTheme });
          const isAuth = await calendarService.isAuthenticated();
          if (!isAuth) {
            output.info('You are not currently logged in.');
          } else {
            const ok = await confirm({ message: 'Log out of Google Calendar?', default: false });
            if (ok) {
              await calendarService.logout();
              invalidateTodayCount();
              output.success('Logged out. Use "Re-authenticate / Login" to sign in again.');
            } else {
              output.info('Logout cancelled.');
            }
          }
          console.log('');
          await pause();
          break;
        }

        case 'reset': {
          clearConsole();
          await displayLogoBanner({ text: 'RESET', palette: activeTheme });
          output.warning('This deletes your saved Google OAuth credentials, login tokens and settings.');
          output.plain('  Your calendar events are not touched.\n');
          const confirmReset = await confirm({
            message: 'Reset nowa completely?',
            default: false
          });

          if (confirmReset) {
            if (await resetConfiguration(calendarService)) {
              output.success('nowa has been reset. Run `nowa setup` to configure it again.');
              console.log('');
              await pause('Press Enter to exit...');
              running = false;
              break;
            }
          } else {
            output.info('Reset cancelled.');
          }
          console.log('');
          await pause();
          break;
        }

        case 'exit': {
          console.log(chalk.dim('\nGoodbye! 👋\n'));
          running = false;
          break;
        }
      }
    } catch (err: any) {
      if (isSigintError(err)) {
        // Ctrl+C inside a screen goes back to the main menu
        continue;
      }

      output.error(err?.message || String(err));
      if (err?.suggestion) console.log(chalk.dim(`\n${err.suggestion}\n`));

      try {
        if (err instanceof AuthenticationError) {
          const doLogin = await confirm({
            message: 'Log in to Google Calendar again now?',
            default: true
          });
          if (doLogin) {
            try {
              await calendarService.login();
              invalidateTodayCount();
              output.success('Successfully connected to Google Calendar!');
            } catch (loginErr: any) {
              if (isSigintError(loginErr)) throw loginErr;
              output.error(`Login failed: ${loginErr.message}`);
            }
          }
        }
        await pause();
      } catch (innerErr: any) {
        if (!isSigintError(innerErr)) throw innerErr;
      }
    }
  }
}

export function registerTuiCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('tui')
    .description('Launch the interactive terminal dashboard')
    .option('--theme <palette>', `Color palette for this session (${SUPPORTED_PALETTES.map((p) => p.name).join(', ')})`)
    .action(async (options) => {
      if (options.theme) {
        if (!SUPPORTED_PALETTES.some((p) => p.name === options.theme)) {
          throw new ValidationError(
            `Unknown theme "${options.theme}".`,
            `Choose one of: ${SUPPORTED_PALETTES.map((p) => p.name).join(', ')}`
          );
        }
        activeTheme = options.theme;
        themeFromFlag = true;
      }
      await startTuiSession(calendarService);
    });
}
