# Peach Music for Windows 0.1.0

## Changes

- Initial portable Windows player for local audio with Tracks and Playlists views.
- Manual audio import and a portable Music folder, playlists, Favorites, playlist folders and editable track metadata.
- Custom track/playlist covers with crop and zoom, playback queue, shuffle, repeat, seek and volume.
- System-tray playback and portable library backup/restore with missing-track handling and a safety-backup option.

## Download and run

Download **Peach-Music-0.1.0-Windows-x64.zip** from this release's Assets. Extract the entire archive into a writable folder and open **Peach Music.exe**. Keep its supporting files together. Intended platform: Windows 11 x64; no installer is required.

The ZIP is **153,392,878 bytes** (about 153.4 MB). Extracted application files total **375,054,862 bytes**, before music, covers and library data. The distribution is unsigned.

## Upgrade

Export a library backup, then quit Peach Music through its tray menu. Replace the application files while retaining **Data, Music, Covers and Backups**. Alternatively, extract into a new folder and copy those four folders into it before starting. Music does not need to be re-imported.

Portable .peachbackup files contain library metadata and artwork, not audio. Copy the exact same music files separately for Android/Windows transfers. Use Windows 0.3.0 or newer for folder-cover transfers.

## Source and verification

This tag includes application JavaScript, styles, HTML, artwork, the runtime package manifest and startup instructions recovered from the original distributed ZIP/app.asar. The original development lockfile, build configuration and tests for this version were not retained. The source snapshot is preserved as shipped; complete build tooling starts at v0.4.0. These import commits do not reconstruct the original development history.

The original ZIP passed integrity checks, packaged-version inspection and a check for absence of personal library/music folders during migration to GitHub. It is preserved unchanged.

SHA-256:

```text
1323a8e450d8f62449e91b9090bb865a9392d255b3c5f3b083900d504e5110ac
```
