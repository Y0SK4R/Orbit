const path = require("path"),
  fs = require("fs");
function query(root, name, sql) {
  const file = path.join(root, name + ".sqlite");
  if (!fs.existsSync(file)) return [];
  const db = new (require("node:sqlite").DatabaseSync)(file, {
    readOnly: true,
  });
  try {
    return db.prepare(sql).all();
  } finally {
    db.close();
  }
}
function reconcile(data, threads, turns) {
  let sums = new Map(),
    groups = new Map(),
    accounts = [],
    labels = new Map();
  for (let r of data.rows)
    if (r.p === "ChatGPT") sums.set(r.sid, (sums.get(r.sid) || 0) + r.n);
  for (let r of threads) {
    const key = r.creator_account_id;
    if (!labels.has(key)) {
      let label = key
        ? "Account " +
          (1 + accounts.filter((x) => x.startsWith("Account")).length)
        : "Unassigned";
      labels.set(key, label);
      accounts.push(label);
    }
    groups.set(r.id, labels.get(key));
    const delta = r.tokens_used - (sums.get(r.id) || 0);
    if (delta > 0)
      data.rows.push({
        p: "ChatGPT",
        n: delta,
        sid: r.id,
        s: r.id,
        source: "Local",
        d: null,
        model: null,
      });
    if (delta < 0) data.errors++;
  }
  for (let r of data.rows) {
    if (r.p === "ChatGPT") {
      r.account = groups.get(r.sid) || "Unassigned";
      if (!accounts.includes(r.account)) accounts.push(r.account);
    }
    delete r.sid;
  }
  data.accounts = accounts;
  data.turns = turns.map((r) => ({
    account: groups.get(r.thread_id) || "Unassigned",
    status: r.status,
    ms: r.duration_ms,
  }));
  return data;
}
function enrich(data, root) {
  let threads = [],
    turns = [];
  try {
    threads = query(
      root,
      "state_5",
      "select id,creator_account_id,tokens_used from threads order by created_at desc",
    );
  } catch {
    data.errors++;
  }
  try {
    turns = query(
      root,
      "thread_history_1",
      "select thread_id,status,duration_ms from thread_turns where duration_ms>0",
    );
  } catch {
    data.errors++;
  }
  return reconcile(data, threads, turns);
}
module.exports = { enrich, reconcile };
