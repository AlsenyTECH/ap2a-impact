-- Module « Contrôle d'accès » : événements à accréditation (KIIRAAY...), badges à QR code
-- et contrôle aux entrées.
--
-- Le module est séparé du reste de l'application : ses tables (acc_*) ne touchent ni aux
-- membres, ni aux cibles, ni aux événements de l'AP2A, et n'apparaissent dans aucun chiffre.
--
-- * Un événement a ses dates, ses zones (tribune d'honneur...), ses catégories de badges
--   (VIP : préfixe VP, numéros à partir de 101, zones autorisées, modèle de badge) et ses
--   postes de contrôle (chacun garde une zone, ou l'entrée générale).
-- * Chaque badge a un numéro (VP101) et un code secret imprimé dans le QR code : le numéro
--   ne permet pas de fabriquer un badge. Le nom, le prénom et la place s'ajoutent plus tard,
--   sans réimpression.
-- * Le scan passe par le serveur (acc_scanner) : il vérifie le droit de scanner, le badge,
--   la date et la zone, inscrit le passage et ne renvoie que ce qu'il faut afficher.
-- * Qui scanne : un membre dont le rôle a le droit « Scanner les badges », ou un compte de
--   contrôleur (acc_controleurs), qui n'est pas un membre et ne voit que le scan.

-- ---------------------------------------------------------------------
-- 1. Droits
-- ---------------------------------------------------------------------
insert into public.permissions (code, groupe, libelle, description, ordre) values
  ('acces.gerer', 'Contrôle d''accès', 'Gérer le contrôle d''accès',
   'Événements à accréditation : dates, zones, catégories, postes, badges, noms des invités, comptes contrôleurs et passages.', 90),
  ('acces.scanner', 'Contrôle d''accès', 'Scanner les badges',
   'Contrôler les badges aux entrées des événements à accréditation.', 91)
on conflict (code) do nothing;

-- Rôle prêt à attribuer à un membre qui ne fait que contrôler les entrées.
insert into public.roles (nom, description, permissions, systeme, ordre)
values ('Contrôleur d''accès', 'Scanne les badges aux entrées des événements à accréditation, rien d''autre.', array['acces.scanner'], false, 50)
on conflict (nom) do nothing;

create or replace function public.acc_gere() returns boolean
language sql stable security definer set search_path = public as $$
  select public.a_permission('acces.gerer')
$$;
revoke all on function public.acc_gere() from public, anon;
grant execute on function public.acc_gere() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table public.acc_evenements (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(trim(nom)) between 1 and 120),
  organisateur text not null default 'KIIRAAY' check (length(trim(organisateur)) between 1 and 80),
  lieu text check (length(lieu) <= 200),
  archive boolean not null default false,
  cree_le timestamptz not null default now(),
  cree_par uuid references public.membres (id) on delete set null default public.mon_membre_id()
);

create table public.acc_dates (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references public.acc_evenements (id) on delete cascade,
  date date not null,
  heure_debut time,
  heure_fin time,
  unique (evenement_id, date),
  unique (id, evenement_id)
);

create table public.acc_zones (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references public.acc_evenements (id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 80),
  ordre int not null default 0,
  unique (evenement_id, nom),
  unique (id, evenement_id)
);

create table public.acc_categories (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references public.acc_evenements (id) on delete cascade,
  libelle text not null check (length(trim(libelle)) between 1 and 40),
  prefixe text not null check (prefixe ~ '^[A-Z]{1,4}$'),
  numero_depart int not null default 101 check (numero_depart between 1 and 99999),
  modele text not null default 'vip' check (modele in ('vip', 'organisation', 'digital')),
  ordre int not null default 0,
  unique (evenement_id, prefixe),
  unique (evenement_id, libelle),
  unique (id, evenement_id)
);

create table public.acc_categorie_zones (
  categorie_id uuid not null,
  zone_id uuid not null,
  evenement_id uuid not null,
  primary key (categorie_id, zone_id),
  foreign key (categorie_id, evenement_id) references public.acc_categories (id, evenement_id) on delete cascade,
  foreign key (zone_id, evenement_id) references public.acc_zones (id, evenement_id) on delete cascade
);

create table public.acc_postes (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references public.acc_evenements (id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 60),
  zone_id uuid,   -- vide : entrée générale (tous les badges valides passent)
  unique (evenement_id, nom),
  foreign key (zone_id, evenement_id) references public.acc_zones (id, evenement_id) on delete set null (zone_id)
);

-- Code secret du QR : « AC1 » puis 32 caractères aléatoires (0-9, A-F). Lettres majuscules et
-- chiffres seulement : le QR code reste petit et net. Ne dit rien à qui le lit sans l'application.
create or replace function public.acc_nouveau_code() returns text
language sql volatile set search_path = public as $$
  select 'AC1' || upper(replace(gen_random_uuid()::text, '-', ''))
$$;
revoke all on function public.acc_nouveau_code() from public, anon, authenticated;

create table public.acc_badges (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null,
  categorie_id uuid not null,
  rang int not null check (rang >= 1),
  numero text not null check (numero ~ '^[A-Z]{1,4}[0-9]{1,6}$'),
  jeton text not null unique default public.acc_nouveau_code(),
  prenom text check (length(prenom) <= 80),
  nom text check (length(nom) <= 80),
  place text check (length(place) <= 40),
  revoque_le timestamptz,
  cree_le timestamptz not null default now(),
  unique (evenement_id, numero),
  unique (categorie_id, rang),
  foreign key (categorie_id, evenement_id) references public.acc_categories (id, evenement_id) on delete restrict,
  foreign key (evenement_id) references public.acc_evenements (id) on delete cascade
);
create index acc_badges_categorie on public.acc_badges (categorie_id, rang);

create table public.acc_controleurs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  identifiant text not null unique check (identifiant ~ '^CTRL-[0-9A-Z]{4,8}$'),
  nom text not null check (length(trim(nom)) between 1 and 80),
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  cree_par uuid references public.membres (id) on delete set null
);

create table public.acc_passages (
  id bigint generated always as identity primary key,
  evenement_id uuid not null references public.acc_evenements (id) on delete cascade,
  badge_id uuid references public.acc_badges (id) on delete set null,
  poste_id uuid references public.acc_postes (id) on delete set null,
  date_id uuid references public.acc_dates (id) on delete set null,
  sens text not null check (sens in ('entree', 'sortie')),
  resultat text not null check (resultat in ('ok', 'zone_refusee', 'revoque', 'inconnu', 'hors_date')),
  scanne_le timestamptz not null default now(),
  scanne_par uuid,          -- compte (auth.users) qui a scanné
  controleur text           -- son nom au moment du scan
);
create index acc_passages_evenement on public.acc_passages (evenement_id, scanne_le desc);
create index acc_passages_badge on public.acc_passages (badge_id, scanne_le desc);

-- ---------------------------------------------------------------------
-- 3. Règles d'accès : tout est réservé à qui gère le contrôle d'accès.
--    Les contrôleurs n'ont accès qu'aux fonctions de scan (plus bas).
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['acc_evenements', 'acc_dates', 'acc_zones', 'acc_categories', 'acc_categorie_zones', 'acc_postes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.acc_gere()) with check (public.acc_gere())', t || '_gestion', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.acc_badges enable row level security;
create policy acc_badges_lecture on public.acc_badges for select to authenticated using (public.acc_gere());
create policy acc_badges_modif on public.acc_badges for update to authenticated using (public.acc_gere()) with check (public.acc_gere());
create policy acc_badges_suppression on public.acc_badges for delete to authenticated using (public.acc_gere());
revoke all on public.acc_badges from anon, authenticated;
grant select, delete on public.acc_badges to authenticated;
-- Le numéro, le code et la catégorie d'un badge ne changent jamais : seuls le nom, la place et l'annulation.
grant update (prenom, nom, place, revoque_le) on public.acc_badges to authenticated;

alter table public.acc_controleurs enable row level security;
create policy acc_controleurs_lecture on public.acc_controleurs for select to authenticated using (public.acc_gere());
create policy acc_controleurs_modif on public.acc_controleurs for update to authenticated using (public.acc_gere()) with check (public.acc_gere());
revoke all on public.acc_controleurs from anon, authenticated;
grant select on public.acc_controleurs to authenticated;
grant update (nom, actif) on public.acc_controleurs to authenticated;

alter table public.acc_passages enable row level security;
create policy acc_passages_lecture on public.acc_passages for select to authenticated using (public.acc_gere());
revoke all on public.acc_passages from anon, authenticated;
grant select on public.acc_passages to authenticated;

-- Historique : les noms ajoutés, les badges annulés ou supprimés, les comptes contrôleurs.
-- (Pas la création des badges en série : une ligne par badge noierait l'historique.)
create trigger acc_badges_journal after update or delete on public.acc_badges
  for each row execute function public.journaliser();
create trigger acc_controleurs_journal after insert or update or delete on public.acc_controleurs
  for each row execute function public.journaliser();
create trigger acc_categories_journal after insert or update or delete on public.acc_categories
  for each row execute function public.journaliser();

-- ---------------------------------------------------------------------
-- 4. Qui peut scanner
-- ---------------------------------------------------------------------
-- Nom du compte contrôleur connecté (actif), ou null.
create or replace function public.acc_controleur_nom() returns text
language sql stable security definer set search_path = public as $$
  select nom from public.acc_controleurs where user_id = auth.uid() and actif
$$;
revoke all on function public.acc_controleur_nom() from public, anon, authenticated;

create or replace function public.acc_peut_scanner() returns boolean
language sql stable security definer set search_path = public as $$
  select public.a_permission('acces.scanner') or public.a_permission('acces.gerer') or public.acc_controleur_nom() is not null
$$;
revoke all on function public.acc_peut_scanner() from public, anon;
grant execute on function public.acc_peut_scanner() to authenticated;

-- Ce que l'application doit savoir de la personne connectée pour ce module.
create or replace function public.acc_moi() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'controleur', public.acc_controleur_nom() is not null,
    'nom', coalesce(public.acc_controleur_nom(), public.mon_nom()),
    'peut_scanner', public.acc_peut_scanner(),
    'gere', public.acc_gere())
$$;
revoke all on function public.acc_moi() from public, anon;
grant execute on function public.acc_moi() to authenticated;

-- Événements en cours, avec leurs postes, pour l'écran de scan (les contrôleurs ne lisent pas les tables).
create or replace function public.acc_contexte_scan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.acc_peut_scanner() then
    raise exception 'Vous n''avez pas le droit de scanner les badges' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'nom', e.nom, 'organisateur', e.organisateur, 'lieu', e.lieu,
      'aujourdhui', exists (select 1 from public.acc_dates d where d.evenement_id = e.id and d.date = (now() at time zone 'Africa/Dakar')::date),
      'prochaine_date', (select min(d.date) from public.acc_dates d where d.evenement_id = e.id and d.date >= (now() at time zone 'Africa/Dakar')::date),
      'postes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom, 'zone', z.nom) order by p.nom)
                          from public.acc_postes p left join public.acc_zones z on z.id = p.zone_id
                          where p.evenement_id = e.id), '[]'))
      order by e.cree_le desc)
    from public.acc_evenements e
    where not e.archive), '[]');
end $$;
revoke all on function public.acc_contexte_scan() from public, anon;
grant execute on function public.acc_contexte_scan() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Scan d'un badge
-- ---------------------------------------------------------------------
create or replace function public.acc_scanner(p_poste uuid, p_code text, p_sens text default 'entree') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_poste public.acc_postes;
  v_archive boolean;
  v_badge public.acc_badges;
  v_cat public.acc_categories;
  v_date uuid;
  v_zones text[];
  v_statut text;
  v_der record;
  v_nom text;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  if not public.acc_peut_scanner() then
    raise exception 'Vous n''avez pas le droit de scanner ce badge' using errcode = '42501';
  end if;
  if p_sens not in ('entree', 'sortie') then
    raise exception 'Sens inconnu' using errcode = '22023';
  end if;
  select * into v_poste from public.acc_postes where id = p_poste;
  select archive into v_archive from public.acc_evenements where id = v_poste.evenement_id;
  if v_poste.id is null or v_archive then
    raise exception 'Ce poste de contrôle n''existe plus' using errcode = '22023';
  end if;
  v_nom := coalesce(public.acc_controleur_nom(), public.mon_nom());

  select * into v_badge from public.acc_badges where evenement_id = v_poste.evenement_id and jeton = v_code;
  if v_badge.id is null then
    -- Code d'un autre événement, faux badge ou QR code quelconque : rien n'est révélé.
    insert into public.acc_passages (evenement_id, poste_id, sens, resultat, scanne_par, controleur)
    values (v_poste.evenement_id, v_poste.id, p_sens, 'inconnu', auth.uid(), v_nom);
    return jsonb_build_object('statut', 'inconnu');
  end if;

  select * into v_cat from public.acc_categories where id = v_badge.categorie_id;
  select coalesce(array_agg(z.nom order by z.ordre, z.nom), '{}') into v_zones
  from public.acc_categorie_zones cz join public.acc_zones z on z.id = cz.zone_id where cz.categorie_id = v_cat.id;
  select d.id into v_date from public.acc_dates d
  where d.evenement_id = v_poste.evenement_id and d.date = (now() at time zone 'Africa/Dakar')::date;

  -- Dernier passage accepté, avant celui-ci (pour information : sortir et revenir est permis).
  select p.sens, p.scanne_le, po.nom as poste into v_der
  from public.acc_passages p left join public.acc_postes po on po.id = p.poste_id
  where p.badge_id = v_badge.id and p.resultat = 'ok' order by p.scanne_le desc limit 1;

  v_statut := case
    when v_badge.revoque_le is not null then 'revoque'
    when v_date is null then 'hors_date'
    when v_poste.zone_id is not null and not exists (
      select 1 from public.acc_categorie_zones cz where cz.categorie_id = v_cat.id and cz.zone_id = v_poste.zone_id) then 'zone_refusee'
    else 'ok' end;

  insert into public.acc_passages (evenement_id, badge_id, poste_id, date_id, sens, resultat, scanne_par, controleur)
  values (v_poste.evenement_id, v_badge.id, v_poste.id, v_date, p_sens, v_statut, auth.uid(), v_nom);

  return jsonb_build_object(
    'statut', v_statut,
    'sens', p_sens,
    'numero', v_badge.numero,
    'categorie', v_cat.libelle,
    'modele', v_cat.modele,
    'prenom', v_badge.prenom,
    'nom', v_badge.nom,
    'place', v_badge.place,
    'zones', to_jsonb(v_zones),
    'zone_poste', (select nom from public.acc_zones where id = v_poste.zone_id),
    'dernier', case when v_der.scanne_le is null then null
                    else jsonb_build_object('sens', v_der.sens, 'le', v_der.scanne_le, 'poste', v_der.poste) end);
end $$;
revoke all on function public.acc_scanner(uuid, text, text) from public, anon;
grant execute on function public.acc_scanner(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Badges en série, noms des invités
-- ---------------------------------------------------------------------
-- Ajoute p_quantite badges à la catégorie, à la suite des numéros existants (jamais renumérotés).
create or replace function public.acc_generer_badges(p_categorie uuid, p_quantite int) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_cat public.acc_categories;
  v_dernier int;
begin
  if not public.acc_gere() then
    raise exception 'Il faut le droit « Gérer le contrôle d''accès »' using errcode = '42501';
  end if;
  select * into v_cat from public.acc_categories where id = p_categorie for update;
  if v_cat.id is null then
    raise exception 'Catégorie inconnue' using errcode = '22023';
  end if;
  if p_quantite is null or p_quantite < 1 or p_quantite > 2000 then
    raise exception 'Entre 1 et 2 000 badges à la fois' using errcode = '22023';
  end if;
  select coalesce(max(rang), 0) into v_dernier from public.acc_badges where categorie_id = v_cat.id;
  if v_dernier + p_quantite > 5000 then
    raise exception 'Au plus 5 000 badges par catégorie' using errcode = '22023';
  end if;
  if v_cat.numero_depart + v_dernier + p_quantite - 1 > 999999 then
    raise exception 'Numéros trop grands : choisissez un premier numéro plus petit' using errcode = '22023';
  end if;
  insert into public.acc_badges (evenement_id, categorie_id, rang, numero)
  select v_cat.evenement_id, v_cat.id, r, v_cat.prefixe || (v_cat.numero_depart + r - 1)::text
  from generate_series(v_dernier + 1, v_dernier + p_quantite) r;
  return p_quantite;
end $$;
revoke all on function public.acc_generer_badges(uuid, int) from public, anon;
grant execute on function public.acc_generer_badges(uuid, int) to authenticated;

-- Le préfixe et le premier numéro ne changent plus une fois des badges créés (ils sont imprimés).
create or replace function public.acc_figer_categorie() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.prefixe is distinct from old.prefixe or new.numero_depart is distinct from old.numero_depart)
     and exists (select 1 from public.acc_badges where categorie_id = old.id) then
    raise exception 'Des badges de cette catégorie existent déjà : son préfixe et son premier numéro ne changent plus'
      using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.acc_figer_categorie() from public, anon, authenticated;
create trigger acc_categories_figer before update on public.acc_categories
  for each row execute function public.acc_figer_categorie();

-- Noms des invités depuis le tableau Excel : [{numero, prenom, nom, place}, ...].
-- Une cellule vide efface la valeur. Renvoie le nombre de badges mis à jour et les numéros inconnus.
create or replace function public.acc_importer_noms(p_evenement uuid, p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l jsonb;
  v_num text;
  v_n int := 0;
  v_inconnus text[] := '{}';
  v_vus text[] := '{}';
  v_doublons text[] := '{}';
begin
  if not public.acc_gere() then
    raise exception 'Il faut le droit « Gérer le contrôle d''accès »' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 10000 then
    raise exception 'Liste invalide' using errcode = '22023';
  end if;
  for l in select * from jsonb_array_elements(p_lignes) loop
    v_num := upper(regexp_replace(coalesce(l->>'numero', ''), '[^A-Za-z0-9]', '', 'g'));
    continue when v_num = '';
    if v_num = any(v_vus) then
      v_doublons := array_append(v_doublons, v_num);
      continue;
    end if;
    v_vus := array_append(v_vus, v_num);
    update public.acc_badges set
      -- Une colonne absente du tableau ne touche à rien ; une case vide efface.
      prenom = case when l ? 'prenom' then nullif(left(trim(l->>'prenom'), 80), '') else prenom end,
      nom = case when l ? 'nom' then nullif(left(trim(l->>'nom'), 80), '') else nom end,
      place = case when l ? 'place' then nullif(left(trim(l->>'place'), 40), '') else place end
    where evenement_id = p_evenement and numero = v_num;
    if found then v_n := v_n + 1; else v_inconnus := array_append(v_inconnus, v_num); end if;
  end loop;
  return jsonb_build_object('mis_a_jour', v_n, 'inconnus', to_jsonb(v_inconnus), 'doublons', to_jsonb(v_doublons));
end $$;
revoke all on function public.acc_importer_noms(uuid, jsonb) from public, anon;
grant execute on function public.acc_importer_noms(uuid, jsonb) to authenticated;
