# Peach Music for Windows 0.2.0

## Changes

- Creating a playlist keeps the all-playlists screen open; playlists and folders are grouped directly below the sidebar Playlists tab.
- Click a cover or title to play from that track in both Tracks and playlist views. The volume icon toggles mute without losing the slider level.
- Search spans the content tab and remains pinned while scrolling. Decorative slogans and filler text were removed.
- New playlist additions appear first. Per-playlist sorting preserves manual order and playlist-specific addition dates in backups.
- Track dragging moves the whole row, animates neighboring rows around an insertion gap, scrolls at edges and supports Escape cancellation.

## Download and run

Download **Peach-Music-0.2.0-Windows-x64.zip** from this release's Assets. Extract the entire archive into a writable folder and open **Peach Music.exe**. Keep its supporting files together. Intended platform: Windows 11 x64; no installer is required.

The ZIP is **153,395,519 bytes** (about 153.4 MB). Extracted application files total **375,065,374 bytes**, before music, covers and library data. The distribution is unsigned.

## Upgrade

Export a library backup, then quit Peach Music through its tray menu. Replace the application files while retaining **Data, Music, Covers and Backups**. Alternatively, extract into a new folder and copy those four folders into it before starting. Music does not need to be re-imported.

Portable .peachbackup files contain library metadata and artwork, not audio. Copy the exact same music files separately for Android/Windows transfers. Use Windows 0.3.0 or newer for folder-cover transfers.

## Source and verification

This tag includes application JavaScript, styles, HTML, artwork, the runtime package manifest and startup instructions recovered from the original distributed ZIP/app.asar. The original development lockfile, build configuration and tests for this version were not retained. The source snapshot is preserved as shipped; complete build tooling starts at v0.4.0. These import commits do not reconstruct the original development history.

The original ZIP passed integrity checks, packaged-version inspection and a check for absence of personal library/music folders during migration to GitHub. It is preserved unchanged.

SHA-256:

```text
8946e2a25f56154ba9ad29e503b6f40ee0742bdd88d3fe03c3a228fcc046309e
```
