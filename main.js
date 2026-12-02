"use strict";
var ConfigStudioCustomPlugin = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    confirmBatchDelete: () => confirmBatchDelete,
    deleteSelectedFiles: () => deleteSelectedFiles,
    initializePlugin: () => initializePlugin,
    isExplorerFocusActive: () => isExplorerFocusActive
  });

  // src/clipboard.ts
  function getParentDir(filePath) {
    const norm = filePath.replace(/\\/g, "/").replace(/\/+$/, "");
    const idx = norm.lastIndexOf("/");
    return idx === -1 ? "" : norm.slice(0, idx);
  }
  function joinRelativePath(dir, filename) {
    const cleanDir = dir.replace(/\\/g, "/").replace(/\/+$/, "");
    const cleanName = filename.replace(/\\/g, "/").replace(/^\/+/, "");
    return cleanDir ? `${cleanDir}/${cleanName}` : cleanName;
  }
  function resolvePasteFilename(originalName, existingNames, mode, postfix = "_copy") {
    if (mode === "cut" && !existingNames.has(originalName)) {
      return originalName;
    }
    const dotIdx = originalName.lastIndexOf(".");
    const hasExt = dotIdx > 0;
    const stem = hasExt ? originalName.slice(0, dotIdx) : originalName;
    const ext = hasExt ? originalName.slice(dotIdx) : "";
    if (mode === "copy" && !existingNames.has(originalName)) {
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
  function extractTargetFilesFromContext(target, globalSelection) {
    const rawList = (Array.isArray(target?.selectedItems) && target.selectedItems.length > 0 ? target.selectedItems : null) || (Array.isArray(globalSelection?.selectedFiles) && globalSelection.selectedFiles.length > 0 ? globalSelection.selectedFiles : null) || (target?.path && !target?.isDir ? [{
      path: target.path,
      name: target.name || target.path.split(/[\\/]/).pop() || "",
      isDir: false,
      root: target.root || globalSelection?.selectedRootId || ""
    }] : []);
    return rawList.filter((item) => !item.isDir && Boolean(item.path));
  }
  function resolvePasteDestination(target, globalSelection) {
    if (target?.isRoot) {
      return { dir: "", root: target.rootId || target.root || "" };
    }
    if (target?.isDir) {
      return {
        dir: target.path ?? target.currentDir ?? "",
        root: target.root || globalSelection?.selectedRootId || ""
      };
    }
    if (target?.path) {
      return {
        dir: getParentDir(target.path),
        root: target.root || globalSelection?.selectedRootId || ""
      };
    }
    return {
      dir: globalSelection?.currentDir || "",
      root: globalSelection?.selectedRootId || ""
    };
  }

  // src/index.ts
  var PLUGIN_ID = "explorer-plus";
  var clipboard = null;
  var keydownBound = false;
  async function apiJson(url, opts) {
    const res = await fetch(url, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        "X-ConfigStudio-Web": "1",
        ...opts?.headers || {}
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }
  async function listDirNames(dir, root) {
    const params = new URLSearchParams();
    if (dir) params.set("path", dir);
    if (root && root !== "default") params.set("root", root);
    const data = await apiJson(`/api/fs/tree?${params.toString()}`);
    const items = Array.isArray(data?.items) ? data.items : [];
    return new Set(items.map((i) => i.name).filter(Boolean));
  }
  function getGlobalSelection() {
    return (typeof window !== "undefined" ? window.__CS_EXPLORER_SELECTION__ : void 0) || void 0;
  }
  function setClipboardItems(mode, items) {
    const cs = (typeof window !== "undefined" ? window.ConfigStudio : void 0) || globalThis.ConfigStudio;
    if (items.length === 0) {
      cs?.showNotification?.("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043E\u0434\u0438\u043D \u0438\u043B\u0438 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0444\u0430\u0439\u043B\u043E\u0432 (Ctrl+Click)", "info");
      return;
    }
    clipboard = {
      mode,
      items,
      sourceRoot: items[0].root || getGlobalSelection()?.selectedRootId || ""
    };
    const verb = mode === "copy" ? "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0432 \u0431\u0443\u0444\u0435\u0440" : "\u0412\u044B\u0440\u0435\u0437\u0430\u043D\u043E \u0432 \u0431\u0443\u0444\u0435\u0440";
    cs?.showNotification?.(`${verb}: ${items.length} \u0444\u0430\u0439\u043B(\u043E\u0432)`, "info");
  }
  async function pasteClipboard(target) {
    const cs = (typeof window !== "undefined" ? window.ConfigStudio : void 0) || globalThis.ConfigStudio;
    if (!clipboard || clipboard.items.length === 0) {
      cs?.showNotification?.("\u0411\u0443\u0444\u0435\u0440 \u043E\u0431\u043C\u0435\u043D\u0430 \u043F\u0440\u043E\u0432\u043E\u0434\u043D\u0438\u043A\u0430 \u043F\u0443\u0441\u0442", "info");
      return;
    }
    const dest = resolvePasteDestination(target, getGlobalSelection());
    const settings = await cs?.getPluginSettings?.(PLUGIN_ID).catch(() => ({})) || {};
    const postfix = settings.pastePostfix || "_copy";
    const existingNames = await listDirNames(dest.dir, dest.root).catch(() => /* @__PURE__ */ new Set());
    let doneCount = 0;
    for (const item of clipboard.items) {
      const baseName = item.name || item.path.split(/[\\/]/).pop() || "file";
      const destFilename = resolvePasteFilename(baseName, existingNames, clipboard.mode, postfix);
      existingNames.add(destFilename);
      const destPath = joinRelativePath(dest.dir, destFilename);
      if (clipboard.mode === "cut" && (item.root || "") === (dest.root || "")) {
        if (item.path !== destPath) {
          await apiJson("/api/fs/rename", {
            method: "POST",
            body: JSON.stringify({ root: dest.root, oldPath: item.path, newPath: destPath })
          });
        }
        doneCount++;
      } else {
        const params = new URLSearchParams({ path: item.path });
        if (item.root && item.root !== "default") params.set("root", item.root);
        const fileData = await apiJson(`/api/fs/file?${params.toString()}`);
        await apiJson("/api/fs/create", {
          method: "POST",
          body: JSON.stringify({ root: dest.root, path: destPath, isDir: false })
        });
        await apiJson("/api/fs/file", {
          method: "POST",
          body: JSON.stringify({
            root: dest.root,
            path: destPath,
            content: fileData.content ?? "",
            backup: false,
            force: true
          })
        });
        if (clipboard.mode === "cut") {
          await apiJson("/api/fs/delete", {
            method: "DELETE",
            body: JSON.stringify({ root: item.root || "", path: item.path })
          });
        }
        doneCount++;
      }
    }
    if (clipboard.mode === "cut") {
      clipboard = null;
    }
    await cs?.refreshFiles?.();
    cs?.showNotification?.(`\u0412\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043E \u0444\u0430\u0439\u043B\u043E\u0432: ${doneCount}`, "success");
  }
  async function confirmBatchDelete(cs, count) {
    const message = `\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0444\u0430\u0439\u043B\u044B (${count} \u0448\u0442.)?`;
    if (typeof cs?.ui?.confirm === "function") {
      return Boolean(await cs.ui.confirm({
        title: "\u0423\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u0444\u0430\u0439\u043B\u043E\u0432",
        message,
        confirmText: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C",
        cancelText: "\u041E\u0442\u043C\u0435\u043D\u0430",
        variant: "danger"
      }));
    }
    return typeof window !== "undefined" && typeof window.confirm === "function" ? window.confirm(message) : false;
  }
  async function deleteSelectedFiles(items) {
    const cs = (typeof window !== "undefined" ? window.ConfigStudio : void 0) || globalThis.ConfigStudio;
    if (items.length === 0) return;
    const confirmed = await confirmBatchDelete(cs, items.length);
    if (!confirmed) return;
    for (const item of items) {
      await apiJson("/api/fs/delete", {
        method: "DELETE",
        body: JSON.stringify({ root: item.root || "", path: item.path })
      });
    }
    await cs?.refreshFiles?.();
    cs?.showNotification?.(`\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0444\u0430\u0439\u043B\u043E\u0432: ${items.length}`, "info");
  }
  function isExplorerFocusActive() {
    if (typeof document === "undefined") return false;
    const active = document.activeElement;
    if (!active) return false;
    if (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable) return false;
    if (active.closest(".monaco-editor")) return false;
    return Boolean(active.closest('[data-cs-explorer="true"]'));
  }
  function initializePlugin(manifest) {
    const cs = (typeof window !== "undefined" ? window.ConfigStudio : void 0) || globalThis.ConfigStudio;
    if (!cs) {
      console.warn("[Explorer Plus] ConfigStudio API not found.");
      return;
    }
    cs.registerContextMenu?.({
      id: "explorer-plus-copy",
      pluginId: manifest?.id || PLUGIN_ID,
      label: "\u{1F4CB} \u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0444\u0430\u0439\u043B(\u044B)",
      group: "clipboard",
      order: 10,
      shortcut: "Ctrl+C",
      isVisible: (target) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 0,
      onClick: (target) => setClipboardItems("copy", extractTargetFilesFromContext(target, getGlobalSelection()))
    });
    cs.registerContextMenu?.({
      id: "explorer-plus-cut",
      pluginId: manifest?.id || PLUGIN_ID,
      label: "\u2702\uFE0F \u0412\u044B\u0440\u0435\u0437\u0430\u0442\u044C \u0444\u0430\u0439\u043B(\u044B)",
      group: "clipboard",
      order: 20,
      shortcut: "Ctrl+X",
      isVisible: (target) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 0,
      onClick: (target) => setClipboardItems("cut", extractTargetFilesFromContext(target, getGlobalSelection()))
    });
    cs.registerContextMenu?.({
      id: "explorer-plus-paste",
      pluginId: manifest?.id || PLUGIN_ID,
      label: "\u{1F4E5} \u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0444\u0430\u0439\u043B(\u044B)",
      group: "clipboard",
      order: 30,
      shortcut: "Ctrl+V",
      isVisible: () => Boolean(clipboard && clipboard.items.length > 0),
      onClick: (target) => pasteClipboard(target).catch((err) => cs.showNotification?.(err.message, "error"))
    });
    cs.registerContextMenu?.({
      id: "explorer-plus-batch-delete",
      pluginId: manifest?.id || PLUGIN_ID,
      label: "\u{1F5D1}\uFE0F \u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 (Ctrl+Click)",
      group: "danger",
      order: 90,
      isVisible: (target) => extractTargetFilesFromContext(target, getGlobalSelection()).length > 1,
      onClick: (target) => deleteSelectedFiles(extractTargetFilesFromContext(target, getGlobalSelection())).catch((err) => cs.showNotification?.(err.message, "error"))
    });
    if (typeof window !== "undefined" && !keydownBound) {
      keydownBound = true;
      window.addEventListener("keydown", (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
        if (!isExplorerFocusActive()) return;
        const key = e.key.toLowerCase();
        if (key === "c") {
          const items = extractTargetFilesFromContext(null, getGlobalSelection());
          if (items.length > 0) {
            e.preventDefault();
            setClipboardItems("copy", items);
          }
        } else if (key === "x") {
          const items = extractTargetFilesFromContext(null, getGlobalSelection());
          if (items.length > 0) {
            e.preventDefault();
            setClipboardItems("cut", items);
          }
        } else if (key === "v") {
          if (clipboard && clipboard.items.length > 0) {
            e.preventDefault();
            pasteClipboard().catch((err) => cs.showNotification?.(err.message, "error"));
          }
        }
      });
    }
    console.log("[Explorer Plus v1.0.0] Loaded.");
  }
  if (typeof window !== "undefined") {
    initializePlugin();
  }
  return __toCommonJS(index_exports);
})();
