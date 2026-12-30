/**
 * 한달 일정(monthly) 템플릿 타입.
 *
 * 시간표(`domains.timetable`)와 따로 가는 세 번째 종류다. 시간표 타입과 코드는
 * 이 파일을 참조하지 않는다. 요구는 PLANS/MONTHLY_PLANNER_REQUIREMENTS.md(12/29 확정).
 *
 * - 한 날 = 상태(방송/휴방) + 제목 하나. 비운 날은 키가 없다.
 * - 주 시작은 일요일 고정. 6줄 달도 칸 높이를 줄여서 다 넣는다.
 * - 칸 31개는 문서에 저장하지 않고, 그 달 날짜로 위치를 계산해서 찍는다.
 */
import type { StudioNodeId } from "./template-studio";

/** "2027-01" 같은 달 키 */
export type StudioMonthKey = string;
/** "2027-01-21" 같은 날짜 키 */
export type StudioDateKey = string;

export type StudioMonthlyWeekStart = "sun";

export type StudioMonthlyDayStatus = "on" | "off";

/** 칸 하나가 렌더될 때의 모양 */
export type StudioMonthlyCellVariant = "on" | "off" | "empty" | "outside";

export interface StudioMonthlyGridBox {
  left: number;
  top: number;
  width: number;
  height: number;
  columnGap: number;
  rowGap: number;
}

/** 디자이너가 저장하는 문서 쪽 값(`domains.monthly`) */
export interface StudioMonthlyDomain {
  version: 1;
  canvas: { width: number; height: number };
  weekStart: StudioMonthlyWeekStart;
  grid: StudioMonthlyGridBox;
  cells: {
    /** 방송 칸 컴포넌트 루트(필수) */
    on: StudioNodeId;
    /** 휴방 칸 컴포넌트 루트(필수) */
    off: StudioNodeId;
    /** 없으면 방송 칸에서 제목·아이콘을 숨긴 모양 */
    empty?: StudioNodeId;
    /** 이번 달이 아닌 칸. 없으면 투명 */
    outside?: StudioNodeId;
  };
  weekdayHeader?: { nodeId: StudioNodeId };
  capabilities: { icon: { enabled: boolean } };
  titleMaxLength: number;
}

export interface StudioMonthlyDayValue {
  status: StudioMonthlyDayStatus;
  title?: string;
  iconId?: string;
}

/** 사용자가 저장하는 값. 여러 달을 날짜 키로 한 곳에 둔다. */
export interface StudioMonthlyRuntimeValues {
  month: StudioMonthKey;
  days: Record<StudioDateKey, StudioMonthlyDayValue>;
}
