<script lang="ts">
  interface Props {
    activeName: string | null;
    activeIndex: number;
    count: number;
    width: number;
    height: number;
    onPrevious: () => void;
    onNext: () => void;
  }

  let {
    activeName,
    activeIndex,
    count,
    width,
    height,
    onPrevious,
    onNext
  }: Props = $props();
</script>

<div class="mb-3 flex items-center justify-between gap-3">
  <div class="flex min-w-0 items-center gap-2">
    {#if activeName}
      <div class="min-w-0">
        <p class="max-w-64 truncate text-xs font-medium">{activeName}</p>
        <p class="text-[11px] text-slate-500">{count ? activeIndex + 1 : 0} / {count} · {width || '—'} × {height || '—'} px</p>
      </div>
    {/if}
  </div>
  {#if count > 1}
    <div class="flex shrink-0 items-center gap-1">
      <button
        class="rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-40"
        disabled={activeIndex <= 0}
        onclick={onPrevious}
        aria-label="Предыдущий объект"
      >←</button>
      <button
        class="rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-40"
        disabled={activeIndex >= count - 1}
        onclick={onNext}
        aria-label="Следующий объект"
      >→</button>
    </div>
  {/if}
</div>
