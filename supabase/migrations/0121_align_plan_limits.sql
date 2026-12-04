-- =====================================================================
-- 0121 — Alinear plan_configs con la matriz comercial vigente
-- =====================================================================
-- La app usa `lib/plans.ts` como fallback de UI y `plan_configs` como fuente
-- de verdad de los triggers. Producción ya tenía estos límites, pero las
-- semillas históricas de 0107/0108 no coincidían con la configuración actual.
--
-- Esta migración:
--   1. Deja los límites y flags de los cinco planes en un solo lugar.
--   2. NO toca precios (`price_usd`, `price_ars`, etc.).
--   3. NO toca pagos, webhooks, números, sorteos ni RLS.
--
-- Valores vigentes:
--   free      1 sorteo   · 100 números  · 1 premio
--   starter   2 sorteos  · 200 números  · 3 premios
--   pro       4 sorteos  · 500 números  · 3 premios
--   premium   20 sorteos · 10.000 números · 20 premios
--   social    20 sorteos · 10.000 números · 30 premios
--
-- Idempotente.
-- =====================================================================

insert into public.plan_configs
  (plan_name, label, max_raffles, max_numbers, max_prizes,
   allow_referrals, allow_landing, allow_mp, allow_auto_draw,
   max_referrals_per_raffle)
values
  ('free',       'Free',         1,   100,   1, false, false, false, false, 0),
  ('organizador','Starter',      2,   200,   3, false, false, false, false, 0),
  ('pro',        'Pro',          4,   500,   3, true,  true,  false, true,  10),
  ('premium',    'Premium',     20, 10000,  20, true,  true,  true,  true,  0),
  ('social',     'Social / ONG',20, 10000,  30, true,  true,  false, true,  0)
on conflict (plan_name) do update set
  max_raffles = excluded.max_raffles,
  max_numbers = excluded.max_numbers,
  max_prizes = excluded.max_prizes,
  allow_referrals = excluded.allow_referrals,
  allow_landing = excluded.allow_landing,
  allow_mp = excluded.allow_mp,
  allow_auto_draw = excluded.allow_auto_draw,
  max_referrals_per_raffle = excluded.max_referrals_per_raffle,
  updated_at = now();

do $$
begin
  if to_regclass('public._applied_migrations') is not null then
    insert into public._applied_migrations (version, note)
    values ('0121', 'alinea plan_configs con la matriz de lib/plans.ts; no toca precios')
    on conflict (version) do nothing;
  end if;
end;
$$;
