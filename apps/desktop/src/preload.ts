import { contextBridge, ipcRenderer } from 'electron';

/**
 * Two things work better through the desktop: questions, after which typing can stop working on
 * Windows, and printing, which has no preview otherwise. The web app itself doesn't notice.
 */
contextBridge.executeInMainWorld({
  func: (confirm: (question: string) => boolean, print: () => void) => {
    window.confirm = (question = '') => confirm(question);
    window.print = print;
  },
  args: [(question: string) => ipcRenderer.sendSync('confirm', question) as boolean, () => ipcRenderer.send('print')],
});
