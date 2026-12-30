# Peach Music for Windows — user guide

## Run the portable app

1. Download `Peach-Music-0.6.0-Windows-x64.zip` from [the latest Windows release](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.6.0) and extract it into a writable folder.
2. Open **Peach Music.exe**. Keep all the supporting application files together.
3. Choose **Import music**, import a folder from **Library settings**, drag files into the window, or drop files directly into the app's **Music** folder.

Imported audio is **copied**, not moved. The app never retags your original audio. Embedded tags and covers supply the initial details; custom titles, artists, albums, and artwork are saved in the library.

Supported import extensions: MP3, WAV, FLAC, M4A, AAC, OGG, OPUS. Decoding depends on the audio codec; an error is shown for unsupported or damaged media. MP3 is the primary format.

## Organization

- **Tracks:** newest first by default; sort by title, artist, album, or age; search titles, artists, and albums. Select several tracks to add them to a playlist or queue.
- **Playlists and folders:** create, rename, arrange, and group into one level of folders. Click **Reorder** above the playlist grid to reveal handles on cards and folder buttons; drag to arrange, then click **Done**. Filtering to a folder reorders only its playlists. Sidebar dragging still moves playlists into folders or back to the root drop area.
- **Folder covers:** set a custom image through Folder options or the selected folder's cover. Crop and zoom just like playlist covers. Artwork appears in the sidebar and folder buttons and travels in backups.
- **Inside a playlist:** new tracks are added at the top. Choose Manual order, Recently added, Oldest first, Title, Artist, Album, or Duration. Sort choices are saved per playlist and included in backups; returning to Manual order restores your arrangement. Recently added uses the date added to that playlist, not the library import date. Old entries without a recorded playlist date retain their relative order when tied.
- **Drag ordering:** click Reorder inside a playlist to switch to Manual order and enable handles, then drag a track's grip. The entire row follows the pointer and neighboring rows animate around an insertion gap. Drag near the list edge to scroll; Escape cancels. Click Done to hide the handles.
- **Playlist creation:** creating a playlist returns to the all-playlists screen. The sidebar nests playlists and folders immediately below Playlists.
- **Favorites:** a regular, editable playlist connected to the heart button. Add tracks through either route, reorder them, change its name or cover, or move it into a folder. The special playlist itself cannot be deleted.
- **Track playback and edits:** click the cover play button or track title to start that list from the selected track. Use Track options → Edit details & cover for editing. Covers support pan and zoom cropping. Playlists without artwork use a placeholder.
- **Automatic track artwork:** `Covers/Song.jpg` matches a track originally named `Song.mp3`. A same-basename image beside a file, or `cover.jpg` in its album folder, also supplies an initial cover. PNG, JPEG, and WebP are supported. Existing covers are kept; use the editor to replace them.

## Playback

Play/pause, previous/next, seek, volume, shuffle, repeat all/one, and an editable queue. Click the volume icon to mute/unmute without losing the slider level. Increasing the slider unmutes. Open the queue from the bottom-right controls or full track view. Queue rows show covers; click to play from that occurrence, or drag a handle to reorder without interrupting playback. Queue changes do not modify playlists. Click the player artwork or title for the full track view, with a fixed three-line title area and direct Like, Add/remove playlists and Queue buttons. Search spans the content tab and stays pinned while scrolling.

The queue shows the actual playback order in shuffle mode. Dragging, Play next, adding/removing entries and clicking a row all use that displayed order; switching shuffle off restores the normal order without restarting the current occurrence. A cover equalizer indicates the current track in lists and the queue, and rests while paused. Tab and player changes use brief transitions that respect reduced-motion settings.

Add/remove playlists displays playlist covers and membership checkmarks. Click a checked playlist to remove the selected tracks, or an unchecked playlist to add them. For a mixed multi-selection, the first click adds the missing selected tracks; the next removes all selected tracks. Favorites stays linked to the heart buttons.

Delete from device and library asks for confirmation and lists the known audio copies in the portable Music folder. Confirming permanently deletes those files and removes the track from playlists and the queue. Separate original files used for import are preserved. Changed files are refused; if a deletion fails, the entry and remaining copies are kept. Backups contain metadata and covers, so they cannot recover deleted audio.

Closing the window leaves playback running in the system tray. Double-click the tray icon to reopen, or choose **Quit** from its menu. **Library settings** also has a Quit button. Minimize uses the Windows taskbar.

Keyboard: Space for play/pause; Ctrl+Left/Right for previous/next; Ctrl+K for search. OS media controls are exposed through Media Session when available.

## Backup and restore

Open **Backup & restore**. Export creates a `.peachbackup` ZIP containing track metadata, dates added, playlist membership and order, playlist order, folder order, favorites, and all referenced covers. Audio files are deliberately excluded.

To move a library to another device:

1. Export a backup on the source device.
2. Copy the exact same audio files to the destination and import them.
3. Restore the backup on the destination. Choose **Show as missing** to retain entries for later reconnection, or **Ignore missing files** to omit tracks without matching audio. Use the optional safety backup to preserve the existing organization first.

Restore **replaces** the organization. It keeps audio on disk. Tracks kept with **Show as missing** reconnect when identical audio is later imported. Files are identified with SHA-256 of their complete contents, so renaming or moving a file is fine. Retagging, transcoding, or downloading a different copy changes its identity. Duplicate identical files represent one library track.

The same format works in either direction between Windows and Android; see [backup format](BACKUP-FORMAT.md). Compatibility tests cover both directions, including an archive exported through the Android release app and restored using the Windows library code. Volume stays local to each device. Repeat/shuffle preferences travel with the backup. The active playback queue, its exact shuffled order, current occurrence, position and mute state are saved locally in Data/runtime and reopen paused. They are not part of library backups.

## Portable storage

All data lives beside the executable:

| Folder | Contents |
| --- | --- |
| `Music` | Imported audio and files copied in manually |
| `Covers` | Optional source images for automatic cover matching |
| `Data/library.json` | Metadata, playlists, folders, preferences |
| `Data/library.previous.json` | Previous saved library state |
| `Data/files.json` | Device-local audio locations and scan cache |
| `Data/artwork` | Content-addressed cover images |
| `Data/runtime` | Local application runtime storage |
| `Backups` | Suggested export destination and pre-restore safety backups |

Library writes use a temporary file and rename. Malformed library files stop startup with a recovery message instead of silently resetting your library. Malformed backups are rejected before replacement. Referenced cover bytes are verified against their hashes. The backup import has a 512 MB archive/uncompressed limit and a 20 MB limit per image.

To upgrade, export a backup, quit the app through its tray menu, then replace the application files while keeping `Music`, `Covers`, `Data`, and `Backups`.

## Playlist search

When you search inside a playlist and play a matching track, playback starts there and continues through the full playlist. The search still filters what you see. Search in Tracks still queues the matching tracks.
