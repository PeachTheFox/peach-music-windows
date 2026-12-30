<p align="center">
  <img src="assets/icon.png" width="96" alt="">
</p>

<h1 align="center">Peach Music for Windows</h1>

<p align="center">Bring your player and library along in one folder. No installer or account required.</p>

<p align="center">
  <strong><a href="https://github.com/PeachTheFox/peach-music-windows/releases/download/v0.6.0/Peach-Music-0.6.0-Windows-x64.zip">Download 0.6.0 · ZIP · 153.49 MB</a></strong><br>
  Windows 11 x64 · Unsigned portable build
</p>

<p align="center">
  <a href="docs/WINDOWS.md">User guide</a> ·
  <a href="https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.6.0">Release notes and checksums</a> ·
  <a href="docs/DEVELOPMENT.md">Build from source</a> ·
  <a href="https://github.com/PeachTheFox/peach-music-android">Get Peach for Android</a>
</p>

## Start listening

1. Extract the entire ZIP into a writable folder and open **Peach Music.exe**. Keep the supporting files together.
2. Drag files into the player or choose **Import music**. Peach copies imports into **Music** and leaves separate originals alone. You can also put files directly in **Music** and scan.
3. Pick a track. Closing the window keeps the player in the tray. Choose **Quit** in the tray menu to exit.

**Upgrading?** Export a backup and quit first. Extract the new version into a fresh folder and copy **Data**, **Music**, **Covers** and **Backups** over before you launch it. Deleting a track from disk removes the copy inside **Music**.

## Make the library yours

| | What you can do |
| --- | --- |
| Library | Search tracks, mark Favorites and drag playlists and folders into order. |
| Artwork | Crop covers for tracks, playlists and folders. Edit titles, artists and albums without changing audio tags. |
| Playback | Switch between compact and full players, shuffle or repeat, and rearrange the queue in playback order. |

Supported formats include MP3, WAV, FLAC, M4A, AAC, OGG and OPUS. Playback depends on the codec.

## Move between Android and Windows

Export a `.peachbackup` and copy your audio files separately. Scan or import the files on the other device, then restore the backup. Peach matches identical audio by file contents, even if names and paths change.

Backups include metadata, artwork, Favorites, playlists, folder order and sorting preferences. **They contain no audio** and cannot recover deleted files. Keep them private. The queue and resume position stay on each device.

Restore replaces your library organization. Save a safety copy first, then choose how to handle missing audio.

- **Show as missing** keeps entries and playlist memberships so you can reconnect files later.
- **Ignore missing files** leaves unmatched tracks out of the restored library and playlists.

See the [backup format](docs/BACKUP-FORMAT.md) for compatibility details.

## Versions

| Version | Main change |
| --- | --- |
| [0.6.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.6.0) | Start the full playlist from a search result |
| [0.5.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.5.0) | Choose how to handle missing files on restore |
| [0.4.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.4.0) | Shuffled queue/session restore, membership toggles, indicators, animations and audio deletion |
| [0.3.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.3.0) | Draggable queue/collections, folder covers and player layout improvements |
| [0.2.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.2.0) | Playlist/navigation fixes, mute, sticky search, sorting and smooth track dragging |
| [0.1.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.1.0) | Initial portable Windows player |

Each release includes its original portable ZIP, change notes, version record and SHA-256 checksum. Source snapshots for 0.1.0–0.3.0 were recovered from the shipped Electron packages; their original development tooling was not retained. **The complete buildable project starts at v0.4.0.** Future releases use new tags and version numbers; existing downloads are preserved.

## Development

Use Node.js 24+ on Windows. See [build/test instructions](docs/DEVELOPMENT.md), [verification](docs/VERIFICATION.md) and [release policy](docs/RELEASES.md). Android source and APKs are maintained in the [Android repository](https://github.com/PeachTheFox/peach-music-android).

The repository contains application source and synthetic test generators, with no personal music or library data. Dependencies and build output are installed/generated locally; downloadable ZIPs are attached to Releases.
