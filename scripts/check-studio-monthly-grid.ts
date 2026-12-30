/**
 * 한달 일정(monthly) 날짜 격자 계산 검사.
 *
 * 렌더러·에디터·사용자 화면이 같은 계산을 쓰므로, 줄 수(4~6)·칸 날짜·칸 위치·
 * 칸 누르기·지난달 불러오기·반복 채우기·오래된 달 정리를 여기서 고정한다.
 */
import assert from "node:assert/strict";

import type { StudioMonthlyGridBox } from "../src/types/template-studio-monthly";
import {
  addMonths,
  buildMonthlyGrid,
  copyMonthBySameWeekday,
  fillMonthWeekdays,
  getDaysInMonth,
  getMonthRowCount,
  getMonthlyCellRect,
  getMonthlyMonthLabels,
  getNthWeekdayDay,
  hitTestMonthlyCell,
  isDateKey,
  isMonthKey,
  pruneMonthlyDays,
} from "../src/utils/template-studio/monthly-grid";

// 달 키
assert.equal(isMonthKey("2027-01"), true);
assert.equal(isMonthKey("2027-13"), false);
assert.equal(isMonthKey("2027-1"), false);
assert.equal(isDateKey("2027-02-29"), false);
assert.equal(isDateKey("2028-02-29"), true);
assert.equal(addMonths("2027-01", -1), "2026-12");
assert.equal(addMonths("2026-12", 1), "2027-01");
assert.equal(addMonths("2027-01", -13), "2025-12");

// 날 수
assert.equal(getDaysInMonth("2027-02"), 28);
assert.equal(getDaysInMonth("2028-02"), 29);
assert.equal(getDaysInMonth("2027-04"), 30);
assert.equal(getDaysInMonth("2027-12"), 31);

// 줄 수: 2027년은 1·5·10월이 6줄, 2026-02는 4줄(일요일 시작 평년 2월)
const rows2027 = Array.from({ length: 12 }, (_, i) =>
  getMonthRowCount(`2027-${String(i + 1).padStart(2, "0")}`),
);
assert.deepEqual(
  rows2027.map((rows, i) => (rows === 6 ? i + 1 : null)).filter(Boolean),
  [1, 5, 10],
);
assert.equal(getMonthRowCount("2026-02"), 4);
assert.equal(getMonthRowCount("2027-02"), 5);

// 격자 칸: 2027-01은 금요일 시작 → 앞에 이번 달 아닌 칸 5개
const jan = buildMonthlyGrid("2027-01");
assert.equal(jan.rows, 6);
assert.equal(jan.cells.length, 42);
assert.deepEqual(
  jan.cells.slice(0, 6).map((c) => [c.dateKey, c.inMonth]),
  [
    ["2026-12-27", false],
    ["2026-12-28", false],
    ["2026-12-29", false],
    ["2026-12-30", false],
    ["2026-12-31", false],
    ["2027-01-01", true],
  ],
);
assert.equal(jan.cells[5].weekday, 5);
assert.equal(jan.cells.filter((c) => c.inMonth).length, 31);
assert.equal(jan.cells[41].dateKey, "2027-02-06");
for (const cell of jan.cells) assert.equal(cell.weekday, cell.column);

const feb2026 = buildMonthlyGrid("2026-02");
assert.equal(feb2026.cells.length, 28);
assert.equal(feb2026.cells.every((c) => c.inMonth), true);

// 칸 위치: 너비 1810 = 칸 7×250 + 틈 6×10
const box: StudioMonthlyGridBox = {
  left: 100,
  top: 200,
  width: 1810,
  height: 900,
  columnGap: 10,
  rowGap: 12,
};
const r5 = getMonthlyCellRect(box, 5, 0, 0);
assert.equal(r5.width, 250);
assert.equal(r5.height, (900 - 12 * 4) / 5);
const r6last = getMonthlyCellRect(box, 6, 5, 6);
assert.equal(r6last.left + r6last.width, box.left + box.width);
assert.ok(Math.abs(r6last.top + r6last.height - (box.top + box.height)) < 1e-9);
assert.ok(r6last.height < r5.height, "6줄 달은 칸 높이를 줄인다");

// 칸 누르기: 1월 1일(0줄 5열), 칸 사이 틈, 이번 달 아닌 칸
const jan1 = getMonthlyCellRect(box, 6, 0, 5);
assert.equal(
  hitTestMonthlyCell(jan, box, jan1.left + 1, jan1.top + 1)?.dateKey,
  "2027-01-01",
);
assert.equal(hitTestMonthlyCell(jan, box, jan1.left - 5, jan1.top + 1), null);
assert.equal(hitTestMonthlyCell(jan, box, box.left + 1, box.top + 1), null);
assert.equal(hitTestMonthlyCell(jan, box, 0, 0), null);

// 월 제목
assert.deepEqual(getMonthlyMonthLabels("2027-01"), {
  number: "01",
  nameEn: "JANUARY",
  year: "2027",
  label: "2027.01",
});

// n번째 요일
assert.equal(getNthWeekdayDay("2027-01", 5, 1), 1); // 첫째 금요일
assert.equal(getNthWeekdayDay("2027-01", 3, 1), 6); // 첫째 수요일
assert.equal(getNthWeekdayDay("2027-02", 3, 5), null); // 2월엔 다섯째 수요일 없음

// 지난달 불러오기: 같은 요일 자리
const copied = copyMonthBySameWeekday(
  {
    "2027-01-06": { status: "on", title: "첫째 수요일" },
    "2027-01-27": { status: "off" }, // 넷째 수요일
    "2027-01-29": { status: "on", title: "다섯째 금요일" },
    "2026-12-31": { status: "on", title: "다른 달" },
  },
  "2027-01",
  "2027-02",
);
assert.deepEqual(copied, {
  "2027-02-03": { status: "on", title: "첫째 수요일" },
  "2027-02-24": { status: "off" },
});

// 반복 채우기: 2027-02 월·수·금
const filled = fillMonthWeekdays(
  { "2027-02-01": { status: "off" } },
  "2027-02",
  [1, 3, 5],
  { status: "on", title: "방송" },
  false,
);
assert.deepEqual(filled["2027-02-01"], { status: "off" });
assert.equal(Object.keys(filled).length, 12);
const overwritten = fillMonthWeekdays(
  { "2027-02-01": { status: "off" } },
  "2027-02",
  [1],
  { status: "on" },
  true,
);
assert.deepEqual(overwritten["2027-02-01"], { status: "on" });

// 오래된 달 정리: 2027-01 기준 2026-01부터 남김, 앞으로의 달 유지
const pruned = pruneMonthlyDays(
  {
    "2025-12-31": { status: "on" },
    "2026-01-01": { status: "on" },
    "2027-03-01": { status: "on" },
    "bad-key": { status: "on" },
  },
  "2027-01",
);
assert.deepEqual(Object.keys(pruned), ["2026-01-01", "2027-03-01"]);

console.log("check-studio-monthly-grid: ok");
