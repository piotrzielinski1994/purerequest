# Delta updates via bsdiff patch

Port of pureplayer [4f2e237](https://github.com/piotrzielinski1994/pureplayer/commit/4f2e237 "feat(updater): download a bsdiff patch instead of the whole bundle"), with its two defects fixed (v1 artifact names, entry choice by `Update.target`). Plan: [plan.md](plan.md).

## Summary

- What: the `Release` workflow publishes a delta patch per updater artifact from the base release plus a delta manifest; the app applies the matching patch to its patch base, verifies the result, and installs it; every miss falls back to the full download.
- Why: today every in-app update downloads the whole updater artifact, even when only the app binary changed.
- Existing pieces kept: `tauri-plugin-updater` 2.10.1 (`Cargo.lock`), `plugins.updater` pubkey and endpoint in `src-tauri/tauri.conf.json`, `createUpdaterArtifacts: true`, pureui `UpdateController` / `UpdateChecker` / `UpdatesSection`, `withUpdateLogging` (`src/lib/updater/update-logging.ts`), sonner toast sink, wiring in `src/routes/__root.tsx` (backlog Area says `src/app/providers.tsx`, which purerequest does not have).
- Reference defect fixed in this port: pureplayer `patchgen` matches only v1 names (`.nsis.zip`, `.AppImage.tar.gz`, versioned `.app.tar.gz`) and keys entries by `Update.target`; both releases publish v2 names (`_x64-setup.exe`, `.msi`, `.AppImage`, `.deb`, `.rpm`, versionless `<app>_universal.app.tar.gz`), and the pureplayer v0.3.3 `deltas` job [run 46219386715](https://github.com/piotrzielinski1994/pureplayer/actions/runs/46219386715 "pureplayer Release v0.3.3") printed `no patches generated`.
- First saving: an install gets a patch base only from its first in-app update on a build that has this feature, so the first delta download happens on the second in-app update after the release that ships it.
- Value is low (backlog Impact/Effort low / high); built on user request.

### Artifact sizes (v0.1.2, `gh release view`, 2026-12-01)

| Platform key(s) in `latest.json` | Updater artifact | Bytes | pureplayer v0.3.3 |
| --- | --- | --- | --- |
| `windows-x86_64-nsis` | `purerequest_0.1.2_x64-setup.exe` | 5,559,094 (5.6 MB) | 76,787,329 |
| `windows-x86_64`, `windows-x86_64-msi` | `purerequest_0.1.2_x64_en-US.msi` | 7,757,824 (7.8 MB) | 101,728,256 |
| `linux-x86_64`, `linux-x86_64-appimage` | `purerequest_0.1.2_amd64.AppImage` | 86,956,536 (87.0 MB) | 175,331,832 |
| `linux-x86_64-deb` | `purerequest_0.1.2_amd64.deb` | 9,357,398 (9.4 MB) | 107,467,024 |
| `linux-x86_64-rpm` | `purerequest-0.1.2-1.x86_64.rpm` | 9,358,177 (9.4 MB) | 107,470,120 |
| `darwin-{aarch64,x86_64}` (+ `-app`) | `purerequest_universal.app.tar.gz` | 16,097,445 (16.1 MB) | 140,496,903 |

- v0.1.1 -> v0.1.2 growth: 12 KB (MSI) to 647 KB (AppImage).
- Expected saving: largest on the AppImage (squashfs keeps unchanged WebKitGTK blocks byte-equal); small on NSIS/MSI/deb/rpm/tarball, where one compressed stream holds the changed binary. Patch sizes are measured by TC-016 on the first release with patches.

## Acceptance Criteria

- AC-001: Given a `Release` run for tag N and a base release B with a `latest.json`, the workflow uploads to release N one delta patch for each distinct artifact URL in N's `latest.json` whose platform key also exists in B's `latest.json`, plus one `deltas.json`; the base of each patch is the artifact B's `latest.json` lists for the same platform key.
- AC-002: Given no base release exists, B has no `latest.json`, or no platform key is shared, the workflow uploads no `deltas.json` and no patch, and the build and publish of release N behave as today.
- AC-003: `patchgen` writes patches that round-trip: for every entry, applying the patch file to the base artifact gives bytes whose sha256 equals the entry `artifact_sha256`, and the patch file sha256 equals the entry `sha256`; this holds for all six artifact kinds in the size table, including the versionless `purerequest_universal.app.tar.gz`, which is paired by platform key, not by file name.
- AC-004: Each `deltas.json` entry carries `from_version` (B), `to_version` (N), the new artifact file name, the platform keys it serves, the patch file name, `sha256` and `artifact_sha256`; `deltas.json` has a top-level `version` equal to N.
- AC-005: The app uses an entry only when `deltas.json` `version` equals the offered version, `from_version` equals the running version, and the entry artifact file name equals the file name of the URL the updater plugin resolved for this install; an MSI install never applies the NSIS patch and a `.deb` install never applies the AppImage patch.
- AC-006: Given a patch base tagged with the running version and a usable entry (AC-005), "Update now" (toast or Settings -> Updates) downloads the patch file, not the updater artifact, and writes one `info` line `[update] delta from=<running> to=<offered> patch_bytes=<n> artifact_bytes=<n>`.
- AC-007: A patched artifact is installed only when the downloaded patch sha256 equals `sha256`, the patched bytes sha256 equals `artifact_sha256`, and the minisign signature that `latest.json` lists for the resolved artifact verifies the patched bytes against `plugins.updater.pubkey`; any failed check writes one `warn` line with the reason and the update continues with the full download.
- AC-008: Given no patch base, a patch base tagged with another version, `deltas.json` missing (HTTP 404) or for another version or not valid JSON, no usable entry, or a patch download or apply error, the update completes through the full download (plugin signature check as today) and writes one line naming the reason (`info` for a miss, `warn` for an error); the user sees an error only when the full download fails too.
- AC-009: The app keeps exactly one patch base in `<app_data_dir>/updates/` (`artifact.bin` plus a `version` file); before the installer runs it replaces the cache with the bytes it is about to install, tagged with the offered version; the `version` file is removed before `artifact.bin` is written, so an interrupted write leaves a miss, never a stale match; a cache write failure writes a `warn` line and the install still runs.
- AC-010: No UI change: `UpdateController`, `UpdateChecker`, `UpdatesSection` and the toast keep their contracts and states; the progress percent comes from the bytes of whichever download runs (patch or full download), is a whole number clamped to 0..100, and is 0 while the total size is unknown (never `NaN`).
- AC-011: A second install request while one is in progress is rejected with an error and a `warn` line, and starts no second download and no second installer.
- AC-012: Without a Tauri host (dev browser, Vitest/jsdom) the noop update controller stays in use and no update command is invoked.
- AC-013: Every new `#[tauri::command]` and the frontend controller follow `CLAUDE.md` `## Logging (mandatory)`: `[update]` area, `key=value` style, entry, outcome and each failure branch logged; lines carry versions, URLs, file names, byte counts and reasons, never signature or key text.
- AC-014: `README.md` `### In-app auto-update` gains one paragraph (CI publishes patches and `deltas.json`, the app falls back to the full download, the first delta comes on the second in-app update); `docs/learnings.md` gains the gotchas that `Update.target` is `{os}-{arch}` for every installer kind and that v2 updater artifacts keep their installer names (versionless macOS tarball).

## Test Cases

- TC-001 (happy path, patchgen): two fixture release dirs, each with a `latest.json` listing NSIS, MSI, AppImage, deb, rpm and `universal.app.tar.gz` URLs and small fake artifacts -> `patchgen` writes 6 patches and a `deltas.json` with `version` = new, one entry per distinct artifact, platform keys `darwin-aarch64`, `darwin-x86_64`, `darwin-aarch64-app`, `darwin-x86_64-app` on the tarball entry. Maps to: AC-001, AC-004
- TC-002 (round trip): for each entry of TC-001, apply the patch to the old fixture -> sha256 equals `artifact_sha256` and equals the new fixture sha256; patch file sha256 equals `sha256`. Maps to: AC-003
- TC-003 (edge, patchgen): new `latest.json` has a platform key absent from the old one (for example `linux-x86_64-rpm`) -> no entry for it, others still written. Maps to: AC-001
- TC-004 (edge, patchgen): old dir has no `latest.json` -> exit 0, no `deltas.json`, no patch written. Maps to: AC-002
- TC-005 (CI): workflow review -> the `deltas` job runs after all build jobs, picks B with `gh` as the newest release that is neither draft nor prerelease and not N, and skips download, `patchgen` and upload when B is empty. Maps to: AC-001, AC-002
- TC-006 (match): manifest `version` 0.1.4, entry `from_version` 0.1.3, artifact `purerequest_0.1.4_x64_en-US.msi`; resolved URL ends in `purerequest_0.1.4_x64-setup.exe` -> no entry selected; resolved URL ends in `_x64_en-US.msi` -> entry selected. Maps to: AC-005
- TC-007 (match edge): running 0.1.2, entry `from_version` 0.1.3 -> no entry; manifest `version` 0.1.5 while 0.1.4 is offered -> no entry. Maps to: AC-005, AC-008
- TC-008 (happy path, Rust): fake HTTP server serves `deltas.json` and a patch, cache holds the 0.1.3 fixture tagged 0.1.3, signature made with a test minisign key -> result bytes equal the new fixture, the full-download path is not called, one `[update] delta` line with both byte counts. Maps to: AC-006, AC-013
- TC-009 (security): same as TC-008 but the patch is altered by one byte -> `warn` with `sha256` reason, full download used; patch valid but `artifact_sha256` altered -> `warn`, full download; hashes valid but signature from another key -> `warn` with signature reason, full download. Maps to: AC-007
- TC-010 (fallback): cases empty cache, cache tagged 0.1.1 while 0.1.3 runs, `deltas.json` 404, `deltas.json` = `not json`, patch URL 500, patch that does not apply -> each ends in the full download and writes exactly one reason line at the level in AC-008. Maps to: AC-008
- TC-011 (cache): store 0.1.3 then 0.1.4 -> base for 0.1.4 returns the new bytes, base for 0.1.3 is a miss; `version` file present but `artifact.bin` missing -> miss; `artifact.bin` present but `version` missing -> miss. Maps to: AC-009
- TC-012 (cache failure): cache dir not writable -> `warn` line and install still called with the bytes. Maps to: AC-009
- TC-013 (progress): controller test with a fake `update-progress` stream `{downloaded: 50, total: 200}`, `{downloaded: 250, total: 200}`, `{downloaded: 10, total: null}` -> `onProgress` gets 25, 100, 0; the progress listener is removed after install resolves and after it rejects. Maps to: AC-010
- TC-014 (concurrency): call install twice without awaiting -> the second rejects with an "update already in progress" error, one `warn` line, the fake download runs once. Maps to: AC-011
- TC-015 (no host): render the root layout in jsdom -> the noop controller is used and the mocked `invoke` is never called with an update command. Maps to: AC-012
- TC-016 (manual, release): publish the first release with this feature, then the next one -> the `deltas` job log lists one patch per artifact with patch and artifact byte counts; copy those sizes into this file. Maps to: AC-001
- TC-017 (manual, native Windows): install 0.1.N from the NSIS installer, update in-app to N+1 (full download, cache seeded), then to N+2 -> the log file shows `[update] delta` with `patch_bytes` below `artifact_bytes` and the app relaunches on N+2; delete `<app_data_dir>/updates/` before the step to N+2 -> full download and relaunch on N+2. Maps to: AC-006, AC-008, AC-009
- TC-018 (manual, race): call "Check for updates" after N is published but before the `deltas` job uploads -> full download, `info` line with the 404 reason, no error toast. Maps to: AC-008
- TC-019 (logging): grep the new Rust and TS update code -> every line starts with `[update]`, uses `key=value`, and no line formats `signature` or `pubkey`. Maps to: AC-013
- TC-020 (doc): read `README.md` and `docs/learnings.md` -> the paragraph and the two gotchas of AC-014 are present. Maps to: AC-014
