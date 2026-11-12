# Peach Music backup format, version 1

The extension is `.peachbackup`. The container is ZIP. All JSON text is UTF-8. Entry names use `/` on every platform. Audio and absolute device paths MUST NOT appear in this archive.

## Entries

- `manifest.json`
- `artwork/<sha256>.<png|jpg|webp>` for every referenced cover, once each

An exporter must include every referenced artwork file. Importers must reject unknown or duplicate entry names, invalid schemas, missing artwork, inconsistent artwork hashes, and unsupported format versions before replacing the library. No entry is extracted using an archive-controlled filesystem path.

## Manifest

```json
{
  "format": "peach-music-backup",
  "version": 1,
  "createdAt": "2026-10-23T15:00:00.000Z",
  "fingerprint": "sha256-file",
  "library": {
    "schemaVersion": 1,
    "tracks": [],
    "playlists": [{
      "id": "favorites",
      "name": "Favorites",
      "folderId": null,
      "cover": null,
      "trackIds": []
    }],
    "folders": [],
    "settings": {"shuffle": false, "repeat": "off", "volume": 0.75}
  }
}
```

Each track has:

| Field | Meaning |
| --- | --- |
| `id` | Lowercase 64-character SHA-256 hex of the entire audio file, including tags |
| `title`, `artist`, `album` | Editable strings, at most 1,000 characters each |
| `filename` | Original basename, for diagnostics only; never used as a path or authoritative match |
| `duration` | Nonnegative finite seconds |
| `addedAt` | Original date added, milliseconds since Unix epoch |
| `cover` | `null` or an artwork filename whose hash matches the image bytes |

Playlist IDs are stable UUIDs, except for the required `favorites` ID. Display names are editable and do not determine special behavior. Track IDs in a playlist must be unique and must exist in `tracks`. Their array order is the user's playback order. A track may belong to several playlists.

Playlist array order determines order within each folder and at the root. Each playlist has a `folderId` referencing a folder, or `null` for the root. Folders have stable `id` and editable `name`. Folder array order is significant. Version 1 supports one folder level. Names have a 200-character limit.

Android 0.2.0 and Windows 0.3.0 support optional `folders[].cover`, using the same `null` or content-addressed artwork filename as tracks and playlists. Missing fields in older archives normalize to `null`. Exporters include folder artwork even when no track or playlist references it, and importers validate its path, hash and presence. The container/schema version remains 1. Windows 0.2.0 accepts these archives but discards folder covers; use Windows 0.3.0 or later to preserve them through a round trip.

Starting with app 0.2.0, playlists also export optional `sort` and `trackAddedAt` fields. `sort` is `manual` (the default for older archives), `newest`, `oldest`, `title`, `artist`, `album`, or `duration`. It controls display/playback ordering without modifying the manual `trackIds` array. `trackAddedAt` maps each member track ID to its playlist-addition time in Unix milliseconds. Missing older timestamps normalize to zero, with ties retaining manual order. Newly added tracks are prepended to `trackIds`; duplicate additions do not move existing tracks. The Favorites heart follows the same insertion behavior. These additive fields keep format version 1 and existing backup imports compatible.

Favorites is an ordinary playlist with the stable identity `favorites`; heart state is derived from its `trackIds`. Its name, artwork, folder, and track order are preserved.

`settings.repeat` is `off`, `all`, or `one`. Shuffle is a boolean. Desktop volume is a 0–1 number, exported for format compatibility but retained locally on restore. Android should ignore volume. The queue and playback position are session state and are not exported.

## Matching and restore contract

1. Validate archive and library fully. Read and verify every referenced cover.
2. Scan/revalidate local audio inventory and match tracks by full-file SHA-256 only. Do not match by filename, title, or artist. Do not let imported metadata overwrite backup metadata when relinking.
3. Preview incoming track/playlist/folder counts and the full missing-audio list.
4. Offer a local safety backup of the current library, enabled by default. If requested and backup writing fails, abort replacement.
5. Persist the incoming library as a replacement while keeping device audio files. **Show as missing** retains missing track records and references, allowing identical audio to reconnect later. **Ignore missing files** checks local music folders at confirmation and omits unmatched tracks and their playlist references. Keep playlist and folder metadata and the order of retained tracks.

Never embed platform-local paths in the portable library. The desktop keeps the mapping from relative audio paths to hashes in `Data/files.json`. Android uses persisted Storage Access Framework URIs in a separate local inventory.

Current import limits: archive and total uncompressed content at most 512 MB, each cover at most 20 MB, manifest at most 64 MB, up to 100,000 tracks/playlists/folders per collection. Libraries exported above these limits need a future format/implementation revision before import.
