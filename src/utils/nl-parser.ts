import * as chrono from 'chrono-node';

/** An event read from a plain-English request such as "Lunch with Sam tomorrow 1pm at Cafe Rio". */
export interface ParsedEvent {
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
  /** True when no date/time was found and a default time was used. */
  timeGuessed?: boolean;
  /** Emails found in the request (removed from the title). */
  emails?: string[];
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function nextQuarterHour(from: Date): Date {
  const d = new Date(from.getTime() + 15 * 60 * 1000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return d;
}

/** Parses a plain-English event request locally (no network). */
export function parseNaturalEvent(prompt: string, referenceDate: Date = new Date()): ParsedEvent {
  let normalizedPrompt = prompt
    .replace(/\bat\s+starting\s+from\b/gi, 'from')
    .replace(/\bstarting\s+from\b/gi, 'from')
    .replace(/\bstarting\s+at\b/gi, 'at')
    .replace(/\b(\d{1,2})\s*to\s*(\d{1,2})\s*(am|pm)\b/gi, '$1$3 to $2$3');

  // 1. Convert o'clock + night/evening/afternoon/morning/pm/am directly
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?(?:night|tonight|evening|pm)/gi, '$1 PM');
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?afternoon/gi, '$1 PM');
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?morning/gi, '$1 AM');
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock/gi, '$1:00');

  // 2. Convert raw hour + time of day
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?(?:night|tonight|evening)/gi, '$1 PM');
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?afternoon/gi, '$1 PM');
  normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?morning/gi, '$1 AM');

  // Pull guest emails out so they don't end up in the title
  const emails = normalizedPrompt.match(EMAIL_RE) || [];
  normalizedPrompt = normalizedPrompt.replace(EMAIL_RE, ' ').replace(/\s+/g, ' ').trim();

  const parsedResults = chrono.parse(normalizedPrompt, referenceDate, { forwardDate: true });

  let start: Date;
  let end: Date;
  let remainingText = normalizedPrompt;
  let timeGuessed = false;

  if (parsedResults && parsedResults.length > 0) {
    const result = parsedResults[0];
    start = result.start.date();
    if (!result.start.isCertain('hour')) {
      start.setHours(9, 0, 0, 0);
    }
    end = result.end ? result.end.date() : new Date(start.getTime() + 60 * 60 * 1000);

    // Remove only the date/time phrase (and a connector word right before it)
    remainingText = normalizedPrompt.replace(
      new RegExp(`(?:\\b(?:at|on|from|by|starting|this|for)\\s+)*${escapeRegExp(result.text)}`, 'i'),
      ' '
    );
  } else {
    // No date or time in the prompt: next quarter hour, and tell the user
    start = nextQuarterHour(referenceDate);
    end = new Date(start.getTime() + 60 * 60 * 1000);
    timeGuessed = true;
  }

  if (end.getTime() <= start.getTime()) {
    end = new Date(start.getTime() + 60 * 60 * 1000);
  }

  remainingText = remainingText.replace(/\s+/g, ' ').trim();

  let location: string | undefined = undefined;
  const locMatch = remainingText.match(/\s(?:at|in)\s+(.+)$/i);
  if (locMatch && !/^(?:with|person|progress|the\s+(?:morning|afternoon|evening))\b/i.test(locMatch[1])) {
    location = locMatch[1].replace(/[.,;]+$/, '').trim();
    remainingText = remainingText.slice(0, locMatch.index).trim();
  }

  let title = remainingText
    .replace(/^(?:please\s+)?(?:make|schedule|create|add|book|set\s+up|plan)\s+(?:an?\s+)?(?:new\s+)?(?:event|meet(?=\s|$))?\s*/i, '')
    .trim();
  // Drop connector words left dangling at the end ("Coffee with" after removing an email)
  while (/\s+(?:with|and|at|on|in|for|to|from|,)$/i.test(title)) {
    title = title.replace(/\s+(?:with|and|at|on|in|for|to|from|,)$/i, '').trim();
  }
  title = title.replace(/^[,\s]+|[,\s]+$/g, '');

  if (!title || /^with$/i.test(title)) {
    title = emails.length > 0 ? `Meeting with ${emails.join(', ')}` : 'Event';
  } else if (title.toLowerCase().startsWith('with ')) {
    const personName = title.slice(5).trim();
    title = personName ? `Meeting with ${personName.charAt(0).toUpperCase() + personName.slice(1)}` : 'Meeting';
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  return {
    title,
    start,
    end,
    location,
    timeGuessed,
    emails
  };
}
