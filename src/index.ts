import {
  ExplorerClipboardState,
  extractTargetFilesFromContext,
  joinRelativePath,
  resolvePasteDestination,
  resolvePasteFilename,
  SelectedExplorerItem
} from './clipboard';

const PLUGIN_ID = 'explorer-plus';
let clipboard: ExplorerClipboardState | null = null;
let keydownBound = false;

async function apiJson(url: string, opts?: RequestInit): Promise<any> {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-ConfigStudio-Web': '1',
      ...(opts?.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

async function listDirNames(dir: string, root: string): Promise<Set<string>> {
  const params = new URLSearchParams();
  if (dir) params.set('path', dir);
  if (root && root !== 'default') params.set('root', root);
  const data = await apiJson(`/api/fs/tree?${params.toString()}`);
  const items = Array.isArray(data?.items) ? data.items : [];
  return new Set(items.map((i: any) => i.name).filter(Boolean));
}

function getGlobalSelection(): any {
  return (typeof window !== 'undefined' ? (window as any).__CS_EXPLORER_SELECTION__ : undefined) || undefined;
}

function setClipboardItems(mode: 'copy' | 'cut', items: SelectedExplorerItem[]): void {
  const cs = (typeof window !== 'undefined' ? (window as any).ConfigStudio : undefined) || (globalThis as any).ConfigStudio;
  if (items.length === 0) {
    cs?.showNotification?.('Выберите один или несколько файлов (Ctrl+Click)', 'info');
    return;
  }
  clipboard = {
    mode,
    items,
    sourceRoot: items[0].root || getGlobalSelection()?.selectedRootId || ''
  };
  const verb = mode === 'copy' ? 'Скопировано в буфер' : 'Вырезано в буфер';
  cs?.showNotification?.(`${verb}: ${items.length} файл(ов)`, 'info');
}

async function pasteClipboard(target?: any): Promise<void> {
  const cs = (typeof window !== 'undefined' ? (window as any).ConfigStudio : undefined) || (globalThis as any).ConfigStudio;
  if (!clipboard || clipboard.items.length === 0) {
    cs?.showNotification?.('Буфер обмена проводника пуст', 'info');
    return;
  }

  const dest = resolvePasteDestination(target, getGlobalSelection());
  const settings = await cs?.getPluginSettings?.(PLUGIN_ID).catch(() => ({})) || {};
  const postfix = settings.pastePostfix || '_copy';

  const existingNames = await listDirNames(dest.dir, dest.root).catch(() => new Set<string>());
  let doneCount = 0;

  for (const item of clipboard.items) {
    const baseName = item.name || item.path.split(/[\\/]/).pop() || 'file';
    const destFilename = resolvePasteFilename(baseName, existingNames, clipboard.mode, postfix);
    existingNames.add(destFilename);
    const destPath = joinRelativePath(dest.dir, destFilename);

    if (clipboard.mode === 'cut' && (item.root || '') === (dest.root || '')) {
      if (item.path !== destPath) {
        await apiJson('/api/fs/rename', {
          method: 'POST',
          body: JSON.stringify({ root: dest.root, oldPath: item.path, newPath: destPath })
        });
      }
      doneCount++;
    } else {
      // Read source file content and create destination file
      const params = new URLSearchParams({ path: item.path });
      if (item.root && item.root !== 'default') params.set('root', item.root);
      const fileData = await apiJson(`/api/fs/file?${params.toString()}`);

      await apiJson('/api/fs/create', {
        method: 'POST',
        body: JSON.stringify({ root: dest.root, path: destPath, isDir: false })
      });
      await apiJson('/api/fs/file', {
        method: 'POST',
        body: JSON.stringify({
          root: dest.root,
          path: destPath,
          content: fileData.content ?? '',
          backup: false,
          force: true
        })
      });

      if (clipboard.mode === 'cut') {
        await apiJson('/api/fs/delete', {
          method: 'DELETE',
          body: JSON.stringify({ root: item.root || '', path: item.path })
        });
      }
      doneCount++;
    }
  }

  if (clipboard.mode === 'cut') {
    clipboard = null;
  }
  await cs?.refreshFiles?.();
  cs?.showNotification?.(`Вставлено файлов: ${doneCount}`, 'success');
}

export async function confirmBatchDelete(cs: any, count: number): Promise<boolean> {
  const message = `Удалить выбранные файлы (${count} шт.)?`;
  if (typeof cs?.ui?.confirm === 'function') {
    return Boolean(await cs.ui.confirm({
      title: 'Удаление файлов',
      message,
      confirmText: 'Удалить',
      cancelText: 'Отмена',
      variant: 'danger'
    }));
  }
  return typeof window !== 'undefined' && typeof window.confirm === 'function'
    ? window.confirm(message)
    : false;
}

export async function deleteSelectedFiles(items: SelectedExplorerItem[]): Promise<void> {
  const cs = (typeof window !== 'undefined' ? (window as any).ConfigStudio : undefined) || (globalThis as any).ConfigStudio;
  if (items.length === 0) return;
  const confirmed = await confirmBatchDelete(cs, items.length);
  if (!confirmed) return;

  for (const item of items) {
    await apiJson('/api/fs/delete', {
      method: 'DELETE',
      body: JSON.stringify({ root: item.root || '', path: item.path })
    });
  }
  await cs?.refreshFiles?.();
  cs?.showNotification?.(`Удалено файлов: ${items.length}`, 'info');
}

export function isExplorerFocusActive(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable) return false;
  if (active.closest('.monaco-editor')) return false;
  return Boolean(active.closest('[data-cs-explorer="true"]'));
}

export function initializePlugin(manifest?: { id?: string; name?: string; version?: string }): void {
  const cs = (typeof window !== 'undefined' ? (window as any).ConfigStudio : undefined) || (globalThis as any).ConfigStudio;
  if (!cs) {
    console.warn('[Explorer Plus] ConfigStudio API not found.');
    return;
  }

  // Register Context Menu items (group: 'clipboard')
  cs.registerContextMenu?.({
    id: 'explorer-plus-copy',
    pluginId: manifest?.id || PLUGIN_ID,
    label: '📋 Копировать файл(ы)',
    group: 'clipboard',
    order: 10,
    shortcut: 'Ctrl+C',
    isVisible: (target: any) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 0,
    onClick: (target: any) => setClipboardItems('copy', extractTargetFilesFromContext(target, getGlobalSelection()))
  });

  cs.registerContextMenu?.({
    id: 'explorer-plus-cut',
    pluginId: manifest?.id || PLUGIN_ID,
    label: '✂️ Вырезать файл(ы)',
    group: 'clipboard',
    order: 20,
    shortcut: 'Ctrl+X',
    isVisible: (target: any) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 0,
    onClick: (target: any) => setClipboardItems('cut', extractTargetFilesFromContext(target, getGlobalSelection()))
  });

  cs.registerContextMenu?.({
    id: 'explorer-plus-paste',
    pluginId: manifest?.id || PLUGIN_ID,
    label: '📥 Вставить файл(ы)',
    group: 'clipboard',
    order: 30,
    shortcut: 'Ctrl+V',
    isVisible: () => Boolean(clipboard && clipboard.items.length > 0),
    onClick: (target: any) => pasteClipboard(target).catch(err => cs.showNotification?.(err.message, 'error'))
  });

  cs.registerContextMenu?.({
    id: 'explorer-plus-batch-delete',
    pluginId: manifest?.id || PLUGIN_ID,
    label: '🗑️ Удалить выбранные (Ctrl+Click)',
    group: 'danger',
    order: 90,
    isVisible: (target: any) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 1,
    onClick: (target: any) => deleteSelectedFiles(extractTargetFilesFromContext(target, getGlobalSelection())).catch(err => cs.showNotification?.(err.message, 'error'))
  });

  // Focus-aware hotkeys (Ctrl+C, Ctrl+X, Ctrl+V) strictly scoped to File Explorer focus
  if (typeof window !== 'undefined' && !keydownBound) {
    keydownBound = true;
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (!isExplorerFocusActive()) return;

      const key = e.key.toLowerCase();
      if (key === 'c') {
        const items = extractTargetFilesFromContext(null, getGlobalSelection());
        if (items.length > 0) {
          e.preventDefault();
          setClipboardItems('copy', items);
        }
      } else if (key === 'x') {
        const items = extractTargetFilesFromContext(null, getGlobalSelection());
        if (items.length > 0) {
          e.preventDefault();
          setClipboardItems('cut', items);
        }
      } else if (key === 'v') {
        if (clipboard && clipboard.items.length > 0) {
          e.preventDefault();
          pasteClipboard().catch(err => cs.showNotification?.(err.message, 'error'));
        }
      }
    });
  }

  console.log('[Explorer Plus v1.0.0] Loaded.');
}

if (typeof window !== 'undefined') {
  initializePlugin();
}
