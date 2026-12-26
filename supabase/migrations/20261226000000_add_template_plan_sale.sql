-- 플랜 기간 세일.
-- template_plans.sale_*: 세일가·기간·문구. sale_starts_at <= now() < sale_ends_at 동안만 sale_price로 판다.
-- template_purchase_requests.quoted_price: 구매 신청 시점에 안내된 금액(세일가 또는 정가).
-- 판매 기록(template_sales.amount_paid)은 승인 시점 정가 대신 신청 시점 금액을 쓴다.
-- quoted_price가 없는 예전 신청은 지금처럼 플랜 정가로 기록한다.

ALTER TABLE public.template_plans
  ADD COLUMN IF NOT EXISTS sale_price INTEGER NULL,
  ADD COLUMN IF NOT EXISTS sale_starts_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sale_ends_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sale_label TEXT NULL;

ALTER TABLE public.template_plans
  DROP CONSTRAINT IF EXISTS template_plans_sale_check;

ALTER TABLE public.template_plans
  ADD CONSTRAINT template_plans_sale_check
  CHECK (
    (sale_price IS NULL AND sale_starts_at IS NULL AND sale_ends_at IS NULL)
    OR (
      sale_price IS NOT NULL
      AND sale_price >= 0
      AND sale_starts_at IS NOT NULL
      AND sale_ends_at IS NOT NULL
      AND sale_ends_at > sale_starts_at
    )
  );

COMMENT ON COLUMN public.template_plans.sale_price
IS 'Sale price used while sale_starts_at <= now() < sale_ends_at. NULL = no sale.';
COMMENT ON COLUMN public.template_plans.sale_label
IS 'Optional sale label shown in the shop (e.g. 신작 특가).';

ALTER TABLE public.template_purchase_requests
  ADD COLUMN IF NOT EXISTS quoted_price INTEGER NULL;

ALTER TABLE public.template_purchase_requests
  DROP CONSTRAINT IF EXISTS template_purchase_requests_quoted_price_check;

ALTER TABLE public.template_purchase_requests
  ADD CONSTRAINT template_purchase_requests_quoted_price_check
  CHECK (quoted_price IS NULL OR quoted_price >= 0);

COMMENT ON COLUMN public.template_purchase_requests.quoted_price
IS 'Plan price (sale or regular) shown to the buyer when the request was made. NULL for legacy rows.';

CREATE OR REPLACE FUNCTION public.sync_template_sales_from_purchase_request()
RETURNS TRIGGER AS $$
DECLARE
  v_price INTEGER := 0;
  v_template_name TEXT := 'Unknown Template';
  v_artist_names TEXT[] := ARRAY[]::TEXT[];
  v_plan_id UUID := NULL;
BEGIN
  IF NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;

  IF NEW.plan_id IS NOT NULL THEN
    SELECT tp.id, COALESCE(tp.price, 0)
      INTO v_plan_id, v_price
    FROM public.template_plans tp
    WHERE tp.id = NEW.plan_id;
  END IF;

  -- 신청 시점 금액이 있으면 그것을 결제 금액으로 쓴다(세일 중 신청 → 세일가).
  IF NEW.quoted_price IS NOT NULL THEN
    v_price := NEW.quoted_price;
  END IF;

  v_price := COALESCE(v_price, 0);

  SELECT COALESCE(t.name, 'Unknown Template')
    INTO v_template_name
  FROM public.templates t
  WHERE t.id = NEW.template_id;

  v_template_name := COALESCE(v_template_name, 'Unknown Template');

  SELECT COALESCE(
    array_agg(a.name ORDER BY ta.is_primary DESC, ta.display_order ASC, a.name ASC),
    ARRAY[]::TEXT[]
  )
    INTO v_artist_names
  FROM public.template_artists ta
  JOIN public.artists a ON a.id = ta.artist_id
  WHERE ta.template_id = NEW.template_id
    AND a.is_active = true;

  INSERT INTO public.template_sales (
    purchase_request_id,
    template_id,
    plan_id,
    user_id,
    amount_paid,
    currency,
    status,
    paid_at,
    depositor_name,
    template_name_snapshot,
    artist_names_snapshot
  )
  VALUES (
    NEW.id,
    NEW.template_id,
    v_plan_id,
    NEW.user_id::BIGINT,
    v_price,
    'KRW',
    'completed',
    COALESCE(NEW.updated_at, NEW.created_at, timezone('utc'::text, now())),
    NEW.depositor_name,
    v_template_name,
    v_artist_names
  )
  ON CONFLICT (purchase_request_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
