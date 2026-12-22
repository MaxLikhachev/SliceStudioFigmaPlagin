<script lang="ts">
  interface Mismatch {
    name: string;
    width: number;
    height: number;
    previousWidth: number;
    previousHeight: number;
  }

  interface Props {
    mismatch: Mismatch | null;
    processedCount: number;
    batchTotal: number;
    sourceCount: number;
    canApply: boolean;
    onApply: () => void;
    onContinue: () => void;
    onSkip: () => void;
  }

  let {
    mismatch,
    processedCount,
    batchTotal,
    sourceCount,
    canApply,
    onApply,
    onContinue,
    onSkip
  }: Props = $props();
</script>

<div class="sticky bottom-0 mt-auto border-t border-slate-200 bg-white p-4">
  {#if mismatch}
    <div class="mb-2 grid grid-cols-2 gap-2">
      <button class="rounded-lg bg-violet-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-700" onclick={onContinue}>Применить и продолжить</button>
      <button class="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-medium hover:bg-slate-50" onclick={onSkip}>Пропустить объект</button>
    </div>
  {:else}
    <button class="w-full rounded-lg bg-violet-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50" disabled={!canApply} onclick={onApply}>Применить</button>
  {/if}
  {#if batchTotal > 0}
    <p class="mt-2 text-center text-[10px] text-slate-500">Обработано {processedCount} из {batchTotal}</p>
  {/if}
  <p class="mt-2 text-center text-[10px] text-slate-500">Будет обработано объектов: {sourceCount}</p>
</div>
