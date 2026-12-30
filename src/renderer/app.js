import { QueueState } from './queue-state.mjs';
import { icon } from './icons.js';
import { installTrackDrag } from './track-drag.js';
import { installReorderDrag } from './reorder-drag.js';

const $ = selector => document.querySelector(selector);
const api = window.peach;
const audio = $('#audio');
let library, view = 'tracks', playlistId = null, folderFilter = null, query = '', sort = 'newest';
let selected = new Set(), collapsed = new Set(), currentId = null, queueOpen = false;
let trackDragging = false, collectionDragging = false, queueDragging = false, arranging = false;
const playback = new QueueState();
let queueDragSnapshot, chooserIds = null, membershipBusy = false, appVersion = '', manualArranging = false;
let renderedPlayerId, renderedNowId, restoringSession = false, sessionReady = false, lastCheckpoint = 0;
function animateIn(element, direction = 'up') {
  if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  element.getAnimations().forEach(a => a.cancel());
  element.animate([{ opacity: .3, transform: `translateY(${direction === 'down' ? -8 : 8}px)` }, { opacity: 1, transform: 'translateY(0)' }], { duration: 160, easing: 'ease-out' });
}
function saveSession() {
  if (!library || !sessionReady || restoringSession) return;
  try { localStorage.setItem('peach-playback-v1', JSON.stringify({ version: 1, queue: playback.serialize(), position: audio.currentTime || 0, muted: audio.muted })); }
  catch { /* A full disk must not interrupt playback. */ }
}
async function restoreSession() {
  let saved; try { saved = JSON.parse(localStorage.getItem('peach-playback-v1')); } catch { return; }
  if (saved?.version !== 1 || !playback.restore(saved.queue, id => Boolean(track(id)))) return;
  playback.setShuffle(library.settings.shuffle);
  currentId = playback.currentId;
  audio.muted = Boolean(saved.muted);
  if (currentId && track(currentId)?.available) {
    restoringSession = true;
    const restoredId = currentId;
    audio.addEventListener('loadedmetadata', () => {
      if (!restoringSession || currentId !== restoredId) return;
      if (Number.isFinite(saved.position) && saved.position >= 0 && Number.isFinite(audio.duration)) audio.currentTime = Math.min(saved.position, audio.duration);
      restoringSession = false; updateProgress(); saveSession();
    }, { once: true });
    audio.src = `peach://audio/${currentId}`; audio.load();
  }
  render();
}
const equalizer = active => active ? `<span class="cover-equalizer equalizer ${audio.paused ? 'paused' : ''}" aria-label="${audio.paused ? 'Paused' : 'Playing'}"><i></i><i></i><i></i></span>` : '';
const dragging = () => trackDragging || collectionDragging || queueDragging;
let working = false, toastTimer, progressTimer, dragItem = null, restorePreview = null;
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const time = seconds => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';
const track = id => library.tracks.find(t => t.id === id);
const playlist = id => library.playlists.find(p => p.id === id);
const favorite = id => playlist('favorites').trackIds.includes(id);
const cover = (item, className = '', fallback = 'music') => `<span class="cover ${className}">${item?.cover ? `<img src="peach://cover/${item.cover}" alt="" loading="lazy">` : icon(fallback)}</span>`;
const button = (action, label, symbol, cls = '', data = '') => `<button type="button" class="${cls}" data-action="${action}" ${data}>${symbol ? icon(symbol) : ''}<span>${escape(label)}</span></button>`;
const iconButton = (action, label, symbol, data = '', cls = '') => `<button type="button" class="icon-button ${cls}" data-action="${action}" aria-label="${escape(label)}" title="${escape(label)}" ${data}>${icon(symbol)}</button>`;
function toast(message, error = false) {
  $('#toast').textContent = message; $('#toast').className = error ? 'error' : ''; $('#toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, error ? 9000 : 4500);
}
function errorMessage(err) { return String(err.message || err).replace(/^Error invoking remote method '[^']+': Error: /, ''); }
async function run(fn, busy = false) {
  if (busy && working) return;
  try { if (busy) { working = true; document.body.classList.add('working'); } return await fn(); }
  catch (err) { toast(errorMessage(err), true); }
  finally { if (busy) { working = false; document.body.classList.remove('working'); $('#progress').hidden = true; } }
}
async function mutate(action) { library = await api.mutate(action); return library; }
function navigate(next, id = null) {
  view = next; playlistId = id; selected.clear(); query = ''; $('#search').value = '';
  arranging = false; manualArranging = false;
  render(); $('#main').scrollTop = 0; animateIn($('#content'), next === 'now' ? 'up' : 'down');
}
function visibleTracks(searchQuery = query) {
  const p = view === 'playlist' ? playlist(playlistId) : null;
  let tracks = p ? p.trackIds.map(track).filter(Boolean) : [...library.tracks];
  const order = p ? p.sort : sort;
  const added = t => p ? p.trackAddedAt[t.id] || 0 : t.addedAt;
  const compare = {
    newest: (a, b) => added(b) - added(a), oldest: (a, b) => added(a) - added(b),
    title: (a, b) => a.title.localeCompare(b.title),
    artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
    album: (a, b) => a.album.localeCompare(b.album) || a.title.localeCompare(b.title),
    duration: (a, b) => a.duration - b.duration
  }[order];
  if (compare) tracks.sort(compare);
  if (searchQuery) tracks = tracks.filter(t => `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(searchQuery.toLowerCase()));
  return tracks;
}
function playTrackFromView(id) {
  const tracks = visibleTracks(view === 'playlist' ? '' : query);
  return startTracks(tracks.map(track => track.id), id);
}
function renderTree() {
  const item = p => `<div class="tree-playlist ${view === 'playlist' && playlistId === p.id ? 'active' : ''}" draggable="true" data-drag="playlist" data-id="${p.id}" data-folder="${p.folderId || ''}"><button class="tree-link" data-action="open-playlist" data-id="${p.id}">${cover(p, 'tiny', p.id === 'favorites' ? 'heart' : 'playlist')}<span>${escape(p.name)}</span><small>${p.trackIds.length}</small></button>${iconButton('playlist-options', 'Playlist options', 'more', `data-id="${p.id}"`)}</div>`;
  $('#playlist-tree').innerHTML = `<div class="tree-root" data-drop-root="true">${library.playlists.filter(p => !p.folderId).map(item).join('')}<div class="root-drop">Drop here to move out of a folder</div></div>${library.folders.map(f => `<section class="tree-folder" data-folder="${f.id}" data-drag="folder" data-id="${f.id}" draggable="true"><div class="folder-heading"><button class="folder-label" data-action="toggle-folder" data-id="${f.id}">${icon(collapsed.has(f.id) ? 'arrow' : 'down')}${cover(f, 'tiny folder-thumbnail', 'folder')}<span>${escape(f.name)}</span></button>${iconButton('folder-options', 'Folder options', 'more', `data-id="${f.id}"`)}</div>${collapsed.has(f.id) ? '' : `<div class="folder-children">${library.playlists.filter(p => p.folderId === f.id).map(item).join('') || '<span class="folder-empty">Drop playlists here</span>'}</div>`}</section>`).join('')}`;
  for (const nav of document.querySelectorAll('[data-view]')) nav.classList.toggle('active', view === nav.dataset.view || (view === 'playlist' && nav.dataset.view === 'playlists'));
}
function summary(tracks) { const minutes = Math.round(tracks.reduce((n, t) => n + t.duration, 0) / 60); return `${tracks.length} track${tracks.length === 1 ? '' : 's'}${minutes ? ` · ${minutes >= 60 ? `${Math.floor(minutes / 60)} hr ` : ''}${minutes % 60} min` : ''}`; }
function renderTracks() {
  if (trackDragging) return;
  const tracks = visibleTracks();
  const p = view === 'playlist' ? playlist(playlistId) : null;
  if (view === 'playlist' && !p) { navigate('playlists'); return; }
  const missing = tracks.filter(t => !t.available).length;
  const total = p ? p.trackIds.map(track).filter(Boolean) : library.tracks;
  const hero = p ? `<div class="playlist-hero"><button class="cover-edit" data-action="change-cover" data-entity="playlist" data-id="${p.id}" title="Change playlist cover">${cover(p, 'hero-cover', p.id === 'favorites' ? 'heart' : 'playlist')}<span>${icon('image')} Change cover</span></button><div><h1>${escape(p.name)}</h1><p class="subtitle">${summary(total)}${p.folderId ? ` · ${escape(library.folders.find(f => f.id === p.folderId)?.name)}` : ''}</p><div class="hero-actions">${button('play-all', 'Play', 'play', 'primary')}${button('shuffle-all', 'Shuffle', 'shuffle', 'secondary')}${iconButton('playlist-options', 'Edit playlist', 'more', `data-id="${p.id}"`)}</div></div></div>` : `<div class="page-heading"><div><h1>All tracks</h1></div><div class="heading-actions">${button('import', 'Import music', 'plus', 'primary')}</div></div>`;
  $('#content').innerHTML = `${hero}<div class="list-toolbar"><div class="toolbar-left">${!p ? iconButton('play-all', 'Play all tracks', 'play', '', 'round-play') : ''}<span class="count">${summary(tracks)}</span>${missing ? `<span class="missing-badge">${missing} missing</span>` : ''}</div><div class="toolbar-right">${p ? button('tracks-arrange', manualArranging ? 'Done' : 'Reorder', manualArranging ? 'check' : 'grip', 'text-button', `aria-pressed="${manualArranging}"`) : ''}<label class="sort-label">Sort by <select id="sort" aria-label="Sort tracks">${p ? '<option value="manual">Manual order</option>' : ''}<option value="newest">Recently added</option><option value="oldest">Oldest first</option><option value="title">Title</option><option value="artist">Artist</option><option value="album">Album</option><option value="duration">Duration</option></select></label>${iconButton('scan', 'Scan Music and Covers folders', 'scan')}</div></div>${selected.size ? `<div class="selection-bar"><strong>${selected.size} selected</strong>${button('add-selected', 'Add/remove playlists', 'plus', 'text-button')}${button('queue-selected', 'Add to queue', 'queue', 'text-button')}${p ? button('remove-selected', 'Remove from playlist', 'close', 'text-button') : ''}${button('clear-selection', 'Clear', null, 'text-button')}</div>` : ''}<div class="track-table"><div class="track-table-head"><input type="checkbox" id="select-all" aria-label="Select all visible tracks" ${tracks.length && tracks.every(t => selected.has(t.id)) ? 'checked' : ''}><span>#</span><span>TRACK / ARTIST</span><span>ALBUM</span><span>${icon('clock')}</span><span></span></div>${tracks.length ? tracks.map((t, i) => trackRow(t, i, Boolean(p) && p.sort === 'manual' && manualArranging)).join('') : emptyState(p ? 'Empty playlist' : query ? 'No results' : 'No tracks', p ? 'Add tracks from your library using the + button beside a song.' : query ? 'Try another title, artist, or album.' : 'Import your music, or drop audio files into this window.', p || query ? '' : button('import', 'Import files', 'plus', 'primary'))}</div>`;
  if ($('#sort')) $('#sort').value = p ? p.sort : sort;
}
function trackRow(t, i, manual) {
  const active = currentId === t.id;
  return `<div class="track-row ${active ? 'playing' : ''} ${selected.has(t.id) ? 'selected' : ''} ${!t.available ? 'unavailable' : ''}" data-track="${t.id}" ${manual && !query ? `data-reorder="true"` : ''}>
    <input type="checkbox" data-select="${t.id}" aria-label="Select ${escape(t.title)}" ${selected.has(t.id) ? 'checked' : ''}>
    <div class="track-number">${manual && !query ? `<button type="button" class="drag-handle" data-id="${t.id}" title="Drag to reorder" aria-label="Reorder ${escape(t.title)}">${icon('grip')}</button>` : `<span>${String(i + 1).padStart(2, '0')}</span>`}</div>
    <div class="track-info"><button type="button" class="track-art-play ${active && !audio.paused ? 'is-playing' : ''}" data-action="play-track" data-id="${t.id}" aria-label="Play ${escape(t.title)}">${cover(t, 'track-cover')}<span class="art-play-icon">${icon('play')}</span>${equalizer(active)}</button><div><button class="track-title" data-action="play-track" data-id="${t.id}">${escape(t.title || 'Untitled')}</button><span class="track-artist">${escape(t.artist || 'Unknown artist')}${!t.available ? ' <em>· Missing file</em>' : ''}</span></div></div>
    <span class="track-album">${escape(t.album || '—')}</span><span class="track-duration">${t.duration ? time(t.duration) : '—'}</span>
    <div class="row-actions">${iconButton('favorite', favorite(t.id) ? 'Unlike track' : 'Like track', 'heart', `data-id="${t.id}"`, favorite(t.id) ? 'liked' : '')}${iconButton('add-track', 'Add/remove playlists', 'plus', `data-id="${t.id}"`)}${iconButton('track-options', 'Track options', 'more', `data-id="${t.id}"`)}</div></div>`;
}
function emptyState(title, text, action = '') { return `<div class="empty-state"><div class="empty-icon">${icon('disc')}</div><h2>${title}</h2><p>${text}</p>${action}</div>`; }
function renderPlaylists() {
  if (collectionDragging) return;
  const folder = library.folders.find(f => f.id === folderFilter);
  if (!folder) folderFilter = null;
  const lists = library.playlists.filter(p => (!folderFilter || p.folderId === folderFilter) && (!query || p.name.toLowerCase().includes(query.toLowerCase())));
  const heading = folder ? `<div class="collection-heading"><button class="cover-edit" data-action="change-cover" data-entity="folder" data-id="${folder.id}" aria-label="Change folder cover">${cover(folder, 'folder-heading-cover', 'folder')}<span>${icon('image')} Change cover</span></button><div><h1>${escape(folder.name)}</h1><p class="subtitle">${lists.length} playlists</p></div>${iconButton('folder-options', 'Folder options', 'more', `data-id="${folder.id}"`)}</div>` : '<div><h1>Your playlists</h1></div>';
  $('#content').innerHTML = `<div class="page-heading">${heading}<div class="heading-actions">${button('arrange-toggle', arranging ? 'Done' : 'Reorder', arranging ? 'check' : 'grip', `secondary ${arranging ? 'enabled' : ''}`, `aria-pressed="${arranging}"`)}${button('new-playlist', 'New playlist', 'plus', 'primary')}</div></div><div class="folder-pills"><button data-action="filter-folder" class="${!folderFilter ? 'active' : ''}">All playlists <span>${library.playlists.length}</span></button>${library.folders.map(f => `<div class="folder-pill ${folderFilter === f.id ? 'active' : ''}" data-collection-item="folder" data-id="${f.id}" data-folder="${f.id}"><button data-action="filter-folder" data-id="${f.id}">${cover(f, 'tiny', 'folder')}<span>${escape(f.name)}</span></button>${arranging ? iconButton('drag-only', `Reorder ${f.name}`, 'grip', '', 'folder-reorder-handle') : ''}</div>`).join('')}${iconButton('new-folder', 'Create folder', 'folderPlus')}</div><div class="playlist-grid">${lists.map(p => `<article class="playlist-card" data-collection-item="playlist" data-id="${p.id}" data-folder="${p.folderId || ''}"><button class="card-art" data-action="open-playlist" data-id="${p.id}">${cover(p, 'card-cover', p.id === 'favorites' ? 'heart' : 'playlist')}<span class="card-play">${icon('arrow')}</span></button><div class="card-meta"><div><button data-action="open-playlist" data-id="${p.id}" class="card-title">${escape(p.name)}</button><span>${p.trackIds.length} tracks</span></div>${arranging ? iconButton('drag-only', `Reorder ${p.name}`, 'grip', '', 'playlist-reorder-handle') : iconButton('playlist-options', 'Playlist options', 'more', `data-id="${p.id}"`)}</div></article>`).join('')}<button class="new-card" data-action="new-playlist">${icon('plus')}<strong>New playlist</strong></button></div>`;
}

function renderBackup() {
  $('#content').innerHTML = `<div class="page-heading"><div><h1>Backup & restore</h1></div></div><div class="backup-cards"><article class="feature-card"><div class="feature-icon">${icon('upload')}</div><h2>Export library</h2><p>Save playlists, favorites, folders, track edits, covers, and track order in one portable backup.</p>${button('export-backup', 'Export backup', 'upload', 'primary')}<small>Your audio files are copied separately.</small></article><article class="feature-card"><div class="feature-icon secondary-color">${icon('download')}</div><h2>Restore library</h2><p>Restore a backup from another device. We’ll show you what’s missing and offer to save your current library first.</p>${button('preview-backup', 'Choose a backup', 'download', 'secondary')}<small>Restoring replaces the current library organization.</small></article></div><div class="info-panel"><h3>Transfer a library</h3><div class="steps"><div><b>01</b><p>Export a backup on your source device.</p></div><div><b>02</b><p>Copy the same audio files to the destination and import them.</p></div><div><b>03</b><p>Restore the backup on the destination.</p></div></div><p class="muted">Files are matched by their contents, so different folder locations or filenames are fine. Missing tracks stay in your playlists and reconnect when imported later. Windows and Android backups include folder covers, playlist order, Favorites and track edits.</p></div>${button('open-backups', 'Open local backups', 'folder', 'text-button')}`;
}
function renderTools() {
  $('#content').innerHTML = `<div class="page-heading"><div><h1>Library settings</h1></div></div><div class="settings-stack"><article class="settings-card"><div>${icon('music')}<h3>Import music</h3><p>Import copies of audio files or an entire folder. Originals stay where they are.</p></div><div>${button('import', 'Import files', 'plus', 'primary')}${button('import-folder', 'Import folder', 'folder', 'secondary')}</div></article><article class="settings-card"><div>${icon('folder')}<h3>Your portable folders</h3><p>Drop audio into Music. Put a matching image in Covers (Song.mp3 → Song.jpg), or a cover.jpg alongside an album’s files. New files are detected automatically.</p><code>${escape(library.root)}</code></div><div>${button('open-music', 'Music folder', 'folder', 'secondary')}${button('open-covers', 'Covers folder', 'image', 'secondary')}${button('scan', 'Scan folders', 'scan', 'secondary')}</div></article><article class="settings-card"><div>${icon('edit')}<h3>Metadata & covers</h3><p>Titles, artists, albums, and custom covers are saved in the library, leaving audio files untouched. Export a backup to carry those edits to another device.</p></div>${button('go-backup', 'Backup & restore', 'backup', 'secondary')}</article><article class="settings-card"><div>${icon('disc')}<h3>System tray & shortcuts</h3><p>Closing the window keeps playback running in the system tray. Double-click the Peach icon to return, or use its menu to quit.</p><p>Space: play / pause · Ctrl K: search · Ctrl → / ←: next / previous</p></div>${button('quit', 'Quit Peach Music', null, 'secondary')}</article></div><p class="list-footnote">Peach Music · ${escape(appVersion)}</p>`;
}
function renderNow() {
  const t = track(currentId);
  $('#content').innerHTML = t ? `<div class="now-top">${button('back-tracks', 'Back to library', 'back', 'text-button')}<span class="eyebrow">NOW PLAYING</span>${iconButton('track-options', 'Track options', 'more', `data-id="${t.id}"`)}</div><div class="now-playing"><div class="now-art">${cover(t, 'now-cover')}</div><div class="now-details"><h1>${escape(t.title)}</h1><h2>${escape(t.artist || 'Unknown artist')}</h2><p>${escape(t.album || '')}</p><div class="now-actions">${button('favorite', favorite(t.id) ? 'Liked' : 'Like track', 'heart', `secondary ${favorite(t.id) ? 'liked' : ''}`, `data-id="${t.id}"`)}${button('add-track', 'Add/remove playlists', 'plus', 'secondary', `data-id="${t.id}"`)}${button('queue-toggle', 'Queue', 'queue', 'secondary')}</div>${button('track-details', 'Edit details & cover', 'edit', 'text-button', `data-id="${t.id}"`)}</div></div>` : emptyState('Nothing playing', 'Play a track from your library to see it here.', button('back-tracks', 'Browse tracks', 'music', 'primary'));
}
function render() {
  if (!library || dragging()) return;
  if (view === 'playlist' && !playlist(playlistId)) { view = 'playlists'; playlistId = null; }
  $('#breadcrumb').textContent = ({ tracks: 'Tracks', playlists: 'Playlists', playlist: playlist(playlistId)?.name, backup: 'Backup & restore', tools: 'Library settings', now: 'Now playing' })[view];
  $('.topbar').hidden = $('#search-label').hidden = !['tracks', 'playlist', 'playlists'].includes(view);
  $('#search').placeholder = view === 'playlist' ? 'Search this playlist' : view === 'playlists' ? 'Search playlists' : 'Search tracks';
  renderTree();
  if (view === 'tracks' || view === 'playlist') renderTracks();
  else if (view === 'playlists') renderPlaylists();
  else if (view === 'backup') renderBackup();
  else if (view === 'tools') renderTools();
  else if (view === 'now') renderNow();
  renderPlayer(); renderQueue();
  if (view === 'now' && renderedNowId !== currentId) { animateIn($('.now-playing')); renderedNowId = currentId; }
}
function renderPlayer() {
  if (!library) return;
  const t = track(currentId), settings = library.settings;
  $('#player').innerHTML = `<div class="player-track"><button class="player-art" data-action="now" aria-label="Open now playing">${cover(t, 'player-cover')}</button><div><button class="player-title" data-action="now">${escape(t?.title || 'Nothing playing')}</button><span>${escape(t ? t.artist || 'Unknown artist' : '')}</span></div>${t ? iconButton('favorite', favorite(t.id) ? 'Unlike track' : 'Like track', 'heart', `data-id="${t.id}"`, favorite(t.id) ? 'liked' : '') : ''}</div><div class="player-center"><div class="playback-buttons">${iconButton('shuffle', settings.shuffle ? 'Shuffle on' : 'Shuffle off', 'shuffle', '', settings.shuffle ? 'enabled' : '')}${iconButton('previous', 'Previous track', 'prev')}${iconButton('toggle', audio.paused ? 'Play' : 'Pause', audio.paused ? 'play' : 'pause', '', 'main-play')}${iconButton('next', 'Next track', 'next')}<button class="icon-button ${settings.repeat !== 'off' ? 'enabled' : ''}" data-action="repeat" aria-label="Repeat: ${settings.repeat}" title="Repeat: ${settings.repeat}">${icon('repeat')}${settings.repeat === 'one' ? '<b class="repeat-one">1</b>' : ''}</button></div><div class="seek-row"><span id="elapsed">${time(audio.currentTime)}</span><input type="range" id="seek" min="0" max="${Number.isFinite(audio.duration) ? audio.duration : 1}" step="0.1" value="${audio.currentTime || 0}" aria-label="Seek" ${!t ? 'disabled' : ''}><span id="duration">${time(Number.isFinite(audio.duration) ? audio.duration : t?.duration || 0)}</span></div></div><div class="player-right">${iconButton('queue-toggle', 'Playback queue', 'queue', '', queueOpen ? 'enabled' : '')}${iconButton('mute', audio.muted ? 'Unmute' : 'Mute', audio.muted ? 'muted' : 'volume', `aria-pressed="${audio.muted}"`, 'volume-toggle')}<input id="volume" type="range" min="0" max="1" step="0.01" value="${settings.volume}" aria-label="Volume" title="Volume"></div>`;
  updateProgress();
  if (renderedPlayerId !== currentId) { animateIn($('.player-track')); renderedPlayerId = currentId; }
}
function updateProgress() {
  if (!$('#seek')) return;
  const duration = Number.isFinite(audio.duration) ? audio.duration : track(currentId)?.duration || 0;
  $('#seek').max = duration || 1;
  $('#seek').value = audio.currentTime || 0;
  $('#seek').style.setProperty('--fill', `${duration ? (audio.currentTime / duration) * 100 : 0}%`);
  $('#elapsed').textContent = time(audio.currentTime); $('#duration').textContent = time(duration);
  $('#volume').style.setProperty('--fill', `${audio.volume * 100}%`);
}
async function playAt(index, shouldPlay = true) {
  if (index < 0 || index >= playback.ids.length) return;
  const t = track(playback.ids[index]);
  if (!t?.available) { toast('This audio file is missing. Import an exact copy to reconnect it.', true); return; }
  const changed = currentId !== t.id;
  restoringSession = false; playback.select(index); currentId = t.id;
  if (!shouldPlay) audio.pause();
  if (changed || !audio.getAttribute('src')) { audio.src = `peach://audio/${t.id}`; audio.load(); } else audio.currentTime = 0;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.cover ? [{ src: `peach://cover/${t.cover}` }] : [] });
  render(); saveSession();
  if (shouldPlay) try { await audio.play(); } catch { toast('This track could not be played. Check that its audio codec is supported.', true); }
}
async function startTracks(ids, chosen) {
  const playable = ids.filter(id => track(id)?.available);
  if (!playable.length) { toast('No available audio here yet. Import music to start listening.'); return; }
  if (chosen && !track(chosen)?.available) { toast('This audio file is missing. Import an exact copy to reconnect it.', true); return; }
  playback.reset(playable, chosen ? playable.indexOf(chosen) : library.settings.shuffle ? Math.floor(Math.random() * playable.length) : 0, library.settings.shuffle);
  await playAt(playback.index);
}
async function toggle() {
  if (!currentId) return playback.ids.length ? playAt(0) : startTracks(visibleTracks().map(t => t.id));
  if (audio.paused) { if (!audio.getAttribute('src')) return playAt(playback.index); try { await audio.play(); } catch { toast('Playback could not start. Check that the audio file is available.', true); } }
  else audio.pause();
}
async function next(automatic = false) {
  const ids = playback.ids;
  if (!ids.length) return;
  if (automatic && library.settings.repeat === 'one') { audio.currentTime = 0; await audio.play(); return; }
  let index = playback.index + 1;
  while (index < ids.length && !track(ids[index])?.available) index++;
  if (index >= ids.length && library.settings.repeat === 'all') index = ids.findIndex(id => track(id)?.available);
  if (index >= 0 && index < ids.length) await playAt(index);
  else if (!automatic) toast('You’ve reached the end of the queue.');
}
async function previous() { if (audio.currentTime > 3) audio.currentTime = 0; else { let i = playback.index - 1; while (i >= 0 && !track(playback.ids[i])?.available) i--; if (i < 0 && library.settings.repeat === 'all') i = playback.ids.findLastIndex(id => track(id)?.available); if (i >= 0) await playAt(i); else audio.currentTime = 0; } }
function addQueue(ids, next = false) {
  const available = ids.filter(id => track(id)?.available);
  if (!available.length) { toast('No available tracks to add.'); return; }
  playback.append(available, next); renderQueue(); saveSession(); toast(next ? 'Added to play next.' : `Added ${available.length} track${available.length === 1 ? '' : 's'} to the queue.`);
}
function renderQueue() {
  if (queueDragging) return;
  const panel = $('#queue-panel'); panel.hidden = !queueOpen;
  if (panel.hidden) return;
  const scroll = panel.querySelector('.queue-list')?.scrollTop || 0;
  const queue = playback.ids, queueIndex = playback.index;
  panel.innerHTML = `<div class="drawer-heading"><div><h2>Play queue</h2></div>${iconButton('queue-toggle', 'Close queue', 'close')}</div><div class="queue-meta"><span>${queue.length} tracks</span>${button('queue-clear', 'Clear upcoming', null, 'text-button')}</div><div class="queue-list">${queue.map((id, i) => { const t = track(id); return t ? `<div class="queue-track ${i === queueIndex ? 'current' : ''}" data-queue-index="${i}"><button class="queue-main" data-action="queue-play" data-index="${i}"><span class="queue-art">${cover(t, 'queue-cover')}${equalizer(i === queueIndex)}</span><span><strong>${escape(t.title)}</strong><small>${i === queueIndex ? (audio.paused ? 'Paused' : 'Now playing') : escape(t.artist || 'Unknown artist')}</small></span></button><div>${iconButton('drag-only', `Reorder ${t.title}`, 'grip', '', 'queue-reorder-handle')}${iconButton('queue-remove', 'Remove from queue', 'close', `data-index="${i}"`)}</div></div>` : ''; }).join('') || '<p class="muted queue-empty">Start a track, or add songs with Track options → Add to queue.</p>'}</div>`;
  panel.querySelector('.queue-list').scrollTop = scroll;
}
function modal(html, className = '') {
  chooserIds = null;
  const dialog = $('#modal'); dialog.className = className; dialog.innerHTML = `<button class="dialog-close icon-button" data-action="close-modal" aria-label="Close dialog">${icon('close')}</button>${html}`;
  if (!dialog.open) dialog.showModal();
}
function closeModal() { chooserIds = null; $('#modal').close(); }
function nameDialog(kind, id = null) {
  const entity = kind === 'playlist' ? playlist(id) : library.folders.find(f => f.id === id);
  modal(`<h2>${entity ? 'Edit' : 'New'} ${kind}</h2><form id="name-form" data-kind="${kind}" data-id="${id || ''}"><label>Name<input name="name" required maxlength="200" value="${escape(entity?.name || '')}" placeholder="${kind === 'playlist' ? 'Playlist name' : 'Folder name'}" autofocus></label>${kind === 'playlist' ? `<label>Folder<select name="folderId"><option value="">No folder</option>${library.folders.map(f => `<option value="${f.id}" ${entity?.folderId === f.id ? 'selected' : ''}>${escape(f.name)}</option>`).join('')}</select></label>` : ''}<div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}<button class="primary" type="submit">${entity ? 'Save changes' : 'Create ' + kind}</button></div></form>`);
  $('#name-form input').focus();
}
function addToPlaylist(ids) {
  modal(`<h2>Add/remove playlists</h2><p class="muted">${ids.length} track${ids.length === 1 ? '' : 's'} selected</p><div class="choice-list"></div><div class="dialog-actions">${button('new-playlist', 'New playlist', 'plus', 'text-button')}${button('close-modal', 'Done', 'check', 'primary')}</div>`);
  chooserIds = [...ids]; renderPlaylistChoices();
}
function renderPlaylistChoices() {
  if (!chooserIds || !$('#modal').open) return;
  const list = $('#modal .choice-list'), scroll = list.scrollTop, focused = document.activeElement?.dataset.choice;
  list.innerHTML = library.playlists.map(p => {
    const count = chooserIds.filter(id => p.trackIds.includes(id)).length, checked = count === chooserIds.length, mixed = count > 0 && !checked;
    return `<button class="playlist-choice" data-choice="${p.id}" role="checkbox" aria-checked="${mixed ? 'mixed' : checked}" ${membershipBusy ? 'disabled' : ''}><span class="choice-art">${cover(p, 'choice-cover', p.id === 'favorites' ? 'heart' : 'playlist')}${count ? `<span class="membership-check">${icon(checked ? 'check' : 'minus')}</span>` : ''}</span><span>${escape(p.name)}<small>${p.folderId ? escape(library.folders.find(f => f.id === p.folderId)?.name) + ' · ' : ''}${p.trackIds.length} tracks${mixed ? ` · ${count}/${chooserIds.length} selected` : ''}</small></span></button>`;
  }).join('');
  list.scrollTop = scroll;
  if (focused) list.querySelector(`[data-choice="${focused}"]`)?.focus({ preventScroll: true });
}
document.addEventListener('click', event => {
  const choice = event.target.closest('[data-choice]'); if (!choice || !chooserIds || membershipBusy) return;
  const ids = [...chooserIds], p = playlist(choice.dataset.choice), remove = ids.every(id => p.trackIds.includes(id));
  membershipBusy = true; renderPlaylistChoices();
  run(async () => { try { await mutate({ type: remove ? 'playlist.remove' : 'playlist.add', id: p.id, trackIds: ids }); } finally { membershipBusy = false; renderPlaylistChoices(); } });
});
async function confirmTrackDeletion(id) {
  const plan = await api.previewDeleteTrack(id);
  modal(`<h2>Delete from device and library?</h2><p class="muted">This permanently deletes ${plan.files.length} audio file${plan.files.length === 1 ? '' : 's'} from this app’s Music folder and removes the track from every playlist and the queue. Separate originals used for import are kept.</p>${plan.files.length ? `<ul class="deletion-files">${plan.files.map(file => `<li>${escape(file)}</li>`).join('')}</ul>` : '<p class="muted">The audio is already missing. Its library entry will be removed.</p>'}<div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}<button id="confirm-action" class="primary">Delete permanently</button></div>`);
  $('#confirm-action').onclick = () => run(async () => {
    $('#confirm-action').disabled = true;
    const current = currentId === id, position = audio.currentTime, playing = !audio.paused;
    // Release the Windows file handle before unlinking the current audio file.
    if (current) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    try { await api.deleteTrack(plan.token); closeModal(); saveSession(); toast('Deleted from device and library.'); }
    catch (error) {
      if (current && track(id)?.available) { await playAt(playback.index, playing); if (audio.readyState < 1) await new Promise(resolve => audio.addEventListener('loadedmetadata', resolve, { once: true })); audio.currentTime = position; }
      closeModal(); throw error;
    }
  });
}
function trackDetails(id) {
  const t = track(id); if (!t) return;
  modal(`<h2>Edit track</h2><div class="edit-cover-row">${cover(t, 'edit-cover')}<div>${button('change-cover', 'Choose & crop cover', 'image', 'secondary', `data-entity="track" data-id="${id}"`)}${t.cover ? button('remove-cover', 'Remove cover', null, 'text-button', `data-entity="track" data-id="${id}"`) : ''}</div></div><form id="track-form" data-id="${id}"><label>Title<input name="title" maxlength="1000" value="${escape(t.title)}" required></label><label>Artist<input name="artist" maxlength="1000" value="${escape(t.artist)}"></label><label>Album<input name="album" maxlength="1000" value="${escape(t.album)}"></label><p class="form-note">Saved in your library and included in backups. Audio tags stay untouched.</p><div class="file-info">${icon(t.available ? 'music' : 'warning')}<span>${escape(t.filename)}${!t.available ? '<br>Missing audio — import the matching file to reconnect.' : ''}</span></div><div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}<button type="submit" class="primary">Save changes</button></div></form>`);
}
function trackOptions(id) {
  const t = track(id); if (!t) return;
  modal(`<div class="menu-identity">${cover(t, 'edit-cover')}<div><h2>${escape(t.title)}</h2><p class="muted">${escape(t.artist || 'Unknown artist')}</p></div></div><div class="action-menu">${button('track-details', 'Edit details & cover', 'edit', '', `data-id="${id}"`)}${button('add-track', 'Add/remove playlists', 'plus', '', `data-id="${id}"`)}${button('queue-add', 'Add to queue', 'queue', '', `data-id="${id}"`)}${button('queue-next', 'Play next', 'next', '', `data-id="${id}"`)}${view === 'playlist' ? `${button('track-up', 'Move up in playlist', 'up', '', `data-id="${id}"`)}${button('track-down', 'Move down in playlist', 'down', '', `data-id="${id}"`)}${button('remove-from-playlist', 'Remove from this playlist', 'close', '', `data-id="${id}"`)}` : ''}${button('remove-track', 'Delete from device and library', 'trash', 'danger-text', `data-id="${id}"`)}</div>`);
}
function playlistOptions(id) {
  const p = playlist(id); if (!p) return;
  modal(`<div class="menu-identity">${cover(p, 'edit-cover', p.id === 'favorites' ? 'heart' : 'playlist')}<div><h2>${escape(p.name)}</h2><p class="muted">${p.trackIds.length} tracks</p></div></div><div class="action-menu">${button('rename-playlist', 'Edit name & folder', 'edit', '', `data-id="${id}"`)}${button('change-cover', 'Choose & crop cover', 'image', '', `data-id="${id}" data-entity="playlist"`)}${p.cover ? button('remove-cover', 'Remove cover', 'close', '', `data-id="${id}" data-entity="playlist"`) : ''}${button('arrange-playlists', 'Reorder playlists', 'grip')}${p.id !== 'favorites' ? button('delete-playlist', 'Delete playlist', 'trash', 'danger-text', `data-id="${id}"`) : '<p class="form-note">The Favorites playlist is connected to track likes.</p>'}</div>`);
}
function folderOptions(id) {
  const f = library.folders.find(f => f.id === id); if (!f) return;
  modal(`<div class="menu-identity">${cover(f, 'edit-cover', 'folder')}<div><h2>${escape(f.name)}</h2></div></div><div class="action-menu">${button('rename-folder', 'Rename folder', 'edit', '', `data-id="${id}"`)}${button('change-cover', 'Choose & crop cover', 'image', '', `data-id="${id}" data-entity="folder"`)}${f.cover ? button('remove-cover', 'Remove cover', 'close', '', `data-id="${id}" data-entity="folder"`) : ''}${button('arrange-playlists', 'Reorder folders and playlists', 'grip')}${button('delete-folder', 'Delete folder', 'trash', 'danger-text', `data-id="${id}"`)}</div>`);
}
function coverOptions(entity, id) { if (entity === 'track') trackDetails(id); else if (entity === 'folder') folderOptions(id); else playlistOptions(id); }
function confirmDialog(title, message, action) { modal(`<h2>${escape(title)}</h2><p class="muted">${escape(message)}</p><div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}<button id="confirm-action" class="primary">Confirm</button></div>`); $('#confirm-action').onclick = () => run(async () => { await action(); closeModal(); }); }
async function chooseCover(entity, id) {
  const data = await api.pickCover(); if (!data) return;
  modal(`<h2>Crop cover</h2><p class="muted">Drag the image to position it, then zoom to crop.</p><canvas id="crop" width="640" height="640" aria-label="Drag to position cover image"></canvas><label class="zoom-label">Zoom<input type="range" id="crop-zoom" min="1" max="4" step="0.01" value="1" aria-label="Cover zoom"></label><div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}<button id="save-crop" class="primary">Use this cover</button></div>`, 'crop-dialog');
  const canvas = $('#crop'), ctx = canvas.getContext('2d'), img = new Image();
  let zoom = 1, dx = 0, dy = 0, pointer;
  const draw = () => {
    const scale = Math.max(640 / img.width, 640 / img.height) * zoom;
    const w = img.width * scale, h = img.height * scale;
    dx = Math.max(-(w - 640) / 2, Math.min((w - 640) / 2, dx));
    dy = Math.max(-(h - 640) / 2, Math.min((h - 640) / 2, dy));
    ctx.fillStyle = '#1c1b1e'; ctx.fillRect(0, 0, 640, 640); ctx.drawImage(img, (640 - w) / 2 + dx, (640 - h) / 2 + dy, w, h);
  };
  img.onload = draw; img.src = data;
  $('#crop-zoom').oninput = event => { zoom = Number(event.target.value); draw(); };
  canvas.onpointerdown = event => { pointer = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => { if (!pointer) return; const factor = 640 / canvas.getBoundingClientRect().width; dx += (event.clientX - pointer.x) * factor; dy += (event.clientY - pointer.y) * factor; pointer = { x: event.clientX, y: event.clientY }; draw(); };
  canvas.onpointerup = canvas.onpointercancel = () => { pointer = null; };
  $('#save-crop').onclick = () => run(async () => { if (!img.complete || !img.naturalWidth) throw new Error('Wait for the image to load.'); await api.saveCover(entity, id, canvas.toDataURL('image/png')); coverOptions(entity, id); toast('Cover saved.'); });
}
function showRestorePreview(p) {
  restorePreview = p;
  const missingOptions = `<fieldset class="restore-options"><legend>Missing files</legend>
    <label class="checkbox-label"><input type="radio" name="missing-files" value="keep" checked><span>Show as missing<small>Keep the entries so identical audio can reconnect later.</small></span></label>
    <label class="checkbox-label"><input id="ignore-missing" type="radio" name="missing-files" value="ignore"><span>Ignore missing files<small>Leave these tracks out of the library, playlists and Favorites.</small></span></label>
  </fieldset>`;
  modal(`<h2>Restore this library?</h2><p class="muted">This replaces your current tracks, playlists, favorites, folders, edits, and covers. Audio files on disk are kept.</p><div class="restore-stats"><span><b>${p.tracks}</b> tracks</span><span><b>${p.playlists}</b> playlists</span><span><b>${p.folders}</b> folders</span></div>${p.missing.length ? `<div class="missing-notice">${icon('warning')}<strong>${p.missing.length} audio file${p.missing.length === 1 ? '' : 's'} missing</strong><ul>${p.missing.map(t => `<li>${escape(t.title)}${t.artist ? ' — ' + escape(t.artist) : ''}<small>${escape(t.filename)}</small></li>`).join('')}</ul></div>` : `<p class="success-text">${icon('check')} All audio files matched on this device.</p>`}${missingOptions}<label class="checkbox-label"><input id="safety-backup" type="checkbox" checked><span>Save a local backup of my current library first<small>Stored in the Backups folder beside the app.</small></span></label><div class="dialog-actions">${button('close-modal', 'Cancel', null, 'secondary')}${button('confirm-restore', 'Replace & restore', 'download', 'primary')}</div>`, 'restore-dialog');
}
function importReport(r) {
  if (!r) return;
  toast(`${r.added} added · ${r.linked} matched${r.errors.length ? ` · ${r.errors.length} failed` : ''}`);
  if (r.errors.length) modal(`<h2>Some files couldn’t be imported</h2><div class="error-list">${r.errors.map(e => `<p>${escape(e)}</p>`).join('')}</div>${button('close-modal', 'Done', null, 'primary')}`);
}

document.addEventListener('click', event => {
  const el = event.target.closest('[data-action]'); if (!el) return;
  const { action, id, entity, index } = el.dataset;
  run(async () => {
    switch (action) {
      case 'open-playlist': if (!arranging) navigate('playlist', id); break;
      case 'new-playlist': nameDialog('playlist'); break;
      case 'new-folder': nameDialog('folder'); break;
      case 'toggle-folder': collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); renderTree(); break;
      case 'filter-folder': folderFilter = id || null; renderPlaylists(); animateIn($('.playlist-grid')); break;
      case 'arrange-toggle': arranging = !arranging; query = ''; $('#search').value = ''; renderPlaylists(); break;
      case 'arrange-playlists': closeModal(); folderFilter = null; navigate('playlists'); arranging = true; renderPlaylists(); break;
      case 'playlist-options': playlistOptions(id); break;
      case 'rename-playlist': nameDialog('playlist', id); break;
      case 'folder-options': folderOptions(id); break;
      case 'rename-folder': nameDialog('folder', id); break;
      case 'folder-up': case 'folder-down': { const list = [...library.folders], at = list.findIndex(f => f.id === id), down = action === 'folder-down'; if ((down && at === list.length - 1) || (!down && at === 0)) break; await mutate({ type: 'folder.move', id, beforeId: list[at + (down ? 2 : -1)]?.id }); closeModal(); break; }
      case 'delete-folder': confirmDialog('Delete this folder?', 'Its playlists will move back to the top level.', () => mutate({ type: 'folder.delete', id })); break;
      case 'delete-playlist': confirmDialog('Delete this playlist?', 'The tracks will remain in your music library.', () => mutate({ type: 'playlist.delete', id })); break;
      case 'playlist-up': case 'playlist-down': { const p = playlist(id), siblings = library.playlists.filter(x => x.folderId === p.folderId), at = siblings.findIndex(x => x.id === id), down = action === 'playlist-down'; if ((down && at === siblings.length - 1) || (!down && at === 0)) break; await mutate({ type: 'playlist.move', id, folderId: p.folderId, beforeId: siblings[at + (down ? 2 : -1)]?.id }); closeModal(); break; }
      case 'play-track': await playTrackFromView(id); break;
      case 'play-all': await startTracks(visibleTracks().map(t => t.id)); break;
      case 'shuffle-all': await mutate({ type: 'settings', shuffle: true }); await startTracks(visibleTracks().map(t => t.id)); break;
      case 'tracks-arrange': manualArranging = !manualArranging; query = ''; $('#search').value = ''; if (manualArranging) await mutate({ type: 'playlist.sort', id: playlistId, sort: 'manual' }); renderTracks(); break;
      case 'favorite': await mutate({ type: 'favorite', id }); break;
      case 'add-track': addToPlaylist([id]); break;
      case 'add-selected': addToPlaylist([...selected]); break;
      case 'queue-selected': addQueue([...selected]); break;
      case 'clear-selection': selected.clear(); renderTracks(); break;
      case 'remove-selected': await mutate({ type: 'playlist.remove', id: playlistId, trackIds: [...selected] }); selected.clear(); renderTracks(); break;
      case 'track-details': trackDetails(id); break;
      case 'track-options': trackOptions(id); break;
      case 'track-up': case 'track-down': { const p = playlist(playlistId), ids = [...p.trackIds], at = ids.indexOf(id), to = at + (action === 'track-up' ? -1 : 1); if (to < 0 || to >= ids.length) break; [ids[at], ids[to]] = [ids[to], ids[at]]; await mutate({ type: 'playlist.reorderTracks', id: p.id, trackIds: ids }); closeModal(); break; }
      case 'remove-from-playlist': await mutate({ type: 'playlist.remove', id: playlistId, trackIds: [id] }); closeModal(); break;
      case 'remove-track': await confirmTrackDeletion(id); break;
      case 'change-cover': await chooseCover(entity, id); break;
      case 'remove-cover': await mutate({ type: 'cover.set', id, entity, cover: null }); coverOptions(entity, id); break;
      case 'close-modal': closeModal(); break;
      case 'import': await run(async () => importReport(await api.importMusic('files')), true); break;
      case 'import-folder': await run(async () => importReport(await api.importMusic('folder')), true); break;
      case 'scan': await run(async () => { const r = await api.scan(); importReport(r); }, true); break;
      case 'open-music': await api.openFolder('Music'); break;
      case 'open-covers': await api.openFolder('Covers'); break;
      case 'open-backups': await api.openFolder('Backups'); break;
      case 'go-backup': navigate('backup'); break;
      case 'export-backup': await run(async () => { const result = await api.exportBackup(); if (result) toast('Backup exported. Your audio files can be copied separately.'); }, true); break;
      case 'preview-backup': await run(async () => { const preview = await api.previewBackup(); if (preview) showRestorePreview(preview); }, true); break;
      case 'confirm-restore': { const safety = $('#safety-backup').checked; await run(async () => { const result = await api.restoreBackup(restorePreview.token, safety, $('#ignore-missing').checked); audio.pause(); audio.removeAttribute('src'); audio.load(); currentId = null; playback.reset([]); saveSession(); library = result.library; closeModal(); navigate('tracks'); toast(result.safetyPath ? 'Library restored. Your previous library is saved in Backups.' : 'Library restored.'); }, true); break; }
      case 'mute': audio.muted = !audio.muted; renderPlayer(); saveSession(); break;
      case 'toggle': await toggle(); break;
      case 'next': await next(); break;
      case 'previous': await previous(); break;
      case 'repeat': await mutate({ type: 'settings', repeat: { off: 'all', all: 'one', one: 'off' }[library.settings.repeat] }); break;
      case 'shuffle': { const enabled = !library.settings.shuffle; await mutate({ type: 'settings', shuffle: enabled }); playback.setShuffle(enabled); renderQueue(); saveSession(); break; }
      case 'now': navigate('now'); break;
      case 'back-tracks': navigate('tracks'); break;
      case 'queue-toggle': queueOpen = !queueOpen; renderQueue(); renderPlayer(); if (queueOpen) animateIn($('#queue-panel')); break;
      case 'queue-add': addQueue([id]); closeModal(); break;
      case 'queue-next': addQueue([id], true); closeModal(); break;
      case 'queue-play': await playAt(Number(index)); break;
      case 'queue-clear': playback.clearUpcoming(); renderQueue(); saveSession(); break;
      case 'queue-remove': {
        const at = Number(index); if (at < 0 || at >= playback.ids.length) break;
        const wasCurrent = at === playback.index, wasPlaying = !audio.paused;
        playback.remove(at);
        if (wasCurrent) {
          if (playback.ids.length) { await playAt(Math.min(at, playback.ids.length - 1), wasPlaying); }
          else { audio.pause(); audio.removeAttribute('src'); audio.load(); currentId = null; render(); }
        }
        renderQueue(); saveSession(); break;
      }
      case 'quit': await api.windowAction('quit'); break;
    }
  });
});
document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target, data = new FormData(form);
  run(async () => {
    if (form.id === 'name-form') {
      const kind = form.dataset.kind, id = form.dataset.id;
      await mutate({ type: `${kind}.${id ? 'edit' : 'create'}`, id, name: data.get('name'), ...(kind === 'playlist' ? { folderId: data.get('folderId') || null } : {}) });
      closeModal(); if (kind === 'playlist' && !id) { folderFilter = null; navigate('playlists'); }
    } else if (form.id === 'track-form') { await mutate({ type: 'track.edit', id: form.dataset.id, title: data.get('title'), artist: data.get('artist'), album: data.get('album') }); closeModal(); toast('Track details saved.'); }
  });
});
document.addEventListener('change', event => {
  const el = event.target;
  if (el.id === 'sort') { manualArranging = false; if (view === 'playlist') run(() => mutate({ type: 'playlist.sort', id: playlistId, sort: el.value })); else { sort = el.value; renderTracks(); } }
  if (el.dataset.select) { el.checked ? selected.add(el.dataset.select) : selected.delete(el.dataset.select); renderTracks(); }
  if (el.id === 'select-all') { visibleTracks().forEach(t => el.checked ? selected.add(t.id) : selected.delete(t.id)); renderTracks(); }
  if (el.id === 'volume') run(() => mutate({ type: 'settings', volume: Number(el.value) }));
});
document.addEventListener('input', event => {
  if (event.target.id === 'volume') { audio.volume = Number(event.target.value); if (audio.volume > 0 && audio.muted) { audio.muted = false; const mute = $('[data-action="mute"]'); mute.innerHTML = icon('volume'); mute.setAttribute('aria-label', 'Mute'); mute.setAttribute('title', 'Mute'); mute.setAttribute('aria-pressed', 'false'); } updateProgress(); }
  if (event.target.id === 'seek' && Number.isFinite(audio.duration)) { audio.currentTime = Number(event.target.value); updateProgress(); }
});
document.addEventListener('dblclick', event => { const row = event.target.closest('[data-track]'); if (row && !event.target.closest('button,input')) run(() => playTrackFromView(row.dataset.track)); });
document.addEventListener('contextmenu', event => { const row = event.target.closest('[data-track]'); if (row) { event.preventDefault(); trackOptions(row.dataset.track); } });
document.addEventListener('keydown', event => {
  if (event.ctrlKey && event.key.toLowerCase() === 'k') { event.preventDefault(); if ($('#search-label').hidden) navigate('tracks'); $('#search').focus(); return; }
  if (event.target.closest('input,textarea,select') || $('#modal').open) return;
  if (event.code === 'Space') { event.preventDefault(); run(toggle); }
  if (event.ctrlKey && event.key === 'ArrowRight') { event.preventDefault(); run(() => next()); }
  if (event.ctrlKey && event.key === 'ArrowLeft') { event.preventDefault(); run(previous); }
});
$('#search').oninput = event => { query = event.target.value; if (query) arranging = false; selected.clear(); view === 'playlists' ? renderPlaylists() : renderTracks(); };
for (const el of document.querySelectorAll('[data-window]')) el.onclick = () => run(() => api.windowAction(el.dataset.window));
for (const el of document.querySelectorAll('[data-view]')) el.onclick = () => navigate(el.dataset.view);
$('[data-view="tracks"]').innerHTML = `${icon('tracks')}<span>Tracks</span>`;
$('[data-view="playlists"]').innerHTML = `${icon('playlist')}<span>Playlists</span>`;
$('#new-playlist').innerHTML = icon('plus'); $('#new-playlist').onclick = () => nameDialog('playlist');
$('#new-folder').innerHTML = icon('folderPlus'); $('#new-folder').onclick = () => nameDialog('folder');
$('#backup-nav').innerHTML = `${icon('backup')}<span>Backup & restore</span>`; $('#backup-nav').onclick = () => navigate('backup');
$('#library-tools').innerHTML = `${icon('settings')}<span>Library settings</span>`; $('#library-tools').onclick = () => navigate('tools');
$('#search-icon').innerHTML = icon('search');
$('#modal').addEventListener('click', event => { if (event.target === $('#modal')) { const rect = event.target.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeModal(); } });

document.addEventListener('dragstart', event => {
  const el = event.target.closest('[data-drag]'); if (!el) return;
  dragItem = { type: el.dataset.drag, id: el.dataset.id };
  event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', JSON.stringify(dragItem));
  document.body.classList.add('dragging');
});
document.addEventListener('dragend', () => { dragItem = null; document.body.classList.remove('dragging'); document.querySelectorAll('.drop-target').forEach(e => e.classList.remove('drop-target')); });
document.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; return; }
  if (!dragItem) return;
  const target = event.target.closest('[data-folder],[data-drop-root]');
  if (target) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; document.querySelectorAll('.drop-target').forEach(e => e.classList.remove('drop-target')); target.classList.add('drop-target'); }
});
document.addEventListener('drop', event => {
  event.preventDefault();
  if (event.dataTransfer.files.length) { const files = [...event.dataTransfer.files]; run(async () => importReport(await api.importDropped(files)), true); return; }
  const item = dragItem; dragItem = null; document.body.classList.remove('dragging');
  document.querySelectorAll('.drop-target').forEach(e => e.classList.remove('drop-target'));
  if (!item) return;
  run(async () => {
    if (item.type === 'playlist') {
      const target = event.target.closest('[data-folder],[data-drop-root]'); if (!target || target.dataset.id === item.id) return;
      await mutate({ type: 'playlist.move', id: item.id, folderId: target.dataset.folder || null, beforeId: target.dataset.drag === 'playlist' ? target.dataset.id : null });
    } else if (item.type === 'folder') {
      const target = event.target.closest('.tree-folder'); if (target && target.dataset.id !== item.id) await mutate({ type: 'folder.move', id: item.id, beforeId: target.dataset.id });
    }
  });
});
audio.addEventListener('timeupdate', () => { updateProgress(); if (Date.now() - lastCheckpoint > 2000) { saveSession(); lastCheckpoint = Date.now(); } });
audio.addEventListener('seeked', saveSession);
window.addEventListener('beforeunload', saveSession);
audio.addEventListener('loadedmetadata', updateProgress);
audio.addEventListener('play', () => { renderPlayer(); renderQueue(); saveSession(); if (view === 'tracks' || view === 'playlist') renderTracks(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
audio.addEventListener('pause', () => { renderPlayer(); renderQueue(); saveSession(); if (view === 'tracks' || view === 'playlist') renderTracks(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
audio.addEventListener('ended', () => run(() => next(true)));
audio.addEventListener('error', () => { restoringSession = false; if (audio.getAttribute('src')) toast('This file could not be played. It may be missing, damaged, or use an unsupported codec.', true); });
if ('mediaSession' in navigator) {
  for (const [name, handler] of Object.entries({ play: () => audio.play(), pause: () => audio.pause(), nexttrack: () => next(), previoustrack: previous, seekto: info => { if (Number.isFinite(info.seekTime)) audio.currentTime = info.seekTime; } })) {
    try { navigator.mediaSession.setActionHandler(name, info => run(() => handler(info))); } catch { /* Optional OS controls. */ }
  }
}
api.onLibrary(state => {
  library = state; audio.volume = state.settings.volume;
  selected = new Set([...selected].filter(id => track(id)));
  if (currentId && !track(currentId)) { audio.pause(); audio.removeAttribute('src'); audio.load(); currentId = null; }
  playback.retain(id => Boolean(track(id)));
  render(); renderPlaylistChoices(); saveSession();
});
api.onProgress(p => { $('#progress').hidden = false; $('#progress').textContent = `Reading your music · ${p.current} / ${p.total} · ${p.name}`; clearTimeout(progressTimer); progressTimer = setTimeout(() => { $('#progress').hidden = true; }, 2500); });
api.onError(message => toast(message, true));
api.onPlayerCommand(command => run(command === 'next' ? () => next() : toggle));
run(async () => { appVersion = await api.appVersion(); library = await api.getLibrary(); audio.volume = library.settings.volume; await restoreSession(); sessionReady = true; render(); });

installTrackDrag({
  onActive: active => { trackDragging = active; if (!active) render(); },
  onDrop: trackIds => run(() => mutate({ type: 'playlist.reorderTracks', id: playlistId, trackIds }))
});


installReorderDrag({
  handleSelector: '.queue-reorder-handle', itemSelector: '.queue-track', key: 'data-queue-index', scrollSelector: '.queue-list',
  onActive: active => { queueDragging = active; if (active) queueDragSnapshot = [...playback.order]; else render(); },
  onDrop: order => {
    if (playback.order.length !== queueDragSnapshot.length || playback.order.some((key, i) => key !== queueDragSnapshot[i])) throw new Error('The queue changed. Drag the track again.');
    playback.reorder(order.map(Number)); saveSession();
    // Keep the audio element intact; dragging preserves the exact current occurrence and position.
  },
  onError: error => toast(errorMessage(error), true)
});
for (const kind of ['playlist', 'folder']) installReorderDrag({
  handleSelector: `.${kind}-reorder-handle`, itemSelector: `[data-collection-item="${kind}"]`, key: 'data-id', layout: 'grid',
  tailSelector: kind === 'playlist' ? '.new-card' : '[data-action="new-folder"]', scrollSelector: '#main',
  onActive: active => { collectionDragging = active; if (!active) render(); },
  onDrop: ids => mutate({ type: 'collection.reorder', collection: `${kind}s`, ids }),
  onError: error => toast(errorMessage(error), true)
});
