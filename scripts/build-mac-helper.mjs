// Rebuilds mac/NowaHelper.app, the copy that is kept in git and shipped with every release.
//
// Run it only after changing native/mac-helper. The app is signed ad hoc (no paid certificate),
// so macOS ties each user's calendar approval to this exact build: any rebuild that changes
// the file makes macOS ask everyone again.
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'native', 'mac-helper');
const app = join(root, 'mac', 'NowaHelper.app');

const run = (command, args) => execFileSync(command, args, { stdio: ['ignore', 'ignore', 'inherit'] });

function hasSwift() {
  try {
    execFileSync('xcrun', ['--find', 'swiftc'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

if (process.platform !== 'darwin') {
  console.error('The Mac Calendar helper can only be built on a Mac.');
  process.exitCode = 1;
} else if (!hasSwift()) {
  console.error('Swift was not found. Install it with: xcode-select --install');
  process.exitCode = 1;
} else {
  const work = mkdtempSync(join(tmpdir(), 'nowa-build-'));
  try {
    const binaries = await Promise.all(
      ['arm64', 'x86_64'].map(async (arch) => {
        const out = join(work, arch);
        const target = `${arch}-apple-macosx14.0`;
        await promisify(execFile)('xcrun', ['swiftc', '-O', '-gnone', '-file-prefix-map', `${source}=.`, '-target', target, join(source, 'main.swift'), '-o', out]);
        return out;
      })
    );
    rmSync(app, { recursive: true, force: true });
    mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
    copyFileSync(join(source, 'Info.plist'), join(app, 'Contents', 'Info.plist'));
    for (const binary of binaries) run('strip', ['-x', binary]);
    run('lipo', ['-create', ...binaries, '-output', join(app, 'Contents', 'MacOS', 'nowa-helper')]);
    run('codesign', ['--force', '--sign', '-', app]);
    run('codesign', ['--verify', '--strict', app]);
    // tests/mac-helper-build.test.ts compares this with the source, to catch a forgotten rebuild
    const hash = createHash('sha256');
    for (const file of ['main.swift', 'Info.plist']) hash.update(readFileSync(join(source, file)));
    writeFileSync(join(root, 'mac', 'source.sha256'), `${hash.digest('hex')}\n`);
    console.log('Built mac/NowaHelper.app. macOS will ask users for calendar access again.');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
