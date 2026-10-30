# Windows project

This repository contains Peach Music for Windows. The Android companion is maintained separately at https://github.com/PeachTheFox/peach-music-android.

Read docs/RELEASES.md before packaging. Every delivered app update uses the next minor version: after Windows 0.4.0 comes 0.5.0. Never overwrite a published archive, version tag or release asset. Documentation-only corrections can be committed without rebuilding or retagging the app.

Build candidates only in build/windows-candidate. Verify the candidate, then use npm run release:check and npm run release:publish. Run the unit tests and appropriate isolated Electron tests for source changes. Tests must never use the live portable installation or real music.

Keep personal libraries, music, signing material, generated dependencies and build output out of Git. Attach portable ZIPs to GitHub Releases. Use visibility-neutral descriptions and download instructions; do not change repository visibility without the user's request.

Older tags contain source recovered from their original Electron app.asar, not reconstructed development history. Complete build tooling, dependency lockfile and tests are retained starting at v0.4.0.
