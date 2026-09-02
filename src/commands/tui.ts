import { select, search, input, confirm } from '@inquirer/prompts';
import { Command } from 'commander';
import chalk from 'chalk';
import open from 'open';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { CalendarService } from '../services/calendar.service.js';
import { displayLogoBanner, SUPPORTED_PALETTES } from '../ui/banner.js';
import { formatEventList, formatCalendarList, formatSearchResults, formatMonthCalendarGrid, formatDayTimelineBar, formatHelpShortcutCheatSheet } from '../ui/formatters.js';
import { promptCreateEvent, promptEditEvent } from '../ui/prompts.js';
import { handleAiEventCreation } from './ai.js';
import { runSetupWizard } from './setup.js';
import { output } from '../ui/output.js';
import { parseEmails } from '../utils/validation.js';

let activeTheme = 'sunset';
let activeCalendar = 'primary';

function clearConsole(): void {
  process.stdout.write('\x1Bc');
}

async function renderTuiHeader(calendarService: CalendarService): Promise<void> {
  clearConsole();
  let todayCount = 0;
  try {
    const todayEvents = await calendarService.getTodayEvents(activeCalendar);
    todayCount = todayEvents.length;
  } catch (err) {
    // Ignore error if offline or not logged in yet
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

function highlightMatch(text: string, query?: string): string {
  if (!query || !query.trim()) return text;
  const q = query.trim();
  const lowerText = text.toLowerCase();
  const lowerQuery = q.toLowerCase();

  const index = lowerText.indexOf(lowerQuery);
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
  const filtered = choices.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.value.toLowerCase().includes(q)
  );

  if (filtered.length === 0) {
    return [{ name: chalk.dim('No matching items found'), value: 'NONE' as T, disabled: true }];
  }

  return filtered.map((c) => ({
    ...c,
    name: highlightMatch(c.name, term)
  }));
}

const MAIN_MENU_CHOICES = [
  { name: '📅 Today\'s Schedule', value: 'today' },
  { name: '🔮 Upcoming Events', value: 'upcoming' },
  { name: '🗓️  Visual Month & Week Grid', value: 'grid' },
  { name: '📊 Day Schedule & Free/Busy Bar', value: 'timeline' },
  { name: '⚡ Quick AI Schedule (Natural Language)', value: 'ai' },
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

export async function startTuiSession(calendarService: CalendarService): Promise<void> {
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

      if (doSetup) {
        await runSetupWizard(calendarService);
      }
    }

    const isAuthed = await calendarService.isAuthenticated();
    if (!isAuthed) {
      clearConsole();
      await displayLogoBanner({ text: 'LOGIN REQUIRED', palette: activeTheme });
      console.log(chalk.yellow('⚠️  You are not currently logged in to Google Calendar.\n'));

      const doLogin = await confirm({
        message: 'Would you like to log in to Google Calendar now?',
        default: true
      });

      if (doLogin) {
        try {
          await calendarService.login();
          output.success('Successfully connected to Google Calendar!');
          await input({ message: 'Press Enter to enter main dashboard...' });
        } catch (err: any) {
          if (isSigintError(err)) throw err;
          output.error(`Login failed: ${err.message}`);
          await input({ message: 'Press Enter to continue...' });
        }
      }
    }
  } catch (err: any) {
    if (isSigintError(err)) {
      clearConsole();
      console.log(chalk.dim('\nGoodbye! 👋\n'));
      return;
    }
  }

  while (running) {
    let action: string;
    try {
      await renderTuiHeader(calendarService);

      action = await search({
        message: 'Select action (start typing to filter & highlight):',
        source: async (term) => createSearchChoices(MAIN_MENU_CHOICES, term)
      });
    } catch (err: any) {
      if (isSigintError(err)) {
        clearConsole();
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
          console.log(formatEventList(events, "Today's Timeline"));
          console.log('');

          const meetEvents = events.filter((e) => e.meetLink);
          const nextAction = await search({
            message: 'Action:',
            source: async (term) => createSearchChoices([
              { name: '⬅️  Back to Main Menu', value: 'BACK' },
              ...(meetEvents.length > 0 ? [{ name: '📹 Join a Google Meet link from today', value: 'JOIN_MEET' }] : []),
              { name: '➕ Create Event for Today', value: 'ADD' }
            ], term)
          });

          if (nextAction === 'JOIN_MEET' && meetEvents.length > 0) {
            const selectedMeet = await search({
              message: 'Select meeting to open in browser:',
              source: async (term) => createSearchChoices([
                { name: '⬅️  Back to Main Menu', value: 'BACK' },
                ...meetEvents.map((e) => ({
                  name: `${e.title} (${e.meetLink})`,
                  value: e.meetLink!
                }))
              ], term)
            });
            if (selectedMeet && selectedMeet !== 'BACK') {
              console.log(chalk.cyan(`Opening ${selectedMeet}...`));
              await open(selectedMeet);
            }
          } else if (nextAction === 'ADD') {
            const eventData = await promptCreateEvent();
            if (eventData) {
              const addMeet = await confirm({ message: 'Add Google Meet link?', default: false });
              await calendarService.createEvent({ ...eventData, calendarId: activeCalendar, createMeetLink: addMeet });
              output.success('Event created!');
              await input({ message: 'Press Enter to return to main menu...' });
            }
          }
          break;
        }

        case 'grid': {
          let targetDate = new Date();
          let viewingGrid = true;
          while (viewingGrid) {
            clearConsole();
            await displayLogoBanner({ text: 'MONTH GRID', palette: activeTheme, calendarId: activeCalendar });
            const monthEvents = await calendarService.getUpcomingEvents(activeCalendar, 60);
            console.log(formatMonthCalendarGrid(targetDate, monthEvents));

            const gridChoice = await search({
              message: 'Month Navigation:',
              source: async (term) => createSearchChoices([
                { name: '⬅️  Back to Main Menu', value: 'BACK' },
                { name: '◀️  Previous Month', value: 'PREV' },
                { name: '▶️  Next Month', value: 'NEXT' },
                { name: '📌 Jump to Current Month', value: 'TODAY' }
              ], term)
            });

            if (gridChoice === 'PREV') {
              targetDate = new Date(targetDate.getFullYear(), targetDate.getMonth() - 1, 1);
            } else if (gridChoice === 'NEXT') {
              targetDate = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 1);
            } else if (gridChoice === 'TODAY') {
              targetDate = new Date();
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
          console.log(formatEventList(events, "Today's Schedule"));
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'help': {
          clearConsole();
          await displayLogoBanner({ text: 'HELP', palette: activeTheme, calendarId: activeCalendar });
          console.log(formatHelpShortcutCheatSheet());
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'upcoming': {
          clearConsole();
          await displayLogoBanner({ text: 'UPCOMING', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getUpcomingEvents(activeCalendar, 7);
          console.log(formatEventList(events, 'Upcoming Events (Next 7 Days)'));
          console.log('');

          const nextAction = await search({
            message: 'Action:',
            source: async (term) => createSearchChoices([
              { name: '⬅️  Back to Main Menu', value: 'BACK' },
              { name: '✏️  Edit an Event', value: 'EDIT' },
              { name: '🗑️  Delete an Event', value: 'DELETE' }
            ], term)
          });

          if (nextAction === 'EDIT' && events.length > 0) {
            const selectedId = await search({
              message: 'Select event to edit:',
              source: async (term) => createSearchChoices([
                { name: '⬅️  Back to Main Menu', value: 'BACK' },
                ...events.map((e) => ({ name: `${e.title} (${e.start.toLocaleDateString()})`, value: e.id }))
              ], term)
            });
            if (selectedId && selectedId !== 'BACK') {
              const target = events.find((e) => e.id === selectedId);
              if (target) {
                const updated = await promptEditEvent(target);
                if (updated) {
                  await calendarService.updateEvent(target.id, { ...updated, calendarId: activeCalendar });
                  output.success('Event updated!');
                }
              }
            }
          } else if (nextAction === 'DELETE' && events.length > 0) {
            const selectedId = await search({
              message: 'Select event to delete:',
              source: async (term) => createSearchChoices([
                { name: '⬅️  Back to Main Menu', value: 'BACK' },
                ...events.map((e) => ({ name: `${e.title} (${e.start.toLocaleDateString()})`, value: e.id }))
              ], term)
            });
            if (selectedId && selectedId !== 'BACK') {
              const confirmDel = await confirm({ message: 'Delete this event?', default: false });
              if (confirmDel) {
                await calendarService.deleteEvent(selectedId, activeCalendar);
                output.success('Event deleted!');
              }
            }
          }
          break;
        }

        case 'ai': {
          clearConsole();
          await displayLogoBanner({ text: 'AI CAL', palette: activeTheme, calendarId: activeCalendar });
          console.log(chalk.cyan('Type your request in natural language (or "back" to return).'));
          console.log(chalk.dim('Example: "Lunch with Sarah tomorrow at 1pm"\n'));

          const promptText = await input({ message: 'AI Prompt (or "back"):', validate: (val) => (val && val.trim() ? true : 'Prompt cannot be empty') });

          if (promptText.trim().toLowerCase() === 'back' || promptText.trim().toLowerCase() === 'cancel') {
            break;
          }

          const meetOption = await confirm({
            message: 'Auto-create Google Meet link for this event?',
            default: false
          });

          let inviteEmail: string | undefined = undefined;
          if (meetOption) {
            inviteEmail = await input({
              message: 'Recipient email to invite (optional, press Enter to skip):'
            });
          }

          console.log('');
          await handleAiEventCreation(promptText.trim(), calendarService, {
            calendar: activeCalendar,
            meet: inviteEmail && inviteEmail.trim() ? inviteEmail.trim() : meetOption
          });

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'meet': {
          clearConsole();
          await displayLogoBanner({ text: 'MEET', palette: activeTheme, calendarId: activeCalendar });
          console.log(chalk.cyan('Generate instant Google Meet room & send invite.'));
          console.log('');

          const recipientInput = await input({
            message: 'Recipient Email(s) (optional, type "back" to return):'
          });

          if (recipientInput.trim().toLowerCase() === 'back' || recipientInput.trim().toLowerCase() === 'cancel') {
            break;
          }

          const emailInputs = recipientInput ? recipientInput.split(',') : [];
          const attendees = parseEmails(emailInputs.join(','));
          const title = attendees.length > 0 ? `Google Meet with ${attendees.join(', ')}` : 'Google Meet';

          const now = new Date();
          const start = new Date(now.getTime() + 5 * 60 * 1000);
          const end = new Date(start.getTime() + 30 * 60 * 1000);

          output.info('Creating Google Meet event...');
          const created = await calendarService.createEvent({
            title,
            start,
            end,
            calendarId: activeCalendar,
            createMeetLink: true,
            attendees: attendees.length > 0 ? attendees : undefined
          });

          console.log('');
          output.success('Instant Google Meet room created!');
          console.log(`${chalk.bold('Title:')} ${created.title}`);
          if (created.meetLink) {
            console.log(`${chalk.bold('Meet Link:')} ${chalk.cyan(created.meetLink)}`);
          }
          if (created.attendees && created.attendees.length > 0) {
            console.log(`${chalk.bold('Invited:')} ${created.attendees.join(', ')}`);
          }

          if (created.meetLink) {
            const openNow = await confirm({
              message: 'Open Google Meet in browser now?',
              default: true
            });
            if (openNow) {
              await open(created.meetLink);
            }
          }

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'add': {
          clearConsole();
          await displayLogoBanner({ text: 'ADD EVENT', palette: activeTheme, calendarId: activeCalendar });

          const eventData = await promptCreateEvent();
          if (!eventData) {
            output.info('Event creation cancelled.');
            await input({ message: 'Press Enter to return to main menu...' });
            break;
          }

          const addMeet = await confirm({
            message: 'Add Google Meet link to this event?',
            default: false
          });

          output.info('Saving event to Google Calendar...');
          const created = await calendarService.createEvent({
            ...eventData,
            calendarId: activeCalendar,
            createMeetLink: addMeet
          });

          console.log('');
          output.success(`Created: ${created.title} (ID: ${created.id})`);
          if (created.meetLink) {
            console.log(`${chalk.bold('Meet Link:')} ${chalk.cyan(created.meetLink)}`);
          }

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'edit': {
          clearConsole();
          await displayLogoBanner({ text: 'EDIT EVENT', palette: activeTheme, calendarId: activeCalendar });

          const upcomingEvents = await calendarService.getUpcomingEvents(activeCalendar, 14);
          if (upcomingEvents.length === 0) {
            output.warning('No upcoming events found to edit.');
            await input({ message: 'Press Enter to return to main menu...' });
            break;
          }

          const selectedEventId = await search<string>({
            message: 'Select event to edit (start typing to filter & highlight):',
            source: async (term) => createSearchChoices([
              { name: '⬅️  Back to Main Menu', value: 'BACK' },
              ...upcomingEvents.map((e) => ({
                name: `${e.title} (${e.start.toLocaleDateString()} ${e.start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
                value: e.id
              }))
            ], term)
          });

          if (selectedEventId === 'BACK') {
            break;
          }

          const targetEvent = upcomingEvents.find((e) => e.id === selectedEventId);
          if (targetEvent) {
            const updatedData = await promptEditEvent(targetEvent);
            if (updatedData) {
              output.info('Updating event...');
              await calendarService.updateEvent(targetEvent.id, {
                ...updatedData,
                calendarId: activeCalendar
              });
              output.success('Event updated successfully!');
            } else {
              output.info('Edit cancelled.');
            }
          }

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'delete': {
          clearConsole();
          await displayLogoBanner({ text: 'DELETE', palette: activeTheme, calendarId: activeCalendar });

          const upcomingEvents = await calendarService.getUpcomingEvents(activeCalendar, 14);
          if (upcomingEvents.length === 0) {
            output.warning('No upcoming events found to delete.');
            await input({ message: 'Press Enter to return to main menu...' });
            break;
          }

          const selectedEventId = await search<string>({
            message: 'Select event to delete (start typing to filter & highlight):',
            source: async (term) => createSearchChoices([
              { name: '⬅️  Back to Main Menu', value: 'BACK' },
              ...upcomingEvents.map((e) => ({
                name: `${e.title} (${e.start.toLocaleDateString()})`,
                value: e.id
              }))
            ], term)
          });

          if (selectedEventId === 'BACK') {
            break;
          }

          const confirmDel = await confirm({
            message: 'Are you sure you want to delete this event?',
            default: false
          });

          if (confirmDel) {
            output.info('Deleting event...');
            await calendarService.deleteEvent(selectedEventId, activeCalendar);
            output.success('Event deleted successfully.');
          } else {
            output.info('Deletion cancelled.');
          }

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'search': {
          clearConsole();
          await displayLogoBanner({ text: 'SEARCH', palette: activeTheme, calendarId: activeCalendar });

          const searchQuery = await input({
            message: 'Search query (or "back" to return):',
            validate: (val) => (val && val.trim() ? true : 'Search term cannot be empty')
          });

          if (searchQuery.trim().toLowerCase() === 'back' || searchQuery.trim().toLowerCase() === 'cancel') {
            break;
          }

          const results = await calendarService.searchEvents(searchQuery.trim(), activeCalendar);
          console.log(formatSearchResults(results, searchQuery.trim()));
          console.log('');

          await input({ message: 'Press Enter to return to main menu...' });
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
              message: 'Switch active calendar or return (start typing to filter):',
              source: async (term) => createSearchChoices([
                { name: '⬅️  Keep active calendar & Back', value: 'BACK' },
                ...calendars.map((c) => ({
                  name: `${c.summary}${c.primary ? ' [Primary]' : ''} (${c.id})`,
                  value: c.id
                }))
              ], term)
            });

            if (selectedCal !== 'BACK') {
              activeCalendar = selectedCal;
              output.success(`Active calendar set to: ${activeCalendar}`);
            }
          } else {
            await input({ message: 'Press Enter to return to main menu...' });
          }
          break;
        }

        case 'status': {
          clearConsole();
          await displayLogoBanner({ text: 'STATUS', palette: activeTheme, calendarId: activeCalendar });

          const configDir = path.join(os.homedir(), '.config', 'nowa');
          const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
          const configPath = path.join(configDir, 'config.json');
          const tokenPath = path.join(configDir, 'tokens.json');

          let hasConfig = false;
          let activeConfigPath = configPath;
          let clientIdConfigured = false;
          let hasNvidiaKey = false;

          for (const p of [configPath, path.join(legacyConfigDir, 'config.json')]) {
            try {
              const data = await fs.readFile(p, 'utf-8');
              const parsed = JSON.parse(data);
              hasConfig = true;
              activeConfigPath = p;
              if (parsed.clientId && !parsed.clientId.includes('your-client-id')) {
                clientIdConfigured = true;
              }
              if (parsed.nvidiaApiKey) {
                hasNvidiaKey = true;
              }
              break;
            } catch {
              // Config missing
            }
          }

          if ((process.env.NOWA_CLIENT_ID && process.env.NOWA_CLIENT_SECRET) || (process.env.GCAL_CLIENT_ID && process.env.GCAL_CLIENT_SECRET)) {
            clientIdConfigured = true;
          }
          if (process.env.NVIDIA_API_KEY) {
            hasNvidiaKey = true;
          }

          const isAuth = await calendarService.isAuthenticated().catch(() => false);

          output.plain(`${chalk.bold('1. OAuth Credentials:')}  ${clientIdConfigured ? chalk.green('✔ Configured') : chalk.red('✖ Missing (Run `nowa setup`)')}`);
          if (hasConfig) {
            output.plain(`   ${chalk.gray(`Config file: ${activeConfigPath}`)}`);
          }
          output.plain(`${chalk.bold('2. Google Account:')}      ${isAuth ? chalk.green('✔ Connected & Authenticated') : chalk.yellow('⚡ Not Logged In (Run `nowa login`)')}`);
          if (isAuth) {
            output.plain(`   ${chalk.gray(`Tokens stored: ${tokenPath}`)}`);
          }
          output.plain(`${chalk.bold('3. AI Event Parser:')}     ${hasNvidiaKey ? chalk.green('✔ NVIDIA NIM API Enabled') : chalk.cyan('ℹ Using Smart Local Chrono Parser')}`);
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'setup': {
          clearConsole();
          await displayLogoBanner({ text: 'SETUP', palette: activeTheme });
          await runSetupWizard(calendarService);
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'theme': {
          clearConsole();
          await displayLogoBanner({ text: 'THEMES', palette: activeTheme, calendarId: activeCalendar });

          const newPalette = await search<string>({
            message: 'Select oh-my-logo color palette (start typing to filter):',
            source: async (term) => createSearchChoices([
              { name: '⬅️  Keep current theme & Back', value: 'BACK' },
              ...SUPPORTED_PALETTES.map((p) => ({
                name: p.label,
                value: p.name
              }))
            ], term)
          });

          if (newPalette !== 'BACK') {
            activeTheme = newPalette;
            output.success(`Theme updated to: ${activeTheme}`);
          }
          break;
        }

        case 'login': {
          clearConsole();
          await displayLogoBanner({ text: 'LOGIN', palette: activeTheme });
          try {
            await calendarService.login();
            output.success('Successfully connected to Google Calendar!');
          } catch (err: any) {
            if (isSigintError(err)) throw err;
            output.error(`Login failed: ${err.message}`);
          }
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'logout': {
          clearConsole();
          await displayLogoBanner({ text: 'LOGOUT', palette: activeTheme });
          const isAuth = await calendarService.isAuthenticated();
          if (!isAuth) {
            output.info('You are not currently logged in.');
          } else {
            await calendarService.logout();
            output.success('Successfully logged out from Google Calendar.');
          }
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'reset': {
          clearConsole();
          await displayLogoBanner({ text: 'RESET', palette: activeTheme });
          const confirmReset = await confirm({
            message: 'Are you sure you want to reset ALL nowa credentials and config?',
            default: false
          });

          if (confirmReset) {
            const configDir = path.join(os.homedir(), '.config', 'nowa');
            const legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
            try {
              await calendarService.logout().catch(() => {});
              await fs.rm(configDir, { recursive: true, force: true });
              await fs.rm(legacyConfigDir, { recursive: true, force: true });
              output.success('nowa has been completely reset.');
            } catch (err: any) {
              output.error(`Failed to reset configuration: ${err?.message || err}`);
            }
          } else {
            output.info('Reset cancelled.');
          }
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'exit': {
          clearConsole();
          await displayLogoBanner({ text: 'GOODBYE', palette: activeTheme });
          console.log(chalk.cyan('Thank you for using NOWA TUI! Have a productive day.\n'));
          running = false;
          break;
        }
      }
    } catch (err: any) {
      if (isSigintError(err)) {
        clearConsole();
        console.log(chalk.dim('\nGoodbye! 👋\n'));
        running = false;
        break;
      }

      output.error(`Error: ${err?.message || err}`);
      if (err?.message?.includes('not logged in') || err?.message?.includes('token')) {
        const doLogin = await confirm({
          message: 'Would you like to log in to Google Calendar now?',
          default: true
        });
        if (doLogin) {
          try {
            await calendarService.login();
            output.success('Successfully connected to Google Calendar!');
          } catch (loginErr: any) {
            if (isSigintError(loginErr)) {
              clearConsole();
              console.log(chalk.dim('\nGoodbye! 👋\n'));
              running = false;
              break;
            }
            output.error(`Login failed: ${loginErr.message}`);
          }
        }
      }
      await input({ message: 'Press Enter to return to main menu...' });
    }
  }
}

export function registerTuiCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('tui')
    .description('Launch the interactive oh-my-logo powered Terminal User Interface')
    .option('--theme <palette>', 'Default palette theme for TUI session', 'sunset')
    .action(async (options) => {
      if (options.theme) {
        activeTheme = options.theme;
      }
      await startTuiSession(calendarService);
    });
}
