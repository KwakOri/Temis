// 작업 캘린더 → 시간표 주문 상세 → 템플릿 권한 부여·회수 흐름 브라우저 점검.
// 모든 /api/** 요청을 가로채서 DB에 닿지 않는다.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const base = process.env.ADMIN_MANAGEMENT_TEST_URL ?? "http://127.0.0.1:3000";
assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(base).hostname),
  "Use a local preview.",
);
const output = "output/playwright/timetable-order-access";
mkdirSync(output, { recursive: true });

const cover = (fill, label) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${fill}"/><text x="60" y="95" font-size="22" fill="#4d4d4d">${label}</text></svg>`,
  );
const orderId = "11111111-1111-4111-8111-111111111111";
const now = new Date();
const deadline = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-15`;
const order = {
  id: orderId,
  user_id: 42,
  status: "in_progress",
  order_requirements: "시간표 주문 예시",
  youtube_sns_address: "https://example.invalid/channel",
  email_discord: "fixture",
  has_character_images: false,
  wants_omakase: true,
  design_keywords: "예시",
  selected_options: [],
  admin_notes: null,
  price_quoted: null,
  depositor_name: "예시",
  deadline,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  users: { id: 42, name: "예시 고객", email: "customer@example.invalid" },
  files: [],
};
const candidates = [
  { id: "22222222-2222-4222-8222-000000000001", name: "예시 고객님의 시간표", engine: "studio", fill: "#dbeafe" },
  { id: "22222222-2222-4222-8222-000000000002", name: "예시 고객님의 레거시 시간표", engine: "legacy", fill: "#ffe4c7" },
  { id: "22222222-2222-4222-8222-000000000003", name: "다른 고객님의 시간표", engine: "studio", fill: "#e9d5ff" },
].map(({ fill, ...template }) => ({
  ...template,
  description: null,
  thumbnail_url: cover(fill, template.name.slice(0, 10)),
  updated_at: "2026-12-10T00:00:00Z",
  existing_access_count: 0,
}));
const purchased = {
  id: "33333333-3333-4333-8333-000000000009",
  template_id: "22222222-2222-4222-8222-000000000009",
  user_id: 42,
  access_level: "write",
  granted_by: 1,
  granted_at: "2026-11-01T00:00:00Z",
  is_purchase: true,
  template: {
    id: "22222222-2222-4222-8222-000000000009",
    name: "구매한 레거시 시간표",
    description: null,
    thumbnail_url: cover("#dcfce7", "purchase"),
    engine: "legacy",
    updated_at: "2026-11-01T00:00:00Z",
  },
};
let accesses = [purchased];
const mutations = [];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("dialog", (dialog) => dialog.accept());

await page.route("**/api/**", async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  if (path === "/api/auth/verify")
    return route.fulfill({
      json: { user: { id: "7", name: "Fixture admin", email: "fixture@example.invalid", role: "admin", isAdmin: true } },
    });
  if (path === `/api/admin/custom-orders/${orderId}/template-access`) {
    const method = request.method();
    if (method === "POST") {
      const { templateId } = request.postDataJSON();
      const template = candidates.find((item) => item.id === templateId);
      assert.ok(template, "granted template must be a candidate");
      mutations.push({ method, templateId });
      const access = {
        id: `44444444-4444-4444-8444-${templateId.slice(-12)}`,
        template_id: templateId,
        user_id: 42,
        access_level: "write",
        granted_by: 7,
        granted_at: "2026-12-13T06:30:00Z",
        is_purchase: false,
        template,
      };
      accesses = [access, ...accesses];
      return route.fulfill({ json: { success: true, access, alreadyGranted: false } });
    }
    if (method === "DELETE") {
      const templateId = url.searchParams.get("templateId");
      mutations.push({ method, templateId });
      accesses = accesses.filter((access) => access.template_id !== templateId);
      return route.fulfill({ json: { success: true, accessDeleted: true } });
    }
    return route.fulfill({ json: { orderId, userId: 42, accesses, candidates } });
  }
  if (path === "/api/admin/custom-orders/calendar")
    return route.fulfill({ json: { orders: [order] } });
  if (path.endsWith("/calendar")) return route.fulfill({ json: { orders: [] } });
  if (path === "/api/admin/custom-orders" || path === "/api/admin/custom-orders/thumbnail")
    return route.fulfill({
      json: { orders: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } },
    });
  if (path.startsWith("/api/price-options")) return route.fulfill({ json: [] });
  if (path === "/api/admin/purchase-requests")
    return route.fulfill({ json: { requests: [], pagination: { page: 1, limit: 1, total: 0, totalPages: 0 } } });
  return route.fulfill({ json: { success: true } });
});

await page.goto(`${base}/admin/work-calendar`, { timeout: 180_000 });
await page.getByText("예시 고객", { exact: false }).first().click();
const panel = page.getByTestId("timetable-order-template-access");
await panel.waitFor({ timeout: 120_000 });
await panel.scrollIntoViewIfNeeded();

// 구매 권한은 회수 버튼 없이 표시된다.
await panel.getByText("구매한 레거시 시간표").waitFor();
assert.equal(await panel.getByRole("button", { name: "회수" }).count(), 0);
await page.screenshot({ path: `${output}/01-initial.png`, fullPage: false });

await panel.getByRole("button", { name: "템플릿 추가 부여" }).click();
// 레거시 칩으로 걸러진다.
await panel.getByRole("button", { name: "레거시", exact: true }).click();
assert.equal(await panel.getByRole("radio").count(), 1);
await panel.getByRole("button", { name: "전체", exact: true }).click();
await panel.getByLabel("템플릿 이름 검색").fill("예시");
assert.equal(await panel.getByRole("radio").count(), 2);
await panel.getByRole("radio", { name: "예시 고객님의 시간표 템플릿 선택" }).click();
await page.screenshot({ path: `${output}/02-picker.png` });
await panel.getByRole("button", { name: "선택 템플릿 권한 부여" }).click();
await panel.getByText("편집 권한 · 2026. 12. 13.").waitFor();
assert.equal(await panel.getByRole("button", { name: "회수" }).count(), 1);
await page.screenshot({ path: `${output}/03-granted.png` });

await panel.getByRole("button", { name: "회수" }).click();
await panel.getByRole("button", { name: "템플릿 추가 부여" }).waitFor();
assert.equal(await panel.getByText("예시 고객님의 시간표").count(), 0);

assert.deepEqual(mutations, [
  { method: "POST", templateId: candidates[0].id },
  { method: "DELETE", templateId: candidates[0].id },
]);
assert.deepEqual(errors, []);
await browser.close();
console.log("timetable order access browser check passed");
