-- 세션 무효화용 토큰 버전.
-- 로그인 JWT에 "tv" 클레임으로 넣고, 서버(src/lib/auth/session.ts)가 요청마다
-- users.token_version과 비교한다. 로그아웃·비밀번호 재설정 때 1씩 올려
-- 그 전에 발급된 토큰을 모두 거부한다.
-- 기존 행은 0이 되고, "tv" 클레임이 없는 옛 토큰도 0으로 취급하므로
-- 이 마이그레이션 적용만으로 기존 사용자가 로그아웃되지는 않는다.
-- 서버 코드는 이 열이 없을 때도(적용 전) 버전 검사 없이 동작한다.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
