import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractTargetFilesFromContext,
  getParentDir,
  joinRelativePath,
  resolvePasteDestination,
  resolvePasteFilename
} from '../src/clipboard';

test('Explorer Plus: resolves copy collisions with _copy postfix increments', () => {
  const existing = new Set(['nginx.conf', 'nginx_copy.conf']);
  assert.equal(resolvePasteFilename('nginx.conf', existing, 'copy', '_copy'), 'nginx_copy_2.conf');
  assert.equal(resolvePasteFilename('new.conf', existing, 'copy', '_copy'), 'new.conf');
  assert.equal(resolvePasteFilename('nginx.conf', existing, 'cut', '_copy'), 'nginx_copy_2.conf');
});

test('Explorer Plus: extracts only files (files-only in v1.0) from Ctrl multi-selection', () => {
  const files = extractTargetFilesFromContext({
    selectedItems: [
      { path: 'a.yml', name: 'a.yml', isDir: false, root: 'default' },
      { path: 'subdir', name: 'subdir', isDir: true, root: 'default' },
      { path: 'b.yml', name: 'b.yml', isDir: false, root: 'default' }
    ]
  });
  assert.equal(files.length, 2);
  assert.deepEqual(files.map(f => f.name), ['a.yml', 'b.yml']);
});

test('Explorer Plus: resolves paste target dir from file, folder, or root target', () => {
  assert.equal(getParentDir('configs/app/nginx.conf'), 'configs/app');
  assert.equal(joinRelativePath('configs', 'app_copy.conf'), 'configs/app_copy.conf');
  assert.deepEqual(resolvePasteDestination({ path: 'configs/app.yml', isDir: false, root: 'ws1' }), { dir: 'configs', root: 'ws1' });
  assert.deepEqual(resolvePasteDestination({ path: 'configs/sub', isDir: true, root: 'ws1' }), { dir: 'configs/sub', root: 'ws1' });
  assert.deepEqual(resolvePasteDestination({ isRoot: true, rootId: 'ws2' }), { dir: '', root: 'ws2' });
});
