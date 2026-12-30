# Windows 0.6.0 verification

All 19 unit tests passed. The packaged executable passed the playlist search regression using generated audio. Clicking or double-clicking a filtered track started playback at that track in the full playlist, and Tracks search still queued its matches. A synthetic library opened in 0.5.0 retained the same tracks and playlists after opening it in 0.6.0.
# Windows 0.5.0 verification

All 19 unit and integration tests passed. The restore regression covers changes to matching audio after preview, retained track order, Favorites, safety backup and later scanning as a new track. Both missing-file choices passed in the final packaged Windows executable with synthetic audio.

# Windows 0.4.0 verification

Verified on Windows 11 x64, 29 October 2026.

## Results

- 18 unit/integration tests passed: 14 library tests and 4 queue-state tests.
- All three desktop UI suites passed against the development app and the packaged Windows 0.4.0 executable. The packaged run also checks that membership badges overlap the playlist cover.
- A generated library was opened with the published Windows 0.3.0 executable, then reopened with the 0.4.0 candidate. The complete library snapshot matched, including edits, Unicode, folder artwork, Favorites and ordering. All audio hashes remained intact.
- Existing Android interoperability fixtures passed against the current Windows library code, including an actual Android release export with folder-only artwork. The normalized metadata and artwork bytes matched. Backup format remains version 1; no new Android binary or emulator test was needed for this Windows release.
- ZIP integrity, packaged version, bundled source, matching app.asar in the ZIP and tested folder, versioned upgrade instructions and absence of personal data were checked before publication.

## New behavior covered

Playlist membership tests cover existing checkmarks, playlist covers, repeated add/remove without closing, mixed multi-selection and synchronized Favorites hearts. Queue tests cover the visible shuffle permutation, toggling shuffle, exact duplicate occurrence identity, pointer dragging without seek/reload, Play next, append, clicking, removal, repeat, and restart at the saved paused position. Cover indicators update for play and pause, and reduced-motion settings disable their animation and navigation transitions.

Deletion tests use only generated WAV files: confirmation preview is non-destructive, Cancel preserves files, confirmed deletion removes every known portable copy and playlist/queue references, and a later scan does not recreate the entry. Separate imported originals remain unchanged. Unit tests also cover changed-file refusal, changed file sets, outside-Music paths, missing audio and a simulated partial filesystem failure followed by successful retry.

## Existing behavior covered

MP3/WAV/FLAC/M4A import and playback; MP3 metadata/artwork; seek, pause and mute; playlist creation and grouping; sorting and manual order; explicit track reorder mode; full-row dragging with insertion gap, edge scroll and Escape; metadata and cover cropping; playlist/folder reordering and folder artwork; stable long-title layout; sticky search; backup export/preview/replacement/safety copy/missing-file reconnection; closing to tray and restart persistence.

## Evidence and limits

Logs and screenshots are in `test-output/v0.4.0`: `packaged-smoke.log`, `packaged-updates.log`, `packaged-parity.log`, `upgrade.log` and `upgrade.json`. The membership chooser, full player and queue screenshots were visually inspected. File dialogs are supplied by the test harness; the application's production import, crop, export and restore code handles the selected files. Test audio is muted, and every app launch uses an isolated PEACH_DATA_DIR. The user's live installation and music are not used or modified. Windows binaries retain the existing unsigned portable distribution setup.

Publication writes a new `release/0.4.0` directory. The publisher rejects an existing version directory; previous Android and Windows archives are checked against the hashes captured before work. Release size and checksum are recorded in the receipt next to the archive.
