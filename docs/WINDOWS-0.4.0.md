# Peach Music for Windows 0.4.0

## Changes

- The queue shows the real shuffled order. Tapping, dragging, Play next, append and removal follow that order and preserve duplicate occurrences.
- Queue, exact shuffle order, current occurrence, position and mute state restore locally on reopening, paused.
- Playing equalizer indicators on track and queue covers, plus brief tab/folder/player transitions that respect reduced-motion settings.
- Add/remove playlists uses cover membership checkmarks, supports mixed multi-selection and stays synchronized with Favorites.
- Explicit Reorder/Done mode for playlist tracks with drag handles.
- Confirmed Delete from device and library removes the known portable Music copies and library/playlist/queue entries. Separate originals used for import remain intact.
- Separate immutable version directories and a guarded Windows release publisher.

## Download and run

Download **Peach-Music-0.4.0-Windows-x64.zip** from this release's Assets. Extract the entire archive into a writable folder and open **Peach Music.exe**. Keep its supporting files together. Intended platform: Windows 11 x64; no installer is required.

The ZIP is **153,402,745 bytes** (about 153.4 MB). Extracted application files total **375,095,204 bytes**, before music, covers and library data. The distribution is unsigned.

## Upgrade

Export a library backup, then quit Peach Music through its tray menu. Replace the application files while retaining **Data, Music, Covers and Backups**. Alternatively, extract into a new folder and copy those four folders into it before starting. Music does not need to be re-imported.

Portable .peachbackup files contain library metadata and artwork, not audio. Copy the exact same music files separately for Android/Windows transfers. Use Windows 0.3.0 or newer for folder-cover transfers.

## Source and verification

This tag contains the complete retained Windows 0.4.0 project: application source, locked dependencies, build configuration and tests. Application source and artwork were compared byte-for-byte with the original ZIP/app.asar and matched. The original release ZIP was not rebuilt for this upload.

The original ZIP passed integrity checks, packaged-version inspection and a check for absence of personal library/music folders during migration to GitHub. It is preserved unchanged.

SHA-256:

```text
566459ef2ca158108719a35d13e1a7280a998537a75bf429dd238deb9ebf727a
```
