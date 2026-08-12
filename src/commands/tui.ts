import { select, input, confirm } from '@inquirer/prompts';
import { Command } from 'commander';
import chalk from 'chalk';
import open from 'open';
import { CalendarService } from '../services/calendar.service.js';
import { displayLogoBanner, SUPPORTED_PALETTES } from '../ui/banner.js';
import { formatEventList, formatCalendarList, formatSearchResults } from '../ui/formatters.js';
import { promptCreateEvent, promptEditEvent } from '../ui/prompts.js';
import { handleAiEventCreation } from './ai.js';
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
    text: 'GCAL',
    palette: activeTheme,
    subtitle: 'Terminal Calendar Dashboard',
    calendarId: activeCalendar,
    todayCount
  });
}

export async function startTuiSession(calendarService: CalendarService): Promise<void> {
  let running = true;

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
        output.error(`Login failed: ${err.message}`);
        await input({ message: 'Press Enter to continue...' });
      }
    }
  }

  while (running) {
    await renderTuiHeader(calendarService);

    const action = await select({
      message: 'Select action:',
      choices: [
        { name: '📅 Today\'s Schedule', value: 'today' },
        { name: '🔮 Upcoming Events', value: 'upcoming' },
        { name: '⚡ Quick AI Schedule (Natural Language)', value: 'ai' },
        { name: '📹 Instant Google Meet Room', value: 'meet' },
        { name: '➕ Create New Event', value: 'add' },
        { name: '✏️  Edit Event', value: 'edit' },
        { name: '🗑️  Delete Event', value: 'delete' },
        { name: '🔍 Search Events', value: 'search' },
        { name: '📆 View & Switch Calendars', value: 'calendars' },
        { name: '🎨 Change TUI Theme & Palette', value: 'theme' },
        { name: '🔑 Re-authenticate / Login', value: 'login' },
        { name: '🚪 Exit TUI', value: 'exit' }
      ]
    });

    try {
      switch (action) {
        case 'today': {
          clearConsole();
          await displayLogoBanner({ text: 'TODAY', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getTodayEvents(activeCalendar);
          console.log(formatEventList(events, "Today's Timeline"));
          console.log('');

          const meetEvents = events.filter((e) => e.meetLink);
          if (meetEvents.length > 0) {
            const openMeet = await confirm({
              message: 'Do you want to join a Google Meet link from today\'s schedule?',
              default: false
            });
            if (openMeet) {
              const selectedMeet = await select({
                message: 'Select meeting to open in browser:',
                choices: meetEvents.map((e) => ({
                  name: `${e.title} (${e.meetLink})`,
                  value: e.meetLink!
                }))
              });
              if (selectedMeet) {
                console.log(chalk.cyan(`Opening ${selectedMeet}...`));
                await open(selectedMeet);
              }
            }
          } else {
            await input({ message: 'Press Enter to return to main menu...' });
          }
          break;
        }

        case 'upcoming': {
          clearConsole();
          await displayLogoBanner({ text: 'UPCOMING', palette: activeTheme, calendarId: activeCalendar });
          const events = await calendarService.getUpcomingEvents(activeCalendar, 7);
          console.log(formatEventList(events, 'Upcoming Events (Next 7 Days)'));
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'ai': {
          clearConsole();
          await displayLogoBanner({ text: 'AI CAL', palette: activeTheme, calendarId: activeCalendar });
          console.log(chalk.cyan('Type your request in natural language. (e.g. "Lunch with Sarah tomorrow at 1pm")'));
          console.log('');

          const promptText = await input({
            message: 'AI Prompt:',
            validate: (val) => (val && val.trim() ? true : 'Prompt cannot be empty')
          });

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
            message: 'Recipient Email(s) (comma-separated, optional):'
          });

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

          const selectedEventId = await select({
            message: 'Select event to edit:',
            choices: upcomingEvents.map((e) => ({
              name: `${e.title} (${e.start.toLocaleDateString()} ${e.start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
              value: e.id
            }))
          });

          const targetEvent = upcomingEvents.find((e) => e.id === selectedEventId);
          if (targetEvent) {
            const updatedData = await promptEditEvent(targetEvent);
            output.info('Updating event...');
            await calendarService.updateEvent(targetEvent.id, {
              ...updatedData,
              calendarId: activeCalendar
            });
            output.success('Event updated successfully!');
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

          const selectedEventId = await select({
            message: 'Select event to delete:',
            choices: upcomingEvents.map((e) => ({
              name: `${e.title} (${e.start.toLocaleDateString()})`,
              value: e.id
            }))
          });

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
            message: 'Search query:',
            validate: (val) => (val && val.trim() ? true : 'Search term cannot be empty')
          });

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
            const switchCal = await confirm({
              message: 'Switch active calendar for this session?',
              default: false
            });

            if (switchCal) {
              const selectedCal = await select<string>({
                message: 'Select calendar:',
                choices: calendars.map((c) => ({
                  name: `${c.summary}${c.primary ? ' [Primary]' : ''} (${c.id})`,
                  value: c.id
                }))
              });
              activeCalendar = selectedCal;
              output.success(`Active calendar set to: ${activeCalendar}`);
            }
          }

          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'theme': {
          clearConsole();
          await displayLogoBanner({ text: 'THEMES', palette: activeTheme, calendarId: activeCalendar });

          const newPalette = await select<string>({
            message: 'Select oh-my-logo color palette:',
            default: activeTheme,
            choices: SUPPORTED_PALETTES.map((p) => ({
              name: p.label,
              value: p.name
            }))
          });

          activeTheme = newPalette;
          output.success(`Theme updated to: ${activeTheme}`);
          break;
        }

        case 'login': {
          clearConsole();
          await displayLogoBanner({ text: 'LOGIN', palette: activeTheme });
          try {
            await calendarService.login();
            output.success('Successfully connected to Google Calendar!');
          } catch (err: any) {
            output.error(`Login failed: ${err.message}`);
          }
          console.log('');
          await input({ message: 'Press Enter to return to main menu...' });
          break;
        }

        case 'exit': {
          clearConsole();
          await displayLogoBanner({ text: 'GOODBYE', palette: activeTheme });
          console.log(chalk.cyan('Thank you for using GCAL TUI! Have a productive day.\n'));
          running = false;
          break;
        }
      }
    } catch (err: any) {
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
