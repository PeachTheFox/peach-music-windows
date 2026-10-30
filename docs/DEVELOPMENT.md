# Develop and build the Windows app

Use Node.js 24+ and npm on Windows 11 x64. The repository includes a dependency lockfile and pins Electron 45.0.0, electron-builder 26.15.3 and the test dependencies. No .NET or Rust installation is required.

From the repository root:

```powershell
npm ci
npm start
```

Development data is created in local portable folders and ignored by Git. Do not point development/test runs at a live music installation.

## Tests

```powershell
npm test
npm run test:ui
```

The 18 unit/integration tests cover library persistence, replacement restores, safety backups, missing audio, artwork, sorting, deletion and queue state. Electron UI tests generate synthetic WAV/MP3/FLAC/M4A audio in isolated test-output folders and mute playback. Development-only FFmpeg creates these fixtures and is not shipped in the application.

## Build a candidate

```powershell
npm run build
```

This creates a Windows x64 ZIP and an unpacked candidate in build/windows-candidate. It does not replace published releases. The current distribution is unsigned. Use the packaged executable with the same UI tests:

```powershell
$env:PEACH_TEST_EXECUTABLE = (Resolve-Path 'build/windows-candidate/win-unpacked/Peach Music.exe').Path
npm run test:ui
Remove-Item Env:PEACH_TEST_EXECUTABLE
```

The optional test/electron-upgrade.cjs checks the original 0.3.0 executable against a 0.4.0 candidate using generated data. To reproduce that historical check, download/extract 0.3.0 into release/0.3.0/win-unpacked, build the 0.4.0 candidate, then run `node test/electron-upgrade.cjs`. It is not part of the default test command.

## Publish a new version

Read [release policy](RELEASES.md), bump to the next minor version, update release notes and verify the new candidate. Then run:

```powershell
npm run release:check
npm run release:publish
```

The publisher refuses existing version directories and validates the version, ZIP, packaged app bundle, startup instructions and absence of personal data. Version records from previous releases are committed so this guard also works in a fresh clone.

## Architecture

- src/main.cjs owns the Electron main process, tray, dialogs and restricted IPC/custom protocols.
- src/preload.cjs exposes a narrow bridge to the isolated, sandboxed renderer.
- src/library.cjs stores portable metadata and a separate local file index, imports audio, validates backups and manages artwork and confirmed deletion.
- src/renderer/ contains the UI, playback state and drag ordering. The player uses browser audio; the app does not ship the development FFmpeg binary.
- Data, Music, Covers and Backups live beside the portable executable. Automated tests use an isolated PEACH_DATA_DIR.

Current source and artwork match the original 0.4.0 app.asar byte-for-byte. Earlier tags contain recovered runtime source and startup instructions; no historical lockfile, development dependencies or build configuration has been invented for them.
