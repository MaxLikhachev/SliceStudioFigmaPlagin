<script lang="ts">
  import { editor, markSettingsChanged } from '../../../entities/editor';

  interface Props {
    exportScale: 1 | 2;
    onExportScaleChange: (scale: 1 | 2) => void;
  }

  let { exportScale, onExportScaleChange }: Props = $props();
</script>

<section>
  <div class="mb-2 flex items-center justify-between">
    <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Масштаб экспорта</h2>
  </div>
  <div class="grid grid-cols-2 gap-2">
    {#each [1, 2] as scale}
      <button
        class={`rounded-md border px-3 py-2 text-xs ${exportScale === scale ? 'border-violet-400 bg-violet-50 font-semibold text-violet-800' : 'border-slate-200'}`}
        onclick={() => onExportScaleChange(scale as 1 | 2)}
      >{scale}×</button>
    {/each}
  </div>
</section>

<section>
  <h2 class="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Результат</h2>
  <label class="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 p-2.5">
    <input class="mt-0.5 accent-violet-600" type="radio" name="output" value="figma" bind:group={editor.outputMode} onchange={markSettingsChanged} />
    <span><span class="block text-xs font-medium">Создать слои на холсте Figma</span><span class="text-[10px] text-slate-500">Сгруппировать в Frame</span></span>
  </label>
  <label class="mt-2 flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 p-2.5">
    <input class="mt-0.5 accent-violet-600" type="radio" name="output" value="zip" bind:group={editor.outputMode} onchange={markSettingsChanged} />
    <span><span class="block text-xs font-medium">Скачать ZIP-архив</span><span class="text-[10px] text-slate-500">Все изображения одним архивом</span></span>
  </label>
  {#if editor.outputMode === 'zip'}
    <label class="mt-2 block text-[10px] text-slate-500">Папка в архиве
      <input class="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-xs" bind:value={editor.zipFolder} oninput={markSettingsChanged} />
    </label>
  {/if}
</section>
