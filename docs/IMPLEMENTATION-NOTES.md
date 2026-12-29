# Implementation notes

- `index.js` initializes the Supernote SDK, registers a single NOTE lasso button, and starts the headless motion listener.
- `App.tsx` presents an in-plugin NOTE-file browser using `FileUtils.getFileList()` and invokes `createNativeNoteLink` on the active user-created lasso selection. It deliberately avoids launching `RattaFileSelector`, and never reconstructs the lasso with `lassoElements(rect)`.
- `src/readNoteLinks.ts` calls the native NOTE-footer parser. The parser follows `LINKO_` directory entries, validates the referenced metadata blocks, and extracts file-link rectangles and Base64-encoded destinations. It does not depend on `PluginFileAPI.getElements()`.
- `src/lastPageRuntime.ts` recognizes short finger/stylus taps, hit-tests the link rectangle, and delegates navigation.
- `src/lastPageResolver.ts` obtains the destination page count from validated `PAGE1...PAGEN` footer entries at tap time; it does not depend on `PluginFileAPI.getNoteTotalPageNum()`.
- `Link2LastOpenPageModule.kt` supplies display metrics, parses X2 NOTE footer/page/link metadata directly from shared-storage files, and opens the note editor at a 1-based page.
- `Link2LastOpenPagePackage.kt` is manually registered in `MainApplication.kt`, allowing the template build script to package the native module.

The Android intent component and extras are based on community empirical findings, not a public SDK navigation method. The runtime is a first integrated build candidate, not a hardware-validated release.


## Native NOTE footer reader (v0.3.14)

The reader validates the final `tail` marker, the little-endian footer pointer and footer length, contiguous `PAGE<n>` directory entries, and outgoing `LINKO_` records for the requested source page. Each link metadata block is checked for bounds before `LINKTYPE`, `LINKINOUT`, `LINKRECT`, and Base64 `LINKFILE` are read. This implementation was checked against the supplied Nomad `Test1.note` (7 pages) and `Test2.note` (one outgoing file link to Test1.note). Direct Android shared-storage access and on-device coordinate mapping have not yet been validated on hardware.
