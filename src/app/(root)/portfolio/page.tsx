"use client";

import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { usePortfolios } from "@/hooks/query/usePortfolios";
import Link from "next/link";
import BackButton from "@/components/BackButton";
import { ChevronLeft, ChevronRight, LayoutGrid } from "lucide-react";

const CATEGORIES = [
  { value: "all", label: "전체" },
  { value: "structured", label: "정형" },
  { value: "unstructured", label: "비정형" },
  { value: "team", label: "팀" },
] as const;

function PortfolioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentCategory = searchParams.get("category") || "all";
  const currentPage = parseInt(searchParams.get("page") || "1");

  const { data, isLoading, error } = usePortfolios({
    category: currentCategory,
    page: currentPage,
  });

  const handleCategoryChange = (category: string) => {
    const params = new URLSearchParams();
    params.set("category", category);
    params.set("page", "1");
    router.push(`/portfolio?${params.toString()}`);
  };

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams();
    params.set("category", currentCategory);
    params.set("page", page.toString());
    router.push(`/portfolio?${params.toString()}`);
  };

  return (
    <div className="min-h-screen py-6 md:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <BackButton href="/" className="mb-4" />
        </div>

        <div className="bg-timetable-form-bg rounded-2xl shadow-xl p-6 md:p-8 backdrop-blur-sm border border-tertiary mb-8">
          {/* Header */}
          <div className="text-center mb-6 md:mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-6 bg-primary">
              <LayoutGrid className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-dark-gray mb-2">
              포트폴리오
            </h1>
            <p className="text-dark-gray/70">
              템이스의 다양한 프로젝트를 만나보세요
            </p>
          </div>

          {/* Category Filter */}
          <div className="mb-8 flex justify-center gap-2 border-b border-tertiary">
            {CATEGORIES.map((category) => (
              <button
                key={category.value}
                type="button"
                onClick={() => handleCategoryChange(category.value)}
                className={`min-w-16 md:min-w-24 border-b-2 px-3 md:px-5 py-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                  currentCategory === category.value
                    ? "border-primary text-primary"
                    : "border-transparent text-dark-gray/60 hover:border-primary/40 hover:text-dark-gray"
                }`}
              >
                {category.label}
              </button>
            ))}
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="text-center py-20">
              <p className="text-red-600">
                포트폴리오를 불러오는 중 오류가 발생했습니다.
              </p>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !error && data?.portfolios.length === 0 && (
            <div className="text-center py-20">
              <p className="text-dark-gray/60 text-lg">
                {currentCategory === "all"
                  ? "등록된 포트폴리오가 없습니다."
                  : `${
                      CATEGORIES.find((c) => c.value === currentCategory)?.label
                    } 카테고리에 등록된 포트폴리오가 없습니다.`}
              </p>
            </div>
          )}

          {/* Portfolio Grid */}
          {!isLoading && !error && data && data.portfolios.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
                {data.portfolios.map((portfolio) => (
                  <Link
                    key={portfolio.id}
                    href={`/portfolio/${portfolio.id}`}
                    className="group block bg-white rounded-2xl overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300 border border-tertiary hover:border-primary/50"
                  >
                    {/* Thumbnail */}
                    <div className="relative aspect-video overflow-hidden bg-tertiary">
                      <img
                        src={portfolio.thumbnail_url}
                        alt={portfolio.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>

                    {/* Content */}
                    <div className="p-6">
                      {/* Category Badge */}
                      <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary mb-3">
                        {
                          CATEGORIES.find((c) => c.value === portfolio.category)
                            ?.label
                        }
                      </span>

                      {/* Title */}
                      <h3 className="text-lg font-semibold text-dark-gray mb-2 line-clamp-2 group-hover:text-primary transition-colors">
                        {portfolio.title}
                      </h3>

                      {/* Description */}
                      <p className="text-dark-gray/70 text-sm line-clamp-3">
                        {portfolio.description}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Pagination */}
              {data.pagination.totalPages > 1 && (
                <div className="flex justify-center items-center gap-2">
                  {/* Previous Button */}
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-2 rounded-md border border-tertiary bg-white text-dark-gray hover:bg-timetable-input-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  {/* Page Numbers */}
                  <div className="flex gap-1">
                    {Array.from(
                      { length: data.pagination.totalPages },
                      (_, i) => i + 1,
                    ).map((page) => (
                      <button
                        key={page}
                        onClick={() => handlePageChange(page)}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                          currentPage === page
                            ? "bg-primary text-white"
                            : "bg-white text-dark-gray border border-tertiary hover:bg-timetable-input-hover"
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                  </div>

                  {/* Next Button */}
                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === data.pagination.totalPages}
                    className="p-2 rounded-md border border-tertiary bg-white text-dark-gray hover:bg-timetable-input-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PortfolioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen py-12 px-4 flex justify-center items-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      }
    >
      <PortfolioContent />
    </Suspense>
  );
}
