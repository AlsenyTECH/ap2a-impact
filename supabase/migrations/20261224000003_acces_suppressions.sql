-- KIIRAAY : supprimer un événement (avec ses badges et passages), les badges d'une catégorie,
-- ou un compte contrôleur. Réservé à qui gère le contrôle d'accès ; tout passe par l'historique.

-- Les badges d'un événement supprimé partent avec lui, même si leur catégorie part en même temps.
alter table public.acc_badges drop constraint acc_badges_categorie_id_evenement_id_fkey;
alter table public.acc_badges add constraint acc_badges_categorie_id_evenement_id_fkey
  foreign key (categorie_id, evenement_id) references public.acc_categories (id, evenement_id) on delete cascade;

create or replace function public.acc_supprimer_evenement(p_evenement uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.acc_gere() then
    raise exception 'Il faut le droit « Gérer le contrôle d''accès »' using errcode = '42501';
  end if;
  delete from public.acc_passages where evenement_id = p_evenement;
  delete from public.acc_badges where evenement_id = p_evenement;
  delete from public.acc_evenements where id = p_evenement;
  if not found then
    raise exception 'Événement introuvable' using errcode = '22023';
  end if;
end $$;
revoke all on function public.acc_supprimer_evenement(uuid) from public, anon;
grant execute on function public.acc_supprimer_evenement(uuid) to authenticated;

-- Tous les badges d'une catégorie : la numérotation repart du premier numéro.
create or replace function public.acc_supprimer_badges(p_categorie uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.acc_gere() then
    raise exception 'Il faut le droit « Gérer le contrôle d''accès »' using errcode = '42501';
  end if;
  delete from public.acc_passages where badge_id in (select id from public.acc_badges where categorie_id = p_categorie);
  delete from public.acc_badges where categorie_id = p_categorie;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.acc_supprimer_badges(uuid) from public, anon;
grant execute on function public.acc_supprimer_badges(uuid) to authenticated;

-- Compte contrôleur : le compte de connexion est supprimé (la fiche part avec lui).
create or replace function public.acc_supprimer_controleur(p_controleur uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_user uuid;
begin
  if not public.acc_gere() then
    raise exception 'Il faut le droit « Gérer le contrôle d''accès »' using errcode = '42501';
  end if;
  select user_id into v_user from public.acc_controleurs where id = p_controleur;
  if v_user is null then
    raise exception 'Compte contrôleur introuvable' using errcode = '22023';
  end if;
  -- Jamais le compte d'un membre ou d'un partenaire, même relié par erreur.
  if exists (select 1 from public.membres where user_id = v_user) then
    raise exception 'Ce compte appartient à un membre' using errcode = '42501';
  end if;
  delete from public.acc_controleurs where id = p_controleur;
  delete from auth.users where id = v_user;
end $$;
revoke all on function public.acc_supprimer_controleur(uuid) from public, anon;
grant execute on function public.acc_supprimer_controleur(uuid) to authenticated;
