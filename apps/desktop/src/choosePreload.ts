import { contextBridge, ipcRenderer } from 'electron';

/** For choose.html. Gives back what is wrong, or null if the app opens. */
contextBridge.exposeInMainWorld('choosePlace', (address: string | null) => ipcRenderer.invoke('place', address) as Promise<string | null>);
