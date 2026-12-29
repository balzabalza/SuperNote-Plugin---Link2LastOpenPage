import {NativeModules} from 'react-native';
import type {NoteLink} from './types';

const Native = NativeModules.Link2LastOpenPageNative;

/**
 * Read outgoing file links from the NOTE footer directory. Supernote stores
 * LINKO records separately from page elements, so getElements() is not used.
 */
export async function readNoteLinks(notePath: string, page: number): Promise<NoteLink[]> {
  if (!notePath || !/\.note$/i.test(notePath)) {
    throw new Error('The source is not a Supernote NOTE file.');
  }
  if (!Number.isInteger(page) || page < 1) {
    throw new Error('The source page number is invalid.');
  }
  if (typeof Native?.readNoteLinks !== 'function') {
    throw new Error('The native NOTE metadata reader is unavailable.');
  }
  const result = await Native.readNoteLinks(notePath, page);
  if (!Array.isArray(result)) {
    throw new Error('The native NOTE metadata reader returned an invalid link list.');
  }
  return result as NoteLink[];
}
