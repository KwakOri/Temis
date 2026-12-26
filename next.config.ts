import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

// 모든 응답에 붙이는 기본 보안 헤더
const BASE_SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

// 페이지용 CSP: 스크립트 출처는 제한하지 않고(사이트가 깨질 수 있어서)
// <base>·플러그인만 막는다.
const PAGE_CSP = "base-uri 'self'; object-src 'none'";

// 관리자·로그인·결제(상점)·내 정보 화면은 다른 사이트의 iframe에 넣지 못하게
// 한다. 관리자 화면이 같은 출처 페이지를 iframe으로 띄우므로 'self'는 허용한다.
// 시간표 런타임·홈 등은 외부 삽입 여부를 확인하지 못해 그대로 둔다.
const FRAME_PROTECTED_SOURCES = [
  "/admin",
  "/admin/:path*",
  "/auth/:path*",
  "/my-page",
  "/my-page/:path*",
  "/shop",
  "/shop/:path*",
  "/custom-order",
  "/custom-order/:path*",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false, // TypeScript 에러는 계속 표시
  },
  async headers() {
    return [
      {
        // API 라우트는 응답마다 자체 CSP를 붙이는 곳이 있어 CSP는 넣지 않는다.
        source: "/api/:path*",
        headers: BASE_SECURITY_HEADERS,
      },
      {
        source: "/((?!api/).*)",
        headers: [
          ...BASE_SECURITY_HEADERS,
          { key: "Content-Security-Policy", value: PAGE_CSP },
        ],
      },
      // 같은 키는 뒤 항목이 앞 항목을 덮어쓴다(CSP에 frame-ancestors 추가).
      ...FRAME_PROTECTED_SOURCES.map((source) => ({
        source,
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: `${PAGE_CSP}; frame-ancestors 'self'`,
          },
        ],
      })),
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
    ];
  },
};

const withPWAConfig = withPWA({
  dest: "public",
  register: true,
  disable: process.env.NODE_ENV === "development",
  cacheStartUrl: false,
  dynamicStartUrl: false,
  customWorkerSrc: "worker",
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    // Do not eagerly download public files or webpack assets when the worker
    // installs. Large template images made a single install hundreds of MB.
    additionalManifestEntries: [],
    exclude: [/.*/],
    runtimeCaching: [
      {
        // Keep a fetch handler for PWA installability without retaining large
        // images or responses in browser storage.
        urlPattern: /^https?.*/,
        handler: "NetworkOnly",
      },
    ],
  },
});

export default withPWAConfig(nextConfig);
