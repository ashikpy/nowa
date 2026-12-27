import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { CLIError } from '../utils/errors.js';

export interface MacCalendar {
  id: string;
  title: string;
  account: string;
}

export interface MacEvent {
  id: string;
  title: string;
  allDay: boolean;
  /** Epoch seconds */
  start: number;
  end: number;
  /** yyyy-MM-dd, all-day events only; endDate is exclusive */
  startDate?: string;
  endDate?: string;
  calendarId: string;
  location?: string;
  notes?: string;
  url?: string;
  attendees: string[];
  /** One date of a repeating event */
  repeats?: boolean;
}

/** Fields left out stay as they are; an empty string clears a text field. */
export interface MacEventInput {
  title?: string;
  location?: string;
  notes?: string;
  calendarId?: string;
  allDay?: boolean;
  start?: number;
  end?: number;
  startDate?: string;
  endDate?: string;
}

export interface MacResponse {
  permission: 'allowed' | 'denied' | 'restricted' | 'write-only' | 'not-asked';
  error?: string;
  code?: 'not-found' | 'read-only' | 'not-organizer' | 'no-calendar' | 'failed';
  calendars: MacCalendar[];
  events: MacEvent[];
}

export type MacHelper = (args: string[], input?: MacEventInput) => Promise<MacResponse>;

// Prebuilt and kept in git; the path is the same from src/mac (tsx) and dist/mac (built)
const APP_PATH = fileURLToPath(new URL('../../mac/NowaHelper.app', import.meta.url));

const POLL_MS = 20;
const ANSWER_TIMEOUT_MS = 20_000;
/** A little longer than the helper's own limit, so its message wins. */
const PROMPT_TIMEOUT_MS = 125_000;

/** The helper needs macOS 14 (Darwin 23) or newer. */
export function isMacCalendarAvailable(): boolean {
  return process.platform === 'darwin' && Number(os.release().split('.')[0]) >= 23 && existsSync(APP_PATH);
}

/**
 * Runs the helper app and returns its answer. It is started with `open`, not directly:
 * that makes the calendar permission belong to nowa instead of to the terminal.
 */
export const runMacHelper: MacHelper = async (args, input) => {
  // Only this user can read the folder: the answer contains calendar events
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nowa-'));
  const outPath = path.join(dir, 'answer.json');
  const inPath = path.join(dir, 'input.json');
  try {
    // A file, not an argument: other users can see the arguments of running programs
    if (input) await fs.writeFile(inPath, JSON.stringify(input), { mode: 0o600 });
    try {
      await promisify(execFile)('open', ['-n', '-g', APP_PATH, '--args', '--out', outPath, ...args, ...(input ? ['--in', inPath] : [])]);
    } catch (err: any) {
      throw new CLIError(`Could not start the Mac Calendar helper: ${String(err?.stderr || err?.message || err).trim()}`);
    }

    const started = Date.now();
    let prompting = false;
    while (!existsSync(outPath)) {
      if (!prompting && existsSync(`${outPath}.waiting`)) {
        prompting = true;
        console.error('macOS is asking if nowa may use your calendar. Click Allow Full Access to continue.');
      }
      if (Date.now() - started > (prompting ? PROMPT_TIMEOUT_MS : ANSWER_TIMEOUT_MS)) {
        throw new CLIError('The Mac Calendar helper did not answer.', 'Check the Calendar app before you try again: a change may have been saved.');
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    return JSON.parse(await fs.readFile(outPath, 'utf-8')) as MacResponse;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
};
