#!/usr/bin/env node
// One local snapshot per explicit request.
import { lstatSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createUsageReader } from "./usage.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const FIVE_MINUTES = 5 * MINUTE;
const MAX_CONTEXT_FILES = 24;
const actions = new Map([
  ["reasoning", "analysis"],
  ["commandExecution", "command"],
  ["fileChange", "file"],
  ["webSearch", "search"],
  ["mcpToolCall", "tool"],
  ["dynamicToolCall", "tool"],
  ["subAgentActivity", "coordination"],
  ["collabAgentToolCall", "coordination"],
  ["imageView", "image"],
  ["imageGeneration", "generate"],
  ["agentMessage", "response"],
  ["userMessage", "start"],
  ["contextCompaction", "compact"],
]);
const outcomes = new Map([
  ["completed", "done"],
  ["failed", "error"],
  ["interrupted", "stop"],
  ["cancelled", "stop"],
  ["canceled", "stop"],
]);

function local(path) {
  if (!path || /^[\\/]{2}/.test(path) || path.includes("\0"))
    throw Error("path");
  const value = resolve(path);
  if (/^[\\/]{2}/.test(value)) throw Error("path");
  if (process.platform === "win32" && !/^[a-z]:\\[^:]*$/i.test(value))
    throw Error("path");
  return value;
}

function openDatabase(home, pattern) {
  const filename = readdirSync(home)
    .filter((name) => pattern.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .at(-1);
  if (!filename) throw Error("database");
  const path = join(home, filename);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw Error("database");
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec(
      "PRAGMA busy_timeout=200; PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN",
    );
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// Infer the account from the latest user thread with a known owner.
function selectThreads(db, withContext) {
  const hasPath =
    withContext &&
    db
      .prepare("PRAGMA table_info(threads)")
      .all()
      .some((row) => row.name === "rollout_path");
  const rows = db
    .prepare(
      `
      SELECT t.id, t.updated_at, t.thread_source, e.parent_thread_id AS parent,
             ${hasPath ? "t.rollout_path" : "NULL"} AS path
      FROM threads t
      LEFT JOIN thread_spawn_edges e ON t.id = e.child_thread_id
      WHERE t.archived = 0
        AND (t.thread_source IS NULL OR t.thread_source NOT IN
             ('guardian_review', 'memory_consolidation', 'review'))
        AND (t.thread_source = 'subagent' OR e.parent_thread_id IS NOT NULL
             OR t.source NOT LIKE '%subagent%')
        AND t.creator_user_id IS (
          SELECT creator_user_id FROM threads
          WHERE thread_source = 'user' AND creator_user_id IS NOT NULL
          ORDER BY updated_at DESC, id LIMIT 1
        )
      ORDER BY t.updated_at DESC, t.id
    `,
    )
    .all();
  const roots = rows
    .filter((r) => !r.parent && r.thread_source !== "subagent")
    .slice(0, 220);
  const children = new Map();
  for (const row of rows) {
    if (!row.parent) continue;
    if (!children.has(row.parent)) children.set(row.parent, []);
    children.get(row.parent).push(row.id);
  }
  // Count nested agents once, even if an edge repeats.
  const included = new Set(roots.map((r) => r.id));
  for (const root of roots) {
    const queue = [root.id];
    for (const id of queue) {
      for (const child of children.get(id) ?? []) {
        if (included.has(child)) continue;
        included.add(child);
        queue.push(child);
      }
    }
    root.agents = Math.min(999, queue.length - 1);
  }
  return { roots, included };
}

function hourlyCounts(db, included, now) {
  const activity = Array(24).fill(0);
  if (!included.size) return activity;
  // Each hourly bucket includes its end and excludes its start.
  const query = db.prepare(`
    SELECT CAST((? - created_at_ms) / ${HOUR} AS INTEGER) AS hours_ago,
           count(*) AS n
    FROM thread_items
    WHERE created_at_ms > ? AND created_at_ms <= ?
      AND thread_id IN (SELECT value FROM json_each(?))
      AND item_type NOT IN
          ('reasoning', 'userMessage', 'agentMessage', 'sleep', 'contextCompaction')
    GROUP BY hours_ago
  `);
  for (const row of query.iterate(
    now,
    now - activity.length * HOUR,
    now,
    JSON.stringify([...included]),
  )) {
    const index = activity.length - 1 - row.hours_ago;
    activity[index] = Math.min(1_000_000, row.n);
  }
  return activity;
}

function milliseconds(value) {
  if (!Number.isSafeInteger(value) || value <= 0) return 0;
  // Codex stores some timestamps in seconds and others in milliseconds.
  return value < 100_000_000_000 ? value * 1000 : value;
}

function summarize(root, now, turnQuery, itemQuery) {
  const turn = turnQuery.get(root.id);
  const item = turn && itemQuery.get(root.id, turn.turn_id);
  const last = Math.max(
    milliseconds(turn ? turn.started_at : root.updated_at),
    milliseconds(turn?.completed_at),
    milliseconds(item?.created_at_ms),
    milliseconds(item?.started_at_ms),
    milliseconds(item?.completed_at_ms),
  );
  const elapsed = now - last;
  const age = Math.max(0, Math.min(525_600, Math.floor(elapsed / MINUTE)));
  const open = turn?.status === "inProgress" || turn?.status === "in_progress";
  let state = outcomes.get(turn?.status) ?? "idle";
  if (open) state = elapsed > FIVE_MINUTES ? "quiet" : "live";
  const action =
    actions.get(item?.item_type) ?? (open && !item ? "start" : "work");
  return { state, action, context: null, agents: root.agents, age };
}

export function snapshot(directory, withContext = false, now = Date.now()) {
  const home = local(realpathSync.native(local(directory)));
  const state = openDatabase(home, /^state_\d+\.sqlite$/);
  let roots, included;
  try {
    ({ roots, included } = selectThreads(state, withContext));
  } finally {
    state.close();
  }
  const history = openDatabase(home, /^thread_history_\d+\.sqlite$/);
  let threads, activity;
  try {
    const turn = history.prepare(
      "SELECT turn_id,status,started_at,completed_at FROM thread_turns " +
        "WHERE thread_id=? ORDER BY rollout_ordinal DESC LIMIT 1",
    );
    const item = history.prepare(
      "SELECT item_type,created_at_ms,started_at_ms,completed_at_ms FROM thread_items " +
        "WHERE thread_id=? AND turn_id=? ORDER BY rollout_ordinal DESC LIMIT 1",
    );
    threads = roots.map((root) => summarize(root, now, turn, item));
    activity = hourlyCounts(history, included, now);
  } finally {
    history.close();
  }
  if (withContext) {
    const read = createUsageReader(home);
    let remaining = MAX_CONTEXT_FILES;
    for (const [i, thread] of threads.entries()) {
      if (!remaining) break;
      if (
        thread.state !== "live" ||
        thread.action === "compact" ||
        !roots[i].path
      )
        continue;
      remaining--;
      const sample = read(roots[i].path, now);
      if (sample && now - sample.at < FIVE_MINUTES)
        thread.context = sample.contextPct ?? null;
    }
  }
  return { version: 1, threads, activity };
}

function destination(path) {
  const file = local(path);
  const name = basename(file);
  if (!/^.+\.suivi\.json$/i.test(name)) throw Error("output");
  const folder = local(realpathSync.native(dirname(file)));
  const root = realpathSync.native(join(import.meta.dirname, ".."));
  const rel = relative(root, folder);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
    throw Error("output");
  return join(folder, name);
}

function main(args) {
  if (
    args[0] !== "--export" ||
    !(args.length === 2 || (args.length === 3 && args[2] === "--contexte"))
  ) {
    console.error(
      "Usage  node tools/export.mjs --export <fichier.suivi.json> [--contexte]",
    );
    return args.length === 1 && args[0] === "--help" ? 0 : 2;
  }
  let file;
  try {
    file = destination(args[1]);
  } catch {
    console.error(
      "Choisissez un fichier .suivi.json dans un dossier local existant, hors du projet.",
    );
    return 2;
  }
  try {
    const data = snapshot(
      process.env.CODEX_HOME || join(homedir(), ".codex"),
      args.length === 3,
    );
    writeFileSync(file, JSON.stringify(data) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    console.log(
      "Export terminé. Conversations principales incluses",
      data.threads.length,
    );
    return 0;
  } catch (error) {
    console.error(
      error.code === "EEXIST"
        ? "Fichier existant. Choisissez un nouveau nom."
        : "Export impossible. Vérifiez la présence et le format des bases Codex et les droits locaux.",
    );
    return 1;
  }
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
