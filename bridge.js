const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("orbit", {
  disconnect: () => ipcRenderer.send("profile-disable"),
  openProfile: () => ipcRenderer.send("profile-open"),
  profile: (f) => ipcRenderer.on("profile-state", (_, a) => f(a)),
  refresh: () => ipcRenderer.send("refresh"),
  today: (n) => ipcRenderer.send("today", n),
  listen: (f) => ipcRenderer.on("data", (_, a) => f(a)),
});
