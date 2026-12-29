import {PluginManager} from 'sn-plugin-lib';

const FILE_READ = 'plugin.permission.FILE:READ';
const FILE_WRITE = 'plugin.permission.FILE:WRITE';

type PermissionManager = {
  hasPermission?: (permission: string) => Promise<number | string>;
  requestPermission?: (permission: string, description: string) => Promise<number | string>;
};

/** Request only the shared-storage permissions this plugin actually needs. */
export async function ensurePermission(
  permission: typeof FILE_READ | typeof FILE_WRITE,
  description: string,
): Promise<boolean> {
  const manager = PluginManager as unknown as PermissionManager;
  // Older firmware without the permission API uses the legacy SDK access model.
  if (typeof manager.hasPermission !== 'function' ||
      typeof manager.requestPermission !== 'function') return true;

  const existing = Number(await manager.hasPermission(permission));
  if (existing > 0) return true;
  const requested = Number(await manager.requestPermission(permission, description));
  return requested > 0;
}

export const ensureFileReadPermission = () =>
  ensurePermission(FILE_READ, 'Allow Link2LastOpenPage to read NOTE pages and destination page counts.');

export async function hasFileReadPermission(): Promise<boolean> {
  const manager = PluginManager as unknown as PermissionManager;
  if (typeof manager.hasPermission !== 'function') return true;
  return Number(await manager.hasPermission(FILE_READ)) > 0;
}

export const ensureFileWritePermission = () =>
  ensurePermission(FILE_WRITE, 'Allow Link2LastOpenPage to create a link on the selected NOTE content.');
