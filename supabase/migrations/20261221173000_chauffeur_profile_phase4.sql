-- Chauffeur Professional Profile — Phase 4
-- Score version seed and projection indexes. Tables already exist from Phase 1.

insert into public.chauffeur_score_versions (version_code, weights, is_active)
values (
  'v1',
  '{
    "vip_uhnw": 0.18,
    "private_aviation": 0.12,
    "corporate_travel": 0.14,
    "luxury_hospitality": 0.12,
    "events_delegations": 0.10,
    "london_knowledge": 0.14,
    "service_expertise": 0.12,
    "operational_flexibility": 0.08
  }'::jsonb,
  true
)
on conflict (version_code) do update
set weights = excluded.weights,
    is_active = true;

create index if not exists idx_chauffeur_languages_code
  on public.chauffeur_profile_languages (language_code);

create index if not exists idx_chauffeur_rates_category_type
  on public.chauffeur_commercial_rates (vehicle_category_id, rate_type);

create index if not exists idx_chauffeur_scores_driver_code
  on public.chauffeur_internal_scores (driver_id, score_code);
