const fs = require("fs"),
  path = require("path"),
  os = require("os");
const cache = new Map();
const day = (t) => {
  let d = new Date(t);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
function parse(file, p) {
  const rows = [],
    lines = file.endsWith(".zst")
      ? require("node:zlib")
          .zstdDecompressSync(fs.readFileSync(file))
          .toString()
      : fs.readFileSync(file, "utf8");
  let sid = file,
    prev = 0,
    model = p,
    longest = 0,
    limit,
    errors = 0;
  function read(r) {
    let t = Date.parse(r.timestamp),
      n,
      id,
      cached = 0,
      out = 0;
    if (p === "ChatGPT") {
      let a = r.payload;
      if (r.type === "session_meta")
        sid =
          path.basename(file).match(/([a-f0-9-]{36})\.jsonl/i)?.[1] ||
          a.id ||
          sid;
      if (
        r.type === "event_msg" &&
        a?.type === "task_complete" &&
        Number.isFinite(a.duration_ms)
      )
        longest = Math.max(longest, a.duration_ms);
      if (r.type === "turn_context") model = a.model || model;
      if (r.type !== "event_msg" || a?.type !== "token_count") return;
      if (a.rate_limits?.primary) limit = { t, ...a.rate_limits.primary };
      let u = a.info?.total_token_usage?.total_tokens;
      if (!u) return;
      n = u >= prev ? u - prev : a.info.last_token_usage?.total_tokens;
      let last = a.info.last_token_usage;
      if (n > 0) {
        if (last?.total_tokens && prev === 0 && last.total_tokens < n)
          n = last.total_tokens;
        cached = last?.cached_input_tokens || 0;
        out = last?.output_tokens || 0;
        id = sid + ":" + t + ":" + u;
      }
      prev = u;
    } else if (p === "Claude") {
      if (
        r.type === "system" &&
        r.subtype === "turn_duration" &&
        Number.isFinite(r.durationMs)
      )
        longest = Math.max(longest, r.durationMs);
      let m = r.message,
        u = m?.usage;
      if (r.type !== "assistant" || !u || m.model === "<synthetic>") return;
      model = m.model;
      id = m.id;
      cached = u.cache_read_input_tokens || 0;
      out = u.output_tokens || 0;
      n =
        (u.input_tokens || 0) +
        (u.output_tokens || 0) +
        (u.cache_creation_input_tokens || 0) +
        (u.cache_read_input_tokens || 0);
    } else {
      if (!r.tokens) return;
      model = r.model;
      id = r.id;
      n = r.tokens.total;
      cached = r.tokens.cached || 0;
      out = (r.tokens.output || 0) + (r.tokens.thoughts || 0);
    }
    if (Number.isFinite(t) && Number.isSafeInteger(n) && n > 0)
      rows.push({ p, t, n, model, id, s: sid, cached, out });
  }
  if (file.endsWith(".json")) JSON.parse(lines).messages.forEach(read);
  else
    for (let l of lines.split("\n"))
      if (l.trim())
        try {
          read(JSON.parse(l));
        } catch {
          errors++;
        }
  return { rows, limit, errors, longest, sid };
}
function scan({ home = os.homedir(), env = process.env } = {}) {
  const codex = env.CODEX_HOME || path.join(home, ".codex");
  const claude = env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  let all = new Map(),
    longest = {},
    limit,
    errors = 0;
  function walk(dir, p) {
    let files;
    try {
      files = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      if (e.code !== "ENOENT") errors++;
      return;
    }
    for (let f of files) {
      const file = path.join(dir, f.name);
      if (f.isDirectory()) {
        walk(file, p);
        continue;
      }
      if (
        !f.isFile() ||
        !(p === "Gemini"
          ? /^session-.*\.jsonl?$/.test(f.name)
          : /\.jsonl(?:\.zst)?$/.test(f.name))
      )
        continue;
      try {
        let st = fs.statSync(file),
          key = st.mtimeMs + "-" + st.size;
        if (cache.get(file)?.key !== key)
          cache.set(file, { key, ...parse(file, p) });
        let data = cache.get(file);
        longest[p] = Math.max(longest[p] || 0, data.longest);
        errors += data.errors;
        if (data.limit && (!limit || limit.t < data.limit.t))
          limit = data.limit;
        for (let r of data.rows) {
          let k = r.p + (r.id || file + ":" + r.t + ":" + r.n);
          if (!(all.get(k)?.n >= r.n)) all.set(k, r);
        }
      } catch {
        errors++;
      }
    }
  }
  for (const folder of ["sessions", "archived_sessions"])
    walk(path.join(codex, folder), "ChatGPT");
  walk(path.join(claude, "projects"), "Claude");
  walk(path.join(home, ".gemini", "tmp"), "Gemini");
  let sessions = new Map();
  let rows = Array.from(all.values(), ({ p, t, n, model, s, cached, out }) => {
    if (!sessions.has(s)) sessions.set(s, sessions.size);
    return {
      p,
      t,
      n,
      model,
      cached,
      out,
      s: sessions.get(s),
      sid: s,
      d: day(t),
      source: "Local",
    };
  });
  return require("./history").enrich({ rows, limit, errors, longest }, codex);
}
module.exports = { scan, day, parse };
const { parentPort } = require("worker_threads");
if (parentPort) parentPort.on("message", () => parentPort.postMessage(scan()));
