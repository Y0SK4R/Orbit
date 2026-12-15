const assert = require("node:assert/strict");
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { parse } = require("./scan");
let dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-test-"));
function read(p, records) {
  let f = path.join(dir, p + ".jsonl");
  fs.writeFileSync(
    f,
    records
      .map((x) => JSON.stringify({ timestamp: "2026-01-01T00:00:00Z", ...x }))
      .join("\n"),
  );
  let a = parse(f, p);
  fs.unlinkSync(f);
  return a;
}
assert.deepEqual(
  read(
    "ChatGPT",
    [10, 10, 50].map((total_tokens) => ({
      type: "event_msg",
      payload: {
        type: "token_count",
        info: { total_token_usage: { total_tokens } },
      },
    })),
  ).rows.map((r) => r.n),
  [10, 40],
);
assert.equal(
  read("Claude", [
    {
      type: "assistant",
      message: {
        usage: {
          input_tokens: 1,
          output_tokens: 2,
          cache_read_input_tokens: 3,
          cache_creation_input_tokens: 4,
        },
      },
    },
  ]).rows[0].n,
  10,
);
assert.equal(read("Gemini", [{ tokens: { total: 123 } }]).rows[0].n, 123);
fs.rmdirSync(dir);
console.log("Parser checks passed");
const { reconcile } = require("./history");
const d = {
  errors: 0,
  rows: [
    { p: "ChatGPT", sid: "a", n: 80 },
    { p: "Claude", n: 90 },
  ],
};
reconcile(
  d,
  [
    { id: "a", tokens_used: 100, creator_account_id: "abc" },
    { id: "b", tokens_used: 30, creator_account_id: null },
  ],
  [{ thread_id: "a", status: "interrupted", duration_ms: 123 }],
);
assert.equal(
  d.rows.reduce((s, r) => s + r.n, 0),
  220,
);
assert.equal(d.rows[2].n, 20);
assert.equal(d.rows[2].d, null);
assert.equal(d.turns[0].account, "Account 1");
assert.equal(d.rows[3].account, "Unassigned");
const z = path.join(os.tmpdir(), require("crypto").randomUUID() + ".jsonl.zst");
fs.writeFileSync(
  z,
  require("zlib").zstdCompressSync(
    Buffer.from(
      JSON.stringify({
        timestamp: "2026-01-01T01:00:00Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: { total_tokens: 25 },
            last_token_usage: {
              total_tokens: 20,
              cached_input_tokens: 10,
              output_tokens: 4,
            },
          },
        },
      }),
    ),
  ),
);
const compressed = parse(z, "ChatGPT").rows[0];
fs.unlinkSync(z);
assert.equal(compressed.n, 20);
assert.equal(compressed.cached, 10);
assert.equal(compressed.out, 4);
console.log("Compressed logs and account reconciliation passed");
const { extract, isProfile } = require("./profile-sync");
assert.deepEqual(
  extract(
    "12.6K Lifetime tokens 3.2K Peak tokens 2h 05m Longest task 7 days Longest streak 7 days Current streak",
  ),
  ["12.6K", "3.2K", "2h 05m", "7 days", "7 days"],
);
assert.deepEqual(extract("Lifetime tokens 505M Current streak 42 days"), [
  "505M",
  null,
  null,
  null,
  "42 days",
]);
assert.equal(extract("Please sign in"), null);
assert.equal(
  extract("4M Lifetime tokens 2 days Longest streak 4 days Current streak"),
  null,
);
assert.equal(isProfile("https://chatgpt.com/profile"), true);
assert.equal(isProfile("https://chatgpt.com/u/someone"), false);
assert.equal(isProfile("https://example.org/profile"), false);
console.log("Profile parsing and origin checks passed");

const { scan } = require("./scan");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-isolated-"));
const fixture = (file, record) => {
  const dest = path.join(home, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(
    dest,
    JSON.stringify({ timestamp: "2025-06-03T12:00:00Z", ...record }),
  );
};
try {
  const empty = scan({ home, env: {} });
  assert.equal(empty.errors, 0);
  assert.equal(empty.rows.length, 0);
  fixture(".codex/sessions/a.jsonl", {
    type: "event_msg",
    payload: {
      type: "token_count",
      info: { total_token_usage: { total_tokens: 56 } },
    },
  });
  fixture(".claude/projects/b.jsonl", {
    type: "assistant",
    message: { id: "abc", usage: { input_tokens: 4, output_tokens: 8 } },
  });
  fixture(".gemini/tmp/sample/chats/session-c.jsonl", {
    tokens: { total: 20 },
  });
  const sample = scan({ home, env: {} });
  assert.equal(sample.errors, 0);
  assert.equal(sample.rows.length, 3);
  assert.equal(
    sample.rows.reduce((s, r) => s + r.n, 0),
    88,
  );
  assert.equal(
    scan({
      home,
      env: {
        CODEX_HOME: path.join(home, "other"),
        CLAUDE_CONFIG_DIR: path.join(home, "other"),
      },
    }).rows.length,
    1,
  );
  console.log("Empty, three-provider and alternate home tests passed");
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
