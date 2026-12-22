<script lang="ts">
  import { onMount } from 'svelte';

  interface PreviewGuide {
    id: string;
    position: number;
  }

  interface PreviewRegion {
    id: string;
    label: string;
    left: number;
    top: number;
    right: number;
    bottom: number;
    valid: boolean;
  }

  interface Props {
    bytes: Uint8Array | null;
    width: number;
    height: number;
    isLoading?: boolean;
    verticalGuides: PreviewGuide[];
    horizontalGuides: PreviewGuide[];
    regions: PreviewRegion[];
    onGuideMove: (axis: 'x' | 'y', id: string, position: number) => void;
  }

  let {
    bytes,
    width,
    height,
    isLoading = false,
    verticalGuides,
    horizontalGuides,
    regions,
    onGuideMove
  }: Props = $props();

  let canvas: HTMLCanvasElement;
  let image: HTMLImageElement | null = $state(null);
  let zoom = $state(1);
  let drawScale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let drag = $state<{ axis: 'x' | 'y'; id: string } | null>(null);

  function draw(): void {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(rect.width * ratio);
    const pixelHeight = Math.round(rect.height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    context.fillStyle = '#e9e9e9';
    context.fillRect(0, 0, rect.width, rect.height);
    if (!image || width <= 0 || height <= 0) return;

    drawScale = Math.min((rect.width - 48) / width, (rect.height - 48) / height) * zoom;
    drawScale = Math.max(0.01, drawScale);
    offsetX = (rect.width - width * drawScale) / 2;
    offsetY = (rect.height - height * drawScale) / 2;

    context.fillStyle = '#fff';
    context.fillRect(offsetX, offsetY, width * drawScale, height * drawScale);
    context.drawImage(image, offsetX, offsetY, width * drawScale, height * drawScale);

    for (const [index, region] of regions.entries()) {
      if (!region.valid) continue;
      const x = offsetX + region.left * drawScale;
      const y = offsetY + region.top * drawScale;
      const regionWidth = (region.right - region.left) * drawScale;
      const regionHeight = (region.bottom - region.top) * drawScale;
      context.fillStyle = `hsla(${(index * 71 + 205) % 360}, 78%, 55%, 0.18)`;
      context.fillRect(x, y, regionWidth, regionHeight);
      context.strokeStyle = `hsl(${(index * 71 + 205) % 360}, 75%, 40%)`;
      context.lineWidth = 1.5;
      context.strokeRect(x, y, regionWidth, regionHeight);
      context.fillStyle = '#fff';
      context.font = '12px sans-serif';
      const labelWidth = context.measureText(region.label).width + 12;
      context.fillRect(x + 5, y + 5, labelWidth, 20);
      context.fillStyle = '#222';
      context.fillText(region.label, x + 11, y + 19);
    }

    context.setLineDash([5, 4]);
    context.lineWidth = 1.5;
    for (const guide of verticalGuides) {
      const x = offsetX + guide.position * drawScale;
      context.strokeStyle = '#e04f5f';
      context.beginPath();
      context.moveTo(x, offsetY);
      context.lineTo(x, offsetY + height * drawScale);
      context.stroke();
    }
    for (const guide of horizontalGuides) {
      const y = offsetY + guide.position * drawScale;
      context.strokeStyle = '#3985e5';
      context.beginPath();
      context.moveTo(offsetX, y);
      context.lineTo(offsetX + width * drawScale, y);
      context.stroke();
    }
    context.setLineDash([]);
  }

  function pointerDown(event: PointerEvent): void {
    if (!canvas || drawScale <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const vertical = [...verticalGuides].reverse().find(
      (guide) => Math.abs(offsetX + guide.position * drawScale - x) <= 8
    );
    const horizontal = [...horizontalGuides].reverse().find(
      (guide) => Math.abs(offsetY + guide.position * drawScale - y) <= 8
    );
    if (vertical) drag = { axis: 'x', id: vertical.id };
    else if (horizontal) drag = { axis: 'y', id: horizontal.id };
    if (drag) {
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    }
  }

  function pointerMove(event: PointerEvent): void {
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const raw = drag.axis === 'x'
      ? (event.clientX - rect.left - offsetX) / drawScale
      : (event.clientY - rect.top - offsetY) / drawScale;
    onGuideMove(drag.axis, drag.id, Math.round(Math.max(0, Math.min(drag.axis === 'x' ? width : height, raw))));
  }

  function pointerUp(): void {
    drag = null;
  }

  $effect(() => {
    if (!bytes) {
      image = null;
      draw();
      return;
    }
    const copy = new Uint8Array(bytes);
    const url = URL.createObjectURL(new Blob([copy.buffer]));
    const next = new Image();
    next.onload = () => {
      image = next;
      draw();
    };
    next.onerror = () => {
      image = null;
      draw();
    };
    next.src = url;
    return () => URL.revokeObjectURL(url);
  });

  $effect(() => {
    width;
    height;
    zoom;
    verticalGuides;
    horizontalGuides;
    regions;
    image;
    draw();
  });

  onMount(() => {
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  });
</script>

<div class="relative flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
  <div class="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm">
    <button class="rounded px-2 py-1 text-sm hover:bg-slate-100" aria-label="Уменьшить" onclick={() => (zoom = Math.max(0.25, zoom / 1.2))}>−</button>
    <span class="min-w-12 text-center text-xs text-slate-600">{Math.round(zoom * 100)}%</span>
    <button class="rounded px-2 py-1 text-sm hover:bg-slate-100" aria-label="Увеличить" onclick={() => (zoom = Math.min(5, zoom * 1.2))}>+</button>
    <button class="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100" onclick={() => (zoom = 1)}>По размеру</button>
  </div>
  <canvas
    bind:this={canvas}
    class="h-full w-full touch-none"
    style:cursor={drag ? (drag.axis === 'x' ? 'ew-resize' : 'ns-resize') : 'crosshair'}
    onpointerdown={pointerDown}
    onpointermove={pointerMove}
    onpointerup={pointerUp}
    onpointercancel={pointerUp}
  ></canvas>
  {#if !bytes}
    <div
      class="pointer-events-none absolute inset-0 grid place-items-center"
      role="status"
      aria-busy={isLoading}
      aria-label={isLoading ? 'Загрузка изображения' : 'Отсутствует изображение'}
    >
      {#if isLoading}
        <svg
          class="h-9 w-9 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          style="color: var(--figma-color-text-tertiary, #cbd5e1)"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.28" stroke-width="2.5" />
          <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-linecap="round" stroke-width="2.5" />
        </svg>
      {:else}
        <svg
          class="h-10 w-10"
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          style="color: var(--figma-color-text-tertiary, #cbd5e1)"
        >
          <rect x="5.75" y="7.75" width="28.5" height="24.5" rx="3.25" stroke="currentColor" stroke-width="1.5" />
          <circle cx="14.5" cy="15" r="2.5" stroke="currentColor" stroke-width="1.5" />
          <path d="m8 28 8-7 5 4 4-3 7 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
        </svg>
      {/if}
    </div>
  {/if}
</div>
