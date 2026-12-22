<script lang="ts">
  import { parsePersistedSettings } from '../../../entities/editor';
  import type { PersistedSettings } from '../../../shared';

  interface Props {
    settings: PersistedSettings;
    onImport: (settings: PersistedSettings) => void;
    onError: (message: string) => void;
  }

  let { settings, onImport, onError }: Props = $props();
  let fileInput: HTMLInputElement;

  function exportSettings(): void {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'slicer-settings.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importSettings(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      onImport(parsePersistedSettings(await file.text()));
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Не удалось прочитать файл настроек.');
    } finally {
      input.value = '';
    }
  }
</script>

<section>
  <h2 class="mb-2 text-xs font-semibold text-slate-500">Настройки JSON</h2>
  <div class="grid grid-cols-2 gap-2">
    <button class="rounded border border-slate-200 py-1.5 text-[11px] hover:bg-slate-50" onclick={exportSettings}>Экспортировать</button>
    <button class="rounded border border-slate-200 py-1.5 text-[11px] hover:bg-slate-50" onclick={() => fileInput.click()}>Импортировать</button>
  </div>
  <input
    bind:this={fileInput}
    class="hidden"
    type="file"
    accept=".json,application/json"
    onchange={importSettings}
  />
</section>
