import { CalendarEvent, CreateEventInput, ListEventsOptions, UpdateEventInput } from '../types/calendar.js';

export interface CalendarService {
  login(): Promise<void>;
  logout(): Promise<void>;
  isAuthenticated(): Promise<boolean>;

  listEvents(options?: ListEventsOptions): Promise<CalendarEvent[]>;

  getEvent(id: string): Promise<CalendarEvent>;

  createEvent(input: CreateEventInput): Promise<CalendarEvent>;

  updateEvent(id: string, input: UpdateEventInput): Promise<CalendarEvent>;

  deleteEvent(id: string): Promise<void>;

  searchEvents(query: string): Promise<CalendarEvent[]>;
}
