const endpoint = "https://chatgpt.com/profile";
function extract(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  const token = "\\d[\\d,.]*(?:\\s?[kmbt])?";
  const duration =
    "(?:\\d+\\s*(?:days?|hours?|minutes?|seconds?|[dhms])\\s*){1,4}";
  const days = "\\d[\\d,]*\\s*(?:days?|d)";
  const specs = [
    ["lifetime tokens", token],
    ["peak tokens", token],
    ["longest task", duration],
    ["longest streak", days],
    ["current streak", days],
  ];
  function match(reverse) {
    return specs.map(([label, format]) => {
      const re = new RegExp(
        reverse
          ? "\\b" + label + "\\s*:?\\s*(" + format + ")\\b"
          : "\\b(" + format + ")\\s*" + label + "\\b",
        "ig",
      );
      const hits = [...clean.matchAll(re)].map((m) => m[1].trim());
      return new Set(hits).size === 1 ? hits[0] : null;
    });
  }
  const alternatives = [match(false), match(true)].filter((a) => a[0] && a[4]);
  if (!alternatives.length) return null;
  const best = alternatives.sort(
    (a, b) => b.filter(Boolean).length - a.filter(Boolean).length,
  )[0];
  if (
    best[3] &&
    parseInt(best[4].replaceAll(",", "")) >
      parseInt(best[3].replaceAll(",", ""))
  )
    return null;
  return best;
}
function isProfile(url) {
  try {
    const u = new URL(url);
    return (
      u.origin === "https://chatgpt.com" && /^\/profile\/?$/.test(u.pathname)
    );
  } catch {
    return false;
  }
}
function install(win) {
  const { BrowserWindow, ipcMain, session, app } = require("electron");
  const partition = "persist:orbit-profile";
  const ses = session.fromPartition(partition);
  ses.setPermissionRequestHandler((w, p, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  let browser,
    closing = false,
    checking = false,
    deadline = 0,
    latest = { status: "Local mode" };
  function notify(status, values) {
    if (!browser && status !== "Local mode") return;
    latest = { status, values, at: Date.now() };
    if (!win.isDestroyed()) win.webContents.send("profile-state", latest);
  }
  function create() {
    browser = new BrowserWindow({
      show: false,
      width: 1050,
      height: 790,
      autoHideMenuBar: true,
      webPreferences: {
        partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    const wc = browser.webContents;
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    browser.on("close", (e) => {
      if (!closing) {
        e.preventDefault();
        browser.hide();
        refresh();
      }
    });
    wc.on("page-title-updated", (e) => e.preventDefault());
    wc.on("did-navigate", (_, url) => {
      try {
        browser.setTitle("Orbit • " + new URL(url).origin);
      } catch {}
    });
    wc.on("did-finish-load", () => {
      deadline = Date.now() + 20000;
    });
    wc.on("did-navigate-in-page", () => {
      deadline = Date.now() + 20000;
    });
    wc.on("did-fail-load", (_, code, reason, url, main) => {
      if (main && code !== -3)
        notify("Connection failed · retrying automatically");
    });
  }
  function refresh() {
    if (!browser || closing || browser.isVisible()) return;
    deadline = Date.now() + 30000;
    browser
      .loadURL(endpoint)
      .catch(
        () => browser && notify("Connection failed · retrying automatically"),
      );
  }
  async function read() {
    if (
      !browser ||
      closing ||
      checking ||
      (!browser.isVisible() && Date.now() > deadline)
    )
      return;
    const wc = browser.webContents;
    if (wc.isLoadingMainFrame()) {
      if (deadline && Date.now() > deadline - 2500)
        notify("Profile refresh timed out");
      return;
    }
    checking = true;
    try {
      const url = wc.getURL();
      if (!isProfile(url)) {
        if (
          url &&
          url !== "about:blank" &&
          latest.status !== "Sign in to ChatGPT"
        )
          notify("Sign in to ChatGPT");
        return;
      }
      const result = await wc.executeJavaScript(
        "(" +
          isProfile.toString() +
          ")(location.href) ? (" +
          extract.toString() +
          ")(document.body.innerText) : null",
      );
      if (!browser || !isProfile(wc.getURL())) return;
      if (result) {
        if (
          !latest.values ||
          JSON.stringify(result) !== JSON.stringify(latest.values) ||
          deadline > 0
        )
          notify("Synced", result);
        deadline = 0;
      } else if (Date.now() > deadline - 3000 && !latest.values)
        notify("Open profile · check sign-in and visible stats");
      else if (
        !result &&
        latest.values &&
        deadline > 0 &&
        Date.now() > deadline - 3000
      )
        notify("Profile stats unavailable");
    } catch {
      if (browser) notify("Waiting for profile");
    } finally {
      checking = false;
    }
  }
  app.on("before-quit", () => {
    closing = true;
  });
  const fs = require("fs");
  const flag = require("path").join(app.getPath("userData"), "profile-enabled");
  function enable() {
    if (!browser) create();
    notify("Connecting…");
    fs.writeFileSync(flag, "enabled");
    refresh();
  }
  ipcMain.on("profile-disable", async (e) => {
    if (e.sender !== win.webContents) return;
    try {
      fs.unlinkSync(flag);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
    if (browser) {
      browser.destroy();
      browser = null;
    }
    await ses.clearStorageData();
    notify("Local mode");
  });
  ipcMain.on("profile-open", (e) => {
    if (e.sender !== win.webContents) return;
    if (!browser) enable();
    else if (
      !browser.isVisible() &&
      !isProfile(browser.webContents.getURL()) &&
      !browser.webContents.isLoading()
    )
      refresh();
    browser.show();
    browser.focus();
  });
  win.webContents.on("did-finish-load", () =>
    win.webContents.send("profile-state", latest),
  );
  if (fs.existsSync(flag) || process.argv.includes("--connect-profile"))
    enable();
  if (process.argv.includes("--connect-profile")) {
    browser.show();
    browser.focus();
  }
  setInterval(read, 2000);
  setInterval(refresh, 300000);
}
module.exports = { extract, isProfile, install };
