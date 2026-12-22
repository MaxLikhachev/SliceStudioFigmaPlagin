import type { OutputMode, PersistedSettings } from '../../../shared/types';

export interface Guide {
  id: string;
  position: number;
}

export interface CropRegion {
  id: string;
  top: string;
  bottom: string;
  left: string;
  right: string;
  suffix: string;
}

const generateId = (): string =>
  Math.random().toString(36).substring(2, 10) + Date.now().toString(36);

const initialRegion = (): CropRegion => ({
  id: generateId(),
  top: 'top',
  bottom: 'bottom',
  left: 'left',
  right: 'right',
  suffix: '_part1'
});

export const editor = $state({
  verticalGuides: [] as Guide[],
  horizontalGuides: [] as Guide[],
  regions: [initialRegion()],
  exportScale: 1 as 1 | 2,
  outputMode: 'figma' as OutputMode,
  zipFolder: 'outputs',
  settingsLoaded: false,
  settingsDirty: false
});

export function resolveBoundary(key: string, axis: 'x' | 'y', width: number, height: number): number {
  if (key === 'left' || key === 'top') return 0;
  if (key === 'right') return width;
  if (key === 'bottom') return height;
  const guides = axis === 'x' ? editor.verticalGuides : editor.horizontalGuides;
  return guides.find((guide) => guide.id === key)?.position ?? 0;
}

export function regionBounds(region: CropRegion, width: number, height: number) {
  const left = resolveBoundary(region.left, 'x', width, height);
  const right = resolveBoundary(region.right, 'x', width, height);
  const top = resolveBoundary(region.top, 'y', width, height);
  const bottom = resolveBoundary(region.bottom, 'y', width, height);
  return { left, right, top, bottom, valid: left < right && top < bottom };
}

export function settingsSnapshot(): PersistedSettings {
  return {
    verticalGuides: editor.verticalGuides.map((guide) => ({ ...guide })),
    horizontalGuides: editor.horizontalGuides.map((guide) => ({ ...guide })),
    regions: editor.regions.map((region) => ({ ...region })),
    exportScale: editor.exportScale,
    outputMode: editor.outputMode,
    zipFolder: editor.zipFolder
  };
}

export function restoreSettings(settings: PersistedSettings | null): void {
  if (settings) {
    editor.verticalGuides = settings.verticalGuides ?? [];
    editor.horizontalGuides = settings.horizontalGuides ?? [];
    editor.regions = settings.regions?.length ? settings.regions : [initialRegion()];
    editor.exportScale = settings.exportScale === 2 ? 2 : 1;
    editor.outputMode = settings.outputMode === 'zip' ? 'zip' : 'figma';
    editor.zipFolder = settings.zipFolder || 'outputs';
  }
  editor.settingsDirty = false;
  editor.settingsLoaded = true;
}

export function markSettingsChanged(): void {
  if (editor.settingsLoaded) editor.settingsDirty = true;
}

export function resetSettings(): void {
  editor.verticalGuides = [];
  editor.horizontalGuides = [];
  editor.regions = [initialRegion()];
  editor.exportScale = 1;
  editor.outputMode = 'figma';
  editor.zipFolder = 'outputs';
  markSettingsChanged();
}

export function addGuide(axis: 'x' | 'y', position: number): void {
  const guides = axis === 'x' ? editor.verticalGuides : editor.horizontalGuides;
  guides.push({ id: generateId(), position: Math.round(position) });
  markSettingsChanged();
}

export function addRegion(): void {
  editor.regions.push({
    ...initialRegion(),
    suffix: `_part${editor.regions.length + 1}`
  });
  markSettingsChanged();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseGuides(value: unknown, key: string): Guide[] {
  if (!Array.isArray(value)) throw new Error(`Поле «${key}» должно быть массивом.`);
  const guides = value.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id.length === 0 ||
      typeof entry.position !== 'number' || !Number.isFinite(entry.position)) {
      throw new Error(`Некорректная направляющая в поле «${key}», элемент ${index + 1}.`);
    }
    return { id: entry.id, position: entry.position };
  });
  if (new Set(guides.map((guide) => guide.id)).size !== guides.length) {
    throw new Error(`Поле «${key}» содержит повторяющиеся ID.`);
  }
  return guides;
}

export function parsePersistedSettings(json: string): PersistedSettings {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }
  if (!isRecord(value)) throw new Error('Настройки должны быть JSON-объектом.');

  const verticalGuides = parseGuides(value.verticalGuides, 'verticalGuides');
  const horizontalGuides = parseGuides(value.horizontalGuides, 'horizontalGuides');
  if (!Array.isArray(value.regions)) throw new Error('Поле «regions» должно быть массивом.');

  const verticalIds = new Set(verticalGuides.map((guide) => guide.id));
  const horizontalIds = new Set(horizontalGuides.map((guide) => guide.id));
  const regions = value.regions.map((entry, index): CropRegion => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id.length === 0 ||
      typeof entry.top !== 'string' || typeof entry.bottom !== 'string' ||
      typeof entry.left !== 'string' || typeof entry.right !== 'string' ||
      typeof entry.suffix !== 'string') {
      throw new Error(`Некорректная область обрезки, элемент ${index + 1}.`);
    }
    if (!(entry.top === 'top' || horizontalIds.has(entry.top)) ||
      !(entry.bottom === 'bottom' || horizontalIds.has(entry.bottom)) ||
      !(entry.left === 'left' || verticalIds.has(entry.left)) ||
      !(entry.right === 'right' || verticalIds.has(entry.right))) {
      throw new Error(`Область обрезки ${index + 1} ссылается на отсутствующую направляющую.`);
    }
    return {
      id: entry.id,
      top: entry.top,
      bottom: entry.bottom,
      left: entry.left,
      right: entry.right,
      suffix: entry.suffix
    };
  });
  if (new Set(regions.map((region) => region.id)).size !== regions.length) {
    throw new Error('Области обрезки содержат повторяющиеся ID.');
  }
  if (value.exportScale !== 1 && value.exportScale !== 2) {
    throw new Error('Масштаб экспорта должен быть 1 или 2.');
  }
  if (value.outputMode !== 'figma' && value.outputMode !== 'zip') {
    throw new Error('Неизвестный режим вывода.');
  }
  if (typeof value.zipFolder !== 'string') throw new Error('Имя папки ZIP должно быть строкой.');

  return {
    verticalGuides,
    horizontalGuides,
    regions,
    exportScale: value.exportScale,
    outputMode: value.outputMode,
    zipFolder: value.zipFolder
  };
}

export function mergePersistedSettings(
  current: PersistedSettings,
  imported: PersistedSettings
): PersistedSettings {
  const usedIds = new Set([
    ...current.verticalGuides.map((guide) => guide.id),
    ...current.horizontalGuides.map((guide) => guide.id),
    ...current.regions.map((region) => region.id)
  ]);
  const verticalIdMap = new Map<string, string>();
  const horizontalIdMap = new Map<string, string>();
  const remapGuides = (guides: Guide[], map: Map<string, string>): Guide[] =>
    guides.map((guide) => {
      let id = guide.id;
      if (usedIds.has(id)) id = generateId();
      usedIds.add(id);
      map.set(guide.id, id);
      return { ...guide, id };
    });

  const verticalGuides = remapGuides(imported.verticalGuides, verticalIdMap);
  const horizontalGuides = remapGuides(imported.horizontalGuides, horizontalIdMap);
  const regions = imported.regions.map((region) => {
    let id = region.id;
    if (usedIds.has(id)) id = generateId();
    usedIds.add(id);
    return {
      ...region,
      id,
      top: horizontalIdMap.get(region.top) ?? region.top,
      bottom: horizontalIdMap.get(region.bottom) ?? region.bottom,
      left: verticalIdMap.get(region.left) ?? region.left,
      right: verticalIdMap.get(region.right) ?? region.right
    };
  });

  return {
    ...current,
    verticalGuides: [...current.verticalGuides, ...verticalGuides],
    horizontalGuides: [...current.horizontalGuides, ...horizontalGuides],
    regions: [...current.regions, ...regions]
  };
}
