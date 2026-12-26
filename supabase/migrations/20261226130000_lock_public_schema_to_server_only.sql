-- 보안 점검(2026-12-26) 조치: public 스키마를 서버(service_role) 전용으로 잠근다.
-- 앱 서버는 src/lib/supabase.ts·supabase-admin-server.ts 모두 secret 키(service_role, RLS 우회)를 쓴다.
-- 브라우저는 Supabase에 직접 접속하지 않으므로 anon/authenticated 권한이 필요 없다.
-- 반드시 secret 키로 바꾼 코드가 배포된 뒤에 적용한다(먼저 적용하면 publishable 키 경로가 막힌다).

begin;

-- 1. 모든 표에 RLS 켜기 (service_role은 BYPASSRLS라 영향 없음)
do $$
declare r record;
begin
  for r in
    select c.oid::regclass as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table %s enable row level security', r.tbl);
  end loop;
end $$;

-- 2. anon/authenticated 권한 회수
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- service_role 권한 유지 (함수는 PUBLIC 회수로 빠지지 않게 명시)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- 3. 앞으로 만드는 객체도 기본으로 닫기 (postgres 소유 객체)
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
-- 스키마 단위 기본 권한으로는 PUBLIC의 함수 EXECUTE를 못 빼므로 전역 기본값도 회수
alter default privileges for role postgres revoke execute on functions from public;

-- public 스키마 USAGE를 anon/authenticated/PUBLIC에서 회수 (PUBLIC에 USAGE가 있어 anon도 물려받음)
-- supabase_admin 소유 기본 권한(anon ALL)은 바꿀 수 없으므로, 스키마 USAGE를 막아 새 객체도 닿지 않게 한다.
revoke usage on schema public from public, anon, authenticated;
grant usage on schema public to postgres, service_role;

-- 4. 뷰는 호출자 권한으로 (정의자 권한으로 RLS를 우회하지 않게)
do $$
declare r record;
begin
  for r in
    select c.oid::regclass as v
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
  loop
    execute format('alter view %s set (security_invoker = true)', r.v);
  end loop;
end $$;

-- 5. search_path 고정 (SECURITY DEFINER 함수)
alter function public.get_current_user_id() set search_path = public, pg_temp;
alter function public.is_admin_user() set search_path = public, pg_temp;

commit;
