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
  normalizeGoal,
  normalizeGoals,
  diffDateKeys,
  computeGoalProgress,
  normalizeCompletedGoals,
  checkAndCompleteGoals,
  shiftDateKey,
  getDailyTotals,
  buildDailyHistoryRows,
  computeStreaks,
  buildMonthGrid,
} = new Function(
  `${match[0]}\nreturn { computeTotals, addEntry, removeEntry, validateBackupData, normalizeGoal, normalizeGoals, diffDateKeys, computeGoalProgress, normalizeCompletedGoals, checkAndCompleteGoals, shiftDateKey, getDailyTotals, buildDailyHistoryRows, computeStreaks, buildMonthGrid };`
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

// 5. Test separate goals & streak
assert.deepEqual(normalizeGoal({ target: 1000, deadline: "2026-12-31" }), { target: 1000, deadline: "2026-12-31", baseline: 0 });
assert.deepEqual(normalizeGoal({ target: -10, deadline: "bad-date" }), { target: 0, deadline: "", baseline: 0 });
assert.deepEqual(normalizeGoals({ pullup: { target: 100, deadline: "2026-12-31" }, pushup: { target: 300, deadline: "" } }), {
  pullup: { target: 100, deadline: "2026-12-31", baseline: 0 },
  pushup: { target: 300, deadline: "", baseline: 0 },
});
assert.equal(diffDateKeys("2026-12-23", "2026-12-31"), 8);
assert.equal(diffDateKeys("2026-12-31", "2026-12-23"), -8);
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
const dailyTotals = getDailyTotals(streakLogs);
assert.equal(dailyTotals["2026-12-22"].total, 40);
assert.equal(dailyTotals["2026-12-22"].pullupSets, 1);
assert.equal(dailyTotals["2026-12-22"].pushupSets, 1);

const historyRows = buildDailyHistoryRows(streakLogs);
assert.deepEqual(historyRows[0], {
  date: "2026-12-23",
  pullup: 10,
  pushup: 0,
  pullupSets: 1,
  pushupSets: 0,
  pullupDetails: ["10-1"],
  pushupDetails: [],
});
assert.deepEqual(historyRows[1], {
  date: "2026-12-22",
  pullup: 10,
  pushup: 30,
  pullupSets: 1,
  pushupSets: 1,
  pullupDetails: ["10-1"],
  pushupDetails: ["30-1"],
});
assert.equal(historyRows.at(-1).date, "2026-12-12");

// Test thứ tự set theo thời gian thêm (logs lưu mới nhất ở đầu)
const orderedLogs = [
  { id: 2, date: "2026-12-25", exercise: "pullup", reps: 8 }, // set 2
  { id: 1, date: "2026-12-25", exercise: "pullup", reps: 5 }, // set 1
];
assert.deepEqual(buildDailyHistoryRows(orderedLogs)[0].pullupDetails, ["5-1", "8-2"]);
assert.deepEqual(computeStreaks(streakLogs, "2026-12-23"), {
  current: 3,
  best: 4,
  todayDone: true,
});
assert.deepEqual(computeStreaks(streakLogs, "2026-12-24"), {
  current: 3,
  best: 4,
  todayDone: false,
});
assert.deepEqual(computeStreaks(streakLogs, "2026-12-25"), {
  current: 0,
  best: 4,
  todayDone: false,
});

assert.equal(computeGoalProgress(streakLogs, "pullup", { target: 0, deadline: "2026-12-31" }, "2026-12-23"), null);
assert.deepEqual(computeGoalProgress(streakLogs, "pullup", { target: 50, deadline: "2026-12-31" }, "2026-12-23"), {
  target: 50,
  deadline: "2026-12-31",
  baseline: 0,
  totalInRange: 25,
  current: 25,
  remaining: 25,
  percent: 50,
  daysLeft: 8,
  perDay: 3,
  done: false,
});
assert.deepEqual(computeGoalProgress(streakLogs, "pushup", { target: 100, deadline: "2026-12-31" }, "2026-12-23"), {
  target: 100,
  deadline: "2026-12-31",
  baseline: 0,
  totalInRange: 110,
  current: 110,
  remaining: 0,
  percent: 100,
  daysLeft: 8,
  perDay: null,
  done: true,
});
// Không tính log sau mốc thời gian
const futureLog = [...streakLogs, { id: 18, date: "2027-01-05", exercise: "pullup", reps: 500 }];
assert.equal(computeGoalProgress(futureLog, "pullup", { target: 50, deadline: "2026-12-31" }, "2026-12-23").current, 25);

const backupWithGoals = validateBackupData({
  logs,
  goals: { pullup: { target: 500, deadline: "2026-12-31" }, pushup: { target: 1000, deadline: "2027-01-31" } },
});
assert.equal(backupWithGoals.ok, true);
assert.deepEqual(backupWithGoals.goals, {
  pullup: { target: 500, deadline: "2026-12-31", baseline: 0 },
  pushup: { target: 1000, deadline: "2027-01-31", baseline: 0 },
});
assert.equal(validateBackupData({ logs }).goals, null);
assert.equal(validateBackupData({ logs }).completedGoals, null);

// Test tự động lưu mục tiêu đã hoàn thành và reset goal về mặc định
const goalLogs = [
  { id: 30, date: "2026-12-30", exercise: "pullup", reps: 30 },
  { id: 31, date: "2027-01-01", exercise: "pullup", reps: 25 },
  { id: 32, date: "2027-01-01", exercise: "pushup", reps: 40 },
];
const activeGoals = {
  pullup: { target: 50, deadline: "2027-01-10" },
  pushup: { target: 100, deadline: "2027-01-10" },
};
const completedResult = checkAndCompleteGoals(goalLogs, activeGoals, [], "2027-01-01");
assert.equal(completedResult.completedNow.length, 1);
assert.equal(completedResult.completedNow[0].exercise, "pullup");
assert.equal(completedResult.completedNow[0].target, 50);
assert.equal(completedResult.completedNow[0].achieved, 55);
assert.equal(completedResult.completedNow[0].deadline, "2027-01-10");
assert.equal(completedResult.completedNow[0].completedAt, "2027-01-01");
assert.deepEqual(completedResult.goals.pullup, { target: 0, deadline: "", baseline: 55 });
assert.deepEqual(completedResult.goals.pushup, { target: 100, deadline: "2027-01-10", baseline: 0 });
// Đặt goal mới sau khi hoàn thành phải bắt đầu tính từ 0 (không cộng lại 55 rep cũ)
const nextPullProgress = computeGoalProgress(
  goalLogs,
  "pullup",
  { target: 100, deadline: "2027-02-01", baseline: completedResult.goals.pullup.baseline },
  "2027-01-01"
);
assert.equal(nextPullProgress.current, 0);
assert.equal(nextPullProgress.percent, 0);

const backupCompleted = validateBackupData({ logs, goals: activeGoals, completedGoals: completedResult.completedGoals });
assert.equal(backupCompleted.ok, true);
assert.equal(backupCompleted.completedGoals.length, 1);
assert.equal(normalizeCompletedGoals([{ exercise: "pullup", target: -1, achieved: 10, completedAt: "2027-01-01" }]).length, 0);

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
