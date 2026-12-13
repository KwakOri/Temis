"use client";

import AdminSectionTabs from "@/components/admin/AdminSectionTabs";
import { type AdminTabId, getAdminPathByTabId } from "@/lib/adminTabs";
import { useRouter } from "next/navigation";

const sections = [
  { value: "purchases", label: "결제 대기" },
  { value: "templateHub", label: "템플릿 판매" },
  { value: "salesStats", label: "매출 통계" },
  { value: "settlements", label: "정산" },
] as const satisfies readonly { value: AdminTabId; label: string }[];
export type SalesSection = (typeof sections)[number]["value"];

/** 사이드바 「판매 관리」 아래 화면들을 탭으로 묶는다. */
export default function SalesManagement({
  section,
  children,
}: {
  section: SalesSection;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-quaternary">판매 관리</h1>
      <AdminSectionTabs
        id="sales"
        label="판매 관리 메뉴"
        items={sections}
        value={section}
        onChange={(value) => router.push(getAdminPathByTabId(value))}
      />
      <div
        role="tabpanel"
        id={`sales-panel-${section}`}
        aria-labelledby={`sales-tab-${section}`}
      >
        {children}
      </div>
    </div>
  );
}
