import { describe, it } from 'node:test';
import assert from 'node:assert';
import { initializePlugin, deleteSelectedFiles } from '../src/index';

describe('Explorer Plus Plugin Test Suite', () => {
  it('should initialize cleanly without throwing errors', () => {
    assert.doesNotThrow(() => {
      initializePlugin({ id: 'explorer-plus', name: 'Explorer Plus', version: '1.0.1' });
    });
  });

  it('should register clipboard and batch delete context menu items when ConfigStudio API is mocked', () => {
    const items: any[] = [];
    (globalThis as any).ConfigStudio = {
      registerContextMenu: (item: any) => {
        items.push(item);
      }
    };

    initializePlugin({ id: 'explorer-plus', name: 'Explorer Plus', version: '1.0.1' });
    assert.strictEqual(items.length, 4);
    assert.ok(items.some(i => i.id === 'explorer-plus-copy'));
    assert.ok(items.some(i => i.id === 'explorer-plus-cut'));
    assert.ok(items.some(i => i.id === 'explorer-plus-paste'));
  });

  it('should confirm batch delete via ConfigStudio.ui.confirm and abort if declined', async () => {
    let confirmPayload: any = null;
    let fetchCalled = false;
    const prevFetch = globalThis.fetch;
    (globalThis as any).fetch = async () => {
      fetchCalled = true;
      return { ok: true, json: async () => ({}) };
    };
    (globalThis as any).ConfigStudio = {
      ui: {
        confirm: async (opts: any) => {
          confirmPayload = opts;
          return false;
        }
      }
    };

    try {
      await deleteSelectedFiles([
        { path: 'a.yml', name: 'a.yml', isDir: false, root: 'default' },
        { path: 'b.yml', name: 'b.yml', isDir: false, root: 'default' }
      ]);
      assert.ok(confirmPayload);
      assert.strictEqual(confirmPayload.variant, 'danger');
      assert.match(confirmPayload.message, /2 шт\./);
      assert.strictEqual(fetchCalled, false);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
