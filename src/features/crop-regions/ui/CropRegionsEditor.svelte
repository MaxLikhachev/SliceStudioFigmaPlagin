<script lang="ts">
  import { addRegion, editor, markSettingsChanged, regionBounds, type CropRegion } from '../../../entities/editor';

  interface Props {
    width: number;
    height: number;
  }

  let { width, height }: Props = $props();

  function removeRegion(id: string): void {
    const index = editor.regions.findIndex((region) => region.id === id);
    if (index >= 0) {
      editor.regions.splice(index, 1);
      markSettingsChanged();
    }
  }

  function updateRegion(region: CropRegion, key: 'top' | 'bottom' | 'left' | 'right' | 'suffix', value: string): void {
    region[key] = value;
    markSettingsChanged();
  }

  function boundaryOptions(axis: 'x' | 'y', side: 'start' | 'end') {
    const guides = axis === 'x' ? editor.verticalGuides : editor.horizontalGuides;
    const edgeValue = axis === 'x'
      ? (side === 'start' ? 'left' : 'right')
      : (side === 'start' ? 'top' : 'bottom');
    const edgeLabel = axis === 'x'
      ? (side === 'start' ? 'Левый край' : 'Правый край')
      : (side === 'start' ? 'Верхний край' : 'Нижний край');
    const max = axis === 'x' ? width : height;
    return [
      { value: edgeValue, label: `${edgeLabel} (${side === 'start' ? 0 : max} px)` },
      ...guides.map((guide) => ({
        value: guide.id,
        label: `${axis === 'x' ? 'Вертикальная' : 'Горизонтальная'} линия (${guide.position} px)`
      }))
    ];
  }
</script>

<section>
  <div class="mb-2 flex items-center justify-between">
    <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Участки обрезки</h2>
    <button class="text-[11px] font-medium text-violet-700 hover:text-violet-900" onclick={addRegion}>+ Добавить участок</button>
  </div>
  <div class="space-y-3">
    {#each editor.regions as region, index (region.id)}
      {@const bounds = regionBounds(region, width, height)}
      <div class={`rounded-lg border p-3 ${bounds.valid ? 'border-slate-200 bg-slate-50' : 'border-red-300 bg-red-50'}`}>
        <div class="mb-2 flex items-center justify-between">
          <span class="text-xs font-semibold">Участок {index + 1}</span>
          {#if editor.regions.length > 1}
            <button class="text-sm text-slate-400 hover:text-red-600" aria-label="Удалить участок" onclick={() => removeRegion(region.id)}>×</button>
          {/if}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-[10px] text-slate-500">Верх
            <select class="mt-1 w-full rounded border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]" value={region.top} onchange={(event) => updateRegion(region, 'top', event.currentTarget.value)}>
              {#each boundaryOptions('y', 'start') as option}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </label>
          <label class="text-[10px] text-slate-500">Низ
            <select class="mt-1 w-full rounded border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]" value={region.bottom} onchange={(event) => updateRegion(region, 'bottom', event.currentTarget.value)}>
              {#each boundaryOptions('y', 'end') as option}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </label>
          <label class="text-[10px] text-slate-500">Лево
            <select class="mt-1 w-full rounded border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]" value={region.left} onchange={(event) => updateRegion(region, 'left', event.currentTarget.value)}>
              {#each boundaryOptions('x', 'start') as option}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </label>
          <label class="text-[10px] text-slate-500">Право
            <select class="mt-1 w-full rounded border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]" value={region.right} onchange={(event) => updateRegion(region, 'right', event.currentTarget.value)}>
              {#each boundaryOptions('x', 'end') as option}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </label>
        </div>
        <label class="mt-2 block text-[10px] text-slate-500">Суффикс имени файла
          <input class="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs" value={region.suffix} oninput={(event) => updateRegion(region, 'suffix', event.currentTarget.value)} />
        </label>
        {#if !bounds.valid}<p class="mt-2 text-[10px] text-red-700">Лево должно быть меньше права, верх — меньше низа.</p>{/if}
      </div>
    {/each}
  </div>
</section>
