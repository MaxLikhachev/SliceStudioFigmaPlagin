<script lang="ts">
  import { untrack } from 'svelte';
  import JSZip from 'jszip';
  import { CanvasPreview } from '../../../widgets/canvas-preview';
  import {
    editor,
    markSettingsChanged,
    mergePersistedSettings,
    regionBounds,
    resetSettings,
    restoreSettings,
    settingsSnapshot
  } from '../../../entities/editor';
  import SourceSelector from '../../../features/source-selector';
  import GuideControls from '../../../features/guide-controls';
  import CropRegionsEditor from '../../../features/crop-regions';
  import OutputSettings from '../../../features/output-settings';
  import BatchActions from '../../../features/batch-actions';
  import SettingsTransfer from '../../../features/settings-transfer';
  import type {
    PluginToUiMessage,
    SelectedNode,
    PersistedSettings,
    SliceResult,
    SourceImage,
    UiToPluginMessage
  } from '../../../shared';

  type BatchItem = SelectedNode;

  let selectedNodes = $state<SelectedNode[]>([]);
  let activeIndex = $state(0);
  let currentBytes = $state<Uint8Array | null>(null);
  let currentDimensions = $state({ width: 0, height: 0 });
  let status = $state('');
  let errorMessage = $state('');
  let settingsStorageAvailable = $state(true);
  let pendingImportedSettings = $state<PersistedSettings | null>(null);
  let mismatch = $state<{ name: string; width: number; height: number; previousWidth: number; previousHeight: number } | null>(null);
  let processedCount = $state(0);
  let batchTotal = $state(0);
  let batchItems: BatchItem[] = [];
  let batchCursor = 0;
  let batchBaseline: { width: number; height: number } | null = null;
  let batchZip: JSZip | null = null;
  let pendingExports = new Map<string, { resolve: (value: SourceImage) => void; reject: (reason: Error) => void }>();
  let creationWaiter: { resolve: () => void; reject: (reason: Error) => void } | null = null;
  const activeSource = $derived(selectedNodes[activeIndex] ?? null);
  const sourceCount = $derived(selectedNodes.length);
  const renderedRegions = $derived.by(() => editor.regions.map((region) => {
    const bounds = regionBounds(region, currentDimensions.width, currentDimensions.height);
    return {
      id: region.id,
      label: `${editor.regions.indexOf(region) + 1} ${region.suffix}`,
      ...bounds
    };
  }));
  const invalidRegionCount = $derived(renderedRegions.filter((region) => !region.valid).length);

  function post(message: UiToPluginMessage): void {
    parent.postMessage({ pluginMessage: message }, '*');
  }

  function setCurrentImage(bytes: Uint8Array, width: number, height: number): void {
    currentBytes = bytes;
    currentDimensions = { width, height };
  }

  function setActive(index: number): void {
    activeIndex = index;
    errorMessage = '';
    currentBytes = null;
    currentDimensions = { width: 0, height: 0 };
    const node = selectedNodes[index];
    if (!node) return;
    if (node) void ensureFigmaImage(node).then((source) => {
      if (activeIndex === index) {
        setCurrentImage(source.bytes, source.width, source.height);
      }
    }).catch((error: unknown) => {
      errorMessage = error instanceof Error ? error.message : 'Не удалось получить изображение.';
    });
  }

  function ensureFigmaImage(node: SelectedNode): Promise<SourceImage> {
    const key = `${node.id}:${editor.exportScale}`;
    const cached = imageCache[key];
    if (cached) return Promise.resolve(cached);
    const pending = pendingExports.get(key);
    if (pending) return new Promise((resolve, reject) => {
      const originalResolve = pending.resolve;
      const originalReject = pending.reject;
      pending.resolve = (value) => { originalResolve(value); resolve(value); };
      pending.reject = (reason) => { originalReject(reason); reject(reason); };
    });
    const promise = new Promise<SourceImage>((resolve, reject) => {
      pendingExports.set(key, { resolve, reject });
      post({ type: 'request-export', id: node.id, scale: editor.exportScale });
    });
    return promise;
  }

  let imageCache = $state<Record<string, SourceImage>>({});

  function handlePluginMessage(message: PluginToUiMessage): void {
    switch (message.type) {
      case 'selection':
        selectedNodes = message.nodes;
        setActive(0);
        break;
      case 'source-image': {
        const key = `${message.node.id}:${message.scale}`;
        const source = { ...message.node, bytes: message.bytes };
        imageCache[key] = source;
        const requestKey = `${message.node.id}:${message.scale}`;
        const waiter = pendingExports.get(requestKey);
        if (waiter) {
          pendingExports.delete(requestKey);
          waiter.resolve(source);
        }
        if (selectedNodes[activeIndex]?.id === message.node.id && message.scale === editor.exportScale) {
          setCurrentImage(message.bytes, message.node.width, message.node.height);
        }
        break;
      }
      case 'settings':
        settingsStorageAvailable = message.storageAvailable;
        restoreSettings(message.settings);
        break;
      case 'created':
        creationWaiter?.resolve();
        creationWaiter = null;
        status = `Создано фрагментов: ${message.count}`;
        break;
      case 'error': {
        const match = message.requestId
          ? [...pendingExports.entries()].find(([key]) => key.startsWith(`${message.requestId}:`))
          : undefined;
        if (match) {
          pendingExports.delete(match[0]);
          match[1].reject(new Error(message.message));
        } else if (creationWaiter) {
          creationWaiter.reject(new Error(message.message));
          creationWaiter = null;
        } else {
          errorMessage = message.message;
        }
        break;
      }
    }
  }

  window.addEventListener('message', (event: MessageEvent<{ pluginMessage?: PluginToUiMessage }>) => {
    if (event.data?.pluginMessage) handlePluginMessage(event.data.pluginMessage);
  });

  $effect(() => {
    if (!editor.settingsLoaded || !settingsStorageAvailable) return;
    const settings = settingsSnapshot();
    post({ type: 'save-settings', settings });
  });

  $effect(() => {
    editor.exportScale;
    untrack(() => {
      if (selectedNodes[activeIndex]) setActive(activeIndex);
    });
  });

  function guideMoved(axis: 'x' | 'y', id: string, position: number): void {
    const guides = axis === 'x' ? editor.verticalGuides : editor.horizontalGuides;
    const guide = guides.find((item) => item.id === id);
    if (guide) {
      guide.position = position;
      markSettingsChanged();
    }
  }

  async function cutRegions(bytes: Uint8Array, width: number, height: number, sourceName: string) {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes).buffer]));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      bitmap.close();
      throw new Error('Браузер не смог создать Canvas для нарезки.');
    }
    const slices: SliceResult['slices'] = [];
    for (const [index, region] of editor.regions.entries()) {
      const bounds = regionBounds(region, width, height);
      if (!bounds.valid) continue;
      const x = Math.max(0, Math.round(bounds.left));
      const y = Math.max(0, Math.round(bounds.top));
      const sliceWidth = Math.min(width - x, Math.round(bounds.right) - x);
      const sliceHeight = Math.min(height - y, Math.round(bounds.bottom) - y);
      if (sliceWidth <= 0 || sliceHeight <= 0) continue;
      canvas.width = sliceWidth;
      canvas.height = sliceHeight;
      context.clearRect(0, 0, sliceWidth, sliceHeight);
      context.globalCompositeOperation = 'copy';
      context.drawImage(bitmap, x, y, sliceWidth, sliceHeight, 0, 0, sliceWidth, sliceHeight);
      context.globalCompositeOperation = 'source-over';
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Не удалось создать PNG-фрагмент.')), 'image/png');
      });
      slices.push({
        name: `${sourceName}${region.suffix || `_part${index + 1}`}`,
        suffix: region.suffix || `_part${index + 1}`,
        x,
        y,
        width: sliceWidth,
        height: sliceHeight,
        bytes: new Uint8Array(await blob.arrayBuffer())
      });
    }
    bitmap.close();
    if (!slices.length) throw new Error('Нет корректных участков для нарезки. Проверьте границы и линии.');
    return slices;
  }

  async function createOnCanvas(result: SliceResult): Promise<void> {
    const done = new Promise<void>((resolve, reject) => {
      creationWaiter = { resolve, reject };
    });
    post({ type: 'create-slices', result });
    await done;
  }

  async function startBatch(): Promise<void> {
    const sources: BatchItem[] = selectedNodes.map((node) => ({ ...node }));
    if (!sources.length) {
      errorMessage = 'Сначала выделите объекты в Figma.';
      return;
    }
    if (invalidRegionCount) {
      errorMessage = 'Исправьте границы некорректных участков перед нарезкой.';
      return;
    }
    batchItems = sources;
    batchTotal = sources.length;
    processedCount = 0;
    batchCursor = 0;
    mismatch = null;
    errorMessage = '';
    status = '';
    batchZip = editor.outputMode === 'zip' ? new JSZip() : null;
    batchBaseline = null;
    await runBatch();
  }

  async function runBatch(): Promise<void> {
    try {
      while (batchCursor < batchItems.length) {
        const item = batchItems[batchCursor];
        const image = await ensureFigmaImage(item);
        if (image.bytes.length === 0) throw new Error(`Не удалось получить данные изображения «${item.name}».`);
        const currentIndex = selectedNodes.findIndex((node) => node.id === item.id);
        if (currentIndex >= 0) activeIndex = currentIndex;
        setCurrentImage(image.bytes, image.width, image.height);
        const dimensions = { width: image.width, height: image.height };
        if (batchBaseline && (dimensions.width !== batchBaseline.width || dimensions.height !== batchBaseline.height)) {
          mismatch = {
            name: item.name,
            width: dimensions.width,
            height: dimensions.height,
            previousWidth: batchBaseline.width,
            previousHeight: batchBaseline.height
          };
          batchBaseline = dimensions;
          return;
        }
        batchBaseline = dimensions;

        const slices = await cutRegions(image.bytes, image.width, image.height, item.name);
        const result: SliceResult = {
          sourceId: item.id,
          sourceName: item.name,
          sourceX: item.x,
          sourceY: item.y,
          sourceWidth: item.width,
          sourceHeight: item.height,
          exportScale: editor.exportScale,
          slices
        };

        if (batchZip) {
          const folderName = editor.zipFolder.trim().replace(/^\/+|\/+$/g, '') || 'outputs';
          const folder = batchZip.folder(folderName);
          if (!folder) throw new Error('Не удалось создать папку архива.');
          for (const slice of slices) folder.file(`${slice.name}.png`, slice.bytes);
        } else {
          await createOnCanvas(result);
        }
        processedCount += 1;
        batchCursor += 1;
      }

      if (batchZip) {
        const archive = await batchZip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(archive);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'slices.zip';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      mismatch = null;
      status = `Обработано ${processedCount} из ${batchTotal}`;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Не удалось выполнить пакетную обработку.';
    }
  }

  function skipCurrent(): void {
    if (!mismatch) return;
    processedCount += 1;
    batchCursor += 1;
    mismatch = null;
    void runBatch();
  }

  function handleImportedSettings(settings: PersistedSettings): void {
    errorMessage = '';
    if (editor.settingsDirty) {
      pendingImportedSettings = settings;
      return;
    }
    restoreSettings(settings);
  }

  function applyImportedSettings(mode: 'replace' | 'merge'): void {
    if (!pendingImportedSettings) return;
    const settings = mode === 'merge'
      ? mergePersistedSettings(settingsSnapshot(), pendingImportedSettings)
      : pendingImportedSettings;
    restoreSettings(settings);
    pendingImportedSettings = null;
  }

</script>

<svelte:head>
  <title>Slice Studio</title>
</svelte:head>

<main class="flex h-screen min-h-[640px] flex-col bg-slate-50 text-slate-900">
  <header class="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
    <div class="flex items-center gap-3">
      <div class="grid h-8 w-8 place-items-center rounded-lg bg-violet-600 text-sm font-bold text-white">S</div>
      <div>
        <h1 class="text-sm font-semibold">Slice Studio</h1>
        <p class="text-[11px] text-slate-500">Пакетная нарезка изображений</p>
      </div>
    </div>
    <div class="flex items-center gap-2">
      {#if currentBytes && editor.settingsLoaded}
        <button class="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50" onclick={() => post({ type: 'get-selection' })}>Обновить выделение</button>
        <button class="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50" onclick={resetSettings}>Сбросить настройки</button>
      {:else}
        <div class="h-7 w-28 animate-pulse rounded bg-slate-100"></div>
        <div class="h-7 w-24 animate-pulse rounded bg-slate-100"></div>
      {/if}
    </div>
  </header>

  {#if currentBytes && editor.settingsLoaded}
    <div class="flex min-h-0 flex-1">
      <section class="flex min-w-0 flex-1 flex-col p-4">
        <SourceSelector
          activeName={activeSource?.name ?? null}
          activeIndex={activeIndex}
          count={sourceCount}
          width={currentDimensions.width}
          height={currentDimensions.height}
          onPrevious={() => setActive(activeIndex - 1)}
          onNext={() => setActive(activeIndex + 1)}
        />

        {#if mismatch}
          <div class="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <strong>Внимание:</strong> размер объекта «{mismatch.name}» ({mismatch.width} × {mismatch.height}) отличается от предыдущего ({mismatch.previousWidth} × {mismatch.previousHeight}). Проверьте и скорректируйте линии разреза.
          </div>
        {/if}
        {#if errorMessage}
          <div class="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{errorMessage}</div>
        {/if}
        {#if status}
          <div class="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{status}</div>
        {/if}

        <div class="min-h-0 flex-1">
          <CanvasPreview
            bytes={currentBytes}
            width={currentDimensions.width}
            height={currentDimensions.height}
            verticalGuides={editor.verticalGuides}
            horizontalGuides={editor.horizontalGuides}
            regions={renderedRegions}
            onGuideMove={guideMoved}
          />
        </div>
      </section>

      <aside class="flex w-[340px] shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white">
        <div class="space-y-5 p-4">
          <SettingsTransfer settings={settingsSnapshot()} onImport={handleImportedSettings} onError={(message) => (errorMessage = message)} />
          <OutputSettings
            exportScale={editor.exportScale}
            onExportScaleChange={(scale) => { editor.exportScale = scale; markSettingsChanged(); }}
          />
          <GuideControls width={currentDimensions.width} height={currentDimensions.height} />
          <CropRegionsEditor width={currentDimensions.width} height={currentDimensions.height} />
        </div>

        <BatchActions
          {mismatch}
          {processedCount}
          {batchTotal}
          {sourceCount}
          canApply={invalidRegionCount === 0}
          onApply={() => void startBatch()}
          onContinue={() => { mismatch = null; void runBatch(); }}
          onSkip={skipCurrent}
        />
      </aside>
    </div>
  {:else}
    <div class="flex min-h-0 flex-1">
      <section class="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div class="flex h-9 items-center gap-3">
          <div class="h-7 w-36 animate-pulse rounded bg-slate-100"></div>
          <div class="h-6 w-40 animate-pulse rounded bg-slate-100"></div>
        </div>
        {#if errorMessage}
          <div class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{errorMessage}</div>
        {/if}
        <div class="min-h-0 flex-1">
          <CanvasPreview
            bytes={null}
            width={0}
            height={0}
            verticalGuides={[]}
            horizontalGuides={[]}
            regions={[]}
            onGuideMove={() => {}}
            isLoading={selectedNodes.length > 0 && !errorMessage}
          />
        </div>
      </section>
      <aside class="w-[340px] shrink-0 space-y-5 overflow-hidden border-l border-slate-200 bg-white p-4">
        <div class="h-16 animate-pulse rounded-md bg-slate-100"></div>
        <div class="h-28 animate-pulse rounded-md bg-slate-100"></div>
        <div class="h-48 animate-pulse rounded-md bg-slate-100"></div>
        <div class="h-24 animate-pulse rounded-md bg-slate-100"></div>
        <div class="mt-auto h-10 animate-pulse rounded-md bg-slate-100"></div>
      </aside>
    </div>
  {/if}

  {#if pendingImportedSettings}
    <div class="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        class="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-5 shadow-xl"
        aria-labelledby="settings-conflict-title"
      >
        <h2 id="settings-conflict-title" class="text-sm font-semibold">Настройки уже изменены</h2>
        <p class="mt-2 text-xs text-slate-600">Заменить текущие линии и области настройками из файла или объединить их? При объединении текущие параметры вывода сохранятся.</p>
        <div class="mt-4 flex justify-end gap-2">
          <button class="rounded border border-slate-300 px-3 py-1.5 text-xs" onclick={() => (pendingImportedSettings = null)}>Отмена</button>
          <button class="rounded border border-slate-300 px-3 py-1.5 text-xs" onclick={() => applyImportedSettings('merge')}>Объединить</button>
          <button class="rounded bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white" onclick={() => applyImportedSettings('replace')}>Заменить</button>
        </div>
      </div>
    </div>
  {/if}
</main>
