# purerequest

Briefing for Claude Code. Read [README.md](README.md) first - setup, commands, repo layout. This file lists conventions and the non-obvious bits not visible from reading individual files.

## Shell: this is a Windows checkout

Check where the repo lives before running anything. A path under `/mnt/c/...` (plus `$OS_TYPE=windows`) means the toolchain - Node, npm, cargo, tauri - is the Windows one. Run every command except `git` through PowerShell, never WSL bash: WSL tools on `/mnt/c` cross the slow WSL-Windows filesystem bridge. Single-quote the `-Command` text (in double quotes bash expands `$env` to nothing); `powershell.exe` starts in the current repo dir:

```bash
powershell.exe -NoProfile -Command '$env:PATH="$env:LOCALAPPDATA\mise\shims;"+$env:PATH; npm run tauri:fast'
```

A WSL `npm` run also puts Linux binaries in `node_modules` and breaks the Windows tree.

## Communication

- Keep replies short and to the point. No filler, no pleasantries, no recap of what the user just said.
- Status updates fit in one or two sentences.

## Running the app

- Always shut the app down when finished - never leave it running in the background.
- `TaskStop` (or killing `npm start`) only stops the `npm`/`tauri dev`/`vite` node procs; the spawned native `target/debug/purerequest` window keeps running detached. Kill all of them: `pkill -f "target/debug/purerequest"` AND `pkill -f "node_modules/.bin/tauri"` AND `pkill -f "purerequest/node_modules/.bin/vite"`, then confirm with `pgrep -fl "tauri dev|target/debug/purerequest"`.

## Workspace data format

- The on-disk workspace layout + JSON data model (config fields flat on the doc, `body`/`params` shapes, `.env` namespace, `schemaVersion`, migrations) is a durable invariant documented in [docs/data-format.md](docs/data-format.md). Read it before touching the disk layer, importers/exporters, migrations, or the workspace model - and update it in the same change if the format shifts.

## UI / design

- Read [docs/design.md](docs/design.md) before any UI change - it's the visual contract (shared with the `purequery` repo). Key rule: **no rounded corners anywhere** (`--radius` and every `--radius-*` pinned to `0rem` in `index.css`); don't raise them or add `rounded-full`/`rounded-xs`/`rounded-[..]` (token-based `rounded-{sm,md,lg}` are tolerated since they resolve to 0, but prefer stripping). Status dots are the one exception (a `size-2` filled circle). Inputs carry the autofill opt-out attrs (see `ui/input.tsx`).
- **Browser default guards**: `installBrowserDefaultGuards(window)` from `@pziel/pureui` is mounted once in [src/app/providers.tsx](src/app/providers.tsx). It calls `preventDefault` (never `stopPropagation`) on `contextmenu` and on the reserved Cmd/Ctrl slice (`r = + - _ 0 f g p s u`), so the webview never reloads/zooms/prints/saves/view-sources or opens native find, while app hotkeys on a reserved combo (`Mod+S`, `Mod+P`, `Mod+0`, `Mod+F` in an editor) keep firing.

## Content panes

- **Content panes (tmux-like splits) come from `@pziel/pureui`** (state ops, `Pane`/`PaneLayoutView`/`PaneSplit`, `useIsPaneFocused`/`useIsPaneDimmed`, `PANE_SHORTCUT_ACTIONS` + `runPaneAction`) - shared with the other pure* apps, so change pane behaviour THERE, not here. purerequest keeps only its glue: the per-pane state `{ requestTab, responseTab }` + settings merge in [src/lib/workspace/pane-state.ts](src/lib/workspace/pane-state.ts), and `WorkspaceProvider.panes`: the provider value is built per pane (`forPane`), the factories get ADAPTER setters (`setOpenRequestIds`/`setActiveRequestId`/`setActiveRequestTab`/`setEditTarget`/...) bound to that pane, the top-level value is the FOCUSED pane's (legacy `openRequestIds`/`activeRequestId` persistence mirrors it) and `PaneScope` provides `paneValue(id)` to each pane. Per-request state (`requestOverrides`/`draftRequests`/`responseStates`) is dropped only when the request is open in NO other pane; the folder config editor belongs to the pane focused when it opened. **A window-level keydown listener, a workspace-wide focus nonce or an active-editor registration inside pane content must act only when `useIsPaneFocused()` is true**, else every pane showing that surface reacts.

## Updater

- **The delta updater comes from pureui**: TS `createTauriUpdateController` (the noop/delta pick over `createDeltaUpdateController`) + `createSonnerUpdateToastSink` from `@pziel/pureui`, Rust check/install from the `pure-delta-update` crate (git dependency pinned to a `pure-delta-update-vX.Y.Z` tag in `src-tauri/Cargo.toml`). Change updater behaviour THERE. purerequest keeps only its glue: the Tauri `isTauri`/`invoke`/`listen`/`relaunch` deps + the `[update] ` log prefix in [src/lib/updater/update-controller-for-env.ts](src/lib/updater/update-controller-for-env.ts), and the `UpdaterConfig` const + two `#[tauri::command]` wrappers in [src-tauri/src/delta_update.rs](src-tauri/src/delta_update.rs). pureui's `crates/pure-patchgen` (run by the `tauri-release.yml` `deltas` job) writes the `deltas.json` the crate reads (see [docs/adr.md](docs/adr.md)), so a schema change lands in pureui only.
- **Logging setup comes from the `pure-logging` crate** (git dependency pinned to a `pure-logging-vX.Y.Z` tag in `src-tauri/Cargo.toml`): per-launch `purerequest-<YYYYMMDDHHMMSS>.log`, the Stdout/LogDir/Webview targets, level filters and the `log_message` level mapping live THERE. [src-tauri/src/logging.rs](src-tauri/src/logging.rs) keeps only the `LOGGING` `LogConfig` const (with `redacting_format`), the thin `init` / `log_message` / `read_launch_log` wrappers and `format_redactions`. Every loaded `.env` value (root + every folder `.env`) of 4+ characters is masked as `***` in every log line, by the FE facade ([redact.ts](src/lib/logging/redact.ts), `setLogRedactions` from `WorkspaceProvider`) and the Rust formatter ([redact.rs](src-tauri/src/redact.rs) `set_log_redactions` registry, Stdout/LogDir/Webview); the command logs the count only.

## Console vs Logs

- **Console tab** - only request-execution output: `[pre]` / `[post]` script `console.*` (`log`/`warn`/`error` + thrown errors). Never app debug noise.
- **Logs tab** - app debug / lifecycle: `[workspace] ...` (load/persist/move failed, picker, etc.), Tauri `log::*` from Rust, and any `[import]` / system diagnostics. The tab renders the `@pziel/pureui` `LogsPanel` parts (`LogsPanel` root around the Console section, `LogsPanelSearch` in the tab row, `LogsPanelList` in the body; purerequest passes no `kvFields`), so filtering (`level:` / `key=value`), row look and stick-to-bottom live THERE. Lines arrive through the pureui `LogStream` port: `createPluginLogStream(attachLogger, readLaunchLog)` in the native build, `createNoopLogStream` in browser/jsdom (`createLogStreamForEnv` in [src/lib/logging/log-stream-for-env.ts](src/lib/logging/log-stream-for-env.ts)); the provider subscribes with `useLogStream(logStream, appendLogLine)` and the stream first replays the current launch log (the `read_launch_log` command), so the loader's `[workspace]` lines come from the file in order and every provider remount reads the history again. The loader seeds no `initialLogLines` (the prop stays for stories/tests).
- If you add a new `[workspace]` / `[import]` / system line, write it with `log` from `@/lib/logging/log` (file + Webview stream -> `Logs`), NOT `consoleLines` / `appendConsoleLine` and not a direct `appendLogLine` (that is the stream sink only). Keep `consoleLineLevel` for the console - `Logs` uses `parseLogLine` levels.

## Logging (mandatory)

- Every new or changed user action (shortcut, palette entry, button, menu, drop, window change) writes one line through `log` from `@/lib/logging/log`, at the domain function all triggers share, not per trigger.
- Every `#[tauri::command]` logs entry, success outcome and each failure branch with `log::info!` / `log::error!`; a user cancel is `info`, never `error`.
- Line shape: `[area] verb key=value ...`. Areas: `[app]`, `[workspace]`, `[tree]`, `[tabs]`, `[http]`, `[script]`, `[import]`, `[export]`, `[settings]`, `[shortcuts]`, `[layout]`, `[env]`, `[window]`, `[update]`. A value that can hold a space (node name) is JSON-quoted.
- High-frequency actions (keystrokes, tree arrow navigation, panel drag, color drag) log at `debug` or not at all. `debug` reaches the file only for `purerequest_lib` (frontend lines arrive through `log_message`, so they count).
- Never log header values, a request or response body, auth, env values or script source. URLs, methods, ids, names, counts, status and error reasons are fine.
- Action lines never go to the Console tab - see [Console vs Logs](#console-vs-logs).

## Learning from conversation

If during a session you learn something project-specific that future-you would otherwise have to re-derive - a non-obvious convention the user prefers, a constraint that bit us, a gotcha worth recording - append it to [docs/learnings.md](docs/learnings.md). Examples: formatting rules the user repeated, gotchas that broke a hook/CI, naming conventions enforced via review.

**MANDATORY trigger - every root-caused bug is a learning.** Any time you diagnose a bug to its root cause and fix it, append an entry, WITHOUT being asked, in the SAME turn as the fix (not just to the journal/Stop hook - those are separate sinks that do NOT satisfy this rule). This is the single highest-value category: the harder the bug was to find, the more it belongs here. The entry records (1) the observable symptom, (2) the real root cause, (3) the fix, (4) any wrong turns that wasted time so the next debugger skips them. A surprising root cause is NOT "debugging notes to omit" - it is the whole point of this file. If you find yourself deciding a hard-won fix is "too much detail" or "just debugging", that instinct is wrong: write it.

For architectural trade-offs (significant, costly-to-reverse, or contested choices) use [docs/adr.md](docs/adr.md) instead - that's a separate log.

Don't add: one-off task context, things obvious from the code itself, or anything that would fit better in [README.md](README.md). "Debugging notes" to omit means only the throwaway process narration (which command you ran 5th, transient dead ends already covered by the root-cause write-up) - NEVER the root cause or the fix itself. Don't ask permission for additions - just keep the file tight and the diff visible in the next commit.

## Features

- Each feature lives in its own folder: `docs/features/<timestamp>-<slug>/`.
  - `<timestamp>` = `YYYYMMDDHHMMSS` (creation time). `<slug>` = short kebab-case name.
  - Example: `docs/features/20260618193518-bootstrap/`.
- Every feature folder holds two files:
  - `spec.md` - what + why. Follows the spec template structure (overview, acceptance criteria, user test cases, data model, edge cases, dependencies).
  - `plan.md` - how. Follows the plan template structure (task breakdown, execution order, file changes, acceptance verification).
- Adding a new feature:
  1. Create the folder with current timestamp + slug.
  2. Write `spec.md` first. Get it approved before planning.
  3. Write `plan.md` from the approved spec.
  4. Log any significant choices made while specing to [docs/adr.md](docs/adr.md).
- Branch naming: when working on a feature (not a quick fix), the branch name must match the feature's folder name under `docs/features/` exactly (e.g. folder `20260618223203-layout` -> branch `20260618223203-layout`). Quick fixes are exempt.

## Architectural Decisions

- Log only significant, costly-to-reverse or contested decisions to [docs/adr.md](docs/adr.md).
- Significant = changes architecture/data model, hard to undo later, or had real alternatives debated. NOT routine config (script aliases, package manager, default lib options).

## Before committing

- After every code change, rebuild the app with `npm run tauri:fast` (release, no bundle) - passing tests is not enough. On WSL2 run it, and every other `npm`/`npx`/`cargo` command, through `powershell.exe` on Windows, never in WSL: a WSL run puts Linux binaries in `node_modules` and breaks the Windows tree.
- Check whether the change makes README.md or CLAUDE.md drift:
  - New script / removed dependency / renamed module -> update README.
  - New convention or gotcha that future-you would miss -> add to CLAUDE.md (or docs/learnings.md).
  - Removed feature or file referenced in either doc -> remove the reference.
- No duplicates between README.md and CLAUDE.md. Each fact lives in exactly one place:
  - README.md = human onboarding: what the app is, install/run steps, commands, a short feature summary, repo layout sketch. No agent-facing internals.
  - CLAUDE.md = working rules for an agent editing this repo: conventions, gotchas, architecture internals, "how to add a feature", invariants.
  - If a fact would fit both, put it in CLAUDE.md and link from README only if a human reader needs the pointer.
- If neither doc needs to change, say so explicitly in the pre-commit summary so it's a deliberate decision, not an oversight.

## TDD

Write code red-green-refactor:

1. Red - add a failing test that pins the behaviour you want. Run the relevant suite and confirm it fails for the right reason (not a typo, not a missing import).
2. Green - write the smallest production change that makes it pass. No speculative branches, no helper extraction yet.
3. Refactor - once green, clean up names, extract duplication, tighten types. Tests stay green throughout.

Two test layers, pick the one that owns the behaviour:
- Frontend (React/TS) -> `npm test` (Vitest).
- Rust backend / Tauri commands -> `cargo test` in `src-tauri/`.

Don't skip red. A test that's never seen failing is a test you can't trust. Don't refactor on red - get to green first, then improve.
