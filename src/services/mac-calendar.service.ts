import { addDays } from 'date-fns/addDays';
import { addYears } from 'date-fns/addYears';
import { endOfDay } from 'date-fns/endOfDay';
import { format } from 'date-fns/format';
import { startOfDay } from 'date-fns/startOfDay';
import { subDays } from 'date-fns/subDays';
import { MacCalendar, MacEvent, MacEventInput, MacHelper, MacResponse, runMacHelper } from '../mac/helper.js';
import { CalendarEvent, CalendarInfo, CreateEventInput, ListEventsOptions, UpdateEventInput } from '../types/calendar.js';
import { parseLocalDate } from '../utils/dates.js';
import { CLIError, EventNotFoundError, ValidationError } from '../utils/errors.js';
import { CalendarService } from './calendar.service.js';

const MEET_LINK_RE = /https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i;

function inviteError(): CLIError {
  return new CLIError(
    'Meet links and guest invites need Google Calendar.',
    'Connect Google with `nowa setup`, then switch to it with `nowa source google`.'
  );
}

function toInput(input: UpdateEventInput): MacEventInput {
  const fields: MacEventInput = { title: input.title, location: input.location, notes: input.description };
  if (input.start && input.end) {
    fields.allDay = !!input.allDay;
    if (input.allDay) {
      fields.startDate = format(input.start, 'yyyy-MM-dd');
      fields.endDate = format(input.end, 'yyyy-MM-dd');
    } else {
      fields.start = input.start.getTime() / 1000;
      fields.end = input.end.getTime() / 1000;
    }
  }
  return fields;
}

/** Events in the Mac's Calendar app: every account set up there, with no Google setup. */
export class MacCalendarService implements CalendarService {
  public readonly source = 'mac';

  constructor(private helper: MacHelper = runMacHelper) {}

  // macOS handles access: it asks the first time events are read
  public async login(): Promise<void> {}
  public async logout(): Promise<void> {}
  public async isAuthenticated(): Promise<boolean> {
    return true;
  }

  public assertCanInvite(): void {
    throw inviteError();
  }

  /** Reports calendar access without triggering the macOS prompt. */
  public async permission(): Promise<MacResponse['permission']> {
    return (await this.helper(['--status'])).permission;
  }

  public async listCalendars(): Promise<CalendarInfo[]> {
    const { calendars } = await this.read([]);
    return calendars.map((c) => ({ id: c.id, summary: c.title, description: c.account || undefined }));
  }

  /** "primary" means every calendar: the Mac has no single main one that holds all your events. */
  public async listEvents(options: ListEventsOptions = {}): Promise<CalendarEvent[]> {
    const now = new Date();
    let timeMin = options.timeMin ?? startOfDay(now);
    let timeMax = options.timeMax ?? addYears(timeMin, 1);
    if (options.today) {
      timeMin = startOfDay(now);
      timeMax = endOfDay(now);
    } else if (options.week) {
      timeMin = startOfDay(now);
      timeMax = endOfDay(addDays(now, 7));
    }

    const epoch = (date: Date) => String(date.getTime() / 1000);
    const { calendars, events } = await this.read(['--from', epoch(timeMin), '--to', epoch(timeMax)]);

    const wanted = this.findCalendar(calendars, options.calendarId);
    return events
      .filter((e) => !wanted || e.calendarId === wanted.id)
      .map((e) => this.toCalendarEvent(e, calendars))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  public async getTodayEvents(calendarId?: string): Promise<CalendarEvent[]> {
    return this.listEvents({ today: true, calendarId });
  }

  public async getUpcomingEvents(calendarId?: string, days = 7): Promise<CalendarEvent[]> {
    const now = new Date();
    return this.listEvents({ timeMin: startOfDay(now), timeMax: endOfDay(addDays(now, days)), calendarId });
  }

  public async getEvent(id: string, calendarId?: string): Promise<CalendarEvent> {
    const now = new Date();
    const events = await this.listEvents({ timeMin: subDays(now, 90), timeMax: addYears(now, 1), calendarId });
    const event = events.find((e) => e.id === id);
    if (!event) throw new EventNotFoundError(id);
    return event;
  }

  public async searchEvents(query: string, calendarId?: string): Promise<CalendarEvent[]> {
    const start = startOfDay(subDays(new Date(), 90));
    // EventKit reads at most four years at a time
    const events = await this.listEvents({ timeMin: start, timeMax: addYears(start, 3), calendarId });
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return events.filter((e) => {
      const text = [e.title, e.location, e.description, ...(e.attendees ?? [])].join('\n').toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }

  /** "primary" means the default calendar chosen in the Calendar app. */
  public async createEvent(input: CreateEventInput): Promise<CalendarEvent> {
    this.checkInvites(input);
    const fields = toInput(input);
    if (input.calendarId && input.calendarId !== 'primary') {
      fields.calendarId = this.findCalendar((await this.read([])).calendars, input.calendarId)?.id;
    }
    return this.saved(await this.read(['--create'], fields));
  }

  public async updateEvent(id: string, input: UpdateEventInput): Promise<CalendarEvent> {
    this.checkInvites(input);
    return this.saved(await this.read(['--update', id], toInput(input), id));
  }

  public async deleteEvent(id: string): Promise<void> {
    await this.read(['--delete', id], undefined, id);
  }

  private checkInvites(input: UpdateEventInput): void {
    if (input.createMeetLink || (input.attendees && input.attendees.length > 0)) throw inviteError();
  }

  private saved({ events, calendars }: MacResponse): CalendarEvent {
    return this.toCalendarEvent(events[0], calendars);
  }

  private async read(args: string[], input?: MacEventInput, eventId = ''): Promise<MacResponse> {
    const answer = await this.helper(args, input);
    if (answer.code === 'not-found') throw new EventNotFoundError(eventId);
    if (answer.code) {
      throw new CLIError(
        answer.error || 'The Mac Calendar could not save the change.',
        answer.code === 'read-only' ? 'Choose another calendar with --calendar. `nowa calendars` lists them.' : undefined
      );
    }
    if (answer.permission === 'allowed') return answer;
    if (answer.permission === 'not-asked') {
      throw new CLIError(answer.error || 'macOS did not give nowa access to your calendar.', 'Run the command again and click Allow Full Access.');
    }
    throw new CLIError(
      'nowa is not allowed to use your Mac Calendar.',
      'Open System Settings > Privacy & Security > Calendars and give nowa full access.'
    );
  }

  private findCalendar(calendars: MacCalendar[], idOrName?: string): MacCalendar | undefined {
    if (!idOrName || idOrName === 'primary') return undefined;
    const byId = calendars.find((c) => c.id === idOrName);
    if (byId) return byId;

    const list = calendars.map((c) => `  ${c.title}  (${c.id})`).join('\n');
    const byName = calendars.filter((c) => c.title.toLowerCase() === idOrName.toLowerCase());
    if (byName.length === 1) return byName[0];
    throw new ValidationError(
      byName.length > 1 ? `More than one calendar is named "${idOrName}".` : `No calendar named "${idOrName}".`,
      `Your calendars:\n\n${list}`
    );
  }

  private toCalendarEvent(event: MacEvent, calendars: MacCalendar[]): CalendarEvent {
    const start = (event.allDay && event.startDate && parseLocalDate(event.startDate)) || new Date(event.start * 1000);
    const end = (event.allDay && event.endDate && parseLocalDate(event.endDate)) || new Date(event.end * 1000);
    const links = [event.url, event.location, event.notes].filter(Boolean).join('\n');
    return {
      id: event.id,
      title: event.title || '(No Title)',
      start,
      end,
      allDay: event.allDay,
      location: event.location || undefined,
      description: event.notes || undefined,
      calendarId: event.calendarId,
      calendarName: calendars.find((c) => c.id === event.calendarId)?.title,
      meetLink: links.match(MEET_LINK_RE)?.[0],
      // macOS returns guests in a random order
      attendees: event.attendees.length > 0 ? [...event.attendees].sort() : undefined,
      repeats: event.repeats
    };
  }
}
