const $ = (id) => document.getElementById(id);
const providers = ["ChatGPT", "Claude", "Gemini"],
  colors = ["#51edc7", "#ffa175", "#80aaff"];
const compact = (n) =>
  n.toLocaleString("en", { notation: "compact", maximumFractionDigits: 1 });
const sum = (a) => a.reduce((s, r) => s + r.n, 0);
const day = (t) => {
  let d = new Date(t);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const D = 86400000,
  today = () => day(Date.now());
let data = { rows: [] },
  extra = [],
  filter = "",
  mode = "Daily";
try {
  const saved = JSON.parse(localStorage.extra || "[]");
  if (Array.isArray(saved))
    extra = saved.filter(
      (r) =>
        r &&
        providers.includes(r.p) &&
        Number.isSafeInteger(r.n) &&
        r.n > 0 &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.d),
    );
} catch {}
function node(parent, tag, text = "", cls = "") {
  let el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  parent.append(el);
  return el;
}
function row(parent, label, value) {
  let el = node(parent, "div", label, "row");
  node(el, "span", value);
  return el;
}
function render() {
  if (!data.accounts) return;
  let account = $("account"),
    sel = account.value || localStorage.codexScope || "All accounts";
  account.replaceChildren();
  for (let label of ["All accounts", ...data.accounts])
    node(account, "option", label);
  if (data.accounts.includes(sel)) account.value = sel;
  $("account").parentElement.hidden = !!filter && filter !== "ChatGPT";
  $("chartTitle").textContent =
    (filter === "ChatGPT" ? "Codex" : filter || "Combined") + " activity";
  $("reset").classList.toggle("on", !filter);
  let scope = (r) => !account.selectedIndex || r.account === account.value;
  let base = data.rows.filter((r) => r.p !== "ChatGPT" || scope(r));
  let metric = ($("metric").selectedIndex = Number(localStorage.metric || 0));
  $("manual").disabled = !!metric;
  $("manual").checked = !metric && localStorage.manual === "true";
  let all = metric
    ? base
        .filter((r) => r.d)
        .map((r) => ({ ...r, n: metric === 1 ? r.n - r.cached : r.out }))
        .filter((r) => r.n > 0)
    : base.concat($("manual").checked ? extra : []);
  let a = all.filter((r) => !filter || filter === r.p);
  let raw = base.filter((r) => !filter || filter === r.p);
  let dated = a.filter((r) => r.d),
    unknown = sum(raw.filter((r) => !r.d));
  let dates = dated.map((r) => r.d).sort();
  $("coverage").textContent =
    (dates.length
      ? "Local activity · " + dates[0] + " to " + dates.at(-1)
      : "No activity found. Start a supported CLI or use Add usage.") +
    (unknown
      ? " · " +
        unknown.toLocaleString() +
        " tokens lack dates and breakdowns. Included only in processed totals."
      : "") +
    ($("manual").checked ? " · Manual entries included" : "");
  let turns = data.turns.filter(scope);
  let longest = (status) =>
    Math.max(
      0,
      ...turns.filter((r) => !status || r.status === status).map((r) => r.ms),
    );
  let elapsed = (ms) =>
    ms
      ? Math.floor(ms / 3600000) +
        "h " +
        (Math.floor(ms / 60000) % 60) +
        "m " +
        (Math.floor(ms / 1000) % 60) +
        "s"
      : "—";
  orbit.today(sum(a.filter((r) => r.d === today())));
  $("name").textContent = localStorage.person?.trim() || "Orbit";
  $("handle").textContent = localStorage.user?.trim() || "Local dashboard";
  $("avatar").textContent = $("name")
    .textContent.trim()
    .split(/\s+/)
    .filter((v, i, x) => !i || i === x.length - 1)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  let days = {},
    sessions = {},
    models = new Map();
  for (let r of a) {
    if (r.d) days[r.d] = (days[r.d] || 0) + r.n;
    if (r.s === undefined) continue;
    let range = (sessions[r.s] ??= [r.t, r.t]);
    range[0] = Math.min(range[0], r.t);
    range[1] = Math.max(range[1], r.t);
    if (!r.model) continue;
    let m = r.model === "ChatGPT" ? "Codex · unknown model" : r.model;
    models.set(m, (models.get(m) || 0) + r.n);
  }
  let best = 0,
    run = 0,
    last = 0;
  for (let d of Object.keys(days).sort()) {
    let t = Date.parse(d);
    run = t - last === D ? run + 1 : 1;
    best = Math.max(best, run);
    last = t;
  }
  let gap = last;
  while (days[new Date(gap).toISOString().slice(0, 10)]) gap -= D;
  if (
    dates.length &&
    gap > Date.parse(dates[0]) &&
    Date.parse(today()) - last <= D
  )
    $("coverage").textContent +=
      " · Last gap " + new Date(gap).toISOString().slice(0, 10);
  let duration = filter && filter !== "ChatGPT" ? 0 : longest();

  let est = sum(a.filter((r) => r.estimate));
  $("stats").replaceChildren();
  for (let [label, val] of [
    ["PC tokens", a.length ? (est ? "≈ " : "") + compact(sum(a)) : "—"],
    [
      "Peak dated day",
      dated.length
        ? (est ? "≈ " : "") + compact(Math.max(...Object.values(days)))
        : "—",
    ],
    ["Codex · longest turn", elapsed(duration)],
    ["Longest streak", dated.length ? best + "d" : "—"],
    [
      "Current streak",
      !dated.length ? "—" : (Date.parse(today()) - last <= D ? run : 0) + "d",
    ],
  ]) {
    let box = node($("stats"), "div");
    node(box, "b", val);
    box.append(label);
    if (label === "PC tokens") box.title = sum(a).toLocaleString();
  }
  $("cards").replaceChildren();
  providers.forEach((p, i) => {
    let rows = all.filter((r) => r.p === p),
      card = node(
        $("cards"),
        "button",
        "",
        "card " + (filter === p ? "on" : ""),
      );
    card.style.setProperty("--c", colors[i]);
    card.onclick = () => {
      filter = filter === p ? "" : p;
      render();
    };
    node(card, "small", [account.value, "Claude Code", "Gemini CLI"][i]);
    card.append(["ChatGPT", "Claude", "Gemini"][i]);
    node(
      card,
      "b",
      rows.length
        ? (rows.some((r) => r.estimate) ? "≈ " : "") + compact(sum(rows))
        : "No data",
    );
    node(
      card,
      "span",
      rows.length
        ? sum(rows).toLocaleString() + " tokens"
        : "No matching records",
    );
    let v = Array.from({ length: 30 }, (_, j) =>
      sum(rows.filter((r) => r.d === day(Date.now() - (29 - j) * D))),
    );
    let pts = v
      .map((n, j) => j * 8 + "," + (43 - (39 * n) / Math.max(1, ...v)))
      .join(" ");
    if (rows.length)
      card.insertAdjacentHTML(
        "beforeend",
        '<svg viewBox="0 0 232 48"><polyline pathLength="1" points="' +
          pts +
          '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
      );
    if (!rows.length) node(card, "div", "✧", "empty");
    card.title = sum(rows).toLocaleString() + " tokens • Last 30 days shown";
  });
  let year = $("year"),
    selected = year.value;
  year.replaceChildren();
  for (let y of [
    ...new Set(
      [today(), ...all.filter((r) => r.d).map((r) => r.d)].map((d) =>
        d.slice(0, 4),
      ),
    ),
  ]
    .sort()
    .reverse())
    node(year, "option", y);
  if ([...year.options].some((x) => x.value === selected))
    year.value = selected;
  const start = Date.UTC(+year.value, 0, 1),
    end = Date.UTC(+year.value + 1, 0, 1),
    offset = new Date(start).getUTCDay(),
    cols = Math.ceil(((end - start) / D + offset) / 7);
  let cells = [],
    running = 0;
  for (let j = 0; j < cols * 7; j++) {
    let t = start + (j - offset) * D,
      d = new Date(t).toISOString().slice(0, 10);
    if (t < start || t >= end || d > today()) continue;
    let n = days[d] || 0;
    running += n;
    if (mode === "Weekly") {
      let k = Math.floor(j / 7);
      cells[k] ??= { d: "Week of " + d, n: 0, j: k };
      cells[k].n += n;
    } else cells.push({ d, n: mode === "Daily" ? n : running, j });
  }
  let grid = $("grid");
  grid.replaceChildren();
  grid.style.gridTemplateColumns = "repeat(" + cols + ",1fr)";
  let max = Math.max(1, ...cells.map((c) => c.n));
  $("hover").textContent =
    "Hover for counts • " +
    (filter || "All providers") +
    (est ? " • Includes estimates" : "");
  for (let c of cells) {
    let el = node(grid, "i"),
      weekly = mode === "Weekly";
    el.style.gridColumn = 1 + (weekly ? c.j : Math.floor(c.j / 7));
    el.style.gridRow = weekly ? 1 : 1 + (c.j % 7);
    if (weekly) el.style.aspectRatio = "1/6";
    if (c.n) el.classList.add("lit");
    if (c.n)
      el.style.background =
        "hsl(" +
        (218 - 32 * Math.sqrt(c.n / max)) +
        " 92% " +
        (26 + 42 * Math.sqrt(c.n / max)) +
        "%)";
    el.onmouseenter = () =>
      ($("hover").textContent = c.d + " • " + c.n.toLocaleString() + " tokens");
  }
  $("months").replaceChildren();
  for (let m of "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "))
    node($("months"), "span", m);
  for (let b of $("modes").children) {
    b.classList.toggle("on", b.textContent === mode);
    b.onclick = () => {
      mode = b.textContent;
      render();
    };
  }
  $("models").replaceChildren();
  for (let [m, n] of [...models].sort((x, y) => y[1] - x[1]).slice(0, 5)) {
    row($("models"), m, compact(n));
    node($("models"), "article").style.width = (100 * n) / sum(a) + "%";
  }
  if (!models.size) $("models").textContent = "No model records yet";
  let box = $("insights");
  box.replaceChildren();
  const fmt = (n) => n.toLocaleString();
  let known = raw.filter((r) => r.d),
    cached = known.reduce((n, r) => n + r.cached, 0),
    output = known.reduce((n, r) => n + r.out, 0);
  if (filter === "ChatGPT" || !filter) {
    for (let label of data.accounts)
      row(
        box,
        "Codex · " + label + " · processed on PC",
        fmt(sum(data.rows.filter((r) => r.account === label))),
      );
  }
  row(box, "Local processed · all token types", fmt(sum(raw)));
  row(box, "Input excluding cache reads", fmt(sum(known) - cached - output));
  row(box, "Cache reads", fmt(cached));
  row(box, "Output including reasoning", fmt(output));
  if (unknown) row(box, "Unclassified · missing event details", fmt(unknown));
  if (duration) {
    row(box, "Longest completed Codex turn", elapsed(longest("completed")));
    row(box, "Longest interrupted Codex turn", elapsed(longest("interrupted")));
  }
  row(box, "Local sessions in view", Object.keys(sessions).length);
  row(box, "Active days", Object.keys(days).length);
  row(
    box,
    "Local tokens · selected view",
    sum(a.filter((r) => r.source === "Local")).toLocaleString(),
  );
  for (let p of ["API", "Web"])
    row(
      box,
      p + " · manually added",
      sum(a.filter((r) => r.source === p)).toLocaleString(),
    );
  row(box, "Estimated tokens included", est.toLocaleString());
  let l = data.limit;
  if (
    (!account.selectedIndex || account.value === "Account 1") &&
    l &&
    filter !== "Claude" &&
    filter !== "Gemini" &&
    l.resets_at > Date.now() / 1000
  )
    row(
      box,
      "Codex · last logged " + l.window_minutes + " min window",
      l.used_percent +
        "% used · resets " +
        new Date(l.resets_at * 1000).toLocaleTimeString(),
    );
}
$("account").onchange = () => {
  localStorage.codexScope = $("account").value;
  render();
};
$("metric").onchange = () => {
  localStorage.metric = $("metric").selectedIndex;
  render();
};
$("manual").onchange = () => {
  localStorage.manual = $("manual").checked;
  render();
};
$("year").onchange = render;
$("reset").onclick = () => {
  filter = "";
  render();
};
$("edit").onclick = () => {
  for (let [id, key] of [
    ["person", "name"],
    ["user", "handle"],
  ])
    $(id).value = localStorage[id] || "";
  $("profile").showModal();
};
$("profile").querySelector("form").onsubmit = () => {
  localStorage.person = $("person").value;
  localStorage.user = $("user").value;
  render();
};
for (let b of document.querySelectorAll(".cancel"))
  b.onclick = () => b.closest("dialog").close();
function save() {
  localStorage.extra = JSON.stringify(extra);
  render();
}
function historyList() {
  $("history").replaceChildren();
  extra.forEach((r, i) => {
    let b = node(
      row(
        $("history"),
        r.d + " " + r.p + " " + r.source,
        (r.estimate ? "≈ " : "") + compact(r.n),
      ),
      "button",
      "Remove",
    );
    b.type = "button";
    b.onclick = () => {
      extra.splice(i, 1);
      save();
      historyList();
    };
  });
}
$("add").onclick = () => {
  $("date").max = $("date").value = today();
  historyList();
  $("entry").showModal();
};
$("entry").onclose = () => $("entry").querySelector("form").reset();
$("entry").querySelector("form").onsubmit = (e) => {
  let count = +$("count").value,
    n = count || Math.ceil($("paste").value.trim().length / 4);
  if (!n) {
    e.preventDefault();
    return alert("Enter a count or paste text.");
  }
  extra.push({
    n,
    p: $("provider").value,
    d: $("date").value,
    source: $("kind").value,
    estimate: !count,
  });
  localStorage.manual = "true";
  localStorage.metric = "0";
  filter = "";
  save();
};
$("refresh").onclick = () => {
  $("status").textContent = "Refreshing…";
  orbit.refresh();
};
orbit.listen((a) => {
  data = a;
  render();
  $("loading").hidden = true;
  $("live").hidden = false;
  $("status").textContent =
    (a.errors ? a.errors + " read errors" : "PC scanned") +
    " · " +
    new Date().toLocaleTimeString();
});
orbit.refresh();
