-- 로그인·비밀번호 찾기·가입 인증 메일 요청 횟수 제한(고정 창 카운터).
-- Vercel 서버리스는 인스턴스마다 메모리가 달라 서버 메모리 제한기가 의미가
-- 없으므로 DB에서 원자적으로 센다. 서버(src/lib/auth/rate-limit.ts)만
-- service-role 클라이언트(supabaseAdminServer)로 auth_rate_limit_hit()을 부른다.
-- 표·함수가 없으면 서버 코드는 제한 없이 통과시킨다(fail-open).

CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS auth_rate_limits_window_started_at_idx
  ON public.auth_rate_limits (window_started_at);

-- 정책 없이 RLS만 켜 anon/authenticated 직접 접근을 전부 막는다.
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_rate_limits TO service_role;

-- 키 하나에 1회 기록하고, 현재 창 안의 누적 횟수를 돌려준다.
CREATE OR REPLACE FUNCTION public.auth_rate_limit_hit(
  p_key text,
  p_window_seconds integer
)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_hits integer;
BEGIN
  INSERT INTO public.auth_rate_limits AS rl (key, window_started_at, hits)
  VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE
  SET
    hits = CASE
      WHEN rl.window_started_at < now() - make_interval(secs => p_window_seconds)
        THEN 1
      ELSE rl.hits + 1
    END,
    window_started_at = CASE
      WHEN rl.window_started_at < now() - make_interval(secs => p_window_seconds)
        THEN now()
      ELSE rl.window_started_at
    END
  RETURNING rl.hits INTO v_hits;

  -- 가끔 하루 지난 기록을 정리한다.
  IF random() < 0.01 THEN
    DELETE FROM public.auth_rate_limits
    WHERE window_started_at < now() - interval '1 day';
  END IF;

  RETURN v_hits;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auth_rate_limit_hit(text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_rate_limit_hit(text, integer) TO service_role;
