# Plan - Delta updates via bsdiff patch

Spec: [spec.md](spec.md). Branch `20261201032536-delta-update`.

Coverage threshold: none (`vitest.config.ts` sets no `coverage`; no Rust coverage tool).

### 1. File Structure

| File | Change | Responsibility |
| --- | --- | --- |
| `src-tauri/patchgen/Cargo.toml` | Create | Standalone CI tool crate (not in the app build): `qbsdiff = "1"`, `serde`, `serde_json`, `sha2 = "0.10"`; dev `tempfile = "3"` |
| `src-tauri/patchgen/Cargo.lock` | Create (generated) | Pins the tool deps for CI |
| `src-tauri/patchgen/src/main.rs` | Create | Read both `latest.json`, pair artifacts by platform key, write patches + `deltas.json`; unit tests TC-001..TC-004 |
| `src-tauri/.gitignore` | Modify | Add `/patchgen/target/` |
| `.github/workflows/release.yml` | Modify (append job after `build`, line 87) | `deltas` job: pick base release, download assets, run `patchgen`, upload |
| `src-tauri/Cargo.toml` | Modify (`[dependencies]` lines 25-64, `[dev-dependencies]` lines 66-69) | Add `qbsdiff = "1"`, `sha2 = "0.10"`, `minisign-verify = "0.2"`, `base64 = "0.22"`; dev `tempfile = "3"` (all but `qbsdiff` already in `Cargo.lock`) |
| `src-tauri/src/delta_update.rs` | Create | Manifest types + entry selection, patch base cache, sha256, bspatch, minisign verify, `obtain_artifact`, `cache_then_install`, the two commands; unit tests |
| `src-tauri/test-fixtures/delta/` | Create | `artifact-new.bin`, `artifact-new.bin.sig`, `artifact-new.bin.other.sig`, `test.pub`, `other.pub` (no private key committed) |
| `src-tauri/src/lib.rs` | Modify (module list lines 9-20, `generate_handler!` line 460) | `mod delta_update;`, register `delta_update::update_check`, `delta_update::update_install` |
| `src-tauri/src/command_logging_tests.rs` | Modify (lines 41-60) | `capture`, `records`, `unique` become `pub(crate)` so delta tests share the one global test logger |
| `src/lib/updater/delta-controller.ts` | Create | pureui `UpdateController` over the two commands + `update-progress` events; percent math; in-progress guard |
| `src/lib/updater/update-controller-for-env.ts` | Create | `createUpdateControllerForEnv` moved out of `__root.tsx`: Tauri host -> logged delta controller, else noop |
| `src/routes/__root.tsx` | Modify (imports lines 1-23, factory lines 45-53) | Import the factory; drop `createUpdateController`, `check`, `withUpdateLogging` imports |
| `src/lib/updater/__tests__/delta-controller.test.ts` | Create | TC-013, TC-014 |
| `src/lib/updater/__tests__/update-controller-for-env.test.ts` | Create | TC-015 |
| `README.md` | Modify (`### In-app auto-update`, lines 54-67) | AC-014 paragraph |
| `docs/learnings.md` | Modify (append) | AC-014 gotchas |
| `docs/features/20261201032536-delta-update/spec.md`, `plan.md` | Create | Repo feature-folder convention; condensed from this task file, no private paths |
| `docs/adr.md` | Modify (append row) | `deltas.json` contract keyed by artifact file name |

### 2. Tasks

### Task 1: patchgen + Release `deltas` job

**Files:** Create `src-tauri/patchgen/Cargo.toml`, `src-tauri/patchgen/Cargo.lock`, `src-tauri/patchgen/src/main.rs`; Modify `src-tauri/.gitignore`, `.github/workflows/release.yml` (append after line 87); Test: `#[cfg(test)] mod tests` in `src-tauri/patchgen/src/main.rs`.

**Interfaces:**

- Consumes: `<dir>/latest.json` as tauri-action writes it: `{ version, platforms: { <key>: { url, signature } } }`.
- Produces:
  - CLI `patchgen --old <dir> --new <dir> --out <dir>`; exit 0 with no output files when `<old>/latest.json` is missing or no key is shared; non-zero when `<new>/latest.json` or a named artifact file is missing.
  - `deltas.json`: `{ "version": "<N>", "patches": [ { "from_version", "to_version", "artifact", "platforms": ["<key>", ...], "patch", "sha256", "artifact_sha256" } ] }` (`artifact` = last URL path segment of the new artifact; `patch` = `<artifact>.from-<B>.patch`).
  - One stdout line per patch: `patch=<patch> from=<B> to=<N> patch_bytes=<n> artifact_bytes=<n> platforms=<k1,k2>` (TC-016 reads it).
  - Internal: `fn artifact_name(url: &str) -> String`, `fn pairs(old: &Latest, new: &Latest) -> Vec<Pair>` with `Pair { artifact: String, base: String, platforms: Vec<String> }`, `fn run(old: &Path, new: &Path, out: &Path) -> std::io::Result<Option<DeltaManifest>>`.
- Job: `deltas`, `needs: build`, `runs-on: ubuntu-latest`, `timeout-minutes: 30`, env `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`, `TAG: ${{ github.event.inputs.tag }}`; base step `gh release list --exclude-drafts --exclude-pre-releases --limit 50 --json tagName --jq '.[].tagName' | grep -vx "$TAG" | head -n 1 || true` into output `tag`; when `tag` is non-empty: `gh release download <B> --dir old`, `gh release download "$TAG" --dir new`, `dtolnay/rust-toolchain@stable`, `cargo run --release --manifest-path src-tauri/patchgen/Cargo.toml -- --old old --new new --out deltas`, then `gh release upload "$TAG" deltas/* --clobber` only if `deltas/deltas.json` exists, else `echo "no patches generated"`.


### Task 2: Delta primitives (manifest, selection, cache, verify)

**Files:** Create `src-tauri/src/delta_update.rs` (primitives + tests), `src-tauri/test-fixtures/delta/*`; Modify `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs` (add `mod delta_update;` only).

**Interfaces:**

- Consumes: `deltas.json` shape from Task 1.
- Produces (`pub(crate)` in `delta_update`):
  - `const MANIFEST_FILE: &str = "deltas.json"`, `const EVENT_PROGRESS: &str = "update-progress"`
  - `struct DeltaEntry { from_version: String, to_version: String, artifact: String, platforms: Vec<String>, patch: String, sha256: String, artifact_sha256: String }` (serde)
  - `struct DeltaManifest { version: String, patches: Vec<DeltaEntry> }`; `fn from_json(bytes: &[u8]) -> Result<Self, String>`; `fn select(&self, offered: &str, running: &str, artifact: &str) -> Option<&DeltaEntry>` (needs `version == offered`, `from_version == running`, `to_version == offered`, `artifact == artifact`)
  - `struct CacheLayout`; `fn new(dir: impl Into<PathBuf>) -> Self`; `fn base(&self, version: &str) -> Option<Vec<u8>>`; `fn store(&self, version: &str, bytes: &[u8]) -> std::io::Result<()>` (removes `version`, writes `artifact.bin`, then writes `version`)
  - `fn sha256_hex(bytes: &[u8]) -> String`, `fn apply_patch(base: &[u8], patch: &[u8]) -> Result<Vec<u8>, String>`, `fn verify_artifact(bytes: &[u8], signature: &str, pubkey: &str) -> Result<(), String>` (error text never contains the signature or key), `fn sibling_url(url: &str, name: &str) -> String`, `fn artifact_name(url: &str) -> String`
- Fixtures: generate a throwaway key pair in a temp dir with `npx tauri signer generate --ci -p "" -w <tmp>/test.key` (twice, second as `other.key`), sign `artifact-new.bin` with `npx tauri signer sign -f <key> -p "" <file>`; commit only `.pub` and `.sig` files.


### Task 3: Delta runtime and commands

**Files:** Modify `src-tauri/src/delta_update.rs` (runtime + tests), `src-tauri/src/lib.rs` (`generate_handler!` line 460), `src-tauri/src/command_logging_tests.rs` (lines 41-60, visibility only).

**Interfaces:**

- Consumes: Task 2 primitives; `tauri_plugin_updater::UpdaterExt`, `Update { current_version, version, download_url, signature, download, install }` (2.10.1); `crate::command_logging_tests::{capture, records, unique}` in tests.
- Produces:
  - `struct UpdateOffer { running: String, offered: String, download_url: String, signature: String }`
  - `async fn obtain_artifact<F, Fut>(offer: &UpdateOffer, pubkey: &str, cache: &CacheLayout, client: &reqwest::Client, progress: &(dyn Fn(u64, Option<u64>) + Send + Sync), full: F) -> Result<Vec<u8>, String> where F: FnOnce() -> Fut, Fut: Future<Output = Result<Vec<u8>, String>>`: delta first, `full()` on every miss or error
  - `fn cache_then_install(cache: &CacheLayout, version: &str, bytes: Vec<u8>, install: impl FnOnce(Vec<u8>) -> Result<(), String>) -> Result<(), String>`: cache write failure -> `warn`, install still runs
  - `#[tauri::command] async fn update_check(app: tauri::AppHandle) -> Result<Option<UpdateSummary>, String>`, `UpdateSummary { version: String }`
  - `#[tauri::command] async fn update_install(app: tauri::AppHandle) -> Result<(), String>`: re-check, build `UpdateOffer`, `obtain_artifact` (full = `update.download` with progress), `cache_then_install` (install = `update.install`)
  - Event `update-progress` payload `{ downloaded: u64, total: Option<u64> }`
  - Log lines (`[update]` + `key=value`): `check`, `check result=none|available version=<v>`, `check failed reason=<r>`, `install start running=<r> offered=<o> artifact=<name>`, `delta from=<r> to=<o> patch_bytes=<n> artifact_bytes=<n>` (info), `delta skipped reason=<miss> ...` (info: `no_base`, `manifest_missing status=404`, `manifest_version version=<m>`, `no_entry`), `delta failed reason=<err> ...` (warn: `manifest_status`, `manifest_unreachable`, `manifest_invalid`, `patch_download`, `patch_sha256`, `patch_apply`, `artifact_sha256`, `signature`), `full download bytes=<n>`, `full download failed reason=<r>` (error), `cache write failed reason=<r>` (warn), `install version=<v> bytes=<n>`, `install failed reason=<r>` (error)
- Tests use `wiremock` (already a dev-dep) for `deltas.json` and the patch, a temp cache dir, the Task 2 fixtures, a counting `full` closure and a counting `install` closure.


### Task 4: Frontend delta controller and wiring

**Files:** Create `src/lib/updater/delta-controller.ts`, `src/lib/updater/update-controller-for-env.ts`, `src/lib/updater/__tests__/delta-controller.test.ts`, `src/lib/updater/__tests__/update-controller-for-env.test.ts`; Modify `src/routes/__root.tsx` (lines 1-23, 45-53).

**Interfaces:**

- Consumes: Task 3 commands `update_check` -> `{ version: string } | null`, `update_install` -> `void`, event `update-progress`; pureui `UpdateController`, `createNoopUpdateController`; `withUpdateLogging`; `log` from `@/lib/logging/log`.
- Produces:
  - `type UpdateProgress = { downloaded: number; total: number | null }`
  - `type DeltaUpdateDeps = { check: () => Promise<{ version: string } | null>; install: () => Promise<void>; relaunch: () => Promise<void>; listenProgress: (onProgress: (p: UpdateProgress) => void) => Promise<() => void> }`
  - `function percentOf(p: UpdateProgress): number` (whole number, clamped 0..100, 0 when `total` is null or <= 0)
  - `function createDeltaUpdateController(deps: DeltaUpdateDeps): UpdateController`: one in-flight flag per controller (shared by toast and Settings); a second `downloadAndInstall` while one runs writes `log.warn("[update] install rejected reason=in_progress version=<v>")` and rejects `new Error("update already in progress")`; unlisten in `finally`
  - `function createUpdateControllerForEnv(): UpdateController`: `isTauri()` -> `withUpdateLogging(createDeltaUpdateController({ check: () => invoke("update_check"), install: () => invoke("update_install"), relaunch, listenProgress: (cb) => listen<UpdateProgress>("update-progress", (e) => cb(e.payload)) }))`, else `createNoopUpdateController()`


### Task 5: Docs

**Files:** Modify `README.md` (lines 54-67), `docs/learnings.md` (append), `docs/adr.md` (append row); Create `docs/features/20261201032536-delta-update/spec.md`, `plan.md`.

**Interfaces:**

- Consumes: behavior of Tasks 1-4.
- Produces: README paragraph (CI publishes patches + `deltas.json`, full-download fallback, first delta on the second in-app update); learnings: `Update.target` is `{os}-{arch}` for every installer kind (`updater.rs:1316`, `get_urls` line 568) and v2 updater artifacts keep installer names with a versionless macOS tarball.


### 3. Cross-cutting notes

- Approach: port pureplayer `4f2e237` + its `f42cc3e` logging; Rust owns check, delta, verify, cache and install; the frontend adapts two commands to the unchanged pureui port. Fixes: pairing by `latest.json` platform key, entry selection by resolved artifact file name, `[update]` `key=value` lines, in-progress guard.
- Design: `obtain_artifact` is the deep module (one call hides manifest fetch, match, patch, hash, signature and fallback); seams are the injected `full` download, `progress` sink and `install` closure, so tests need no `AppHandle` and no `Update` (its fields are private to the plugin).
- Manifest and patch URLs are siblings of the resolved artifact URL (`.../releases/download/v<N>/`), so they always belong to the offered release, never `latest`.
- Edge cases: `deltas.json` absent during the publish-to-upload window (TC-018) is an `info` miss; one new artifact whose keys map to different base files in B gets the base of its first key (sorted) and only the keys that agree; GitHub asset download redirects are followed by `reqwest` by default; on fallback after a partial patch download the percent restarts at 0; the composed controller writes the AC-011 `warn` and then `withUpdateLogging` writes its `[update] failed` line for the same rejection.
- Tests: >=1 per AC; TC-001..TC-004 in patchgen, TC-006..TC-012 and Rust part of TC-019 in `delta_update`, TC-013..TC-015 in Vitest; TC-005 and TC-020 are reviews; TC-016..TC-018 are manual after two releases.
- Rust log assertions filter on a marker unique to each test (version strings from `unique()`, wiremock URL), because all crate tests share one global logger.

## Risks

- bsdiff of the 87 MB AppImage is slow or memory-heavy in CI: `timeout-minutes: 30` on the job; release publish is not blocked; TC-016 records the time and sizes.
- Patch apply holds base, patch and result in RAM (about 3 x 87 MB on AppImage): accepted for a desktop app; apply runs in `spawn_blocking`.
- Patch base copy costs disk (up to 87 MB on AppImage) in `<app_data_dir>/updates/`: one copy only (AC-009).
- `deltas.json` not yet uploaded when a user updates: `info` miss and full download (TC-018).
- Small or no saving on NSIS, MSI, deb, rpm and tarball (compressed streams): accepted; AppImage is the target.
- A delta path bug installs a wrong binary: three checks (patch sha256, artifact sha256, minisign signature) before `install`.
- Nested `src-tauri/patchgen/target/` triggers `tauri dev` rebuilds: run patchgen tests only when `tauri dev` is stopped.
