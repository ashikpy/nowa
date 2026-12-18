import { vi } from 'vitest';
import { CalendarService } from '../src/services/calendar.service.js';
import { CalendarEvent, CreateEventInput, ListEventsOptions, UpdateEventInput } from '../src/types/calendar.js';
import { EventNotFoundError } from '../src/utils/errors.js';

/** Local time helper: month is 1-based. */
export function at(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(y, m - 1, d, h, min, 0, 0);
}

export function makeEvent(id: string, title: string, start: Date, minutes = 60, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return { id, title, start, end: new Date(start.getTime() + minutes * 60000), ...extra } as CalendarEvent;
}

/** In-memory CalendarService that records every write. */
export class FakeCalendar implements CalendarService {
  created: CreateEventInput[] = [];
  updated: { id: string; input: UpdateEventInput }[] = [];
  deleted: string[] = [];

  constructor(public events: CalendarEvent[] = []) {}

  async login() {}
  async logout() {}
  async isAuthenticated() {
    return true;
  }
  async listCalendars() {
    return [
      { id: 'primary-id@example.com', summary: 'Me', primary: true },
      { id: 'work123@group.calendar.google.com', summary: 'Work' }
    ] as any;
  }
  async listEvents(options: ListEventsOptions = {}) {
    const { timeMin, timeMax } = options as any;
    return this.events.filter((e) => (!timeMin || e.end > timeMin) && (!timeMax || e.start < timeMax));
  }
  async getTodayEvents() {
    return this.events;
  }
  async getUpcomingEvents(_calendarId?: string, days = 7) {
    const now = new Date();
    const until = new Date(now.getTime() + days * 86400000);
    return this.events.filter((e) => e.end > now && e.start < until);
  }
  async getEvent(id: string) {
    const e = this.events.find((x) => x.id === id);
    if (!e) throw new EventNotFoundError(id);
    return e;
  }
  async createEvent(input: CreateEventInput) {
    this.created.push(input);
    return makeEvent('new-event-id', input.title, input.start, (input.end.getTime() - input.start.getTime()) / 60000);
  }
  async updateEvent(id: string, input: UpdateEventInput) {
    this.updated.push({ id, input });
    return (await this.getEvent(id)) as CalendarEvent;
  }
  async deleteEvent(id: string) {
    this.deleted.push(id);
  }
  async searchEvents(query: string) {
    return this.events.filter((e) => e.title.toLowerCase().includes(query.toLowerCase()));
  }
}

/** Freeze "now" and silence console output for a test file. */
export function freezeTime(now: Date) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
}
