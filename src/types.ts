export type NoteLink = {
  notePath: string;
  page: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  targetPath: string;
};

export type MotionEvent = {
  action?: number;
  eventTime?: number;
  pointerCount?: number;
  toolType?: number;
  x?: number;
  y?: number;
  pointers?: Array<{x?: number; y?: number; toolType?: number}>;
  actionIndex?: number;
};
