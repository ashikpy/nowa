import type { calendar_v3 } from 'googleapis';
import { GoogleAuthManager } from './auth.js';
import {
  EventNotFoundError,
  CalendarApiError,
  AuthenticationError,
  NetworkError,
  CLIError
} from '../utils/errors.js';

const NETWORK_CODES = ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNRESET', 'ENETUNREACH'];

function statusOf(err: any): number | undefined {
  const candidates = [err?.status, err?.response?.status, err?.code];
  for (const c of candidates) {
    if (typeof c === 'number') return c;
  }
  return undefined;
}

/**
 * Turns raw googleapis errors into user-facing CLI errors, so expired logins and
 * network problems get a clear message and a next step instead of raw API text.
 */
export function translateApiError(err: any, action: string): Error {
  if (err instanceof CLIError) return err;

  const status = statusOf(err);
  const msg = String(err?.message || err);
  const lower = msg.toLowerCase();

  if (
    status === 401 ||
    lower.includes('invalid_grant') ||
    lower.includes('invalid_client') ||
    lower.includes('unauthorized') ||
    lower.includes('invalid credentials') ||
    lower.includes('token has been expired or revoked')
  ) {
    return new AuthenticationError(
      'Your Google sign-in has expired or was revoked.',
      'Run: nowa login --force\n\nIf this happens about every 7 days, your Google Cloud OAuth app is in "Testing" mode.\nSee "Avoid weekly re-login" in the README.'
    );
  }

  if (NETWORK_CODES.includes(err?.code) || lower.includes('fetch failed') || NETWORK_CODES.some((c) => msg.includes(c))) {
    return new NetworkError();
  }

  if (status === 403 && (lower.includes('rate limit') || lower.includes('quota'))) {
    return new CalendarApiError('Google Calendar is rate-limiting requests right now.', 'Wait a minute and try again.');
  }

  if (status === 403) {
    return new CalendarApiError(
      `Google Calendar refused to ${action}: ${msg}`,
      'Check that you have write access to this calendar (run `nowa calendars`).'
    );
  }

  return new CalendarApiError(`Failed to ${action}: ${msg}`);
}

function isNotFound(err: any): boolean {
  const status = statusOf(err);
  return status === 404 || status === 410;
}

export class GoogleCalendarClient {
  private authManager: GoogleAuthManager;

  constructor(authManager: GoogleAuthManager) {
    this.authManager = authManager;
  }

  private async getCalendarApi(): Promise<calendar_v3.Calendar> {
    const auth = await this.authManager.getOAuth2Client();
    // Loaded here, not at start-up: googleapis adds about a second to every command
    const { google } = await import('googleapis');
    return google.calendar({ version: 'v3', auth });
  }

  public async listCalendars(): Promise<calendar_v3.Schema$CalendarListEntry[]> {
    try {
      const api = await this.getCalendarApi();
      const res = await api.calendarList.list();
      return res.data.items || [];
    } catch (err: any) {
      throw translateApiError(err, 'fetch calendars');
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
      if (isNotFound(err)) {
        throw new CalendarApiError(
          `Calendar "${options.calendarId || 'primary'}" was not found.`,
          'Run `nowa calendars` to see your calendar names and IDs.'
        );
      }
      throw translateApiError(err, 'list events');
    }
  }

  public async getEvent(eventId: string, calendarId = 'primary'): Promise<calendar_v3.Schema$Event> {
    try {
      const api = await this.getCalendarApi();
      const res = await api.events.get({
        calendarId,
        eventId
      });
      if (res.data.status === 'cancelled') {
        throw new EventNotFoundError(eventId);
      }
      return res.data;
    } catch (err: any) {
      if (isNotFound(err) || statusOf(err) === 400) {
        throw new EventNotFoundError(eventId);
      }
      throw translateApiError(err, 'get event');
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
      throw translateApiError(err, 'create event');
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
        requestBody: event,
        // Tell existing guests about reschedules and other changes
        sendUpdates: 'all'
      };

      if (event.conferenceData) {
        params.conferenceDataVersion = 1;
      }

      const res = await api.events.patch(params);
      return res.data;
    } catch (err: any) {
      if (isNotFound(err)) {
        throw new EventNotFoundError(eventId);
      }
      throw translateApiError(err, 'update event');
    }
  }

  public async deleteEvent(eventId: string, calendarId = 'primary'): Promise<void> {
    try {
      const api = await this.getCalendarApi();
      await api.events.delete({
        calendarId,
        eventId,
        // Send cancellation emails to guests
        sendUpdates: 'all'
      });
    } catch (err: any) {
      if (isNotFound(err)) {
        throw new EventNotFoundError(eventId);
      }
      throw translateApiError(err, 'delete event');
    }
  }
}
