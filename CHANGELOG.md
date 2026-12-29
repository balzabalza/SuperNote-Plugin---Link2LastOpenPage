# Changelog

## [0.3.21] - 2026-12-29
- Redesigned the plugin's destination browser to follow Supernote's monochrome Files interface: compact toolbar, breadcrumb navigation, understated search field, separated file rows, and high-contrast selection/action area.
- Kept the existing in-plugin folder browsing, NOTE filtering, destination selection, and native lasso-link creation flow unchanged.
- Incremented plugin version to 0.3.21 (version code 24).

## [0.3.20] - 2026-12-29
- Renamed the plugin branding and runtime registration to Link2LastOpenPage across React Native, Android, native-module registration, event channels, labels, diagnostics, and project metadata.
- Updated Android Kotlin package namespace to `com.link2lastopenpage` and renamed the native package/module classes consistently.
- Kept the stable Supernote `pluginID` unchanged to preserve plugin identity.
- Kept the npm package slug lowercase (`link2lastopenpage`) for npm compatibility while using `Link2LastOpenPage` as the display name and plugin key.
- Updated build scripts to preserve the display name and generate `Link2LastOpenPage-v0.3.20.snplg`.
- Updated plugin version to 0.3.20 (version code 23).

## [0.3.20] - 2026-12-29
- Renamed the plugin throughout the source to Link2LastOpenPage, including the React Native registration, Android component, native module, event channel, package namespace, app labels, and plugin key.
- Updated npm package metadata using the lowercase package slug `link2lastopenpage` for npm compatibility.
- Updated plugin version to 0.3.20 (version code 23).
- Updated build scripts to produce `Link2LastOpenPage-v0.3.20.snplg`.

## [0.3.19] - 2026-12-29
- Replace the plugin icon with a monochrome black notebook featuring a white chain-link symbol.
- Update Android launcher icon assets to match the new plugin icon.
- Increment plugin version to 0.3.19 (version code 22).

## [0.3.18] - 2026-12-20
- Refresh the existing headless motion-listener registration on Supernote plugin lifecycle state 2 (start) and state 3 (background), addressing the stale native NOTE-client binding observed after note handoffs.
- Add explicit lifecycle and listener-refresh diagnostics so the next device log shows whether the listener is rebound before taps are handled.
- Preserve on-demand active-note/page lookup, native NOTE footer parsing for the destination's current last page, and the existing destination-opening intent.
- Preserve the singular `Document/Link2LastOpenPage/` diagnostic folder and versioned `.snplg` output filename.
- Increment plugin version to 0.3.18 (version code 21).


## [0.3.17] - 2026-12-20
- Change NOTE navigation to launch the explicit destination page in a fresh Android task using `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_MULTIPLE_TASK`, to avoid reusing a note-editor task that may restore its previously visited page.
- Keep reading the destination NOTE footer at tap time, so the requested page reflects the latest page directory on disk.
- Preserve diagnostic logging under the singular `Document/Link2LastOpenPage/` folder.
- Preserve versioned package filenames (for example, `Link2LastOpenPage-v0.3.17.snplg`).
- Increment plugin version to 0.3.17 (version code 20).

## [0.3.16] - 2026-12-20
- Save diagnostic logs under the singular `Document/Link2LastOpenPage/` folder on Supernote shared storage.
- Include the plugin version in generated package filenames (for example, `Link2LastOpenPage-v0.3.16.snplg`) so builds do not overwrite earlier versions.
- Increment plugin version to 0.3.16 (version code 19).

## [0.3.15] - 2026-12-15

- Remove the native 500 ms heartbeat and all background SDK context polling.
- Remove the cached source-page snapshot, its page-size lookup, and the 35-second freshness gate that caused taps to be discarded.
- On each recognized tap, retrieve the active NOTE path/page, read outgoing `LINKO_` rectangles directly from that NOTE's footer, and hit-test the tap coordinates directly against those rectangles.
- Continue reading the destination NOTE footer at tap time to calculate its current final page before opening it.
- Add stage diagnostics for tap recognition, source context, NOTE link reads, hit-test, page count, and navigation.
- Increment plugin version to 0.3.15 (version code 18).

**Validation note:** Source-level checks and NOTE fixture parsing are possible here, but the Windows Android build and physical Nomad test have not yet been performed. Direct coordinate matching assumes motion-event pixels align with NOTE `LINKRECT` pixels on the Nomad; this must be confirmed on-device.

## [0.3.14] - 2026-12-14

- Replace SDK page-element link lookup with native parsing of outgoing `LINKO_` records in the Supernote NOTE footer.
- Read `LINKRECT`, `LINKTYPE`, `LINKINOUT`, and Base64-encoded `LINKFILE` metadata directly from the source NOTE.
- Resolve the destination's current page count from validated `PAGE1...PAGEN` footer entries instead of `PluginFileAPI.getNoteTotalPageNum()`.
- Add native diagnostics for NOTE link reads and page-count reads.
- Keep the existing motion listener, page-coordinate scaling, and Android note-opening intent.
- This release has not been tested on a physical Nomad; direct shared-storage access and coordinate mapping still require device verification.

## 0.3.13 — 2026-12-14

- Fix explicit NOTE-page navigation intent flags: retain `ACTION_VIEW`, `file_path`, the 1-based `page` extra, and `FLAG_ACTIVITY_NEW_TASK`, but remove `FLAG_ACTIVITY_CLEAR_TOP`. Community on-device research reports the NEW_TASK-only form as the verified path for honoring an explicit page; CLEAR_TOP was an unsupported addition in this project and may have caused the existing note task to retain its remembered page.
- Correct both Windows and shell build scripts to generate plugin versionCode 16. Previously they overwrote the manually maintained PluginConfig versionCode with the stale value 12 during packaging.
- Add build/version metadata consistency for package.json, package-lock.json, and PluginConfig.json.
- Preserve the v0.3.12 in-plugin folder picker, cached link detection, and live page-count lookup.
- Package all project files directly at the ZIP root.

**Validation note:** Source and archive checks only. The Android build and explicit-page navigation have not been verified on a physical Nomad. If navigation still opens the remembered page, the next required evidence is the v0.3.13 diagnostic log showing `PAGE_COUNT_RESULT`, `NATIVE_OPEN_REQUEST`, and `NATIVE_OPEN_INTENT`.

## 0.3.12 — 2026-12-08

- Replace the flat, recursively scanned destination list with a folder-by-folder NOTE browser.
- Start in `Note/`; open folders to navigate, use Back to move up, and select a `.note` file directly.
- Keep destination selection inside PluginHost; do not launch the Android document picker, which could invalidate the active lasso context.
- Limit filesystem reads to the folder currently displayed instead of scanning up to 500 directories at startup.
- Preserve the existing native NOTE-link creation and dynamic last-page navigation logic.
- Increment plugin version to 0.3.12 (version code 15).
- Package all project files directly at the ZIP root.

**Validation note:** The folder browser changes have not been built with the user's Windows toolchain or tested on a physical Nomad. The SDK's `FileUtils.listFiles()` result shape and directory flags should be verified on-device before treating this as a confirmed working release.

## 0.3.11 — 2026-12-08

- Rework tap handling around a pre-read source-page snapshot: note path, page, page dimensions, display dimensions, and native NOTE-link rectangles are collected before the user taps.
- Replace SDK element/page-metrics reads in the tap callback with a cached rectangle hit-test; only a confirmed cached hit proceeds to destination page-count resolution and navigation. Diagnostic writes are non-blocking on the tap path so storage logging does not delay interception.
- Add a native Android heartbeat that emits context-refresh events while the plugin view is closed, allowing the JavaScript runtime to refresh the active note/page snapshot without relying on JavaScript timers. Use the SDK plugin lifecycle listener to keep the heartbeat active in the background state and stop it on terminal lifecycle states.
- Refresh the source-page snapshot after link creation and on note/page changes; preserve the last good snapshot during transient SDK handoffs, with a bounded freshness limit so short-lived SDK error 118 responses do not disable taps.
- Keep the existing native NOTE-link format and dynamic destination-last-page lookup.
- Pin the SDK dependency range to sn-plugin-lib 0.1.65 (the package lock already resolves 0.1.65).
- Increment plugin version to 0.3.11 (version code 14).
- Package project files directly in the ZIP root, including this changelog.

**Validation note:** This source update has not been built with the user's Windows toolchain or tested on a physical Nomad. The new native heartbeat and cached-tap flow require device validation; this is an architectural candidate, not a confirmed fix.

## 0.3.10 — 2026-12-08

- Fix the tap handler getting stuck before link hit-testing: skip the asynchronous PluginManager permission query from the background motion callback. File-read permission is still requested when the plugin UI opens, and SDK file operations report access failures directly.
- Add explicit diagnostic stages around current-note context, page metrics, and link-element reads, plus 5-second timeouts for SDK operations that may otherwise remain pending indefinitely.
- Preserve v0.3.9 link matching, live destination-page resolution, and Android navigation behavior.
- Increment plugin version to 0.3.10 (version code 13).
- Package project files directly in the ZIP root, without an enclosing Link2LastOpenPage folder.

# Changelog

## 0.3.9 — 2026-12-06

- Add a diagnostic text log at `Documents/Link2LastOpenPage/Link2LastOpenPage-diagnostic.txt` on the Supernote's shared storage, intended to be accessible from a PC over USB/MTP without ADB.
- Record plugin startup, recognized taps, source note/page, link hit-test results, destination page-count request/result/errors, resolved page, native open request, exact Android intent details, and failures with timestamps.
- Keep the v0.3.8 link creation and navigation behavior unchanged; this release adds diagnostics only.
- Increment plugin version to 0.3.9 (version code 12).

## 0.3.8 — 2026-12-06

- Fix navigation to an explicit last page when the Supernote note editor task is already running: launch with ACTION_VIEW and NEW_TASK plus CLEAR_TOP so Android clears/recreates the target activity where its launch mode permits, instead of simply foregrounding a stale editor state.
- Log the exact SDK page-count value and resolved 1-based page before navigation, and log the page/path passed to the native Android intent for diagnosis if firmware behavior differs.
- Keep the existing dynamic page-count lookup at tap time; no page number is stored in the link.
- Increment plugin version to 0.3.8 (version code 11).

## 0.3.7 — 2026-12-05

- Fix a fatal React Native runtime error on plugin launch: `App.tsx` used `PluginCommAPI.getCurrentFilePath()` without importing `PluginCommAPI` from `sn-plugin-lib`.
- Add a defensive try/catch around the current NOTE path lookup so a synchronous native SDK exception is logged rather than crashing the PluginHost view.
- Keep the v0.3.6 lasso handling and destination picker behavior unchanged; this release specifically targets the launch-time interface crash.
- Increment plugin version to 0.3.7 (version code 10).

## 0.3.6 — 2026-12-05

- Remove all `setLassoBoxState(3)` calls; the plugin no longer changes/hides the native lasso UI while preparing the link.
- Before creating a link, call `PluginCommAPI.getLassoRect()` and verify a live lasso rectangle exists.
- If the lasso context is absent, show a clear recovery message and do not call `setLassoStrokeLink()`.
- Check Modify Files permission before the lasso API call and instruct the user to grant it in plugin settings rather than triggering a permission dialog mid-action.
- Call `setLassoStrokeLink()` immediately after the lasso preflight, with no picker or selection mutation between them.
- Increment plugin version to 0.3.6 (version code 9).

# Changelog

## 0.3.5 — 2026-12-05

- Remove the device-wide `FileUtils.getFileList(['note'])` scan, which community on-device research reports can crash the PluginHost view.
- Replace it with a bounded, folder-by-folder scan rooted at `/storage/emulated/0/Note` using `FileUtils.listFiles()`.
- Limit traversal to 500 directories and 12 levels to avoid unbounded scans.
- Preserve the in-plugin destination browser and original live lasso workflow; no synthetic lasso reconstruction is used.
- Increment plugin version to 0.3.5 (version code 8).

## 0.3.4 — 2026-12-05

- Fix TypeScript TS2322 in NOTE-file path collection by explicitly typing the SDK file-list entries, mapped paths, and Set<string>.
- Preserve the v0.3.3 in-plugin NOTE browser approach; no lasso reconstruction or external picker was reintroduced.
- Increment plugin version to 0.3.4 (version code 7).

# Changelog

## 0.3.1 — 2026-12-04

- Preserve the active lasso selection while the destination NOTE file picker is opened, using the SDK's hide-UI/preserve-selection mode.
- Clear the destination NOTE selection only after a link has been created and the current note has been saved successfully. Failed attempts retain the chosen destination for retry.
- Clear the completed lasso selection after successful link creation.
- Replace the placeholder artwork with a clearer document, chain-link, and last-page arrow icon.
- Increment the plugin version from 0.3.0 to 0.3.1 (version code 4).


## 0.3.2

- Capture the active lasso rectangle and selected elements before opening the destination file picker.
- Recreate and verify the lasso selection after the picker returns, before enabling link creation.
- Start a fresh UI session on every lasso-button invocation, clearing any previously selected destination even when PluginHost reuses the React view.
- Clear the captured lasso snapshot and destination after a successful link save.
- Retain the v0.3.1 icon.

## 0.3.3 — 2026-12-04

- Remove the Android `RattaFileSelector` flow, which can invalidate the live user-created lasso selection when the picker activity takes focus.
- Remove the attempted `getLassoRect()` / `getLassoElements()` snapshot and `lassoElements(rect)` reconstruction; the latter created a new rectangular selection rather than restoring the original freeform lasso.
- Replace the external picker with an in-plugin NOTE-file browser backed by the SDK `FileUtils.getFileList(['note'])` API, keeping destination selection inside PluginHost.
- Keep the destination reset after a successful link, as requested; each new lasso operation starts with an empty destination.
- Increment plugin version to 0.3.3 (version code 6).

