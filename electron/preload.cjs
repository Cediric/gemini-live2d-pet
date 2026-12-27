'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') {
    return () => {};
  }
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

/** @type {import('../src/companion/types').GeminiPetBridgeAPI} */
const geminiPetAPI = {
  // Window & Transparent Pet Controls
  setMousePassthrough(passthrough, ctrlUnlockArmed) {
    ipcRenderer.send('pet:set-passthrough', Boolean(passthrough), Boolean(ctrlUnlockArmed));
  },
  startDrag() {
    ipcRenderer.send('pet:drag-start');
  },
  dragMove() {
    ipcRenderer.send('pet:drag-move');
  },
  endDrag() {
    ipcRenderer.send('pet:drag-end');
  },
  wheelZoom(deltaY) {
    ipcRenderer.send('pet:wheel-zoom', Number(deltaY) || 0);
  },
  startResize() {
    ipcRenderer.send('pet:resize-start');
  },
  resizeMove() {
    ipcRenderer.send('pet:resize-move');
  },
  endResize() {
    ipcRenderer.send('pet:resize-end');
  },
  resetBounds() {
    ipcRenderer.send('pet:reset-bounds');
  },
  setVisible(visible) {
    ipcRenderer.send('pet:set-visible', Boolean(visible));
  },
  setClickThroughLocked(locked) {
    ipcRenderer.send('pet:set-locked', Boolean(locked));
  },
  showContextMenu() {
    ipcRenderer.send('pet:show-context-menu');
  },
  openConsole(tab) {
    ipcRenderer.send('pet:open-console', typeof tab === 'string' && tab.trim() ? tab.trim() : 'chat');
  },
  closeConsole() {
    ipcRenderer.send('pet:close-console');
  },
  closePet() {
    ipcRenderer.send('pet:close');
  },

  // Companion Core State & Config
  listAcpModels(options) {
    return ipcRenderer.invoke('companion:list-acp-models', options);
  },
  getStateBundle() {
    return ipcRenderer.invoke('companion:get-state-bundle');
  },
  updateConfig(patch) {
    return ipcRenderer.invoke('companion:update-config', patch);
  },
  testApiConnection(override) {
    return ipcRenderer.invoke('companion:test-api', override);
  },
  getApiUsage() {
    return ipcRenderer.invoke('companion:get-api-usage');
  },

  // AI Brain Chat & Interactions
  sendChat(payload) {
    return ipcRenderer.invoke('companion:send-chat', payload);
  },
  triggerTouch(payload) {
    return ipcRenderer.invoke('companion:trigger-touch', payload);
  },
  feedTreat(treatId) {
    return ipcRenderer.invoke('companion:feed-treat', treatId);
  },
  playMiniGame(game, payload) {
    return ipcRenderer.invoke('companion:play-minigame', game, payload);
  },
  triggerScreenObserve(promptHint) {
    return ipcRenderer.invoke('companion:trigger-screen-observe', promptHint);
  },
  observeActiveWindow(promptHint) {
    return ipcRenderer.invoke('companion:observe-active-window', promptHint);
  },
  generateDailyDiary() {
    return ipcRenderer.invoke('companion:generate-diary');
  },
  clearChatHistory() {
    return ipcRenderer.invoke('companion:clear-chat');
  },

  // Screen Vision Controls
  getScreenContext() {
    return ipcRenderer.invoke('vision:get-context');
  },
  captureScreenPreview() {
    return ipcRenderer.invoke('vision:capture-preview');
  },
  captureActiveWindowPreview(bounds) {
    return ipcRenderer.invoke('vision:capture-active-window-preview', bounds);
  },

  // Shared Memory Controls
  getSharedMemory() {
    return ipcRenderer.invoke('memory:get-snapshot');
  },
  addMemory(entry) {
    return ipcRenderer.invoke('memory:add', entry);
  },
  deleteMemory(id) {
    return ipcRenderer.invoke('memory:delete', id);
  },
  saveSharedMemoryMarkdown(markdown) {
    return ipcRenderer.invoke('memory:save-markdown', markdown);
  },
  syncSharedMemoryNow() {
    return ipcRenderer.invoke('memory:sync-now');
  },
  openMemoryFolder() {
    return ipcRenderer.invoke('memory:open-folder');
  },
  pickExternalSyncFile() {
    return ipcRenderer.invoke('memory:pick-sync-file');
  },
  pickExternalMemoryFile() {
    return ipcRenderer.invoke('memory:pick-external-file');
  },
  syncCloudMemoryNow(opts) {
    return ipcRenderer.invoke('memory:sync-cloud-now', opts);
  },

  // TTS Synthesis
  synthesizeSpeech(text, expressionOrOptions) {
    return ipcRenderer.invoke('tts:synthesize', text, expressionOrOptions);
  },
  getTtsBankStatus() {
    return ipcRenderer.invoke('tts:bank-status');
  },

  // Desktop World (Screen-World-As-Home) Controls
  getWorldState() {
    return ipcRenderer.invoke('world:get-state');
  },
  getHabitat() {
    return ipcRenderer.invoke('world:get-habitat');
  },
  commandWorld(cmd, opts) {
    return ipcRenderer.invoke('world:command', cmd, opts);
  },
  setOutfit(outfitId, opts) {
    return ipcRenderer.invoke('world:set-outfit', outfitId, opts);
  },
  startFocusTimer(minutes, label) {
    return ipcRenderer.invoke('world:start-focus-timer', minutes, label);
  },
  stopFocusTimer(completed) {
    return ipcRenderer.invoke('world:stop-focus-timer', Boolean(completed));
  },
  addReminder(payload) {
    return ipcRenderer.invoke('world:add-reminder', payload);
  },
  listReminders(opts) {
    return ipcRenderer.invoke('world:list-reminders', opts);
  },
  deleteReminder(id) {
    return ipcRenderer.invoke('world:delete-reminder', id);
  },
  dismissClipboardOffer(offerId) {
    return ipcRenderer.invoke('world:dismiss-clipboard-offer', offerId);
  },
  handleDroppedFile(payload) {
    const safe = payload && typeof payload === 'object' ? { ...payload } : {};
    if (
      !safe.filePath &&
      safe.file &&
      webUtils &&
      typeof webUtils.getPathForFile === 'function'
    ) {
      try {
        const resolvedPath = webUtils.getPathForFile(safe.file);
        if (resolvedPath) {
          safe.filePath = resolvedPath;
        }
      } catch {
        // Ignore if payload.file is not an OS-backed File object
      }
    }
    if ('file' in safe) {
      delete safe.file;
    }
    return ipcRenderer.invoke('world:handle-dropped-file', safe);
  },
  getPathForFile(file) {
    if (!file || !webUtils || typeof webUtils.getPathForFile !== 'function') {
      return '';
    }
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  analyzeClipboardOffer(text, meta) {
    return ipcRenderer.invoke('world:analyze-clipboard', text, meta);
  },

  // Real-time Event Subscriptions (Main -> Renderer)
  onCursorTick(cb) {
    return subscribe('pet:cursor-tick', cb);
  },
  onProactiveReply(cb) {
    return subscribe('companion:proactive-reply', cb);
  },
  onScreenContextUpdate(cb) {
    return subscribe('companion:screen-context', cb);
  },
  onVitalsUpdate(cb) {
    return subscribe('companion:vitals', cb);
  },
  onConfigUpdate(cb) {
    return subscribe('companion:config', cb);
  },
  onMemoryUpdate(cb) {
    return subscribe('companion:memory', cb);
  },
  onWorldState(cb) {
    return subscribe('world:state-update', cb);
  },
  onHabitat(cb) {
    return subscribe('pet:habitat', cb);
  },
  onOutfitChange(cb) {
    return subscribe('pet:outfit-change', cb);
  },
  onWorldEvent(cb) {
    return subscribe('world:event', cb);
  },
  onMainAction(cb) {
    return subscribe('pet:main-action', cb);
  },
};

contextBridge.exposeInMainWorld('geminiPetAPI', geminiPetAPI);
