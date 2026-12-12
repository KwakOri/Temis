import {
  StudioBuiltinFieldDefinition,
  StudioBuiltinFieldId,
  StudioDayLabelFormat,
  StudioTimeFormat,
  StudioTimetableDayDefinition,
  StudioRuntimeValues,
  StudioTemplateDocument,
} from "@/types/template-studio";
import {
  getStudioDatePartsWithDayOffset,
  getStudioWeekEndParts,
  getStudioWeekStartParts,
  parseStudioIsoDateParts,
  resolveStudioDateRangeText,
  resolveStudioSingleDateText,
  resolveStudioWeekDateText,
} from "@/utils/template-studio/date-template";
import {
  getStudioRuntimeInputValue,
  type StudioRuntimeContext,
} from "@/utils/template-studio/input-values";
import { getThumbnailWeekDatesInputId } from "@/utils/thumbnail-studio/week-dates";
import { isStudioTimetableCapabilityEnabled } from "@/utils/template-studio/timetable-capabilities";
import { getStudioTimetableWeekdayIndex } from "@/utils/template-studio/timetable-day-order";
import { formatTime } from "@/utils/time-formatter";

export const STUDIO_BUILTIN_FIELDS: StudioBuiltinFieldDefinition[] = [
  {
    id: "day.label",
    type: "text",
    scope: "day",
    label: "Day Label",
  },
  {
    id: "day.short_label",
    type: "text",
    scope: "day",
    label: "Day Short Label",
  },
  {
    id: "day.date",
    type: "text",
    scope: "day",
    label: "Day Date",
  },
  {
    id: "day.offline_memo",
    type: "text",
    scope: "day",
    label: "Offline Memo",
    capabilityFlags: ["offlineMemo"],
  },
  {
    id: "day.is_offline",
    type: "boolean",
    scope: "day",
    label: "Day Offline",
  },
  {
    id: "week.date_range",
    type: "text",
    scope: "global",
    label: "Week Date Range",
  },
  {
    id: "week.start_date",
    type: "text",
    scope: "global",
    label: "Week Start Date",
  },
  {
    id: "week.end_date",
    type: "text",
    scope: "global",
    label: "Week End Date",
  },
  {
    id: "entry.main_title",
    type: "text",
    scope: "entry",
    label: "Main Title",
  },
  {
    id: "entry.sub_title",
    type: "text",
    scope: "entry",
    label: "Sub Title",
  },
  {
    id: "entry.time",
    type: "text",
    scope: "entry",
    label: "Time",
  },
  {
    id: "entry.status",
    type: "status",
    scope: "entry",
    label: "Entry Status",
  },
  {
    id: "entry.status_label",
    type: "text",
    scope: "entry",
    label: "Entry Status Label",
  },
  {
    id: "entry.is_offline",
    type: "boolean",
    scope: "entry",
    label: "Entry Offline",
  },
  {
    id: "entry.is_multi",
    type: "boolean",
    scope: "entry",
    label: "Entry Multi",
    capabilityFlags: ["multi"],
  },
  {
    id: "entry.is_offline_memo",
    type: "boolean",
    scope: "entry",
    label: "Entry Offline Memo",
    capabilityFlags: ["offlineMemo"],
  },
];

export const getStudioBuiltinField = (
  fieldId: StudioBuiltinFieldId,
): StudioBuiltinFieldDefinition | null =>
  STUDIO_BUILTIN_FIELDS.find(
    (field) =>
      field.id === (fieldId === "day.short_label" ? "day.label" : fieldId),
  ) ?? null;

export const isStudioBuiltinFieldId = (
  fieldId: string,
): fieldId is StudioBuiltinFieldId =>
  STUDIO_BUILTIN_FIELDS.some((field) => field.id === fieldId);

export const isStudioBuiltinFieldAvailable = (
  document: StudioTemplateDocument,
  field: StudioBuiltinFieldDefinition,
): boolean =>
  (field.capabilityFlags ?? []).every((capabilityKey) =>
    isStudioTimetableCapabilityEnabled(
      document.domains?.timetable,
      capabilityKey,
    ),
  );

export const getStudioAvailableBuiltinFields = (
  document: StudioTemplateDocument,
): StudioBuiltinFieldDefinition[] =>
  STUDIO_BUILTIN_FIELDS.filter(
    (field) =>
      field.id !== "day.short_label" &&
      isStudioBuiltinFieldAvailable(document, field),
  );

export const STUDIO_DAY_LABEL_FORMAT_OPTIONS: Array<{
  value: StudioDayLabelFormat;
  label: string;
  template: string;
}> = [
  {
    value: "default",
    label: "설정된 요일명",
    template: "${label}",
  },
  {
    value: "documentShort",
    label: "설정된 요일 약칭",
    template: "${shortLabel}",
  },
  {
    value: "long",
    label: "영문 요일",
    template: "${weekday}",
  },
  {
    value: "short",
    label: "영문 요일 약칭",
    template: "${weekdayShort}",
  },
  {
    value: "shortUpper",
    label: "영문 요일 약칭 대문자",
    template: "${weekdayShortUpper}",
  },
  {
    value: "shortLower",
    label: "영문 요일 약칭 소문자",
    template: "${weekdayShortLower}",
  },
  {
    value: "koreanLong",
    label: "한글 요일",
    template: "${weekdayKo}",
  },
  {
    value: "koreanShort",
    label: "한글 요일 약칭",
    template: "${weekdayKoShort}",
  },
];

const STUDIO_DAY_LABEL_FORMAT_VALUES = new Set<StudioDayLabelFormat>([
  ...STUDIO_DAY_LABEL_FORMAT_OPTIONS.map((option) => option.value),
  "custom",
]);

export const STUDIO_DAY_LABEL_TEMPLATE_TOKENS =
  STUDIO_DAY_LABEL_FORMAT_OPTIONS.map((option) => option.template);

/** Old short-label bindings retain the document's exact short label. */
export const getStudioDayLabelFormat = (
  fieldId: StudioBuiltinFieldId,
  format?: StudioDayLabelFormat,
): StudioDayLabelFormat => {
  const normalized = normalizeStudioDayLabelFormat(format);
  return fieldId === "day.short_label" && normalized === "default"
    ? "documentShort"
    : normalized;
};

export const getStudioDayLabelTemplateValue = (
  fieldId: StudioBuiltinFieldId,
  format?: StudioDayLabelFormat,
  template?: string,
): string =>
  template ??
  STUDIO_DAY_LABEL_FORMAT_OPTIONS.find(
    (option) => option.value === getStudioDayLabelFormat(fieldId, format),
  )?.template ??
  "${label}";

const STUDIO_DAY_LABELS_BY_ID: Record<
  string,
  {
    long: string;
    short: string;
    koreanLong: string;
    koreanShort: string;
  }
> = {
  mon: {
    long: "Monday",
    short: "Mon",
    koreanLong: "월요일",
    koreanShort: "월",
  },
  tue: {
    long: "Tuesday",
    short: "Tue",
    koreanLong: "화요일",
    koreanShort: "화",
  },
  wed: {
    long: "Wednesday",
    short: "Wed",
    koreanLong: "수요일",
    koreanShort: "수",
  },
  thu: {
    long: "Thursday",
    short: "Thu",
    koreanLong: "목요일",
    koreanShort: "목",
  },
  fri: {
    long: "Friday",
    short: "Fri",
    koreanLong: "금요일",
    koreanShort: "금",
  },
  sat: {
    long: "Saturday",
    short: "Sat",
    koreanLong: "토요일",
    koreanShort: "토",
  },
  sun: {
    long: "Sunday",
    short: "Sun",
    koreanLong: "일요일",
    koreanShort: "일",
  },
};

const normalizeStudioDayKey = (
  day: StudioTimetableDayDefinition | null | undefined,
): string | null => {
  if (!day) return null;
  const rawKey = day.id || day.shortLabel || day.label;
  const normalized = rawKey.trim().toLowerCase();
  if (STUDIO_DAY_LABELS_BY_ID[normalized]) return normalized;

  const longMatch = Object.entries(STUDIO_DAY_LABELS_BY_ID).find(
    ([, labels]) => labels.long.toLowerCase() === normalized,
  );
  if (longMatch) return longMatch[0];

  const shortMatch = Object.entries(STUDIO_DAY_LABELS_BY_ID).find(
    ([, labels]) => labels.short.toLowerCase() === normalized,
  );
  return shortMatch?.[0] ?? null;
};

export const isStudioDayLabelBuiltinField = (
  fieldId: StudioBuiltinFieldId,
): boolean => fieldId === "day.label" || fieldId === "day.short_label";

export const isStudioTimeBuiltinField = (
  fieldId: StudioBuiltinFieldId,
): boolean => fieldId === "entry.time";

export const STUDIO_TIME_FORMAT_OPTIONS: Array<{
  value: StudioTimeFormat;
  label: string;
}> = [
  { value: "full", label: "24-hour · 09:00" },
  { value: "half", label: "12-hour · AM 09:00" },
  { value: "meridiem", label: "AM/PM only · AM" },
];

export const STUDIO_TIME_DEFAULT_FORMAT: StudioTimeFormat = "full";
export const STUDIO_TIME_DEFAULT_AM_TEXT = "AM";
export const STUDIO_TIME_DEFAULT_PM_TEXT = "PM";

export const normalizeStudioTimeFormat = (
  value: StudioTimeFormat | null | undefined,
): StudioTimeFormat =>
  value === "half" || value === "meridiem" ? value : STUDIO_TIME_DEFAULT_FORMAT;

export const normalizeStudioTimeText = (
  value: string | null | undefined,
  fallback: string,
): string => (typeof value === "string" ? value : fallback);

export const normalizeStudioDayLabelFormat = (
  value: StudioDayLabelFormat | null | undefined,
): StudioDayLabelFormat =>
  value && STUDIO_DAY_LABEL_FORMAT_VALUES.has(value) ? value : "default";

export const formatStudioDayLabel = (
  day: StudioTimetableDayDefinition | null | undefined,
  fieldId: StudioBuiltinFieldId,
  format?: StudioDayLabelFormat | null,
  template?: string,
): string => {
  if (typeof template === "string") {
    if (!day) return "";
    const tokenFormats: Record<string, StudioDayLabelFormat> = {
      label: "default",
      shortLabel: "documentShort",
      weekday: "long",
      weekdayShort: "short",
      weekdayShortUpper: "shortUpper",
      weekdayShortLower: "shortLower",
      weekdayKo: "koreanLong",
      weekdayKoShort: "koreanShort",
    };
    return template.replace(
      /\$\{\s*([A-Za-z]+)\s*\}/g,
      (match, token: string) =>
        Object.hasOwn(tokenFormats, token)
          ? formatStudioDayLabel(day, "day.label", tokenFormats[token])
          : match,
    );
  }
  const normalizedFormat = normalizeStudioDayLabelFormat(format);
  const defaultValue =
    fieldId === "day.short_label"
      ? (day?.shortLabel ?? day?.label)
      : day?.label;
  if (normalizedFormat === "default") return defaultValue ?? "";
  if (normalizedFormat === "documentShort")
    return day?.shortLabel ?? day?.label ?? "";

  const dayKey = normalizeStudioDayKey(day);
  const labels = dayKey ? STUDIO_DAY_LABELS_BY_ID[dayKey] : null;
  const shortValue = labels?.short ?? day?.shortLabel ?? day?.label ?? "";

  if (normalizedFormat === "long") return labels?.long ?? day?.label ?? "";
  if (normalizedFormat === "short") return shortValue;
  if (normalizedFormat === "shortUpper") return shortValue.toUpperCase();
  if (normalizedFormat === "shortLower") return shortValue.toLowerCase();
  if (normalizedFormat === "koreanLong") {
    return labels?.koreanLong ?? defaultValue ?? "";
  }
  if (normalizedFormat === "koreanShort") {
    return labels?.koreanShort ?? defaultValue ?? "";
  }

  return defaultValue ?? "";
};

export interface StudioBuiltinFieldResolveOptions {
  dayLabelFormat?: StudioDayLabelFormat;
  dayLabelTemplate?: string;
  dateRangeFormat?: string;
  dateRangeTemplate?: string;
  timeFormat?: StudioTimeFormat;
  timeAmText?: string;
  timePmText?: string;
}

const getThumbnailWeekDateSource = (
  document: StudioTemplateDocument,
  values: StudioRuntimeValues,
) => {
  const inputId = getThumbnailWeekDatesInputId(document);
  if (!inputId) return null;

  const input = document.inputs[inputId];
  return {
    date: input
      ? getStudioRuntimeInputValue(input, values)
      : values.global[inputId],
    locale: (
      document.domains?.thumbnail?.weekDates as { locale?: string } | undefined
    )?.locale,
  };
};

const getContextEntry = (
  values: StudioRuntimeValues,
  context: StudioRuntimeContext = {},
) => {
  if (!context.dayId || context.entryIndex === undefined) return null;
  return (
    values.timetable.entriesByDay[context.dayId]?.[context.entryIndex] ?? null
  );
};

const getStatusDefinition = (
  document: StudioTemplateDocument,
  values: StudioRuntimeValues,
  context: StudioRuntimeContext = {},
) => {
  const entry = getContextEntry(values, context);
  if (!entry) return null;
  return document.domains?.timetable?.statuses[entry.statusId] ?? null;
};

const getBooleanText = (value: boolean): string => (value ? "Yes" : "No");

const getDayDateParts = (
  document: StudioTemplateDocument,
  values: StudioRuntimeValues,
  context: StudioRuntimeContext = {},
) => {
  const timetable = document.domains?.timetable;
  const day = context.dayId ? timetable?.days[context.dayId] : null;
  const runtimeWeekStartDate = values.timetable.weekStartDate;
  if (day && parseStudioIsoDateParts(runtimeWeekStartDate)) {
    return getStudioDatePartsWithDayOffset(
      runtimeWeekStartDate,
      getStudioTimetableWeekdayIndex(day),
    );
  }
  if (day?.date) return parseStudioIsoDateParts(day.date);

  if (!day || !timetable?.week?.startDate) return null;
  return getStudioDatePartsWithDayOffset(
    timetable.week.startDate,
    getStudioTimetableWeekdayIndex(day),
  );
};

const toStudioIsoDate = (
  parts: ReturnType<typeof parseStudioIsoDateParts>,
): string | undefined =>
  parts ? `${parts.year}-${parts.month}-${parts.day}` : undefined;

export const resolveStudioBuiltinFieldValue = (
  document: StudioTemplateDocument,
  values: StudioRuntimeValues,
  fieldId: StudioBuiltinFieldId,
  context: StudioRuntimeContext = {},
  options: StudioBuiltinFieldResolveOptions = {},
): string => {
  const day = context.dayId
    ? document.domains?.timetable?.days[context.dayId]
    : null;
  const entry = getContextEntry(values, context);
  const status = getStatusDefinition(document, values, context);
  const timetable = document.domains?.timetable;

  if (isStudioDayLabelBuiltinField(fieldId)) {
    return formatStudioDayLabel(
      day,
      fieldId,
      options.dayLabelFormat,
      options.dayLabelTemplate,
    );
  }
  if (fieldId === "day.date") {
    const dateParts = getDayDateParts(document, values, context);
    return resolveStudioSingleDateText({
      date: dateParts
        ? `${dateParts.year}-${dateParts.month}-${dateParts.day}`
        : undefined,
      // timetable의 기존 day.date 출력은 MM.DD였으므로, 옵션이 없을 때도
      // single-date resolver의 기본값을 short로 고정해 하위 호환을 지킨다.
      format: options.dateRangeFormat ?? "short",
      template: options.dateRangeTemplate,
    });
  }

  if (fieldId === "day.offline_memo") {
    return context.dayId
      ? (values.timetable.offlineMemoByDay?.[context.dayId] ?? "Offline memo")
      : "Offline memo";
  }

  if (fieldId === "day.is_offline") {
    const dayEntries = context.dayId
      ? (values.timetable.entriesByDay[context.dayId] ?? [])
      : [];
    const isOffline =
      dayEntries.length > 0 &&
      dayEntries.every((dayEntry) => {
        const dayEntryStatus =
          document.domains?.timetable?.statuses[dayEntry.statusId];
        return dayEntryStatus?.baseStatus === "offline";
      });

    return getBooleanText(isOffline);
  }

  if (fieldId === "week.start_date") {
    const thumbnailSource = getThumbnailWeekDateSource(document, values);
    if (thumbnailSource) {
      return resolveStudioSingleDateText({
        date: thumbnailSource.date,
        format: options.dateRangeFormat,
        template: options.dateRangeTemplate,
        locale: thumbnailSource.locale,
      });
    }
    return resolveStudioSingleDateText({
      date: toStudioIsoDate(
        getStudioWeekStartParts(document, values.timetable.weekStartDate),
      ),
      format: options.dateRangeFormat,
      template: options.dateRangeTemplate,
    });
  }

  if (fieldId === "week.end_date") {
    const thumbnailSource = getThumbnailWeekDateSource(document, values);
    if (thumbnailSource) {
      return resolveStudioSingleDateText({
        date: thumbnailSource.date,
        format: options.dateRangeFormat,
        template: options.dateRangeTemplate,
        locale: thumbnailSource.locale,
      });
    }
    return resolveStudioSingleDateText({
      date: toStudioIsoDate(
        getStudioWeekEndParts(document, values.timetable.weekStartDate),
      ),
      format: options.dateRangeFormat,
      template: options.dateRangeTemplate,
    });
  }

  if (fieldId === "week.date_range") {
    const thumbnailSource = getThumbnailWeekDateSource(document, values);
    if (thumbnailSource) {
      return resolveStudioDateRangeText({
        startDate: thumbnailSource.date,
        format: options.dateRangeFormat,
        template: options.dateRangeTemplate,
        locale: thumbnailSource.locale,
      });
    }
    return resolveStudioWeekDateText(document, {
      startDate: values.timetable.weekStartDate,
      format: options.dateRangeFormat,
      template: options.dateRangeTemplate,
    });
  }

  if (fieldId === "entry.main_title") {
    return entry?.mainTitle ?? "메인타이틀\n적는 곳";
  }

  if (fieldId === "entry.sub_title")
    return entry?.subTitle ?? "서브타이틀 적는 곳";
  if (fieldId === "entry.time") {
    const timeFormat = normalizeStudioTimeFormat(options.timeFormat);
    // A guerrilla stream has no hour, so an AM/PM-only slot stays empty
    // instead of repeating the "게릴라" label next to the time slot.
    if (entry?.isGuerrilla) return timeFormat === "meridiem" ? "" : "게릴라";

    return formatTime(
      entry?.time ?? "09:00",
      timeFormat,
      true,
      {
        am: normalizeStudioTimeText(
          options.timeAmText,
          STUDIO_TIME_DEFAULT_AM_TEXT,
        ),
        pm: normalizeStudioTimeText(
          options.timePmText,
          STUDIO_TIME_DEFAULT_PM_TEXT,
        ),
      },
    );
  }
  if (fieldId === "entry.status") return entry?.statusId ?? "";
  if (fieldId === "entry.status_label")
    return status?.label ?? entry?.statusId ?? "";

  if (fieldId === "entry.is_offline") {
    return getBooleanText(status?.baseStatus === "offline");
  }

  if (fieldId === "entry.is_multi") {
    const isEnabled = isStudioTimetableCapabilityEnabled(timetable, "multi");
    return getBooleanText(isEnabled && entry?.statusId === "multi");
  }

  if (fieldId === "entry.is_offline_memo") {
    const isEnabled = isStudioTimetableCapabilityEnabled(
      timetable,
      "offlineMemo",
    );
    return getBooleanText(isEnabled && entry?.statusId === "offlineMemo");
  }

  return "";
};
