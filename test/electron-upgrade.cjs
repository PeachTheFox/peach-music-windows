const { _electron: electron } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Library, fingerprint } = require('../src/library.cjs');
const { makeTracks } = require('./fixtures.cjs');
(async () => {
  const output = path.resolve('test-output/v0.4.0'), root = await fs.mkdtemp(path.join(output, 'upgrade-'));
  const lib = await new Library(root).init(); const files = await makeTracks(path.join(root, 'fixtures')); await lib.importFiles(files);
  const ids = lib.state.tracks.map(t => t.id);
  await lib.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [...ids].reverse() });
  await lib.mutate({ type: 'track.edit', id: ids[0], title: 'Upgrade title 日本語', artist: 'Peach ♥' });
  await lib.mutate({ type: 'folder.create', name: 'Upgrade folder' });
  const cover = await lib.storeCover(await fs.readFile('assets/icon.png'), 'png');
  await lib.mutate({ type: 'cover.set', entity: 'folder', id: lib.state.folders[0].id, cover });
  await lib.mutate({ type: 'playlist.edit', id: 'favorites', folderId: lib.state.folders[0].id });
  const previous = path.resolve('release/0.3.0/win-unpacked/Peach Music.exe');
  const candidate = path.resolve('build/windows-candidate/win-unpacked/Peach Music.exe');
  let before, app;
  try {
    for (const executablePath of [previous, candidate]) {
      const env = { ...process.env, PEACH_DATA_DIR: root }; delete env.ELECTRON_RUN_AS_NODE;
      app = await electron.launch({ executablePath, args: ['--mute-audio'], env });
      const page = await app.firstWindow({ timeout: 20000 }); await page.waitForSelector('.track-row');
      const state = await page.evaluate(() => window.peach.getLibrary());
      if (executablePath === previous) before = state;
      else { assert.deepEqual(state, before); assert.equal(await page.evaluate(() => window.peach.appVersion()), '0.4.0'); }
      await app.close(); app = null;
    }
    for (const id of ids) assert.equal(await fingerprint(lib.fileFor(id)), id);
    await fs.writeFile(path.join(output, 'upgrade.json'), JSON.stringify({ previous: '0.3.0', current: '0.4.0', identicalLibrary: true, audioIntact: true, root }, null, 2));
    console.log('PASS existing Windows 0.3.0 → 0.4.0 upgrade: metadata, folder cover, Favorites, order and audio preserved.');
  } finally { if (app) await app.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
