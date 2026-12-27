import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url));

it('ships a Mac helper built from the current source (if not: npm run build:mac)', () => {
  const hash = createHash('sha256');
  for (const file of ['main.swift', 'Info.plist']) hash.update(read(`native/mac-helper/${file}`));
  expect(read('mac/source.sha256').toString().trim()).toBe(hash.digest('hex'));
});
