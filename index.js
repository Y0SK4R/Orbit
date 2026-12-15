const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  Notification,
  nativeImage,
} = require("electron");
const path = require("path"),
  { Worker } = require("worker_threads");
let win, tray, worker, busy, quitting, lastAlert;
app.setName("Orbit");
app.commandLine.appendSwitch("disable-background-networking");
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const show = () => {
    win.show();
    win.focus();
  };
  app.on("second-instance", () => win && show());
  app.on("before-quit", () => (quitting = true));
  app.whenReady().then(() => {
    const icon = nativeImage.createFromPath(path.join(__dirname, "orbit.png"));
    win = new BrowserWindow({
      width: 1160,
      height: 940,
      minWidth: 740,
      minHeight: 650,
      backgroundColor: "#06070c",
      icon,
      show: !process.argv.includes("--tray"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "bridge.js"),
        sandbox: true,
      },
    });
    win.on("close", (e) => {
      if (!quitting) {
        e.preventDefault();
        win.hide();
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    tray = new Tray(icon);
    tray.on("click", show);
    const startup = () =>
      app.getLoginItemSettings({ args: ["--tray"] }).openAtLogin;
    function menu(label) {
      tray.setToolTip("Orbit • " + label);
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label, enabled: false },
          { label: "Open Orbit", click: show },
          { label: "Refresh", click: refresh },
          {
            label: "Run at login",
            type: "checkbox",
            checked: startup(),
            click: (item) =>
              app.setLoginItemSettings({
                openAtLogin: item.checked,
                args: ["--tray"],
              }),
          },
          { label: "Quit Orbit", click: () => app.quit() },
        ]),
      );
    }
    function refresh() {
      if (!busy) {
        busy = true;
        worker.postMessage(1);
      }
    }
    if (process.argv.includes("--enable-startup"))
      app.setLoginItemSettings({ openAtLogin: true, args: ["--tray"] });
    menu("Reading activity…");
    worker = new Worker(path.join(__dirname, "scan.js"));
    worker.on("message", (data) => {
      busy = false;
      let l = data.limit;
      if (
        l?.used_percent >= 80 &&
        l.resets_at > Date.now() / 1000 &&
        lastAlert !== l.resets_at
      ) {
        lastAlert = l.resets_at;
        new Notification({
          title: "Orbit • Codex",
          body: l.used_percent + "% used in the latest recorded window",
          icon,
        }).show();
      }
      win.webContents.send("data", data);
    });
    ipcMain.on("refresh", refresh);
    ipcMain.on("today", (_, n) => {
      if (Number.isFinite(n))
        menu(n.toLocaleString() + " tokens today · current view");
    });
    require("./profile-sync").install(win);
    win.loadFile("index.html");
    setInterval(refresh, 60000);
  });
}
