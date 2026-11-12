# Peach Music for Windows

A portable, offline music player for Windows 11 x64, with a dark peach/pink interface, editable library metadata and backups shared with [Peach Music for Android](https://github.com/PeachTheFox/peach-music-android).

**[Download Windows 0.5.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.5.0)** · [All releases](https://github.com/PeachTheFox/peach-music-windows/releases) · [User guide](docs/WINDOWS.md) · [Build from source](docs/DEVELOPMENT.md)

## New in 0.5.0

When restoring a backup, choose **Show as missing** to keep entries or **Ignore missing files** to omit unmatched tracks from the library and playlists.

## Features

- Play local MP3, WAV, FLAC, M4A, AAC, OGG and OPUS files. Codec support depends on the format; MP3 is the primary format.
- Import files/folders, drag audio into the app, or put files directly into its portable Music folder and scan. Imported files are copied; separate originals are kept.
- Tracks, playlists, Favorites and playlist folders; pinned search, sorting and manual drag ordering.
- Edit titles, artists and albums inside the library without rewriting audio tags. Set cropped custom covers for tracks, playlists and folders.
- Compact/full player, seek, previous/next, volume/mute, shuffle, repeat and a draggable queue that reflects actual shuffled playback order.
- Playing indicators, short transitions and an Add/remove playlists chooser with cover membership checkmarks.
- Background playback in the system tray. Saved queue/order/position restores paused after reopening.
- Portable `.peachbackup` archives for metadata, artwork, Favorites, playlist/folder order and sort preferences, with missing-track handling and a safety copy before replacement.
- Confirmed deletion of audio inside the portable Music folder together with its library entries. Separate imported originals are preserved.

No account, streaming service or network connection is required to use the app. There is no installer; application data stays alongside the executable.

## Download and start

1. Open [Windows 0.5.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.5.0) and download **Peach-Music-0.5.0-Windows-x64.zip** under Assets.
2. Extract the entire ZIP into a writable folder. Open **Peach Music.exe**, keeping its supporting files together.
3. Choose **Import music**, import a folder in **Library settings**, drag files into the app, or copy audio into its **Music** folder and scan.

The download is about **153.4 MB**; extracted application files occupy about **375.1 MB**, before your music, covers and library data. Windows ZIP releases are unsigned. See each release's checksum asset to verify your download.

## Upgrade and keep your library

Export a backup and quit through the tray menu. Replace application files while keeping **Data, Music, Covers and Backups**. You can also extract to a new folder and copy those four folders before opening the new version.

Closing the window leaves playback running in the tray. Use the tray menu's **Quit** action to exit before replacing files.

## Backups between Windows and Android

Export a `.peachbackup`, transfer the exact same audio files separately, and restore on the other device. Tracks match by SHA-256 of their complete audio-file contents, so paths and names may differ. Backup restore replaces library organization after validation and offers a safety copy first. Tracks kept with **Show as missing** can reconnect later.

Backups contain metadata and covers, never music. They cannot recover deleted audio. The active queue, resume position and local device paths stay on their own device. Use Windows 0.3.0 or newer for folder covers; Windows 0.4.0 supports the current shared library format. See the [user guide](docs/WINDOWS.md) and [backup specification](docs/BACKUP-FORMAT.md).

## Versions

| Version | Main change |
| --- | --- |
| [0.5.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.5.0) | Choose how to handle missing files on restore |
| [0.4.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.4.0) | Shuffled queue/session restore, membership toggles, indicators, animations and audio deletion |
| [0.3.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.3.0) | Draggable queue/collections, folder covers and player layout improvements |
| [0.2.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.2.0) | Playlist/navigation fixes, mute, sticky search, sorting and smooth track dragging |
| [0.1.0](https://github.com/PeachTheFox/peach-music-windows/releases/tag/v0.1.0) | Initial portable Windows player |

Each release includes its original portable ZIP, change notes, version record and SHA-256 checksum. Source snapshots for 0.1.0–0.3.0 were recovered from the shipped Electron packages; their original development tooling was not retained. **The complete buildable project starts at v0.4.0.** Future releases use new tags and version numbers; existing downloads are preserved.

## Development

Use Node.js 24+ on Windows. See [build/test instructions](docs/DEVELOPMENT.md), [verification](docs/VERIFICATION.md) and [release policy](docs/RELEASES.md). Android source and APKs are maintained in the [Android repository](https://github.com/PeachTheFox/peach-music-android).

The repository contains application source and synthetic test generators, with no personal music or library data. Dependencies and build output are installed/generated locally; downloadable ZIPs are attached to Releases.
