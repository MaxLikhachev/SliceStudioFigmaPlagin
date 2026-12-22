<script lang="ts">
  import { addGuide, editor, markSettingsChanged, type Guide } from '../../../entities/editor';

  interface Props {
    width: number;
    height: number;
  }

  let { width, height }: Props = $props();

  function update(axis: 'x' | 'y', guide: Guide, value: string): void {
    const limit = axis === 'x' ? width : height;
    const position = Number(value);
    if (Number.isFinite(position)) {
      guide.position = Math.max(0, Math.min(limit, position));
      markSettingsChanged();
    }
  }

  function remove(axis: 'x' | 'y', id: string): void {
    const guides = axis === 'x' ? editor.verticalGuides : editor.horizontalGuides;
    const index = guides.findIndex((guide) => guide.id === id);
    if (index >= 0) {
      guides.splice(index, 1);
      markSettingsChanged();
    }
  }

  function addCenter(axis: 'x' | 'y'): void {
    addGuide(axis, Math.round((axis === 'x' ? width : height) / 2));
  }
</script>

<section>
  <div class="mb-2 flex items-center justify-between">
    <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Направляющие</h2>
    <button class="text-[11px] font-medium text-violet-700 hover:text-violet-900" onclick={() => { addCenter('x'); addCenter('y'); }}>По центру</button>
  </div>
  <div class="space-y-2">
    {#each editor.verticalGuides as guide, index (guide.id)}
      <div class="flex items-center gap-2">
        <span class="w-14 text-[11px] text-rose-700">X{index + 1}</span>
        <input class="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1.5 text-xs" type="number" min="0" max={width} value={guide.position} oninput={(event) => update('x', guide, event.currentTarget.value)} />
        <span class="text-[11px] text-slate-400">px</span>
        <button class="px-1 text-slate-400 hover:text-red-600" aria-label="Удалить вертикальную линию" onclick={() => remove('x', guide.id)}>×</button>
      </div>
    {/each}
    {#each editor.horizontalGuides as guide, index (guide.id)}
      <div class="flex items-center gap-2">
        <span class="w-14 text-[11px] text-blue-700">Y{index + 1}</span>
        <input class="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1.5 text-xs" type="number" min="0" max={height} value={guide.position} oninput={(event) => update('y', guide, event.currentTarget.value)} />
        <span class="text-[11px] text-slate-400">px</span>
        <button class="px-1 text-slate-400 hover:text-red-600" aria-label="Удалить горизонтальную линию" onclick={() => remove('y', guide.id)}>×</button>
      </div>
    {/each}
  </div>
  <div class="mt-2 flex gap-2">
    <button class="flex-1 rounded border border-slate-200 py-1.5 text-[11px] hover:bg-slate-50" onclick={() => addCenter('x')}>+ Вертикальная X</button>
    <button class="flex-1 rounded border border-slate-200 py-1.5 text-[11px] hover:bg-slate-50" onclick={() => addCenter('y')}>+ Горизонтальная Y</button>
  </div>
</section>
