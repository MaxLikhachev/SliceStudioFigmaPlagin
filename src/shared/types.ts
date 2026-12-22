export type ExportScale = 1 | 2;
export type OutputMode = 'figma' | 'zip';

export interface SelectedNode {
  id: string;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface SourceImage extends SelectedNode {
  bytes: Uint8Array;
}

export interface CropSlice {
  name: string;
  suffix: string;
  x: number;
  y: number;
  width: number;
  height: number;
  bytes: Uint8Array;
}

export interface SliceResult {
  sourceId: string;
  sourceName: string;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  exportScale: ExportScale;
  slices: CropSlice[];
}

export interface PersistedSettings {
  verticalGuides: Array<{ id: string; position: number }>;
  horizontalGuides: Array<{ id: string; position: number }>;
  regions: Array<{
    id: string;
    top: string;
    bottom: string;
    left: string;
    right: string;
    suffix: string;
  }>;
  exportScale: ExportScale;
  outputMode: OutputMode;
  zipFolder: string;
}

export type UiToPluginMessage =
  | { type: 'get-selection' }
  | { type: 'request-export'; id: string; scale: ExportScale }
  | { type: 'save-settings'; settings: PersistedSettings }
  | { type: 'create-slices'; result: SliceResult };

export type PluginToUiMessage =
  | { type: 'selection'; nodes: SelectedNode[] }
  | { type: 'source-image'; node: SelectedNode; bytes: Uint8Array; scale: ExportScale; requestId?: string }
  | { type: 'settings'; settings: PersistedSettings | null; storageAvailable: boolean }
  | { type: 'created'; count: number }
  | { type: 'error'; message: string; requestId?: string };
