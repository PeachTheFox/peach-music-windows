const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Library } = require('../src/library.cjs');
const { wave } = require('./fixtures.cjs');

async function main() {
  const output = path.resolve('test-output');
  await fs.mkdir(output, { recursive: true });
  const root = await fs.mkdtemp(path.join(output, 'playlist-search-'));
  const library = await new Library(root).init();
  const titles = ['Before', 'Needle', 'After', 'Outside playlist'];
  for (const [index, title] of titles.entries()) {
    const file = path.join(root, title + '.wav');
    await fs.writeFile(file, wave(15, 220 + index * 40));
    await library.importFiles([file]);
  }
  const ids = titles.map(title => library.state.tracks.find(track => track.title === title).id);
  await library.mutate({ type: 'playlist.add', id: 'favorites', trackIds: ids.slice(0, 3) });
  await library.mutate({ type: 'playlist.sort', id: 'favorites', sort: 'manual' });

  const executablePath = process.env.PEACH_TEST_EXECUTABLE;
  const env = { ...process.env, PEACH_DATA_DIR: root };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args: [...(executablePath ? [] : [path.resolve('.')]), '--mute-audio', '--disable-gpu', '--no-sandbox'],
    timeout: 45000, env
  });
  try {
    const page = await app.firstWindow({ timeout: 15000 });
    page.setDefaultTimeout(10000);
    await page.locator('.tree-link[data-id="favorites"]').click();
    await page.locator('#search').fill('Needle');
    assert.equal(await page.locator('.track-row').count(), 1);
    await page.locator('.track-title').click();
    await page.locator('#player [data-action="queue-toggle"]').click();
    assert.deepEqual(await page.locator('.queue-main strong').allTextContents(), titles.slice(0, 3));
    assert.equal(await page.locator('.queue-track.current strong').textContent(), 'Needle');
    await page.locator('#queue-panel [data-action="queue-toggle"]').click();
    await page.locator('.track-row .track-artist').dblclick();
    await page.locator('#player [data-action="queue-toggle"]').click();
    assert.deepEqual(await page.locator('.queue-main strong').allTextContents(), titles.slice(0, 3));
    assert.equal(await page.locator('.queue-track.current strong').textContent(), 'Needle');
    await page.locator('#queue-panel [data-action="queue-toggle"]').click();
    await page.locator('[data-view="tracks"]').click();
    await page.locator('#search').fill('Outside playlist');
    await page.locator('.track-title').click();
    await page.locator('#player [data-action="queue-toggle"]').click();
    assert.deepEqual(await page.locator('.queue-main strong').allTextContents(), ['Outside playlist']);
    console.log('PASS playlist search queues the full ordered playlist from the selected track. Tracks search still queues its matches.');
  } finally {
    await app.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
