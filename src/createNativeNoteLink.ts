import {PluginCommAPI, PluginNoteAPI, PluginManager} from 'sn-plugin-lib';

function unwrap(value: any): any {
  if (value && typeof value === 'object' && 'success' in value) {
    if (value.success === false) throw new Error(value.error?.message || 'Supernote could not read the lasso selection.');
    return value.result;
  }
  return value && typeof value === 'object' && 'result' in value ? value.result : value;
}

function isUsableLassoRect(value: any): boolean {
  if (!value || typeof value !== 'object') return false;
  const {left, top, right, bottom} = value;
  return [left, top, right, bottom].every(v => typeof v === 'number' && Number.isFinite(v)) &&
    right > left && bottom > top;
}

/** Create a NOTE-file link only while Supernote still exposes the user's live lasso action. */
export async function createNativeNoteLink(targetPath: string): Promise<void> {
  if (!targetPath || !/\.note$/i.test(targetPath)) {
    throw new Error('Choose a Supernote NOTE file.');
  }

  // Do not trigger a permission prompt between lassoing and the native link call.
  // The user must grant Modify Files in Settings > Apps > Plugins beforehand.
  const manager = PluginManager as any;
  if (typeof manager.hasPermission === 'function') {
    const permission = Number(await manager.hasPermission('plugin.permission.FILE:WRITE'));
    if (permission <= 0) {
      throw new Error('Modify Files permission is not granted. Open Settings > Apps > Plugins > Link2LastOpenPage > Permissions and allow Modify Files, then lasso the object again.');
    }
  }

  // This is a read-only preflight. If it fails, do not call setLassoStrokeLink.
  const rect = unwrap(await PluginCommAPI.getLassoRect());
  if (!isUsableLassoRect(rect)) {
    throw new Error('Supernote no longer has an active lasso selection. Close Link2LastOpenPage, lasso the object again, and reopen the plugin.');
  }

  // Keep this call immediately after the lasso check: no picker, permission
  // dialog, selection mutation, or other awaited work may intervene.
  const response: any = await PluginNoteAPI.setLassoStrokeLink({
    destPath: targetPath,
    destPage: 1,
    style: 0,
    linkType: 1,
  });

  const result = unwrap(response);
  if (response?.success === false || result === -1) {
    throw new Error(response?.error?.message || 'Supernote could not create the NOTE link.');
  }

  await PluginNoteAPI.saveCurrentNote();
}
