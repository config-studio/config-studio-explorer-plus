export interface SelectedExplorerItem {
  path: string;
  name: string;
  isDir: boolean;
  root?: string;
}

export interface ExplorerClipboardState {
  mode: 'copy' | 'cut';
  items: SelectedExplorerItem[];
  sourceRoot: string;
}

export function getParentDir(filePath: string): string {
  const norm = filePath.replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

export function joinRelativePath(dir: string, filename: string): string {
  const cleanDir = dir.replace(/\\/g, '/').replace(/\/+$/, '');
  const cleanName = filename.replace(/\\/g, '/').replace(/^\/+/, '');
  return cleanDir ? `${cleanDir}/${cleanName}` : cleanName;
}

/**
 * Generates collision-free destination filename with postfix (e.g. app_copy.yml, app_copy_2.yml)
 */
export function resolvePasteFilename(
  originalName: string,
  existingNames: Set<string>,
  mode: 'copy' | 'cut',
  postfix = '_copy'
): string {
  if (mode === 'cut' && !existingNames.has(originalName)) {
    return originalName;
  }

  const dotIdx = originalName.lastIndexOf('.');
  const hasExt = dotIdx > 0;
  const stem = hasExt ? originalName.slice(0, dotIdx) : originalName;
  const ext = hasExt ? originalName.slice(dotIdx) : '';

  if (mode === 'copy' && !existingNames.has(originalName)) {
    // Still check if user requested postfix on paste when copying; only add postfix on collision OR always?
    // Safe clear UX: if copying into same folder, originalName is in existingNames -> gets _copy; if into new folder, keeps original unless collision or explicit postfix
    return originalName;
  }

  let candidate = `${stem}${postfix}${ext}`;
  let counter = 2;
  while (existingNames.has(candidate)) {
    candidate = `${stem}${postfix}_${counter}${ext}`;
    counter++;
  }
  return candidate;
}

export function extractTargetFilesFromContext(
  target: any,
  globalSelection?: { selectedFiles?: SelectedExplorerItem[]; selectedRootId?: string; currentDir?: string }
): SelectedExplorerItem[] {
  const rawList: SelectedExplorerItem[] =
    (Array.isArray(target?.selectedItems) && target.selectedItems.length > 0 ? target.selectedItems : null) ||
    (Array.isArray(globalSelection?.selectedFiles) && globalSelection!.selectedFiles.length > 0 ? globalSelection!.selectedFiles : null) ||
    (target?.path && !target?.isDir ? [{
      path: target.path,
      name: target.name || target.path.split(/[\\/]/).pop() || '',
      isDir: false,
      root: target.root || globalSelection?.selectedRootId || ''
    }] : []);

  // v1.0 strictly operates on files only
  return rawList.filter(item => !item.isDir && Boolean(item.path));
}

export function resolvePasteDestination(
  target: any,
  globalSelection?: { selectedRootId?: string; currentDir?: string }
): { dir: string; root: string } {
  if (target?.isRoot) {
    return { dir: '', root: target.rootId || target.root || '' };
  }
  if (target?.isDir) {
    return {
      dir: target.path ?? target.currentDir ?? '',
      root: target.root || globalSelection?.selectedRootId || ''
    };
  }
  if (target?.path) {
    return {
      dir: getParentDir(target.path),
      root: target.root || globalSelection?.selectedRootId || ''
    };
  }
  return {
    dir: globalSelection?.currentDir || '',
    root: globalSelection?.selectedRootId || ''
  };
}
