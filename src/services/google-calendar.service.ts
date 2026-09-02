import { calendar_v3 } from 'googleapis';
import { startOfDay, endOfDay, addDays } from 'date-fns';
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
      start: { dateTime: input.start.toISOString() },
      end: { dateTime: input.end.toISOString() },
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
    if (input.start !== undefined) payload.start = { dateTime: input.start.toISOString() };
    if (input.end !== undefined) payload.end = { dateTime: input.end.toISOString() };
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
    const rawEvents = await this.calendarClient.listEvents({
      calendarId,
      q: query
    });

    return rawEvents.map((item) => this.mapGoogleEventToCalendarEvent(item, calendarId));
  }

  private mapGoogleEventToCalendarEvent(
    item: calendar_v3.Schema$Event,
    calendarId: string
  ): CalendarEvent {
    const startIso = item.start?.dateTime || item.start?.date || new Date().toISOString();
    const endIso = item.end?.dateTime || item.end?.date || startIso;
    const meetLink =
      item.hangoutLink ||
      item.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === 'video')?.uri ||
      undefined;
    const rawAttendees = item.attendees?.map((a) => a.email).filter((e): e is string => !!e);

    return {
      id: item.id || '',
      title: item.summary || '(No Title)',
      start: new Date(startIso),
      end: new Date(endIso),
      location: item.location || undefined,
      description: item.description || undefined,
      calendarId,
      meetLink,
      attendees: rawAttendees && rawAttendees.length > 0 ? rawAttendees : undefined
    };
  }
}
