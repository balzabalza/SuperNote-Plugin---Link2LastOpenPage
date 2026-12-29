import {NativeModules} from 'react-native';

const Native = NativeModules.Link2LastOpenPageNative;

async function diagnostic(message: string) {
  try { await Native?.appendDiagnosticLog?.(message); }
  catch (error: any) { console.log('[Link2LastOpenPage] diagnostic write failed:', error?.message ?? String(error)); }
}

/** Resolve the destination NOTE's live final page from its on-disk footer. */
export async function resolveCurrentLastPage(targetPath: string): Promise<number> {
  if (!targetPath || !/\.note$/i.test(targetPath)) {
    throw new Error('The destination is not a Supernote NOTE file.');
  }
  if (typeof Native?.getNotePageCount !== 'function') {
    throw new Error('The native NOTE page-count reader is unavailable.');
  }
  void diagnostic(`PAGE_COUNT_REQUEST source=native-footer target=${targetPath}`);
  let total: number;
  try {
    total = Number(await Native.getNotePageCount(targetPath));
  } catch (error: any) {
    void diagnostic(`PAGE_COUNT_ERROR source=native-footer target=${targetPath} message=${error?.message ?? String(error)}`);
    throw error;
  }
  void diagnostic(`PAGE_COUNT_RESULT source=native-footer target=${targetPath} count=${total}`);
  if (!Number.isInteger(total) || total < 1) {
    throw new Error(`Invalid page count for ${targetPath}.`);
  }
  return total;
}
