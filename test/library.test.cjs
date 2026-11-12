const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { Library, fingerprint, validateLibrary } = require('../src/library.cjs');
const { makeTracks } = require('./fixtures.cjs');

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'peach-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const source = await new Library(path.join(dir, 'source')).init();
  const files = await makeTracks(path.join(dir, 'incoming'));
  await source.importFiles(files);
  return { dir, source, files };
}

test('imports copies, detects duplicate content, reads durations, and persists edits without modifying source audio', async t => {
  const { source, files, dir } = await fixture(t);
  const before = await fingerprint(files[0]);
  const renamed = path.join(dir, 'renamed.wav'); await fs.copyFile(files[0], renamed);
  await source.importFiles([renamed]);
  assert.equal(source.state.tracks.length, 3);
  assert.equal(source.state.tracks[0].duration, 3);
  await source.mutate({ type: 'track.edit', id: before, title: 'Peach sunset', artist: 'A & B', album: 'First collection' });
  assert.equal(await fingerprint(files[0]), before);
  const reopened = await new Library(source.root).init();
  assert.equal(reopened.state.tracks[0].title, 'Peach sunset');
  assert.equal(reopened.snapshot().tracks[0].available, true);
});

test('PC → second device → PC round trip preserves covers, edits, favorites, folders and order; missing files reconnect', async t => {
  const { source, files, dir } = await fixture(t);
  const [a,b,c] = source.state.tracks.map(t => t.id);
  await source.mutate({ type: 'folder.create', name: 'Evenings' });
  const folderId = source.state.folders[0].id;
  await source.mutate({ type: 'playlist.create', name: 'Sunset drive', folderId });
  const p = source.state.playlists.at(-1).id;
  await source.mutate({ type: 'playlist.add', id: p, trackIds: [a,b,c] });
  await source.mutate({ type: 'playlist.reorderTracks', id: p, trackIds: [c,a,b] });
  await source.mutate({ type: 'playlist.move', id: p, folderId, beforeId: 'favorites' });
  await source.mutate({ type: 'favorite', id: b });
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [a] });
  await source.mutate({ type: 'track.edit', id: a, title: 'Custom title', artist: 'Custom artist', album: 'Custom album' });
  const cover = await source.storeCover(await fs.readFile(path.join(__dirname, '../assets/icon.png')), 'png');
  await source.mutate({ type: 'cover.set', entity: 'track', id: a, cover });
  await source.mutate({ type: 'cover.set', entity: 'playlist', id: p, cover });
  const backup = path.join(dir, 'export.peachbackup'); await source.exportBackup(backup);
  const zip = new AdmZip(backup);
  assert.equal(zip.getEntries().length, 2);
  assert.ok(!zip.readAsText('manifest.json').includes(source.root));
  const destination = await new Library(path.join(dir, 'destination')).init();
  const renamed = path.join(dir, 'different-name.wav'); await fs.copyFile(files[0], renamed);
  await destination.importFiles([renamed, files[1]]);
  await destination.mutate({ type: 'playlist.create', name: 'Previous local playlist' });
  const preview = await destination.previewBackup(backup);
  assert.deepEqual(preview.missing.map(t => t.id), [c]);
  const restored = await destination.restoreBackup(preview.token, true);
  assert.ok(restored.safetyPath);
  assert.ok((await fs.stat(restored.safetyPath)).size > 0);
  const safety = JSON.parse(new AdmZip(restored.safetyPath).readAsText('manifest.json'));
  assert.ok(safety.library.playlists.some(p => p.name === 'Previous local playlist'));
  assert.deepEqual(destination.state, source.state);
  assert.equal(destination.snapshot().tracks.find(t => t.id === c).available, false);
  assert.deepEqual(await fs.readFile(path.join(destination.root, 'Data/artwork', cover)), await fs.readFile(path.join(source.root, 'Data/artwork', cover)));
  await destination.importFiles([files[2]]);
  assert.equal(destination.snapshot().tracks.find(t => t.id === c).available, true);
  assert.deepEqual(destination.state.playlists.find(x => x.id === p).trackIds, [c,a,b]);
  await destination.mutate({ type: 'track.edit', id: b, title: 'Edited on second device' });
  const returnFile = path.join(dir, 'return.peachbackup'); await destination.exportBackup(returnFile);
  const returnPreview = await source.previewBackup(returnFile);
  assert.equal(returnPreview.missing.length, 0);
  await source.restoreBackup(returnPreview.token, false);
  assert.deepEqual(source.state, destination.state);
});

test('ignore missing restores only files present at confirmation and prunes playlist membership', async t => {
  const { source, files, dir } = await fixture(t);
  const [a, b, c] = source.state.tracks.map(track => track.id);
  await source.mutate({ type: 'playlist.create', name: 'Restore order' });
  const playlistId = source.state.playlists.at(-1).id;
  await source.mutate({ type: 'playlist.add', id: playlistId, trackIds: [a, b, c] });
  await source.mutate({ type: 'playlist.reorderTracks', id: playlistId, trackIds: [c, b, a] });
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [a, b] });
  const backup = path.join(dir, 'filter.peachbackup');
  await source.exportBackup(backup);

  const destination = await new Library(path.join(dir, 'destination')).init();
  await destination.importFiles([files[0], files[1]]);
  const preview = await destination.previewBackup(backup);
  assert.deepEqual(preview.missing.map(track => track.id), [c]);
  await fs.unlink(destination.fileFor(b));
  await fs.copyFile(files[2], path.join(destination.root, 'Music', 'renamed.wav'));
  const restored = await destination.restoreBackup(preview.token, true, true);

  assert.equal(restored.ignored, 1);
  assert.deepEqual(restored.library.tracks.map(track => [track.id, track.available]), [[a, true], [c, true]]);
  const playlist = restored.library.playlists.find(item => item.id === playlistId);
  assert.deepEqual(playlist.trackIds, [c, a]);
  assert.deepEqual(Object.keys(playlist.trackAddedAt).sort(), [a, c].sort());
  assert.deepEqual(restored.library.playlists.find(item => item.id === 'favorites').trackIds, [a]);
  const safety = JSON.parse(new AdmZip(restored.safetyPath).readAsText('manifest.json'));
  assert.deepEqual(safety.library.tracks.map(track => track.id), [a, b]);
  await fs.copyFile(files[1], path.join(destination.root, 'Music', 'returned.wav'));
  await destination.scan();
  assert.ok(destination.state.tracks.some(track => track.id === b));
  assert.ok(destination.state.playlists.every(item => !item.trackIds.includes(b)));
});

test('restore replaces organization without deleting audio or re-adding excluded known files on scan', async t => {
  const { source, dir } = await fixture(t);
  const backup = path.join(dir, 'subset.peachbackup'), removed = source.state.tracks[2].id;
  await source.mutate({ type: 'track.remove', id: removed });
  await source.exportBackup(backup);
  const audioPath = source.fileFor(removed);
  await source.importFiles([audioPath]); assert.equal(source.state.tracks.length, 3);
  const preview = await source.previewBackup(backup); await source.restoreBackup(preview.token, true);
  await source.scan(); assert.equal(source.state.tracks.length, 2);
  assert.ok((await fs.stat(audioPath)).size > 0);
});

test('missing file detection and folder sidecar artwork work', async t => {
  const { source } = await fixture(t);
  const item = source.state.tracks[0];
  await fs.copyFile(path.join(__dirname, '../assets/icon.png'), path.join(source.root, 'Covers', 'Track 1.png'));
  await source.scan(); assert.ok(source.state.tracks[0].cover);
  await fs.unlink(source.fileFor(item.id));
  await source.scan(); assert.equal(source.snapshot().tracks[0].available, false);
  assert.equal(source.state.tracks.length, 3);
});

test('rejects malformed backups and leaves the current library intact', async t => {
  const { source, dir } = await fixture(t);
  const original = structuredClone(source.state);
  const cases = [
    zip => zip.addFile('manifest.json', Buffer.from('{broken')),
    zip => zip.addFile('manifest.json', Buffer.from(JSON.stringify({ format: 'other', version: 1 }))),
    zip => { const lib = structuredClone(original); lib.playlists[0].trackIds = ['not-a-real-track']; zip.addFile('manifest.json', Buffer.from(JSON.stringify({ format: 'peach-music-backup', version: 1, fingerprint: 'sha256-file', library: lib }))); },
    zip => { const lib = structuredClone(original); lib.tracks[0].cover = 'a'.repeat(64) + '.png'; zip.addFile('manifest.json', Buffer.from(JSON.stringify({ format: 'peach-music-backup', version: 1, fingerprint: 'sha256-file', library: lib }))); },
    zip => zip.addFile('unexpected.exe', Buffer.from('no'))
  ];
  for (let i = 0; i < cases.length; i++) {
    const zip = new AdmZip(); cases[i](zip); const file = path.join(dir, `invalid-${i}.peachbackup`); zip.writeZip(file);
    await assert.rejects(source.previewBackup(file));
    assert.deepEqual(source.state, original);
  }
  await assert.rejects(source.restoreBackup('invalid-token'));
});

test('invalid reorders and Favorites deletion are rejected without data loss', async t => {
  const { source } = await fixture(t);
  const ids = source.state.tracks.map(t => t.id);
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: ids });
  await assert.rejects(source.mutate({ type: 'playlist.reorderTracks', id: 'favorites', trackIds: [ids[0],ids[0],ids[2]] }));
  assert.deepEqual(source.state.playlists[0].trackIds, ids);
  await assert.rejects(source.mutate({ type: 'playlist.delete', id: 'favorites' }));
  assert.throws(() => validateLibrary({ ...source.state, schemaVersion: 2 }));
});

test('new playlist additions and likes prepend without moving duplicates; sort and manual order survive backup', async t => {
  const { source, dir } = await fixture(t);
  const [a, b, c] = source.state.tracks.map(t => t.id);
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [a] });
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [b, c, a, b] });
  assert.deepEqual(source.state.playlists[0].trackIds, [b, c, a]);
  await source.mutate({ type: 'favorite', id: a });
  await source.mutate({ type: 'favorite', id: a });
  assert.deepEqual(source.state.playlists[0].trackIds, [a, b, c]);
  await source.mutate({ type: 'playlist.reorderTracks', id: 'favorites', trackIds: [c, a, b] });
  await source.mutate({ type: 'playlist.sort', id: 'favorites', sort: 'artist' });
  assert.deepEqual(source.state.playlists[0].trackIds, [c, a, b]);
  assert.ok(source.state.playlists[0].trackAddedAt[a] > 0);
  const file = path.join(dir, 'sort.peachbackup');
  await source.exportBackup(file);
  const destination = await new Library(path.join(dir, 'other')).init();
  const preview = await destination.previewBackup(file);
  await destination.restoreBackup(preview.token, false);
  assert.deepEqual(destination.state.playlists, source.state.playlists);
  const reopened = await new Library(destination.root).init();
  assert.equal(reopened.state.playlists[0].sort, 'artist');
  assert.deepEqual(reopened.state.playlists[0].trackIds, [c, a, b]);
});

test('v0.1 libraries migrate without changing track order or losing metadata', async t => {
  const { source } = await fixture(t);
  const ids = source.state.tracks.map(t => t.id);
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: ids });
  const old = structuredClone(source.state);
  old.playlists.forEach(p => { delete p.sort; delete p.trackAddedAt; });
  await fs.writeFile(source.dataFile, JSON.stringify(old));
  const migrated = await new Library(source.root).init();
  assert.deepEqual(migrated.state.tracks, old.tracks);
  assert.deepEqual(migrated.state.playlists[0].trackIds, ids);
  assert.equal(migrated.state.playlists[0].sort, 'manual');
  assert.deepEqual(Object.values(migrated.state.playlists[0].trackAddedAt), [0, 0, 0]);
});

test('folder-only artwork survives export, restore and re-export; invalid folder covers are rejected', async t => {
  const { source, dir } = await fixture(t);
  await source.mutate({ type: 'folder.create', name: 'Covered folder' });
  const folderId = source.state.folders[0].id;
  const image = await fs.readFile(path.join(__dirname, '../assets/icon.png'));
  const cover = await source.storeCover(image, 'png');
  await source.mutate({ type: 'cover.set', entity: 'folder', id: folderId, cover });
  const file = path.join(dir, 'folder.peachbackup'); await source.exportBackup(file);
  const zip = new AdmZip(file); assert.deepEqual(zip.readFile(`artwork/${cover}`), image);
  const destination = await new Library(path.join(dir, 'folder-destination')).init();
  const preview = await destination.previewBackup(file); await destination.restoreBackup(preview.token, false);
  assert.deepEqual(destination.state.folders, source.state.folders);
  const again = path.join(dir, 'folder-again.peachbackup'); await destination.exportBackup(again);
  assert.deepEqual(new AdmZip(again).readFile(`artwork/${cover}`), image);
  const legacy = structuredClone(source.state); delete legacy.folders[0].cover;
  assert.equal(validateLibrary(legacy).folders[0].cover, null);
  const bad = structuredClone(source.state); bad.folders[0].cover = '../bad.png';
  assert.throws(() => validateLibrary(bad));
  const before = structuredClone(destination.state);
  zip.deleteFile(`artwork/${cover}`); const missing = path.join(dir, 'folder-missing.peachbackup'); zip.writeZip(missing);
  await assert.rejects(destination.previewBackup(missing)); assert.deepEqual(destination.state, before);
  await fs.writeFile(path.join(source.root, 'Data/artwork', cover), 'damaged');
  await assert.rejects(source.exportBackup(path.join(dir, 'damaged.peachbackup')));
});

test('collection reordering preserves hidden playlists and folder membership, and rejects invalid identities', async t => {
  const { source } = await fixture(t);
  for (const name of ['One', 'Two', 'Three']) await source.mutate({ type: 'folder.create', name });
  const [one, two, three] = source.state.folders;
  await source.mutate({ type: 'collection.reorder', collection: 'folders', ids: [three.id, one.id, two.id] });
  assert.deepEqual(source.state.folders.map(f => f.name), ['Three', 'One', 'Two']);
  for (const [name, folderId] of [['A', one.id], ['B', two.id], ['C', one.id]]) await source.mutate({ type: 'playlist.create', name, folderId });
  const [fav, a, b, c] = source.state.playlists;
  await source.mutate({ type: 'collection.reorder', collection: 'playlists', ids: [c.id, a.id] });
  assert.deepEqual(source.state.playlists.map(p => p.id), [fav.id, c.id, b.id, a.id]);
  assert.equal(source.state.playlists[1].folderId, one.id);
  const before = structuredClone(source.state);
  for (const ids of [[a.id, a.id], [a.id, 'missing']]) await assert.rejects(source.mutate({ type: 'collection.reorder', collection: 'playlists', ids }));
  assert.deepEqual(source.state, before);
});

test('confirmed deletion removes every portable copy, memberships and index, and does not reappear on scan', async t => {
  const { source, files } = await fixture(t);
  const id = source.state.tracks[0].id, original = await fingerprint(files[0]);
  const copy = path.join(source.root, 'Music', 'extra.wav'); await fs.copyFile(source.fileFor(id), copy); await source.scan();
  await source.mutate({ type: 'playlist.add', id: 'favorites', trackIds: [id] });
  const plan = await source.previewDeleteTrack(id); assert.equal(plan.files.length, 2);
  assert.ok(await fs.stat(source.fileFor(id)), 'Preview alone does not delete');
  await assert.rejects(source.deleteTrack('wrong-token'));
  assert.deepEqual(await source.deleteTrack(plan.token), { deleted: 2 });
  assert.equal(await fingerprint(files[0]), original);
  for (const relative of plan.files) await assert.rejects(fs.stat(path.join(source.root, relative)), { code: 'ENOENT' });
  await source.scan(); assert.equal(source.state.tracks.some(t => t.id === id), false);
  assert.equal(source.state.playlists[0].trackIds.includes(id), false);
  assert.equal(Object.values(source.index).some(f => f.id === id), false);
});
test('deletion preflight refuses changed audio and changed file sets without removing metadata', async t => {
  const { source, files } = await fixture(t);
  const id = source.state.tracks[0].id, audio = source.fileFor(id), before = structuredClone(source.state);
  const plan = await source.previewDeleteTrack(id);
  await fs.writeFile(audio, 'different bytes');
  await assert.rejects(source.deleteTrack(plan.token), /changed/); assert.deepEqual(source.state, before);
  assert.equal(await fs.readFile(audio, 'utf8'), 'different bytes');
  await fs.copyFile(files[0], audio);
  const second = await source.previewDeleteTrack(id);
  await fs.copyFile(audio, path.join(source.root, 'Music', 'new-copy.wav')); await source.scan();
  await assert.rejects(source.deleteTrack(second.token), /changed/); assert.ok(await fs.stat(audio));
});
test('deletion failures retain the library entry and remaining copies; retry succeeds', async t => {
  const { source } = await fixture(t); const id = source.state.tracks[0].id;
  await fs.copyFile(source.fileFor(id), path.join(source.root, 'Music', 'z-copy.wav')); await source.scan();
  const plan = await source.previewDeleteTrack(id), unlink = fs.unlink;
  let count = 0;
  fs.unlink = async file => { if (++count === 2) throw Object.assign(new Error('Access denied in test'), { code: 'EACCES' }); return unlink(file); };
  try { await assert.rejects(source.deleteTrack(plan.token), /1 of 2 deleted/); } finally { fs.unlink = unlink; }
  assert.ok(source.state.tracks.some(t => t.id === id)); assert.equal(source.snapshot().tracks.find(t => t.id === id).available, true);
  const retry = await source.previewDeleteTrack(id); assert.equal(retry.files.length, 1); await source.deleteTrack(retry.token);
  assert.equal(source.state.tracks.some(t => t.id === id), false);
});
test('missing audio can be removed and outside-Music index entries cannot be deleted', async t => {
  const { source, files } = await fixture(t); const id = source.state.tracks[0].id;
  source.index[path.relative(source.root, files[0])] = { id, available: true };
  await assert.rejects(source.previewDeleteTrack(id), /outside/); assert.ok(await fs.stat(files[0]));
  delete source.index[path.relative(source.root, files[0])];
  await fs.unlink(source.fileFor(id));
  const plan = await source.previewDeleteTrack(id); assert.equal(plan.files.length, 0); await source.deleteTrack(plan.token);
  assert.equal(source.state.tracks.some(t => t.id === id), false);
});
