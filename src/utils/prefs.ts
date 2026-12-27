import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

export interface NowaPrefs {
  theme?: string;
  calendar?: string;
  /** Active calendar when events come from the Mac Calendar: its IDs differ from Google's */
  macCalendar?: string;
  source?: 'google' | 'mac';
}

const prefsPath = () => path.join(os.homedir(), '.config', 'nowa', 'prefs.json');

export async function loadPrefs(): Promise<NowaPrefs> {
  try {
    return JSON.parse(await fs.readFile(prefsPath(), 'utf-8')) as NowaPrefs;
  } catch {
    return {};
  }
}

export async function savePrefs(update: NowaPrefs): Promise<void> {
  const current = await loadPrefs();
  await fs.mkdir(path.dirname(prefsPath()), { recursive: true });
  await fs.writeFile(prefsPath(), JSON.stringify({ ...current, ...update }, null, 2), { mode: 0o600 });
}
