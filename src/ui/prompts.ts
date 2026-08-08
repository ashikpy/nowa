import { input as inputPrompt, confirm as confirmPrompt } from '@inquirer/prompts';
import { CalendarEvent } from '../types/calendar.js';
import { parseDateTime, parseDurationMinutes, formatTime, formatHeaderDate } from '../utils/dates.js';
import { validateTitle } from '../utils/validation.js';
import { addMinutes, format } from 'date-fns';

export interface EventPromptResult {
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
}

export async function promptConfirm(message: string, defaultYes = true): Promise<boolean> {
  return await confirmPrompt({
    message,
    default: defaultYes
  });
}

export async function promptCreateEvent(initialTitle?: string): Promise<EventPromptResult> {
  console.log('\nCreate Event\n');

  const title = await inputPrompt({
    message: 'Event title:',
    default: initialTitle,
    validate: (val) => {
      if (!val || !val.trim()) return 'Event title cannot be empty.';
      return true;
    }
  });

  const dateStr = await inputPrompt({
    message: 'Date:',
    default: 'today'
  });

  const timeStr = await inputPrompt({
    message: 'Time:',
    default: '9:00 AM'
  });

  const durationStr = await inputPrompt({
    message: 'Duration:',
    default: '1 hour'
  });

  const location = await inputPrompt({
    message: 'Location (optional):'
  });

  const description = await inputPrompt({
    message: 'Description (optional):'
  });

  const combinedDateTimeStr = `${dateStr} ${timeStr}`;
  const start = parseDateTime(combinedDateTimeStr);
  const durationMinutes = parseDurationMinutes(durationStr);
  const end = addMinutes(start, durationMinutes);

  return {
    title: validateTitle(title),
    start,
    end,
    location: location?.trim() || undefined,
    description: description?.trim() || undefined
  };
}

export async function promptEditEvent(event: CalendarEvent): Promise<EventPromptResult> {
  console.log('\nEdit Event\n');

  const title = await inputPrompt({
    message: 'Title:',
    default: event.title,
    validate: (val) => {
      if (!val || !val.trim()) return 'Event title cannot be empty.';
      return true;
    }
  });

  const dateStr = await inputPrompt({
    message: 'Date:',
    default: format(event.start, 'yyyy-MM-dd')
  });

  const timeStr = await inputPrompt({
    message: 'Time:',
    default: formatTime(event.start)
  });

  const initialDurationStr = `${Math.round((event.end.getTime() - event.start.getTime()) / (1000 * 60))}m`;

  const durationStr = await inputPrompt({
    message: 'Duration:',
    default: initialDurationStr
  });

  const location = await inputPrompt({
    message: 'Location:',
    default: event.location || ''
  });

  const description = await inputPrompt({
    message: 'Description:',
    default: event.description || ''
  });

  const combinedDateTimeStr = `${dateStr} ${timeStr}`;
  const start = parseDateTime(combinedDateTimeStr);
  const durationMinutes = parseDurationMinutes(durationStr);
  const end = addMinutes(start, durationMinutes);

  return {
    title: validateTitle(title),
    start,
    end,
    location: location?.trim() || undefined,
    description: description?.trim() || undefined
  };
}
