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
