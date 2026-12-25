-- KIIRAAY : quatrième modèle de badge, « Presse ». Rien d'autre ne change : les catégories et
-- les badges existants gardent leur modèle, leurs numéros et leurs codes.
alter table public.acc_categories drop constraint acc_categories_modele_check;
alter table public.acc_categories add constraint acc_categories_modele_check
  check (modele in ('vip', 'organisation', 'digital', 'presse'));
