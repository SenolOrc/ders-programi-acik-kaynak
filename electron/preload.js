'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  hesap: {
    baslat: (state,opt) => ipcRenderer.invoke('hesap:baslat',state,opt),
    durdur: () => ipcRenderer.invoke('hesap:durdur'),
  },
  project: {
    autosave: (data) => ipcRenderer.invoke('project:autosave', data),
    loadAutosave: () => ipcRenderer.invoke('project:loadAutosave'),
    saveAs: (data, suggestedName) => ipcRenderer.invoke('project:saveAs', { data, suggestedName }),
    open: backup => ipcRenderer.invoke('project:open', !!backup),
    backup: (data, not) => ipcRenderer.invoke('project:backup', data, not),
    listBackups: () => ipcRenderer.invoke('project:listBackups'),
    loadBackup: (name) => ipcRenderer.invoke('project:loadBackup', name),
    deleteBackup: (name) => ipcRenderer.invoke('project:deleteBackup', name),
  },
  file: {
    openText: (title, extensions) => ipcRenderer.invoke('file:openText', { title, extensions }),
    saveText: (text, defaultName, ext) => ipcRenderer.invoke('file:saveText', { text, defaultName, ext }),
  },
  pdf: {
    discard: paths => ipcRenderer.invoke('pdf:discard', paths),
    saveSingle: (html, defaultName, landscape) => ipcRenderer.invoke('pdf:saveSingle', { html, defaultName, landscape }),
    saveMany: (items, folderName, landscape) => ipcRenderer.invoke('pdf:saveMany', { items, folderName, landscape }),
    toTemp: (items, landscape) => ipcRenderer.invoke('pdf:toTemp', { items, landscape }),
  },
  print: {
    html: (html, landscape) => ipcRenderer.invoke('print:html', { html, landscape }),
  },
  shellOpen: (p) => ipcRenderer.invoke('shell:openPath', p),
  shellShow: (p) => ipcRenderer.invoke('shell:showItem', p),
  wa: {
    phones: (numbers, code) => ipcRenderer.invoke('wa:phones', numbers, code),
    open: () => ipcRenderer.invoke('wa:open'),
    status: () => ipcRenderer.invoke('wa:status'),
    logout: () => ipcRenderer.invoke('wa:logout'),
    send: (payload) => ipcRenderer.invoke('wa:send', payload),
    cancel: () => ipcRenderer.invoke('wa:cancel'),
  },
  on: (channel, cb) => {
    const allowed = ['pdf:progress', 'wa:progress', 'wa:status',
      'hesap:durum', 'menu:restore', 'menu:reload', 'menu:new', 'menu:open', 'menu:save', 'menu:help'];
    if (!allowed.includes(channel)) return () => {};
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },
});
