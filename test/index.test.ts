import { describe, it } from 'node:test';
import assert from 'node:assert';
import { initializePlugin } from '../src/index';

describe('Explorer Plus Plugin Test Suite', () => {
  it('should initialize cleanly without throwing errors', () => {
    assert.doesNotThrow(() => {
      initializePlugin({ id: 'explorer-plus', name: 'Explorer Plus', version: '1.0.0' });
    });
  });

  it('should register clipboard and batch delete context menu items when ConfigStudio API is mocked', () => {
    const items: any[] = [];
    (globalThis as any).ConfigStudio = {
      registerContextMenu: (item: any) => {
        items.push(item);
      }
    };

    initializePlugin({ id: 'explorer-plus', name: 'Explorer Plus', version: '1.0.0' });
    assert.strictEqual(items.length, 4);
    assert.ok(items.some(i => i.id === 'explorer-plus-copy'));
    assert.ok(items.some(i => i.id === 'explorer-plus-cut'));
    assert.ok(items.some(i => i.id === 'explorer-plus-paste'));
  });
});
