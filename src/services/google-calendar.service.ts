import type { calendar_v3 } from 'googleapis';
import { startOfDay } from 'date-fns/startOfDay';
import { endOfDay } from 'date-fns/endOfDay';
import { addDays } from 'date-fns/addDays';
import { subDays } from 'date-fns/subDays';
import { format } from 'date-fns/format';
import { parseLocalDate } from '../utils/dates.js';
import { CalendarService } from './calendar.service.js';
import { GoogleAuthManager } from '../google/auth.js';
import { GoogleCalendarClient } from '../google/calendar.js';
import {
  CalendarEvent,
  CalendarInfo,
  CreateEventInput,
  ListEventsOptions,
  UpdateEventInput
} from '../types/calendar.js';

export class GoogleCalendarService implements CalendarService {
  private authManager: GoogleAuthManager;
  private calendarClient: GoogleCalendarClient;

  constructor(authManager?: GoogleAuthManager, calendarClient?: GoogleCalendarClient) {
    this.authManager = authManager || new GoogleAuthManager();
    this.calendarClient = calendarClient || new GoogleCalendarClient(this.authManager);
  }

  public async login(): Promise<void> {
    await this.authManager.login();
  }

  public async logout(): Promise<void> {
    await this.authManager.logout();
  }

  public async isAuthenticated(): Promise<boolean> {
    return this.authManager.isAuthenticated();
  }

  public async hasCredentialsConfig(): Promise<boolean> {
    return this.authManager.hasCredentialsConfig();
  }

  public async listCalendars(): Promise<CalendarInfo[]> {
    const rawCalendars = await this.calendarClient.listCalendars();
    return rawCalendars.map((item) => ({
      id: item.id || '',
      summary: item.summary || 'Untitled Calendar',
      description: item.description || undefined,
      primary: item.primary || false,
      timeZone: item.timeZone || undefined,
      backgroundColor: item.backgroundColor || undefined
    }));
  }

  public async listEvents(options: ListEventsOptions = {}): Promise<CalendarEvent[]> {
    const calendarId = options.calendarId || 'primary';
    let timeMin = options.timeMin;
    let timeMax = options.timeMax;

    const now = new Date();
    if (options.today) {
      timeMin = startOfDay(now);
      timeMax = endOfDay(now);
    } else if (options.week) {
      timeMin = startOfDay(now);
      timeMax = endOfDay(addDays(now, 7));
    }

    const rawEvents = await this.calendarClient.listEvents({
      calendarId,
      timeMin,
      timeMax
    });

    return rawEvents.map((item) => this.mapGoogleEventToCalendarEvent(item, calendarId));
  }

  public async getTodayEvents(calendarId = 'primary'): Promise<CalendarEvent[]> {
    return this.listEvents({ today: true, calendarId });
  }

  public async getUpcomingEvents(calendarId = 'primary', days = 7): Promise<CalendarEvent[]> {
    const now = new Date();
    return this.listEvents({
      timeMin: startOfDay(now),
      timeMax: endOfDay(addDays(now, days)),
      calendarId
    });
  }

  public async getEvent(id: string, calendarId = 'primary'): Promise<CalendarEvent> {
    const rawEvent = await this.calendarClient.getEvent(id, calendarId);
    return this.mapGoogleEventToCalendarEvent(rawEvent, calendarId);
  }

  public async createEvent(input: CreateEventInput): Promise<CalendarEvent> {
    const calendarId = input.calendarId || 'primary';
    const payload: calendar_v3.Schema$Event = {
      summary: input.title,
      start: input.allDay ? { date: format(input.start, 'yyyy-MM-dd') } : { dateTime: input.start.toISOString() },
      end: input.allDay ? { date: format(input.end, 'yyyy-MM-dd') } : { dateTime: input.end.toISOString() },
      location: input.location,
      description: input.description
    };

    if (input.createMeetLink) {
      const requestId = `meet-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      payload.conferenceData = {
        createRequest: {
          requestId,
          conferenceSolutionKey: {
            type: 'hangoutsMeet'
          }
        }
      };
    }

    if (input.attendees && input.attendees.length > 0) {
      payload.attendees = input.attendees.map((email) => ({ email }));
    }

    const created = await this.calendarClient.createEvent(payload, calendarId);
    return this.mapGoogleEventToCalendarEvent(created, calendarId);
  }

  public async updateEvent(id: string, input: UpdateEventInput): Promise<CalendarEvent> {
    const calendarId = input.calendarId || 'primary';
    const payload: calendar_v3.Schema$Event = {};

    if (input.title !== undefined) payload.summary = input.title;
    if (input.allDay) {
      // Google expects all-day events as dates; the end date is exclusive.
      if (input.start !== undefined) payload.start = { date: format(input.start, 'yyyy-MM-dd'), dateTime: null };
      if (input.end !== undefined) payload.end = { date: format(input.end, 'yyyy-MM-dd'), dateTime: null };
    } else {
      if (input.start !== undefined) payload.start = { dateTime: input.start.toISOString(), date: null };
      if (input.end !== undefined) payload.end = { dateTime: input.end.toISOString(), date: null };
    }
    if (input.location !== undefined) payload.location = input.location;
    if (input.description !== undefined) payload.description = input.description;

    if (input.createMeetLink) {
      const requestId = `meet-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      payload.conferenceData = {
        createRequest: {
          requestId,
          conferenceSolutionKey: {
            type: 'hangoutsMeet'
          }
        }
      };
    }

    if (input.attendees !== undefined) {
      payload.attendees = input.attendees.map((email) => ({ email }));
    }

    const updated = await this.calendarClient.updateEvent(id, payload, calendarId);
    return this.mapGoogleEventToCalendarEvent(updated, calendarId);
  }

  public async deleteEvent(id: string, calendarId = 'primary'): Promise<void> {
    await this.calendarClient.deleteEvent(id, calendarId);
  }

  public async searchEvents(query: string, calendarId = 'primary'): Promise<CalendarEvent[]> {
    // Look from 90 days back into the future. Without a start bound Google returns
    // the oldest 250 matches, which hides recent and upcoming events.
    const rawEvents = await this.calendarClient.listEvents({
      calendarId,
      q: query,
      timeMin: startOfDay(subDays(new Date(), 90))
    });

    return rawEvents.map((item) => this.mapGoogleEventToCalendarEvent(item, calendarId));
  }

  private mapGoogleEventToCalendarEvent(
    item: calendar_v3.Schema$Event,
    calendarId: string
  ): CalendarEvent {
    const allDay = !item.start?.dateTime && !!item.start?.date;
    let start: Date;
    let end: Date;
    if (allDay) {
      // Date-only values must be read as LOCAL dates, not UTC midnight
      start = parseLocalDate(item.start!.date!) || new Date();
      end = (item.end?.date && parseLocalDate(item.end.date)) || addDays(start, 1);
    } else {
      start = new Date(item.start?.dateTime || new Date().toISOString());
      end = new Date(item.end?.dateTime || start.toISOString());
    }
    const meetLink =
      item.hangoutLink ||
      item.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === 'video')?.uri ||
      undefined;
    const rawAttendees = item.attendees?.map((a) => a.email).filter((e): e is string => !!e);

    return {
      id: item.id || '',
      title: item.summary || '(No Title)',
      start,
      end,
      allDay,
      location: item.location || undefined,
      description: item.description || undefined,
      calendarId,
      meetLink,
      attendees: rawAttendees && rawAttendees.length > 0 ? rawAttendees : undefined
    };
  }
}
