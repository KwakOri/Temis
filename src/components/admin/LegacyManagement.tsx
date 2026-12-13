"use client";

import Loading from "@/components/Loading";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

// 예전 「레거시」 메뉴 주소(/admin/legacy?section=…)를 합쳐진 메뉴로 넘긴다.
const legacySectionTargets: Record<string, string> = {
  templates: "/admin/studio-templates?section=timetable&engine=legacy",
  thumbnails: "/admin/studio-templates?section=thumbnail&engine=legacy",
  teamTemplates: "/admin/studio-templates?section=team&engine=legacy",
  assets: "/admin/studio-templates?section=assets",
  teams: "/admin/teams",
};

export default function LegacyManagement() {
  const router = useRouter();
  const params = useSearchParams();
  const target =
    legacySectionTargets[params.get("section") ?? ""] ??
    "/admin/studio-templates?engine=legacy";

  useEffect(() => {
    router.replace(target);
  }, [router, target]);

  return <Loading />;
}
