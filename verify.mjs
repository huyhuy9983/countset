import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const match = html.match(/\/\/ --- CORE LOGIC START ---[\s\S]*?\/\/ --- CORE LOGIC END ---/);
assert.ok(match, "Không tìm thấy CORE LOGIC trong index.html");

const { computeTotals, addEntry, removeEntry, validateBackupData } = new Function(
  `${match[0]}\nreturn { computeTotals, addEntry, removeEntry, validateBackupData };`
)();

const fullScript = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(fullScript, "Không tìm thấy <script>");
new Function(fullScript[1]);

// 1. Test addEntry & computeTotals
let logs = [];
const r1 = addEntry(logs, { id: 1, date: "2026-12-18", exercise: "pullup", reps: 10 });
assert.equal(r1.ok, true);
logs = r1.logs;

const r2 = addEntry(logs, { id: 2, date: "2026-12-18", exercise: "pushup", reps: 25 });
assert.equal(r2.ok, true);
logs = r2.logs;

const r3 = addEntry(logs, { id: 3, date: "2026-12-17", exercise: "pullup", reps: 15 });
assert.equal(r3.ok, true);
logs = r3.logs;

assert.deepEqual(computeTotals(logs, "2026-12-18"), {
  pullup: 25,
  pushup: 25,
  todayPullup: 10,
  todayPushup: 25,
});

// 2. Test removeEntry cập nhật lại tổng
logs = removeEntry(logs, 1);
assert.deepEqual(computeTotals(logs, "2026-12-18"), {
  pullup: 15,
  pushup: 25,
  todayPullup: 0,
  todayPushup: 25,
});

// 3. Test input không hợp lệ
assert.equal(addEntry(logs, { date: "bad", exercise: "pullup", reps: 10 }).ok, false);
assert.equal(addEntry(logs, { date: "2026-12-18", exercise: "squat", reps: 10 }).ok, false);
assert.equal(addEntry(logs, { date: "2026-12-18", exercise: "pullup", reps: 0 }).ok, false);
assert.equal(addEntry(logs, { date: "2026-12-18", exercise: "pullup", reps: 2.5 }).ok, false);

// 4. Test validateBackupData
const validBackup = validateBackupData({ logs });
assert.equal(validBackup.ok, true);
assert.equal(validBackup.logs.length, 2);
assert.equal(validateBackupData(null).ok, false);
assert.equal(validateBackupData({ logs: [{ date: "2026-12-18", exercise: "pullup", reps: -5 }] }).ok, false);

// 5. Test manifest.webmanifest & icon.svg
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.webmanifest"), "utf8"));
assert.equal(manifest.display, "standalone");
assert.ok(fs.existsSync(path.join(dir, "icon.svg")));

console.log("ALL COUNTSET TESTS PASSED");
