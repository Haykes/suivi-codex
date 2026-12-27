import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { snapshot } from "./export.mjs";

const now = Date.UTC(2026, 0, 15, 13, 30);
const hour = 3_600_000;

function fixture(t) {
  const dir = mkdtempSync(join(import.meta.dirname, ".test-local-"));
  const statePath = join(dir, "state_10.sqlite");
  const historyPath = join(dir, "thread_history_1.sqlite");
  const journal = join(dir, "sessions", "test.jsonl");
  mkdirSync(join(dir, "sessions"));
  const state = new DatabaseSync(statePath);
  const hist = new DatabaseSync(historyPath);
  state.exec(
    "CREATE TABLE threads(id TEXT PRIMARY KEY, updated_at, thread_source, source DEFAULT 'vscode', archived DEFAULT 0, creator_user_id, rollout_path, title DEFAULT 'PRIVATE_TITLE'); CREATE TABLE thread_spawn_edges(child_thread_id TEXT PRIMARY KEY,parent_thread_id)",
  );
  hist.exec(
    "CREATE TABLE thread_turns(thread_id,turn_id,rollout_ordinal,status,started_at,completed_at); CREATE TABLE thread_items(thread_id,turn_id,rollout_ordinal,item_type,created_at_ms,started_at_ms,completed_at_ms,item_json DEFAULT 'PRIVATE_BODY')",
  );
  const thread = state.prepare(
    "INSERT INTO threads(id,updated_at,thread_source,archived,creator_user_id,rollout_path) VALUES(?,?,?,?,?,?)",
  );
  const edge = state.prepare("INSERT INTO thread_spawn_edges VALUES(?,?)");
  const turn = hist.prepare("INSERT INTO thread_turns VALUES(?,1,1,?, ?,NULL)");
  const event = hist.prepare(
    "INSERT INTO thread_items(thread_id,turn_id,rollout_ordinal,item_type,created_at_ms) VALUES(?,1,?,?,?)",
  );
  let ordinal = 0;
  t.after(() => {
    hist.close();
    state.close();
    assert.equal(dirname(dir), import.meta.dirname);
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  return {
    dir,
    statePath,
    historyPath,
    journal,
    batch(callback) {
      state.exec("BEGIN");
      hist.exec("BEGIN");
      callback();
      hist.exec("COMMIT");
      state.exec("COMMIT");
    },
    add(
      id,
      {
        parent,
        status = "inProgress",
        at = now,
        owner = "PRIVATE_ACCOUNT",
        archived = 0,
        type,
      } = {},
    ) {
      thread.run(
        id,
        at,
        type || (parent ? "subagent" : "user"),
        archived,
        owner,
        journal,
      );
      if (parent) edge.run(id, parent);
      turn.run(id, status, at / 1000);
    },
    item(id, at, type = "commandExecution") {
      event.run(id, ++ordinal, type, at);
    },
  };
}

test("Filtrage des comptes, agents, archives, événements et bornes horaires, sans écriture SQLite", (t) => {
  const s = fixture(t);
  s.add("PRIVATE_ROOT");
  s.add("child", { parent: "PRIVATE_ROOT" });
  s.add("grandchild", { parent: "child" });
  s.add("archived", { archived: 1 });
  s.add("other", { owner: "PRIVATE_OTHER", at: now - 1 });
  s.add("unknown", { owner: null });
  s.add("orphan", { parent: "archived" });
  s.add("guardian", { type: "guardian_review" });
  for (const id of ["archived", "other", "unknown", "orphan", "guardian"])
    s.item(id, now);
  s.item("child", now - 24 * hour);
  s.item("child", now - 24 * hour + 1);
  s.item("child", now - hour);
  s.item("grandchild", now);
  s.item("grandchild", now + 1);
  s.item("PRIVATE_ROOT", now, "userMessage");
  s.item("PRIVATE_ROOT", now, "webSearch");
  const initialState = readFileSync(s.statePath);
  const initialHistory = readFileSync(s.historyPath);
  const data = snapshot(s.dir, false, now);
  assert.deepEqual(data, {
    version: 1,
    threads: [
      { state: "live", action: "search", context: null, agents: 2, age: 0 },
    ],
    activity: [1, ...Array(21).fill(0), 1, 2],
  });
  assert.deepEqual(readFileSync(s.statePath), initialState);
  assert.deepEqual(readFileSync(s.historyPath), initialHistory);
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE/);
});

test("États bornés, action inconnue et exclusion d’un tour muet depuis plus de cinq minutes du direct", (t) => {
  const s = fixture(t);
  s.add("a", { status: "failed" });
  s.add("b", { status: "completed", at: now - 60000 });
  s.add("c", { at: now - 6 * 60000 });
  s.add("d", { status: "interrupted", at: now - 7 * 60000 });
  s.add("e", { status: "constructor", at: now - 9999 * hour });
  s.item("e", now - 9999 * hour, "__proto__");
  const { threads } = snapshot(s.dir, false, now);
  assert.deepEqual(
    threads.map((t) => t.state),
    ["error", "done", "quiet", "stop", "idle"],
  );
  assert.deepEqual(
    threads.map((t) => t.age),
    [0, 1, 6, 7, 525600],
  );
  assert.equal(threads.at(-1).action, "work");
});

test("La lecture facultative du contexte rejette les mesures anciennes ou invalidées", (t) => {
  const s = fixture(t);
  s.add("only");
  const count = JSON.stringify({
    timestamp: new Date(now).toISOString(),
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        last_token_usage: { total_tokens: 93 },
        model_context_window: 100,
      },
    },
  });
  writeFileSync(s.journal, count + "\n");
  assert.equal(snapshot(s.dir, false, now).threads[0].context, null);
  assert.equal(snapshot(s.dir, true, now).threads[0].context, 93);
  const atLimit = snapshot(s.dir, true, now + 300_000).threads[0];
  assert.equal(atLimit.state, "live");
  assert.equal(atLimit.context, null);
  assert.equal(snapshot(s.dir, true, now + 300_001).threads[0].state, "quiet");
  const reset = JSON.stringify({
    timestamp: new Date(now + 1).toISOString(),
    type: "compacted",
    payload: {},
  });
  writeFileSync(s.journal, count + "\n" + reset + "\n");
  assert.equal(snapshot(s.dir, true, now + 2).threads[0].context, null);
});

test("Aucun fil puis plafond de 220 conversations principales", (t) => {
  const s = fixture(t);
  assert.equal(snapshot(s.dir, false, now).threads.length, 0);
  s.batch(() => {
    for (let i = 0; i < 221; i++) s.add("fil" + i, { at: now - i * 1000 });
    s.item("fil220", now);
  });
  const data = snapshot(s.dir, false, now);
  assert.equal(data.threads.length, 220);
  assert.equal(data.activity[23], 0);
});

test("Lancement explicite, fichier hors projet uniquement, pas d’écrasement", (t) => {
  const s = fixture(t);
  s.add("PRIVATE_ID");
  const repo = join(s.dir, "projet"),
    tools = join(repo, "tools");
  mkdirSync(tools, { recursive: true });
  for (const name of ["usage.mjs", "export.mjs"])
    copyFileSync(join(import.meta.dirname, name), join(tools, name));
  const output = join(s.dir, "test.suivi.json");
  const run = (...args) =>
    spawnSync(
      process.execPath,
      ["--no-warnings", "tools/export.mjs", ...args],
      {
        cwd: repo,
        env: {
          CODEX_HOME: s.dir,
          ...(process.platform === "win32"
            ? { SystemRoot: process.env.SystemRoot }
            : {}),
        },
        encoding: "utf8",
        windowsHide: true,
        timeout: 5000,
      },
    );
  assert.equal(run().status, 2);
  assert.equal(run("--export", "test.suivi.json").status, 2);
  assert.equal(run("--export", output + ".txt").status, 2);
  assert.equal(run("--export", output).status, 0);
  const text = readFileSync(output, "utf8");
  assert.equal(JSON.parse(text).threads.length, 1);
  assert.doesNotMatch(text, /PRIVATE/);
  assert.equal(run("--export", output).status, 1);
  assert.equal(readFileSync(output, "utf8"), text);
});
