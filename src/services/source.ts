import { isMacCalendarAvailable } from '../mac/helper.js';
import { ValidationError } from '../utils/errors.js';
import { loadPrefs } from '../utils/prefs.js';
import { CalendarService } from './calendar.service.js';
import { GoogleCalendarService } from './google-calendar.service.js';
import { MacCalendarService } from './mac-calendar.service.js';

export type CalendarSource = 'google' | 'mac';

export function parseSource(value: string): CalendarSource {
  const source = value.trim().toLowerCase();
  if (source !== 'google' && source !== 'mac') {
    throw new ValidationError(`Unknown calendar source "${value}".`, 'Use "mac" or "google".');
  }
  if (source === 'mac' && !isMacCalendarAvailable()) {
    throw new ValidationError('Mac Calendar is not available here.', 'It needs macOS 14 or newer. Use Google instead: nowa source google');
  }
  return source;
}

/**
 * Where events come from: NOWA_SOURCE, then the choice saved by `nowa source`, then Google
 * for anyone who has set it up, then the Mac's Calendar, which needs no setup.
 */
export async function resolveSource(
  google: CalendarService,
  macAvailable: () => boolean = isMacCalendarAvailable
): Promise<CalendarSource> {
  if (process.env.NOWA_SOURCE) return parseSource(process.env.NOWA_SOURCE);
  const { source } = await loadPrefs();
  if (source === 'google') return 'google';
  if (!macAvailable()) return 'google';
  if (source === 'mac') return 'mac';
  const usesGoogle = (await google.hasCredentialsConfig?.()) || (await google.isAuthenticated());
  return usesGoogle ? 'google' : 'mac';
}

export async function createCalendarService(): Promise<CalendarService> {
  const google = new GoogleCalendarService();
  return (await resolveSource(google)) === 'mac' ? new MacCalendarService() : google;
}
