"use client";

import NavBar from "@/components/LandingPage/NavBar";
import Link from "next/link";

export default function EventPage() {
  return (
    <div className="w-full min-h-screen bg-[#F3E9E7] text-[#1B1612] overflow-x-hidden">
      <div className="flex flex-col items-center w-full">
        <NavBar />

        <main className="w-full max-w-[1440px] px-4 lg:px-9 pb-20">
          <section className="w-full rounded-3xl border-2 border-[#E2D4C4] bg-[#F5EDEC] bg-[radial-gradient(#E2D4C4_1px,transparent_1px)] [background-size:20px_20px] px-6 py-16 lg:py-24 flex flex-col items-center text-center">
            <p className="text-base lg:text-2xl font-bold text-[#FC712B] mb-3 lg:mb-4">
              TEMIS EVENT
            </p>
            <h1 className="text-3xl lg:text-[56px] font-bold leading-tight">
              이벤트
            </h1>
            <p className="mt-4 lg:mt-6 text-base lg:text-xl text-[#1B1612]/70">
              테미스에서 진행하는 이벤트를 모아 보여드려요.
            </p>
          </section>

          <section className="mt-10 lg:mt-14 w-full rounded-3xl border-2 border-dashed border-[#E2D4C4] bg-white/40 px-6 py-16 lg:py-20 flex flex-col items-center text-center">
            <p className="text-xl lg:text-2xl font-semibold">
              지금 진행 중인 이벤트가 없어요
            </p>
            <p className="mt-3 text-base lg:text-lg text-[#1B1612]/60">
              새 이벤트가 열리면 이곳에서 가장 먼저 알려드릴게요.
            </p>
            <Link
              href="/shop"
              className="mt-8 h-11 lg:h-12 px-6 lg:px-8 rounded-full flex items-center justify-center bg-[#FC712B] text-white text-base lg:text-lg font-semibold hover:brightness-90 transition-all"
            >
              템플릿 보러 가기
            </Link>
          </section>
        </main>
      </div>
    </div>
  );
}
