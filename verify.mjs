import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const match = html.match(/\/\/ --- CORE LOGIC START ---[\s\S]*?\/\/ --- CORE LOGIC END ---/);
assert.ok(match, "Không tìm thấy CORE LOGIC trong index.html");

const {
  computeTotals,
  addEntry,
  removeEntry,
  validateBackupData,
  normalizeGoals,
  shiftDateKey,
  getDailyTotals,
  isDayQualified,
  computeStreaks,
  buildMonthGrid,
} = new Function(
  `${match[0]}\nreturn { computeTotals, addEntry, removeEntry, validateBackupData, normalizeGoals, shiftDateKey, getDailyTotals, isDayQualified, computeStreaks, buildMonthGrid };`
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

// 5. Test goals & streak
assert.deepEqual(normalizeGoals({ pullup: 20, pushup: -5 }), { pullup: 20, pushup: 0 });
assert.deepEqual(normalizeGoals({ pullup: 10.5, pushup: "30" }), { pullup: 0, pushup: 30 });
assert.equal(shiftDateKey("2026-12-31", 1), "2027-01-01");
assert.equal(shiftDateKey("2027-01-01", -1), "2026-12-31");

const streakLogs = [
  { id: 10, date: "2026-12-23", exercise: "pullup", reps: 10 },
  { id: 11, date: "2026-12-22", exercise: "pullup", reps: 10 },
  { id: 12, date: "2026-12-22", exercise: "pushup", reps: 30 },
  { id: 13, date: "2026-12-21", exercise: "pullup", reps: 5 },
  { id: 14, date: "2026-12-15", exercise: "pushup", reps: 20 },
  { id: 15, date: "2026-12-14", exercise: "pushup", reps: 20 },
  { id: 16, date: "2026-12-13", exercise: "pushup", reps: 20 },
  { id: 17, date: "2026-12-12", exercise: "pushup", reps: 20 },
];
const daily = getDailyTotals(streakLogs);
assert.equal(isDayQualified(daily["2026-12-22"], { pullup: 10, pushup: 20 }), true);
assert.equal(isDayQualified(daily["2026-12-21"], { pullup: 10, pushup: 0 }), false);
assert.deepEqual(computeStreaks(streakLogs, "2026-12-23", { pullup: 0, pushup: 0 }), {
  current: 3,
  best: 4,
  todayDone: true,
});
assert.deepEqual(computeStreaks(streakLogs, "2026-12-24", { pullup: 0, pushup: 0 }), {
  current: 3,
  best: 4,
  todayDone: false,
});
assert.deepEqual(computeStreaks(streakLogs, "2026-12-25", { pullup: 0, pushup: 0 }), {
  current: 0,
  best: 4,
  todayDone: false,
});
assert.deepEqual(computeStreaks(streakLogs, "2026-12-23", { pullup: 10, pushup: 20 }), {
  current: 1,
  best: 1,
  todayDone: false,
});

const backupWithGoals = validateBackupData({ logs, goals: { pullup: 15, pushup: 40 } });
assert.equal(backupWithGoals.ok, true);
assert.deepEqual(backupWithGoals.goals, { pullup: 15, pushup: 40 });
assert.equal(validateBackupData({ logs }).goals, null);

const dec2026 = buildMonthGrid(2026, 11); // 2026-12-01 là Thứ 3 => 1 ô null đầu tháng
assert.equal(dec2026[0], null);
assert.equal(dec2026[1], "2026-12-01");
assert.equal(dec2026.at(-1), "2026-12-31");
assert.equal(dec2026.length, 32);

// 6. Test manifest.webmanifest & icon.svg
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.webmanifest"), "utf8"));
assert.equal(manifest.display, "standalone");
assert.ok(fs.existsSync(path.join(dir, "icon.svg")));

console.log("ALL COUNTSET TESTS PASSED");
