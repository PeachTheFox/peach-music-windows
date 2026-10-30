# Peach Music for Windows 0.3.0

## Changes

- Queue covers, direct row playback and smooth drag handles, preserving the current occurrence and position, including duplicates.
- Reorder/Done modes for playlist cards and folder buttons; folder filtering preserves other playlists and membership.
- Custom cropped folder covers in the sidebar, folder buttons and heading, preserved in Android/Windows backup round trips.
- Stable three-line full-player titles with direct Like, Queue and Add to playlist buttons; larger playlist chooser covers.
- Removing the current queue item while paused keeps playback paused.

## Download and run

Download **Peach-Music-0.3.0-Windows-x64.zip** from this release's Assets. Extract the entire archive into a writable folder and open **Peach Music.exe**. Keep its supporting files together. Intended platform: Windows 11 x64; no installer is required.

The ZIP is **153,399,129 bytes** (about 153.4 MB). Extracted application files total **375,080,768 bytes**, before music, covers and library data. The distribution is unsigned.

## Upgrade

Export a library backup, then quit Peach Music through its tray menu. Replace the application files while retaining **Data, Music, Covers and Backups**. Alternatively, extract into a new folder and copy those four folders into it before starting. Music does not need to be re-imported.

Portable .peachbackup files contain library metadata and artwork, not audio. Copy the exact same music files separately for Android/Windows transfers. Use Windows 0.3.0 or newer for folder-cover transfers.

## Source and verification

This tag includes application JavaScript, styles, HTML, artwork, the runtime package manifest and startup instructions recovered from the original distributed ZIP/app.asar. The original development lockfile, build configuration and tests for this version were not retained. The source snapshot is preserved as shipped; complete build tooling starts at v0.4.0. These import commits do not reconstruct the original development history.

The original ZIP passed integrity checks, packaged-version inspection and a check for absence of personal library/music folders during migration to GitHub. It is preserved unchanged.

SHA-256:

```text
018ff05f23f488435de2e2ec95b5d9b5d520181f485b868afec40150d07ad7d0
```
