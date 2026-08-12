import { google, calendar_v3 } from 'googleapis';
import { GoogleAuthManager } from './auth.js';
import { EventNotFoundError, CalendarApiError } from '../utils/errors.js';

export class GoogleCalendarClient {
  private authManager: GoogleAuthManager;

  constructor(authManager: GoogleAuthManager) {
    this.authManager = authManager;
  }

  private async getCalendarApi(): Promise<calendar_v3.Calendar> {
    const auth = await this.authManager.getOAuth2Client();
    return google.calendar({ version: 'v3', auth });
  }

  public async listCalendars(): Promise<calendar_v3.Schema$CalendarListEntry[]> {
    try {
      const api = await this.getCalendarApi();
      const res = await api.calendarList.list();
      return res.data.items || [];
    } catch (err: any) {
      throw new CalendarApiError(`Failed to fetch calendars: ${err?.message || err}`);
    }
  }

  public async listEvents(options: {
    calendarId?: string;
    timeMin?: Date;
    timeMax?: Date;
    q?: string;
    maxResults?: number;
  }): Promise<calendar_v3.Schema$Event[]> {
    try {
      const api = await this.getCalendarApi();
      const calendarId = options.calendarId || 'primary';

      const res = await api.events.list({
        calendarId,
        timeMin: options.timeMin ? options.timeMin.toISOString() : undefined,
        timeMax: options.timeMax ? options.timeMax.toISOString() : undefined,
        q: options.q,
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: options.maxResults || 250
      });

      return res.data.items || [];
    } catch (err: any) {
      throw new CalendarApiError(`Failed to list events: ${err?.message || err}`);
    }
  }

  public async getEvent(eventId: string, calendarId = 'primary'): Promise<calendar_v3.Schema$Event> {
    try {
      const api = await this.getCalendarApi();
      const res = await api.events.get({
        calendarId,
        eventId
      });
      return res.data;
    } catch (err: any) {
      if (err?.code === 404 || err?.status === 404) {
        throw new EventNotFoundError(eventId);
      }
      throw new CalendarApiError(`Failed to get event: ${err?.message || err}`);
    }
  }

  public async createEvent(
    event: calendar_v3.Schema$Event,
    calendarId = 'primary'
  ): Promise<calendar_v3.Schema$Event> {
    try {
      const api = await this.getCalendarApi();
      const params: calendar_v3.Params$Resource$Events$Insert = {
        calendarId,
        requestBody: event
      };

      if (event.conferenceData) {
        params.conferenceDataVersion = 1;
      }
      if (event.attendees && event.attendees.length > 0) {
        params.sendUpdates = 'all';
      }

      const res = await api.events.insert(params);
      return res.data;
    } catch (err: any) {
      throw new CalendarApiError(`Failed to create event: ${err?.message || err}`);
    }
  }

  public async updateEvent(
    eventId: string,
    event: calendar_v3.Schema$Event,
    calendarId = 'primary'
  ): Promise<calendar_v3.Schema$Event> {
    try {
      const api = await this.getCalendarApi();
      const params: calendar_v3.Params$Resource$Events$Patch = {
        calendarId,
        eventId,
        requestBody: event
      };

      if (event.conferenceData) {
        params.conferenceDataVersion = 1;
      }
      if (event.attendees && event.attendees.length > 0) {
        params.sendUpdates = 'all';
      }

      const res = await api.events.patch(params);
      return res.data;
    } catch (err: any) {
      if (err?.code === 404 || err?.status === 404) {
        throw new EventNotFoundError(eventId);
      }
      throw new CalendarApiError(`Failed to update event: ${err?.message || err}`);
    }
  }

  public async deleteEvent(eventId: string, calendarId = 'primary'): Promise<void> {
    try {
      const api = await this.getCalendarApi();
      await api.events.delete({
        calendarId,
        eventId
      });
    } catch (err: any) {
      if (err?.code === 404 || err?.status === 404) {
        throw new EventNotFoundError(eventId);
      }
      throw new CalendarApiError(`Failed to delete event: ${err?.message || err}`);
    }
  }
}
