"use client";

import NavBar from "@/components/LandingPage/NavBar";
import { EVENT_FREE_THUMBNAILS } from "@/lib/event-thumbnails";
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

          <section className="mt-10 lg:mt-14 w-full grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {EVENT_FREE_THUMBNAILS.map((event) => (
              <article
                key={event.templateId}
                className="w-full rounded-3xl border-2 border-[#E2D4C4] bg-white/70 overflow-hidden flex flex-col"
              >
                <div className="w-full aspect-video bg-[#E2D4C4]/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={event.previewUrl}
                    alt={`${event.title} 미리보기`}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 lg:p-8 flex flex-col flex-1">
                  <span className="self-start rounded-full bg-[#FC712B]/10 px-3 py-1 text-sm font-semibold text-[#FC712B]">
                    로그인 없이 무료 체험
                  </span>
                  <h2 className="mt-4 text-2xl lg:text-3xl font-bold">
                    {event.title}
                  </h2>
                  <p className="mt-3 text-base lg:text-lg text-[#1B1612]/70 flex-1">
                    {event.description}
                  </p>
                  <Link
                    href={`/event/thumbnail/${event.templateId}`}
                    className="mt-6 h-11 lg:h-12 px-6 lg:px-8 rounded-full flex items-center justify-center bg-[#FC712B] text-white text-base lg:text-lg font-semibold hover:brightness-90 transition-all"
                  >
                    바로 만들어 보기
                  </Link>
                </div>
              </article>
            ))}
          </section>
        </main>
      </div>
    </div>
  );
}
