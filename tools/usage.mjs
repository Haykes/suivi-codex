import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
} from "node:fs";
import { isAbsolute, join, normalize, relative, sep } from "node:path";

const MAX_TAIL_BYTES = 1024 * 1024;
const MAX_EVENT_BYTES = 32_768;
const HEADER_BYTES = 256;
const valid = (n) => Number.isSafeInteger(n) && n >= 0;
const same = (a, b) => relative(a, b) === "";

function localPath(value) {
  if (typeof value !== "string" || !value || value.includes("\0")) return;
  if (process.platform === "win32")
    value = value.replace(/^\\\\\?\\(?=[a-z]:\\)/i, "");
  if (
    !isAbsolute(value) ||
    /^[\\/]{2}/.test(value) ||
    value.split(/[\\/]/).includes("..")
  )
    return;
  if (process.platform === "win32" && !/^[a-z]:[\\/][^:]*$/i.test(value))
    return;
  return normalize(value);
}

function checkedFile(root, file) {
  if (!root || !file || !file.endsWith(".jsonl")) return;
  const sub = relative(root, file);
  if (!sub || isAbsolute(sub) || sub.startsWith(".." + sep)) return;
  // Reject links and junctions anywhere in the session path.
  let current = root,
    entry = lstatSync(root);
  if (!entry.isDirectory() || entry.isSymbolicLink()) return;
  for (const name of sub.split(sep)) {
    current = join(current, name);
    entry = lstatSync(current);
    if (entry.isSymbolicLink()) return;
  }
  if (
    !entry.isFile() ||
    entry.nlink !== 1 ||
    !same(file, realpathSync.native(file))
  )
    return;
  return entry;
}

function usage(info, at) {
  const last = info?.last_token_usage,
    size = info?.model_context_window;
  const occupied = valid(last?.total_tokens)
    ? last.total_tokens
    : valid(last?.input_tokens) && valid(last.output_tokens)
      ? last.input_tokens + last.output_tokens
      : undefined;
  if (valid(occupied) && valid(size) && size > 0)
    return {
      at,
      contextPct: Math.min(100, Math.round((100 * occupied) / size)),
    };
}

// Check the header before parsing any usage event.
const header =
  /^\s*\{\s*"timestamp"\s*:\s*("[^"]+"|\d+)\s*,\s*(?:"ordinal"\s*:\s*\d+\s*,\s*)?"type"\s*:\s*"(compacted|event_msg)"\s*,\s*"payload"\s*:\s*/;
const event =
  /^\{\s*"type"\s*:\s*"(token_count|context_compacted|contextCompaction)"/;

function readContext(fd, size, now) {
  const bytes = Buffer.alloc(Math.min(MAX_TAIL_BYTES, size));
  const start = size - bytes.length;
  if (readSync(fd, bytes, 0, bytes.length, start) !== bytes.length) return;
  // The tail may begin in the middle of a line.
  let offset = start ? bytes.indexOf(10) + 1 : 0;
  if (start && !offset) return;
  let latest;
  while (offset < bytes.length) {
    const begin = offset,
      newline = bytes.indexOf(10, begin);
    const end = newline < 0 ? bytes.length : newline;
    offset = end + 1;
    const prefix = bytes.toString(
      "utf8",
      begin,
      Math.min(end, begin + HEADER_BYTES),
    );
    const match = header.exec(prefix);
    if (!match) continue;
    const kind =
      match[2] === "compacted"
        ? "compacted"
        : event.exec(prefix.slice(match[0].length))?.[1];
    if (!kind) continue;
    const at = match[1].startsWith('"')
      ? Date.parse(match[1].slice(1, -1))
      : Number(match[1]);
    if (!valid(at) || at > now) continue;
    if (kind !== "token_count") {
      latest = undefined;
      continue;
    }
    if (end - begin > MAX_EVENT_BYTES) continue;
    try {
      const sample = usage(
        JSON.parse(bytes.toString("utf8", begin, end)).payload.info,
        at,
      );
      if (sample && (!latest || sample.at >= latest.at)) latest = sample;
    } catch {
      // Codex may still be writing the last line.
    }
  }
  return latest;
}

export function createUsageReader(home) {
  const base = localPath(home),
    root = base && join(base, "sessions");
  return (rolloutPath, now = Date.now()) => {
    if (!valid(now)) return;
    try {
      const file = localPath(rolloutPath),
        stat = checkedFile(root, file);
      if (!stat) return;
      const fd = openSync(
        file,
        constants.O_RDONLY | (constants.O_NOFOLLOW || 0),
      );
      try {
        // Skip a file that changed between the path check and open.
        const opened = fstatSync(fd);
        if (
          !opened.isFile() ||
          opened.dev !== stat.dev ||
          opened.ino !== stat.ino ||
          opened.size !== stat.size
        )
          return;
        return readContext(fd, stat.size, now);
      } finally {
        closeSync(fd);
      }
    } catch {
      return undefined;
    }
  };
}
