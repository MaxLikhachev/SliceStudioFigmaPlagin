import type {
  PersistedSettings,
  PluginToUiMessage,
  SelectedNode,
  SliceResult,
  UiToPluginMessage
} from '../shared/types';

figma.showUI(__html__, { width: 940, height: 700, themeColors: true });

let selectionVersion = 0;

function send(message: PluginToUiMessage): void {
  figma.ui.postMessage(message);
}

function selectedNodes(): SceneNode[] {
  return [...figma.currentPage.selection].sort((a, b) => {
    const first = a.absoluteBoundingBox;
    const second = b.absoluteBoundingBox;
    if (!first || !second) return a.name.localeCompare(b.name);
    return first.y - second.y || first.x - second.x;
  });
}

function describe(node: SceneNode): SelectedNode {
  const bounds = node.absoluteBoundingBox;
  return {
    id: node.id,
    name: node.name,
    width: bounds?.width ?? node.width,
    height: bounds?.height ?? node.height,
    x: bounds?.x ?? node.x,
    y: bounds?.y ?? node.y
  };
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 24 || bytes[0] !== 137 || bytes[1] !== 80) {
    throw new Error('Figma вернула некорректный PNG.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

async function exportNode(
  node: SceneNode,
  scale: 1 | 2
): Promise<{ node: SelectedNode; bytes: Uint8Array; scale: 1 | 2 }> {
  const bytes = await node.exportAsync({
    format: 'PNG',
    constraint: { type: 'SCALE', value: scale }
  });
  const dimensions = pngSize(bytes);
  return {
    node: { ...describe(node), width: dimensions.width, height: dimensions.height },
    bytes,
    scale
  };
}

async function publishSelection(): Promise<void> {
  const version = ++selectionVersion;
  const nodes = selectedNodes();
  send({ type: 'selection', nodes: nodes.map(describe) });
  if (nodes.length === 0) return;

  try {
    const exported = await exportNode(nodes[0], 1);
    if (version === selectionVersion) send({ type: 'source-image', ...exported });
  } catch (error) {
    if (version === selectionVersion) {
      send({
        type: 'error',
        message: error instanceof Error ? error.message : 'Не удалось экспортировать выделенный объект.'
      });
    }
  }
}

async function handleCreateSlices(result: SliceResult): Promise<void> {
  const source = figma.getNodeById(result.sourceId);
  if (!source || !('absoluteBoundingBox' in source) || !source.absoluteBoundingBox) {
    throw new Error(`Исходный объект «${result.sourceName}» больше не найден на холсте.`);
  }

  const bounds = source.absoluteBoundingBox;
  const frame = figma.createFrame();
  frame.name = `${result.sourceName} — slices`;
  const frameWidth = result.sourceWidth;
  const frameHeight = result.sourceHeight;
  frame.resize(frameWidth, frameHeight);
  frame.x = bounds.x + bounds.width + 40;
  frame.y = bounds.y;
  frame.clipsContent = true;
  frame.fills = [];

  try {
    for (const slice of result.slices) {
      const rectangle = figma.createRectangle();
      rectangle.name = slice.name;
      rectangle.resize(slice.width / result.exportScale, slice.height / result.exportScale);
      rectangle.x = slice.x / result.exportScale;
      rectangle.y = slice.y / result.exportScale;
      rectangle.fills = [{
        type: 'IMAGE',
        imageHash: figma.createImage(slice.bytes).hash,
        scaleMode: 'FILL'
      }];
      frame.appendChild(rectangle);
    }
    figma.currentPage.selection = [frame];
    figma.viewport.scrollAndZoomIntoView([frame]);
    send({ type: 'created', count: result.slices.length });
  } catch (error) {
    frame.remove();
    throw error;
  }
}

figma.ui.onmessage = async (message: UiToPluginMessage) => {
  try {
    switch (message.type) {
      case 'get-selection':
        await publishSelection();
        return;
      case 'request-export': {
        const node = figma.getNodeById(message.id);
        if (!node || !('exportAsync' in node)) {
          throw new Error('Выделенный объект больше не доступен для экспорта.');
        }
        const exported = await exportNode(node as SceneNode, message.scale);
        send({ type: 'source-image', ...exported, requestId: message.id });
        return;
      }
      case 'save-settings':
        await figma.clientStorage.setAsync('slicer-settings', message.settings);
        return;
      case 'create-slices':
        await handleCreateSlices(message.result);
        return;
    }
  } catch (error) {
    send({
      type: 'error',
      message: error instanceof Error ? error.message : 'Во время операции плагина произошла ошибка.',
      requestId: message.type === 'request-export' ? message.id : undefined
    });
  }
};

figma.on('selectionchange', () => {
  void publishSelection();
});

void figma.clientStorage.getAsync('slicer-settings').then((settings) => {
  send({
    type: 'settings',
    settings: (settings as PersistedSettings | undefined) ?? null,
    storageAvailable: true
  });
}).catch((error: unknown) => {
  console.warn('[Slice Studio] Не удалось прочитать сохранённые настройки; используются значения по умолчанию.', error);
  send({ type: 'settings', settings: null, storageAvailable: false });
});

void publishSelection();
