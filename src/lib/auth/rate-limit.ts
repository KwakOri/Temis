import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import { NextRequest } from "next/server";

/**
 * DB 기반 요청 횟수 제한 (고정 창).
 * Vercel 서버리스는 인스턴스마다 메모리가 달라 메모리 제한기가 의미가 없으므로
 * auth_rate_limit_hit() 함수(20261226120100_auth_rate_limits.sql)로 원자적으로 센다.
 * 표·함수가 아직 없거나 DB 오류가 나면 로그만 남기고 통과시킨다(fail-open) —
 * 제한기 장애로 로그인 자체가 막히지 않게 하기 위함.
 */

type RateLimitHitRpc = (
  fn: "auth_rate_limit_hit",
  args: { p_key: string; p_window_seconds: number }
) => PromiseLike<{ data: number | null; error: { message: string } | null }>;

export interface RateLimitOptions {
  /** 동작 이름 (login, forgot_password 등) */
  action: string;
  /** 각각 따로 세는 키 목록 (예: ip:1.2.3.4, email:a@b.c) — 하나라도 넘으면 거부 */
  keys: string[];
  /** 창 안에서 허용할 최대 횟수 */
  limit: number;
  /** 창 길이(초) */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
}

const MAX_KEY_LENGTH = 200;

/**
 * 요청자 IP (Vercel이 채우는 x-real-ip / x-forwarded-for 첫 값)
 */
export function getClientIp(request: NextRequest): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const firstForwarded = forwarded?.split(",")[0]?.trim();
  return firstForwarded || "unknown";
}

export async function checkRateLimit(
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const { action, keys, limit, windowSeconds } = options;
  const rpc = supabaseAdminServer.rpc.bind(
    supabaseAdminServer
  ) as unknown as RateLimitHitRpc;

  try {
    const counts = await Promise.all(
      keys
        .filter((key) => key.length > 0)
        .map(async (key) => {
          const { data, error } = await rpc("auth_rate_limit_hit", {
            p_key: `${action}:${key}`.slice(0, MAX_KEY_LENGTH),
            p_window_seconds: windowSeconds,
          });

          if (error) {
            throw new Error(error.message);
          }

          return Number(data ?? 0);
        })
    );

    return { allowed: counts.every((count) => count <= limit) };
  } catch (error) {
    console.error(`Rate limit check failed (${action}), allowing request:`, error);
    return { allowed: true };
  }
}
