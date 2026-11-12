const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');

const AUDIO = new Set(['.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.opus']);
const HASH = /^[a-f0-9]{64}$/;
const COVER = /^[a-f0-9]{64}\.(png|jpg|webp)$/;
const fresh = () => ({ schemaVersion: 1, tracks: [], playlists: [{ id: 'favorites', name: 'Favorites', folderId: null, cover: null, trackIds: [] }], folders: [], settings: { volume: 0.75, shuffle: false, repeat: 'off' } });
const clone = value => structuredClone(value);
const exists = async p => fs.access(p).then(() => true, () => false);
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function fingerprint(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
function cleanText(value, max = 1000) {
  if (typeof value !== 'string' || value.length > max) throw new Error('Invalid or excessively long text.');
  return value.trim();
}
function validateLibrary(input) {
  if (!input || input.schemaVersion !== 1) throw new Error('This library uses an unsupported format version.');
  for (const key of ['tracks', 'playlists', 'folders']) {
    if (!Array.isArray(input[key]) || input[key].length > 100000) throw new Error(`Invalid ${key} collection.`);
  }
  const ids = new Set();
  const tracks = input.tracks.map(t => {
    if (!t || !HASH.test(t.id) || ids.has(t.id)) throw new Error('Invalid or duplicate track identity.');
    ids.add(t.id);
    if (t.cover != null && !COVER.test(t.cover)) throw new Error('Invalid track cover.');
    if (!Number.isFinite(t.addedAt) || !Number.isFinite(t.duration) || t.duration < 0) throw new Error('Invalid track timing.');
    return { id: t.id, title: cleanText(t.title), artist: cleanText(t.artist), album: cleanText(t.album), filename: cleanText(t.filename), duration: t.duration, addedAt: t.addedAt, cover: t.cover || null };
  });
  const folderIds = new Set();
  const folders = input.folders.map(f => {
    if (!f || typeof f.id !== 'string' || !/^[\w-]{1,100}$/.test(f.id) || folderIds.has(f.id)) throw new Error('Invalid playlist folder.');
    folderIds.add(f.id);
    if (f.cover != null && !COVER.test(f.cover)) throw new Error('Invalid folder cover.');
    return { id: f.id, name: cleanText(f.name, 200) || 'Untitled folder', cover: f.cover || null };
  });
  const playlistIds = new Set();
  const playlists = input.playlists.map(p => {
    if (!p || typeof p.id !== 'string' || !/^[\w-]{1,100}$/.test(p.id) || playlistIds.has(p.id)) throw new Error('Invalid playlist identity.');
    playlistIds.add(p.id);
    if (p.folderId != null && !folderIds.has(p.folderId)) throw new Error('Playlist refers to an unknown folder.');
    if (p.cover != null && !COVER.test(p.cover)) throw new Error('Invalid playlist cover.');
    if (!Array.isArray(p.trackIds) || p.trackIds.length > 100000 || p.trackIds.some(id => !ids.has(id)) || new Set(p.trackIds).size !== p.trackIds.length) throw new Error('Invalid playlist tracks.');
    const trackAddedAt = Object.fromEntries(p.trackIds.map(id => [id, Number.isFinite(p.trackAddedAt?.[id]) && p.trackAddedAt[id] >= 0 ? p.trackAddedAt[id] : 0]));
    const sort = ['manual', 'newest', 'oldest', 'title', 'artist', 'album', 'duration'].includes(p.sort) ? p.sort : 'manual';
    return { id: p.id, name: cleanText(p.name, 200) || 'Untitled playlist', folderId: p.folderId || null, cover: p.cover || null, trackIds: [...p.trackIds], trackAddedAt, sort };
  });
  if (!playlistIds.has('favorites')) throw new Error('The Favorites playlist is missing.');
  const settings = input.settings || {};
  return { schemaVersion: 1, tracks, folders, playlists, settings: { volume: Number.isFinite(settings.volume) ? Math.max(0, Math.min(1, settings.volume)) : 0.75, shuffle: Boolean(settings.shuffle), repeat: ['off', 'all', 'one'].includes(settings.repeat) ? settings.repeat : 'off' } };
}
async function atomicWrite(file, value) {
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  const handle = await fs.open(tmp, 'wx');
  try { await handle.writeFile(JSON.stringify(value, null, 2)); await handle.sync(); } finally { await handle.close(); }
  try { await fs.rename(tmp, file); } catch (err) { await fs.rm(tmp, { force: true }); throw err; }
}
async function walk(root) {
  const files = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...await walk(file));
    else if (entry.isFile()) files.push(file);
  }
  return files;
}

class Library {
  constructor(root) { this.root = root; this.state = fresh(); this.index = {}; this.pendingRestore = null; }
  get dataFile() { return path.join(this.root, 'Data', 'library.json'); }
  async init() {
    for (const dir of ['Music', 'Covers', 'Data', 'Backups', 'Data/artwork']) await fs.mkdir(path.join(this.root, dir), { recursive: true });
    if (await exists(this.dataFile)) {
      try { this.state = validateLibrary(JSON.parse(await fs.readFile(this.dataFile, 'utf8'))); }
      catch { throw new Error('The saved library could not be read. Your files have been preserved. Recover Data/library.previous.json or import a backup after preserving the Data folder.'); }
    } else await this.save();
    try { this.index = JSON.parse(await fs.readFile(path.join(this.root, 'Data', 'files.json'), 'utf8')); } catch { this.index = {}; }
    return this;
  }
  async save() {
    this.state = validateLibrary(this.state);
    if (await exists(this.dataFile)) await fs.copyFile(this.dataFile, path.join(this.root, 'Data', 'library.previous.json'));
    await atomicWrite(path.join(this.root, 'Data', 'files.json'), this.index);
    await atomicWrite(this.dataFile, this.state);
  }
  localPath(relative) {
    const target = path.resolve(this.root, relative);
    const music = path.resolve(this.root, 'Music') + path.sep;
    return target.startsWith(music) ? target : null;
  }
  fileFor(id) {
    const entry = Object.entries(this.index).find(([, f]) => f.id === id && f.available);
    return entry ? this.localPath(entry[0]) : null;
  }
  snapshot() {
    const result = clone(this.state);
    const available = new Set(Object.values(this.index).filter(f => f.available).map(f => f.id));
    result.tracks.forEach(t => { t.available = available.has(t.id); });
    result.root = this.root;
    return result;
  }
  async storeCover(bytes, ext) {
    if (!Buffer.isBuffer(bytes) || bytes.length > 20 * 1024 * 1024) throw new Error('Cover image must be smaller than 20 MB.');
    if (!['png', 'jpg', 'webp'].includes(ext)) throw new Error('Use a PNG, JPEG or WebP cover.');
    const name = `${digest(bytes)}.${ext}`;
    await fs.writeFile(path.join(this.root, 'Data/artwork', name), bytes);
    return name;
  }
  async sidecarCover(file, filename) {
    const base = path.basename(filename, path.extname(filename));
    const localBase = path.basename(file, path.extname(file));
    for (const ext of ['.jpg', '.png', '.jpeg', '.webp']) {
      for (const candidate of [path.join(this.root, 'Covers', base + ext), path.join(path.dirname(file), localBase + ext), path.join(path.dirname(file), 'cover' + ext)]) {
        if (await exists(candidate)) {
          try { return await this.storeCover(await fs.readFile(candidate), ext === '.jpeg' ? 'jpg' : ext.slice(1)); } catch { /* Try another supported cover. */ }
        }
      }
    }
    return null;
  }
  async ingest(file, { copy = false, explicit = false } = {}) {
    const ext = path.extname(file).toLowerCase();
    if (!AUDIO.has(ext)) return { skipped: true };
    const stat = await fs.stat(file);
    if (!stat.isFile()) return { skipped: true };
    const relative = path.relative(this.root, file);
    const old = this.index[relative];
    const id = old && old.size === stat.size && old.mtimeMs === stat.mtimeMs ? old.id : await fingerprint(file);
    let target = file;
    let key = relative;
    if (copy && !this.localPath(relative)) {
      const existing = this.fileFor(id);
      target = existing || path.join(this.root, 'Music', `${id.slice(0, 12)}_${path.basename(file)}`);
      if (!existing) await fs.copyFile(file, target);
      key = path.relative(this.root, target);
    }
    if (!this.localPath(key)) throw new Error('Audio must be stored in the portable Music folder.');
    const targetStat = await fs.stat(target);
    const known = Object.values(this.index).some(f => f.id === id);
    this.index[key] = { id, size: targetStat.size, mtimeMs: targetStat.mtimeMs, available: true };
    let track = this.state.tracks.find(t => t.id === id);
    if (track) {
      if (!track.cover) track.cover = await this.sidecarCover(file, track.filename);
      return { linked: true };
    }
    // A restore may intentionally omit tracks still on disk. Do not re-add known files automatically.
    if (known && !explicit) return { skipped: true };
    let metadata;
    try { metadata = await (await import('music-metadata')).parseFile(file, { duration: true }); } catch { metadata = { common: {}, format: {} }; }
    const common = metadata.common;
    let cover = await this.sidecarCover(file, path.basename(file));
    const picture = common.picture?.[0];
    if (!cover && picture) {
      const imageExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[picture.format];
      if (imageExt) { try { cover = await this.storeCover(Buffer.from(picture.data), imageExt); } catch { /* Audio is still usable. */ } }
    }
    track = { id, title: common.title || path.basename(file, ext), artist: common.artist || '', album: common.album || '', filename: path.basename(file), duration: Number.isFinite(metadata.format.duration) ? metadata.format.duration : 0, addedAt: Date.now(), cover };
    this.state.tracks.push(track);
    return { added: true };
  }
  async scan(progress = () => {}) {
    const files = (await walk(path.join(this.root, 'Music'))).filter(f => AUDIO.has(path.extname(f).toLowerCase()));
    Object.values(this.index).forEach(f => { f.available = false; });
    const report = { added: 0, linked: 0, skipped: 0, errors: [] };
    for (let i = 0; i < files.length; i++) {
      progress({ current: i + 1, total: files.length, name: path.basename(files[i]) });
      try { const r = await this.ingest(files[i]); for (const k of ['added', 'linked', 'skipped']) if (r[k]) report[k]++; }
      catch (e) { report.errors.push(`${path.basename(files[i])}: ${e.message}`); }
    }
    await this.save();
    return report;
  }
  async importFiles(paths, progress = () => {}) {
    const files = [];
    for (const source of paths) {
      const stat = await fs.stat(source);
      if (stat.isDirectory()) files.push(...(await walk(source)).filter(f => AUDIO.has(path.extname(f).toLowerCase())));
      else files.push(source);
    }
    const report = { added: 0, linked: 0, skipped: 0, errors: [] };
    for (let i = 0; i < files.length; i++) {
      progress({ current: i + 1, total: files.length, name: path.basename(files[i]) });
      try { const r = await this.ingest(files[i], { copy: true, explicit: true }); for (const k of ['added', 'linked', 'skipped']) if (r[k]) report[k]++; }
      catch (e) { report.errors.push(`${path.basename(files[i])}: ${e.message}`); }
    }
    await this.save();
    return report;
  }
  async deletionFiles(id) {
    if (!this.state.tracks.some(t => t.id === id)) throw new Error('Track not found.');
    const music = await fs.realpath(path.join(this.root, 'Music'));
    const files = [];
    for (const [relative, entry] of Object.entries(this.index)) {
      if (entry.id !== id) continue;
      const file = this.localPath(relative);
      if (!file) throw new Error('An audio location is outside the Music folder. Nothing was deleted.');
      let resolved;
      try { resolved = await fs.realpath(file); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      const within = path.relative(music, resolved);
      if (!within || within.startsWith('..' + path.sep) || path.isAbsolute(within) || within === '..' || (await fs.lstat(file)).isSymbolicLink()) throw new Error('An audio location points outside its normal Music folder. Nothing was deleted.');
      if (!AUDIO.has(path.extname(file).toLowerCase()) || await fingerprint(file) !== id) throw new Error('An audio file has changed. Scan the Music folder before deleting it. Nothing was deleted.');
      files.push(relative);
    }
    return files.sort();
  }
  async previewDeleteTrack(id) {
    const files = await this.deletionFiles(id);
    const token = crypto.randomUUID(); this.pendingDeletion = { token, id, files };
    return { token, files };
  }
  async deleteTrack(token) {
    const plan = this.pendingDeletion;
    if (!plan || plan.token !== token) throw new Error('Choose the track again before deleting it.');
    this.pendingDeletion = null;
    const files = await this.deletionFiles(plan.id);
    if (JSON.stringify(files) !== JSON.stringify(plan.files)) throw new Error('The files changed. Review the deletion again. Nothing was deleted.');
    let deleted = 0;
    try {
      for (const relative of files) {
        await fs.unlink(this.localPath(relative));
        delete this.index[relative]; deleted++;
      }
    } catch (error) {
      // Keep metadata and all remaining copies when the filesystem rejects a deletion.
      await this.save();
      throw new Error(`Could not delete all audio files (${deleted} of ${files.length} deleted). The library entry was kept. ${error.message}`);
    }
    for (const [relative, entry] of Object.entries(this.index)) if (entry.id === plan.id) delete this.index[relative];
    this.state.tracks = this.state.tracks.filter(t => t.id !== plan.id);
    this.state.playlists.forEach(p => { p.trackIds = p.trackIds.filter(id => id !== plan.id); delete p.trackAddedAt[plan.id]; });
    await this.save();
    return { deleted };
  }
  async mutate(action) {
    const before = clone(this.state);
    try {
      const playlist = () => { const p = this.state.playlists.find(p => p.id === action.id); if (!p) throw new Error('Playlist not found.'); return p; };
      const track = () => { const t = this.state.tracks.find(t => t.id === action.id); if (!t) throw new Error('Track not found.'); return t; };
      const folder = () => { const f = this.state.folders.find(f => f.id === action.id); if (!f) throw new Error('Folder not found.'); return f; };
      switch (action.type) {
        case 'track.edit': { const t = track(); for (const field of ['title', 'artist', 'album']) if (field in action) t[field] = cleanText(action[field]); break; }
        case 'track.remove': this.state.tracks = this.state.tracks.filter(t => t.id !== action.id); this.state.playlists.forEach(p => { p.trackIds = p.trackIds.filter(id => id !== action.id); }); break;
        case 'favorite': { const p = this.state.playlists.find(p => p.id === 'favorites'); if (!this.state.tracks.some(t => t.id === action.id)) throw new Error('Track not found.'); if (p.trackIds.includes(action.id)) p.trackIds = p.trackIds.filter(id => id !== action.id); else { p.trackIds.unshift(action.id); p.trackAddedAt = { ...p.trackAddedAt, [action.id]: Date.now() }; } break; }
        case 'playlist.create': this.state.playlists.push({ id: crypto.randomUUID(), name: cleanText(action.name, 200) || 'Untitled playlist', folderId: action.folderId || null, cover: null, trackIds: [] }); break;
        case 'playlist.edit': { const p = playlist(); if ('name' in action) p.name = cleanText(action.name, 200) || 'Untitled playlist'; if ('folderId' in action) p.folderId = action.folderId || null; break; }
        case 'playlist.delete': if (action.id === 'favorites') throw new Error('Favorites cannot be deleted.'); this.state.playlists = this.state.playlists.filter(p => p.id !== action.id); break;
        case 'playlist.add': { const p = playlist(); const ids = new Set(this.state.tracks.map(t => t.id)); const incoming = [...new Set(action.trackIds)].filter(id => ids.has(id) && !p.trackIds.includes(id)); p.trackIds = [...incoming, ...p.trackIds]; p.trackAddedAt = { ...p.trackAddedAt, ...Object.fromEntries(incoming.map(id => [id, Date.now()])) }; break; }
        case 'playlist.sort': { const p = playlist(); if (!['manual', 'newest', 'oldest', 'title', 'artist', 'album', 'duration'].includes(action.sort)) throw new Error('Unknown sort order.'); p.sort = action.sort; break; }
        case 'playlist.remove': { const p = playlist(); p.trackIds = p.trackIds.filter(id => !action.trackIds.includes(id)); break; }
        case 'playlist.reorderTracks': { const p = playlist(); if (p.trackIds.length !== action.trackIds.length || action.trackIds.some(id => !p.trackIds.includes(id))) throw new Error('The playlist changed. Please try again.'); p.trackIds = [...action.trackIds]; p.sort = 'manual'; break; }
        case 'playlist.move': { const p = playlist(); p.folderId = action.folderId || null; this.state.playlists = this.state.playlists.filter(x => x.id !== p.id); const i = this.state.playlists.findIndex(x => x.id === action.beforeId); this.state.playlists.splice(i < 0 ? this.state.playlists.length : i, 0, p); break; }
        case 'folder.create': this.state.folders.push({ id: crypto.randomUUID(), name: cleanText(action.name, 200) || 'Untitled folder', cover: null }); break;
        case 'folder.edit': { const f = this.state.folders.find(f => f.id === action.id); if (!f) throw new Error('Folder not found.'); f.name = cleanText(action.name, 200) || 'Untitled folder'; break; }
        case 'folder.move': { const f = this.state.folders.find(f => f.id === action.id); if (!f) throw new Error('Folder not found.'); this.state.folders = this.state.folders.filter(x => x.id !== f.id); const i = this.state.folders.findIndex(x => x.id === action.beforeId); this.state.folders.splice(i < 0 ? this.state.folders.length : i, 0, f); break; }
        case 'folder.delete': this.state.folders = this.state.folders.filter(f => f.id !== action.id); this.state.playlists.forEach(p => { if (p.folderId === action.id) p.folderId = null; }); break;
        case 'collection.reorder': {
          if (!['playlists', 'folders'].includes(action.collection) || !Array.isArray(action.ids)) throw new Error('Invalid collection order.');
          const entries = this.state[action.collection], byId = new Map(entries.map(e => [e.id, e]));
          const chosen = new Set(action.ids);
          if (chosen.size !== action.ids.length || action.ids.some(id => !byId.has(id))) throw new Error('The collection changed. Please try again.');
          let at = 0;
          this.state[action.collection] = entries.map(e => chosen.has(e.id) ? byId.get(action.ids[at++]) : e);
          break;
        }
        case 'cover.set': {
          if (!['track', 'playlist', 'folder'].includes(action.entity)) throw new Error('Unknown artwork target.');
          const lookup = { track, playlist, folder }[action.entity];
          const entity = lookup();
          if (action.cover !== null && (!COVER.test(action.cover) || !await exists(path.join(this.root, 'Data/artwork', action.cover)))) throw new Error('Cover not found.');
          entity.cover = action.cover; break;
        }
        case 'settings': for (const key of ['volume', 'repeat', 'shuffle']) if (key in action) this.state.settings[key] = action[key]; break;
        default: throw new Error('Unknown library action.');
      }
      await this.save();
    } catch (err) { this.state = before; throw err; }
    return this.snapshot();
  }
  async exportBackup(destination) {
    const zip = new AdmZip();
    const manifest = { format: 'peach-music-backup', version: 1, createdAt: new Date().toISOString(), fingerprint: 'sha256-file', library: validateLibrary(this.state) };
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));
    const names = new Set([...this.state.tracks, ...this.state.playlists, ...this.state.folders].map(t => t.cover).filter(Boolean));
    let total = Buffer.byteLength(JSON.stringify(manifest, null, 2));
    if (total > 64 * 1024 * 1024 || names.size > 100000) throw new Error('Backup contents exceed the supported size.');
    for (const name of names) {
      const bytes = await fs.readFile(path.join(this.root, 'Data/artwork', name));
      if (bytes.length > 20 * 1024 * 1024 || (total += bytes.length) > 512 * 1024 * 1024) throw new Error('Backup contents exceed the supported size.');
      if (digest(bytes) !== name.split('.')[0]) throw new Error('A cover image is damaged.');
      zip.addFile(`artwork/${name}`, bytes);
    }
    const bytes = zip.toBuffer();
    const temp = destination + `.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temp, bytes);
    await fs.rename(temp, destination);
    return { path: destination, tracks: this.state.tracks.length, playlists: this.state.playlists.length };
  }
  async previewBackup(source) {
    if ((await fs.stat(source)).size > 512 * 1024 * 1024) throw new Error('Backup exceeds the 512 MB limit.');
    const zip = new AdmZip(await fs.readFile(source));
    const entries = zip.getEntries();
    const names = new Set();
    let size = 0;
    for (const entry of entries) {
      if (names.has(entry.entryName) || (entry.entryName !== 'manifest.json' && !/^artwork\/[a-f0-9]{64}\.(png|jpg|webp)$/.test(entry.entryName))) throw new Error('The backup contains an unexpected or duplicate file.');
      names.add(entry.entryName);
      size += entry.header.size;
      if (entry.header.size > (entry.entryName === 'manifest.json' ? 64 : 20) * 1024 * 1024 || size > 512 * 1024 * 1024 || entries.length > 100001) throw new Error('Backup contents exceed the supported size.');
    }
    if (!names.has('manifest.json')) throw new Error('The backup manifest is missing.');
    const manifest = JSON.parse(zip.readAsText('manifest.json'));
    if (manifest.format !== 'peach-music-backup' || manifest.version !== 1 || manifest.fingerprint !== 'sha256-file') throw new Error('Unsupported Peach backup format.');
    const library = validateLibrary(manifest.library);
    const covers = new Map();
    for (const name of new Set([...library.tracks, ...library.playlists, ...library.folders].map(t => t.cover).filter(Boolean))) {
      const bytes = zip.readFile(`artwork/${name}`);
      if (!bytes || digest(bytes) !== name.split('.')[0]) throw new Error('A cover image is missing or damaged.');
      covers.set(name, bytes);
    }
    // Recheck local inventory now, so deleted/moved files are correctly reported.
    await this.scan();
    const missing = library.tracks.filter(t => !this.fileFor(t.id)).map(t => ({ id: t.id, title: t.title, artist: t.artist, filename: t.filename }));
    const token = crypto.randomUUID();
    this.pendingRestore = { token, library, covers };
    return { token, createdAt: manifest.createdAt, tracks: library.tracks.length, playlists: library.playlists.length, folders: library.folders.length, missing };
  }
  async restoreBackup(token, safetyBackup = true, ignoreMissing = false) {
    if (!this.pendingRestore || token !== this.pendingRestore.token) throw new Error('Please select the backup again.');
    const { library, covers } = this.pendingRestore;
    let restored = clone(library);
    let index = this.index;
    let ignored = 0;
    if (ignoreMissing) {
      const wanted = new Set(restored.tracks.map(track => track.id));
      const available = new Set();
      index = Object.fromEntries(Object.entries(this.index).map(([file, entry]) => [file, { ...entry, available: false }]));
      for (const file of await walk(path.join(this.root, 'Music'))) {
        if (!AUDIO.has(path.extname(file).toLowerCase())) continue;
        const relative = path.relative(this.root, file);
        const stat = await fs.stat(file);
        const id = await fingerprint(file);
        if (wanted.has(id)) available.add(id);
        if (wanted.has(id) || Object.hasOwn(index, relative)) {
          index[relative] = { id, size: stat.size, mtimeMs: stat.mtimeMs, available: true };
        }
      }
      restored.tracks = restored.tracks.filter(track => available.has(track.id));
      ignored = library.tracks.length - restored.tracks.length;
      for (const [file, entry] of Object.entries(index)) {
        if (wanted.has(entry.id) && !available.has(entry.id)) delete index[file];
      }
      for (const playlist of restored.playlists) {
        playlist.trackIds = playlist.trackIds.filter(id => available.has(id));
      }
      // Validation also trims each playlist's trackAddedAt map to its retained members.
      restored = validateLibrary(restored);
    }
    let safetyPath = null;
    if (safetyBackup) {
      safetyPath = path.join(this.root, 'Backups', `Before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.peachbackup`);
      await this.exportBackup(safetyPath);
    }
    const restoredCovers = new Set([...restored.tracks, ...restored.playlists, ...restored.folders].map(item => item.cover).filter(Boolean));
    for (const name of restoredCovers) await fs.writeFile(path.join(this.root, 'Data/artwork', name), covers.get(name));
    const previous = this.state;
    const previousIndex = this.index;
    this.state = restored;
    this.index = index;
    // Volume is device-specific. All library organization and portable preferences are replaced.
    this.state.settings.volume = previous.settings.volume;
    try { await this.save(); } catch (err) { this.state = previous; this.index = previousIndex; throw err; }
    this.pendingRestore = null;
    return { library: this.snapshot(), safetyPath, ignored };
  }
}
module.exports = { Library, fingerprint, validateLibrary, fresh, AUDIO, COVER };
