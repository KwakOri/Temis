import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import { JWTPayload, verifyJWT } from "./jwt";

/**
 * 세션 토큰 버전 클레임 이름.
 * users.token_version과 비교해 로그아웃·비밀번호 변경 뒤의 옛 토큰을 거부한다.
 * 클레임이 없는 토큰(배포 전 발급)은 0으로 본다.
 */
export const TOKEN_VERSION_CLAIM = "tv";

// PostgREST: 없는 열을 select하면 42703(undefined_column)
const UNDEFINED_COLUMN_CODE = "42703";

interface SessionUserRow {
  id: number;
  email: string;
  name: string;
  role: string | null;
  token_version?: number | null;
}

/**
 * ADMIN_EMAILS 환경변수 기준 관리자 이메일 여부 (값이 없으면 아무도 해당 없음)
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false;
  }

  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return adminEmails.includes(email.trim().toLowerCase());
}

/**
 * DB 사용자 기준 최종 role (DB role이 admin이거나 ADMIN_EMAILS에 있으면 admin)
 */
export function resolveUserRole(user: {
  email: string | null;
  role: string | null;
}): "admin" | "user" | "unauthorized" {
  if (user.role === "admin" || isAdminEmail(user.email)) {
    return "admin";
  }
  if (user.role === "unauthorized") {
    return "unauthorized";
  }
  return "user";
}

const toUserId = (value: unknown): number | null => {
  const numericId = Number(value);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }
  return numericId;
};

const readTokenVersion = (payload: JWTPayload): number => {
  const raw = payload[TOKEN_VERSION_CLAIM];
  const numeric = Number(raw ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
};

/**
 * 세션 검증용 사용자 조회.
 * token_version 열이 아직 없으면(마이그레이션 적용 전) 버전 없이 다시 조회한다.
 */
async function findSessionUser(
  userId: number
): Promise<{ user: SessionUserRow | null; hasTokenVersion: boolean }> {
  const withVersion = await supabaseAdminServer
    .from("users")
    .select("id, email, name, role, token_version")
    .eq("id", userId)
    .maybeSingle();

  if (!withVersion.error) {
    return {
      user: (withVersion.data as SessionUserRow | null) ?? null,
      hasTokenVersion: true,
    };
  }

  if (withVersion.error.code !== UNDEFINED_COLUMN_CODE) {
    throw withVersion.error;
  }

  const withoutVersion = await supabaseAdminServer
    .from("users")
    .select("id, email, name, role")
    .eq("id", userId)
    .maybeSingle();

  if (withoutVersion.error) {
    throw withoutVersion.error;
  }

  return {
    user: (withoutVersion.data as SessionUserRow | null) ?? null,
    hasTokenVersion: false,
  };
}

/**
 * 현재 사용자의 token_version 조회 (열이 없으면 0)
 */
export async function getUserTokenVersion(userId: number): Promise<number> {
  const { user, hasTokenVersion } = await findSessionUser(userId);
  if (!user || !hasTokenVersion) {
    return 0;
  }
  return Number(user.token_version ?? 0);
}

/**
 * 세션 토큰 검증 (서명·만료 + DB 사용자 존재·token_version·현재 role)
 * 반환 payload의 role/email/name은 DB 현재 값으로 덮어쓴다.
 * @returns 유효하면 payload, 아니면 null
 */
export async function verifySessionToken(
  token: string
): Promise<JWTPayload | null> {
  const payload = await verifyJWT(token);
  if (!payload) {
    return null;
  }

  // 업로드용 토큰(purpose 클레임)은 같은 비밀키로 서명되므로 세션으로 쓰지 못하게 막는다.
  if ((payload as { purpose?: unknown }).purpose !== undefined) {
    return null;
  }

  const userId = toUserId(payload.userId);
  if (userId === null) {
    return null;
  }

  const { user, hasTokenVersion } = await findSessionUser(userId);
  if (!user) {
    return null;
  }

  if (hasTokenVersion) {
    const currentVersion = Number(user.token_version ?? 0);
    if (readTokenVersion(payload) !== currentVersion) {
      return null;
    }
  }

  const role = resolveUserRole(user);
  if (role === "unauthorized") {
    return null;
  }

  return {
    ...payload,
    userId: user.id,
    email: user.email,
    name: user.name,
    role,
  };
}

/**
 * 사용자의 모든 기존 세션 토큰 무효화 (token_version 1 증가)
 * 열이 없으면(마이그레이션 적용 전) 아무 것도 하지 않고 false를 반환한다.
 */
export async function revokeUserSessions(
  userId: string | number
): Promise<boolean> {
  const numericId = toUserId(userId);
  if (numericId === null) {
    return false;
  }

  try {
    const { user, hasTokenVersion } = await findSessionUser(numericId);
    if (!user || !hasTokenVersion) {
      return false;
    }

    const nextVersion = Number(user.token_version ?? 0) + 1;
    const { error } = await supabaseAdminServer
      .from("users")
      .update({ token_version: nextVersion })
      .eq("id", numericId);

    if (error) {
      console.error("Session revoke error:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Session revoke error:", error);
    return false;
  }
}
