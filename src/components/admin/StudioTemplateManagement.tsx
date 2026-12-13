"use client";

import { TemplateStudioAdminListClient } from "@/app/(root)/admin/template-studio/_components/template-studio-admin-list-client";
import AdminSectionTabs from "@/components/admin/AdminSectionTabs";
import TeamTemplateManagement from "@/components/admin/TeamTemplateManagement";
import TemplateManagement from "@/components/admin/TemplateManagement";
import ThumbnailManagement from "@/components/admin/ThumbnailManagement";
import { LegacyAssetList } from "@/components/admin/legacy-template-assets/LegacyAssetList";
import EngineFilterChips from "@/components/admin/EngineFilterChips";
import { useRouter, useSearchParams } from "next/navigation";

const sections = [
  { value: "timetable", label: "시간표" },
  { value: "team", label: "팀시간표" },
  { value: "thumbnail", label: "썸네일" },
  { value: "assets", label: "레거시 에셋" },
] as const;
export type StudioSection = (typeof sections)[number]["value"];

const engines = [
  { value: "all", label: "전체" },
  { value: "studio", label: "에디터" },
  { value: "legacy", label: "레거시" },
] as const;
export type StudioEngineFilter = (typeof engines)[number]["value"];

function LegacyTemplateList({
  section,
}: {
  section: Exclude<StudioSection, "assets">;
}) {
  if (section === "team") return <TeamTemplateManagement />;
  if (section === "thumbnail") return <ThumbnailManagement />;
  return <TemplateManagement templateEngine="legacy" />;
}

export default function StudioTemplateManagement({
  initialSection = "timetable",
  initialEngine = "all",
}: {
  initialSection?: StudioSection;
  initialEngine?: StudioEngineFilter;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const section =
    sections.find((item) => item.value === params.get("section"))?.value ??
    initialSection;
  const engine =
    engines.find((item) => item.value === params.get("engine"))?.value ??
    initialEngine;
  const navigate = (next: {
    section: StudioSection;
    engine: StudioEngineFilter;
  }) => {
    const query = new URLSearchParams({ section: next.section });
    if (next.engine !== "all") query.set("engine", next.engine);
    router.push(`/admin/studio-templates?${query.toString()}`);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-quaternary">템플릿 관리</h1>
      <AdminSectionTabs
        id="studio-templates"
        label="템플릿 종류"
        items={sections}
        value={section}
        onChange={(value) => navigate({ section: value, engine })}
      />
      <div
        role="tabpanel"
        id={`studio-templates-panel-${section}`}
        aria-labelledby={`studio-templates-tab-${section}`}
        className="space-y-6"
      >
        {section === "assets" ? (
          <LegacyAssetList />
        ) : (
          <>
            <EngineFilterChips
              items={engines}
              value={engine}
              onChange={(value) => navigate({ section, engine: value })}
            />
            {engine !== "legacy" ? (
              <TemplateStudioAdminListClient
                key={section}
                templateKind={
                  section === "thumbnail" ? "thumbnail" : "timetable"
                }
                templateMode={section === "team" ? "team" : "personal"}
              />
            ) : null}
            {engine !== "studio" ? (
              <section
                aria-label="레거시 템플릿"
                className={
                  engine === "all" ? "border-t border-gray-200 pt-6" : undefined
                }
              >
                <LegacyTemplateList section={section} />
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
