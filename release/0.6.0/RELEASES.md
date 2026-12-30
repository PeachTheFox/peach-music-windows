# Windows release policy

Every delivered app update uses the next minor version: after Windows 0.4.0 comes 0.5.0. Windows and Android versions advance independently. Documentation-only corrections do not require rebuilding or retagging an existing app.

Never replace a published ZIP, version tag, checksum or release asset. Keep the original archives unchanged. Do not package Data, Music, Covers, Backups, test output, credentials or signing material.

1. Bump package.json and the root version in package-lock.json, update portable/START-HERE.txt, add docs/WINDOWS-<version>.md and update the user guide/verification.
2. Run appropriate tests and `npm run build`. Candidates belong in build/windows-candidate, never directly in release.
3. Verify the packaged app, ZIP integrity and an update with synthetic data. Run `npm run release:check`, then `npm run release:publish`.
4. Commit source, documentation, release/<version>/release.json and SHA256.txt. ZIPs and unpacked applications are ignored by Git.
5. Tag the verified source commit v<version> and push it. Create a separate GitHub Release with the original ZIP, checksum, version record and release notes. Verify uploaded bytes before marking it latest.

The publisher refuses existing version directories and requires the next minor version. Existing metadata directories establish history even in a fresh clone; release ZIPs are downloaded from GitHub Releases.

## Imported versions

Windows 0.1.0, 0.2.0, 0.3.0 and 0.4.0 were archived unchanged on GitHub. Each ZIP passed integrity, version and checksum checks. App-owned src/assets/runtime package.json and startup instructions for older versions were recovered from the original release packages; no dependency tree or personal data was imported into Git.

Import commits record those recovered snapshots rather than reconstructing the development timeline. Complete retained development source, lockfile, build configuration and tests start at v0.4.0.
