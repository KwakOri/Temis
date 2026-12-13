export type AdminTabId =
  | "workCalendar"
  | "customOrders"
  | "purchases"
  | "salesStats"
  | "settlements"
  | "templates"
  | "studioTemplates"
  | "templateStudio"
  | "teamTimetableStudio"
  | "legacyTemplateAssets"
  | "thumbnailStudio"
  | "templateHub"
  | "artists"
  | "thumbnails"
  | "portfolios"
  | "users"
  | "legacy"
  | "studioTeams"
  | "teams"
  | "teamTemplates"
  | "emailPreview"
  | "access"
  | "settings";

export const ADMIN_DEFAULT_TAB_ID: AdminTabId = "workCalendar";

export const ADMIN_TAB_SEGMENT_BY_ID: Record<AdminTabId, string> = {
  workCalendar: "work-calendar",
  customOrders: "custom-orders",
  purchases: "purchases",
  salesStats: "sales-stats",
  settlements: "settlements",
  templates: "templates",
  studioTemplates: "studio-templates",
  templateStudio: "template-studio",
  teamTimetableStudio: "team-timetable-studio",
  legacyTemplateAssets: "legacy-template-assets",
  thumbnailStudio: "thumbnail-studio",
  templateHub: "template-hub",
  artists: "artists",
  thumbnails: "thumbnails",
  portfolios: "portfolios",
  users: "users",
  legacy: "legacy",
  studioTeams: "studio-teams",
  teams: "teams",
  teamTemplates: "team-templates",
  emailPreview: "email-preview",
  access: "access",
  settings: "settings",
};

export const ADMIN_TAB_ID_BY_SEGMENT = Object.entries(
  ADMIN_TAB_SEGMENT_BY_ID,
).reduce<Record<string, AdminTabId>>((acc, [tabId, segment]) => {
  acc[segment] = tabId as AdminTabId;
  return acc;
}, {});

export const getAdminPathByTabId = (tabId: AdminTabId): string =>
  `/admin/${ADMIN_TAB_SEGMENT_BY_ID[tabId]}`;

export const getAdminTabIdBySegment = (segment: string): AdminTabId | null =>
  ADMIN_TAB_ID_BY_SEGMENT[segment] || null;

export const getAdminTabIdFromQuery = (
  rawTab: string | null | undefined,
): AdminTabId | null => {
  if (!rawTab) {
    return null;
  }

  const bySegment = getAdminTabIdBySegment(rawTab);
  if (bySegment) {
    return bySegment;
  }

  if (Object.hasOwn(ADMIN_TAB_SEGMENT_BY_ID, rawTab)) {
    return rawTab as AdminTabId;
  }

  return null;
};

// 사이드바 「템플릿 관리」 아래로 모인 탭(에디터·레거시 템플릿, 레거시 에셋).
export const TEMPLATE_ADMIN_TAB_IDS: readonly AdminTabId[] = [
  "studioTemplates",
  "templateStudio",
  "teamTimetableStudio",
  "thumbnailStudio",
  "legacy",
  "templates",
  "thumbnails",
  "teamTemplates",
  "legacyTemplateAssets",
];

// 사이드바 「팀 관리」 아래로 모인 탭(레거시 팀·에디터 팀).
export const TEAM_ADMIN_TAB_IDS: readonly AdminTabId[] = [
  "teams",
  "studioTeams",
];

// 사이드바 「판매 관리」 아래로 모인 탭.
export const SALES_ADMIN_TAB_IDS: readonly AdminTabId[] = [
  "purchases",
  "templateHub",
  "salesStats",
  "settlements",
];
