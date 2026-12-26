import { notFound } from "next/navigation";
import type { ReactNode } from "react";

// 시험용 페이지. 개발 서버와 Vercel 미리보기 배포에서만 열고 운영에서는 404.
const isTesterEnabled =
  process.env.NODE_ENV !== "production" ||
  process.env.VERCEL_ENV === "preview";

export default function TimeTableTesterLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isTesterEnabled) {
    notFound();
  }

  return children;
}
