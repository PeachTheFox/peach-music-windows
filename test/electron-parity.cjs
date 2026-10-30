const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Library, fingerprint } = require('../src/library.cjs');
const { wave } = require('./fixtures.cjs');

async function main() {
  const output = path.resolve('test-output/v0.4.0'); await fs.mkdir(output, { recursive: true });
  const root = await fs.mkdtemp(path.join(output, 'parity-'));
  const seed = await new Library(root).init(), files = [];
  for (let i = 0; i < 4; i++) { const file = path.join(root, `Track ${i + 1}.wav`); await fs.writeFile(file, wave(90, 220 + i * 60)); files.push(file); }
  await seed.importFiles(files);
  const ids = seed.state.tracks.map(t => t.id), cover = await seed.storeCover(await fs.readFile('assets/icon.png'), 'png');
  await seed.mutate({ type: 'playlist.create', name: 'Evenings' }); const list = seed.state.playlists[1].id;
  await seed.mutate({ type: 'cover.set', entity: 'playlist', id: list, cover });
  await seed.mutate({ type: 'playlist.add', id: list, trackIds: [ids[0]] });
  let app, page; const errors = [];
  const launch = async () => {
    const env = { ...process.env, PEACH_DATA_DIR: root }; delete env.ELECTRON_RUN_AS_NODE;
    const executablePath = process.env.PEACH_TEST_EXECUTABLE;
    app = await electron.launch({ ...(executablePath ? { executablePath } : {}), args: [...(executablePath ? [] : [path.resolve('.')]), '--mute-audio'], env });
    app.process().stderr.on('data', data => { if (/Error|Exception/.test(String(data))) console.error(String(data)); });
    page = await app.firstWindow({ timeout: 20000 }); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(e.message));
    await page.waitForSelector('.track-row');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 900));
  };
  const audio = () => page.locator('audio').evaluate(el => ({ src: el.src, time: el.currentTime, paused: el.paused }));
  const pause = async () => { if (!(await audio()).paused) await page.locator('#player [data-action="toggle"]').click(); };
  const queue = () => page.locator('.queue-main strong').allTextContents();
  const current = () => page.locator('.queue-track.current').getAttribute('data-queue-index').then(Number);
  const choice = id => page.locator(`[data-choice="${id}"]`);
  const toggleChoice = async (id, expected) => { await choice(id).click(); await page.waitForSelector(`[data-choice="${id}"][aria-checked="${expected}"]:not([disabled])`); };
  const close = () => page.locator('#modal .dialog-close').click();
  const menu = async (id, action) => { await page.locator(`[data-track="${id}"] [data-action="track-options"]`).click(); await page.locator(`#modal [data-action="${action}"]`).click(); };
  const dragLastFirst = async () => {
    const a = await page.locator('.queue-reorder-handle').last().boundingBox(), b = await page.locator('.queue-track').first().boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, b.y + b.height / 4, { steps: 20 });
    await page.waitForSelector('.reorder-gap'); await page.screenshot({ path: path.join(output, '040-shuffled-drag.png') });
    await page.mouse.up(); await page.waitForSelector('.reorder-preview', { state: 'detached' });
  };
  try {
    await launch();
    console.log('Launched parity fixture');
    await page.locator(`[data-track="${ids[0]}"] [data-action="add-track"]`).click();
    assert.equal(await choice(list).getAttribute('aria-checked'), 'true');
    assert.equal(await choice(list).locator('.membership-check').count(), 1);
    assert.equal(await choice(list).locator('img').getAttribute('src'), `peach://cover/${cover}`);
    const artBox = await choice(list).locator('.choice-cover').boundingBox(), checkBox = await choice(list).locator('.membership-check').boundingBox();
    assert.ok(checkBox.x < artBox.x + artBox.width && checkBox.y < artBox.y + artBox.height, 'Membership check overlaps the playlist cover');
    await toggleChoice(list, false); await toggleChoice(list, true);
    await toggleChoice('favorites', true);
    assert.ok(await page.locator(`[data-track="${ids[0]}"] [data-action="favorite"]`).evaluate(el => el.classList.contains('liked')));
    await page.screenshot({ path: path.join(output, '040-membership.png') });
    await toggleChoice('favorites', false); await close();
    await page.locator(`[data-select="${ids[0]}"]`).check(); await page.locator(`[data-select="${ids[1]}"]`).check();
    await page.locator('[data-action="add-selected"]').click(); assert.equal(await choice(list).getAttribute('aria-checked'), 'mixed');
    await toggleChoice(list, true); await toggleChoice(list, false); await close();
    await page.locator('[data-action="clear-selection"]').click();
    // Library and queue covers indicate play/pause, including the exact duplicate occurrence.
    await page.locator(`[data-track="${ids[0]}"] .track-art-play`).click();
    await page.waitForFunction(() => !document.querySelector('audio').paused); await pause();
    await menu(ids[0], 'queue-add');
    await page.locator('#player [data-action="queue-toggle"]').click();
    const natural = await queue(); assert.equal(natural.length, 5);
    await page.locator('.queue-main').last().click();
    await page.waitForFunction(() => !document.querySelector('audio').paused); await pause();
    await page.waitForFunction(() => document.querySelector('audio').readyState >= 2 && !document.querySelector('audio').seeking && document.querySelector('audio').paused);
    await page.evaluate(() => { const el = document.querySelector('#seek'); el.value = '12'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => !document.querySelector('audio').seeking && document.querySelector('audio').currentTime >= 12);
    const beforeAudio = await audio();
    await page.locator('#player [data-action="shuffle"]').click();
    await page.waitForSelector('#player [data-action="shuffle"].enabled');
    assert.equal(await current(), 0); assert.deepEqual(await audio(), beforeAudio);
    const shuffled = await queue();
    await dragLastFirst(); assert.deepEqual(await queue(), [shuffled.at(-1), ...shuffled.slice(0, -1)]);
    assert.equal(await current(), 1); assert.deepEqual(await audio(), beforeAudio);
    await page.locator('#player [data-action="shuffle"]').click();
    await page.waitForSelector('#player [data-action="shuffle"]:not(.enabled)');
    assert.deepEqual(await queue(), natural); assert.equal(await current(), 4); assert.deepEqual(await audio(), beforeAudio);
    await page.locator('#player [data-action="shuffle"]').click(); await page.waitForSelector('#player [data-action="shuffle"].enabled');
    assert.equal(await page.locator('.queue-track .equalizer').count(), 1);
    assert.equal(await page.locator('.queue-track.current .equalizer.paused').count(), 1);
    await page.locator('#player [data-action="toggle"]').click();
    await page.waitForSelector('.queue-track.current .equalizer:not(.paused)');
    assert.equal(await page.locator(`.track-row[data-track="${ids[0]}"] .equalizer:not(.paused)`).count(), 1);
    const playingOrder = await queue();
    await page.locator('#player [data-action="next"]').click(); assert.equal(await current(), 1);
    assert.equal(await page.locator('.player-title').textContent(), playingOrder[1]); await pause();
    // Play next and append remain literal in shuffled order.
    await page.locator('#queue-panel [data-action="queue-toggle"]').click();
    await menu(ids[2], 'queue-next'); await menu(ids[3], 'queue-add');
    await page.locator('#player [data-action="queue-toggle"]').click();
    let ordered = await queue(); assert.equal(ordered[(await current()) + 1], 'Track 3'); assert.equal(ordered.at(-1), 'Track 4');
    await page.locator('#player [data-action="next"]').click(); assert.equal(await page.locator('.player-title').textContent(), 'Track 3'); await pause();
    // Clicking a row plays that occurrence; repeat-one does not alter displayed order.
    await page.locator('.queue-main').last().click(); await pause(); assert.equal(await current(), ordered.length - 1);
    await page.locator('#player [data-action="repeat"]').click();
    await page.waitForSelector('#player [data-action="repeat"][aria-label="Repeat: all"]');
    await page.locator('#player [data-action="next"]').click(); assert.equal(await current(), 0); await pause();
    await page.locator('#player [data-action="repeat"]').click(); await page.waitForSelector('#player [data-action="repeat"][aria-label="Repeat: one"]'); assert.deepEqual(await queue(), ordered);
    await page.locator('.queue-track [data-action="queue-remove"]').last().click(); assert.deepEqual(await queue(), ordered.slice(0, -1));
    await page.evaluate(() => { const el = document.querySelector('#seek'); el.value = '15'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => !document.querySelector('audio').seeking && document.querySelector('audio').currentTime >= 15);
    ordered = await queue(); const savedIndex = await current(), savedAudio = await audio();
    await app.close(); app = null; await launch();
    await page.waitForFunction(() => document.querySelector('audio').currentTime >= 15);
    await page.locator('#player [data-action="queue-toggle"]').click();
    assert.deepEqual(await queue(), ordered); assert.equal(await current(), savedIndex); assert.equal((await audio()).src, savedAudio.src); assert.equal((await audio()).paused, true);
    await page.screenshot({ path: path.join(output, '040-restored-shuffle.png') });
    await page.locator('#queue-panel [data-action="queue-toggle"]').click();
    // Reduced motion disables the newly added transitions and equalizer animation.
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.locator('[data-view="playlists"]').click();
    assert.equal(await page.locator('#content').evaluate(el => el.getAnimations().length), 0);
    await page.locator('[data-view="tracks"]').click();
    assert.equal(await page.locator('.equalizer i').first().evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Cancel is non-destructive; confirmation deletes all portable copies but not import sources.
    const victim = ids[1], duplicate = path.join(root, 'Music', 'duplicate.wav');
    await fs.copyFile(files[1], duplicate); await page.evaluate(() => window.peach.scan());
    await page.locator(`[data-track="${victim}"] .track-art-play`).click(); await pause();
    await menu(victim, 'remove-track'); await page.waitForSelector('#confirm-action'); assert.match(await page.locator('#modal').textContent(), /2 audio files/);
    await page.screenshot({ path: path.join(output, '040-delete-confirmation.png') }); await close();
    assert.ok(await fs.stat(duplicate));
    await menu(victim, 'remove-track'); await page.locator('#confirm-action').click();
    await page.waitForSelector(`.track-row[data-track="${victim}"]`, { state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('#modal').open);
    await assert.rejects(fs.stat(duplicate), { code: 'ENOENT' }); assert.equal(await fingerprint(files[1]), victim);
    await page.evaluate(() => window.peach.scan());
    assert.equal((await page.evaluate(() => window.peach.getLibrary())).tracks.some(t => t.id === victim), false);
    await page.locator('#player [data-action="queue-toggle"]').click(); assert.equal((await queue()).includes('Track 2'), false);
    assert.equal((await audio()).paused, true);
    assert.deepEqual(errors, []);
    console.log('PASS 0.4 parity: membership covers/checks/add/remove/mixed/Favorites; shuffle ordering/toggling/duplicates/drag/Play next/append/click/remove/repeat/restart; playing and paused cover indicators; reduced motion; confirmed current-track deletion/cancel/rescan/source preservation.');
    console.log(`Test data: ${root}`);
  } catch (error) { if (page) { await page.screenshot({ path: path.join(output, '040-failure.png') }); console.error(await page.locator('#toast').textContent(), await audio(), await page.locator('#seek').evaluate(el => el.outerHTML)); } throw error; }
  finally { if (app) await app.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
