# Windows verification

## Original Windows 0.4.0 release — 29 October 2026

- 18 library/queue tests passed: 14 library tests and four queue-state tests.
- All three Electron UI suites passed against both the development app and packaged 0.4.0 executable.
- Opening a generated 0.3.0 library with 0.4.0 retained its complete metadata, folder artwork, Favorites, order and audio hashes.
- Android/Windows backup fixtures passed in both directions, including folder-only artwork.
- ZIP integrity, version, packaged source, matching app.asar, startup instructions and absence of personal data were checked.

UI coverage includes MP3/WAV/FLAC/M4A import and playback, metadata/crop editing, sticky search, manual track/queue/collection dragging, playlist membership toggles, reduced motion, shuffled playback order, paused session restoration, portable audio deletion, backups, missing-track reconnection and tray playback. Dialog paths and audio are supplied by isolated synthetic test fixtures.

## Repository migration — 30 October 2026

All four original Windows ZIPs passed CRC/integrity checks and matched their previously recorded SHA-256 checksums. Version manifests were read from their app.asar bundles. The archives contain no Data, Music, Covers or Backups directories. Their original bytes are uploaded without rebuilding.

The current application source and artwork were compared with both the original working tree and the 0.4.0 app.asar and matched byte-for-byte. Older app-owned source files and runtime manifests were recovered directly from each release's app.asar; missing development tooling was not reconstructed.

Fresh-checkout dependency installation and regression results are recorded below after completion. The original archives' tested behavior is not changed by this repository migration.

## Scope

The supported/tested desktop platform is Windows 11 x64. Archives use the existing unsigned portable distribution. Tests generate their own audio and use isolated PEACH_DATA_DIR folders; they do not access a live portable library. No physical Android test or Android binary rebuild is involved in the Windows publication.

## Standalone checkout result

On 30 October 2026, a fresh `npm ci` installed the locked dependencies in the standalone Windows repository. All **18 unit/integration tests** passed, and all **three Electron UI suites** passed with generated, muted audio and isolated library data. `npm run build` successfully assembled a Windows x64 portable candidate. Production source/assets and startup instructions remained unchanged from the original workspace and release.

The freshly built candidate validates the retained build setup. GitHub releases use the original archived ZIPs, not this new candidate. Existing archives remain unchanged and are checked again before upload.
