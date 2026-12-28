# Arc Timeline Diary Reader - Changelog

## Build 02.307 (2026-12-28)

### Analysis — visit counts stay correct after updates and rebuilds
- **Fixed: clicking Rebuild while an import was still updating in the background counted visits twice.**
- **Fixed: re-importing a day that was already in the database removed its visits from the Locations analysis** until the next Rebuild.
- To correct existing data, click **Rebuild** on the Analysis page.

## Build 02.306 (2026-12-28)

### Import — GPS no longer lost for some years of Arc Editor backups
- **Fixed: importing an Arc Editor backup in Safari dropped the GPS points from most trips in 2016, 2017, 2021, 2022 and 2023.** Arc Editor numbers its weekly sample files differently from Arc Timeline in years that start on a Friday, Saturday or Sunday, and the import looked in the wrong neighbouring weeks. To restore the points, re-import the backup with "Force rescan" selected, then click **Rebuild** on the Analysis page.

## Build 02.305 (2026-12-28)

### Analysis — each day counts only its own hours
- **Overnight and multi-day visits now add only the hours that fall within each day.** Previously the visit's full length was added to every day it touched, so time at home could exceed 24 hours a day. Stationary totals and time per location will drop after a re-import or rebuild.
- **Fixed: the Rebuild button removed stationary time from the activity stats**, and counted each day of a multi-day stay as another visit in the location totals.
- To update existing data, click **Rebuild** on the Analysis page. If you import with Safari, first re-import your backup with "Force rescan" (see 02.304).

## Build 02.304 (2026-12-28)

### Import — overnight visits restored in the Safari backup import
- **Fixed: the file-based backup import (used by Safari) filed overnight and multi-day visits only under the day they started.** The following morning looked blank, and days spent entirely in one place were missing. Visits now appear on every day they cover, as they already did with the folder-based import. **To repair existing data, re-import your backup with "Force rescan" selected.**
- **Fixed: incremental Safari imports replaced a changed day with only its changed items**, dropping the rest of that day. They are now merged with what's already stored, and existing items keep their GPS.
- Fixed: the folder-based import could hang on multi-day visits in timezones more than 12 hours ahead of UTC (e.g. New Zealand in summer).

### Analysis — safe rebuild matches the normal update
- **Fixed: the safe rebuild left out stationary time and counted overnight stays as a new visit each day.** Both now share one calculation. As a result a safe rebuild also includes "Unnamed Location" and "Data Gap" entries, as imports already did.

## Build 02.303 (2026-12-13)

### Import guidance — the Reader as a companion to Arc
- **Start screen:** the Import Backup tab now comes first, and its panel says it's recommended: it reads the backup Arc keeps in iCloud, with the full, up-to-date history, and can be re-imported any time to pick up new days. The JSON panel points Arc users to the backup import.
- **Manual:** "Importing Your Data" now explains that the Reader is a companion to Arc, recommends importing Arc's backup, and lists the backup methods before JSON. JSON steps updated for `.json` files and the 02.302 import behaviour.
- **README:** new paragraph describing the Reader as a companion to Arc rather than a replacement.

## Build 02.302 (2026-12-13)

### Import — daily JSON files no longer skipped after the first import
- **Fixed: importing more daily JSON files after a first import silently skipped them.** The JSON import only processed files modified since the last import, so files with old modification dates (e.g. Arc exports downloaded or copied years ago) were treated as "unchanged" even when their days had never been imported. Days not yet in the database are now always imported; the modified-date check only applies to days already imported.
- **Plain `.json` daily files are now accepted** as well as `.json.gz`. Previously only gzipped files were recognised ("No valid daily JSON files found").

### User manual — table of contents links work again
- **Fixed: clicking a table of contents entry in the in-app User Manual did nothing.** The markdown renderer (marked v5+) no longer generates heading ids, so the `#anchor` links had no targets. The doc viewer now assigns GitHub-style heading ids itself.
- Links between the bundled docs (e.g. README → MANUAL.md#optional-mapbox-token) now open in the doc viewer at the right section.

### Diary reader
- The × button that closes the diary reader now has a tooltip explaining it returns to the start screen (import more files, clear data, settings).

## Build 02.301 (2026-12-09)

### Mapbox — usage notification tip
- **Mapbox token help text now links to Mapbox's usage notifications page**, so users can get an email from Mapbox before they reach their free tile allowance (Mapbox has no spending cap once a card is added). Also links to the Mapbox Statistics page for checking current usage.

## Build 02.300 (2026-12-09)

### Maps — optional CARTO key
- **New "CARTO Street Map" setting on the start screen.** For users who got used to CARTO's look (the default until 02.298) and prefer it to the new Esri default, without having to move to Mapbox. Users who prefer CARTO's light street map can get a free key at carto.com/basemaps/apikey (email only — no account, password or card; free for personal use up to 5M tiles/month) and paste it in. Street maps then use CARTO again everywhere: diary map, AI Chat map, analysis heatmap, location maps (Voyager / Voyager no-labels, as before 02.298) and PNG/PDF map exports.
- **Tile priority:** Mapbox token → CARTO key → keyless Esri. Saving or clearing the CARTO key rebuilds an open diary map's tiles immediately.
- The Mapbox and CARTO fields now share one save/status implementation in app.js instead of Mapbox-only code.
- Start screen notice, README, MANUAL (new "Optional: CARTO Key" section, privacy tables), ACKNOWLEDGEMENTS and in-app credits updated.

## Build 02.299 (2026-12-09)

### Notices about the map provider change
- **Start screen notice** explaining that the free street map moved from CARTO to Esri because CARTO began requiring an API key, with a link to the v02.298 release. Dismissible (remembered in localStorage) and stops showing automatically after 1 March 2027.
- **README notice** with the same explanation; README "Current Build" line brought up to date.

## Build 02.298 (2026-12-09)

### Maps — fix "API KEY REQUIRED" street map for users without a Mapbox token
- **CARTO now requires an API key for its basemaps.** Keyless requests still succeed but every tile is an image reading "API KEY REQUIRED", so anyone without a Mapbox token saw their routes drawn over a watermark instead of a street map. Users with a Mapbox token never hit CARTO and were unaffected.
- **Street map fallback switched to Esri World Street Map** everywhere CARTO was used: the diary map, AI Chat map, analysis heatmap, location maps (multi-location view uses Esri World Light Gray Base, a label-free equivalent of CARTO Voyager no-labels), PNG/PDF map exports, and the demo page. Esri needs no key, sends CORS headers (canvas exports keep working), works from `file://`, and its host was already allowed by the pages' Content Security Policy.
- **Mapbox token help text** on the start screen and in MANUAL.md now explains that maps work without a token, and spells out Mapbox's limits: a card-free trial (about 20,000 tile requests/month) and no spending cap once a card is added.
- Credits, README, MANUAL and ACKNOWLEDGEMENTS updated to list Esri as the street map provider.

## Build 02.297 (2026-07-22)

### Photo viewer — Fit button always fits (no longer a toggle)
- **Pressing Fit now always fits the window; pressing it again is a no-op.** The old press-again-to-restore-default-size toggle kept misfiring once automatic re-fit on photo change (02.292) was added: the auto-refit armed the toggle's "user pressed Fit for this photo" flag, so an innocent press after navigating threw the window to the viewport centre, overlapping the diary panel. After several attempts to make the toggle state track auto-refits reliably (02.295–02.296), the toggle was removed instead — the button now has one job. Leave fitted mode with the maximize button or by resizing the window manually.
- All `fittedByBtn` state-tracking removed; the slideshow's start-of-show fit simplified accordingly (fit is idempotent now). MANUAL.md updated.

## Build 02.294 (2026-07-22)

### Start screen — obvious folder-picker buttons on the import panels
- **Both import panels now have an explicit action button** — "📁 Choose Backups Folder…" / "📁 Choose Export Folder…" — instead of relying on the whole panel being a click target, which read as a passive info card. The full-panel click still works. (Build 02.293.)
- Hidden the redundant native "Choose files" input in the JSON panel (the Backup panel's was already hidden).
- Both buttons use the app's standard blue primary colour; green is reserved for the active-tab indicator. (Build 02.294.)

## Build 02.292 (2026-07-22)

### Photo viewer — auto-fit on photo change
- **The fitted viewer window now re-sizes itself automatically when you step to a photo with a different shape.** Previously, navigating from a portrait photo to a landscape one (or vice versa) kept the previous photo's window and letterboxed the new image until you pressed Fit again. When the viewer is in fitted mode, every newly loaded photo or video now re-runs the fit calculation with its own dimensions. (Builds 02.290–02.292.)
- Scope guards: only active in fitted mode — a window you sized yourself is left alone; no resizing in fullscreen; slideshows keep their stable start-of-show window for clean crossfades. The Fit button still toggles fitted mode off.
- The tricky part was the viewer's dual-buffer crossfade: a stale load-handler on one buffer measured the outgoing photo and overwrote the correct fit on every second navigation. All refit calls now measure the exact element that loaded, never the "front" buffer.

## Build 02.289 (2026-07-22)

### Photo server — survive Node.js upgrades without a manual fix
- **`better-sqlite3` now rebuilds itself.** The photo server and the MCP server both use a native SQLite module compiled for a specific Node.js version; upgrading Node used to crash them at startup with a `NODE_MODULE_VERSION` mismatch until someone ran `npm rebuild` by hand. Both servers now detect that exact error, rebuild the module automatically (about a minute, one time), and carry on. Any other load failure still surfaces normally.
- In the MCP server the rebuild logs go to stderr only — stdout carries the MCP protocol and must stay clean.
- **Windows photo server: not affected by any of the 02.285–02.289 fixes.** It scans the iCloud for Windows folder rather than the Apple Photos database, so it has no `better-sqlite3` (no Node-upgrade crash), no Shared-with-You phantom entries (only real files are indexed; on Windows unsaved Messages photos simply don't appear until saved and synced), its incremental import already catches late-saved photos via file modification time, and its HEIC pipeline (WIC / heic-convert) is separate from the macOS sips path.

## Build 02.288 (2026-07-22)

### Photos shared via Messages now display (library scopes)
- **Photos saved from Messages ("Shared with You") now get real thumbnails and full-res viewing.** Apple stores these assets in a separate area of the Photos library — `scopes/syndication/` — with its own `originals/` and `resources/derivatives/` folders. The server only ever looked in the main `originals/` folder, so these photos appeared as permanent cloud placeholders even though their files were on disk. The server now discovers library scopes at startup, probes them when resolving originals, and scans their derivatives into the preview map. Shared-album and iCloud Shared Library scopes are picked up by the same mechanism.
- **Fix bucket-`0` path resolution.** A photo stored in originals directory bucket `0` could have its path dropped by a falsy-zero check in `formatRow`, making the server think it had no original. Affects a small slice of any library (UUIDs starting with `0` in some schema versions).
- Reverted the 02.287 exclusion of Shared-with-You entries — with scope support they render fine, so hiding them was the wrong call.

## Build 02.287 (2026-07-22)

### Photo server diagnostics
- **New `?raw=1` option on `/api/photos/info/:id`** — dumps every raw `ZASSET` column for an asset (localhost only). This is what identified the Shared-with-You storage layout.
- Transient: excluded Shared-with-You entries from queries as unrenderable. Superseded by 02.288, which renders them instead.

## Build 02.286 (2026-07-22)

### Photo server — HEIC previews and PhotoKit hardening
- **HEIC derivative fallback via sips.** When a photo has no original on disk, the server renders Apple's pre-built preview (derivative) instead — but the bundled Sharp library cannot decode HEIC (only AVIF), so HEIC derivatives silently failed. The server now falls back to macOS `sips` (ImageIO), which decodes HEIC natively.
- **PhotoKit asset lookup hardened** in both Swift helpers (`photo-fetch`, `photo-thumb`): tries both the `UUID/L0/001` and bare-UUID identifier forms and includes cloud-shared/synced asset source types.
- **Missing thumbnails are now logged.** When every render fallback fails, the server logs which photo, and why (no original / derivative failed / PhotoKit unavailable) instead of silently returning an empty response.

## Build 02.285 (2026-07-22)

### Photo import — catch photos added after the fact
- **Incremental import now checks `ZADDEDDATE`.** Photos added to the library later than their capture date — typically photos someone sent you that you saved days afterwards — were invisible to incremental import, which only compared capture and modification dates against the last-import time. The date a photo *entered the library* is now checked too, so late saves are always picked up.

## Build 02.284 (2026-05-21)

### MCP Server — fix Claude Code config path in install instructions
- The install doc and the manual fallback in the MCP Server tab told AIs that Claude Code's MCP config lives at `~/.config/claude-code/mcp.json`. The real location on macOS, Linux, and Windows is the top-level `mcpServers` key in `~/.claude.json`. Caught when an actual install run hit "config dir doesn't exist".
- **`mcp-server/INSTALL-FOR-AI.md`** — Claude Code section now leads with `claude mcp add --scope user …` and falls back to an inline Node one-liner that safely merges into `~/.claude.json` (backs up first, preserves every other key). Critical because `~/.claude.json` holds a lot of unrelated state; a careless overwrite would wipe project history.
- **`mcp-server/README.md`** and **MCP Server tab manual snippet** — same correction.

## Build 02.283 (2026-05-21)

### MCP Server — fix repo name in install URLs
- The AI install prompt and the manual instructions both pointed at `Timeline-Reader---Claude-Code`, which was an older repo name. The canonical name on GitHub is `arc-timeline-reader`. Updated [analysis.html](analysis.html), [mcp-server/README.md](mcp-server/README.md), and [mcp-server/INSTALL-FOR-AI.md](mcp-server/INSTALL-FOR-AI.md). The install URL the Copy button now puts on the clipboard resolves correctly.

## Build 02.282 (2026-05-21)

### MCP Server — AI-driven install
- **New "Let your AI install it for you" card in the MCP Server tab.** Copies a one-line prompt that points the user's AI at a self-contained instruction document. The AI then clones the repo, installs Node dependencies, registers the server with itself, asks the user for the .db path, runs `--selftest`, and tells the user when to restart. Removes the manual cloning / config-editing friction that put off non-technical users.
- **New `mcp-server/INSTALL-FOR-AI.md`** — full self-contained walkthrough written for AI assistants, not humans. Covers prerequisite checks, client-specific config paths (Claude Code / Codex / Claude Desktop on macOS / Windows / Linux), error handling, and a one-time privacy reminder for the AI to relay.
- Manual install instructions are still in the tab, hidden under a "Prefer to install it yourself?" disclosure for the rare power user who wants them.

## Build 02.281 (2026-05-21)

### MCP Export — per-day GPS aggregates (schema v4)
- **Region and altitude queries now work without raw GPS samples.** Build 02.280 made the export succeed for huge archives by leaving raw samples out, but the cost was that `find_days_in_region` and `get_elevation_stats` returned "re-export with samples" errors. That cure was worse than the disease.
- **`daily_summaries` gains seven aggregate columns:** `bbox_min_lat`, `bbox_max_lat`, `bbox_min_lng`, `bbox_max_lng`, `min_altitude_m`, `max_altitude_m`, `gps_sample_count`. The export walks every day's samples in-flight to compute these, even when not persisting the rows themselves. Cost: ~80 bytes per day; for a 5-year archive that's ~150 KB total. Indexes added for bbox and altitude.
- **Server tools fall back gracefully.** When the raw `gps_samples` table is empty, `find_days_in_region` switches to per-day bbox intersection on `daily_summaries`, and `get_elevation_stats` returns per-day altitude extremes. Both responses include a `source` field (`raw_samples` vs `daily_*_aggregates`) and the aggregate path includes a `note` explaining the precision tradeoff.
- **Net effect:** The default samples-off export is now full-featured for the 15 tools the server exposes. Raw samples only matter if you need sub-day precision (the exact GPS fix with the highest altitude, the moment your route entered a specific bbox).
- Schema bumped to v4. `SCHEMA_VERSION_EXPECTED` updated.

## Build 02.280 (2026-05-21)

### MCP Export — GPS samples now opt-in (schema v3)
- **Fix `Array buffer allocation failed` on multi-year archives.** The earlier streaming fix solved the *input* side; this fixes the *output* side. `db.export()` has to materialize the entire SQLite database as one contiguous Uint8Array, and `gps_samples` is by far the biggest contributor — at a few-second cadence × multiple years it's tens of millions of rows, easily 1–3 GB, which exceeds the browser's contiguous-ArrayBuffer ceiling.
- **GPS samples are now opt-in**, controlled by a new "Include raw GPS samples" checkbox in the MCP Server tab. Default OFF. With it off, exports for heavy users drop from gigabytes to ~10 MB and complete in seconds.
- **`find_days_in_region` and `get_elevation_stats`** detect when samples are missing and return a clear message telling the user to re-export with the box ticked. The other 13 tools work identically either way.
- **Schema v3:** `export_info` gained `includes_gps_samples` and `includes_raw_json` flags so the server can introspect what's in any given .db. `SCHEMA_VERSION_EXPECTED` bumped to 3.

## Build 02.279 (2026-05-21)

### MCP Export — fix `Array buffer allocation failed` on large archives
- **Stream days via per-day transactions instead of `getAll`.** The previous code materialized the entire `days` store as one JS array, which for multi-year Arc archives could blow past the V8 ArrayBuffer limit before SQLite even started building. New `forEachDay()` fetches the day key list once, then opens a short read-only transaction per day. Memory is dominated by one day at a time; old days are GC'd between iterations.
- **Drop `raw_json` from the export by default.** Each day's full JSON blob roughly doubled the working set during export (V8 string + SQLite text column) while the relational schema already covers every query. The MCP Server tab now has an "Include raw JSON blob for each day" checkbox for the rare case where you want it as an escape hatch. The column is still defined in the schema; it's just NULL unless the box is checked.
- Two yield points (between days and at each progress update) give the GC a chance to run, which matters when WASM heap is near its ceiling.

## Build 02.278 (2026-05-21)

### MCP Export — schema v2 (fix for multi-day items)
- **Fix `UNIQUE constraint failed: timeline_items.item_id` on export.** Arc's timeline data can legitimately contain the same `itemId` in multiple days' `timelineItems[]` arrays — when a visit or activity spans midnight, both adjacent days reference it. The original v1 schema treated `item_id` as a single-column PRIMARY KEY, which exploded on the second occurrence.
- **`timeline_items` PK is now `(item_id, day_key)`** so multi-day spans appear in both day rows. Added a secondary `ti_item` index for "find every row for this item" lookups, and `INSERT OR IGNORE` on the load path as a defensive guard against same-day duplicates.
- **`gps_samples` PK is now `(item_id, day_key, sample_idx)`** for the same reason — the samples on a cross-midnight item get inserted with both day instances.
- **`notes` gains `UNIQUE (item_id, day_key, note_idx) ON CONFLICT IGNORE`** so cross-day items don't duplicate their notes.
- **Schema version bumped to 2.** The MCP server's `SCHEMA_VERSION_EXPECTED` was updated to match; older v1 exports now produce a warning at startup but most queries still work. Re-export from the MCP Server tab to clear the warning.

## Build 02.277 (2026-05-21)

### MCP Server — bring your own AI client
- **New "MCP Server" tab in Analysis** — Export your entire timeline as a single SQLite `.db` file and point a local [Model Context Protocol](https://modelcontextprotocol.io) server at it. Your own AI client (Claude Code, Codex, Claude Desktop) can then query the data using its own model and subscription, with no per-message API cost from Arc Reader.
- **`arc-export.js` browser module** — Lazy-loads sql.js (CDN, ~1MB WASM) on first export only. Walks every IndexedDB store, flattens the nested timeline into a relational schema, and writes the result to a downloadable `.db` file. Skips secrets (API keys, tokens, credentials) before writing `app_metadata`. Shows progress in the UI and tracks export size/day-count/timestamp in `localStorage` so the tab can warn when the snapshot is stale.
- **Companion `mcp-server/` Node.js package** — Read-only MCP server using `@modelcontextprotocol/sdk` and `better-sqlite3`. Exposes a `run_sql` tool (read-only, refuses anything but `SELECT`/`WITH … SELECT`) plus 13 named query tools mirroring the in-browser AI Chat capabilities, plus FTS5 full-text search over notes. Includes a `--selftest` mode for confirming the database is healthy before pointing a client at it. Days are also exposed as `arc://day/YYYY-MM-DD` MCP resources.
- **Hybrid SQL schema** — Indexed tables for everything the existing tools query (`timeline_items`, `gps_samples`, `locations`, `location_visits`, `daily_summaries`, `daily_activity_stats`, `notes`) plus a `raw_json` column on `days` as an escape hatch for fields we don't flatten. Partial indexes keep visit-only and activity-only columns lean.
- **Privacy note** — Unlike the built-in AI Chat tab (which strips coordinates before sending data to the model), the MCP path sends whatever the client requests, including raw GPS, to whichever model is configured. The tradeoff is access to frontier models on a subscription you already pay for.

## Build 02.276 (2026-04-11)

### Photo Server (macOS)
- **Fix stuck cloud placeholders** — When Sharp failed to decode an Apple Photos HEIC derivative, the thumbnail request returned `null` immediately, leaving thumbnails stuck as cloud icons for photos with no on-disk original. Sharp failures now fall through to the PhotoKit fallback, and a new last-resort lookup downscales from `FULL_CACHE` or `ICLOUD_CACHE` if a previously downloaded full-res image is present.
- **CORS allowlist for GitHub Pages** — Added `https://gordon-williams.github.io` as an allowed origin so the hosted build at [gordon-williams.github.io/arc-timeline-reader](https://gordon-williams.github.io/arc-timeline-reader/) can reach the local photo server.

### Documentation
- **README and MANUAL link to the hosted build** — Users can now run the app directly from GitHub Pages without having to clone the repo.

## Build 02.275 (2026-03-17)

### Photo Viewer
- **EXIF metadata panel** — New toggle (ℹ button) displays EXIF metadata overlay with filename, photo ID, date/time, camera model, dimensions (with megapixel count), media type, GPS coordinates, and iCloud source status. The filename strip is automatically hidden while the EXIF panel is open to avoid redundancy. Both preferences persist to localStorage.

### Photo Server (macOS)
- **CIRAWFilter for RAW rendering** — RAW files (DNG, CR2, NEF, ARW, etc.) are now rendered through Core Image's `CIRAWFilter` instead of `CGImageSourceCreateThumbnailAtIndex`. This applies proper camera colour profiles, tone curves, and demosaicing — the same pipeline as Preview.app and Apple Photos. Fixes washed-out RAW photos in the viewer.
- **RAW rendering in photo-fetch** — iCloud-downloaded RAW files also use CIRAWFilter for proper rendering during the download-and-cache pipeline.
- **RAW rendering in photo-thumb** — Both `--path` mode (direct file) and `--hq` mode (PhotoKit data) detect RAW UTIs and route through CIRAWFilter automatically, falling back to ImageIO for non-RAW formats.
- **Force re-render parameter** — Added `?rerender=1` query parameter to `/api/full/:id` endpoint to bypass the cache and regenerate full-resolution images on demand.
- **Cache version management** — Full-res cache auto-clears when the cache version bumps, preventing stale washed-out renders from being served after pipeline improvements.
- **Skip Sharp for RAW files** — RAW file extensions are detected and bypass Sharp (which produces garbage output for RAW via libvips) in the rendering pipeline.

### Photo Server (Windows)
- **Performance profiling** — Added `--perf` flag for toggle-gated timing instrumentation across startup, endpoints, thumbnail generation, and EXIF enrichment. Includes `/api/perf` summary endpoint, `Server-Timing` headers, and per-decoder aggregate stats.

## Build 02.269 (2026-03-17)

### Photo Viewer — iCloud Progressive Loading
- **Show preview immediately, swap original when ready** — iCloud photos now display a derivative or IDB thumbnail instantly while the original downloads in the background. When the download completes, the full-resolution image is swapped in automatically without requiring navigation.
- **iCloud Preview tag** — Photos shown as derivatives display an "iCloud Preview" tag that disappears once the original loads.
- **Unavailable photo feedback** — Photos that can't be loaded (no derivative, no thumbnail) now show a cloud icon with "Photo not available locally" instead of a black screen.
- **Diary thumbnail update after iCloud download** — Cloud placeholder thumbnails in the diary strip are replaced with real thumbnails after a successful iCloud download.
- **Poll generation counter** — Navigating away from a photo cancels any in-flight iCloud polls, preventing stale downloads from swapping images into the wrong photo.
- **Blank preview fix** — When the server returns 202 (no derivative available), the viewer now falls back to the IDB thumbnail instead of requesting a poster URL that would also fail.

### Photo Server (macOS)
- **RunLoop-based iCloud downloads** — Rewrote `photo-fetch` Swift helper to use `RunLoop.main.run()` instead of `DispatchSemaphore.wait()`. The semaphore blocked the main thread, preventing PhotoKit from starting network operations. Downloads now complete reliably.
- **CORS X-Full-Res header exposure** — Added `X-Full-Res` to `Access-Control-Expose-Headers` so the browser can read the iCloud status header.
- **Derivative served during active downloads** — Photos with an active iCloud fetch now return a 2400px derivative with `X-Full-Res: downloading` header instead of a 202 JSON response that `<img>` elements can't render.
- **Cooldown re-check for completed downloads** — The cooldown path now re-checks for the original file before serving a derivative, catching cases where macOS completed the download in the background.
- **Increased derivative resolution** — iCloud derivative images increased from 1600px to 2400px for better preview quality.
- **Fetch timeout increased** — `PHOTO_FETCH_TIMEOUT` increased from 30s to 120s for large files on slower connections.

### Maintenance
- **Disabled /api/photos/enrich 404 noise** — `requestEnrichment()` and `requestDayEnrichment()` disabled with early returns (endpoint was never implemented on macOS server).
- **Human-readable filenames in logs** — iCloud console messages now show `IMG_1234.HEIC` (`originalFilename`) instead of UUID-based filenames.

## Build 02.244 (2026-03-10)

### Photo Viewer
- **Loading spinner grace period** — The thumbnail placeholder and loading spinner now wait 400ms before appearing (up from 150ms), so fast-loading photos (cached JPEGs, local files) never flash the spinner.
- **Fix drag-after-fit-to-content jump** — Clicking the viewer header to drag after using fit-to-content no longer causes the window to jump right and slide back. The CSS transition on the `.fitted` class was animating the transform removal; drag now suppresses transitions before switching to absolute positioning.
- **Rapid video navigation** — Flicking through photos past a video no longer forces a wait for the video to load. Videos show their poster thumbnail instantly during navigation, with a 600ms delayed load that is cancelled if you navigate away.
- **False-positive video reclassification** — Videos served by iCloud as images (ZKIND=1 but non-video Content-Type) are reclassified as photos. Strictly based on HTTP 200 + Content-Type header from the server — 202 (iCloud downloading) responses no longer trigger reclassification.

### Photo Gallery & Thumbnails
- **Gallery highlight after async rebuild** — Clicking a diary thumbnail from a different day now correctly highlights it in the photo gallery. Previously the gallery grid was being rebuilt asynchronously while the highlight ran, causing it to miss.
- **Diary thumbnail click preserves scroll position** — Clicking a diary thumbnail from a different day no longer scrolls the diary to the day header. The diary stays at the thumbnail strip position so the clicked photo remains visible.
- **Same-day thumbnail click optimised** — Clicking a thumbnail on the already-selected day skips the redundant day selection (map reload, scroll, state update) and just opens the viewer.

### Slide-out Panel Management
- **Search closes photo gallery** — Starting a search (text, tag, or date) now closes the photo gallery slider to make room for search results.
- **Photo gallery closes search results** — Opening the photo gallery now closes the search results slider. The three slide-out panels (gallery, search, events) are now mutually exclusive.

### Photo Server (Windows)
- **EXIF enrichment pipeline** — The Windows server now processes photos in background batches, extracting EXIF metadata (GPS, dates, dimensions, camera info) progressively after startup. The diary reader fetches enriched photos automatically as they become available.
- **Month/day enrichment priority** — When the user navigates to a month or day, the server is asked to prioritise enriching photos from that period, so thumbnails and metadata appear faster for the content being viewed.
- **Progressive photo display** — Photo strips in the diary update automatically as newly enriched photos arrive from the server, without requiring a manual re-import.

### Photo Server (macOS)
- **Video-as-photo diagnostic** — Added `[video-as-photo]` server log when a ZKIND=1 item serves a non-video derivative (excludes poster requests).
- **Camera column discovery** — If `ZCAMERAMAKE` is missing from the Apple Photos database (newer macOS versions), the server logs which camera-related columns are available.

## Build 02.207 (2026-03-08)

### Photo Viewer — Slideshow & Presentation
- **Slideshow mode** — Play button (▶) starts automatic photo cycling with smooth transitions. Speed selector (3s / 5s / 8s / 12s) and Space bar toggle. Videos are skipped during playback.
- **Ken Burns effect** — Optional zoom-and-pan animation during slideshow, using the Web Animations API. Configurable zoom intensity (1.02×–1.40×) and pan direction (random, L→R, R→L, U→D, D→U, or none). Images use `object-fit: cover` with calculated base scale to prevent black edges.
- **Transition effects** — Four transition types: crossfade (default), slide, zoom, and fade-to-black. Applied to both automatic slideshow playback and manual prev/next navigation. The slide transition is direction-aware — slides from the right when going forward, from the left when going back.
- **Auto-fit on play** — Viewer automatically fits to the map content area when slideshow starts (skipped when already fullscreen).
- **Settings popup** — Gear button (⚙) opens a dark-themed popup with controls for Ken Burns toggle, zoom intensity, pan direction, transition type, and auto-fit. All settings persist to localStorage across sessions.
- **Fullscreen mode** — Maximize button enters true browser fullscreen via the Fullscreen API. Controls auto-hide after 2.5 seconds and reappear on mouse movement. Controls stay visible while the cursor hovers over them.

### Photo Viewer — iCloud-Aware Slideshow Loading
- **High-resolution slideshow photos** — Slideshow now uses the same iCloud-aware loading strategy as the main viewer: HEAD preflight to detect iCloud status, poster/derivative fallback for offloaded originals, 503 cooldown to avoid overloading the download queue.
- **Look-ahead preloading** — After each slideshow transition, the next photo's URL is resolved and warmed in the browser cache, so transitions are instant even for large originals.

### Navigation & UX
- **Auto-select first day on month/year change** — Changing the year or month via the dropdown selectors now automatically selects and scrolls to the first day of the new month.
- **Diary scrolls to highlighted thumbnail** — When opening a photo from a map marker popup, the diary panel scrolls vertically to reveal the photo strip containing the highlighted thumbnail.
- **Gallery centres highlighted thumbnail** — The photo gallery slider now centres the active thumbnail in its scroll area instead of only scrolling the minimum to make it visible.

## Build 02.188 (2026-03-08)

### Photo Viewer
- **Fix "Fit to content" two-click bug** — Previously, if you navigated to a different photo while in fitted mode and pressed the fit button, it toggled off instead of refitting to the new photo — requiring two clicks. The button now always recalculates for new content and only toggles off on a deliberate second press for the same photo.
- **Fit to content avoids panels** — The fit calculation now measures the diary panel, any open slide-out (search results, photo gallery, events), and the stats panel, then constrains and centres the photo viewer in the remaining map area instead of the full viewport.
- **Thumbnail highlight in diary** — The currently-viewed photo is highlighted with an orange border in the diary strip. Overflow photos (beyond the visible 8) show their thumbnail in the "+more" badge. The photo gallery slider also highlights the active photo.
- **Gallery slider highlight** — The currently-viewed photo is highlighted in the slide-out photo gallery, with auto-scroll to keep it visible.
- **Diary thumbnails use `<img>` elements** — Photo strip thumbnails switched from CSS `background-image` on `<span>` to native `<img>` elements, improving print output and accessibility.

### Statistics
- **Stats panel always shows full day** — The floating stats panel now always shows the complete day's activity summary, regardless of the diary view filter (Notes Only). Previously, filtering to notes-only would also hide activities from the stats panel.
- **Month stats unaffected by filter** — Monthly cumulative statistics no longer change when the Notes Only diary filter is active.

### Photo Management
- **Batched photo deletion with progress** — Clearing photos from IndexedDB now deletes in batches of 500 with a progress callback, preventing browser UI freezes on large libraries.

### Windows Photo Server
- **HEIC support** — Added a three-tier fallback chain for HEIC metadata: Sharp reads the HEIC container and extracts the raw EXIF buffer for `exifr` to parse, falling back to `ffprobe` for basic date/dimensions, then indexing anyway without dimensions. Thumbnail generation falls back to `ffmpeg` conversion when Sharp fails.
- **Sharp HEIC capability check** — Startup diagnostics report whether Sharp can decode HEIC files.

### Bug Fixes
- **Fix `saveViewerSize` mid-transition values** — When the photo viewer is in fitted mode, the saved size now uses the target inline-style dimensions instead of `getBoundingClientRect()`, which could return mid-animation values during CSS transitions.

## Build 02.184 (2026-03-07)

### Windows Photo Server
- **New: `server-windows.js`** — A Windows-compatible photo server for users with iCloud for Windows. Scans the iCloud Photos folder (or any folder of photos), reads EXIF metadata, and serves the same REST API as the macOS server. The existing client (`arc-photos.js`) works without modification.
- **Folder auto-detection** — Automatically finds the default iCloud Photos path (`Pictures\iCloud Photos\Photos`). Override with `--folder` CLI arg.
- **EXIF-based metadata** — Extracts dates, GPS coordinates, dimensions, camera info, and titles from EXIF/XMP tags using the `exifr` library.
- **Persistent index cache** — Builds a `.cache/index.json` on first scan. Subsequent starts do a fast differential scan (only new/modified files), making restarts near-instant.
- **Placeholder skipping** — Files under 1KB (iCloud placeholders) are automatically skipped. Photos that fail Sharp validation are also skipped.
- **Video support** — Video metadata via `ffprobe`, thumbnails via `ffmpeg`, streaming with Range headers.
- **Windows launcher** — `Start Photo Server (Windows).bat` double-click launcher.

## Build 02.183 (2026-03-07)

### iCloud Photo Download
- **Poster-first for still photos** — Photos whose originals are in iCloud now display the poster/derivative immediately instead of blocking the viewer with a download overlay. Videos keep the existing on-demand download behaviour.
- **Poster-only badge** — A small "Poster only" badge appears in the viewer when showing a derivative instead of the iCloud original.
- **503 cooldown** — After receiving a 503 (server busy) from the photo server, iCloud preflight checks are paused for 30 seconds to avoid hammering the queue.

### Photo Viewer
- **Photo title on-demand fetch** — If a photo's Apple Photos title isn't cached locally, the viewer fetches it from the server via `/api/photos/info/:id`.
- **Fix photo display name** — Prefer `originalFilename` (camera name like IMG_1234.HEIC) over `filename` (which can be an iCloud UUID). UUIDs are filtered out entirely.
- **Fix nav buttons not clickable** — Raised nav button z-index above the cross-fade image layers so prev/next buttons respond to clicks.
- **Full-res first loading** — The viewer loads the full-resolution photo directly and only falls back to the blurry IDB thumbnail if the full-res load fails.

### Photo Server
- **Server hardening** — Top-level try/catch on async media endpoints to prevent unhandled exceptions from crashing the process.
- **Process logging** — Added handlers for `unhandledRejection`, `uncaughtException`, `exit`, and OS signals, with log output via `tee`.
- **iCloud fetch state fix** — `fetchState.status` is now set to `'ready'` on successful download before cleanup, so the status endpoint reports `'ready'` immediately instead of leaving a gap between `'done'` and `'ready'`.
- **Temp-file recovery** — Stalled downloads that reached `STATUS:DONE` but never renamed the temp file are now recovered.

## Build 02.173 (2026-03-06)

### Photo Viewer
- **Photo title overlay** — New toolbar button (🖹) toggles a semi-transparent bar at the bottom of the viewer showing the photo's Apple Photos title (falls back to filename). Preference is saved to localStorage.
- **Slideshow auto-play** — New toolbar play button (▶) starts an automatic slideshow that cycles through photos with smooth cross-fade transitions. Videos are skipped during playback.
- **Adjustable slideshow speed** — Click the speed button to cycle through 3s / 5s / 8s / 12s intervals (default 5s). Speed preference is saved to localStorage.
- **Slideshow keyboard shortcut** — Space bar toggles slideshow play/pause. Arrow keys stop the slideshow and resume manual navigation.
- **Smooth aspect-ratio transitions** — Cross-fade now fades out the old photo and fades in the new one simultaneously, preventing the old image from lingering when transitioning between portrait and landscape photos.

### Photo Server
- **Photo title support** — The server now fetches `ZTITLE` from the Apple Photos database, exposing the user-visible title set in Apple Photos.

## Build 02.170 (2026-03-06)

### Photo Viewer
- **Fix thumbnail flash** — Removed the 300ms preload timeout that briefly showed a small IDB thumbnail before the full-resolution photo loaded. The viewer now loads the full-res image directly and only falls back to the IDB thumbnail if the full-res load fails entirely.

## Build 02.167 (2026-03-06)

### iCloud Photo Placeholders
- **Placeholder thumbnails for unavailable media** — Photos and videos not downloaded from iCloud now appear as styled placeholder thumbnails (camera icon for photos, film icon for videos) instead of being silently skipped. They show up in diary strips, the gallery, and map markers.
- **On-demand iCloud photo download** — Clicking a placeholder photo in the viewer triggers an iCloud download via PhotoKit, the same as already existed for videos. The Swift `PhotoFetch` helper now handles both photos (converted to JPEG for browser compatibility) and videos.
- **Import diagnostics** — The photo import result now reports placeholder count separately, and logs detailed unavailability breakdowns by media type and UTI to the console.

### Photo Viewer Day Sync
- **Auto-sync viewer to current day** — When navigating to a new day with the photo viewer open, it automatically updates to show that day's photos without stealing keyboard focus.

### Photo Import Improvements
- **Auto-fill date range** — The photo date range inputs are automatically populated from your Arc diary coverage (earliest day to today) so you don't import years of unrelated media.
- **Fallback date bounds** — If no date range is set, the import automatically bounds to your Arc diary coverage.

### Photo Server Enhancements
- **Legacy library support** — The server now checks both `originals/` and `Masters/` directories for older/migrated Photos libraries.
- **CORS for file:// protocol** — Allows the app to connect to the photo server when opened directly as a local file.
- **Quieter thumbnail errors** — Missing thumbnails return HTTP 204 instead of 404, reducing browser console noise during bulk imports.

### Security & Code Quality
- **Attribute escaping** — Location names and activity types in diary HTML now use proper attribute escaping (`escapeAttr`) instead of `escapeHtml`, preventing quote characters from breaking data attributes.
- **CSP updated** — Content Security Policy now allows `127.0.0.1` origins alongside `localhost`, matching the server's localhost binding.

## Build 02.166 (2026-03-06)

### Photo Map Markers
- **Popup navigation for stacked markers** — When multiple photos overlap at the same map location, the popup now shows ◀/▶ prev/next buttons and a counter (e.g. "2 / 5") so you can browse all overlapping photos without clicking individual markers. Clicking the photo still opens the full viewer.
- **Zoom-dependent grouping** — The overlap detection radius adapts to the current zoom level using a metres-per-pixel calculation, so markers are grouped tighter when zoomed in and broader when zoomed out. The popup rebuilds on each click to reflect the current zoom.

### GPS Sample Import Fix
- **Fallback scan for mislabeled sample files** — Some Arc Editor backup sample files have week-key names that don't match the dates they contain (e.g. `2015-W01.json.gz` containing January 2016 data). After the primary week-key-based sample loading, the importer now detects items that received zero GPS samples and probes unloaded sample files by date range to find the correct data.
- **Fallback cache** — Discovered file-to-day mappings (e.g. `2016-01-02 → 2015-W01`) are cached in IndexedDB metadata, so subsequent imports skip the probe and load the correct file directly.
- **Import report** — The import log shows individual fallback hits during import and a summary count of resolved days in the final report.
- **Both import paths** — Fallback scan implemented for both Chrome/Edge (File System Access API) and Safari (FileList) import paths.

### Photo Server Security
- **Localhost binding** — Server now binds to `127.0.0.1` instead of all interfaces.
- **CORS restriction** — Only accepts requests from `localhost` and `127.0.0.1` origins.
- **Input validation** — Photo IDs validated as positive integers; invalid Range headers return 416.
- **Reduced information disclosure** — Library path removed from status endpoint response.

## Build 02.161 (2026-03-06)

### Photo Viewer & Gallery
- **Remember viewer size** — The photo/video viewer remembers its window size, position state (default/fitted/maximized), and restores them when reopened.
- **Video crossfade fix** — Smooth opacity transition from placeholder to video. Previously showed a split-screen flash when both elements competed for flex space; now uses absolute overlay during the fade.
- **Gallery resize handle** — Drag the right edge of the gallery slider to resize between 1 and 4 columns of thumbnails. Width saved to localStorage and restored on next open.
- **Adaptive date format** — Gallery header date adjusts to available width: full date at 4 columns, abbreviated at 3, short at 1–2.
- **Gallery follows diary resize** — Dragging the diary panel wider/narrower repositions the gallery in real-time.
- **Gallery closes with diary** — Hiding the diary panel also closes the gallery slide-out.
- **Hide media hides map markers** — Switching the diary filter to "Hide Media" or "Notes" now removes photo/video markers from the map. Switching back restores them.

### Diary Panel
- **Font size controls** — Floating A−/A+ pill at the bottom-right of the diary panel. Scales body text, headings (h1, h2), and line heights proportionately across 8 steps (0.80× to 1.47×). Saved to localStorage and restored on reload; auto-applied when navigating to new days.
- **Round close buttons** — All panel close buttons (diary, gallery, events, search) now use a consistent 32×32px circular design.
- **Consistent close character** — Standardised all close buttons to use × (U+00D7) instead of a mix of × and ✕ (U+2715).

## Build 02.092 (2026-03-04)

### Gemini 3.x Models
- **Gemini 3 Flash (Preview)** — Frontier-class model at $0.50/$3.00 per M tokens.
- **Gemini 3.1 Flash Lite (Preview)** — Latest efficient model at $0.25/$1.50 per M tokens.
- **Gemini 3.1 Pro (Preview)** — Advanced reasoning model at $2.00/$12.00 per M tokens.
- All three appear in the model dropdown when Gemini is selected as provider.

### Disabled Sample Filtering (#7)
- **Filter disabled/deleted samples during import** — LocomotionSamples marked as disabled or deleted in Arc Editor (e.g. when replaced by a HealthKit workout) were being imported. Now filtered out in `normalizeBackupSample()` and both Chrome/FSA and Safari import paths.
- **Import diagnostics** — Disabled sample count shown separately in the import log.

## Build 02.089 (2026-02-28)

### Google Gemini Support
- **New AI provider** — Choose between Anthropic Claude and Google Gemini from the provider dropdown. Gemini models (Flash 2.0, Pro 2.5) offer lower-cost alternatives for simpler queries.
- **Separate API key storage** — Gemini API key stored independently in localStorage; enter it in the Gemini API Key field.
- **Gemini-optimised tool schemas** — Complex nested schemas (e.g. `show_chart` datasets) are automatically flattened for Gemini compatibility. The executor handles both Anthropic and Gemini formats transparently.
- **Gemini error handling** — Surfaces specific block reasons (safety, recitation, blocklist, prohibited content, SPII) with clear messages. Malformed tool calls show the Gemini hint text alongside a Retry button.

### Absence Detection (AI Chat)
- **Day-level absence analysis** — `get_location_attendance` now walks every workday in the date range and identifies missing days. Consecutive absent workdays are coalesced into absence ranges, bridging weekends/off-days between them.
- **Single-day, partial-week, and multi-week spans** — Catches all absence granularities: a single sick day, a few days within a week, or extended leave spanning multiple weeks.
- **Custom workweek** — New `work_days` parameter accepts an array of JS day numbers (0=Sun…6=Sat). Supports non-standard schedules like Tue–Sat. Defaults to Mon–Fri.
- **Timezone fix** — Replaced `toISOString().slice(0,10)` with local date key helper to avoid UTC date shift in positive-offset timezones (e.g. Brisbane UTC+10).

### Fuzzy Location Matching (AI Chat)
- **Levenshtein fuzzy search** — Location queries now use word-level fuzzy matching with Levenshtein distance scoring. Handles typos, partial names, and apostrophe variations.
- **Applied to all location lookups** — `search_locations`, `get_date_range_places`, and `get_location_attendance` all use fuzzy matching. Results sorted by match quality then total duration.
- **Threshold filtering** — Locations scoring below 0.4 similarity are excluded, preventing false positives from nearby similarly-named places.

### AI Chat UX Improvements
- **Retry button on errors** — Error messages now include a Retry button that removes the failed exchange and re-sends the last user message. No need to retype.
- **Empty response handling** — Detects and surfaces empty AI responses with the finish reason, instead of silently showing nothing.
- **Cache-busted script loading** — `analysis-ai.js` now loads with a version parameter, preventing stale cached versions after updates.
- **API field sanitisation** — `sanitiseMessages()` strips extra fields (like `_toolName`) from content blocks before sending to Anthropic's API, preventing 400 errors.

## Build 02.080 (2026-02-26)

### Attendance Chart (Locations Tab)
- **New view mode** — Switch between Infographic and Attendance Chart using the View toggle. Attendance Chart shows a daily bar chart of hours spent at selected locations, with visible gaps revealing absences.
- **Multi-location stacked bars** — When multiple locations are selected, bars are stacked with distinct colours per location. The selection chips are colour-coded to match, serving as the chart legend.
- **Percentage mode** — Tick "Percentage" to normalise bars to 100%. Every bar with data reaches the same height; gaps (holidays, sick leave, weekends) stand out as missing bars.
- **Interactive zoom and selection** — Scroll to zoom, drag to select a date range, click bars to select single periods. Zoom presets (6M, 1Y, 2Y, All) and Reset Zoom for quick navigation.
- **Stats panel** — Real-time statistics panel showing selected range, total visits/duration, average duration, peak day/period, and a smoothed Duration Distribution line chart.
- **Minimum 1px bar width** — Custom Chart.js plugin ensures bars remain visible even with 12+ years of daily data. At maximum zoom-out, overlapping 1px bars create a dense filled appearance.
- **State persistence** — Zoom level, selection, group-by, and percentage mode are preserved across view switches and theme toggles.
- **Group by** — Day, Week, Fortnight, or Month grouping.
- **View in Diary** — Navigate the diary tab to the start of a selected date range.

### Location Search Improvements
- **Keyboard navigation** — Arrow keys to navigate the dropdown, Enter/Space to select, Escape to close.
- **Unnamed Location** — Visits without a place name are now stored as "Unnamed Location" instead of being silently skipped. Searchable in the Locations tab.
- **Data Gap** — Non-visit items with no GPS samples and no manual activity type are stored as searchable "Data Gap" pseudo-locations. Useful for finding periods when Arc had no data.
- Both require a Rebuild to populate from existing data.

### AI Chat
- **`get_location_attendance` tool** — New tool for attendance tracking, sick leave analysis, and graphing hours/days at a location over time. Returns pre-structured arrays ready for `show_chart`.

### Map & Data Fixes
- **Missing location markers** — `extractPinsFromData()` now falls back to GPS samples when `item.center` and `item.place.center` are both missing. Fixes markers not appearing for visits with place names but no explicit coordinates.
- **Improved altitude resolution** — Searches through samples for valid altitude values instead of relying only on the first sample.
- **Merge same-day uses sum** — Daily total at a location is the sum of individual visit durations, not the span from earliest start to latest end. Excludes time away (lunch, errands) from the total.

### Activity Icons
- Updated SVGs for motorcycle, scooter, boat, skateboarding, inline skating, snowboarding, horseback riding, surfing, and tuk-tuk.
- Added SVGs for previously missing icons (inline skating, snowboarding, horseback, surfing, tuk-tuk).

### Cross-Tab Navigation
- **Hash-based routing** — Analysis page can deep-link the diary tab to a specific date via `#nav=YYYY-MM-DD`.
- **BroadcastChannel enhancements** — Analysis page focuses the diary window when navigating.

## Build 02.056 (2026-02-25)

### External Sprites — Single-File System
- **`arc-sprites.json` removed** — The app now uses only `arc-sprites-data.js`, a JS file loaded via `<script>` tag. This is the only loading mechanism that works on `file://` protocol, where both `fetch()` and `XMLHttpRequest` fail silently.
- **`arc-sprites.js` simplified** — Reads synchronously from `window.__ARC_SPRITES_DATA__` (set by the data file) instead of any network request. Cleaner, faster, and protocol-agnostic.
- **Sprite Editor single-file export** — Export now downloads one file: `arc-sprites-data.js`. Drop it into the app folder and reload.
- **Sprite Editor imports both formats** — Import accepts either the JS data file or legacy JSON. Drag-and-drop works for both `.js` and `.json` files. Paste works for either format.

## Build 02.053 (2026-02-25)

### Sprite Editor — SVG Import Fixes
- **Zoom baked into applied SVG** — The staging zoom slider/number input now scales the SVG content within the 64×64 viewBox when applied. Previously the zoom was visual-only and didn't affect the final SVG code. A `<g transform="matrix(...)">` wrapper scales and centres the pictogram at the chosen size.
- **Uniform SVG scaling** — Imported SVGs now preserve their original aspect ratio. Previously, non-square viewBoxes were stretched independently on X/Y axes; now uses uniform scale (`Math.min`) and centres the result within the 64×64 coordinate space.
- **Editable staging code** — The Raw Import and Auto-fixed code areas are now editable. An "Apply Edited Code" button appears when you modify the textarea, letting you tweak SVG code manually before applying.

## Build 02.051 (2026-02-25)

### Sprite Editor — UX Improvements
- **Fast SVG zoom** — Staging area zoom slider now updates SVG dimensions directly via DOM manipulation instead of full re-render, eliminating sluggishness.
- **Numeric zoom input** — Editable number field alongside the zoom slider for precise px entry.
- **Larger code boxes** — SVG paste area (120px min) and staging code area (160px min) now show more lines by default.
- **Preview BG colour picker** — Colour picker in the preview canvas corner lets you test markers against any background colour.

## Build 02.050 (2026-02-25)

### Sprite Editor — Complete Visual Makeover
- **New tile catalogue layout** — Replaced flat data table with a responsive grid of activity tile cards. Each tile shows a large SVG marker, emoji, name, and colour bars for replay/route colours. Coloured top accent stripe per activity.
- **Right sidebar editor** — Replaced bottom drawer with a 420px slide-in sidebar. Clearly sectioned: identity, preview canvas (hero 128px + 6-size scale), colour pickers, SVG editor, and staging area.
- **Light/dark theme toggle** — New theme switcher matching the analysis page's dual-theme system. Full CSS variable overrides for both modes.
- **Search filter** — New text input filters activities by name in real-time.
- **Brand integration** — Header uses the Arc Reader brand gradient accent bar and logo. Glassmorphism on header. Custom scrollbars. Staggered tile entrance animations.
- **Compact stat chips** — Summary pills replaced with inline chips showing activity counts, missing SVGs, and modification count.
- **Responsive** — Sidebar overlays on narrow screens, shifts catalogue on wide screens (>1200px). Full-width sidebar on mobile.

## Build 02.049 (2026-02-25)

### External Sprite File System
- **`arc-sprites.json`** — New external data file containing all activity SVGs, emoji, route colours, and replay colours. Editable without touching source code.
- **`arc-sprites.js`** — New loader module exposing `window.ArcSprites` API. Fetches `arc-sprites.json` at startup, falls back to hardcoded defaults if missing. Injects dynamic CSS for replay marker colours.
- All consumers (`replay.js`, `app.js`, `analysis.html`, `analysis-ai.js`) now read from ArcSprites first, with inline fallbacks for zero-risk operation without the JSON file.

### Sprite Viewer — Import/Export Editor
- **Import JSON** — Load `arc-sprites.json` from file or paste JSON directly. Drag-and-drop JSON files onto the viewer.
- **Import SVG** — Per-activity SVG import via file picker or paste. Drag-and-drop SVG files onto an inspected activity.
- **Colour pickers** — Click to edit replay and route colours for each activity inline.
- **Export JSON** — Download current sprite data as `arc-sprites.json` for replacing the app's data file.
- **Reset** — One-click reset to hardcoded defaults.
- **Modification tracking** — Modified activities show an orange "modified" badge in the viewer.

## Build 02.048 (2026-02-25)

### Activities Tab — METs & MET-hours
- **METs (intensity)** — Metabolic Equivalent of Task (VO₂ ÷ 3.5). Measures exercise intensity: 1 MET = resting, ~3 = normal walking, 4+ = brisk/uphill.
- **MET-hours (training load)** — Cumulative training volume: METs × hours for each activity segment, summed per period. Captures both intensity and duration — the gold standard for exercise dose. Computed per-segment from the ACSM equation for accuracy.
- VO₂, METs, and MET-hours now correctly restricted to walking, hiking, and running (ACSM walking equation is invalid for cycling, driving, etc.). A note below the chart indicates this.

### AI Chat — MET-hours Support
- Activity summaries, monthly summaries, and daily stats now include `metH` (MET-hours) pre-computed per-segment. Claude can answer training load questions like "What was my monthly training load?"
- System prompt updated with METs/MET-hours guidance and activity-type restrictions.

### Bug Fix — Chart Theme Toggle (02.047)
- AI chat inline charts now update their colours when switching between light and dark mode.

## Build 02.046 (2026-02-25)

### Activities Tab — New Metrics
- **Elevation Gain (m)** — Cumulative metres of climbing, computed from GPS altitude samples. Available per activity type in the Metrics dropdown.
- **Elevation Density (m/km)** — Terrain steepness, calculated as elevation gain divided by distance. Higher values indicate hillier routes.
- **Avg Speed (km/h)** — Average speed for each period, from distance and duration.
- **Est. VO₂ (ml/kg/min)** — Estimated oxygen cost using the ACSM walking equation (3.5 + 0.1×speed + 1.8×speed×grade). Bars are colour-coded by intensity zone: green (light, <14), orange (moderate, 14–24), red (vigorous, >24).

### AI Chat Enhancements
- **Elevation gain in data tools** — `get_activity_summary`, `get_monthly_summary`, and `get_daily_stats` now return cumulative elevation gain (`elev` field). Claude can answer questions like "What was my monthly walking elevation gain?" and compute derived metrics (elevation density, speed, VO₂).
- **Chart y-axis control** — `show_chart` now supports `y_min` and `y_max` to zoom into narrow data ranges, making small trends visible.
- **Dual y-axes** — Charts can display two independent y-axes for comparing metrics with different units (e.g. distance on the left, elevation gain on the right). Claude uses this proactively when overlaying metrics with different scales.

## Build 02.045 (2026-02-24)

### Map Popup Redesign
- **Notes in popups** — Visit notes now appear in map marker popups with a gold accent bar. Long notes are truncated with a click-to-expand/collapse toggle.
- **Redesigned popup layout** — Cleaner visual hierarchy with compact subtitle line (altitude + note indicator), coordinates and Street View on a single row, and subtle dividers between sections.
- **Note-aware markers** — Visits with notes display a lighter blue marker to distinguish them from regular visits.
- **Smart auto-pan** — Map automatically pans to keep popups fully visible on open and when expanding notes, replacing Leaflet's unreliable built-in autoPan.

### Diary Panel Toggle
- **Re-opening the diary** now scrolls to the currently highlighted entry and pans the map to that location, preserving any open popup.

### Visit Click Reliability (02.044)
- Fixed visit markers requiring multiple clicks to show popup. Replaced fixed-delay timeouts with Leaflet `moveend` events for reliable post-animation callbacks.
- Fixed race condition where markers were searched after unspiderfying clusters.

### AI Chat Fix (02.043)
- Fixed `find_location_visits` tool double-counting spanning visits that started on a previous day.

## Build 02.000 (2026-02-22)

### Feature - AI Chat

Natural language chat interface for exploring your timeline data, powered by Anthropic's Claude API. Open the Analysis page and select the **Chat AI** tab.

- **Ask questions in plain English** — "When did I go to Japan?", "How far did I walk last month?", "Which hotels did I stay at?"
- **Multiple models** — Choose from Sonnet 4.6, Sonnet 4.5, Haiku 4.5, or Haiku 3, each with different cost/quality trade-offs.
- **Interactive map** — Claude can display markers and colour-coded GPS routes directly on the map panel. Routes are colour-coded by activity type (walking=green, car=grey, cycling=blue, etc.).
- **12 query tools** — Activity summaries, daily timelines, location search, date range places, geographic region search (bounding box), top locations, location visit history, and more.
- **Geographic region search** — "When did I go to Japan?" uses GPS bounding box search instead of text matching, so it finds actual visits rather than Japanese restaurants at home.
- **Activity type filtering** — Routes can be filtered to specific activities (e.g. only walking, or only car/bus/train).
- **Cost tracking** — Per-message and session costs displayed, with cumulative totals tracked across sessions. Cost panel with per-model breakdown.
- **Privacy by design**:
  - GPS coordinates, street addresses, and raw GPS samples are **never sent** to the API — only place names, durations, and activity types.
  - Coordinates are cached locally in the browser for map display.
  - API data is not used for model training and is retained by Anthropic for up to 30 days for safety purposes only.
  - Privacy notice displayed below the API key input.
- **Your API key** — stored locally in your browser's localStorage. Never sent anywhere except directly to Anthropic's API.

### Feature - In-App Documentation

- **User Manual**, **Changelog**, and **About** buttons on the start screen open documents in a built-in markdown viewer.
- Documents rendered using the existing Marked.js library with DOMPurify sanitisation.
- External links open in new tabs. Modal closes with ×, backdrop click, or Escape key.

### Share Tour - Privacy Warning

- Added a permanent privacy notice to the Create Tour dialog warning that the `.arctrip` file contains precise GPS coordinates, place names, addresses, and visit times.
- Advises starting and ending the date range at an airport or station rather than at home.

### Privacy Note - API Key Section

- Updated the privacy notice below the API key input to state that API data is not used for model training, is retained for up to 30 days for safety only, and that GPS coordinates and addresses are never sent.

### Data Improvements

- Location coordinates (lat/lng) now stored in `locationVisits` records and `locations` aggregate during import and rebuild, enabling geographic region search.
- Previously, the `arc-db.js` import/rebuild paths did not persist coordinates in these stores.

---

## Build 889 (2026-02-20)

### Security Hardening

- **Subresource Integrity (SRI)**: Added SHA-384 integrity hashes to all 23 external CDN resources across 5 HTML files, plus 4 dynamically loaded scripts. Prevents supply-chain attacks via compromised CDNs.
- **Pinned unversioned dependencies**: `marked.min.js` pinned to v15.0.12, `chart.js` in analysis.html pinned to v4.4.1.
- **Content Security Policy (CSP)**: Added CSP meta tags to all HTML files restricting script/style/image sources to only the domains actually used.
- **XSS prevention**:
  - New `safeColor()` validator prevents CSS injection through color values from backup data
  - `escapeHtml()` applied to location names, activity types, and data attributes in diary rendering
  - Replaced unsafe inline `onclick` handlers with data-attribute delegation in the location panel (also fixes clicks that were being stripped by DOMPurify)
  - Map popup favorite buttons now use data attributes instead of inline onclick with string interpolation
  - Import report diffs and error messages use safe DOM APIs instead of innerHTML
  - Tag search "no results" message uses textContent
- **Prototype pollution prevention**: `placesById` and `generatedDiaries` maps now use `Object.create(null)` to block `__proto__`/`constructor` key injection from untrusted backup data.

## Build 888 (2026-02-20)

### Bug Fix - Incremental Import Missing Items
- **Root cause**: "Full Import (skip unchanged)" discarded items with `lastSaved <= lastBackupSync` entirely. Their weeks weren't added to `changedWeeks`, so GPS sample files weren't loaded. Sibling items on the same day were lost, creating incomplete timelines and phantom entries.
- Items are now **deferred** instead of discarded. After scanning, two promotion passes recover them:
  - If any item on a day changed, all deferred siblings on that day are promoted with their sample weeks.
  - If a day was deleted from the DB but all its items are "unchanged", the day is rebuilt from scratch.
- Spanning visits are keyed by both start and end day for correct promotion.
- Dedup checks prevent double-inclusion of items appearing in multiple day lists.

### Bug Fix - Data Gap Classification
- Trips with no GPS samples and no manually confirmed activity type are now classified as "Data Gap", matching Arc Editor's display.
- Previously, machine-classified types like "car" were shown even when there was no GPS data to support them (e.g., zero distance, zero speed, no samples).
- Manual overrides from Arc Editor (`confirmedActivityType`) are respected — user-confirmed types are not overridden.
- Data Gap logic applied consistently across import, diary display, coalescer, and search.

### Bug Fix - Force Rescan Content Hash Bypass
- Force rescan now bypasses the `importDayToDB` content hash comparison, ensuring metadata changes (like Data Gap classification) are written to the DB even when the hash appears unchanged.

### Bug Fix - Coordinate Check
- `extractTracksFromData` coordinate filter changed from `!lat || !lng` (rejects zero) to `lat == null || lng == null` (allows zero), matching `calculatePathDistance` behavior.

### Import Improvements
- `generateDayHash` now includes sample presence, so re-imports detect when GPS data becomes newly available.
- `uncertainActivityType` and `manualActivityType` flags preserved through normalization and stored in DB.
- Diagnostic logging: track skip/filter messages include item IDs, day-level track summaries, warnings for distance-without-track activities.

---

## Build 886 (2026-02-20)

### Feature - Share Tour
- New **Share** button on the toolbar for sharing trips/holidays with other Arc Reader users.
- **Create Tour**: Select a date range (up to 182 days), enter a title and author, and export a compressed `.arctrip` file. Events dropdown auto-fills title and dates if the Events feature is in use. Author name is remembered in localStorage.
- **Open Tour**: Select a received `.arctrip` file to preview its contents (title, author, dates, day/item counts, file size), then open it in guest viewing mode.
- **Guest viewing mode**: Tour data is loaded into memory and displayed through the same diary/map pipeline as the user's own data. The user's real data is saved and restored when the tour is closed. No tour data touches IndexedDB.
- **Close Tour**: The Share button turns green and changes to "Close Tour" when a tour is active. The map control bar also gets a green tint to indicate tour mode. Clicking "Close Tour" restores the user's own data. Closing the diary reader also ends tour mode automatically.
- **Security**: Comprehensive validation of untrusted `.arctrip` files — compressed size limit (50 MB), decompressed size limit (500 MB), day key regex validation (blocks prototype pollution), day count cap (183), item count cap (50,000), HTML stripping on string fields, `textContent` only for display.
- **Analysis disabled during tour**: The Analysis button is disabled with a tooltip explanation, since Analysis reads directly from IndexedDB and cannot display tour data.
- **Share modal**: Draggable via header, tabs for Create Tour / Open Tour, OK button disabled on Open tab until a valid file is selected, position resets to centered on each open.
- **File format**: `.arctrip` files are gzip-compressed JSON (using pako) containing metadata (title, author, dates, build info) and all day data objects for the date range.

### UI Fixes
- Fixed close button alignment on Export, Delete, and Share modals — added flex centering.
- Share modal tabs styled to match the app's existing segmented control pattern (pill-shaped, green when active).
- Share button uses standard `btn-nav-compact` toolbar styling (not a custom green button).

### Export Changes
- Removed "ALL days" checkbox from the main export modal to prevent catastrophic memory usage.
- Added 30-day maximum range limit to the export modal.
- Backup extractor: added 6-month (182 day) max range validation and post-scan confirmation gate for >5,000 items.

---

## Build 884 (2026-02-19)

### Feature - Tile Opacity Slider
- New floating vertical slider on the map (above zoom buttons) controls tile layer opacity.
- Allows fading map tiles to improve polyline/route visibility on dark map styles.
- Opacity saved per map style in localStorage, restored on style change and page reload.
- Slider container uses 80% opaque white background for visibility on dark tiles.
- Map container background changed to white for all styles (visible when tiles are faded).
- Leaflet drag/scroll events blocked on slider to prevent map pan interference.

### Bug Fix - ISO Week Year Boundary (Sample Import)
- **Root cause**: `getISOWeek()` and `getISOWeekUTC()` used the ISO year (Thursday's year) for the week key, but Arc's sample filenames use the calendar year of the Monday (start of the ISO week). At year boundaries (e.g., Dec 30 2013 = ISO 2014-W01), the import looked for `2014-W01.json.gz` instead of `2013-W01.json.gz`, silently losing all GPS samples for those dates.
- Fixed both functions to use Monday's calendar year, matching Arc's file naming convention.
- Affected all year-end/year-start boundary weeks across the entire dataset.
- **Action required**: Re-import backup to pick up previously missing samples at year boundaries.

### New Tool - Backup Date-Range Extractor
- New standalone `backup-extractor.html` tool for extracting a date range from an Arc Timeline backup into a mini backup ZIP.
- Supports both Arc Timeline (individual UUID files, 200K+ files) and Arc Editor (monthly bucket) formats.
- Auto-detects format, filters items/places/notes by date range, includes relevant sample week files.
- Outputs a single ZIP maintaining the original directory structure — directly importable.
- Warning displayed about using a different browser/profile for mini backup imports.
- Uses JSZip (CDN) for ZIP creation, pako (CDN) for gzip handling.

---

## Build 883 (2026-02-18)

### UI/UX - Toolbar & Panel Adjustments
- Rearranged toolbar: Tools dropdown moved to first position, Analysis and Save buttons swapped.
- Tools dropdown menu now left-justified instead of right-justified.
- Diary panel initial width reduced from 33% to 28% for more map space.
- Diary content container inset by 10px on the right to prevent scrollbar/resize handle overlap.

### Removed - Dark Mode
- Completely removed dark mode from the map tab GUI.
- Removed theme toggle button, all dark CSS variable blocks (`[data-theme="dark"]`, `@media prefers-color-scheme: dark`), and all Leaflet dark popup/attribution overrides.
- `isDarkThemeActive()` now always returns false; `toggleTheme()` is a no-op stub.
- Page always loads with `data-theme="light"`.
- Removed dark map style from Mapbox styles and Tools dropdown.

### Enhancement - Satellite Map Brightness
- Mapbox satellite tiles now get a CSS brightness/saturation boost (`brightness(1.3) saturate(1.15)`) to counteract inherently dark ocean rendering.
- Toggled via `.satellite-boost` class on the Leaflet tile pane when satellite style is selected.

### Bug Fix - Location Click → Map Pan
- **Root cause**: Open route popups (from activity clicks) were interfering with subsequent pan animations via Leaflet's popup auto-pan.
- Added `map.closePopup()` at the start of every pan operation (`#panToWithOffset`) and at the fast path entry point.
- Added distance threshold (~110m) to marker matching — if no pin is within range, the map zooms to the diary's own coordinates instead of panning to a distant wrong marker.
- Fast and slow paths both now use `Math.max(15, currentZoom)` so clicking a location never zooms the map out.
- Clustered markers are now spiderfied directly after panning, with adaptive delay (500ms–1000ms) to wait for zoom animations.
- Navigating to a different location on the same day now unspiderfies any open cluster first.

### Bug Fix - Zoom Buttons
- Fixed disappearing zoom buttons: `z-index` on `.map-zoom-float` increased from 8 to 1000 (above Leaflet's internal layers).
- Fixed zoom drift: removed double-offset calculation; zoom now centres on the safe area between diary and stats panels using `map.setZoomAround()`.
- Fixed zoom-out-occasionally-zooms-in: switched from `map.setView()` with 0.5 delta to `setZoomAround()` with delta of 1 to avoid `zoomSnap: 0.5` rounding issues.

---

## Build 875 (2026-02-15)

### Feature - Heat Map in Analysis
- Added frequency/density heat-map view to the Activities tab in `analysis.html`.
- Toggled via Trend/Heat Map segmented control in the controls row.
- Uses `leaflet.heat` canvas-based plugin for efficient rendering of 100k+ GPS points.
- Streams days from IndexedDB one at a time (cursor-based) for memory efficiency.
- Activity checkboxes filter which activities contribute to the heat layer (combined density).
- Region filter: limit to radius (10-250 km) around a user-set centre point, preventing distant trips from dominating the view.
- Auto-detects centre from median lat/lng when no centre is set.
- Grid-based downsampling (~50m cells) for datasets exceeding 150k points.
- Adjustable heat radius, blur, intensity, and opacity sliders — all update live.
- Variable selector: Frequency (sample count), Unique Days (distinct days per grid cell), Time Spent (weighted by dwell time), Speed (m/s between samples), Recency (recent days weighted higher).
- Auto-scaling intensity: uses 95th percentile of actual data for all variables to ensure good colour spread.
- 12-stop colour gradient (purple → indigo → blue → cyan → green → lime → amber → orange → red → rose → bright yellow) for better differentiation across intensity levels.
- Capture button screenshots the heat map as PNG via html2canvas.
- Grid-based downsampling uses average for speed mode, sum for others.
- Supports Mapbox and CARTO tile layers, respects dark/light theme toggle.
- ANALYSIS_BUILD incremented to 602.

### Enhancement - Data-Driven Activity Buttons
- Analysis activity checkboxes now show 8 core activities (Stationary, Walking, Running, Cycling, Car, Bus, Train, Motorcycle) plus up to 3 data-driven extras from the user's most common activities (11 buttons max).
- New `rebuildActivityTotals()` function in `arc-db.js` aggregates activity counts from all dailySummaries and stores in the `metadata` IndexedDB store (key: `activityTotals`).
- Called automatically after full rebuild and incremental import updates.
- Analysis colours aligned with `app.js` palette — consistent across diary and analysis views.
- Removed impossible post-import activity types (scooter, tram, metro, taxi, transport, swimming, golf) that could never appear after LocoKit2 mapping.

### Enhancement - Stationary Tracking in Analysis
- Visit items now tracked as `stationary` in `activityStats` (count + duration), enabling stationary time in trend charts and heat maps.
- Previously visits were only counted for location analysis, not activity analysis.
- Requires Rebuild Analysis to populate for existing databases.

### Bug Fix - GPS Drift Noise Clusters
- New pre-pass in `coalesceTimelineForDisplay()` detects and collapses rapid sequences of phantom timeline items caused by GPS drift.
- A noise cluster = 3+ consecutive items where visits are unnamed (no placeId/customTitle/streetAddress) and trips are ≤120s / ≤50m, with gaps ≤30 seconds between items.
- Keeps first item of each cluster; marks the rest for display skipping.
- Raw data preserved in IndexedDB — display-only filter, consistent with existing coalesce rules.

### Documentation
- Added comprehensive user manual (`MANUAL.md`, ~600 lines).
- Heat-map variable documentation in README and in-app option tooltips.
- Leaflet.heat added to Credits.

---

## Build 874 (2026-02-15)

### Architecture - Phase 2 Modularization
- Moved ~1,800 lines of backup import code from `app.js` into `import.js`, consolidating all three import pathways (JSON export, Arc Editor backup, Legacy backup) in one module.
- `import.js` now ~2,560 lines; `app.js` reduced from ~13,470 to ~11,280 lines.
- Removed ~550 lines of dead code: unreachable JSON import fallback, 23 unused bridge destructures, unused `generateDayHash`/`importDayToDB`/`getDayMetadataFromDB` from `arc-db.js`.

### Bug Fix - Content Hash Mismatch
- Fixed `generateDayHash` in `import.js` to include `displayName` field (4-field format), matching `arc-db.js` version. Previously all days were flagged as "updated" on re-import due to hash mismatch.

### Feature - Tag Search
- Search for tagged days using `#` prefix: `#new`, `#updated`, `#event`, `#event <name>`.
- Results shown in the search slider with day navigation.
- Reuses existing search UI — no new CSS or HTML needed.

---

## Build 873 (2026-02-14)

### Architecture - Modularization (Phases 0-5, excluding Phase 2)
- Broke the monolithic `app.js` (~18,100 lines) into focused modules, reducing it to ~13,470 lines (26% reduction).
- **`arc-state.js`** (NEW, ~90 lines): Shared application state (`window.ArcState`) — database refs, data cache, navigation, import tracking, search, map state. Also hosts logging setup (moved from app.js top).
- **`arc-utils.js`** (NEW, ~207 lines): Pure utility functions — `addLog`, `formatTime`, `formatDate`, `formatDuration`, `formatDistance`, Haversine distance calculations, path distance, elevation gain, file decompression. Consolidated 3 duplicate distance implementations.
- **`arc-db.js`** (NEW, ~2,540 lines): Complete IndexedDB storage layer — database init/schema, day CRUD, metadata, place name mapping, activity type inference, ghost filtering, containment detection, analysis data functions, export/clear, `AppDB` debug API.
- **`arc-data.js`** (NEW, ~1,200 lines): Data extraction & transformation — timeline coalescing, note/pin/track extraction, location clustering, activity classification (`getActivityFilterType`), daily stats calculation.
- **`events.js`** (NEW, ~1,105 lines): Events system — multi-day event CRUD, categories (localStorage persistence), event slider UI, bound selection from diary, category manager modal.
- All modules use IIFE + `window.ArcXxx` namespace pattern (matching existing `import.js`).
- Modules communicate via `_ui` callback pattern to avoid circular dependencies.
- Bridge aliases in `app.js` so existing call sites don't need renaming.
- Script loading chain: `arc-state.js → arc-utils.js → arc-db.js → arc-data.js → events.js → map-tools.js → replay.js → import.js → app.js`.
- Phase 2 (merge backup import from app.js into import.js) completed in Build 874.

---

## Build 872 (2026-02-14)

### Cleanup - Dead Code Removal
- Removed ~1,350 lines of dead code across 3 files.
- **import.js**: Removed legacy Arc Timeline backup import functions (`orderItemsByLinkedList`, `readGzippedFileAsJson`, `readFileAsJson`, `readJsonFilesFromHexDirs`, `importFromBackupDir`, `importFromBackupFiles`) — ~770 lines. These were for the old iCloud backup format; all backup import now goes through app.js.
- **app.js**: Removed `confirmClearDatabase` (replaced by Delete Days modal), localStorage diary persistence system (`saveDiariesToLocalStorage`, `loadDiariesFromLocalStorage`, `initializeSavedDiaryUI`, etc. — ~180 lines), `generateDiaries` + `resetGenerateButton` (~305 lines), `populateSelectorsLegacy` (~40 lines), and 3 orphaned window exposures (`analysisNavigateTo`, `closeAnalysisPanel`, `updateAnimationSpeed`).
- **styles.css**: Removed 7 unused CSS classes (`.date-range`, `.file-input-wrapper`, `.result-item`, `.result-info`, `.result-title`, `.result-stats`, `.download-btn`) — ~50 lines.

---

## Build 871 (2026-02-14)

### Feature - Delete Days
- The "Clear" button now opens a modal with three options: delete a single day, a date range, or clear all data.
- Shows a live preview of how many days will be deleted before confirming.
- Full cleanup: removes day records, daily summaries, and location visits, then rebuilds location aggregates.
- Replaces the old one-click "clear everything" confirm dialog.

---

## Build 870 (2026-02-14)

### Import - Recent Only Quick Mode
- Added "Recent only" import mode for Arc Editor backups that reads only the last 2 months of item and note files instead of the entire archive (~97% fewer files).
- Backup import UI now offers three modes: Recent only (fast), Full import (default), Force rescan.
- Works on both Chrome (File System Access API) and Safari (webkitdirectory) import paths.

### Fix - Import Results Now Visible
- Backup import no longer auto-opens the diary/map on completion, so the user can read the import results first.
- User clicks "Open Diary Reader" when ready to proceed.

### Fix - Duplicate Notes on Trip/Visit Boundaries
- Notes with `timelineItemId` (Arc Editor v2) are now matched directly to their linked timeline item, eliminating duplicate note attachment at trip/visit boundaries.
- Older notes without `timelineItemId` continue to use time-range matching with exclusive end boundary.

### Fix - Activity Type Mapping (LocoKit2 Audit)
- Corrected activity type mapping against LocoKit2 source. 9 codes were mapped to the wrong activity (e.g. train↔boat, bus↔train, taxi→airplane, scooter→car, hiking→tractor).
- Added all missing activity types: motorcycle, tram, tractor, tuktuk, songthaew, metro, cableCar, funicular, chairlift, skiLift, taxi, hotAirBalloon, skateboarding, inlineSkating, snowboarding, skiing, horseback, swimming, golf, wheelchair, rowing, kayaking, surfing, hiking.
- `manualActivityType` now correctly set when `confirmedActivityType` is present (user-confirmed activity in Arc).

---

## Build 869 (2026-02-11)

### Import - Incremental Refresh Reliability
- Incremental backup import now always refreshes visits with naming metadata (`customTitle`, `placeId`, `streetAddress`) so stale unnamed entries are corrected.
- Incremental backup import now also refreshes unresolved activities (`unknown`/missing type) so they can be reclassified when samples are available.
- Aligned remaining-batch scan logic with main-batch logic (same unchanged-skip, place attachment, and lastSaved tracking).

### Activity Classification - Unknown Recovery
- Added storage-time activity resolution for unresolved non-visit items: infer from samples when Arc backup omits confirmed/classified type.
- Improves cases where Arc Timeline shows Walking but backup trip type fields are missing/unknown.

### Data Gap Labeling - Stored + Search Consistency
- Unknown non-visit spans without GPS samples are now stored with `displayName: "Data Gap"` in day records.
- Diary naming and Find search now prefer stored `displayName`, so `Data Gap` appears consistently and searches for `Unknown` no longer match those entries.

---

## Build 868 (2026-02-11)

### Export - JSON + GPX Sanitization
- JSON and GPX day exports now apply the same timeline dedupe/sanitization used for known Arc backup duplicate artifacts.
- Export output removes overlapping duplicate activity items and duplicate timeline IDs, while leaving stored DB records untouched.

### Diary - Containment and Adjacent Location Cleanup
- Added conservative suppression for low-signal activity fragments only when sandwiched between visits to the same effective place.
- Added final diary pass to collapse consecutive identical visit location lines into one entry.

### UI - Action Labels
- Updated main toolbar labels from `Export JSON` to `Export`, and from `Import Data` to `Import`.

---

## Build 867 (2026-02-05)

### UI - Header Copy
- Updated subtitle copy

---

## Build 866 (2026-02-05)

### UI - Header Copy
- Renamed app to “Arc Diary Reader”
- Updated header subtitle copy

---

## Build 865 (2026-02-05)

### UI - Clear Button Tooltip
- Clarified that Clear only wipes local app database (IndexedDB)

---

## Build 864 (2026-02-05)

### Export - GPX Format
- GPX now matches Arc App format (wpt + trk/type + local timestamps)

---

## Build 863 (2026-02-05)

### Export - GPX Track Grouping
- GPX groups tracks by activity type with separate segments

---

## Build 862 (2026-02-05)

### Export - Date Range (JSON + GPX)
- Export modal with date range and ALL option
- One file per day for JSON and GPX
- Uses File System Access API when available, browser download otherwise

---

## Build 861 (2026-02-05)

### Export - Single Day
- Added Export JSON and Export GPX for current day
- Uses browser download in Safari and File System Access API when available

---

## Build 860 (2026-02-05)

### Fix - Backup Import
- Removed leftover missing-days references after cleanup

---

## Build 859 (2026-02-05)

### Cleanup - Unused Features
- Removed Raw timeline toggle wiring
- Removed Missing-days import logic

---

## Build 858 (2026-02-05)

### Import UI Simplification
- Default import option is now Backup
- Removed Missing days option
- Removed Raw toggle from diary header

---

## Build 857 (2026-02-05)

### Route Search - Mapbox Bias
- Removed Mapbox bbox restriction; use proximity bias instead

---

## Build 856 (2026-02-05)

### Route Search - Geocoding Fallback
- If Mapbox returns no results, retry without country restriction
- Fallback to Nominatim (with and without country restriction)

---

## Build 855 (2026-02-05)

### Route Search - GoTo Menu Width
- Dropdown menu can be wider than the button for long locations

---

## Build 854 (2026-02-05)

### Route Search - Button Sizing
- Reduced Go To button width to avoid right edge overflow

---

## Build 853 (2026-02-05)

### Route Search - Button Layout
- Split actions into left/right groups for consistent alignment

---

## Build 852 (2026-02-05)

### Route Search - Button Polish
- Restored Clear button border to match gray buttons
- Right-align Fit/Go while keeping Clear/Waypoint/GoTo left aligned

---

## Build 851 (2026-02-05)

### Route Search - Button Alignment
- Actions aligned to input left edge
- GoTo button height matches other buttons

---

## Build 850 (2026-02-05)

### Route Search - Custom GoTo Menu
- Replaced native select with a custom dropdown menu

---

## Build 849 (2026-02-05)

### Route Search - UI
- Increased right margin on GoTo list

---

## Build 848 (2026-02-05)

### Route Search - Reliability
- Hide diary routes when clicking Go (catch any stragglers)
- Added right margin to GoTo list

---

## Build 847 (2026-02-05)

### Route Search - Cleanup + Ordering
- GoTo list follows From → Waypoints (in field order) → To
- Clear removes any route markers and stale polylines
- Diary routes stay hidden while route search modal is open

---

## Build 846 (2026-02-05)

### Route Search - Country-Scoped Search
- Mapbox geocoding used when token exists; Nominatim fallback
- Country inferred from first day location and applied to search results
- Waypoint nickname edits no longer trigger geocode searches

---

## Build 845 (2026-02-05)

### Route Search - Waypoint Polish
- Clear now removes any stale route polylines
- Waypoint marker drag replaces route instead of stacking routes
- Waypoint markers more visible
- Route stats restyled to look like info (not a button)
- Waypoint names editable without triggering new search; GoTo uses nickname order

---

## Build 844 (2026-02-05)

### Route Search + Elevation Panel
- Route search info shows distance and duration only (no elevation stats)
- Elevation panel refit respects active route search without restoring diary routes

---

## Build 843 (2026-02-05)

### Elevation Panel - Block Map Clicks
- Map left-clicks are blocked while the cursor is over the elevation panel

---

## Build 842 (2026-02-05)

### Route Search - Waypoints + Modal Info
- Waypoint delete buttons
- Route info moved from map popup into route search modal
- Preserve route search when opening elevation panel; speed profile disabled for route search

---

## Build 841 (2026-02-05)

### Route Search - Multi-Waypoint + Drag
- Waypoints disabled until a destination is selected
- Map click adds waypoint only after To is set
- Multiple waypoint fields between From/To with drag handles
- Re-route after waypoint reorder or marker drag

---

## Build 840 (2026-02-05)

### Route Search - Waypoints Replot + Map Popup
- Map click popup shows waypoint label + coordinates and a single Add waypoint action
- Added waypoints now re-plot the route when both From/To are set
- Routing requests include extra waypoints for Mapbox/OSRM

---

## Build 839 (2026-02-05)

### UX - Add Waypoint From Map + Search
- Map click (with route search open) shows “Add waypoint”
- Waypoint search field added via new “Waypoint” toggle button in the route search modal
- Waypoints are added to the Go To list with W markers

---

## Build 838 (2026-02-05)

### Fix - Route Search Go To First Click Offset
- Forces map layout invalidation before panning
- Re-applies `panToLocation` after a short delay so the first Go To lands in the safe center

---

## Build 837 (2026-02-05)

### Fix - Route Search Go To + Route Hiding
- Go To now uses NavigationController pan offset so waypoint centers in safe area
- Diary routes remain hidden while route search modal is open

---

## Build 836 (2026-02-05)

### Cleanup - Remove Dev Modal + Debug Logs
- Removed Developer Tools modal and button
- Removed console debug sample-attachment diagnostics

---

## Build 835 (2026-02-05)

### Fix - Sample Week Boundary Attachment
- Uses both local and UTC ISO week keys plus adjacent weeks to attach GPS samples near week boundaries
- Prevents missing samples when activity timestamps fall in a different week file due to timezone shifts

---

## Build 830 (2026-02-05)

### Fix - Safari/Chrome Arc Timeline Backup GPS Samples Regression
- **Root cause**: Arc Editor changes introduced `normalizeBackupSample()` which requires `timelineItemId`
- **Safari path regression**: Safari import matches samples to items by date/time range, not by `timelineItemId`
- **Fix**: Made `timelineItemId` optional in `normalizeBackupSample()` for Safari path
- **Result**: GPS samples now load correctly for Arc Timeline backups again

---

## Build 829 (2026-02-05)

### UI - Developer Modal Button Labels
- Ensured dev modal buttons render labels (explicit text color + min width)

---

## Build 828 (2026-02-05)

### UI - Developer Modal Cleanup
- Simplified layout and grouped actions (Rebuild vs Utilities)
- Added Clear Log action and monospace log styling

---

## Build 827 (2026-02-05)

### Fix - Developer Modal Hookup
- Exposed `openDeveloperModal`, `closeDeveloperModal`, and `runDevAction` to the global scope for inline handlers

---

## Build 826 (2026-02-05)

### UI - Developer Tools Modal
- Added a developer modal to run common maintenance commands without the console
- Includes month/day inputs and actions for rebuilds and month listing

---

## Build 825 (2026-02-05)

### Fix - Notes Rebuild Spanning Visits
- Added `getPreviousMonthKey()` helper used by notes rebuild
- Notes rebuild now merges spanning visits from the previous month to avoid missing midnight visits

---

## Build 824 (2026-02-05)

### Tools - Rebuild Notes From Stored Timeline
- Added `rebuildDiaryNotesForDayFromStoredTimeline(dayKey)` for backup imports that don't store `_rawData`
- Added `rebuildDiaryNotesFromStoredTimeline(monthKey)` to rebuild a month using stored `timelineItems`
- Use these to refresh NO GPS tags without full re-import

---

## Build 823 (2026-02-05)

### Tools - Targeted Notes Rebuild
- Added `listMonthsFromDays()` console helper to list available months derived from day keys
- Added `rebuildDiaryNotesForDay(dayKey)` for targeted re-extraction when month rebuild fails

---

## Build 822 (2026-02-05)

### Fix - Notes Rebuild Fallback
- `rebuildDiaryNotesFromRawData(monthKey)` now falls back to day-key scanning if month index returns no records
- Allows rebuilds even when the month index isn't populated in IndexedDB

---

## Build 821 (2026-02-05)

### Fix - NO GPS Tags From Flat Samples
- `calculatePathDistance` now supports samples with flat `latitude/longitude` (no `location` object)
- Added `rebuildDiaryNotesFromRawData(monthKey)` console helper to rebuild notes without full reimport
- Use this to refresh NO GPS tags after loading older data

---

## Build 820 (2026-02-05)

### UI - Safari Import Paint Fix
- Forces an immediate UI paint before Safari starts indexing the FileList
- Progress notes now appear right away instead of after several seconds of blocking work

---

## Build 819 (2026-02-05)

### Fix - NO GPS Tags On Tracked Activities
- Added fallback to `sample.latitude/longitude` when `sample.location` is missing
- Applies to diary activity location extraction and route point building
- Prevents NO GPS tags on activities that actually have GPS samples

---

## Build 818 (2026-02-05)

### Fix - Contained Low-Signal Activities
- Suppresses low-signal activities fully contained within visit windows
- Only applies to activities with no notes and low signal (unknown/no GPS/zero distance/very short)
- Keeps real trips visible while eliminating tiny unknown noise inside visits

---

## Build 817 (2026-02-05)

### Fix - Suppress Tiny Unknown No-GPS Activities
- Filters out brief `unknown` activities with no GPS, no distance, and no notes (typical backup noise)
- Removes spurious 5–60s "Unknown • NO GPS" entries without affecting real trips

---

## Build 816 (2026-02-04)

### UI - Faster Safari Import Feedback
- Forced early UI paint before Safari file indexing to show progress notes immediately
- Helps avoid perceived freeze on large FileList scans

---

## Build 815 (2026-02-04)

### Fix - Replay Visit Markers Fallback
- Added visit coordinate fallback to `place.center` in diary note extraction, normalized entry extraction, and pin extraction
- This restores replay/location markers even for already-imported Arc Editor data where visit center coordinates were absent
- No reimport required for this fallback behavior

---

## Build 814 (2026-02-04)

### Fix - Replay Visits Missing For Arc Editor Imports
- Fixed Arc Editor visit normalization so missing `visit.latitude/longitude` does not create an invalid empty center object
- Importers now correctly fall back to place center coordinates when visit center is absent
- Restores visit markers/stops in replay animation for Arc Editor data

---

## Build 813 (2026-02-04)

### Fix - Diary/Stats Hiding Valid Car Trips
- Updated location-radius activity suppression in both diary rendering and stats filtering
- Motorized trips (`car`, `bus`, `train`, `motorcycle`, `boat`, `airplane`) are no longer suppressed by nearby visit radii
- Added distance-aware guard so longer trips are not hidden as local in-place noise
- Kept visit-radius cap (`150m`) for noise suppression stability

---

## Build 812 (2026-02-04)

### Fix - Oversized Visit Radius Hiding Trips
- Capped visit-radius filtering used by diary/stats activity suppression to a sane maximum (`150m`)
- Prevents very large place radii (from backup data) from hiding legitimate trip entries and undercounting day activity stats
- Map polylines logic unchanged

---

## Build 811 (2026-02-04)

### Tweak - Containment For Short Visits
- Updated containment so **any visit duration** can act as a container (short visits included)
- Preserved prior fix that **trip/activity entries are not hidden by containment**
- This keeps short-visit noise suppression while avoiding missing car trip lines

---

## Build 810 (2026-02-04)

### Fix - Missing Car Trips In Diary
- **Containment logic narrowed** so only long visits (>= 30 minutes) can act as containers
- **Trips/activities are no longer hidden by containment**, which restores missing car trip entries in diary output
- Keeps suppression behavior focused on nested visit noise instead of removing valid travel segments

---

## Build 809 (2026-02-04)

### Diagnostics - Sample Rejection Breakdown
- **Tightened sample diagnostics** to split rejected samples into:
  - `invalid` (failed normalization)
  - `out-of-scope` (valid sample whose `timelineItemId` is not in the current import set)
- Applies to both log panel and console diagnostics output

---

## Build 808 (2026-02-04)

### Diagnostics - Console Mirror
- **Import diagnostics now also write to browser console** (in addition to the in-app import log panel)
- Makes it easier to copy/paste Arc Editor import validation output from DevTools

---

## Build 807 (2026-02-04)

### Diagnostics - Backup Import Visibility
- **Added import diagnostics summary** at the end of backup imports (Chrome File System Access + Safari file-input modes)
- **Shows per-data-type counts** for files processed and records seen/accepted/rejected for places, notes, timeline items, and samples
- **Shows detected backup format** (`Arc Timeline` vs `Arc Editor`) in the import log

---

## Build 806 (2026-02-04)

### Feature - Arc Editor Backup Import Support
- **Folder validation updated**: Backup import now accepts Arc Editor directory structure (`items`, `places`, `notes`, `samples`) in addition to legacy Arc Timeline folders
- **Schema normalization**: Import now normalizes Arc Editor records for timeline items, places, notes, and samples during both directory and Safari file-input workflows
- **Batch JSON handling**: Import now reads both single-object and array-based JSON files, enabling Arc Editor monthly/week bucket files to import correctly

---

## Build 805 (2026-02-04)

### Fix - Dynamic Speed Y-Axis Label Gutter
- **No left clipping at high speeds**: Speed chart now measures y-axis label width and expands left padding dynamically

---

## Build 804 (2026-02-04)

### UI - High-Speed Axis Label Room
- **Speed y-axis gutter widened**: Increased left chart padding so high-speed labels (e.g., 1000+ km/h) are not clipped

---

## Build 803 (2026-02-04)

### UI - Reduced Chart Headroom
- **Top padding tuned**: Reduced profile chart top padding now that y-axis clipping is fixed

---

## Build 802 (2026-02-04)

### Fix - Y-Axis Top Label Clipping
- **Tick bounds corrected**: Major y-axis ticks now stay within chart bounds
- **Label anchor corrected**: Y-axis labels are centered on grid lines without extra pixel offset

---

## Build 801 (2026-02-04)

### UI - Taller Profile Panel
- **Fixed taller panel**: Increased profile chart height to reduce top y-axis label clipping
- **Map padding adjusted**: Increased bottom viewport margin so routes are not hidden behind taller panel

---

## Build 800 (2026-02-04)

### Fix - Top Axis Label Clipping
- **Lowered chart y-max pixel region**: Increased chart top padding so top y-axis labels have headroom

---

## Build 799 (2026-02-04)

### UI - Axis Label Baseline
- **Y-axis labels centered**: Canvas y-axis labels now use middle baseline to reduce top-label clipping

---

## Build 798 (2026-02-04)

### UI - Profile Panel Height
- **Fixed taller panel**: Increased profile chart area height to reduce top y-axis label truncation

---

## Build 797 (2026-02-04)

### UI - Speed Axis Tick Steps
- **Nice steps**: Speed profile y-axis now uses 2/5/10/20-style increments based on range

---

## Build 796 (2026-02-04)

### UI - Elevation Gain/Delta Ordering + Gain Consistency
- **Tag order**: Elevation `Gain` now appears immediately before `Δ`
- **Gain calc**: Elevation gain in profile now avoids cross-segment jumps to better match day stats

---

## Build 795 (2026-02-04)

### UI - Elevation Stats Alignment
- **Elevation panel now shows both Gain and Δ** for the selected/full range
- **Speed panel unchanged** (still shows Median, no Δ)

---

## Build 794 (2026-02-04)

### Fix - NavigationController Instant Day Scroll
- **Main path fixed**: `NavigationController.navigateBy('day')` now passes instant-scroll intent to day selection
- **Boundary behavior respected**: Cross-month day navigation now uses hard jump as intended

---

## Build 793 (2026-02-04)

### Fix - True Instant Diary Jump
- **No smooth fallback**: Instant mode now sets `scrollTop` directly to cancel in-flight smooth scrolling
- **Boundary navigation**: Cross-month moves now perform an actual hard jump in the diary panel

---

## Build 792 (2026-02-04)

### UX - Day Navigation Boundary Behavior
- **Instant at month boundaries**: Adjacent cross-month day moves now scroll instantly
- **Within-month rule unchanged**: Same-month moves still use day-delta threshold

---

## Build 791 (2026-02-04)

### UX - Adaptive Day Scroll Speed
- **Day-delta based**: Instant scroll now uses actual day gap (>5 days), not keypress burst count
- **Boundary correctness**: Adjacent month boundary moves (e.g. 2026-02-01 → 2026-01-31) remain smooth

---

## Build 790 (2026-02-04)

### UI - Default Day Selection via NavigationController
- **Selects day + highlights title**: Uses `NavigationController.selectDay` when opening profile panel

---

## Build 788 (2026-02-04)

### Fix - Profile Panel Map Refit
- **Bounds adjust**: Refit map bounds after opening the profile panel so routes avoid the panel

---

## Build 787 (2026-02-04)

### UI - Speed Stats + Default Day Selection
- **Speed Δ removed**: Delta stat is hidden in Speed mode
- **Default day**: Opening the profile panel selects the first day if none is selected

---

## Build 786 (2026-02-04)

### UI - Asymmetric Below/Above Sea-Level Padding
- **Independent padding**: Negative and positive elevation ranges now pad independently

---

## Build 785 (2026-02-04)

### UI - Axis Label Padding
- **Top label visibility**: Increased chart top padding to avoid truncated y-axis labels

---

## Build 784 (2026-02-04)

### UI - Elevation Axis Tick Steps
- **Nice steps**: Major y-axis lines now use 5/10/20/50/100-style steps based on range

---

## Build 783 (2026-02-04)

### Fix - Zero Line Refinement
- **Subtle zero line**: Reduced prominence for below-sea-level charts
- **0m label**: Ensures a 0 mark on the y-axis when negatives are present

---

## Build 782 (2026-02-04)

### Fix - Zero Line for Negative Elevation
- **Prominent zero line**: Adds a stronger 0m line when data crosses below sea level

---

## Build 781 (2026-02-04)

### Fix - Negative Elevation Support
- **Below sea level**: Elevation chart now allows negative values when present

---

## Build 780 (2026-02-04)

### UI - Filter Spikes Selection Behavior
- **Preserve selection**: Toggling the speed spike filter no longer clears the active range

---

## Build 779 (2026-02-04)

### UI - Speed Delta Stat
- **Speed Δ**: Speed panel now shows max-min delta instead of '--'

---

## Build 778 (2026-02-04)

### UI - Profile Panel Polishing
- **Filter spikes tag**: Aligned with stats tags and matched height
- **Dbl-click guard**: Elevation/Speed panel consumes double-clicks so map doesn't zoom

---

## Build 777 (2026-02-04)

### Enhancement - Speed Outlier Filtering
- **Robust filter**: Rolling median + MAD to clamp GPS spikes
- **Acceleration check**: Activity-aware acceleration threshold catches extreme jumps
- **User toggle**: Speed spike filter can be enabled/disabled in the profile panel

---

## Build 776 (2026-02-04)

### UI - Profile Stats + Selection Tweaks
- **Stats height match**: Stat tags now match the Elevation/Speed toggle button height
- **Selection marker**: Map marker now moves during drag selection

---

## Build 775 (2026-02-04)

### UI - Profile Selection Tweaks
- **Clear on tab switch**: Selection resets when toggling Elevation/Speed
- **Elevation stats**: Median tag hidden in Elevation mode
- **Stats size**: Increased stat tag font size
- **Marker behavior**: Map position marker remains during selection drag

---

## Build 774 (2026-02-04)

### UI - Profile Selection Stats Refinements
- **Stats as tags**: Each statistic appears in its own pill for readability
- **Header spacing**: Added breathing room before the close button
- **Selection lifecycle**: Clears selection on map bounds changes or segment selection
- **Selection scaling**: Selection adjusts on window resize/panel width changes
- **Full-range stats**: Stats show full profile when no selection is active

---

## Build 773 (2026-02-04)

### Enhancement - Profile Selection Stats
- **Drag-to-select range**: Select a portion of the Elevation/Speed chart
- **Stats in header**: Elevation shows Max/Min/Avg/Δ, Speed shows Max/Min/Median/Avg
- **Added distance & duration**: Always shown for the selected range when timestamps are available

---

## Build 772 (2026-02-04)

### UI - Tools Menu Label + Tighter Spacing
- **Rename**: "Elevation Profile" is now "Elevation & Speed"
- **Tighter list**: Reduced item padding and line height for a more compact menu

---

## Build 771 (2026-02-04)

### UI - Wider Default Diary Panel
- **Default width**: Set diary panel initial width to 33% to show full header controls by default

---

## Build 770 (2026-02-04)

### Enhancement - Profile Panel Interaction + Segment Sync
- **Disable map drag over panel**: Prevents map panning when cursor is inside the elevation/speed panel
- **Segment-linked profiles**: Clicking a route polyline now uses that segment for elevation/speed charts

---

## Build 767 (2026-02-04)

### Enhancement - Speed Profile in Elevation Panel
- **Single panel toggle**: Added Elevation/Speed tabs to the existing profile panel
- **Speed chart**: Renders speed (km/h) from timestamped route points with matching map cursor
- **Graceful fallback**: Shows a no-data message when speed data is unavailable

---

## Build 766 (2026-02-03)

### Fix - Sanitize Rendered HTML + Robust Day Hash
- **Sanitize Markdown render**: Diary view now sanitizes `marked` output to prevent injected HTML execution
- **Sanitize location view**: Location markdown is sanitized before display
- **Use DOMPurify**: Added DOMPurify for HTML sanitization, with escape fallback
- **Robust content hash**: Handles numeric `placeId` and `item.place` IDs to avoid hash errors and missed updates

---

## Build 765 (2026-02-02)

### Fix - Close Search Popup When Closing Diary
- **Also close on diary exit**: Search popup now closes when closing the diary reader (not just Import Data)
- **Root cause**: Popup is a child of document body, not the modal overlay, so it persisted when modal hid

---

## Build 764 (2026-02-02)

### Enhancement - Redesigned Acknowledgements Modal
- **Card-based layout**: Clean categorized sections with icons
- **Added OSRM**: Free routing engine now credited in Services
- **Added Open-Elevation**: Elevation data API now credited in Services
- **Clickable links**: All libraries and services link to their websites
- **License badges**: Shows license type (MIT, BSD-2, ODbL) where applicable
- **Better visual hierarchy**: Category headers with icons, consistent spacing

---

## Build 763 (2026-02-02)

### Fix - Close Search Popup on Import
- **Auto-close**: Location search popup now closes when user clicks "Import Data" button
- **Clean state**: Prevents stale search UI when returning to import screen
- **Exposed function**: `closeSearchPopup` now available globally via `window.closeSearchPopup`

---

## Build 762 (2026-02-02)

### Fix - Waypoint Navigation Accuracy (v3)
- **Correct offset math**: Calculates safe area center vs map center offset properly
- **No animation**: Uses `setView` without animation to avoid blurry tiles during zoom
- **Pre-calculated position**: Converts waypoint to adjusted latlng before setting view
- **Fixes**: Target now centers in safe area, not at edge; tiles load crisp

---

## Build 761 (2026-02-02)

### Fix - Waypoint Navigation Accuracy (v2)
- **Two-step animation**: First flies to waypoint, then pans to center in safe area
- **Post-zoom offset**: Offset calculation now happens after zoom completes, at the correct scale
- **Smoother animation**: Slight visual two-step but more accurate final position

---

## Build 760 (2026-02-02)

### Fix - Waypoint Navigation Accuracy
- **More reliable centering**: Switched from `panToLocation` to `flyToBounds` for waypoint navigation
- **Proper padding handling**: `flyToBounds` correctly applies padding during the animation, not before
- **Consistent first-try accuracy**: Waypoints now center correctly on the first selection
- **Issue was**: Offset calculation happened before zoom animation, causing slight misalignment

---

## Build 759 (2026-02-02)

### Enhancement - More Elevation Data Points
- **Increased resolution**: Now samples up to 500 points (was 100) for better elevation profile detail
- **Batch requests**: Splits large requests into 200-point batches with small delays between
- **Even sampling**: Uses improved algorithm to evenly distribute sample points along route
- **Long trip support**: Better elevation profiles for longer journeys

---

## Build 758 (2026-02-02)

### Enhancement - Route Search Elevation Panel Integration
- **Elevation panel support**: Route search elevation data now displays in the elevation graph panel
- **Automatic update**: Elevation panel refreshes when route search elevation data loads
- **State management**: Route search state (`routeSearchState`) exposed globally for cross-module access
- **Clean cleanup**: Elevation data cleared when route search is cleared

---

## Build 757 (2026-02-02)

### Enhancement - Route Search with Mapbox & Elevation
- **Mapbox Directions**: Uses Mapbox Directions API when token available (better routing quality)
- **OSRM fallback**: Falls back to free OSRM routing when no Mapbox token configured
- **Elevation data**: Fetches elevation profile via Open-Elevation API for all routes
- **Elevation stats**: Shows total climb (↑) and descent (↓) in route info popup
- **Async loading**: Elevation fetched after route displays, doesn't block UI

---

## Build 756 (2026-02-02)

### Enhancement - Route Search Navigation
- **Safe area centering**: Waypoint navigation now centers locations in the visible map area, accounting for diary panel overlay
- **Tile loading**: Waits for map pan/zoom to complete and tiles to load before opening popup
- **Uses NavigationController**: Integrates with existing viewport margin calculations for consistent centering

---

## Build 755 (2026-02-02)

### Enhancement - Route Search UI Cleanup
- **Removed divider line**: Removed unnecessary horizontal line above action buttons
- **Clean map view**: Map layers cleared when search opens (like replay), restored when closed
- **Exposed map functions**: `clearMapLayers()` and `showDayMap()` now available globally for external tools

---

## Build 754 (2026-02-02)

### Enhancement - Route Search Waypoint Navigation
- **Waypoint dropdown**: "Go to..." dropdown replaces Start/End buttons, supports future multi-waypoint routes
- **Popup offset fix**: Marker popups now offset upward so they don't obscure the pin markers
- **Scalable design**: Waypoints stored in array, ready for intermediate waypoint support

---

## Build 753 (2026-02-02)

### Enhancement - Route Search Improvements
- **Better markers**: New pin-style markers with A/B labels for start/end points (green/red gradient design)
- **Renamed Reset View to Fit**: Clearer button label, fits entire route in view

---

## Build 752 (2026-02-02)

### Fix - Replay Popup Alignment
- **Popup now aligns with sprite**: Location popup signs now appear directly above the sprite marker instead of at the location's database coordinates
- **Consistent behavior**: Fixed in all code paths - animation arrival, seeking by timeline, and seeking by time
- **Problem was**: Popup was anchored to location coords from database, while sprite was at nearest GPS route point (often 50-200m away)

---

## Build 738 (2026-02-01)

### Fix - Route Search Modal UI
- **Close button placement**: Added `flex: 1` to title and `flex-shrink: 0` to close button for proper positioning
- **Dropdown list overflow**: Changed popup `overflow` from `hidden` to `visible` so dropdowns can extend outside
- **Dropdown z-index**: Increased dropdown z-index to 2001 to appear above the modal
- **Compact list items**: Reduced padding (6px 10px) and line-height (1.3) for more items in view
- **Removed border line**: Removed `border-top` from first search result item
- **Route zoom fix**: Now uses `NavigationController.mapPadding` to account for diary panel when fitting route bounds

## Build 737 (2026-02-01)

### Fix - Route Search Go Button
- **Exposed map globally**: Added `window.map = map` after map initialization
- **Route search now works**: `getRouteFromSearch()` in map-tools.js can now access the Leaflet map instance

## Build 736 (2026-02-01)

### Fix - Diary Location Click for Route Search
- **Fixed diary click targeting**: Was targeting `.location-section` which only exists in Analysis mode
- **Now targets diary entries**: Finds `<li>` elements containing `.location-data` spans with lat/lng
- **Gets location name**: Extracts location name from `data-location` attribute
- **Supports both modes**: Works in regular diary view AND Analysis mode location list
- **Updated CSS**: Added hover styling for `li.route-clickable` entries

## Build 735 (2026-02-01)

### Refactor - Route Search Moved to map-tools.js
- **Moved route search**: All route search functions moved from app.js to map-tools.js where map tools belong
- **Functions moved**: activateLocationSearch, closeSearchPopup, clearRouteSearch, onSearchFocus, onSearchInput, performRouteSearch, selectRouteLocation, getRouteFromSearch, resetRouteView, setRouteLocationFromDiary, hasActiveRouteSearch
- **Uses window.map**: Functions now reference `window.map` since map is defined in app.js
- **Clean separation**: app.js handles diary/UI logic, map-tools.js handles all map tool functionality

## Build 734 (2026-02-01)

### Cleanup - Removed Old LocationSearch Class
- **Deleted LocationSearch class**: Removed entire 800-line class from map-tools.js (was causing conflicts)
- **Removed bridge functions**: Deleted toggleSearchPopup, handleSearchKeydown, selectSearchResult, hasActiveLocationRoute
- **Updated references**: All code now uses the new Route Search modal
- **Cleaned up initialization**: Removed `window.locationSearch = new LocationSearch(map)` from map setup
- **Updated refit logic**: NavigationController now uses `window.routeSearchLayer` instead of old class

## Build 732 (2026-02-01)

### Enhancement - Improved Route Search
- **Renamed button**: "Get Route" button renamed to "Go" for simplicity
- **Single location support**: Go button enabled when only From is entered - navigates directly to that location
- **Diary location clicks**: Click any location name in the diary to populate From/To fields when search modal is open
- **Visual feedback**: Diary locations show crosshair cursor and highlight when clickable
- **Keep modal open**: Modal stays open after navigation for further interactions
- **Reset View button**: New button appears after navigation to reset the map view to show the route/location
- **Clear improvements**: Clear button now properly removes all route elements from the map

## Build 731 (2026-02-01)

### Feature - Intuitive Route Search UI
- **From/To fields**: New dual-field interface - enter starting point and destination separately
- **Auto-complete search**: Type to search, results appear in dropdown below each field
- **Visual feedback**: Fields highlight when location is selected
- **Go button**: Enabled when From location is selected
- **Clear button**: Reset both fields and remove route from map
- **Auto-focus**: After selecting From, automatically focuses To field
- **Route display**: Shows route line, start/end markers, distance and duration popup

## Build 728 (2026-02-01)

### Fixes - Modal Fixed Positioning
- **Moved modals to body**: Modals now placed at end of `<body>`, outside any containers with transforms/filters
- **Root cause fixed**: `backdrop-filter` on parent `.modal-header` was creating a new containing block, breaking `position: fixed`
- **True viewport centering**: Modals now properly center relative to the viewport, not a transformed parent

## Build 727 (2026-02-01)

### Fixes - Simple CSS Centering for Modals
- **CSS-based centering**: Modals now use `position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%)` for reliable centering
- **Removed complex JS positioning**: Deleted `positionModalInSafeSpace()` function - CSS handles initial centering
- **Drag converts to absolute**: When dragging starts, converts from CSS transform centering to explicit left/top positioning
- **Reset on reopen**: Modals reset to center position each time they're opened

## Build 725 (2026-02-01)

### Fixes - Modal Positioning and Drag
- **Centered positioning**: Modals now center both horizontally AND vertically in safe space
- **Pre-measure dimensions**: Temporarily shows modal with visibility:hidden to get accurate dimensions before positioning
- **Fixed drag with routes**: Added stopPropagation and capture phase listeners to prevent map from intercepting drag events
- **Respects bottom margin**: Accounts for elevation panel or other bottom margins when centering

## Build 724 (2026-02-01)

### Feature - Draggable Tool Modals
- **New draggable modals**: Search Location and Transparency tools are now floating draggable modals
- **Safe space positioning**: Modals open centered in the safe map space (between Diary and Stats panels)
- **Drag header**: Click and drag the header bar to move modals anywhere on screen
- **Close button**: Each modal has a close button in the header
- **AppleTV style**: Frosted glass design matching other floating panels
- **Uses NavigationController.margins**: Respects panel visibility for smart positioning

## Build 722 (2026-02-01)

### Fixes - Popup Positioning and Visibility
- **Removed wrapper divs**: Eliminated unnecessary wrapper elements that were blocking popup visibility
- **Fixed CSS override**: Use `right: unset` instead of `right: auto` to properly override CSS fixed positioning
- **Simplified HTML**: Popups now exist directly without wrapper containers
- **Search Location popup**: Positions directly below the Tools button
- **Transparency popup**: Positions directly below the Tools button
- **Mutual exclusivity**: Opening one popup closes the other

## Build 720 (2026-02-01)

### Fixes - Tools Dropdown and Safari Animation Flash
- **Search Location tool**: Now properly shows wrapper element so popup is visible
- **Transparency tool**: Now properly shows wrapper element so popup is visible
- **Safari animation flash fix**: Animation player now sets opacity to 0 before displaying, positions, then reveals - prevents brief flash at default position in Safari

## Build 718 (2026-02-01)

### Fixes - Elevation Panel Dark Map Visibility
- **Increased background opacity**: Panel background changed from 5% to 85% white for visibility on dark map styles
- **Added subtle border**: Thin border helps panel stand out against any map background
- **Enhanced shadow**: Stronger drop shadow provides depth separation from map
- **Works on all map styles**: Panel now readable on satellite, dark, and light map themes

## Build 717 (2026-02-01)

### Enhancement - Elevation Chart Activity Colors
- **Activity-colored fill**: Chart fill now uses activity-specific colors instead of generic blue
- **Gradient per segment**: Each segment has its own gradient fill matching the activity type (walking, cycling, driving, etc.)
- **Improved visibility**: Color-coded fills make it easier to identify activity types at a glance

## Build 716 (2026-02-01)

### Fixes - Elevation Panel Map Refit
- **Map refit on panel open/close**: Removed `noRefit: true` so map properly adjusts bounds when elevation panel opens or closes
- **Works in month view**: Map content now shifts up to avoid panel even in month overview mode

## Build 715 (2026-02-01)

### Fixes - Elevation Panel UX
- **Smart tooltip positioning**: Tooltip now flips to left side of cursor when near right edge of panel
- **Day mode requirement**: Panel now shows "Select a specific day to view elevation profile" when in month view

## Build 714 (2026-02-01)

### Fixes - Elevation Panel Integration
- **Bottom margin registration**: Panel now registers with NavigationController.margins.bottom so map content avoids the panel area
- **Tools button styling**: Fixed popup-open state not showing blue background (was being overridden by modal-header !important rules)

## Build 713 (2026-02-01)

### Fixes - Elevation Panel Refinements
- **Dynamic positioning**: Panel now uses NavigationController.margins for safe space positioning
- **Auto-reposition**: Panel repositions when diary/stats panels open/close
- **Larger map marker**: Increased elevation crosshair marker from 16px to 28px for visibility
- **Tooltip overflow**: Fixed tooltip being truncated at panel edge
- **Proper margins**: Increased buffer to 30px so panel doesn't touch diary/stats panels
- **No filter reset**: Fixed bug where opening elevation panel was resetting activity filters

## Build 712 (2026-02-01)

### Feature - Elevation Profile Panel
- **New Elevation Profile**: Floating panel showing altitude vs distance for visible routes
- **Interactive chart**: Hover to see altitude, distance, and grade at any point
- **Map marker sync**: Crosshair marker appears on map at hovered position
- **Visible routes only**: Chart only shows routes currently visible in map viewport
- **Activity colors**: Chart line segments colored by activity type (walking, cycling, driving)
- **Auto-update**: Chart updates when panning/zooming map or changing filters

### Feature - Tools Dropdown Menu
- **Consolidated toolbar**: Search, Measure, Elevation, Transparency, Animation, and Filter tools now in single "Tools" dropdown
- **Cleaner UI**: Reduces toolbar clutter while keeping all tools accessible
- **Mutual exclusivity**: Elevation panel and Animation player share same space - opening one closes the other

### Technical
- Elevation uses existing altitude data from Arc Timeline imports
- Canvas-based chart rendering with retina display support
- Haversine distance calculation for accurate distance measurements

## Build 711 (2026-01-20)

### Improvement - Event Slider UX Refinements
- **Cancel returns to list**: Cancel button now returns to event list instead of closing slider
- **Save/Delete return to list**: After saving or deleting, returns to event list view
- **No map shift on edit**: Opening event editor no longer shifts the map (slider was already open)
- **Wider time inputs**: Date inputs narrower, time inputs wider to prevent clipping
- **Events button border**: Added grey border to events button for clearer affordance
- **Search closes events**: Pressing Enter to search closes event slider to make room
- **Reverse chronological order**: Both event list and search results now show newest first

### Bug Fix
- Fixed `getEvent is not defined` error when navigating to events

## Build 710 (2026-01-20)

### Improvement - Event List UI Refresh
- **Cleaner design**: Removed colored dot from event list items
- **Blue Edit button**: Replaced pencil icon with styled "Edit" button
- **Wider slider**: Increased event slider width to 380px to fit date ranges on one line
- **Simplified metadata**: Color is now derived from category (removed separate color picker)
- **Click to navigate**: Clicking event navigates to start date; Edit button opens editor

## Build 709 (2026-01-20)

### Improvement - Event Navigation and UX
- **Click to navigate**: Clicking an event in the list now navigates to the event's start date
- **Edit button**: Added pencil (✎) edit button on each event item for editing
- **Slider close sequence**: When closing diary with event slider open, slider closes first (animates), then diary closes
- **Better separation**: Navigation and editing are now separate actions for clearer UX

## Build 708 (2026-01-20)

### Feature - Events (Multi-Day Date Ranges)
- **New Events system**: Define named date ranges for vacations, conferences, multi-day trips, etc.
- **Event metadata**: Name, start/end date+time, description, category, and color
- **Visual creation**: Click diary entries to set start/end bounds, or enter dates/times manually
- **Event slider UI**: Dedicated panel (similar to search results) for browsing and editing events
- **Category management**: Create custom categories (Vacation, Conference, Trip, etc.) with associated colors
- **[EVENT] tag**: Day titles show event indicator when viewing days within an event
- **Analysis integration**: Event dropdown in Analysis page auto-fills date/time range filters
- **Data persistence**: Events stored in localStorage and included in export/import for backup
- **Focus synchronization**: Event slider unfocuses with diary panel when clicking map

### UI Improvements
- Events button (📅) in diary header toggles the event slider
- Clicking diary closes event slider automatically
- Event slider becomes transparent when unfocused (like diary panel)

## Build 707 (2026-01-20)

### Fix - JSON Import Showing Stale Results Panel
- **Fixed**: JSON import showed conflicting results - correct report in log, but stale "0 days" in legacy results panel
- **Root cause**: JSON import didn't hide the `#results` div used by Safari backup import
- **Result**: Both panels were visible simultaneously with different (incorrect) data
- **Solution**: JSON import now hides the legacy results panel when starting

## Build 706 (2026-01-20)

### Feature - Delete Day Console Function
- **Added**: `deleteDay("YYYY-MM-DD")` console function to delete a specific day from the database
- **Safety**: Requires two-step confirmation - first shows what will be deleted, then requires `confirmDeleteDay()` to execute
- **Use case**: Fixing duplicate data issues or removing corrupted day entries

## Build 705 (2026-01-20)

### Fix - Backup Import Missing Merge Logic for Incremental Updates
- **Fixed**: Incremental backup imports could lose existing items or create duplicates
- **Root cause**: Safari backup import wasn't merging new items with existing items in the database
- **Problem scenario**: When only some items changed, the day would be overwritten with only the changed items, losing the rest
- **Solution**: Added merge logic to Safari backup import matching the JSON import behavior
- **Added**: `diagnosePlaces()` console function for debugging place name resolution issues

## Build 704 (2026-01-19)

### Fix - NO GPS Tag Incorrectly Shown on Activities with GPS Data
- **Fixed**: Activities with GPS samples were incorrectly showing "No GPS" tag
- **Root cause**: Code assumed the first sample (`samples[0]`) had valid location data
- **Problem scenario**: If the first GPS sample was invalid (missing/null location), the code failed to find coordinates even though other samples had valid data
- **Solution**: Now searches through all samples to find the first one with valid location coordinates
- **Result**: Activities with routes plotted on the map will no longer show the "No GPS" tag

## Build 703 (2026-01-19)

### Improvement - Smarter JSON Import Skip Logic
- **Content hash comparison**: Import now uses a content hash instead of item count to detect changes
- **Detects all user edits**: Activity type changes (car→walk), place reassignments, merging/deleting items, adding notes
- **Problem solved**: Previously, cleaning up a day (merging/deleting items) resulted in fewer items, which was incorrectly skipped
- **How it works**: Hash captures activity types, place IDs, and note presence for each item

## Build 700 (2026-01-19)

### Fix - Replay Location Detection Refinement
- **Reverted timeline markers and deceleration** to use globally closest point (for correct positioning)
- **Improved detection logic**: Only searches for route points *ahead* of current position
- **Better popup alignment**: Uses route point coordinates (not location center) so sprite and popup align
- **Affected function**: Only `checkForLocationInPath()` changed; `findNearestStop()` and `createTimelineMarkers()` restored

## Build 699 (2026-01-19)

### Fix - Replay Locations Missed on Loop Routes (Partial - see Build 700)
- **Fixed locations being missed when route passes same area twice**: On loop routes, locations were detected at the wrong time
- **Root cause**: Location detection found the *globally closest* route point to a location's coordinates, which could be from a later pass through the same area
- **Example**: Bloodwood Track was visited at 7:06 AM but the closest route point was from the return trip at 7:59 AM, so the sprite passed by without stopping
- **Solution**: Now finds the *first* route point within 100m of each location, matching the natural flow of arrival
- **Affected functions**: `checkForLocationInPath()`, `findNearestStop()`, `createTimelineMarkers()`

## Build 698 (2026-01-19)

### Fix - Replay Locations Skipped or Out of Order
- **Fixed locations being missed during replay**: Some locations wouldn't show their popup during playback
- **Root cause**: `checkForLocationInPath()` returned the first location found in the travel segment, not the earliest one on the route
- **Example**: If locations A and B were both in a segment, B might be returned if it appeared earlier in the location array, causing A to be skipped
- **Solution**: Now finds ALL locations in the segment and returns the one with the smallest distance on the route

## Build 697 (2026-01-19)

### Fix - Ghost Items Hiding Real Data
- **Fixed missing diary entries**: Some visits and activities were missing from the diary but appeared on the map
- **Root cause**: "Ghost" timeline items with 0 GPS samples could act as containers and hide legitimate items with samples
- **Example**: A 0-sample walking activity from 6:27-6:55 AM would hide the real visit at 6:27 AM and walk at 6:28 AM that had GPS data
- **Solution**: New `filterGhostItems()` function removes 0-sample items that overlap >50% with items that have samples
- **Honest gaps**: Items with 0 samples that don't overlap are kept, showing gaps in the timeline where data is genuinely missing

### Technical Details
- Ghost filtering applied in both backup import and JSON import paths
- Overlap threshold: 50% of the ghost item's duration must overlap with a real item
- Filter runs after merging spanning visits but before extraction functions

## Build 696 (2026-01-19 15:08)

### Feature - Safari Backup Import Support
- **Safari now supported**: Backup import works in Safari using `webkitdirectory` fallback
- **Hybrid approach**: Chrome/Edge use fast File System Access API, Safari uses controlled batching
- **Memory management**: Safari imports use batch size of 10 files with explicit pauses for garbage collection
- **Same functionality**: Both methods support all options (missing days only, force rescan, incremental sync)
- **Progress feedback**: Safari mode shows clear messaging about slower import speed
- **Memory flush before import**: Triggers GC (if available) and 100ms delay before starting import

### Fix - Safari IndexedDB Cursor Bug
- **Fixed initialization crash**: Safari threw "Unable to open cursor" when using `openCursor(null, 'nextunique')` on an index
- **Root cause**: Safari's IndexedDB implementation has a bug with cursor direction parameter on indexes
- **Solution**: Changed `getDBStats()` to use `getAllKeys()` instead of cursor, then extract unique months from day keys
- **All browsers work**: The fix works in Chrome, Firefox, and Safari

### Technical Details
- `selectBackupFolder()` now detects browser capability and routes appropriately
- New `importFromBackupFiles()` function handles FileList from `webkitdirectory`
- Safari batch size: 10 files, Chrome batch size: 50 files
- Safari pause between batches: 5ms (allows GC)
- `getDBStats()` now uses `getAllKeys()` instead of `monthIndex.openCursor(null, 'nextunique')`

## Build 695 (2026-01-19)

### UI Fix - Replay Close Button Position
- **Close button inside controller**: Moved the close button from absolute-positioned outside to inside the side controls
- **Follows GUI convention**: Close button now at top of right-side controls (above +/- zoom buttons)
- **Consistent styling**: Uses the same styling as zoom buttons with a subtle red tint

### Enhancement - Option+Arrow Keyboard Shortcuts
- **Option+Up Arrow**: Navigate to first entry in the month (same as Home key)
- **Option+Down Arrow**: Navigate to last entry in the month (same as End key)
- **Helps keyboards without Home/End**: Standard Mac keyboards lack these keys

## Build 694 (2026-01-18)

### Fix - Timeline Bar Now DISTANCE-based (Reverted from TIME)
- **Consistent distance-based timeline**: All timeline components now use DISTANCE, not TIME
  - Timeline markers positioned by distance along route
  - Progress bar shows distance traveled / total distance
  - Clicking seeks to percentage of total trip distance
- **Trip player concept**: A 12-hour stay at one location takes minimal timeline space (no distance traveled)
- **Fixes broken seeking**: Build 687 changed to TIME-based but only changed seeking, not markers/progress - causing mismatches

### Enhancement - Click "Next: Location" to Skip Ahead
- **Clickable next stop**: The "Next: Westfield Car Park" text in the replay controller is now clickable
- **Skips to location**: Clicking jumps to that location's start time, same as clicking the location in the diary

### UI Improvements
- **Speed display centered**: Digital speedometer value now center-aligned instead of right-aligned
- **Speed color removed**: Speedometer no longer changes color based on speed (was misleading since sprite doesn't move at real speed)

## Build 693 (2026-01-18)

### Refactoring - Replay System Extraction
- **New file `replay.js`**: Extracted the entire replay system (~1,688 lines) into a standalone `ReplayController` class
- **Dependency injection**: ReplayController receives dependencies from app.js via `init()` method
- **Backward compatible**: All existing global functions (`toggleReplayController`, `replaySeekToTime`, etc.) continue to work
- **app.js reduced**: From 15,214 to 13,526 lines (-11%)
- **Completes Phase 3** of the refactoring plan

## Build 692 (2026-01-18)

### Fix - Reset Sprite Icon When Seeking
- **Icon resets on seek**: When seeking during replay, the sprite icon now resets to the current activity type (walking, driving, etc.) instead of staying as the finish flag

## Build 691 (2026-01-18)

### Fix - Center Map on Location When Seeking
- **Centers on location coordinates**: When seeking to a location, the map now centers on the location's coordinates (where the popup appears) rather than the route point
- **Proper visibility**: Both the sprite and popup are now visible and centered on screen

## Build 690 (2026-01-18)

### Fix - Popup Now Matches Clicked Entry
- **Uses target time for matching**: When seeking from a diary click, the popup now matches based on the clicked entry's start time, not the nearest route point's time
- **Fixes timing edge case**: Previously, if the nearest route point was slightly before the visit window, no popup would appear

## Build 689 (2026-01-18)

### Enhancement - Show Location Popup When Seeking
- **Popup appears on seek**: When clicking a diary location during replay, the location popup sign now appears immediately at the seeked position

## Build 688 (2026-01-18)

### Feature - Diary Clicks Work During Replay
- **Same day clicks**: Clicking a diary entry on the same day as the replay pauses playback and seeks to that entry's start time
- **Different day clicks**: Clicking a diary entry on a different day closes the replay and navigates normally
- **New function**: `replaySeekToTime(timestamp)` allows programmatic seeking to any time during replay

## Build 687 (2026-01-18)

### Change - Timeline Bar Now Uses TIME Instead of Distance
- **Markers positioned by visit start time**: Timeline location markers now show WHEN you visited a location, not where the route passes nearest to its GPS coordinates
- **Progress bar shows time progress**: The progress indicator now reflects how far through the day's TIME you are, not distance traveled
- **Seeking by time**: Clicking on the timeline jumps to that TIME in the day, taking you to the correct map position
- **Fixes "Lyre Birds" issue**: Locations like "Lyre Birds" (marked during a walk) now appear at the correct position on the timeline, not at an earlier point where the route happened to pass near the same GPS coordinates

## Build 686 (2026-01-18)

### Fix - Popup Timing Now Matches Deceleration
- **Popup triggers when sprite reaches closest route point**: Now uses same logic as deceleration - finds THE closest route point to the location and triggers when sprite reaches it
- **Popup appears at location's actual coordinates**: The sign appears at the picnic area/building, not on the road
- **Previous bug**: `checkForLocationInPath` was triggering when ANY point in the travel segment was near a location, causing early popup. Now only triggers when passing the specific closest point.

## Build 685 (2026-01-18)

### Fix - Popup and Progress Markers Now Match Sprite Position
- **Popup appears at sprite position**: The location popup now appears where the sprite stops on the route, not at the location's abstract coordinates (which may be off-road)
- **Progress bar markers use same logic as deceleration**: Markers now show where the sprite will stop (closest route point to location), matching the deceleration behavior
- **Example**: West Gap Creek Picnic Area - popup now appears where the car stops on the road, not up at the picnic area building

## Build 684 (2026-01-18)

### Fix - Replay Location Detection Requires Time AND Proximity
- **Popup no longer appears ahead of actual location**: Previously, the popup triggered when the time entered the visit window, even if the sprite was still traveling. Now requires BOTH time match AND sprite within 150m of location

## Build 683 (2026-01-18)

### Fix - Replay Location Popups at Correct Position
- **Location popups now appear at actual location coordinates**: Previously, popups appeared at the sprite's position on the route (e.g., in a car park) instead of the location's actual coordinates
- Fixes issue where short-duration visits showed their sign in the wrong place
- Sprite still follows the route but popup appears at the location

### Fix - Containment Logic Improvements
- **Activities that depart a location are no longer hidden**: Car trips (and other activities) that start during a long visit but end after it now show correctly
- **Rule**: Items are only hidden if they start AND end within a container's timespan
- **Example**: Car trip starting 1 minute before OurPlace ends but finishing 7 minutes later is shown (it's a departure trip)
- **All items can be containers**: Removed arbitrary duration thresholds - Arc defines what's meaningful
- Fixes missing car trips that overlapped slightly with the previous visit's end time

### Fix - Place Name Prioritization (Build 681)
- **Fixed place names showing generic names instead of user-defined names**: `getSmartLocationName()` now checks `placesById` first before falling back to other sources
- Example: "Scurr Medical Centre" was showing as "Mt Gravatt Plaza" because the item's embedded place name was being used instead of the canonical place name

## Build 678 (2026-01-14)

### Enhancement - Analysis Improvements
- **Default preset changed to [All]**: Both Activity and Location tabs now default to showing all data instead of just the last 3 months
- **Auto-run on parameter changes**: Changing preset buttons or date range now automatically re-runs the analysis (Location tab only auto-runs if locations are already selected)

## Build 677 (2026-01-14)

### Enhancement - Google Street View Integration
- **Replay location popup**: Street View link appears below time/duration info when paused at a location
- **Right-click context menu**: Right-click anywhere on the map for quick access to:
  - Google Street View at that location
  - Google Maps at that location
  - Coordinates display
- **Place marker popup**: Street View link in the popup when clicking location markers (blue dots)

## Build 676 (2026-01-14)

### Fix - Replay Finish Flag Icon
- **Fixed finish flag not appearing at end of day trip animation**: The `replayUpdatePosition()` function was overwriting the finished icon when called after setting it
- **Added missing CSS**: The `.activity-finished` class was missing from styles, causing the checkered flag marker to have no background color
- Reordered code to ensure finished icon is set after position updates
- Added guard in `replayUpdatePosition()` to preserve the finished state

## Build 675 (2026-01-14)

### Fix - Finish Flag Icon Styling
- Added missing CSS rule for `.activity-finished` marker background (black)

## Build 674 (2026-01-14)

### Fix - ISO Week Calculation Bug Causing Missing GPS Samples
- **Fixed GPS samples not loading for early January dates**: The `getISOWeek()` function had a subtle bug where the time-of-day component affected the week calculation
- **Root cause**: When calculating the Thursday of a week, the original time component was preserved. Combined with `yearStart` being set to midnight, this caused fractional day offsets that pushed `Math.ceil()` to round up to the wrong week number
- **Example**: `2016-01-04T23:22:07Z` was calculated as `2016-W02` instead of `2016-W01` because the Thursday fell at 23:22, creating a 6.97 day difference instead of exactly 6 days
- **Fix**: Normalize Thursday to midnight before calculating week number (`thursday.setHours(0, 0, 0, 0)`)
- This was the actual root cause of "NO GPS" tags for dates in early 2016 - the sample file `2016-W01.json.gz` existed but was never loaded because items were being mapped to `2016-W02` instead
- Requires re-import of affected data to load the correct GPS samples

## Build 669 (2026-01-14)

### Fix - Support Uncompressed LocomotionSample Files
- **Fixed GPS samples not loading for older data (MOVES imports)**: LocomotionSample files from older Arc versions may be stored as plain `.json` files instead of `.json.gz`
- Previous behavior: Only loaded gzipped sample files (`.json.gz`), silently skipping plain JSON files
- New behavior: Loads both `.json.gz` and `.json` sample files from the LocomotionSample directory
- This was the root cause of "NO GPS" tags appearing for activities that have GPS data in the backup

### Enhancement - Backup Inspection Utilities (Builds 667-668)
- Added `inspectDay("2016-01-05")` - Inspect raw data stored in IndexedDB for a specific day
- Added `inspectBackupDay("2016-01-05")` - Inspect raw backup files directly (must select backup folder first)
- These utilities help diagnose GPS data issues by showing exactly what data exists and where

## Build 666 (2026-01-14)

### Fix - Preserve Embedded GPS Samples from MOVES Import
- **Fixed "NO GPS" tag incorrectly showing for activities that have GPS data**: Data imported from MOVES (or other sources) into Arc may have GPS samples embedded directly in the timeline item, rather than in the separate LocomotionSample directory
- Previous behavior: Only attached samples from LocomotionSample files, ignoring any embedded samples
- New behavior: Preserves existing embedded samples when no LocomotionSample data is found for an item
- Also normalizes sample format to ensure consistent `location.latitude/longitude` structure
- Requires re-import of affected days to pick up the embedded GPS data

## Build 665 (2026-01-14)

### Enhancement - Disable Map Controls During Replay Mode
- **Map controls are now disabled while the replay sprite controller is active**: Prevents accidental navigation that would conflict with replay
- Disabled controls (grayed out):
  - Year selector
  - Month selector
  - Month navigation arrows (‹ ›)
- Hidden controls (removed from view):
  - Location search (🔍)
  - Measurement tool (📏)
  - Filter button
- Controls that remain active:
  - Map style selector (Street/Cycle/Satellite)
  - Transparency control
  - Save button
- All controls are re-enabled when closing the replay controller
- Added disabled styling (40% opacity, gray background) for visual feedback

## Build 664 (2026-01-14)

### Enhancement - Clear Replay When Navigating Away
- Superseded by Build 665 - now controls are disabled instead of clearing replay on navigation

## Build 663 (2026-01-14)

### Enhancement - Replay Scrubbing Now Properly Handles Location Popups
- **Fixed location popups being ignored after scrubbing with the progress bar**: When user seeked to a new position using the scrub bar, location popups would not appear when playback resumed
- Root cause: `replaySeekTo` didn't update `visitedLocations` when seeking - locations that were ahead of the new position remained marked as visited
- Fix: `replaySeekTo` now:
  - Clears current popup and pause state
  - Rebuilds `visitedLocations` based on the new timeline position
  - Only marks locations as visited if their end time is before the current seek position
  - Resets `lastLocationEndTime` to the latest passed location's end time
- This ensures location popups correctly appear for locations that haven't been passed yet at the new position

### Enhancement - Smoother Popup Animation
- Removed angular/rotational movement from the Disney-style location popup bounce animation
- Animation now uses pure scale and vertical translation for a cleaner effect

## Build 660 (2026-01-14)

### Fix - Diary Highlighting Previous Activity After Location Stop
- **Fixed diary briefly highlighting previous activity (e.g., "Car") after stopping at a location**: After visiting "Walk Start" at 07:18, the diary would briefly highlight "Car (07:08-07:18)" before switching to the next "Walking" activity
- Root cause: GPS data points near location stops often have timestamps BEFORE the location's start time, causing the activity matcher to find the previous activity
- Fix: Added `lastLocationEndTime` state to track when the last visited location ended
- `highlightReplayDiaryEntryByTime` now skips any activity whose end time is before `lastLocationEndTime`
- This ensures activities that occurred BEFORE the current location are never highlighted after leaving that location
- State is reset when starting or restarting replay

## Build 659 (2026-01-14)

### Fix - Activity Flash After Location Stop (Complete Fix)
- **Fixed brief previous activity highlight when leaving a location stop**: Build 658's delay mechanism was being bypassed
- Root cause discovered: `checkLocationArrival` was immediately clearing `currentLocationName` when detecting sprite left the location area
- This happened BEFORE the 500ms delay could protect against activity highlighting
- Fix 1: `checkLocationArrival` now respects `locationClearTime` - won't clear `currentLocationName` during the delay period
- Fix 2: Updated `checkLocationArrival` to use composite keys (`${name}_${startTime}`) for visited tracking, consistent with `checkForLocationInPath`
- This ensures both location detection methods handle repeat visits correctly

## Build 658 (2026-01-14)

### Fix - Activity Flash After Location Stop
- **Fixed brief previous activity highlight when leaving a location stop**: After pausing at a location, the previous activity would briefly highlight before moving forward
- Root cause: `currentLocationName` was cleared immediately when pause ended, allowing `highlightActivityEntry` to run and match the previous activity (since current timestamp was between activities)
- Fix: Delay clearing `currentLocationName` by 500ms after pause ends using new `locationClearTime` state
- This gives time for the sprite to move into the next activity's time range before activity highlighting resumes

## Build 657 (2026-01-14)

### Fix - Replay Stops Triggering Multiple Times
- **Fixed sprite showing popup multiple times at same location**: Animation frames were racing ahead of visitedLocations update
- Root cause: `checkForLocationInPath` returned location info, but `visitedLocations.add()` happened inside `showReplayLocationPopup` which took time
- Multiple animation frames could detect the same location before it was marked as visited
- Fix: Return `visitKey` from `checkForLocationInPath` and add to `visitedLocations` IMMEDIATELY before showing popup
- Pass `skipVisited=true` to `showReplayLocationPopup` since we already marked it

## Build 656 (2026-01-14)

### Fix - Replay Animation Issues
- **Fixed sprite not stopping at repeat location visits**: Locations visited multiple times in a day (e.g., home → work → home) now all trigger stops
- Root cause: `visitedLocations` Set was tracking by name only, so second visit to same location was skipped
- Fix: Track visits using composite key `${name}_${startTime}` to make each visit unique
- Also improved location matching for popup display to use time proximity for repeat visits
- **Fixed activity not highlighting in diary during replay**: Car/walking activities now highlight correctly
- Root cause: Matching used 10-minute window from start time, but long activities exceed this
- Fix: Check if current time falls WITHIN activity duration (start to end), not just near start
- Added `data-end-date` attribute to activity elements for accurate duration matching

## Build 655 (2026-01-14)

### Fix - Activity Polyline Click Not Highlighting Diary
- **Fixed clicking activity polylines not highlighting diary entry**: Regression where clicking a route segment no longer highlighted the corresponding activity in the diary
- Root cause: Duplicate function definition - `highlightDiaryEntryByTime` was defined twice with different signatures
- The 3-parameter version (for route clicks) was being overwritten by a 1-parameter version (for replay mode)
- Fix: Renamed replay version to `highlightReplayDiaryEntryByTime` to avoid conflict

## Build 654 (2026-01-14)

### Critical Fix - Missing Closing Brace in showDayMap
- **Fixed map bounds not respecting padding**: Routes were extending behind diary/stats panels
- Root cause: Missing closing brace for the `for (const p of locs)` loop in `showDayMap`
- The fitBounds code was accidentally inside the loop, causing it to run once per location marker
- This resulted in 13+ redundant fitBounds calls per day (one per location) with incrementing bounds
- Added missing `}` to properly close the marker creation loop
- Also: `showDayMap` now passes `fit: false` to `drawColorCodedRoute` to avoid double fitBounds

## Build 653 (2026-01-14)

### Fix - Map Bounds Respecting Padding (incomplete)
- Attempted to fix routes extending behind panels by eliminating double fitBounds
- Changed `showDayMap` to pass `fit: false` to `drawColorCodedRoute`
- This was a partial fix - the real issue was the missing closing brace (fixed in Build 654)

## Build 652 (2026-01-14)

### Fix - Progress Bar Text During Backup Import
- Progress bar now shows percentage text (0%, 5%, 10%, etc.) during iCloud backup import
- Previously only the bar width updated, text stayed at "0%"

## Build 651 (2026-01-14)

### Smart Import - Content Comparison
- **Won't overwrite if existing has more content**: Import now compares timeline item counts, not just timestamps
- If existing day has MORE items than incoming data, import skips (preserves richer data)
- If same item count, falls back to timestamp comparison
- Applies to both JSON export and iCloud backup imports
- `getDayMetadataFromDB()` loads dayKey + lastUpdated + itemCount in one cursor pass
- Reverted "Missing days only" to unchecked (content comparison handles protection)

## Build 650 (2026-01-14)

### iCloud Backup Import - Safe Default
- **"Missing days only" now checked by default**: Prevents backup import from overwriting existing JSON export data
- JSON export data is more complete than reconstructed backup data, so backup should only fill gaps

## Build 649 (2026-01-14)

### Bug Fix - Month Selector Blank After Import
- **Fixed month selector empty after iCloud backup import**: `monthKeys` wasn't being refreshed after import completed
- Now calls `loadMostRecentMonth()` after both JSON and iCloud backup imports finish
- This refreshes `monthKeys` and repopulates year/month selectors with imported data

## Build 648 (2026-01-14)

### Import Performance Optimization (Safe Version)
- **Fixed crash from previous optimization attempt**: Build 648 in Chat used `getAll()` on days store which crashes with 300MB+ data
- **New safe approach**: `getDayTimestampsFromDB()` uses cursor to extract only `dayKey` + `lastUpdated` fields (~50KB vs 300MB)
- **O(n) → O(1) optimization**: Pre-loads timestamps into Map before import loop, enabling O(1) lookups instead of individual DB queries
- **Backward compatible**: `importDayToDB()` accepts optional `existingTimestamps` parameter, falls back to individual queries if not provided
- Re-imports with 4000 files now use 1 DB query + 4000 Map lookups instead of 4000 DB queries

### Additional getAll() Fixes
- **`rebuildAnalysisData()`**: Now uses cursor streaming instead of `getAll()` - processes days one at a time
- **`exportDatabaseToJSON()`**: Now uses cursor streaming with UI yields every 100 days to prevent browser freeze
- Both functions now safe with 3000+ days of data

## Build 647 (2026-01-14)

### Critical Fix - Diary Highlighting
- **Fixed location entries highlighted early**: `highlightDiaryEntryByTime()` was matching ALL entries by time, including location entries kilometers ahead. Now only matches activity entries (`data-type="activity"`)
- Location entries are now ONLY highlighted when the popup appears (via `highlightDiaryEntryByName()`)
- Activity entries continue to be highlighted while traveling between locations

## Build 646 (2026-01-14)

### Animation Controller Fixes
- **Removed clickable timeline markers**: The click-to-jump feature was causing popups to stop appearing; reverted to simple non-interactive yellow position indicators
- **Fixed diary highlighting timing**: Location entries now highlight only when the popup appears (synced with popup), not early
- **Activity highlighting**: Activity entries (walking, driving, etc.) still highlight during travel between locations
- **Improved acceleration/deceleration**: 
  - Uses actual route distances instead of time-based estimates
  - Smoother easing curves (quadratic) for natural deceleration approaching stops
  - Starts slowing 150m before stops, minimum 15% speed
  - Gradual acceleration when leaving stops

## Build 645 (2026-01-14)

### Animation Diary Highlighting Improvements
- **Fixed duplicate location name issue**: Now matches diary entries by both name AND start time to correctly highlight when multiple locations share the same name
- **Fixed timeline marker click**: Now correctly centers map on location coordinates (not just route point) and positions sprite at the location
- **Activity highlighting**: Highlights activity entries (walking, driving, etc.) during animation when sprite is between locations, using time-based matching within 10 minutes
- **Day filtering**: Highlighting now filters by current day's entries (`data-daykey`) to avoid matching entries from other days
- **Marker click improvements**: No longer calls `replayUpdatePosition` after click to prevent overriding the correct highlight

## Build 644 (2026-01-14)

### Bug Fixes
- **Fixed diary highlighting**: Now properly finds entries using `data-location` attribute instead of text matching
- **Fixed popup signs**: Reverted to highway sign style (green with white border), kept bounce animation, shows time and duration
- **Fixed popups stopping after marker click**: Clicking timeline markers now uses `skipVisited` flag so future popups still appear
- Added proximity-based highlighting (100m) in addition to time-window matching for better diary tracking
- Directly highlight diary entry when clicking timeline markers

## Build 643 (2026-01-14)

### Animation Controller Enhancements
- **Fixed multiple sprites**: Old marker is now removed before creating new one when changing days
- **Diary highlighting**: Current location entry automatically highlighted and scrolled into view as sprite progresses (respects if user closed diary)
- **Clickable timeline markers**: Yellow markers on progress bar now clickable - click to jump to that location and show popup
- **Enhanced popups**: 
  - Bounce-in animation when appearing
  - Location-specific emoji icons (🏠 home, ☕ cafe, 🏢 office, etc.)
  - Shows visit duration alongside arrival time
  - Gradient background with improved styling
- **Marker hover effects**: Yellow markers glow and scale on hover, showing they're interactive
- Clears diary highlights when closing animation controller

## Build 642 (2026-01-13)

### Animation Controller Fixes
- Fixed animation getting stuck at first location - now uses `visitedLocations` Set to track shown popups
- Fixed yellow markers on timeline bar - now positioned by DISTANCE along route (matching progress bar) instead of TIME
- Fixed date picker months being grayed out - removed min/max constraints that caused browser to disable months
- Clear `currentLocationName` when pause ends to allow next location detection
- Clear `visitedLocations` on restart and when loading new day

## Build 641 (2026-01-13)

### Bug Fix
- Fixed "Cannot read properties of null (reading 'addLayer')" error at startup
- Added guard at start of showDayMap() to check map is initialized
- Added guard in marker loop to handle clusterGroup being cleared

## Build 640 (2026-01-13)

### Animation Look-Ahead for Locations
- Added `checkForLocationInPath()` to detect locations before the sprite reaches them
- Prevents skipping locations at high speeds - sprite now stops at location even if frame would have passed it
- Checks route points between current and proposed distance for proximity to locations
- Uses 75m proximity threshold with optional timestamp validation

## Build 639 (2026-01-13)

### Animation Controller Fixes
- Fixed date picker not finding available dates (now checks routesByDay, locationsByDay, and days)
- Fixed location popups not showing for some visits (now handles missing startDate/endDate with proximity fallback)
- Fixed speed display causing layout shifts (fixed width for 3-digit speeds: `90px` container, `3ch` min-width)
- Updated findNearestStop to work with partial timestamp data

## Build 638 (2026-01-13)

### Cleanup
- Removed debug console logging from containment detection

## Build 637 (2026-01-13)

### Timeline Sorting Fix
- Fixed items not being chronologically sorted before containment detection
- Items were appearing in wrong order (4:51 AM before 12:00 AM overnight visit)
- Added sorting by startDate in: loadMonthFromDatabase merge, findContainedItems, coalesceTimelineForDisplay
- Overnight visits now properly contain subsequent noise items

## Build 636 (2026-01-13)

### Debug Logging
- Added console logging to findContainedItems and coalesceTimelineForDisplay
- Check browser console to diagnose containment issues

## Build 635 (2026-01-13)

### Containment Logic Fix
- Fixed first item incorrectly containing itself
- Only check containment after a container has been established (not against pre-scanned boundary)
- 4:51 AM and 4:52 AM noise now properly hidden within 12:00 AM - 8:45 AM visit

## Build 634 (2026-01-13)

### Notes Timezone Fix
- Fixed notes not attaching to visits during backup import
- Notes stored with UTC timestamps (e.g., `2026-01-10T21:25:56Z`) were being filed under UTC date
- Now converts to local date for proper day matching (21:25 UTC = 07:25 local in UTC+10)
- Fixes missing notes on visits near midnight UTC

## Build 633 (2026-01-13)

### Bug Fix
- Fixed `currentContainer is not defined` error in coalescer after refactoring

## Build 632 (2026-01-13)

### Shared Containment Detection
- Extracted `findContainedItems()` as shared function for display and analysis
- Both coalescer and analysis functions use same containment logic
- Fixes edge cases only need to be fixed once
- Guarantees consistency between diary display and activity statistics

## Build 631 (2026-01-13)

### Duration Display & Midnight Containment Fix
- Duration now shows seconds for short items (`20s` instead of `0m`)
- Fixed containment for midnight-spanning visits (pre-scans first item)
- Visits starting before a long visit's endDate are properly contained

## Build 630 (2026-01-13)

### Containment Logic (Option C)
- Items contained within longer visits (>30 min) marked `_contained` and hidden
- Data gaps (no GPS) marked `_dataGap`, shown with `[NO GPS]` tag
- Items with `customTitle` always shown regardless of containment
- Analysis skips contained items for consistent statistics

## Build 629 (2026-01-13)

### iCloud Backup Import Fixes
- `customTitle` now preserved during backup import (custom visit names)
- `placeId` preserved for coalescer place matching
- "Missing days only" checkbox unchecked by default
- Mapbox settings moved outside database panel (always visible)

## Build 628 (2026-01-13)

### Display-Only Timeline Coalescer
- Added coalescing for iCloud backup imports (display only, doesn't modify stored data)
- Coordinate-based place matching for visits without placeId
- "Raw" toggle to see uncoalesced timeline
- Visual indicators for merged/coalesced items
- Places loaded from backup with radiusMeters
- Progress bar: 0-5% places, 5-10% notes, 10-60% timeline, 60-80% GPS, 80-100% saving

## Build 627 (2026-01-13)

### Coalescer Architecture Design
- Planned display-only coalescing approach
- Rules: merge adjacent same-place visits, suppress ultra-short visits, collapse short unknowns
- Never modifies canonical chain - display purposes only

## Build 626 (2026-01-13)

### Bug Fixes
- Fixed linked list ordering in backup import
- ActivityType preserved from backup data
- Notes attachment improved with timestamp overlap matching

## Build 625 (2026-01-13)

### Linked List Ordering
- Backup import now respects `previousItemId`/`nextItemId` chain
- `orderItemsByLinkedList()` reconstructs canonical order
- Fixes timeline sequence for iCloud imports

## Build 601-624
- Various incremental fixes to backup import
- GPS sample loading optimizations
- Place lookup improvements
- Note matching refinements

## Build 600 (2026-01-12)

### Incremental Backup Import
- Backup imports now track `lastBackupSync` (max `lastSaved` timestamp from TimelineItems)
- Subsequent imports only process items modified since last sync
- GPS sample loading filtered to weeks containing changed items
- Places loaded only for referenced items (incremental imports)
- Notes loaded only for changed days
- First import: processes everything (~minutes)
- Subsequent imports: only changes (~seconds)

## Build 599 (2026-01-12)

### iCloud Backup Import Support
- Added dual import mode with tabbed UI (JSON Export / iCloud Backup)
- Backup import reads Arc's iCloud backup structure:
  - TimelineItem/ - visits and activities
  - LocomotionSample/ - GPS samples (weekly .json.gz files)
  - Place/ - named locations
  - Note/ - diary entries
- Reconstructs daily records by joining relational data
- Decompresses GPS samples using pako.ungzip()
- Attaches samples to timeline items by timelineItemId
- Notes matched to items by timestamp overlap
- Expected to recover 1163+ missing days from backup
- Both import methods write to same IndexedDB format

## Build 598 (2026-01-12)

### Location View UI Improvements
- Triangle toggle moved to left of stats line ("▶ 66 visits • 12h 13m total")
- Toggle is larger (14px), blue, with hover highlight
- Keyboard navigation in Location View:
  - ↑/↓/←/→ navigate between locations
  - Home/End jump to first/last location
  - Enter/Space toggle expand/collapse
  - Map pans to show selected location

## Build 597 (2026-01-12)

### Fixed Multi-Location Visit Matching
- `sendLocationsToDiary` now matches visits by proximity, not just name
- Same-day merge key includes coordinates to separate physical locations
- Fixes: visits to same-name stores (e.g., Bunnings Mansfield vs Coffs Harbour) now correctly assigned

## Build 596 (2026-01-12)

### Location Aggregation Fixes
- Capped variation circle radius at 500m
- Stricter filtering requires both location and visit to have coordinates
- Visit counting uses centroid distance

## Build 595 (2026-01-12)

### Increased Location Thresholds
- Clustering threshold: 200m → 300m
- Visit counting in search: 50m → 500m
- Visit filtering in analysis: 300m → 500m
- Fixes undercounting at large locations like Bunnings

## Build 593-594 (2026-01-12)

### Location Merging in Diary
- Added `mergeNearbyLocations()` - merges locations within 150m
- Uses centroid for merged marker position
- Keeps all visits separate (no automatic same-day merging)

## Build 592 (2026-01-12)

### Geocoding Improvements
- Mapbox requests run in parallel (no rate limiting needed)
- Cached results applied immediately
- Fixed verbose suburb names (e.g., "Yandina, Sunshine Coast Regional" → "Yandina")
- Checks Mapbox context for more specific locality names

## Build 591 (2026-01-12)

### Auto-Geocode Locations Without Suburbs
- `geocodeLocationsWithoutSuburbs()` runs after entering location view
- Uses Mapbox if token available, falls back to Nominatim
- Results cached in localStorage
- Updates location names in DOM dynamically

## Build 590 (2026-01-12)

### Marker Click Diary Focus Fix
- Fixed diary remaining transparent when clicking location markers
- Uses `setTimeout(() => focusDiary(), 0)` to ensure proper timing

## Build 587 (2026-01-12)

### Bug Fixes
- Date preset mismatch after data refresh - validates dates within new data range
- Fixed null reference errors in analysis.html and app.js
- Fixed `savedDiaryState` race condition in async callback

## Build 585-586 (2026-01-12)

### Analysis Location Search Enhancements
- Added "Select All" button for matching locations (up to 50)
- Improved map tooltip: "Click to view these locations in the diary map"
- Location markers cleared when exiting location view

## Builds 574-584 (2026-01-11 to 2026-01-12)

### Location View Mode Refinements
- Collapsible visit lists (>5 visits start collapsed)
- Map marker transparency fix
- Mapbox search integration
- Analysis tab version checking
- Location marker clearing when restoring diary

## Builds 563-573 (2026-01-11)

### Location View Mode Implementation
- BroadcastChannel communication between analysis and diary
- Visual notifications for tab reuse
- Title/subtitle/back button layout
- Variable name bug fixes

## Builds 550-562 (2026-01-11)

### Multi-Location Analysis
- Results area scrolling fix
- Dynamic marker sizing based on count
- Consistent button styling
- PNG export captures full content
- Date range preservation across imports

## Builds 530-549 (2026-01-10 to 2026-01-11)

### Location Infographic Enhancements
- Mapbox dark-v11 style for dark mode
- Theme toggle updates map tiles
- CSS filter only for CARTO tiles
- Multi-location title truncation
- Full-page scrolling for analysis results

## Builds 510-529 (2026-01-10)

### PDF and PNG Export Improvements
- PDF map positioning fix with tile-based rendering
- 3x resolution for both exports
- Mapbox tile support in exports
- Dark mode map styles

## Builds 500-509 (2026-01-09 to 2026-01-10)

### Location Analysis Features
- Physical location clustering (200m threshold)
- Lazy reverse geocoding with Nominatim API
- localStorage caching for geocode results
- Suburb display in hero subtitle
- PDF export with jsPDF

## Build 498 (2026-01-09)

### Analysis Moved to Separate Tab
- Analysis now opens in a new browser tab (analysis.html)
- Can view diary and analysis side-by-side
- Cleaner separation of concerns
- Full-featured standalone analysis page with:
  - Activities and Locations tabs
  - Date presets (1M, 3M, 6M, YTD, 1Y, All)
  - Stacked chart option
  - Week grouping option
  - Built-in rebuild functionality
  - Export to PNG

### Location Visits Fix (Build 497)
- Fixed `updateAnalysisDataForDaySafe()` to include location visits
- Locations now populate correctly after rebuild

## Build 495 (2026-01-09)

### Analysis Panel Redesign
- Apple Liquid Glass style matching the rest of the app
- Compact header with small rebuild button (⟳ icon)
- Date range presets: 1M, 3M, 6M, YTD, 1Y, All
- 3M preset selected by default
- Cleaner options row with labeled dropdowns
- Export button now shows camera icon (📷)

### Distance Calculation Fix
- Fixed `calculateDistanceForAnalysis()` to use correct sample structure
- Samples use `sample.location.latitude` not `sample.latitude`
- Distance data now calculated correctly from GPS samples

## Build 489 (2026-01-09)

### UI Changes
- Renamed "Database" button to "Analysis"

### Rebuild Progress Fix
- Rebuild button now shows full progress UI in results area
- Progress bar with percentage and day count
- Completion message when done
- Increased yield time (10ms) for smoother UI updates

## Build 488 (2026-01-09)

### Fix: Distance Data Missing
- Now uses `item.distance` directly from Arc data instead of calculating from samples
- Previous builds had 0 distance because sample calculation didn't work

### Activity Checkboxes Shown Before Analysis
- Activities appear immediately when opening Analysis panel
- Sorted by total distance across all data
- Top 4 pre-selected

### Rebuild Button
- Added "Rebuild" button in Analysis panel header
- Click to recalculate all analysis data with the fix
- Shows progress percentage during rebuild

## Build 486-487 (2026-01-09)

### Recovery from DB Crash
- Simplified DB init to avoid crashes
- Added safety checks for v2 stores
- Created delete-db.html recovery tool
- Re-enabled analysis features after recovery

## Build 485 (2026-01-09)

### Better DB Upgrade Debugging
- Added detailed logging to identify where DB init hangs
- Shows "Upgrading database from v1 to v2..." in UI during upgrade
- Shows red error message if database is blocked by another tab
- Console shows each step: opening, upgrading, creating stores

## Build 484 (2026-01-09)

### Fix: Cylon Bar Hidden During Rebuild
- Hides the indeterminate loading bar when rebuild progress is shown
- Shows "starting..." message immediately when rebuild begins
- Refreshes stats display when rebuild completes

## Build 483 (2026-01-09)

### Main Screen Rebuild Progress
- Shows "Building analysis data: 234 / 4450 days (5%)" on main screen
- Message clarifies "You can Open Diary Reader now - this runs in background"
- User doesn't have to wait for rebuild to complete

## Build 482 (2026-01-09)

### Bug Fix: DB Not Ready Error
- Fixed "Cannot read properties of null (reading 'transaction')" error
- `openDiaryFromDatabase` now waits for `dbReadyPromise`
- Better error handling and logging during DB upgrade
- Added `onblocked` handler for DB upgrade conflicts

## Build 481 (2026-01-09)

### Interruptible Rebuild
- On startup, checks if analysis data is complete (day count vs summary count)
- If interrupted rebuild detected, automatically resumes
- User can safely close browser during rebuild

## Build 480 (2026-01-09)

### Rebuild Progress Feedback
- Database button shows pulsing orange dot while rebuilding
- Analysis panel shows progress bar if opened during rebuild
- Progress text: "1,234 / 4,450 days"
- Auto-refreshes when rebuild completes

## Build 479 (2026-01-09)

### New IndexedDB Schema (v2)
- Added `dailySummaries` store - lightweight activity stats per day
- Added `locationVisits` store - per-day location records with indexes
- Added `locations` store - unique locations for autocomplete
- Background rebuild on DB upgrade from v1 to v2
- Incremental updates after import (background task)

### Analysis Panel - Two Tabs
**Activities Tab:**
- Date range picker
- Metrics: Distance, Duration, Trip Count
- Group by: Day or Month
- Shows missing days warning when gaps in data

**Locations Tab:**
- Search input with fuzzy autocomplete
- Multi-select locations
- Optional date range filter
- Results: Total visits, total time, days visited
- Day-of-week chart showing visit patterns
- Visit history table

## Build 478 (2026-01-09)

### Activity Trends: Date Range Analysis
- No auto-analysis on open - select dates first
- Date range picker (From/To)
- Daily summaries stored in IndexedDB (~4,450 days supported)
- Group by: Day or Month
- Summary header shows totals for selected range
- Use case: "How far did I walk during our Japan trip?"
- Cache invalidated after import

## Build 477 (2026-01-09)

### Replaced spreadsheet with Activity Trends
- Removed Luckysheet (was too slow)
- New trend chart UI using Chart.js
- Monthly summaries calculated from daily data
- Summaries cached in IndexedDB for instant subsequent loads
- Cache invalidated automatically after import
- Metrics: Distance, Duration, Trip Count
- Chart types: Line, Bar
- Activity checkboxes to filter what's shown
- Monthly summary table with top activities
- Export chart as PNG

## Build 476 (2026-01-07)

### Fixed: Stale data after import
- Cache invalidation: After import, affected months are cleared from memory
- This forces reload from IndexedDB when user views those months
- Fixed: openDiaryReader now reloads from DB if cache is empty
- Fixes issues with: recently loaded days not displaying, missing stats

## Build 475 (2026-01-07)

### Performance: Load one month at a time
- Added month picker with prev/next buttons
- Loads current month by default
- Uses IndexedDB monthKey index for fast queries
- Much faster initial load (~30 days vs 4000+ days)

## Build 474 (2026-01-07)

### Changed spreadsheet to show timeline items
- Columns: Date, Time, Activity, Location, Distance (km), Duration, Speed (km/h), Notes
- Each row is a timeline item (visit or activity)
- Activity types color-coded
- Distance/speed calculated from GPS samples
- Sorted by date descending, then time ascending

## Build 473 (2026-01-07)

### Switched to Luckysheet (Excel-like UI)
- Full Excel-like spreadsheet interface
- Sheet tabs for Days and Metadata
- Formula bar
- Cell selection and copy/paste
- Column resize
- Frozen header row
- Export to Excel button
- "Go to" links in cells navigate to diary

## Build 472 (2026-01-07)

### Integrated Tabulator spreadsheet library
- Virtual scrolling for 4000+ rows
- Built-in column sorting and filtering
- Multi-row selection with shift+click
- Export to CSV
- Resizable columns
- Removed 350 lines of custom table code

## Build 471 (2026-01-07)

### Replaced Analysis panel with Database spreadsheet viewer
- New spreadsheet-style view of IndexedDB contents
- Days tab: sortable columns, filter by day/month, pagination
- Metadata tab: key-value pairs with delete option
- Select multiple rows for bulk delete
- "View" button shows record details, "Go to" navigates to diary
- Removed old preset queries and ad-hoc query forms

## Build 470 (2026-01-07)

### Code cleanup - removed 287 lines
- Consolidated 3 duplicate window export blocks into 1
- Removed dead functions:
  - `getAllDaysFromDB` - never called
  - `getPinIcon`, `makeSvgPin`, `pinIconCache` - never called  
  - `getEntriesFromModel` - never called
  - `getNotesFromModel` - never called
  - `generateMonthlyStatsMarkdown` - never called
  - `generateDailyStatsMarkdown` - never called

## Build 469 (2026-01-07)

### Fixed print text wrapping
- Text was running off right edge of page
- Added beforeprint/afterprint handlers to clear inline width styles
- Added comprehensive word-wrap CSS for all print containers
- Added @page margin setup

### Smoothed vehicle animation rotation
- Added exponential smoothing filter (factor 0.2) to bearing calculations
- Handles 0/360 degree wraparound correctly
- Reduces car "wriggle" from GPS noise

### Fixed diary toggle preserving map position
- Rewrote toggleDiary to use simple pan-by-delta approach
- Uses noRefit: true + manual pan by delta/2 pixels

### Measurement tool button state
- Button stays active while measurement lines are displayed
- Click clears measurement when inactive with existing measurement

### Option+click zoom for polylines
- Normal click: highlight + scroll diary (no zoom change)
- Option/Alt+click: highlight + scroll + zoom to segment bounds

## Build 461 (2026-01-07)

### Fixed measurement tool popup not appearing after zoom
- Bug: popup existed but was closed by fitBounds, code updated content but didn't reopen
- Fix: check if popup is on map, reopen with openOn() if closed
- Added debug logging and magenta debug rectangle for diagnosis

### Changed maxZoom for single route highlight
- highlightAndShowRouteByTime now uses maxZoom: 18 (was 17)

## Build 460 (2026-01-07)

### Fixed measurement tool popup (reverted broken changes)
- Popup shows before zoom, then re-shows 300ms after zoom completes
- Clicking line or marker: shows popup then zooms
- Restored original toggle behavior

## Build 459 (2026-01-07)

### Fixed measurement tool popup behavior
- Popup now appears at center of measurement bounds (not last point)
- Popup reliably shows after double-click zoom animation completes
- Clicking measurement path now zooms to fit AND shows popup
- Clicking measurement markers also zooms to fit with popup
- Added timeout fallback if moveend event doesn't fire

## Build 458 (2026-01-07)

### Optimized diary search performance
- Single IndexedDB cursor iterates through all days (1 transaction vs thousands)
- Processes one day at a time - minimal memory footprint
- Uses indexOf() instead of regex for faster case-insensitive matching
- Time-based UI updates (every 100ms) for responsive progress bar

### Fixed measurement tool issues
- Popup now re-appears after zoom animation completes (was disappearing)
- Clicking on measurement line restores popup without re-zooming
- Button toggle now has 3 states: active → inactive (with measurement) → clear → active
- Clicking button while measurement exists clears it instead of activating tool

### Fixed popup opening for clustered markers at same location
- Uses 'spiderfied' event listener instead of fixed timeout delays
- Popup reliably opens after cluster animation completes
- Works correctly when multiple visits share exact same coordinates

## Build 456 (2026-01-07)

### Fixed measurement tool zoom after double-click
- Now uses NavigationController.mapPadding for correct centering in visible area
- Accounts for diary panel and search slider when centering measurement bounds
- Increased maxZoom from 16 to 18 for better zoom on short measurements

## Build 455 (2026-01-07)

### Fixed search results slider map adjustment
- Slider opening/closing now only pans horizontally (no unwanted vertical movement)
- Calculates delta from old slider width and pans by half the difference
- Added `margins` getter to NavigationController for tracking current slider state
- Map smoothly adjusts to keep the visible area centered as slider animates

## Build 454 (2026-01-07)

### Fixed search results slider issues
- Increased left padding in slider content (28px → 36px) for better margin from diary edge

## Build 453 (2026-01-07)

### Fixed diary search results formatting
- Fixed: Search results were displayed in horizontal flex layout instead of vertical stack
- Scoped flex layout CSS to only apply to location search popup (`#searchResults`)
- Diary search slider results now display correctly with date, time, and text on separate lines

## Build 452 (2026-01-07)

### Fixed measurement button active state
- Added orange active state styling for measurement button
- Fixed: Button now gets fresh DOM reference on each toggle (was caching stale reference)
- Visual feedback so user knows measurement mode is on

## Build 451 (2026-01-07)

### Fixed: Measurement tool and other map tools now work
- Changed all tool initializations to assign directly to window.*
- Removed intermediate local variable assignments
- MeasurementTool: `window.measurementTool = new MeasurementTool(map)`
- LocationSearch: `window.locationSearch = new LocationSearch(map)`
- Updated event handlers to use window.measurementTool consistently

## Build 450 (2026-01-07)

### Fixed map tools not working after refactoring
- Fixed: Measurement tool, location search, and route animator bridge functions now use window references
- Removed unused local variables (measurementTool, locationSearch, routeAnimator) from map-tools.js
- All bridge functions now properly reference window.measurementTool, window.locationSearch, window.routeAnimator
- Cleaned up unused init functions

## Build 449 (2026-01-07)

### Removed duplicate distance function
- Removed `calculateHaversineDistance` (identical to `calculateDistance`)
- Updated 5 call sites to use `calculateDistance`
- Updated window export from `calculateHaversineDistance` to `calculateDistance`
- Fixed: Removed stale window exports for functions now in map-tools.js
  (toggleMeasureTool, toggleSearchPopup, handleSearchKeydown, selectSearchResult,
   toggleAnimationPopup, toggleAnimationSetting, updateAnimationSpeed)
- app.js reduced by ~20 lines

## Build 447 (2026-01-07)

### RouteAnimator moved to map-tools.js
- RouteAnimator class extracted from app.js to map-tools.js
- Utility functions moved: getVehicleColor, calculateBearing, getFallbackVehicleSvg, adjustColor, getPointTime
- Bridge functions remain in app.js for legacy compatibility
- app.js reduced by ~390 lines (10,278 → 9,890)
- map-tools.js increased to ~1,507 lines

## Build 446 (2026-01-07)

### Full route cleanup when exiting route planner
- Route popup is now closed when clearing route
- Search popup is closed and input cleared
- Start marker is removed
- All route state fully reset when returning to diary mode

## Build 445 (2026-01-07)

### Month title click also clears route planner
- Added route clearing to month map title click handler
- Now all diary interactions properly exit route planning mode

## Build 444 (2026-01-07)

### Diary interaction clears route planner
- Clicking any diary entry (time or activity) clears active location route
- Clicking any day title clears active location route
- Changing months clears active location route
- Diary routes are automatically restored when location route is cleared
- All clearing via NavigationController.selectMonth/selectDay/selectEntry

## Build 443 (2026-01-07)

### Route refits to use available space when panels change
- Added `refitRoute()` method to LocationSearch
- When diary/stats panels open or close, route automatically refits to available space
- Route uses larger space when panels close, smaller space when panels open
- Centralized active route check in NavigationController.updateViewportMargins
- `noRefit` option for explicit skip when caller handles zoom (e.g., during route calculation)

## Build 442 (2026-01-07)

### Route preserved during all diary/UI changes
- Opening diary no longer zooms out active route
- Resizing diary no longer zooms out active route
- Search slider open/close no longer zooms out active route
- Window resize no longer zooms out active route
- All `updateViewportMargins` calls now check for active location route

## Build 441 (2026-01-07)

### Fix: Closing diary no longer zooms out active route
- Added `hasActiveRoute` getter to LocationSearch class
- When diary is closed with a location route active, skips refit to month bounds
- Route view is preserved when hiding diary panel

## Build 440 (2026-01-07)

### Route uses full map space when stats panel closes
- Fixed: NavigationController margin now properly cleared when stats panel closes
- Route fitBounds now uses full available space (no phantom right margin)
- Exposed getMapPadding to window for cross-module access
- Added skipRefit option to updateViewportMargins

## Build 439 (2026-01-07)

### Trip planning UX improvements
- Activity stats panel closes automatically when route is calculated
- Increased right padding on search results for scrollbar clearance
- Distance and Route button no longer cut off by scrollbar

## Build 438 (2026-01-07)

### Preserve zoom when editing waypoints
- Adding waypoints (⌥+click) no longer zooms out - keeps detailed view
- Dragging waypoints no longer zooms out - preserves precision
- Removing waypoints (right-click) no longer zooms out
- Only initial route calculation and clicking on route line will zoom to fit
- Better UX for precise waypoint placement

## Build 437 (2026-01-07)

### Hide diary routes during location routing
- Diary routes, markers, and clusters hidden when location route is displayed
- Routes automatically restored when location route is cleared (right-click or close popup)
- Added `hideDiaryRoutes()` and `showDiaryRoutes()` functions to app.js
- Cleaner view when planning routes without diary data clutter

## Build 436 (2026-01-07)

### Route click behavior change
- **Click on route** → shows whole route with popup (zoom to fit)
- **Option/Alt + click on route** → adds waypoint
- Route info stored for reuse on subsequent clicks
- Updated hint text: "⌥+click to add stop"

## Build 435 (2026-01-07)

### Route popup and zoom fixes
- Popup now positioned at actual route midpoint (distance-based, not bounds center)
- Fixed `getMapPadding is not defined` error - uses fallback padding if not available
- Reduced maxZoom from 15 to 14 to ensure whole route is visible
- Added `#getRouteMidpoint()` method that calculates point at 50% of route distance

## Build 434 (2026-01-07)

### Code reorganization - map-tools.js
- Moved MeasurementTool class to separate file (map-tools.js)
- Moved LocationSearch class to separate file
- Moved utility functions (calculateDistanceKm, formatSearchDistance)
- app.js reduced from ~11,150 lines to ~10,200 lines
- map-tools.js: ~960 lines
- Dynamic script loading: f1car.js → map-tools.js → app.js

## Build 433 (2026-01-07)

### Improved route popup
- Popup now shows both "From" and "To" locations
- Popup positioned at route center (not at destination marker)
- Cleaner layout with labeled From/To sections

## Build 432 (2026-01-07)

### Custom start location for routes
- **"Start" button** on each search result to set custom starting point
- Green marker shows custom start location on map
- GPS location used as fallback if no custom start set
- Debug bar shows current start: custom name or "(GPS)"
- "clear" link to remove custom start and revert to GPS
- Routes recalculate automatically when start changes
- Warning shown if no start location available
- Search results always show both Start and Route buttons

## Build 431 (2026-01-07)

### Route popup close button fix
- Properly positioned close button inside popup bounds
- Added padding-right to content to avoid text/button overlap
- Styled close button (smaller, lighter color)
- Close button now clearly inside the popup area

## Build 430 (2026-01-07)

### Route popup margin fix
- Increased top margin on route popup content (12px → 16px)
- Close button now sits comfortably within popup bounds

## Build 429 (2026-01-07)

### Cleaner route popup design
- Simplified popup layout - no more cluttered buttons
- Removed zoom level from route popup
- Uses NavigationController padding for fitBounds
- Right-click destination marker to clear entire route
- Hint text: "Click route to add stop · Right-click to clear"
- Custom route-popup CSS class for styling

## Build 428 (2026-01-07)

### Improved route UI and waypoints
- Redesigned search result layout - cleaner with distance and Route button on right
- **Waypoints support:**
  - Click anywhere on the route line to add a waypoint
  - Drag waypoint markers to reposition them
  - Right-click waypoint markers to remove them
  - Route recalculates automatically with each change
  - Orange numbered markers show waypoint order
- Popup shows waypoint count and instructions
- Debug bar shows stop count

## Build 427 (2026-01-07)

### OSRM road routing in Location Search
- "🚗 Route" button on each search result (when user location available)
- Fetches driving route from OSRM (Open Source Routing Machine)
- Draws route polyline on map in purple (#667eea)
- Shows road distance and estimated drive time in popup
- "Clear Route" button to remove route from map
- Zooms to fit entire route with padding
- Debug bar shows route distance and time

## Build 426 (2026-01-07)

### Phase 2 Refactoring: RouteAnimator class
- Converted route animation from procedural to OOP class
- Private fields: #map, #enabled, #speedMultiplier, #currentAnimationId, #sequence, #vehicleMarker
- Public methods: togglePopup(), toggleEnabled(), updateSpeed(), loadSettings(), animate(), removeVehicle()
- Getters: enabled, speedMultiplier, sequence, newSequence()
- Bridge functions maintain HTML onclick and legacy code compatibility
- Kept utility functions global: getVehicleColor(), calculateBearing(), adjustColor(), getFallbackVehicleSvg()
- Global count: 79 → 75 (removed 5 animation globals, added 1 class instance)

## Build 425 (2026-01-07)

### Phase 2 Refactoring: LocationSearch class
- Converted location search from procedural to OOP class
- Private fields: #map, #userLocation, #userLocationName, #searchTimeout, #searchMarker, etc.
- Public methods: toggle(), handleKeydown(), search(), selectResult()
- Removed window._searchMarker global (now encapsulated)
- Kept calculateDistance() and formatSearchDistance() as shared utilities
- Bridge functions maintain HTML onclick compatibility
- Global count: 80 → 79

## Build 424 (2026-01-07)

### Simplified marker hover
- Pointer cursor when hovering over markers while measuring
- Removed Alt key cursor change (too confusing)
- Alt-click still works to undo last point

## Build 423 (2026-01-07)

### Marker hover cursor feedback
- Cursor changes to pointer when hovering over a marker while measuring
- Cursor changes to 🚫 (not-allowed) when hovering over a marker AND Alt is held
- Indicates "Alt-click here to delete last point"
- Cursor returns to crosshair when leaving the marker

## Build 422 (2026-01-07)

### Measurement tool improvements
- Removed context menu feature (browser conflicts)
- Added cursor feedback: cursor changes to "not-allowed" when Alt key is held
- Indicates undo mode - Alt-click on marker to remove last point
- Removed ~90 lines of context menu code

## Build 421 (2026-01-07)

### Fixed context menu not appearing
- Fixed private method binding (use arrow function wrappers)
- Added browser contextmenu event prevention on map container
- Context menu should now appear on right-click while measuring

## Build 420 (2026-01-07)

### Measurement tool context menu
- Right-click while measuring to show context menu
- Menu options:
  - **Undo Last Point** (↩) - removes the last placed point
  - **Finish Measurement** (✓) - completes the measurement (same as double-click)
  - **Cancel** (✕) - clears all points and exits measurement mode
- Menu auto-positions to stay within viewport
- Closes on click outside
- New methods: `finish()`, `cancel()`
- Refactored `handleDoubleClick()` to use `finish()` internally

## Build 419 (2026-01-07)

### Measurement tool rubber band line
- Live "rubber band" line from last point to cursor while measuring
- Provides visual feedback showing where next segment will be placed
- Lighter dashed style (2px, opacity 0.6) to distinguish from placed segments
- Updates on mouse move, removed when point is placed

## Build 418 (2026-01-07)

### Measurement tool undo
- Option/Alt-click on any marker to remove the last point (undo)
- New `undoLastPoint()` method in MeasurementTool class
- Works while actively measuring
- Distance recalculates after undo
- Deactivates tool if all points removed

## Build 417 (2026-01-07)

### Refactoring Phase 1: MeasurementTool Class
- Converted measurement tool from procedural code to OOP class
- New `MeasurementTool` class with private fields (#active, #points, #markers, #lines, #popup)
- Public methods: `toggle()`, `handleClick(e)`, `handleDoubleClick(e)`, `zoomToFit()`, `clear()`
- Public getters: `isActive`, `hasPoints`
- Static method: `isMeasurePopup(popup)` for popup type checking
- Reduced 5 global variables to 1 class instance
- Instance exposed as `window.measurementTool` for debugging

### Code changes
- Removed globals: `measureActive`, `measurePoints`, `measureMarkers`, `measureLines`, `measureDistancePopup`
- Removed functions: `handleMeasureClick()`, `handleMeasureDoubleClick()`, `updateMeasureDistance()`, `clearMeasurement()`, `showMeasureInstruction()`
- Bridge function `toggleMeasureTool()` maintained for HTML onclick compatibility

## Build 416 (2026-01-07)

### Added Credits/Acknowledgements
- New "Credits" link in footer
- Modal showing all external libraries and services used:
  - Leaflet, Leaflet.markercluster, Marked, Chart.js, Pako
  - CARTO, CyclOSM, Esri map tiles
  - OpenStreetMap data, Nominatim geocoding
  - Arc Timeline by Big Paua
- Added ACKNOWLEDGEMENTS.md file with full details

## Build 415 (2026-01-07)

### Click measurement to zoom to fit
- Clicking on measurement line or markers now zooms map to show entire measurement
- Uses NavigationController.mapPadding for proper diary panel offset
- Smooth 0.5s animation
- maxZoom: 16 to prevent over-zooming on short distances

## Build 414 (2026-01-07)

### Remove zoom from measurement popup
- Measurement popup now only shows distance (no "Zoom: X.X")

## Build 413 (2026-01-07)

### Cleaner measurement display
- Intermediate markers removed when measurement completes (double-click)
- Only start (green) and end (red) markers remain with the dotted line
- Lines and markers still clickable to restore popup after ESC

## Build 412 (2026-01-07)

### Improved measurement tool
- Single click on 📏 clears existing measurement
- Click on measurement line or markers to restore popup after ESC
- Hover effect on lines/markers when measurement is complete (indicates clickable)
- Slightly thicker lines for better visibility

## Build 410 (2026-01-07)

### Measurement tool
- New 📏 button in toolbar to measure distances on map
- Click to add points, lines drawn between them
- Running total distance shown in popup
- Double-click or click 📏 again to finish measuring
- Orange markers and dashed lines for visibility
- Click 📏 to clear and start new measurement

## Build 408 (2026-01-07)

### Active state for toolbar toggles
- Search, Transparency, Animation buttons now have prominent active state when popup is open
- Blue tint + glow for Search/Transparency when active
- Green tint + glow for Animation when enabled (and stronger when popup open)
- Colored text to match the active state

## Build 407 (2026-01-07)

### Show location name instead of coordinates
- Uses reverse geocoding to show suburb/city name (e.g., "Mt Gravatt, Brisbane")
- Caches location name to avoid repeated API calls
- Falls back to coordinates if reverse geocode fails

## Build 406 (2026-01-07)

### Fixed distance format
- Renamed formatSearchDistance to avoid conflict with existing formatDistance
- Now correctly shows km (e.g., "158 km" instead of "158 m")
- Fixed horizontal scrollbar with overflow-x: hidden

## Build 404 (2026-01-07)

### Fixed distance display
- Always show km (e.g., "0.31 km" instead of "305 m")
- Wider popup (360px) and fixed layout to prevent cropping
- Distance column has min-width and won't shrink
- Removed status indicator (cleaner UI)

## Build 403 (2026-01-07)

### Distance shown in map marker popup
- Map marker popup now shows "X km away" when clicking a search result
- Search popup widened to 340px to accommodate distance display
- Status indicator shows when location is available

## Build 401 (2026-01-04)

### Distance from current location in search results
- Search results now show distance from your current location
- Uses browser Geolocation API (permission requested on first search)
- Distance shown in meters (< 1km) or kilometers
- Location cached for 5 minutes to avoid repeated permission prompts
- Gracefully handles denied permission (just hides distance)

## Build 400 (2026-01-04) 🎉

### Location search in toolbar
- Search button (🔍) added to toolbar, left of map style selector
- Toggle popup like transparency/animation popups (click to open/close, click outside to close)
- Uses Nominatim (OpenStreetMap) API directly
- Auto-search after typing 3+ characters (500ms debounce)
- Results show as clickable list with location name and detail
- Selecting a result zooms map and shows temporary marker (30s)
- Australian results prioritized
- Escape key closes popup
- No external library dependencies

## Build 395 (2026-01-04)

### Hide missing days in "Notes Only" mode
- Missing day placeholders are hidden when "Notes Only" is checked
- "X days missing" note in month header also hidden in Notes Only mode
- Days with data but no notes are simply skipped (not shown as missing)
- Missing days only shown when viewing all locations

## Build 394 (2026-01-04)

### Fixed: Clicking entry highlights wrong entry
- Root cause: Multiple entries at same location (e.g., visited twice in one day)
- Coordinate matching found the FIRST entry with those coordinates, not the clicked one
- Fix: Now uses entry's timestamp (`data-date`) for unique matching when clicking from diary
- Fallback to coordinate matching for map clicks (which don't have date context)

## Build 393 (2026-01-04)

### Debug build for entry selection investigation
- Added temporary debug logging (removed in 394)

## Build 392 (2026-01-04)

### Missing days count in month heading
- Month heading now shows "X days missing" note when there are gaps
- Small, subtle styling (50% font size, gray color)
- Only counts truly missing days (no data at all), not filtered-out days
- Example: "January 2025 3 days missing"

## Build 391 (2026-01-04)

### Sanity checks for missing day placeholders
- Future days (after today) are never shown as "missing"
- Days before the first day with data are never shown as "missing"
- Missing placeholders only appear BETWEEN days that have data
- Days with data are always shown, even if somehow in the future
- Uses Set to avoid duplicates when combining data days with placeholder range

## Build 390 (2026-01-04)

### Missing days shown as disabled placeholders
- Days without data (or filtered out) now appear as gray italicized placeholder headings
- Placeholders span from first day with data to last day with data in each month
- Navigation skips over placeholder days (they don't have `.day-map-title` class)
- Visual feedback that days are missing without breaking diary flow
- Styled with light gray text (#ccc light / #555 dark mode), italic, non-clickable

## Build 389 (2026-01-04)

### Adaptive animation speed for large zoom changes
- Large zoom transitions (> 3 zoom levels) now animate 50% slower
- `debugFitBounds`: duration = 0.25s + 0.1s per zoom level (max 1.5s)
- `panToWithOffset`: duration = 0.4s + 0.15s per zoom level (max 1.5s)
- Small zoom changes keep default fast animation
- Prevents jarring jumps when switching between day detail and month overview

## Build 388 (2026-01-04)

### Fixed: Visual flash of large polylines when switching views
- Root cause: Old polylines visible at wrong zoom level during view transition
- Fix 1: `clearMapLayers()` now called FIRST in both `showMonthMap()` and `showDayMap()`
- Fix 2: `updateViewportMargins()` now uses `refitMapBounds()` instead of full redraw
  - Margin changes (diary toggle, stats panel, slider) no longer trigger clear/redraw cycle
  - Just repositions existing content, avoiding flash

Order of operations now:
1. Clear old layers (immediate)
2. Set mode/title/controls
3. invalidateSize()
4. Draw new layers
5. Fit bounds

## Build 387 (2026-01-04)

### Tighter margins + proper centering for locations
- Reduced fitBounds buffer from 50px to 20px (less liberal margins)
- Fixed `panToWithOffset` centering calculation:
  - OLD: `offset = leftObstruction / 2` (shifted too far right)
  - NEW: `offset = (leftObstruction - rightObstruction) / 2` (true center of visible area)
- Stats panel now updates NavigationController with its width when shown/hidden
- Locations should now center properly in the visible map area between diary and stats panels

## Build 386 (2026-01-04)

### Fixed: Day view bounds now include polyline extent, not just marker locations
- **Root cause**: `showDayMap` was calculating bounds only from marker locations, ignoring polyline points
- **Fix**: Now combines both marker locations AND all route points for comprehensive bounds
- Added fallback case for days with routes but no markers (route-only bounds)
- `refitMapBounds` already handled this correctly; only `showDayMap` was affected

This fixes the issue where activity routes extended beyond the visible map area.

## Build 385 (2026-01-04)

### Debug overlays persist until next command
- Debug rectangles/markers now stay visible until the next map operation (no auto-remove)
- Press F13 again to turn off debug mode and clear all overlays
- Added `window.clearDebugOverlays()` helper to manually clear if needed

## Build 384 (2026-01-04)

### Visual debug mode with F13 toggle
- Press **F13** to toggle debug mode on/off (console shows "🐛 Debug mode: ON/OFF")
- When debug mode is ON:
  - **Red dashed rectangle** shows content bounds for `fitBounds()` operations (polylines, activities, day/month overviews)
  - **Green circle** shows target point for `panTo()` operations (single location visits)
  - Labels show the caller name (e.g., "showDayMap", "highlightAndShowRouteByTime")
  - Debug overlays auto-remove after 5 seconds
- Console logging also enabled when debug mode is ON

This helps visualize what geographic bounds are being calculated for fitting, separate from the viewport padding.

## Build 383 (2026-01-04)

### Simplified debug logging - removed visual overlays
- Removed DEBUG_BOUNDS visual overlay code
- Kept essential bounds logging in `debugFitBounds()`: shows content SW/NE/center and padding values
- Simplified `updateViewportMargins()` logging to single line
- Simplified `#panToWithOffset()` logging to single line

Debug output (when `__ARC_DEBUG_LOGS__=true`):
```
📍 fitBounds [showDayMap]: content bounds SW=(-27.5,153.0) NE=(-27.4,153.1) center=(-27.45,153.05)
📍 fitBounds [showDayMap]: padding L=380 T=125 R=50 B=30
📍 panTo: target=(-27.45,153.05), offset=(190px,47px)
🗺️ updateMargins: L=330 slider=280 R=0 T=95
```

## Build 382 (2026-01-04)

### Fixed activity entries not showing debug overlay
- `highlightAndShowRouteByTime()` was calling `map.fitBounds()` directly with inline padding calculation (ignoring slider!)
- Now uses `getMapPadding()` and `debugFitBounds()` for consistent margin handling
- Updated `refitMapBounds()` to use `debugFitBounds()` for all 4 code paths
- Updated `drawDayRoutes()` to use `debugFitBounds()` for route fitting
- All interactive map operations now use centralized padding from NavigationController

**Root cause:** Activity entry clicks used `highlightAndShowRouteByTime()` which calculated its own padding inline, completely bypassing the NavigationController margin system.

## Build 381 (2026-01-04)

### Debug boundary overlay now shows for diary entry clicks
- Added boundary rectangle overlay to `NC.#panToWithOffset()` (used when clicking diary entries)
- Shows red dashed rectangle for effective visible area + yellow circle at target point
- Both `panToLocation` and `fitBounds` now show debug overlays when `DEBUG_BOUNDS = true`

## Build 380 (2026-01-04)

### Debug logging for viewport margins and fitBounds
- Added detailed logging to `NavigationController.mapPadding` getter
- Added detailed logging to `NavigationController.updateViewportMargins()`
- Added `debugFitBounds()` wrapper function that logs bounds, padding, map size, and effective visible area
- Added visual debug overlay (red dashed rectangle) showing effective visible area
  - Enable with: `window.DEBUG_BOUNDS = true` in console
  - Auto-removes after 3 seconds
- Updated `showDayMap()` and `showMonthMap()` to use `debugFitBounds()`
- Added logging to `updateMapPaddingForSlider()`

To debug: 
1. Open browser console
2. Run: `window.__ARC_DEBUG_LOGS__ = true` (enables all debug logs)
3. Run: `window.DEBUG_BOUNDS = true` (shows red rectangle overlay)
4. Trigger a map operation (search, navigate, etc.)

## Build 379 (2026-01-04)

### NavigationController owns viewport margins (STATE_MODEL compliance)
- Added `#margins` private state to NavigationController (left, sliderLeft, right, top, bottom)
- Added `mapPadding` getter for fitBounds operations
- Added `updateViewportMargins(margins, options)` method to update margins and trigger map refit
- Added `panToLocation(lat, lng, zoom, animate)` method for offset-aware panning
- `getMapPadding()` now delegates to `NavigationController.mapPadding`
- `panToWithDiaryOffset()` now delegates to `NavigationController.panToLocation()`
- `updateMapPaddingForSlider()` now calls `NavigationController.updateViewportMargins()`
- `toggleDiary()` updates margins when diary shown/hidden
- Window resize handler updates margins
- Diary drag-resize updates margins on mouseup
- Margins initialized when diary reader opens

## Build 378 (2026-01-04)

### Map bounds account for search slider
- `getMapPadding()` now includes slider width (280px) in `paddingTopLeft`
- `updateMapPaddingForSlider()` now refits day/month view if no highlighted entry
- Routes and markers now fit within visible area when slider is open

## Build 377 (2026-01-04)

### Map rebuild on slider open/close
- `updateMapPaddingForSlider()` now calls `map.invalidateSize()` and recenters
- Called when slider opens (both cached and new search paths)
- Called when slider closes
- Consolidated recenter logic into single function

## Build 376 (2026-01-04)

### Map offset accounts for search slider
- `panToWithDiaryOffset()` now includes slider width when calculating visible area
- Map recenters when slider closes (after 350ms animation delay)

### Stats panel title fix
- Now uses `NavigationController.dayKey` instead of legacy `currentDayIndex`
- Day names now display correctly for all selected entries

## Build 375 (2026-01-04)

### Phase 4: Legacy navigation code removal
- Removed `navigateLocation()` - replaced by `NavigationController.navigateBy()`
- Removed `highlightAndScrollToLocation()` - replaced by `NavigationController.#selectDomEntry()`
- Removed `highlightDiaryEntry()` - replaced by `NavigationController.selectEntryFromMap()`
- Removed `highlightDiaryEntryById()` - replaced by `NavigationController.selectEntryFromMap()`
- ~131 lines of dead code removed

## Builds 365-374 (2026-01-03 to 2026-01-04)

### Search system implementation
- Database-wide search with progressive results
- Search results slider panel
- Keyboard navigation in search results (up/down arrows, Escape to close)
- Result caching to prevent redundant searches
- Focus-linked transparency (slider follows diary opacity)
- Activity navigation via startTime matching

## Build 332 (2026-01-02)

### Debug logging removed
- Cleaned up temporary console.log statements used for troubleshooting

## Build 331 (2026-01-02)

### Fixed day transition bug in arrow key navigation
- When navigating to a new day with arrow keys, the map now correctly rebuilds
- Root cause: `currentDayKey` was updated before map functions ran, causing them to think the map was already showing the new day
- Fix: Update `currentDayKey` AFTER map function calls in `selectDay()` and `#selectDomEntry()`

## Build 329 (2026-01-02)

### Fixed missing activity type attributes on diary entries
- Added `data-type="activity"` to activity entries (was missing, causing all entries to be treated as visits)
- Added `data-activity-type="car"` etc. for activity classification
- Arrow key navigation now correctly calls `showActivityRoutePopup()` for activities instead of `showDayMap()`
- **Note:** Requires diary regeneration for fix to take effect

## Build 327 (2026-01-02)

### Home and End key navigation
- `Home` key: Navigate to first entry of current month
- `End` key: Navigate to last entry of current month
- Added `goToFirst()` and `goToLast()` methods to NavigationController

## Build 326 (2026-01-02)

### Fixed class vs instance naming bug
- Renamed class to `NavigationControllerClass`
- Instance is now `NavigationController` (matching all existing callers)
- Arrow key navigation now works correctly

## Build 325 (2026-01-02)

### NavigationController Refactored to ES6 Class

Complete OOP refactor with proper encapsulation:

**Private state (cannot be accessed externally):**
- `#monthKey`, `#dayKey`, `#entryId`, `#entryIndex`
- `#atDayLevel`, `#renderVersion`, `#internalCall`

**Public getters (read-only access):**
- `monthKey`, `dayKey`, `entryId`, `entryIndex`, `atDayLevel`
- Legacy aliases: `selectedMonthKey`, `selectedDayKey`, etc.

**Public actions (the ONLY way to change state):**
- `reset()` — Clear selection, return to "no selection" state
- `selectMonth(monthKey)` — Load and display month
- `selectDay(dayKey)` — Select day
- `selectEntry(entryId, dayKey, options)` — Select entry
- `navigateBy(delta, level)` — Keyboard navigation
- `navigateMonth(delta)` — Month navigation
- `selectEntryFromMap(lat, lng, dayKey)` — Map click sync
- `selectEntryFromMapById(placeId)` — Map click by ID

**Private methods (prefixed with #):**
- `#navigateByDay()`, `#navigateByEntry()`
- `#goToPreviousMonthLastEntry()`, `#goToNextMonthFirstEntry()`
- `#selectDomEntry()`, `#findEntryIndex()`

External code can no longer bypass the controller by directly setting properties.

## Build 320 (2026-01-01)

### NavigationController Now Owns All Navigation

All navigation now goes through NavigationController - no more bypassing:

**New methods added:**
- `navigateMonth(delta)` - Navigate to prev/next month, clears day/entry state
- `selectEntryFromMap(lat, lng, dayKey)` - Sync diary from map marker click
- `selectEntryFromMapById(placeId)` - Sync diary from map by placeId

**Migrated to NavigationController:**
- Month prev/next buttons → `NavigationController.navigateMonth()`
- Shift+Arrow keys → `NavigationController.navigateMonth()`
- Map marker clicks → `NavigationController.selectEntryFromMap()`

**Navigation architecture now complete:**
- ✅ Up/Down arrows (entry nav)
- ✅ Left/Right arrows (day nav)
- ✅ Shift+Left/Right (month nav)
- ✅ Prev/Next day buttons
- ✅ Prev/Next month buttons
- ✅ Day title clicks
- ✅ Entry clicks
- ✅ Map marker clicks

## Build 316 (2026-01-01)

### Fixed Cross-Month Entry Navigation

**Bug:** When pressing up-arrow at first entry of a month, it would jump to the previous month but start at entry 0 instead of the last entry. This caused repeated up-arrows to skip through months rapidly.

**Root cause:** `selectMonth()` incremented `_renderVersion`, so after it returned, the version check `if (this._renderVersion !== version)` was always true, causing early return before setting `currentLocationIndex = lastIdx`.

**Fix:** Use `_internalCall = true` before calling `selectMonth()` to prevent version increment. Applied to both `_navigateByEntry` and `_navigateByDay`.

### Fixed Day/Entry Navigation Coordination

**Bug:** After using left-arrow (day navigation) to go to a different day, the entry highlight remained on the old entry, and up/down arrows would continue from the old position.

**Fix:** `selectDay()` now:
- Clears entry highlights when switching days
- Updates `currentLocationIndex` to point to first entry of the new day
- Syncs `selectedEntryIndex` for consistency

Now left/right (day nav) and up/down (entry nav) are properly coordinated.

## Build 306 (2026-01-01)

### Phase 2: NavigationController with Authoritative State

**Keyboard navigation now uses data model, not DOM.**

**NavigationController changes:**
- Added authoritative selection state: `selectedMonthKey`, `selectedDayKey`, `selectedEntryId`, `selectedEntryIndex`
- Implemented `navigateBy(delta, level)` using data model
- `_navigateByDay()` - navigate days with month boundary crossing
- `_navigateByEntry()` - navigate entries continuously through days/months
- `_selectEntryByIndex()` - select and render from data model
- `_findEntryInModel()` - find entry in data model by ID
- `_getActiveFilters()` - get current UI filter state

**Keyboard handler updated:**
- ArrowUp/Down now call `NavigationController.navigateBy(±1, 'entry')`
- ArrowLeft/Right now call `NavigationController.navigateBy(±1, 'day')`
- Navigation respects active filters (Notes Only, activity types)

**Benefits:**
- Entry navigation continues through entire diary (crosses day/month boundaries)
- No more DOM index desync after re-renders
- Filter-aware navigation (skips filtered entries)

## Build 305 (2026-01-01)

### Month Selector Shows Only Months with Data

Removed empty months from selector entirely (previously showed as disabled).



## Build 303 (2026-01-01)

### Phase 1: Normalized Data Model

Added relational data model for entries and notes, coexisting with legacy structure.

**New functions:**
- `extractEntriesAndNotesFromData(data, dayKey)` — Extracts normalized entries and notes
- `extractItemNotes(item, entryId, dayKey)` — Extracts notes for one timeline item
- `getDaysFromModel(monthKey)` — Get sorted dayKeys from data model (not DOM)
- `getEntriesFromModel(monthKey, filters)` — Get filtered entries with optional filters (notesOnly, activityTypes, dayKey)
- `getNotesFromModel(monthKey, entryId?)` — Get notes, optionally filtered by entry

**New data structure:**
```javascript
monthData.days[dayKey] = {
    // Legacy (unchanged)
    notes, locations, tracks,
    // New normalized
    entries: [...],    // Entry objects
    itemNotes: [...]   // Note objects with FK → entryId
};
```

**Updated STATE_MODEL.md** with data model documentation.

This is Phase 1 of the navigation refactor. Next phases will migrate keyboard navigation to use the data model instead of DOM queries.



## Build 302 (2026-01-01)

### Fixed Up/Down Navigation After Date Search

- **Root cause:** After using date search to navigate to a specific day (e.g., Dec 31), `currentLocationIndex` was reset to 0 by `displayDiary`. This meant pressing up/down would start from the first entry in the month (Dec 1), not from the target day.
- **Fix:** `navigateToDate` now sets `currentLocationIndex` to the first entry of the target day after navigation, so up/down navigation starts from the correct position.



## Build 301 (2026-01-01)

### Fixed Map Marker Click Highlighting Wrong Day

- **Related to Build 300:** The map marker click handler also had the same bug - `highlightDiaryEntry()` matched by lat/lng only, ignoring the current day.
- **Fix:** Added `dayKey` parameter to `highlightDiaryEntry()` and pass it from the marker click handler.



## Build 300 (2026-01-01)

### Fixed Multi-Day Visit Click Highlighting Wrong Day

- **Root cause:** `_findEntryIndex()` matched entries by lat/lng only, ignoring the dayKey. For multi-day visits at the same location (e.g., home), clicking Dec 31st would match the first occurrence (Dec 3rd) instead.
- **Fix:** Added `dayKey` parameter to `_findEntryIndex()` and filter entries to match the target day before matching coordinates.



## Build 299 (2026-01-01)

### Fixed Day Title Not Clickable (Multi-Day Visit)

- **Root cause:** The markdown generation was checking `dayData.pins` to determine if a day title should be clickable, but the DB path stores location pins in `dayData.locations`. This caused day titles to render without the clickable `day-map-title` span.
- **Fix:** Changed check to `(dayData.locations || dayData.pins || []).length > 0` to work for both DB path (uses `locations`) and folder import path (uses `pins`).



## Build 298 (2026-01-01)

### Fixed Last Day Title Not Clickable

- **Added padding-bottom to markdown-body** — Added 50px padding at bottom to ensure last elements are fully accessible when scrolled to bottom.
- **Explicit click styles for day titles** — Added `pointer-events: auto` and `display: inline-block` to `.day-map-title` and `.month-map-title` to ensure clicks are captured.



## Build 297 (2026-01-01)

### Fixed Month Selector Showing Dashes on All Months

- **Duplicate function bug** — There were two `populateMonthSelector()` functions in the same scope. The second (no-param legacy version at line 7907) was overriding the first (takes `year` param). When the DB flow called `populateMonthSelector(currentYear)`, the year was ignored.
- **Fix:** Renamed legacy function to `populateSelectorsLegacy()` to avoid shadowing.
- **Added defensive fallback** — If `year` is undefined, defaults to most recent year from `monthKeys`.



## Build 296 (2026-01-01)

### Multi-Day Visit Note Handling

- **Notes now appear on their creation date** — For multi-day visits that span several day files (e.g., 30/12 → 01/01), notes are now filtered to only appear on the day matching `note.date`. Previously, notes could appear on the wrong day (e.g., showing on 01/01 instead of 31/12).
- Added `dayKey` parameter to `extractNotesFromData()` to enable per-day filtering.



## Build 295 (2026-01-01)

### Map Close Button Fix (Take 2)

- **Forced circular dimensions** — Applied same constraint technique that works on `.analysis-close`:
  - `box-sizing: border-box`
  - `width/height: 32px !important`
  - `min-width/max-width: 32px`
  - `min-height/max-height: 32px`
  - `flex: 0 0 32px`
  - `align-self: center` (prevents vertical stretching by flex parent)



## Build 294 (2026-01-01)

### UI Fixes

- **Map titlebar close button** — Changed from rounded rectangle (10px radius, 40×40) to circular (50% radius, 32×32) to match the Stats panel close button.
- **Analysis button** — Replaced 📊 histogram emoji with "Database" text label. The emoji was causing inconsistent titlebar height and reducing the gap to the stats panel.



## Build 293 (2026-01-01)

### Fixed Import Not Running Twice

- **Reset file input after import** — The browser's file input doesn't fire a `change` event if you select the same folder again. Now `fileInput.value` and `selectedFiles` are cleared after import completes.
- **Reset state in Import JSON button** — Clicking "Import JSON" now also clears file input, `selectedFiles` array, and file count display.



## Build 292 (2026-01-01)

### Fixed Favourite Star Spacing

- **Proper text node insertion** — Space before ⭐ is now inserted as a DOM text node using `.after(space, star)`, fixing the missing gap.



## Build 291 (2026-01-01)

### Fixed Label Spacing

- **Added actual space characters** before NO GPS tag and ⭐ favourite indicator in HTML output. CSS margin alone was insufficient.



## Build 290 (2026-01-01)

### Label Styling Polish

- **Favourite indicator** — Now displays as plain ⭐ without any surrounding tag/box styling.
- **Consistent spacing** — Both NO GPS tag and ⭐ favourite indicator have consistent margin from preceding text.



## Build 289 (2026-01-01)

### Diary Label Refinements

- **"No GPS" label styling** — Changed from red warning style to neutral black text on white background.
- **Increased label spacing** — Added gap between diary text and label (e.g., "8:39 AM Car • 6m [NO GPS]").
- **Favourite label simplified** — Now shows just ⭐ instead of "⭐ FAVOURITE".
- **Fixed favourite label on activities** — Favourite tags now only appear on visits (locations), not on walking/cycling/car activities that happen to start from a favourited location.



## Build 288 (2026-01-01)

### Diary Entry Labels

- **"No GPS" label** — Activities without GPS coordinates now display a red "NO GPS" tag, indicating they won't appear on the map.
- **"Favourite" label** — Diary entries for favourited locations now display a gold "⭐ FAVOURITE" tag. Tags update instantly when favourites are added/removed.



## Build 287 (2026-01-01)

### Bug Fixes

- **Fixed infinite recursion in logging** — `logWarn()`, `logError()`, and `logDebug()` were calling themselves instead of `console.warn/error/debug`. Any warning or error would crash the app.
- **Fixed `deleteDay()` database error** — Referenced non-existent store `'meta'` instead of `'metadata'`. Debug command `await AppDB.deleteDay('2024-01-01')` now works.
- **Fixed Analysis preset crashes** — Internal helper functions (`_aggregateActivities`, `_findLastActivity`, `_getWeeklyWalking`) referenced undefined `query.kind` variable, causing ReferenceError when running presets like "Walking this week".



## Build 286 (2026-01-01)

- Added ad-hoc **Visit count** query (e.g., "Bunnings" in a date range) and support for saving as a preset.
- Restored/strengthened **activity type inference** (walking vs car) using speed-based sanity checks.
- Restored **custom place naming** by loading place-name mappings from Arc export `places/*.json` (if present).
- UI polish: analysis close button is now circular.



## Build 283 (2026-01-01)

### Housekeeping: essential logging only

- Removed verbose debug logging (per-record dumps, loop spam).
- Added centralised logging helpers: `logInfo`, `logWarn`, `logError`, `logDebug`.
- `logDebug` is disabled by default; enable via `window.__ARC_DEBUG_LOGS__ = true;` then reload.

## Build 282 (2026-01-01)

### Date Search: Require 4-digit years

- Updated `parseDateQuery()` to only accept full 4-digit years (e.g., `2025`, not `25`).
- Prevents premature navigation while typing years like `2014` (no longer interprets `20` as `2020`).

## Build 281 (2025-12-31)

### Debug Logging for Missing Map Routes

Added debug logging to diagnose why some walking activities don't appear on the map:

- `extractTracksFromData`: Logs each track extracted with point count and startDate
- `extractTracksFromData`: Logs if walking tracks are skipped due to insufficient samples
- `drawColorCodedRoute`: Logs if walking segments are not drawn due to only having 1 point
- `drawColorCodedRoute`: Logs when visits cause segment splits

**New debug functions:**
- `await AppDB.deleteDay('2014-07-12')` - deletes a single day from IndexedDB for re-import
- `await AppDB.debugDay('2014-07-12')` - dumps all timeline items (visits AND activities with sample counts)
- `await AppDB.debugRoutes('2014-07-12')` - shows route points grouped by activity type

---

## Build 280 (2025-12-31)

### Fixed: streetAddress Fallback for Location Names

When a visit has no `place.name`, now falls back to `streetAddress` before using generic "Location A/B/C" names.

**Priority order:**
1. `customTitle` (user-set title)
2. `place.name` (venue name from Foursquare/etc)
3. `streetAddress` (street address from Arc) ← NEW
4. `activityType` (for non-visits)
5. Cluster name ("Location A/B/C" only if nothing else available)

**Debug logging** (temporary):
- `buildLocationClusters`: Logs all visits and their place.name values
- `getSmartLocationName`: Logs which priority path is used

**New debug function:** `await AppDB.debugDay('2014-07-12')` - dumps raw IndexedDB record.

---

## Build 279 (2025-12-31)

### Force Full Rescan Option

**Bug fix:** Files copied with today's date/time could be missed if the scan ran and updated lastScanTime before detecting them.

**Changes:**
- Added "Force full rescan" checkbox to import section
- When checked, ignores lastScanTime and processes all files
- Checkbox auto-resets after import completes
- If force scan finds nothing to import, lastScanTime is NOT updated (preserves ability to retry)

---

## Build 278 (2025-12-31)

### Ad-hoc Query Builder

Added tabbed interface with Presets tab and new Ad-hoc Query tab.

**Filters (all ANDed):**
- Activity type: any, walking, cycling, running, vehicle
- Date range: 7/30/90 days, YTD, or custom
- Minimum distance (km)
- Minimum duration (minutes)
- Day type: any, weekday, weekend

**Metrics (select at least one):**
- Total distance
- Total duration
- Activity count
- Days active
- Average distance per day

**Execution:**
- Explicit Run Query button (no auto-run on change)
- Cancel button for long queries
- Live execution stats: days/activities scanned, matched, time

**Jump Actions:**
- Jump to first matching day
- Jump to last matching day
- Jump to max distance day

**Architecture per spec:**
- Read-only (no state mutation)
- Activity summaries only (no GPS point scans)
- Chunk processing with UI yield
- Abort support

---

## Build 277 (2025-12-31)

### Complete Analysis Rewrite - Fast Presets Only

**Philosophy:** Activity-level summaries only. No GPS point scans. All queries time-bounded.

**New Presets:**

1. **Walking this week** - Current Mon-Sun
2. **Walking last week** - Previous Mon-Sun
3. **Walking this year (YTD)** - Jan 1 to today, with avg per active day
4. **Last bicycle ride** - Most recent cycling, with days ago + deep link
5. **Last long walk (≥5 km)** - Most recent walk over 5km
6. **Weekly walking (12 months)** - Bar chart + stats for last 52 weeks
7. **Monthly: this year vs last** - Side-by-side bar chart Jan through current month
8. **Last 2 months vs year ago** - Percentage change comparison

**Removed:**
- Japan trip detection (GPS point scanning)
- DB Sanity Check (debugging tool)

**Performance:**
- All queries log execution time to console
- Target: <200ms on cold load
- Bounded time ranges prevent full-DB scans

**Code cleanup:**
- Removed chunked processing (not needed for bounded queries)
- Removed geographic detection functions
- Simplified aggregation logic
- Added multi-dataset chart support for year comparisons

---

## Build 276 (2025-12-31)

### Japan Trip Browser Freeze Fix

**Problem:** Japan trip query scanning 3098 days × thousands of GPS samples blocked the browser main thread.

**Fixes:**
- Process days in chunks of 50 with `setTimeout(0)` between chunks to yield to browser
- Sample GPS points every 50th instead of every 20th (faster detection)
- Only calculate walking distance for days that ARE in Japan (skip for non-Japan days)
- Removed per-match console.log spam (was logging every Japan coordinate found)

---

## Build 275 (2025-12-31)

### Japan Trip Detection Fix

**Problem:** Japan trip query returned null despite walking queries working.

**Fixes:**
- Expanded search range from 3 years to ALL data (2010-01-01 onward)
- Added debug logging:
  - Search range being queried
  - Number of records retrieved
  - Coordinates checked count
  - Sample coordinate for debugging (first coord found)
  - Each Japan coord match found
- Will log `Sample coord: lat, lng from dayKey` to show what coordinates exist

---

## Build 274 (2025-12-31)

### Critical Fix: Data Structure Mismatch

**Problem:** Analysis queries returned zero for all metrics despite 3098 days in database.

**Root Cause:** Analysis code was reading `record.data.notes` which doesn't exist in IndexedDB. The DB stores `record.data.timelineItems` (raw GPS data). The `notes` array is computed on-the-fly by `extractNotesFromData()` only when displaying a month.

**Fixes:**
- `_aggregateDays()` - Now reads `timelineItems`, calculates distance via `calculatePathDistance(samples)`
- `_findLastActivity()` - Same fix
- `_findJapanTrip()` - Same fix
- `sanityCheck()` - Now reports `timelineItems` structure instead of `notes`
- Exposed `calculatePathDistance()` and `calculateHaversineDistance()` on window

**Data Structure (actual):**
```javascript
record.data.timelineItems[n] = {
  isVisit: boolean,
  activityType: "walking" | "cycling" | "automotive" | ...,
  startDate: ISO string,
  endDate: ISO string,
  samples: [{ location: { latitude, longitude } }, ...],
  center: { latitude, longitude }  // for visits
}
```

---

## Build 273 (2025-12-31)

### Debug Logging
- Added explicit instrumentation output showing exact values
- Added first record structure dump to identify data shape issues
- Discovered `record.data.notes is missing!` - led to Build 274 fix

---

## Build 272 (2025-12-31)

### Missing Globals Fix
- Exposed `formatDistance()` on window
- Exposed `formatDuration()` on window  
- Exposed `NavigationController` on window
- These were trapped inside app.js closure, causing `ReferenceError`

---

## Build 271 (2025-12-31)

### Proper DB Architecture
- Added `dbReadyPromise` - single promise that resolves when DB is ready
- Created `window.AppDB` public API with only 3 methods:
  - `ready` - Promise to await
  - `getDay(dayKey)` - Get single day
  - `getDaysInRange(start, end)` - Get days in range (single transaction)
  - `sanityCheck()` - Diagnostic info
- Added "DB Sanity Check" button to Analysis panel
- Added mandatory instrumentation logging for all queries
- Standardized on `YYYY-MM-DD` dayKey strings (local timezone)
- Analysis reads only from IndexedDB via AppDB API (no DOM state)

---

## Build 270 (2025-12-31)

### Module Extraction
- Extracted 659 lines from app.js → analysis.js
- analysis.js contains: `AnalysisController`, UI functions, Chart.js integration
- app.js reduced to 7,477 lines

---

## Build 269 (2025-12-31)

### Data Structure Bug Fix (partial)
- Changed analysis to read `notes` instead of `timelineItems`
- This was incorrect - see Build 274 for actual fix
- Removed debug logging from Build 268
