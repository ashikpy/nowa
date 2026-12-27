export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
  calendarId?: string;
  calendarName?: string;
  meetLink?: string;
  attendees?: string[];
  /** True for all-day events (Google stores these as dates without times). */
  allDay?: boolean;
  /** Set by the Mac Calendar for one date of a repeating event. */
  repeats?: boolean;
}

export interface CalendarInfo {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
  timeZone?: string;
  backgroundColor?: string;
}

export interface CreateEventInput {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  calendarId?: string;
  location?: string;
  description?: string;
  createMeetLink?: boolean;
  attendees?: string[];
}

export interface UpdateEventInput {
  title?: string;
  start?: Date;
  end?: Date;
  /** Write start/end as dates (all-day event) instead of date-times. */
  allDay?: boolean;
  calendarId?: string;
  location?: string;
  description?: string;
  createMeetLink?: boolean;
  attendees?: string[];
}

export interface ListEventsOptions {
  today?: boolean;
  week?: boolean;
  timeMin?: Date;
  timeMax?: Date;
  calendarId?: string;
}
