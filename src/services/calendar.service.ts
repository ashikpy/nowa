import {
  CalendarEvent,
  CalendarInfo,
  CreateEventInput,
  ListEventsOptions,
  UpdateEventInput
} from '../types/calendar.js';

export interface CalendarService {
  /** Where events come from; Google when not set. */
  readonly source?: 'google' | 'mac';
  /** Throws when this source has no Meet links or guest invites. Call it before asking for confirmation. */
  assertCanInvite?(): void;

  login(): Promise<void>;
  logout(): Promise<void>;
  isAuthenticated(): Promise<boolean>;
  hasCredentialsConfig?(): Promise<boolean>;

  listCalendars(): Promise<CalendarInfo[]>;

  listEvents(options?: ListEventsOptions): Promise<CalendarEvent[]>;
  getTodayEvents(calendarId?: string): Promise<CalendarEvent[]>;
  getUpcomingEvents(calendarId?: string, days?: number): Promise<CalendarEvent[]>;

  getEvent(id: string, calendarId?: string): Promise<CalendarEvent>;

  createEvent(input: CreateEventInput): Promise<CalendarEvent>;

  updateEvent(id: string, input: UpdateEventInput): Promise<CalendarEvent>;

  deleteEvent(id: string, calendarId?: string): Promise<void>;

  searchEvents(query: string, calendarId?: string): Promise<CalendarEvent[]>;
}
