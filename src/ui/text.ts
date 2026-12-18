export function stripAnsi(str: string): string {
  return str.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
}

function charWidth(code: number): number {
  // Zero-width: variation selectors, zero-width joiner, combining marks
  if (code === 0x200d || (code >= 0xfe00 && code <= 0xfe0f) || (code >= 0x0300 && code <= 0x036f)) {
    return 0;
  }
  if (
    (code >= 0x1f000 && code <= 0x1faff) || // emoji & pictographs
    (code >= 0x2600 && code <= 0x27bf) || // misc symbols & dingbats
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) || // CJK
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  ) {
    return 2;
  }
  return 1;
}

/** Number of terminal columns a string occupies (ANSI codes ignored, emoji counted as 2). */
export function visibleWidth(str: string): number {
  let width = 0;
  for (const char of stripAnsi(str)) {
    width += charWidth(char.codePointAt(0) || 0);
  }
  return width;
}

/** Cuts a plain (non-ANSI) string to fit in `width` columns, adding an ellipsis when cut. */
export function truncateVisible(str: string, width: number): string {
  if (visibleWidth(str) <= width) return str;
  let out = '';
  let used = 0;
  for (const char of str) {
    const w = charWidth(char.codePointAt(0) || 0);
    if (used + w > width - 1) break;
    out += char;
    used += w;
  }
  return out + '…';
}

/** Pads a string (may contain ANSI codes) with spaces to `width` visible columns. */
export function padEndVisible(str: string, width: number): string {
  return str + ' '.repeat(Math.max(0, width - visibleWidth(str)));
}

/** Current terminal width, with a sensible fallback when output is piped. */
export function terminalWidth(): number {
  return process.stdout.columns && process.stdout.columns > 0 ? process.stdout.columns : 100;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
