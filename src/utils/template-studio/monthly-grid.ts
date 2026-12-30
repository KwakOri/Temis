/**
 * 한달 일정(monthly) 날짜 격자 계산.
 *
 * 렌더러, 에디터 격자 미리보기, 사용자 화면의 칸 누르기가 모두 이 계산을 같이
 * 쓴다. 그래야 그림에 찍힌 칸과 누르는 자리가 어긋나지 않는다.
 *
 * 날짜 계산은 모두 UTC로 한다. 서버와 브라우저의 시간대가 달라도 같은 달은 같은
 * 격자가 나와야 하기 때문이다. 주 시작은 일요일 고정(12/29 확정).
 */
import type {
  StudioDateKey,
  StudioMonthKey,
  StudioMonthlyDayValue,
  StudioMonthlyGridBox,
} from "@/types/template-studio-monthly";

export const MONTHLY_COLUMNS = 7;
/** 최근 몇 개월 값을 보관하는지(지금 달 포함, 앞으로의 달은 따로 보관) */
export const MONTHLY_KEEP_PAST_MONTHS = 13;

const MONTH_NAMES_EN = [
  "JANUARY",
  "FEBRUARY",
  "MARCH",
  "APRIL",
  "MAY",
  "JUNE",
  "JULY",
  "AUGUST",
  "SEPTEMBER",
  "OCTOBER",
  "NOVEMBER",
  "DECEMBER",
] as const;

const MONTH_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const pad2 = (value: number) => String(value).padStart(2, "0");

export interface ParsedMonthKey {
  year: number;
  /** 1~12 */
  month: number;
}

export const isMonthKey = (value: unknown): value is StudioMonthKey =>
  typeof value === "string" && MONTH_KEY_PATTERN.test(value);

export const parseMonthKey = (value: StudioMonthKey): ParsedMonthKey => {
  const match = MONTH_KEY_PATTERN.exec(value);
  if (!match) throw new Error(`올바른 달 키가 아닙니다: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]) };
};

export const toMonthKey = (year: number, month: number): StudioMonthKey => {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}`;
};

export const toDateKey = (
  year: number,
  month: number,
  day: number,
): StudioDateKey => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}`;
};

export const isDateKey = (value: unknown): value is StudioDateKey => {
  if (typeof value !== "string") return false;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  return (
    toDateKey(Number(match[1]), Number(match[2]), Number(match[3])) === value
  );
};

export const getMonthKeyOfDate = (dateKey: StudioDateKey): StudioMonthKey =>
  dateKey.slice(0, 7);

export const addMonths = (
  monthKey: StudioMonthKey,
  delta: number,
): StudioMonthKey => {
  const { year, month } = parseMonthKey(monthKey);
  return toMonthKey(year, month + delta);
};

export const getDaysInMonth = (monthKey: StudioMonthKey): number => {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

/** 1일의 요일(0=일 ~ 6=토) */
export const getFirstWeekday = (monthKey: StudioMonthKey): number => {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
};

/** 일요일 시작 기준 그 달의 줄 수(4~6) */
export const getMonthRowCount = (monthKey: StudioMonthKey): number =>
  Math.ceil(
    (getFirstWeekday(monthKey) + getDaysInMonth(monthKey)) / MONTHLY_COLUMNS,
  );

export interface MonthlyGridCell {
  /** 0부터 */
  index: number;
  row: number;
  /** 0=일 ~ 6=토 */
  column: number;
  weekday: number;
  dateKey: StudioDateKey;
  /** 1~31 */
  day: number;
  inMonth: boolean;
}

export interface MonthlyGrid {
  month: StudioMonthKey;
  rows: number;
  daysInMonth: number;
  cells: MonthlyGridCell[];
}

/**
 * 그 달의 격자 칸을 만든다. 칸 수는 줄 수 × 7이다(28·35·42).
 * 앞뒤의 이번 달이 아닌 칸에도 실제 날짜를 넣어 둔다(outside 칸에서 날짜를
 * 보여 줄지는 디자인이 정한다).
 */
export const buildMonthlyGrid = (monthKey: StudioMonthKey): MonthlyGrid => {
  const { year, month } = parseMonthKey(monthKey);
  const firstWeekday = getFirstWeekday(monthKey);
  const daysInMonth = getDaysInMonth(monthKey);
  const rows = getMonthRowCount(monthKey);
  const cells: MonthlyGridCell[] = [];

  for (let index = 0; index < rows * MONTHLY_COLUMNS; index += 1) {
    const offset = index - firstWeekday;
    const date = new Date(Date.UTC(year, month - 1, 1 + offset));
    cells.push({
      index,
      row: Math.floor(index / MONTHLY_COLUMNS),
      column: index % MONTHLY_COLUMNS,
      weekday: date.getUTCDay(),
      dateKey: toDateKey(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        date.getUTCDate(),
      ),
      day: date.getUTCDate(),
      inMonth: offset >= 0 && offset < daysInMonth,
    });
  }

  return { month: monthKey, rows, daysInMonth, cells };
};

export interface MonthlyCellRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 격자 상자 안의 칸 위치. 칸 너비는 고정이고, 줄 수가 많으면 칸 높이를 줄여서
 * 상자 안에 다 넣는다(6줄 달 확정안).
 */
export const getMonthlyCellRect = (
  box: StudioMonthlyGridBox,
  rows: number,
  row: number,
  column: number,
): MonthlyCellRect => {
  const width =
    (box.width - box.columnGap * (MONTHLY_COLUMNS - 1)) / MONTHLY_COLUMNS;
  const height = (box.height - box.rowGap * (rows - 1)) / rows;
  return {
    left: box.left + column * (width + box.columnGap),
    top: box.top + row * (height + box.rowGap),
    width,
    height,
  };
};

export const layoutMonthlyGrid = (
  grid: MonthlyGrid,
  box: StudioMonthlyGridBox,
): Array<MonthlyGridCell & { rect: MonthlyCellRect }> =>
  grid.cells.map((cell) => ({
    ...cell,
    rect: getMonthlyCellRect(box, grid.rows, cell.row, cell.column),
  }));

/**
 * 그림 좌표(캔버스 기준)에 있는 이번 달 칸을 찾는다. 칸 사이 틈이나 이번 달이
 * 아닌 칸이면 null.
 */
export const hitTestMonthlyCell = (
  grid: MonthlyGrid,
  box: StudioMonthlyGridBox,
  x: number,
  y: number,
): MonthlyGridCell | null => {
  for (const cell of grid.cells) {
    const rect = getMonthlyCellRect(box, grid.rows, cell.row, cell.column);
    if (
      x >= rect.left &&
      x < rect.left + rect.width &&
      y >= rect.top &&
      y < rect.top + rect.height
    ) {
      return cell.inMonth ? cell : null;
    }
  }
  return null;
};

export interface MonthlyMonthLabels {
  /** "01" */
  number: string;
  /** "JANUARY" */
  nameEn: string;
  /** "2027" */
  year: string;
  /** "2027.01" */
  label: string;
}

export const getMonthlyMonthLabels = (
  monthKey: StudioMonthKey,
): MonthlyMonthLabels => {
  const { year, month } = parseMonthKey(monthKey);
  return {
    number: pad2(month),
    nameEn: MONTH_NAMES_EN[month - 1],
    year: String(year),
    label: `${year}.${pad2(month)}`,
  };
};

/** 그 날이 그 달의 몇 번째 같은 요일인지(1~5) */
export const getWeekdayOrdinal = (day: number): number =>
  Math.floor((day - 1) / 7) + 1;

/** 그 달의 n번째 weekday 날짜(1~31). 없으면 null */
export const getNthWeekdayDay = (
  monthKey: StudioMonthKey,
  weekday: number,
  ordinal: number,
): number | null => {
  const first = getFirstWeekday(monthKey);
  const day = 1 + ((weekday - first + 7) % 7) + (ordinal - 1) * 7;
  return day <= getDaysInMonth(monthKey) ? day : null;
};

export type MonthlyDays = Record<StudioDateKey, StudioMonthlyDayValue>;

export const getMonthDays = (
  days: MonthlyDays,
  monthKey: StudioMonthKey,
): MonthlyDays =>
  Object.fromEntries(
    Object.entries(days).filter(
      ([dateKey]) => getMonthKeyOfDate(dateKey) === monthKey,
    ),
  );

/**
 * 지난달 불러오기: 같은 요일 자리(n번째 ○요일)로 복사한 이번 달 값을 돌려준다.
 * - 지난달 다섯째 ○요일이 이번 달에 없으면 버린다.
 * - 이번 달에만 있는 다섯째 ○요일은 비운다(결과에 키 없음).
 * 이번 달에 이미 있던 값과 합치는 일은 부르는 쪽이 정한다.
 */
export const copyMonthBySameWeekday = (
  days: MonthlyDays,
  fromMonth: StudioMonthKey,
  toMonth: StudioMonthKey,
): MonthlyDays => {
  const fromFirst = getFirstWeekday(fromMonth);
  const { year, month } = parseMonthKey(toMonth);
  const result: MonthlyDays = {};

  for (const [dateKey, value] of Object.entries(getMonthDays(days, fromMonth))) {
    const day = Number(dateKey.slice(8, 10));
    const weekday = (fromFirst + day - 1) % 7;
    const targetDay = getNthWeekdayDay(
      toMonth,
      weekday,
      getWeekdayOrdinal(day),
    );
    if (targetDay === null) continue;
    result[toDateKey(year, month, targetDay)] = { ...value };
  }

  return result;
};

/**
 * 반복 채우기: 고른 요일들의 칸에 같은 값을 넣은 이번 달 값을 돌려준다.
 * overwrite가 false면 이미 찬 칸은 그대로 둔다.
 */
export const fillMonthWeekdays = (
  days: MonthlyDays,
  monthKey: StudioMonthKey,
  weekdays: number[],
  value: StudioMonthlyDayValue,
  overwrite: boolean,
): MonthlyDays => {
  const { year, month } = parseMonthKey(monthKey);
  const first = getFirstWeekday(monthKey);
  const wanted = new Set(weekdays);
  const result: MonthlyDays = { ...days };

  for (let day = 1; day <= getDaysInMonth(monthKey); day += 1) {
    if (!wanted.has((first + day - 1) % 7)) continue;
    const dateKey = toDateKey(year, month, day);
    if (!overwrite && result[dateKey]) continue;
    result[dateKey] = { ...value };
  }

  return result;
};

/**
 * 저장 전에 오래된 달 값을 잘라 낸다. 기준 달 포함 최근 13개월과 앞으로의 달은
 * 남기고, 날짜 키가 아닌 값은 버린다.
 */
export const pruneMonthlyDays = (
  days: MonthlyDays,
  currentMonth: StudioMonthKey,
  keepPastMonths: number = MONTHLY_KEEP_PAST_MONTHS,
): MonthlyDays => {
  const oldest = addMonths(currentMonth, -(keepPastMonths - 1));
  return Object.fromEntries(
    Object.entries(days).filter(
      ([dateKey]) => isDateKey(dateKey) && getMonthKeyOfDate(dateKey) >= oldest,
    ),
  );
};
