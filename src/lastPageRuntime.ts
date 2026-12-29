import {NativeModules} from 'react-native';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {readNoteLinks} from './readNoteLinks';
import {resolveCurrentLastPage} from './lastPageResolver';
import type {MotionEvent, NoteLink} from './types';

const Native = NativeModules.Link2LastOpenPageNative;
const ACTION_DOWN = 0;
const ACTION_UP = 1;
const ACTION_CANCEL = 3;
const TOOL_FINGER = 1;
const TOOL_STYLUS = 2;
const MAX_TAP_MS = 300;
const MAX_MOVE_PX = 25;
const HIT_TEST_DEBOUNCE_MS = 350;
const LAUNCH_DEBOUNCE_MS = 1200;
const SDK_CALL_TIMEOUT_MS = 5000;

type NoteContext = {notePath: string; page: number};

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${SDK_CALL_TIMEOUT_MS} ms`)), SDK_CALL_TIMEOUT_MS);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

const unwrap = (value: any) => value && typeof value === 'object' && 'result' in value ? value.result : value;
let registered = false;
let lifecycleRegistered = false;
let motionRegistrationGeneration = 0;
let down: {x: number; y: number; eventTime: number; tool: number; pointers: number} | null = null;
let busy = false;
let lastHitTestAt = 0;
let lastLaunchAt = 0;

async function diagnostic(message: string): Promise<void> {
  try {
    if (Native?.appendDiagnosticLog) await Native.appendDiagnosticLog(message);
    else console.log('[Link2LastOpenPage] diagnostic bridge unavailable:', message);
  } catch (error: any) {
    console.log('[Link2LastOpenPage] diagnostic write failed:', error?.message ?? String(error));
  }
}

/** Read active note/page only after a real tap; never poll SDK context in the background. */
async function currentContext(): Promise<NoteContext | null> {
  const [pathResult, pageResult] = await withTimeout(Promise.all([
    PluginCommAPI.getCurrentFilePath(),
    PluginCommAPI.getCurrentPageNum(),
  ]), 'getCurrentNoteContext');
  const notePath = unwrap(pathResult);
  const page = Number(unwrap(pageResult));
  if (typeof notePath !== 'string' || !/\.note$/i.test(notePath) || !Number.isInteger(page) || page < 1) return null;
  return {notePath, page};
}

function normalize(event: MotionEvent) {
  const pointer = event.pointers?.[event.actionIndex ?? 0] ?? event.pointers?.[0];
  return {
    action: typeof event.action === 'number' ? event.action & 0xff : -1,
    eventTime: Number.isFinite(event.eventTime) ? Number(event.eventTime) : Date.now(),
    pointerCount: Number.isFinite(event.pointerCount) ? Number(event.pointerCount) : (event.pointers?.length ?? 1),
    toolType: Number.isFinite(event.toolType) ? Number(event.toolType) : Number(pointer?.toolType ?? 0),
    x: Number.isFinite(event.x) ? Number(event.x) : Number(pointer?.x),
    y: Number.isFinite(event.y) ? Number(event.y) : Number(pointer?.y),
  };
}

function linkAt(links: NoteLink[], x: number, y: number): NoteLink | undefined {
  return links.find(link => x >= link.left && x <= link.right && y >= link.top && y <= link.bottom);
}

/**
 * Resolve everything on demand from the tap callback. Motion coordinates and
 * LINKRECT are both in Nomad display/page pixels (1404 x 1872 on this device);
 * no page-size SDK request is made during the app handoff.
 */
async function onTap(x: number, y: number) {
  const now = Date.now();
  if (busy || now - lastHitTestAt < HIT_TEST_DEBOUNCE_MS || now - lastLaunchAt < LAUNCH_DEBOUNCE_MS) return;
  lastHitTestAt = now;
  busy = true;
  try {
    void diagnostic(`TAP_HANDLER_START x=${x} y=${y}`);
    const ctx = await currentContext();
    if (!ctx) {
      void diagnostic('TAP_IGNORED reason=NO_ACTIVE_NOTE_CONTEXT');
      return;
    }
    void diagnostic(`SOURCE_CONTEXT note=${ctx.notePath} page=${ctx.page}`);

    const links = await readNoteLinks(ctx.notePath, ctx.page);
    void diagnostic(`LINKS_READ note=${ctx.notePath} page=${ctx.page} count=${links.length}`);
    const match = linkAt(links, x, y);
    if (!match) {
      void diagnostic(`NO_LINK_MATCH note=${ctx.notePath} page=${ctx.page} x=${x} y=${y} links=${links.length}`);
      return;
    }

    void diagnostic(`LINK_MATCH note=${ctx.notePath} page=${ctx.page} target=${match.targetPath} x=${x} y=${y} rect=${match.left},${match.top},${match.right},${match.bottom}`);
    // Read the destination NOTE footer now, so pages added since link creation are included.
    const lastPage = await resolveCurrentLastPage(match.targetPath);
    void diagnostic(`NATIVE_OPEN_REQUEST target=${match.targetPath} requestedPage=${lastPage}`);
    await Native.openNoteAtPage(match.targetPath, lastPage);
    lastLaunchAt = Date.now();
    await new Promise<void>(resolve => setTimeout(resolve, 180));
    PluginManager.closePluginView();
  } catch (error: any) {
    void diagnostic(`TAP_HANDLER_ERROR name=${error?.name ?? 'Error'} message=${error?.message ?? String(error)}`);
  } finally {
    busy = false;
  }
}

function handleMotion(raw: MotionEvent) {
  const event = normalize(raw);
  if (!Number.isFinite(event.x) || !Number.isFinite(event.y)) return;
  if (event.action === ACTION_DOWN) {
    down = {x: event.x, y: event.y, eventTime: event.eventTime, tool: event.toolType, pointers: event.pointerCount};
    return;
  }
  if (event.action === ACTION_CANCEL) { down = null; return; }
  if (event.action !== ACTION_UP || !down) return;
  const start = down;
  down = null;
  const duration = event.eventTime - start.eventTime;
  const movement = Math.hypot(event.x - start.x, event.y - start.y);
  const allowedTool = start.tool === TOOL_FINGER || start.tool === TOOL_STYLUS;
  if (!allowedTool || start.tool !== event.toolType || start.pointers !== 1 || event.pointerCount !== 1 ||
      duration < 0 || duration > MAX_TAP_MS || movement > MAX_MOVE_PX) return;
  void diagnostic(`TAP_DETECTED x=${event.x} y=${event.y} durationMs=${duration} movementPx=${movement} toolType=${event.toolType} pointerCount=${event.pointerCount}`);
  void onTap(event.x, event.y);
}

/**
 * Rebind the same SDK motion-listener slot to the currently active NOTE client.
 * On SDK 0.1.65 the JS subscription can survive a NOTE/DOC handoff while its
 * native registration remains attached to the previous client. Re-registering
 * the same slot (registerType 0) refreshes that native binding without
 * replacing the JS callback or crossing a zero-listener boundary.
 */
function refreshMotionListener(reason: string): void {
  try {
    PluginManager.registerMotionListener(0, {onMsg: handleMotion});
    registered = true;
    motionRegistrationGeneration += 1;
    down = null;
    void diagnostic(`MOTION_LISTENER_REFRESHED reason=${reason} generation=${motionRegistrationGeneration} registerType=0`);
  } catch (error: any) {
    void diagnostic(`MOTION_LISTENER_REFRESH_FAILED reason=${reason} message=${error?.message ?? String(error)}`);
  }
}

/**
 * Keep the headless tap listener attached across NOTE/DOC client handoffs.
 * SDK 0.1.65 lifecycle state 3 is the normal plugin-view background transition;
 * state 2 is foreground/start. Refresh the same listener slot on both edges.
 */
export function startLastPageRuntime(): void {
  if (!registered) {
    refreshMotionListener('runtime-start');
  }
  if (lifecycleRegistered) return;
  try {
    PluginManager.registerPluginLifeListener({
      onMsg: (message: any) => {
        const state = Number(message?.state);
        void diagnostic(`PLUGIN_LIFECYCLE state=${state}`);
        if (state === 2 || state === 3) {
          refreshMotionListener(state === 2 ? 'lifecycle-start' : 'lifecycle-background');
        }
      },
    });
    lifecycleRegistered = true;
    void diagnostic('PLUGIN_LIFECYCLE_LISTENER_REGISTERED api=registerPluginLifeListener');
  } catch (error: any) {
    void diagnostic(`PLUGIN_LIFECYCLE_LISTENER_FAILED message=${error?.message ?? String(error)}`);
  }
  void diagnostic('PLUGIN_RUNTIME_STARTED motionListener=registered onDemandContext=true heartbeat=false cachedSnapshot=false lifecycleRefresh=true');
}
