-- Corrections du contrôle de sécurité de décembre 2026 (constats F1 à F6, et F16 qui a la même cause).
--
-- * F1, F2, F3, F16 : des tests de droit valaient NULL (ni vrai ni faux) pour un compte sans fiche
--   de membre ou sans accès partenaire valide, et PL/pgSQL laisse passer un « if NULL ». Un compte
--   contrôleur, un partenaire ou un soignant dont l'accès est retiré pouvait ainsi émettre la carte
--   d'un membre, lire ou écrire des consultations. Les tests sont maintenant « is not true ».
-- * F4 : la double authentification qu'un membre active lui-même est exigée par la base, et plus
--   seulement par l'écran : sans le code (session aal2), aucun droit, comme pour les rôles qui l'imposent.
-- * F5, F6 : l'aperçu des rappels (noms et téléphones de bénéficiaires) est refusé sans ce code.

-- ---------------------------------------------------------------------
-- F4 : ce compte doit-il présenter son second facteur ?
-- ---------------------------------------------------------------------
create or replace function public.mfa_exigee(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
           select r.mfa_obligatoire
           from public.membres m join public.roles r on r.id = m.role_id
           where m.user_id = p_user and m.actif), false)
      or exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status::text = 'verified')
$$;
revoke all on function public.mfa_exigee(uuid) from public, anon, authenticated;
grant execute on function public.mfa_exigee(uuid) to service_role;

create or replace function public.double_auth_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select not public.mfa_exigee(auth.uid()) or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

create or replace function public.a_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (r.code = 'admin' or p = any(r.permissions)) and public.double_auth_ok()
    from public.membres m join public.roles r on r.id = m.role_id
    where m.user_id = auth.uid() and m.actif), false)
$$;

-- ---------------------------------------------------------------------
-- F5, F6 : aperçu des rappels
-- ---------------------------------------------------------------------
create or replace function public.mon_apercu_rappels(p_type text, p_jour date default current_date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_moi uuid := public.mon_membre_id();
begin
  if v_moi is null or public.double_auth_ok() is not true then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_type not in ('hebdo', 'seances') then
    raise exception 'Type de rappel inconnu' using errcode = '22023';
  end if;
  return coalesce(public.donnees_rappels_jour(p_type, v_moi, coalesce(p_jour, current_date)) -> 0, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- F1 : cartes
-- ---------------------------------------------------------------------
create or replace function public.emettre_carte(p_membre uuid default null, p_cible uuid default null) returns public.cartes
language plpgsql security definer set search_path = public as $$
declare
  carte public.cartes;
begin
  if num_nonnulls(p_membre, p_cible) <> 1 then
    raise exception 'Indiquez un membre ou une cible';
  end if;
  if p_membre is not null then
    if (public.a_permission('membres.gerer') or p_membre = public.mon_membre_id()) is not true then
      raise exception 'Il faut le droit « Gérer les membres » pour émettre la carte d''un autre membre' using errcode = '42501';
    end if;
    update public.cartes set revoquee_le = now() where membre_id = p_membre and revoquee_le is null;
  else
    if public.voit_cibles() is not true then
      raise exception 'Accès refusé' using errcode = '42501';
    end if;
    if not exists (select 1 from public.cibles where id = p_cible and type = 'personne') then
      raise exception 'Les cartes sont réservées aux personnes' using errcode = '23514';
    end if;
    update public.cibles set numero_beneficiaire = public.nouveau_numero('B')
      where id = p_cible and numero_beneficiaire is null;
    update public.cartes set revoquee_le = now() where cible_id = p_cible and revoquee_le is null;
  end if;
  insert into public.cartes (membre_id, cible_id) values (p_membre, p_cible) returning * into carte;
  return carte;
end;
$$;

-- F16 : même test, pour la photo d'un membre.
create or replace function public.definir_photo_membre(p_membre uuid, p_chemin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (public.a_permission('membres.gerer') or p_membre = public.mon_membre_id()) is not true then
    raise exception 'Il faut le droit « Gérer les membres » pour changer la photo d''un autre membre' using errcode = '42501';
  end if;
  update public.membres set photo_chemin = p_chemin where id = p_membre;
end;
$$;

-- ---------------------------------------------------------------------
-- F2, F3 : consultations médicales
-- ---------------------------------------------------------------------
create or replace function public.enregistrer_consultation(
  p_beneficiaire uuid, p_statut public.statut_consultation, p_diagnostic text default null, p_traitement text default null,
  p_orientation text default null, p_notes text default null, p_date date default current_date, p_consultation uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_action uuid;
  v_id uuid := p_consultation;
begin
  select action_id into v_action from public.beneficiaires where id = p_beneficiaire;
  if v_action is null
     or (public.acces_action(v_action) is not distinct from 'soignant'::public.type_acces or public.responsable_action(v_action)) is not true then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_id is null then
    insert into public.consultations (beneficiaire_id, date, statut, auteur_nom)
    values (p_beneficiaire, coalesce(p_date, current_date), p_statut, public.mon_nom()) returning id into v_id;
  else
    -- Seul l'auteur (ou un responsable de l'action) corrige une consultation.
    update public.consultations set statut = p_statut, date = coalesce(p_date, date), modifie_le = now()
    where id = v_id and beneficiaire_id = p_beneficiaire and (auteur = auth.uid() or public.responsable_action(v_action));
    if not found then raise exception 'Accès refusé' using errcode = '42501'; end if;
  end if;
  insert into public.consultations_notes (consultation_id, diagnostic, traitement, orientation, notes)
  values (v_id, nullif(trim(p_diagnostic), ''), nullif(trim(p_traitement), ''), nullif(trim(p_orientation), ''), nullif(trim(p_notes), ''))
  on conflict (consultation_id) do update set diagnostic = excluded.diagnostic, traitement = excluded.traitement,
    orientation = excluded.orientation, notes = excluded.notes;
  return v_id;
end;
$$;

create or replace function public.lire_consultations(p_action uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  resultat jsonb;
  nb integer;
  responsable boolean := coalesce(public.responsable_action(p_action), false);
begin
  if (public.acces_action(p_action) is not distinct from 'soignant'::public.type_acces
      or responsable or public.voit_cibles() or public.dans_equipe(p_action)) is not true then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'beneficiaire_id', c.beneficiaire_id, 'date', c.date, 'statut', c.statut, 'auteur_nom', c.auteur_nom,
           'mien', c.auteur = auth.uid(),
           'detail', case when c.auteur = auth.uid() or responsable then
             jsonb_build_object('diagnostic', n.diagnostic, 'traitement', n.traitement, 'orientation', n.orientation, 'notes', n.notes) end)
           order by c.date desc, c.cree_le desc), '[]'::jsonb),
         count(*) filter (where c.auteur is distinct from auth.uid() and responsable and n.consultation_id is not null)
    into resultat, nb
  from public.consultations c
  join public.beneficiaires b on b.id = c.beneficiaire_id
  left join public.consultations_notes n on n.consultation_id = c.id
  where b.action_id = p_action;
  if nb > 0 then
    insert into public.journal_medical (user_id, qui, action_id, nb_notes) values (auth.uid(), public.mon_nom(), p_action, nb);
  end if;
  return resultat;
end;
$$;
