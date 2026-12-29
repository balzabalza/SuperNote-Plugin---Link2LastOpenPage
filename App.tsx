/**
 * Link2LastOpenPage — attach a NOTE-file link to the active user lasso selection.
 * The destination browser is rendered inside PluginHost so no external file
 * picker activity can destroy the live lasso context.
 */
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  DeviceEventEmitter,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  FileUtils,
  NativeUIUtils,
  PluginCommAPI,
  PluginManager,
} from 'sn-plugin-lib';
import {createNativeNoteLink} from './src/createNativeNoteLink';
import {ensureFileReadPermission} from './src/permissions';

const unwrap = (value: any): any => {
  if (value && typeof value === 'object' && 'success' in value) {
    if (value.success === false) {
      throw new Error(value.error?.message || 'Supernote SDK request failed.');
    }
    return value.result;
  }
  return value && typeof value === 'object' && 'result' in value
    ? value.result
    : value;
};

function pathFromEntry(entry: any): string {
  if (typeof entry === 'string') return entry;
  if (!entry || typeof entry !== 'object') return '';
  const candidate = entry.path || entry.filePath || entry.file_path ||
    entry.absolutePath || entry.absolute_path || entry.uri;
  return typeof candidate === 'string' ? candidate : '';
}

type BrowserEntry = { path: string; name: string; isDirectory: boolean };

function collectFolderEntries(value: any, parentPath: string): BrowserEntry[] {
  const unwrapped = unwrap(value);
  const source: any[] = Array.isArray(unwrapped)
    ? unwrapped
    : Array.isArray(unwrapped?.files)
      ? unwrapped.files
      : Array.isArray(unwrapped?.list)
        ? unwrapped.list
        : Array.isArray(unwrapped?.data)
          ? unwrapped.data
          : [];
  const entries: BrowserEntry[] = [];
  const parent = parentPath.replace(/\\/g, '/').replace(/\/$/, '');

  for (const entry of source) {
    if (!entry) continue;
    const rawPath = pathFromEntry(entry);
    const rawName = typeof entry === 'string'
      ? entry
      : typeof entry.name === 'string' ? entry.name : '';
    const candidate = rawPath || rawName;
    if (!candidate) continue;

    const normalized = candidate.replace(/\\/g, '/');
    const path = normalized.startsWith('/') ? normalized : `${parent}/${normalized}`;
    const isDirectory = typeof entry === 'object' && (
      entry.isDirectory === true || entry.isDir === true ||
      entry.is_directory === true || entry.directory === true ||
      /dir|folder/.test(String(entry.type || entry.fileType || entry.mimeType || '').toLowerCase())
    );
    const isNote = /\.note$/i.test(path);
    const basename = normalized.substring(normalized.lastIndexOf('/') + 1);
    const looksLikeDirectory = !isNote && !/\.[^./]+$/.test(basename);
    const directory = isDirectory || looksLikeDirectory;
    if (!directory && !isNote) continue;
    entries.push({path, name: displayName(path), isDirectory: directory});
  }

  const unique = new Map<string, BrowserEntry>();
  for (const entry of entries) unique.set(entry.path, entry);
  return Array.from(unique.values()).sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function displayName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  return normalized.substring(normalized.lastIndexOf('/') + 1) || path;
}

function App(): React.JSX.Element {
  const [targetPath, setTargetPath] = useState('');
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<BrowserEntry[]>([]);
  const [currentFolder, setCurrentFolder] = useState('/storage/emulated/0/Note');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [message, setMessage] = useState(
    'Choose a destination NOTE. The lasso selection will remain active while you choose it.',
  );

  const loadFolder = useCallback(async (folderPath: string) => {
    setLoadingFiles(true);
    try {
      // Read only the folder currently being browsed. This avoids a device-wide
      // scan and avoids recursively walking large Note libraries on every open.
      const response = await (FileUtils as any).listFiles(folderPath);
      const nextEntries = collectFolderEntries(response, folderPath);
      setCurrentFolder(folderPath);
      setEntries(nextEntries);
      setMessage(nextEntries.length
        ? 'Choose a folder to browse it, or select a NOTE file as the destination.'
        : 'This folder contains no NOTE files or subfolders.');
    } catch (error: any) {
      setMessage(error?.message || 'Could not read this folder. Check file-read permission and try again.');
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  const loadNotes = useCallback(() => loadFolder('/storage/emulated/0/Note'), [loadFolder]);

  const goToParentFolder = useCallback(() => {
    const normalized = currentFolder.replace(/\\/g, '/').replace(/\/$/, '');
    const root = '/storage/emulated/0/Note';
    if (normalized === root) return;
    const parent = normalized.substring(0, normalized.lastIndexOf('/')) || root;
    void loadFolder(parent.length < root.length ? root : parent);
  }, [currentFolder, loadFolder]);

  useEffect(() => {
    let active = true;

    // Do not alter the native lasso state here. The link API requires the
    // original lasso action to remain active until setLassoStrokeLink runs.

    ensureFileReadPermission()
      .then(granted => {
        if (active && !granted) {
          setMessage('File reading permission is required. Allow it in the Supernote permission prompt.');
        } else if (active) {
          void loadNotes();
        }
      })
      .catch(error => {
        if (active) setMessage(error?.message || 'Could not request file-reading permission.');
      });

    // Read the current NOTE path defensively. Keep the API call inside try/catch:
    // a synchronous native-module failure must never tear down the PluginHost UI.
    try {
      Promise.resolve(PluginCommAPI.getCurrentFilePath())
        .then(value => {
          if (active) setCurrentPath(String(unwrap(value) || ''));
        })
        .catch(error => {
          console.warn('[Link2LastOpenPage] Could not read current NOTE path:', error);
        });
    } catch (error) {
      console.warn('[Link2LastOpenPage] getCurrentFilePath is unavailable:', error);
    }

    const openSubscription = DeviceEventEmitter.addListener('Link2LastOpenPage:open', () => {
      // A fresh lasso-toolbar invocation starts with no destination selected.
      setTargetPath('');
      setFilter('');
      setMessage('Choose a destination NOTE. The original lasso is not modified by this plugin.');
      void loadNotes();
    });

    return () => {
      active = false;
      openSubscription.remove();
    };
  }, [loadNotes]);

  const filteredEntries = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase();
    return entries.filter(entry => entry.isDirectory || entry.path !== currentPath)
      .filter(entry => !query || entry.path.toLocaleLowerCase().includes(query));
  }, [currentPath, entries, filter]);

  const chooseTarget = useCallback((path: string) => {
    if (!/\.note$/i.test(path)) return;
    if (path === currentPath) {
      setMessage('Choose a different NOTE from the one currently open.');
      return;
    }
    setTargetPath(path);
    setMessage('Destination selected. Create the link to use the current lasso selection.');
  }, [currentPath]);

  const createLink = useCallback(async () => {
    if (!targetPath) {
      setMessage('Choose a destination NOTE file first.');
      return;
    }
    try {
      setBusy(true);
      // setLassoStrokeLink consumes the live lasso context. No synthetic lasso
      // is created, so the link is attached to the user's original selection.
      await createNativeNoteLink(targetPath);
      // The runtime reads the active NOTE footer on demand after the next tap;
      // no cached link snapshot needs refreshing here.
      setTargetPath('');
      setFilter('');
      setMessage('Link2LastOpenPage link created and the current note saved.');
      PluginManager.closePluginView();
    } catch (error: any) {
      const detail = error?.message || 'Could not create the link.';
      setMessage(detail);
      try {
        await NativeUIUtils.showErrorTipDialog?.(detail);
      } catch {}
    } finally {
      setBusy(false);
    }
  }, [targetPath]);

  const breadcrumb = currentFolder.replace(/\\/g, '/').split('/').filter(Boolean).slice(-3).join('  ›  ');

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          disabled={busy || loadingFiles || currentFolder === '/storage/emulated/0/Note'}
          onPress={goToParentFolder}
          style={styles.backButton}>
          <Text style={styles.backGlyph}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Files</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy || loadingFiles}
          onPress={() => loadFolder(currentFolder)}
          style={styles.toolbarButton}>
          <Text style={styles.toolbarGlyph}>↻</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy || loadingFiles}
          onPress={loadNotes}
          style={styles.toolbarButton}>
          <Text style={styles.toolbarGlyph}>⌂</Text>
        </Pressable>
      </View>

      <View style={styles.breadcrumbRow}>
        <Text numberOfLines={1} style={styles.breadcrumb}>
          Note  ›  {breadcrumb || 'Note'}
        </Text>
        <Text style={styles.folderCaption}>{entries.length} items</Text>
      </View>

      <View style={styles.searchRow}>
        <Text style={styles.searchGlyph}>⌕</Text>
        <TextInput
          value={filter}
          onChangeText={setFilter}
          placeholder="Search files and folders"
          placeholderTextColor="#777777"
          style={styles.search}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {filter.length > 0 ? (
          <Pressable onPress={() => setFilter('')} style={styles.clearSearch}>
            <Text style={styles.clearSearchText}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
        {loadingFiles ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#333333" />
            <Text style={styles.loadingText}>Reading folder…</Text>
          </View>
        ) : null}
        {!loadingFiles && filteredEntries.length === 0 ? (
          <Text style={styles.empty}>No matching NOTE files or folders.</Text>
        ) : null}
        {filteredEntries.map(entry => (
          <Pressable
            key={entry.path}
            disabled={busy || loadingFiles}
            onPress={() => entry.isDirectory ? void loadFolder(entry.path) : chooseTarget(entry.path)}
            style={[
              styles.fileRow,
              !entry.isDirectory && targetPath === entry.path && styles.fileRowSelected,
            ]}>
            <Text style={styles.fileIcon}>{entry.isDirectory ? '▱' : '▤'}</Text>
            <View style={styles.fileDetails}>
              <Text numberOfLines={1} style={styles.fileName}>{entry.name}</Text>
              <Text style={styles.fileMeta}>{entry.isDirectory ? 'Folder' : 'Supernote note'}</Text>
            </View>
            <Text style={styles.rowAffordance}>
              {!entry.isDirectory && targetPath === entry.path ? '✓' : '›'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.bottomPanel}>
        <View style={styles.selectionHeader}>
          <Text style={styles.selectionLabel}>DESTINATION</Text>
          <Text style={styles.selectionValue} numberOfLines={1}>
            {targetPath ? displayName(targetPath) : 'No note selected'}
          </Text>
        </View>
        <Text style={styles.status}>{message}</Text>
        <Pressable
          disabled={busy || !targetPath}
          style={[styles.button, (!targetPath || busy) && styles.disabled]}
          onPress={createLink}>
          {busy ? <ActivityIndicator color="#ffffff" /> : null}
          <Text style={styles.buttonText}>Create link</Text>
        </Pressable>
        <Pressable disabled={busy} style={styles.cancel} onPress={() => PluginManager.closePluginView()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#eeeeeb'},
  topBar: {
    minHeight: 58, paddingHorizontal: 15, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#e5e5e1', borderBottomWidth: 1, borderBottomColor: '#555555',
  },
  backButton: {width: 42, height: 44, justifyContent: 'center', alignItems: 'flex-start'},
  backGlyph: {fontSize: 34, color: '#252525', lineHeight: 38},
  title: {flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', color: '#292929'},
  toolbarButton: {width: 42, height: 44, alignItems: 'center', justifyContent: 'center'},
  toolbarGlyph: {fontSize: 27, color: '#292929'},
  breadcrumbRow: {
    minHeight: 52, paddingHorizontal: 19, paddingVertical: 9,
    justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: '#777777',
  },
  breadcrumb: {fontSize: 14, color: '#444444', fontWeight: '500'},
  folderCaption: {fontSize: 10, color: '#777777', marginTop: 3},
  searchRow: {
    minHeight: 43, marginHorizontal: 14, marginTop: 10, marginBottom: 3,
    paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#a2a29e', backgroundColor: '#f4f4f1',
  },
  searchGlyph: {fontSize: 23, color: '#444444', marginRight: 7},
  search: {flex: 1, paddingVertical: 7, color: '#222222', fontSize: 13},
  clearSearch: {paddingHorizontal: 8, paddingVertical: 3},
  clearSearchText: {fontSize: 22, color: '#444444'},
  listContent: {paddingHorizontal: 13, paddingBottom: 12},
  loading: {padding: 22, alignItems: 'center', gap: 8},
  loadingText: {fontSize: 12, color: '#555555'},
  empty: {fontSize: 13, color: '#555555', padding: 18},
  fileRow: {
    minHeight: 67, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 7, paddingVertical: 9,
    borderBottomWidth: 1, borderBottomColor: '#a5a5a1',
  },
  fileRowSelected: {backgroundColor: '#d8d8d3', borderLeftWidth: 3, borderLeftColor: '#333333'},
  fileIcon: {width: 48, textAlign: 'center', fontSize: 29, color: '#454545'},
  fileDetails: {flex: 1, paddingRight: 8},
  fileName: {fontSize: 15, fontWeight: '700', color: '#303030'},
  fileMeta: {fontSize: 11, color: '#666666', marginTop: 3},
  rowAffordance: {fontSize: 25, color: '#555555', paddingHorizontal: 8},
  bottomPanel: {
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8,
    backgroundColor: '#e5e5e1', borderTopWidth: 1, borderTopColor: '#666666',
  },
  selectionHeader: {flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 5},
  selectionLabel: {fontSize: 9, fontWeight: '700', color: '#666666', letterSpacing: 0.7},
  selectionValue: {flex: 1, fontSize: 12, fontWeight: '600', color: '#303030'},
  status: {fontSize: 10, color: '#555555', lineHeight: 14, marginBottom: 7},
  button: {
    minHeight: 42, backgroundColor: '#343434', paddingHorizontal: 14,
    flexDirection: 'row', gap: 8, borderRadius: 2, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: {color: '#ffffff', fontSize: 13, fontWeight: '700'},
  disabled: {opacity: 0.35},
  cancel: {paddingVertical: 8, alignItems: 'center'},
  cancelText: {fontSize: 12, color: '#333333'},
});


export default App;
