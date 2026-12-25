-- Tests des règles d'accès. Chaque vérification lève une erreur si elle
-- échoue ; le script s'arrête alors (ON_ERROR_STOP).
\set QUIET on
create schema t;
grant usage on schema t to authenticated, anon;
create function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'ÉCHEC : %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create function t.refuse(requete text, msg text) returns void language plpgsql as $$
begin
  execute requete;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', msg;
exception when insufficient_privilege or check_violation or unique_violation then
  raise notice 'ok - refusé : %', msg;
end $$;
-- Session de cette personne, double authentification validée (aal2), sauf mention contraire.
create function t.qui(email text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claim.sub', (select id::text from auth.users u where u.email = qui.email), false),
         set_config('request.jwt.claims', jsonb_build_object('aal', aal)::text, false)
$$;
create function t.cat(motif text) returns int language sql security definer as $$ select id from public.categories_cible where libelle like motif order by id limit 1 $$;
create function t.profil(motif text) returns int language sql security definer as $$ select id from public.profils_personne where libelle like motif order by id limit 1 $$;
-- Fiche d'un membre par son email (les colonnes de contact ne sont plus lisibles par les membres).
create function t.m(email text) returns public.membres language sql security definer as $$ select * from public.membres where lower(membres.email) = lower(m.email) $$;
create function t.jeton(carte uuid) returns text language sql security definer as $$ select jeton from public.cartes where id = carte $$;
grant execute on all functions in schema t to authenticated, anon;
grant select on auth.users to authenticated;

-- Fiches membres préparées par le bureau, puis comptes créés : le lien se fait par l'email.
insert into membres (prenom, nom, email, role) values
  ('Fatou Kiné', 'Diakhaté', 'admin@ap2a.sn', 'admin'),
  ('Awa', 'Ndiaye', 'bureau@ap2a.sn', 'bureau'),
  ('Moussa', 'Fall', 'coord@ap2a.sn', 'coordinateur'),
  ('Ibrahima', 'Sow', 'coord2@ap2a.sn', 'coordinateur'),
  ('Aminata', 'Ba', 'membre@ap2a.sn', 'membre');
select set_config('request.jwt.claim.sub', '', false);
insert into auth.users (email) values
  ('admin@ap2a.sn'), ('BUREAU@ap2a.sn'), ('coord@ap2a.sn'), ('coord2@ap2a.sn'), ('membre@ap2a.sn'), ('inconnu@gmail.com');
update auth.users set email = lower(email);

select t.ok((select count(*) from membres where user_id is not null) = 5, 'les 5 comptes sont reliés à leur fiche (email insensible à la casse)');
select t.ok(numero_valide((t.m('admin@ap2a.sn')).numero_adherent) and (t.m('admin@ap2a.sn')).numero_adherent like 'M' || to_char(current_date, 'YY') || '-%', 'numéro d''adhérent automatique (aléatoire, contrôlé)');
select t.ok((select count(*) from zones where niveau = 'region') = 14, '14 régions');
select t.ok((select count(*) from zones where niveau = 'departement') = 46, '46 départements');
select t.ok(exists (select 1 from zones where chemin = 'Dakar > Dakar > Parcelles Assainies > Unité 17'), 'Unité 17 des Parcelles Assainies');
select t.ok(normaliser_telephone('+221 77 123 45 67') = '771234567' and normaliser_telephone('00221771234567') = '771234567', 'normalisation du téléphone');

set role authenticated;

-- ===== Inconnu (compte sans fiche) et anonyme =====
select t.qui('inconnu@gmail.com');
select t.ok((select count(*) from membres) = 0, 'inconnu : ne voit aucun membre');
select t.ok((select count(*) from zones) = 0, 'inconnu : ne voit pas les référentiels');
select t.refuse($$insert into cibles (categorie_id, nom) values (1, 'GIE pirate')$$, 'inconnu : création de cible');
reset role;
set role anon;
select t.refuse($$select * from membres$$, 'anonyme : lecture des membres');
reset role;
set role authenticated;

-- ===== Coordinateur =====
select t.qui('coord@ap2a.sn');
insert into cibles (categorie_id, nom, prenom, sexe, telephone, zone_id)
  values (t.cat('Personne'), 'Diop', 'Mamadou', 'M', '+221 77 000 11 22', (select id from zones where nom = 'Unité 17'));
insert into cibles (categorie_id, nom, sous_type, effectif, prenom, situation_id) values (t.cat('ASC%'), 'ASC Jappo', 'football', 40, 'ignoré', t.profil('Salarié%'));
select t.ok((select type from cibles where nom = 'ASC Jappo') = 'collectif', 'la nature découle de la catégorie');
select t.ok((select prenom is null and situation_id is null from cibles where nom = 'ASC Jappo'), 'collectif : prénom et situation effacés');
select t.refuse($$insert into cibles (categorie_id, nom, prenom, vulnerabilites) values (t.cat('Personne'), 'X', 'Y', array[t.profil('Salarié%')])$$, 'une situation donnée comme vulnérabilité');
select t.refuse($$insert into cibles (categorie_id, nom, situation_id, prenom) values (t.cat('Personne'), 'X', t.profil('Handicap'), 'Y')$$, 'une vulnérabilité donnée comme situation');
update cibles set situation_id = t.profil('Apprenti%'), vulnerabilites = array[t.profil('Orphelin%')], metier = 'Électricité' where nom = 'Diop';
select t.ok((select metier from cibles where nom = 'Diop') = 'Électricité' and (select cardinality(vulnerabilites) from cibles where nom = 'Diop') = 1, 'personne : situation, métier et vulnérabilités');
insert into appartenances (personne_id, collectif_id, role) values ((select id from cibles where nom = 'Diop'), (select id from cibles where nom = 'ASC Jappo'), 'trésorier');
select t.ok((select count(*) from appartenances) = 1, 'coordinateur : ajoute un membre à l''ASC');
select t.refuse($$insert into appartenances (personne_id, collectif_id) values ((select id from cibles where nom = 'ASC Jappo'), (select id from cibles where nom = 'Diop'))$$, 'un collectif membre d''une personne');
-- Ménage : créé avec son chef en une opération.
insert into cibles (categorie_id, nom, prenom, sexe) values (t.cat('Personne'), 'Ndiaye', 'Coumba', 'F');
select t.ok(creer_menage((select id from cibles where prenom = 'Coumba'), 6) is not null, 'creer_menage renvoie le ménage');
select t.ok((select nom || '/' || effectif || '/' || type from cibles where categorie_id = t.cat('Ménage')) = 'Ménage Coumba Ndiaye/6/menage', 'ménage créé avec son nom et sa taille');
select t.ok((select role from appartenances a join cibles c on c.id = a.collectif_id where c.type = 'menage') = 'Chef de ménage', 'chef de ménage inscrit');
select t.refuse($$insert into appartenances (personne_id, collectif_id, role) values ((select id from cibles where nom = 'Diop'), (select id from cibles where type = 'menage'), 'Chef de ménage')$$ , 'deux chefs pour un ménage');
insert into appartenances (personne_id, collectif_id, role) values ((select id from cibles where nom = 'Diop'), (select id from cibles where type = 'menage'), 'Enfant');
select t.ok((select count(*) from appartenances a join cibles c on c.id = a.collectif_id where c.type = 'menage') = 2, 'autre membre du ménage ajouté');
select t.ok((select groupes from cibles where nom = 'Diop') = 'ASC Jappo, Ménage Coumba Ndiaye', 'groupes de la personne tenus à jour');
select t.ok((select count(*) from cibles where type = 'personne' and recherche like '%asc jappo%') = 1, 'recherche par le nom du groupe (sans accents ni majuscules)');
select t.ok((select count(*) from cibles where type = 'personne' and recherche like '%menage coumba%') = 2, 'recherche sans accents');
update cibles set nom = 'ASC Jappo Unité 17' where nom = 'ASC Jappo';
select t.ok((select groupes from cibles where nom = 'Diop') like 'ASC Jappo Unité 17%', 'groupe renommé : membres mis à jour');
select t.ok((select count(*) from familles_cible) = 11 and (select count(*) from categories_cible) > 40, 'familles et catégories lisibles');
select t.refuse($$insert into familles_cible (nom) values ('X')$$, 'coordinateur : ajouter une famille');
select t.refuse($$insert into profils_personne (genre, libelle) values ('situation', 'X')$$, 'coordinateur : ajouter une situation');
select t.ok((select cree_par from cibles where nom = 'Diop') = mon_membre_id(), 'coordinateur : auteur rempli automatiquement');
select t.ok((select telephone_normalise from cibles where nom = 'Diop') = '770001122', 'téléphone normalisé à l''enregistrement');
insert into actions (type_id, titre, date_debut, responsable_id)
  values ((select id from types_action where code = 'formation'), 'Formation électricité bâtiment', '2026-03-01', mon_membre_id());
insert into action_partenaires values ((select id from actions), (select id from partenaires where sigle = '3FPT'), 'formateur');
insert into action_equipe values ((select id from actions), (t.m('membre@ap2a.sn')).id, 'logistique');
insert into beneficiaires (action_id, cible_id) values ((select id from actions), (select id from cibles where nom = 'Diop'));
insert into apports (beneficiaire_id, nature, description, partenaire_id, numero_document)
  values ((select id from beneficiaires), 'certificat', 'Certificat électricité bâtiment', (select id from partenaires where sigle = '3FPT'), '3FPT-2026-0042');
insert into apports (beneficiaire_id, nature, description, valeur_fcfa)
  values ((select id from beneficiaires), 'kit', 'Kit d''électricien', 150000);
insert into storage.objects (bucket_id, name) values ('justificatifs', (select id from beneficiaires) || '/certificat.jpg');
select t.ok((select count(*) from apports) = 2, 'coordinateur : enregistre certificat (partenaire) et kit');
update membres set role = 'admin' where id = (t.m('coord@ap2a.sn')).id;
select t.ok(mon_role() = 'coordinateur', 'coordinateur : ne peut pas se donner le rôle admin');
select t.refuse($$insert into partenaires (nom) values ('X')$$, 'coordinateur : modifier les référentiels');

-- ===== Autre coordinateur : voit, mais ne gère pas l'action d'un autre =====
select t.qui('coord2@ap2a.sn');
select t.ok((select count(*) from beneficiaires) = 1, 'coordinateur 2 : voit les bénéficiaires');
update actions set titre = 'piraté';
select t.ok((select titre from actions) = 'Formation électricité bâtiment', 'coordinateur 2 : ne modifie pas l''action d''un autre');
select t.refuse($$insert into apports (beneficiaire_id, nature, description) values ((select id from beneficiaires), 'don', 'x')$$, 'coordinateur 2 : ajout d''apport sur l''action d''un autre');
select t.refuse($$insert into storage.objects (bucket_id, name) values ('justificatifs', (select id from beneficiaires) || '/faux.jpg')$$, 'coordinateur 2 : dépôt de fichier');
update cibles set notes = 'x' where nom = 'Diop';
select t.ok((select notes from cibles where nom = 'Diop') is null, 'coordinateur 2 : ne modifie pas une cible qui n''est pas la sienne');

-- ===== Membre simple =====
select t.qui('membre@ap2a.sn');
select t.ok((select count(*) from actions) = 1, 'membre : voit les actions');
select t.ok((select count(*) from cibles) = 0, 'membre de l''équipe : ne lit pas les fiches complètes des bénéficiaires (vulnérabilités, notes…)');
select t.ok((select count(*) from participants_equipe((select id from actions))) = 1
  and (select prenom from participants_equipe((select id from actions))) = 'Mamadou', 'membre de l''équipe : nom et téléphone des participants de son action, pour l''appel');
select t.ok((select count(*) from storage.objects) = 1, 'membre de l''équipe : voit le certificat');
select t.refuse($$insert into actions (type_id, titre, date_debut) values (1, 'x', current_date)$$, 'membre : créer une action');
reset role;
delete from action_equipe;
set role authenticated;
select t.ok((select count(*) from cibles) = 0 and (select count(*) from apports) = 0, 'membre hors équipe : ne voit aucune donnée personnelle');
select t.refuse($$select * from participants_equipe((select id from actions))$$, 'membre hors équipe : pas la liste des participants');

-- ===== Séances et présences (action en cours) =====
select t.qui('coord@ap2a.sn');
insert into seances (action_id, date, heure_debut, heure_fin, theme) values
  ((select id from actions), '2026-03-02', '09:00', '12:00', 'Sécurité électrique'),
  ((select id from actions), '2026-03-03', '09:00', '12:00', 'Schémas électriques');
insert into action_equipe values ((select id from actions), (t.m('membre@ap2a.sn')).id, 'Appel');
select t.ok((select count(*) from seances) = 2, 'responsable : planifie les séances');
select t.qui('membre@ap2a.sn');
insert into presences (seance_id, beneficiaire_id, present) select id, (select id from beneficiaires), true from seances;
select t.ok((select count(*) from presences where present) = 2, 'membre de l''équipe : fait l''appel');
select t.refuse($$insert into seances (action_id, date) values ((select id from actions), current_date)$$, 'membre de l''équipe : créer une séance');
select t.qui('coord2@ap2a.sn');
update presences set present = false;
select t.ok((select count(*) from presences where not present) = 0, 'autre coordinateur : ne modifie pas l''appel');

-- ===== Cartes, photos et pointage par scan =====
select t.qui('coord@ap2a.sn');
select t.ok((emettre_carte(null, (select id from cibles where nom = 'Diop'))).jeton ~ '^[0-9a-f]{32}$', 'coordinateur : émet la carte d''un participant (jeton aléatoire)');
select t.ok(numero_valide((select numero_beneficiaire from cibles where nom = 'Diop')) and (select numero_beneficiaire from cibles where nom = 'Diop') like 'B%', 'numéro de bénéficiaire attribué à la première carte');
select t.refuse($$select emettre_carte(null, (select id from cibles where nom = 'ASC Jappo Unité 17'))$$, 'pas de carte pour un collectif');
select t.refuse($$select emettre_carte((t.m('membre@ap2a.sn')).id)$$, 'coordinateur : carte d''un autre membre');
select t.ok((emettre_carte(mon_membre_id())).membre_id = mon_membre_id(), 'membre : obtient sa propre carte');
select t.ok(emettre_cartes_action((select id from actions)) = 0, 'cartes de l''action : seulement ceux qui n''en ont pas');
reset role;
select jeton as j_diop from cartes where cible_id is not null and revoquee_le is null \gset
select jeton as j_coord from cartes where membre_id is not null and revoquee_le is null \gset
set role anon;
select t.ok(verifier_carte(:'j_diop') ->> 'statut' = 'valide' and verifier_carte(:'j_diop') ->> 'nom' = 'D.', 'vérification publique : carte valide, nom du bénéficiaire masqué');
select t.ok(verifier_carte(:'j_coord') ->> 'numero' ~ '^M[0-9]{2}-' and verifier_carte(:'j_coord') ? 'role_nom' and not verifier_carte(:'j_coord') ? 'depuis', 'vérification publique : numéro et fonction du membre, rien de plus');
select t.ok(verifier_carte('0000') ->> 'statut' = 'inconnue', 'vérification publique : jeton inconnu');
select t.refuse($$select * from cartes$$, 'anonyme : ne lit pas la liste des cartes');
reset role;
set role authenticated;
select t.qui('membre@ap2a.sn');
select t.ok(pointer_seance((select id from seances order by date limit 1), :'j_diop') ->> 'statut' = 'deja', 'scan : déjà présent signalé');
delete from presences where seance_id = (select id from seances order by date desc limit 1);
select t.ok(pointer_seance((select id from seances order by date desc limit 1), :'j_diop') ->> 'statut' = 'ok', 'scan : présence enregistrée par l''équipe');
select t.ok((select mode = 'scan' and pointe_le is not null from presences where seance_id = (select id from seances order by date desc limit 1)), 'scan : heure et mode du pointage');
select t.ok(pointer_seance((select id from seances order by date limit 1), :'j_coord') ->> 'statut' = 'carte_membre', 'scan : une carte de membre n''est pas un participant');
insert into storage.objects (bucket_id, name) values ('photos', 'membres/' || mon_membre_id() || '.jpg');
select t.refuse($$insert into storage.objects (bucket_id, name) values ('photos', 'membres/' || (t.m('admin@ap2a.sn')).id || '.jpg')$$, 'membre : changer la photo d''un autre membre');
select t.refuse($$insert into storage.objects (bucket_id, name) values ('photos', 'cibles/' || (select id from cibles limit 1) || '.jpg')$$, 'membre simple : photo d''un bénéficiaire');
select t.qui('coord2@ap2a.sn');
select t.refuse($$select pointer_seance((select id from seances limit 1), 'x')$$, 'hors équipe : pas de pointage');
select t.qui('coord@ap2a.sn');
select emettre_carte(null, (select id from cibles where nom = 'Diop'));
select t.ok(verifier_carte(:'j_diop') ->> 'statut' = 'revoquee', 'carte renouvelée : l''ancienne est révoquée');
select t.ok(pointer_seance((select id from seances order by date limit 1), :'j_diop') ->> 'statut' = 'revoquee', 'scan : carte révoquée refusée');

-- ===== Événements =====
insert into evenements (titre, type, date) values ('Assemblée générale 2026', 'ag', current_date);
select t.ok(pointer_evenement((select id from evenements), :'j_coord') ->> 'statut' = 'ok', 'événement : pointage par scan');
select t.ok(pointer_evenement((select id from evenements), :'j_coord') ->> 'statut' = 'deja', 'événement : double scan signalé');
select t.ok(pointer_evenement((select id from evenements), :'j_diop') ->> 'statut' = 'carte_beneficiaire', 'événement : carte de bénéficiaire refusée');
insert into evenement_presences (evenement_id, membre_id) values ((select id from evenements), (t.m('membre@ap2a.sn')).id);
select t.ok((select count(*) from evenement_presences) = 2, 'événement : pointage manuel');
-- Clôture d'un événement
select t.qui('coord@ap2a.sn');
update evenements set cloture_le = now();
select t.ok((select cloture_par from evenements) = mon_membre_id(), 'événement clôturé par son créateur, auteur noté');
select t.ok(pointer_evenement((select id from evenements), :'j_coord') ->> 'statut' = 'cloture', 'événement clôturé : scan refusé');
select t.refuse($$insert into evenement_presences (evenement_id, membre_id) values ((select id from evenements), (t.m('admin@ap2a.sn')).id)$$, 'événement clôturé : pointage manuel refusé');
select t.refuse($$delete from evenement_presences$$, 'événement clôturé : retirer une présence');
select t.refuse($$update evenements set lieu = 'Ailleurs'$$, 'événement clôturé : modifier les informations');
update evenements set compte_rendu = 'Bureau réélu à l''unanimité.';
select t.ok((select compte_rendu from evenements) like 'Bureau réélu%', 'événement clôturé : compte rendu modifiable');
select t.refuse($$update evenements set cloture_le = null$$, 'coordinateur : rouvrir un événement');
select t.qui('admin@ap2a.sn');
update evenements set cloture_le = null;
select t.ok((select cloture_le is null and cloture_par is null from evenements), 'admin : rouvre l''événement');
update evenements set cloture_le = now();
select t.qui('coord2@ap2a.sn');
select t.refuse($$select pointer_evenement((select id from evenements), 'x')$$, 'autre coordinateur : ne pointe pas l''événement d''un autre');
delete from evenements;
select t.ok((select count(*) from evenements) = 1, 'autre coordinateur : ne supprime pas l''événement d''un autre');
select t.qui('membre@ap2a.sn');
select t.ok((select count(*) from evenement_presences) = 2, 'membre : voit les présences');
select t.refuse($$insert into evenements (titre, date) values ('X', current_date)$$, 'membre simple : créer un événement');

-- ===== Accès des partenaires (formateur, soignant, bailleur) =====
reset role;
create function t.a1() returns uuid language sql security definer as $$ select id from public.actions limit 1 $$;
create function t.b1() returns uuid language sql security definer as $$ select id from public.beneficiaires limit 1 $$;
create function t.s1() returns uuid language sql security definer as $$ select id from public.seances order by date limit 1 $$;
grant execute on all functions in schema t to authenticated, anon;
select id as a1 from actions limit 1 \gset
select id as b1 from beneficiaires limit 1 \gset
select id as s1 from seances order by date limit 1 \gset
set role authenticated;
select t.qui('bureau@ap2a.sn');
insert into partenaires (nom, domaine) values ('Poste de santé test', 'Santé'), ('Fondation test', 'Financement');
insert into action_partenaires values (t.a1(), (select id from partenaires where nom = 'Poste de santé test'), 'prestataire'),
  (t.a1(), (select id from partenaires where nom = 'Fondation test'), 'financeur');
insert into acces_partenaires (partenaire_id, type, prenom, nom, email) values
  ((select id from partenaires where sigle = '3FPT'), 'formateur', 'Ousmane', 'Sarr', 'Formateur@3fpt.sn'),
  ((select id from partenaires where nom = 'Poste de santé test'), 'soignant', 'Dr Aïda', 'Kane', 'medecin@sante.sn'),
  ((select id from partenaires where nom = 'Fondation test'), 'bailleur', null, 'Fondation test', 'bailleur@fondation.sn');
select t.ok((select email from acces_partenaires where nom = 'Sarr') = 'formateur@3fpt.sn', 'invitation : adresse normalisée');
select t.refuse($$insert into acces_partenaires (partenaire_id, type, nom, email) values ((select id from partenaires limit 1), 'soignant', 'X', 'coord@ap2a.sn')$$, 'invitation : adresse déjà membre');
select t.qui('coord@ap2a.sn');
select t.refuse($$insert into acces_partenaires (partenaire_id, type, nom, email) values ((select id from partenaires limit 1), 'bailleur', 'X', 'x@x.sn')$$, 'coordinateur : inviter un partenaire');
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into auth.users (email) values ('formateur@3fpt.sn'), ('medecin@sante.sn'), ('bailleur@fondation.sn');
select t.ok((select count(*) from acces_partenaires where user_id is not null) = 3, 'comptes des partenaires reliés à leur invitation');
set role authenticated;
select t.qui('formateur@3fpt.sn');
select t.ok((select count(*) from cibles) + (select count(*) from beneficiaires) + (select count(*) from actions) + (select count(*) from membres) + (select count(*) from cartes) = 0, 'partenaire : aucun accès direct aux tables');
select t.ok(portail_actions() -> 'acces' ->> 'type' = 'formateur' and jsonb_array_length(portail_actions() -> 'actions') = 1, 'formateur : voit seulement son action');
select t.ok(portail_participants(:'a1') -> 0 ->> 'nom' = 'Diop', 'formateur : liste des participants');
select portail_appel(:'s1', jsonb_build_object(:'b1'::text, false)) as nb_appel \gset
select t.ok(:nb_appel = 1, 'formateur : appel enregistré');
select t.ok((portail_seances(:'a1') -> 0 -> 'presences' ->> :'b1') = 'false', 'formateur : fait l''appel');
select t.ok(pointer_seance(:'s1', 'inconnu') ->> 'statut' = 'inconnue', 'formateur : peut scanner les cartes');
select t.ok(portail_certificat(:'b1', 'Attestation de fin de formation', 'A-001') is not null, 'formateur : délivre un certificat');
select t.refuse($$select enregistrer_consultation(t.b1(), 'vu')$$, 'formateur : pas de consultation médicale');
select t.qui('medecin@sante.sn');
select t.refuse($$select portail_seances(t.a1())$$, 'soignant : pas l''appel des séances');
select t.ok(enregistrer_consultation(:'b1', 'oriente', 'Cataracte œil gauche', null, 'Hôpital de Pikine', 'Opération à prévoir') is not null, 'soignant : saisit une consultation');
select t.ok(lire_consultations(:'a1') -> 0 -> 'detail' ->> 'diagnostic' = 'Cataracte œil gauche', 'soignant : relit ses notes');
select t.refuse($$select * from consultations_notes$$, 'notes médicales : jamais en accès direct');
select t.qui('coord@ap2a.sn');
select t.ok(lire_consultations(:'a1') -> 0 -> 'detail' = 'null'::jsonb, 'responsable de l''action : ne lit plus le détail médical sans le droit dédié');
select t.ok((select count(*) from consultations where statut = 'oriente') = 1, 'équipe : voit le résultat de la consultation');
select t.qui('bureau@ap2a.sn');
-- Se nommer responsable de l'action ne donne plus accès aux notes (faille E3).
update actions set responsable_id = mon_membre_id() where id = :'a1';
select t.ok(lire_consultations(:'a1') -> 0 ->> 'statut' = 'oriente' and lire_consultations(:'a1') -> 0 -> 'detail' = 'null'::jsonb, 'bureau qui se nomme responsable : résultat sans le détail médical');
reset role;

-- ===== Contrôle de sécurité de décembre 2026 : tests restés « NULL » et double authentification =====
insert into auth.users (email) values ('ctrl-zz99@controle.ap2a.invalid');
insert into acc_controleurs (user_id, identifiant, nom) select id, 'CTRL-ZZ99', 'Porte test' from auth.users where email = 'ctrl-zz99@controle.ap2a.invalid';
create function t.admin_id() returns uuid language sql security definer as $$ select id from public.membres where email = 'admin@ap2a.sn' $$;
create function t.nb_cartes_admin() returns bigint language sql security definer as $$ select count(*) from public.cartes where membre_id = t.admin_id() $$;
create function t.nb_consultations() returns bigint language sql security definer as $$ select count(*) from public.consultations $$;
grant execute on all functions in schema t to authenticated;
select t.nb_cartes_admin() as cartes_avant, t.nb_consultations() as consult_avant \gset
set role authenticated;
-- F1 : un compte sans fiche de membre (inconnu, contrôleur, partenaire) n'émet la carte de personne.
select t.qui('inconnu@gmail.com');
select t.refuse($$select emettre_carte(t.admin_id())$$, 'F1 : compte sans fiche, pas de carte au nom d''un membre');
select t.refuse($$select definir_photo_membre(t.admin_id(), 'x/y.jpg')$$, 'F16 : compte sans fiche, pas de photo de membre');
select t.qui('ctrl-zz99@controle.ap2a.invalid');
select t.refuse($$select emettre_carte(t.admin_id())$$, 'F1 : contrôleur KIIRAAY, pas de carte au nom d''un membre');
select t.qui('formateur@3fpt.sn');
select t.refuse($$select emettre_carte(t.admin_id())$$, 'F1 : partenaire, pas de carte au nom d''un membre');
select t.ok(t.nb_cartes_admin() = :cartes_avant, 'F1 : aucune carte émise ni annulée');
-- F2, F3 : sans accès de soignant valide, ni lecture ni écriture des consultations.
select t.qui('inconnu@gmail.com');
select t.refuse($$select lire_consultations(t.a1())$$, 'F2 : compte sans accès, pas de consultations');
select t.refuse($$select enregistrer_consultation(t.b1(), 'traite', 'Faux diagnostic')$$, 'F3 : compte sans accès, pas d''écriture médicale');
select t.qui('ctrl-zz99@controle.ap2a.invalid');
select t.refuse($$select lire_consultations(t.a1())$$, 'F2 : contrôleur, pas de consultations');
reset role;
update acces_partenaires set revoque_le = now() where email = 'medecin@sante.sn';
set role authenticated;
select t.qui('medecin@sante.sn');
select t.refuse($$select lire_consultations(t.a1())$$, 'F2 : soignant dont l''accès est retiré, plus de lecture');
select t.refuse($$select enregistrer_consultation(t.b1(), 'traite', 'Après retrait')$$, 'F3 : soignant dont l''accès est retiré, plus d''écriture');
select t.ok(t.nb_consultations() = :consult_avant, 'F3 : aucune consultation ajoutée');
reset role;
update acces_partenaires set revoque_le = null where email = 'medecin@sante.sn';
set role authenticated;
select t.qui('medecin@sante.sn');
select t.ok(jsonb_array_length(lire_consultations(:'a1')) = 1, 'soignant en règle : lit toujours ses consultations');
select t.qui('membre@ap2a.sn');
select t.ok(jsonb_array_length(lire_consultations(:'a1')) = 1, 'membre de l''équipe : voit toujours le résultat des consultations');
-- F4 : la double authentification activée par le membre est exigée par la base, même si son rôle ne l'impose pas.
reset role;
insert into auth.mfa_factors (user_id, status) select id, 'verified' from auth.users where email = 'coord@ap2a.sn';
insert into auth.mfa_factors (user_id, status) select id, 'unverified' from auth.users where email = 'coord2@ap2a.sn';
set role authenticated;
select t.qui('coord@ap2a.sn', 'aal1');
select t.ok(not a_permission('actions.creer') and not double_auth_ok() and cardinality(mes_permissions()) = 0, 'F4 : double authentification activée, aucun droit avec le seul mot de passe');
select t.qui('coord@ap2a.sn', 'aal2');
select t.ok(a_permission('actions.creer') and double_auth_ok(), 'F4 : avec le code, ses droits');
select t.qui('coord2@ap2a.sn', 'aal1');
select t.ok(a_permission('actions.creer'), 'F4 : activation commencée mais pas validée, rien ne change');
-- F5, F6 : pas d'aperçu des rappels (noms et téléphones) sans le second facteur exigé.
select t.qui('admin@ap2a.sn', 'aal1');
select t.refuse($$select mon_apercu_rappels('hebdo')$$, 'F5 : aperçu des rappels refusé sans le code');
select t.qui('admin@ap2a.sn', 'aal2');
select t.ok(mon_apercu_rappels('hebdo') is not null, 'F5 : aperçu des rappels avec le code');
select t.ok(not has_function_privilege('authenticated', 'public.mfa_exigee(uuid)', 'execute'), 'mfa_exigee : pas appelable depuis l''application');
reset role;
delete from auth.mfa_factors;
delete from acc_controleurs where identifiant = 'CTRL-ZZ99';
delete from auth.users where email = 'ctrl-zz99@controle.ap2a.invalid';
select set_config('request.jwt.claim.sub', '', false);
update actions set responsable_id = (t.m('coord@ap2a.sn')).id where id = :'a1';
insert into roles (nom, permissions) values ('Médecin référent', array['cibles.voir', 'medical.lire']);
update membres set role_id = (select id from roles where nom = 'Médecin référent') where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('coord2@ap2a.sn');
select t.ok(lire_consultations(:'a1') -> 0 -> 'detail' ->> 'orientation' = 'Hôpital de Pikine', 'droit « Lire les notes médicales » : lit le détail');
reset role;
select set_config('request.jwt.claim.sub', '', false);
update membres set role_id = (select id from roles where code = 'coordinateur') where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.ok((select count(*) from journal_medical) = 1 and (select qui from journal_medical) like 'Ibrahima Sow%', 'lecture du détail médical notée au journal');
select t.qui('bailleur@fondation.sn');
select t.refuse($$select portail_participants(t.a1())$$, 'bailleur : aucun nom de bénéficiaire');
select t.ok((portail_rapport(:'a1') ->> 'beneficiaires')::int = 1 and (portail_rapport(:'a1') -> 'consultations' ->> 'oriente')::int = 1, 'bailleur : rapport chiffré anonyme');
select t.qui('bureau@ap2a.sn');
update acces_partenaires set revoque_le = now() where email = 'formateur@3fpt.sn';
select t.qui('formateur@3fpt.sn');
select t.ok(jsonb_array_length(portail_actions() -> 'actions') = 0, 'accès retiré : plus aucune action');
select t.refuse($$select pointer_seance(t.s1(), 'x')$$, 'accès retiré : plus de pointage');

-- ===== Bureau et admin =====
select t.qui('bureau@ap2a.sn');
update actions set statut = 'terminee', date_fin = '2026-05-31';
select t.ok((select statut from actions) = 'terminee', 'bureau : gère toutes les actions');
-- Action clôturée : tout est figé, sauf le bilan.
select t.refuse($$insert into beneficiaires (action_id, cible_id) values ((select id from actions), (select id from cibles where prenom = 'Coumba'))$$, 'clôturée : ajouter un bénéficiaire');
select t.refuse($$update beneficiaires set statut = 'abandon'$$, 'clôturée : changer le statut d''un bénéficiaire');
select t.refuse($$delete from beneficiaires$$, 'clôturée : retirer un bénéficiaire');
select t.refuse($$insert into apports (beneficiaire_id, nature, description) values ((select id from beneficiaires), 'don', 'x')$$, 'clôturée : ajouter un apport');
select t.refuse($$delete from apports$$, 'clôturée : retirer un apport');
select t.refuse($$insert into action_equipe values ((select id from actions), (t.m('coord2@ap2a.sn')).id, null)$$, 'clôturée : modifier l''équipe');
select t.refuse($$insert into seances (action_id, date) values ((select id from actions), current_date)$$, 'clôturée : ajouter une séance');
select t.refuse($$update presences set present = false$$, 'clôturée : modifier l''appel');
select t.refuse($$update actions set titre = 'Autre titre'$$, 'clôturée : modifier l''action');
update actions set bilan = 'Promotion réussie';
select t.ok((select bilan from actions) = 'Promotion réussie', 'clôturée : le bilan peut être complété');
select t.refuse($$update actions set statut = 'en_cours'$$, 'bureau : rouvrir une action clôturée');
-- Journal
select t.ok(exists (select 1 from journal where table_nom = 'actions' and details->'statut'->>1 = 'terminee' and membre_id = mon_membre_id()), 'journal : clôture enregistrée avec son auteur');
select t.ok(exists (select 1 from journal where table_nom = 'beneficiaires' and operation = 'INSERT' and libelle = 'Mamadou Diop'), 'journal : ajout de bénéficiaire enregistré avec son nom');
select t.ok(exists (select 1 from journal where table_nom = 'action_equipe' and libelle like 'Aminata Ba (M%-%)'), 'journal : membre d''équipe identifié par son numéro');
select t.refuse($$insert into journal (table_nom, operation) values ('x', 'y')$$, 'journal : écriture directe interdite');
select t.refuse($$update membres set role = 'bureau' where id = (t.m('membre@ap2a.sn')).id$$, 'bureau : changer un rôle');
select t.qui('admin@ap2a.sn');
update membres set role = 'coordinateur' where id = (t.m('membre@ap2a.sn')).id;
select t.ok((t.m('membre@ap2a.sn')).role = 'coordinateur', 'admin : change le rôle d''un membre');
select t.refuse($$update membres set role = 'membre' where id = (t.m('admin@ap2a.sn')).id$$, 'admin : changer son propre rôle');
update membres set actif = false where id = (t.m('coord2@ap2a.sn')).id;
select t.qui('coord2@ap2a.sn');
select t.ok((select count(*) from actions) = 0, 'membre désactivé : plus aucun accès');

-- ===== V2 : suivis d'impact =====
-- Le bureau a clôturé l'action (fin le 31 mai 2026, type formation : 3, 6, 12 mois).
select t.qui('admin@ap2a.sn');
select t.ok((select count(*) from suivis) = 3, 'clôture : 3 suivis planifiés pour le bénéficiaire');
select t.ok((select array_agg(date_prevue order by echeance_mois) from suivis) = '{2026-08-31,2026-11-30,2027-05-31}'::date[], 'dates prévues à 3, 6 et 12 mois après la fin');
select t.ok((select charge_id from suivis_detail limit 1) = (t.m('coord@ap2a.sn')).id, 'chargé du suivi : le responsable de l''action (pas de référent)');
update actions set statut = 'en_cours';
select t.ok((select statut from actions) = 'en_cours', 'admin : rouvre une action clôturée');
update actions set date_fin = '2026-06-30';
update actions set statut = 'terminee';
select t.ok((select min(date_prevue) from suivis) = '2026-09-30', 'date de fin modifiée puis reclôture : suivis non faits recalés');

select t.qui('coord@ap2a.sn');
update suivis set fait_le = '2026-09-02', situation = 'reussi', activite = 'Électricien à son compte',
  revenu_mensuel_fcfa = 120000, emplois_crees = 1, utilise_apport = true
  where echeance_mois = 3;
select t.ok((select situation from suivis where echeance_mois = 3) = 'reussi', 'chargé du suivi : renseigne le suivi à 3 mois');
select t.refuse($$update suivis set fait_le = current_date where echeance_mois = 6$$, 'suivi fait sans situation');
insert into suivis (beneficiaire_id, fait_le, situation, commentaire)
  values ((select id from beneficiaires), current_date, 'en_progres', 'Visite à l''atelier');
select t.ok((select count(*) from suivis) = 4, 'suivi spontané ajouté');

select t.qui('admin@ap2a.sn');
update actions set statut = 'en_cours';
update actions set date_fin = '2026-07-15';
update beneficiaires set statut = 'abandon';
select t.ok((select count(*) from suivis) = 2, 'abandon : suivis planifiés non faits supprimés, suivis faits conservés');
update beneficiaires set statut = 'termine';
update actions set statut = 'terminee';
select t.ok((select count(*) from suivis) = 4, 'retour puis reclôture : suivis replanifiés');
select t.ok((select fait_le from suivis where echeance_mois = 3) = '2026-09-02' and (select date_prevue from suivis where echeance_mois = 3) = '2026-09-30', 'suivi déjà fait : jamais recalé');
select t.ok((select cible_groupes from suivis_detail limit 1) like 'ASC Jappo%' and (select charge_numero from suivis_detail limit 1) like 'M%-%', 'vue des suivis : groupes et numéro du chargé');

-- Un coordinateur qui n'est ni responsable ni référent ne renseigne pas.
reset role;
update membres set actif = true where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('coord2@ap2a.sn');
update suivis set commentaire = 'piraté' where echeance_mois = 6;
select t.ok((select commentaire from suivis where echeance_mois = 6) is null, 'autre coordinateur : ne renseigne pas le suivi');
-- ... sauf s'il devient le référent de la cible.
select t.qui('admin@ap2a.sn');
update cibles set referent_id = (t.m('coord2@ap2a.sn')).id;
select t.qui('coord2@ap2a.sn');
update suivis set commentaire = 'Appel fait' where echeance_mois = 6;
select t.ok((select commentaire from suivis where echeance_mois = 6) = 'Appel fait', 'référent de la cible : renseigne le suivi');
select t.ok((select count(*) from suivis_detail where charge_id = mon_membre_id()) = 4, 'vue : les suivis de la cible lui sont attribués');
select t.qui('membre@ap2a.sn');
select t.ok((select count(*) from suivis) = 4, 'coordinateur (ex-membre) : lit les suivis');
select t.qui('inconnu@gmail.com');
select t.ok((select count(*) from suivis_detail) = 0, 'inconnu : ne voit aucun suivi');
reset role;
-- ===== Rappels par email =====
set role authenticated;
select t.qui('coord2@ap2a.sn');
select t.refuse($$select donnees_rappels('hebdo')$$, 'membre : ne lit pas le contenu des rappels');
reset role;
update suivis set date_prevue = current_date - 20 where echeance_mois = 6;
select t.ok((select jsonb_array_length(x->'suivis') from jsonb_array_elements(donnees_rappels('hebdo')) x where x->>'email' = 'coord2@ap2a.sn') = 1, 'rappel hebdo : le suivi en retard va à son chargé');
select t.ok((select (x->'suivis'->0->>'retard')::int from jsonb_array_elements(donnees_rappels('hebdo')) x where x->>'email' = 'coord2@ap2a.sn') = 20, 'rappel hebdo : nombre de jours de retard');
select t.ok((select jsonb_array_length(x->'retards') from jsonb_array_elements(donnees_rappels('hebdo')) x where x->>'email' = 'admin@ap2a.sn') = 1, 'rappel hebdo : l''admin est alerté des retards de plus de 15 jours');
select t.ok((select x->'retards' from jsonb_array_elements(donnees_rappels('hebdo')) x where x->>'email' = 'coord2@ap2a.sn') <> '[]', 'rappel hebdo : les coordinateurs sont aussi alertés des retards');
set role authenticated;
select t.qui('coord2@ap2a.sn');
select regler_rappels(false);
reset role;
select t.ok(not exists (select 1 from jsonb_array_elements(donnees_rappels('hebdo')) x where x->>'email' = 'coord2@ap2a.sn'), 'rappels désactivés : plus d''email');
select t.ok(jsonb_array_length(donnees_rappels('hebdo', (t.m('coord2@ap2a.sn')).id)) = 1, 'aperçu : envoyé même si les rappels sont désactivés');
select t.ok(donnees_rappels('seances') = '[]', 'rappel séances : aucune séance aujourd''hui');
-- Expiration : un mois après la fin d'une action clôturée.
select t.qui('medecin@sante.sn');
select t.ok(jsonb_array_length(portail_actions() -> 'actions') = 0, 'action clôturée depuis plus d''un mois : accès du soignant expiré');
select t.qui('bailleur@fondation.sn');
select t.ok(jsonb_array_length(portail_actions() -> 'actions') = 1, 'bailleur : garde l''accès au rapport anonyme');
-- Chiffres publics : totaux anonymes lisibles sans compte.
set role anon;
select t.ok((chiffres_publics() ->> 'personnes')::int >= 1 and chiffres_publics() ? 'actions' and not (chiffres_publics()::text like '%Diop%'), 'chiffres publics : totaux anonymes, sans nom');
reset role;
-- ===== Médias de la page publique =====
set role authenticated;
select t.qui('bureau@ap2a.sn');
insert into vitrine_medias (type, chemin, titre, publie) values
  ('photo', '11111111-1111-1111-1111-111111111111.webp', 'Remise des attestations', true),
  ('photo', '22222222-2222-2222-2222-222222222222.webp', 'Brouillon', false);
insert into vitrine_medias (type, youtube_id, emplacement, titre, publie) values ('youtube', 'dQw4w9WgXcQ', 'video', 'Le film', true);
select t.ok((select count(*) from vitrine_medias) = 3, 'médias vitrine : le bureau voit aussi les brouillons');
select t.ok((select cree_par from vitrine_medias where titre = 'Le film') = (t.m('bureau@ap2a.sn')).id, 'médias vitrine : auteur noté');
select t.refuse($$insert into vitrine_medias (type, chemin) values ('photo', '../../etc/passwd')$$, 'médias vitrine : chemin de fichier contrôlé');
select t.refuse($$insert into vitrine_medias (type, youtube_id, emplacement) values ('youtube', 'x"><script>', 'video')$$, 'médias vitrine : identifiant YouTube contrôlé');
select t.refuse($$insert into storage.objects (bucket_id, name) values ('photos', 'vitrine-pas-ici.webp')$$, 'médias vitrine : pas de dépôt hors règles dans « photos »');
insert into storage.objects (bucket_id, name) values ('vitrine', '11111111-1111-1111-1111-111111111111.webp');
select t.qui('coord@ap2a.sn');
select t.refuse($$insert into vitrine_medias (type, chemin, publie) values ('photo', '33333333-3333-3333-3333-333333333333.webp', true)$$, 'médias vitrine : un coordinateur ne publie pas');
select t.refuse($$insert into storage.objects (bucket_id, name) values ('vitrine', '33333333-3333-3333-3333-333333333333.webp')$$, 'médias vitrine : un coordinateur ne dépose pas de fichier');
update vitrine_medias set publie = true where titre = 'Brouillon';
select t.ok((select count(*) from vitrine_medias) = 2, 'médias vitrine : un membre ne voit que le publié');
reset role;
select t.ok(not (select publie from vitrine_medias where titre = 'Brouillon'), 'médias vitrine : un coordinateur ne publie pas un brouillon');
set role anon;
select t.ok((select count(*) from vitrine_medias) = 2 and not exists (select 1 from vitrine_medias where titre = 'Brouillon'), 'médias vitrine : le public ne voit que le publié');
select t.refuse($$insert into vitrine_medias (type, chemin, publie) values ('photo', '44444444-4444-4444-4444-444444444444.webp', true)$$, 'médias vitrine : le public ne dépose rien');
select t.refuse($$select cree_par from vitrine_medias$$, 'médias vitrine : le public ne voit pas l''auteur');
reset role;
-- ===== Rappels réglables =====
set role authenticated;
select t.qui('coord@ap2a.sn');
select t.ok((select hebdo_jour from reglages_rappels) = 1 and (select seuil_retard from reglages_rappels) = 15, 'réglages des rappels : lisibles par un membre');
update reglages_rappels set seuil_retard = 30;
select t.ok((select seuil_retard from reglages_rappels) = 15, 'réglages des rappels : un coordinateur ne les change pas');
select t.qui('admin@ap2a.sn');
select t.refuse($$update reglages_rappels set hebdo_heure = '07:50'$$, 'réglages : heures au quart d''heure');
select t.refuse($$update reglages_rappels set sms_heure = '23:00'$$, 'réglages : pas d''envoi la nuit');
update reglages_rappels set hebdo_jour = extract(isodow from date '2030-01-02')::int, hebdo_heure = '08:00', cibles_actif = true;
select t.ok((select modifie_par from reglages_rappels) = mon_membre_id(), 'réglages : auteur de la modification noté');
reset role;
select t.ok(rappels_dus('2030-01-02 08:00') = array['hebdo', 'seances'], 'planification : suivis du jour choisi et séances, à l''heure dite');
select t.ok(rappels_dus('2030-01-02 07:59') = array['seances'], 'planification : pas avant l''heure');
select t.ok(rappels_dus('2030-01-02 10:30') = '{}', 'planification : pas d''envoi surprise après la fenêtre de 2 h');
select t.ok(rappels_dus('2030-01-03 08:00') = array['seances'], 'planification : suivis seulement le jour choisi');
insert into rappels_lancements (type, jour) values ('seances', '2030-01-02');
select t.ok(rappels_dus('2030-01-02 08:00') = array['hebdo'], 'planification : une seule fois par jour');
select t.ok(rappels_dus('2030-01-02 18:00') = '{}', 'planification : SMS désactivés par défaut');
-- Passer du matin à la veille : ni jour oublié, ni doublon (journal sur le jour des séances).
update reglages_rappels set seances_veille = true, seances_heure = '18:00';
select t.ok(rappels_dus('2030-01-02 18:00') = array['seances'], 'planification veille : les séances du lendemain partent le soir même du changement');
insert into rappels_lancements (type, jour) values ('seances', '2030-01-03');
update reglages_rappels set seances_veille = false, seances_heure = '06:15';
select t.ok(rappels_dus('2030-01-03 06:30') = '{}', 'planification : retour au matin sans renvoyer des séances déjà annoncées la veille');
select t.ok(rappels_dus('2030-01-04 06:30') = array['seances'], 'planification : le lendemain, envoi normal');
-- ===== Rappels aux bénéficiaires =====
set role authenticated;
select t.qui('bureau@ap2a.sn');
insert into actions (type_id, titre, date_debut, responsable_id, lieu)
  values ((select id from types_action where code = 'formation'), 'Couture 2026', current_date, (t.m('coord2@ap2a.sn')).id, 'Unité 17');
update cibles set telephone = '77 123 45 67', rappels_accord = true where prenom = 'Coumba';
insert into beneficiaires (action_id, cible_id) select id, (select id from cibles where prenom = 'Coumba') from actions where titre = 'Couture 2026';
insert into beneficiaires (action_id, cible_id) select id, (select id from cibles where nom = 'Diop') from actions where titre = 'Couture 2026';
insert into seances (action_id, date, heure_debut, lieu) select id, current_date + 1, '09:00', 'Salle des fêtes' from actions where titre = 'Couture 2026';
insert into suivis (beneficiaire_id, echeance_mois, date_prevue)
  select b.id, 1, current_date + 3 from beneficiaires b join actions a on a.id = b.action_id join cibles c on c.id = b.cible_id where a.titre = 'Couture 2026' and c.prenom = 'Coumba';
insert into evenements (titre, type, date, heure_debut, lieu) values ('Remise des attestations couture', 'remise', current_date + 1, '10:00', 'Mairie');
insert into evenement_actions select e.id, a.id from evenements e, actions a where e.titre = 'Remise des attestations couture' and a.titre = 'Couture 2026';
select t.qui('coord2@ap2a.sn');
select t.ok((select count(*) from rappels_cibles_a_envoyer()) = 2, 'rappels bénéficiaires : le responsable voit la séance et le suivi de son action');
select t.ok((select message from rappels_cibles_a_envoyer() where objet = 'seance') like 'Bonjour Coumba, c''est l''AP2A. Rappel : demain % à 09h00, séance de formation « Couture 2026 », Salle des fêtes.%', 'rappel séance : message prêt pour WhatsApp');
select t.ok((select telephone_intl from rappels_cibles_a_envoyer() where objet = 'seance') = '221771234567', 'rappel : numéro au format international');
select t.ok(not exists (select 1 from rappels_cibles_a_envoyer() where nom like '%Diop%'), 'rappel : jamais sans l''accord de la personne');
select t.ok((select message from rappels_cibles_a_envoyer() where objet = 'suivi') not like '%Couture%', 'rappel de suivi : rien sur l''action (secret médical)');
select noter_rappel(cible_id, objet, objet_id) from rappels_cibles_a_envoyer() where objet = 'seance';
select noter_rappel(cible_id, objet, objet_id) from rappels_cibles_a_envoyer() where objet = 'seance';
select t.ok((select envoye_canal from rappels_cibles_a_envoyer() where objet = 'seance') = 'whatsapp', 'rappel WhatsApp noté, sans doublon');
select t.qui('membre@ap2a.sn');
select t.ok((select count(*) from rappels_cibles_a_envoyer()) = 0, 'rappels bénéficiaires : un membre hors de l''action ne voit rien');
select t.qui('admin@ap2a.sn');
reset role;
update membres set role = 'membre' where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('coord2@ap2a.sn');
select t.ok((select count(*) from rappels_cibles_a_envoyer()) = 0, 'rappels bénéficiaires : un ancien responsable devenu simple membre ne voit plus les numéros');
select t.qui('admin@ap2a.sn');
reset role;
update membres set role = 'coordinateur' where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('membre@ap2a.sn');
select t.refuse($$select noter_rappel((select id from cibles where prenom = 'Coumba'), 'suivi', (select id from suivis where echeance_mois = 1 and date_prevue = current_date + 3))$$, 'rappels bénéficiaires : noter un rappel hors de ses actions');
select t.refuse($$select * from donnees_rappels_sms()$$, 'SMS automatiques : réservés à la fonction d''envoi');
select t.qui('bureau@ap2a.sn');
select t.ok((select genre from rappels_cibles_a_envoyer() where objet = 'evenement') = 'remise' and (select count(*) from rappels_cibles_a_envoyer()) = 3, 'rappels bénéficiaires : le bureau voit aussi la remise de demain');
update cibles set rappels_canal = 'sms' where prenom = 'Coumba';
reset role;
select t.ok((select count(*) from rappels_cibles where canal = 'whatsapp') = 1, 'journal des rappels : un seul envoi noté');
select t.ok((select count(*) from donnees_rappels_sms()) = 0, 'SMS automatiques : rien tant qu''ils ne sont pas activés');
update reglages_rappels set sms_actif = true;
select t.ok((select count(*) from donnees_rappels_sms()) = 2 and (select sms from donnees_rappels_sms() where genre = 'remise') like 'AP2A : remise de votre kit ou attestation demain % à 10h00, Mairie.%', 'SMS automatiques : remise et suivi, pas la séance déjà prévenue');
select t.ok((select bool_and(sms_auto) from donnees_rappels_sms()), 'SMS automatiques : annoncés comme automatiques tant qu''ils n''ont pas été tentés');
insert into rappels_cibles (cible_id, objet, objet_id, canal, statut, erreur)
  select cible_id, objet, objet_id, 'sms', 'echec', 'Crédits SMS Brevo insuffisants' from donnees_rappels_sms() where genre = 'remise';
select t.ok((select not sms_auto and erreur like 'Crédits%' from calcul_rappels_cibles(current_date) where genre = 'remise'), 'SMS échoué : plus annoncé comme automatique, erreur visible (boutons manuels)');
insert into rappels_lancements (type, jour) values ('sms', current_date);
select t.ok(not (select sms_auto from calcul_rappels_cibles(current_date) where genre = 'suivi'), 'après le passage des SMS du jour : boutons manuels pour ce qui reste');
delete from rappels_lancements where type = 'sms' and jour = current_date;
update suivis set date_prevue = current_date + 1 where echeance_mois = 1 and date_prevue = current_date + 3;
select t.ok(exists (select 1 from calcul_rappels_cibles(current_date) where genre = 'suivi'), 'rappel de suivi : rattrapé s''il reste moins de N jours');
update reglages_rappels set cibles_actif = false;
set role authenticated;
select t.qui('bureau@ap2a.sn');
select t.ok((select count(*) from rappels_cibles_a_envoyer()) = 0, 'rappels bénéficiaires : désactivés dans les réglages');
reset role;
update reglages_rappels set cibles_actif = true, sms_actif = false;
-- ===== Kits : catalogue, stock, remise =====
set role authenticated;
select t.qui('coord2@ap2a.sn');
select t.refuse($$insert into kits_modeles (nom) values ('Kit pirate')$$, 'kits : un coordinateur ne crée pas de modèle');
select t.qui('bureau@ap2a.sn');
insert into kits_modeles (nom, composition, valeur_unitaire_fcfa, seuil_alerte)
  values ('Kit couture', '[{"libelle": "Ciseaux", "quantite": 1}, {"libelle": "Mètre ruban", "quantite": 1}]', 25000, 5);
insert into kits_mouvements (modele_id, quantite, motif, cout_fcfa) select id, 20, 'achat', 500000 from kits_modeles where nom = 'Kit couture';
select t.refuse($$insert into kits_mouvements (modele_id, quantite, motif) select id, -3, 'achat' from kits_modeles where nom = 'Kit couture'$$, 'stock : un achat ne peut pas être négatif');
select t.refuse($$insert into kits_mouvements (modele_id, quantite, motif, apport_id) select id, -1, 'remise', (select id from apports limit 1) from kits_modeles where nom = 'Kit couture'$$, 'stock : une remise ne se saisit pas à la main');
insert into apports (beneficiaire_id, nature, description, modele_id, quantite, valeur_fcfa)
  select b.id, 'kit', 'Kit couture', (select id from kits_modeles where nom = 'Kit couture'), 2, 50000
  from beneficiaires b join actions a on a.id = b.action_id join cibles c on c.id = b.cible_id where a.titre = 'Couture 2026' and c.prenom = 'Coumba';
select t.ok((select stock from kits_stock join kits_modeles m on m.id = modele_id where m.nom = 'Kit couture') = 18, 'remise d''un kit du catalogue : sortie de stock automatique');
update apports set quantite = 3 where description = 'Kit couture';
select t.ok((select stock from kits_stock join kits_modeles m on m.id = modele_id where m.nom = 'Kit couture') = 17, 'quantité remise corrigée : stock corrigé');
select t.refuse($$update apports set nature = 'don' where description = 'Kit couture'$$, 'un kit du catalogue reste un kit');
select t.refuse($$update apports set signature_chemin = (select id from beneficiaires limit 1 offset 0) || '/x.png' where description = 'Kit couture' and beneficiaire_id <> (select id from beneficiaires limit 1 offset 0)$$, 'signature rangée avec les justificatifs du bénéficiaire');
select t.refuse($$update apports set signature_chemin = 'x.png' where description = 'Kit couture'$$, 'signature : chemin hors du dossier du bénéficiaire');
select t.refuse($$update apports set signature_chemin = beneficiaire_id || '/../' || (select id from beneficiaires limit 1 offset 0) || '/x.png' where description = 'Kit couture'$$, 'signature : chemin avec « .. »');
select emettre_carte(p_cible := (select id from cibles where prenom = 'Coumba'));
select t.qui('coord2@ap2a.sn');
select t.ok((carte_pour_remise((select id from actions where titre = 'Couture 2026'), t.jeton((select id from cartes where cible_id = (select id from cibles where prenom = 'Coumba') and revoquee_le is null)), (select id from kits_modeles where nom = 'Kit couture')) ->> 'statut') = 'deja', 'remise par scan : « a déjà reçu ce kit »');
select t.ok((carte_pour_remise((select id from actions where titre = 'Couture 2026'), t.jeton((select id from cartes where cible_id = (select id from cibles where prenom = 'Coumba') and revoquee_le is null)), null) ->> 'statut') = 'ok', 'remise par scan : la personne est reconnue');
select t.ok((carte_pour_remise((select id from actions where titre = 'Couture 2026'), 'nimportequoi', null) ->> 'statut') = 'inconnue', 'remise par scan : carte inconnue');
select t.qui('membre@ap2a.sn');
select t.refuse($$select carte_pour_remise((select id from actions where titre = 'Couture 2026'), 'x', null)$$, 'remise par scan : réservée à qui gère l''action');
select t.ok((select count(*) from kits_stock) >= 1, 'stock lisible par les membres');
select t.refuse($$insert into kits_mouvements (modele_id, quantite, motif) select id, 5, 'don' from kits_modeles limit 1$$, 'stock : un membre n''ajoute pas d''entrée');
select t.qui('bureau@ap2a.sn');
reset role;
delete from apports where description = 'Kit couture';
select t.ok((select stock from kits_stock join kits_modeles m on m.id = modele_id where m.nom = 'Kit couture') = 20, 'remise supprimée : le kit revient en stock');

-- ---------------------------------------------------------------------
-- Rôles et droits
-- ---------------------------------------------------------------------
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.ok(a_permission('roles.gerer') and a_permission('demo.gerer') and cardinality(mes_permissions()) = (select count(*) from permissions), 'administrateur : tous les droits');
select t.ok((select count(*) from membres m join roles r on r.id = m.role_id where r.code = m.role::text) = (select count(*) from membres), 'chaque membre a gardé son rôle');
insert into roles (nom, permissions) values ('Magasinier', array['kits.gerer']);
select t.ok((select code is null and not systeme from roles where nom = 'Magasinier'), 'rôle personnalisé créé');
select t.refuse($$insert into roles (nom, permissions) values ('X', array['inconnu.droit'])$$, 'droit inconnu');
select t.refuse($$update roles set permissions = '{}' where code = 'admin'$$, 'les droits de l''administrateur ne changent pas');
delete from roles where code = 'bureau';
select t.ok(exists (select 1 from roles where code = 'bureau'), 'un rôle d''origine ne se supprime pas');
update membres set role_id = (select id from roles where nom = 'Magasinier') where id = (t.m('coord2@ap2a.sn')).id;
select t.ok((t.m('coord2@ap2a.sn')).role = 'membre', 'rôle personnalisé attribué');
select t.qui('coord2@ap2a.sn');
select t.ok(a_permission('kits.gerer') and not a_permission('cibles.voir') and not voit_cibles(), 'magasinier : les kits, pas les cibles');
insert into kits_mouvements (modele_id, quantite, motif) select id, 3, 'don' from kits_modeles where nom = 'Kit couture';
select t.ok((select stock from kits_stock join kits_modeles m on m.id = modele_id where m.nom = 'Kit couture') = 23, 'magasinier : saisit une entrée de stock');
select t.refuse($$insert into partenaires (nom) values ('Test magasinier')$$, 'magasinier : pas les partenaires');
select t.ok(not peut_gerer_action((select id from actions where titre = 'Couture 2026')), 'magasinier : ne gère plus l''action dont il est responsable');
select t.qui('bureau@ap2a.sn');
select t.refuse($$insert into roles (nom, permissions) values ('Y', '{}')$$, 'bureau : ne crée pas de rôle');
select t.refuse($$update membres set role_id = (select id from roles where code = 'coordinateur') where id = (t.m('coord2@ap2a.sn')).id$$, 'bureau : n''attribue pas de rôle');
select t.qui('admin@ap2a.sn');
insert into roles (nom, permissions) values ('Gestion des rôles', array['roles.gerer', 'membres.gerer', 'kits.gerer']);
update membres set role_id = (select id from roles where nom = 'Gestion des rôles') where id = (t.m('coord@ap2a.sn')).id;
select t.qui('coord@ap2a.sn');
select t.refuse($$insert into roles (nom, permissions) values ('Trop', array['cibles.gerer'])$$, 'pas de rôle avec un droit qu''on n''a pas');
select t.refuse($$update roles set permissions = permissions || 'cibles.gerer'::text where nom = 'Magasinier'$$, 'pas d''ajout d''un droit qu''on n''a pas');
select t.refuse($$update membres set role_id = (select id from roles where code = 'admin') where id = (t.m('coord2@ap2a.sn')).id$$, 'pas d''attribution d''un rôle plus puissant que le sien');
select t.refuse($$update membres set role_id = (select id from roles where code = 'membre') where id = (t.m('admin@ap2a.sn')).id$$, 'pas de rétrogradation de plus puissant que soi');
select t.refuse($$update membres set role_id = (select id from roles where code = 'membre') where id = (t.m('coord@ap2a.sn')).id$$, 'pas de changement de son propre rôle');
update membres set role_id = (select id from roles where code = 'membre') where id = (t.m('coord2@ap2a.sn')).id;
select t.ok((t.m('coord2@ap2a.sn')).role = 'membre', 'gestion des rôles : attribue un rôle dans ses droits');
select t.qui('admin@ap2a.sn');
update roles set permissions = array['membres.gerer', 'kits.gerer'] where nom = 'Gestion des rôles';
select t.refuse($$update membres set actif = false where id = (t.m('admin@ap2a.sn')).id$$, 'il reste toujours quelqu''un pour gérer les rôles');
update roles set description = 'Tous les droits.' where code = 'admin';
select t.ok((select description from roles where code = 'admin') = 'Tous les droits.', 'administrateur : nom et description modifiables');
insert into roles (nom, permissions) values ('Comptes', array['membres.gerer', 'membres.comptes']);
insert into membres (prenom, nom, email) values ('Fiche', 'Puissante', 'puissante@ap2a.sn');
update membres set role_id = (select id from roles where code = 'admin') where id = (t.m('puissante@ap2a.sn')).id;
update membres set role_id = (select id from roles where nom = 'Comptes') where id = (t.m('coord2@ap2a.sn')).id;
select t.qui('coord2@ap2a.sn');
select t.refuse($$update membres set user_id = (select id from auth.users where email = 'inconnu@gmail.com') where id = (t.m('admin@ap2a.sn')).id$$, 'comptes : ne prend pas le compte de plus puissant que soi');
select t.refuse($$update membres set email = 'pirate@evil.sn' where id = (t.m('puissante@ap2a.sn')).id$$, 'pas de changement d''email d''une fiche plus puissante non reliée');
select t.qui('bureau@ap2a.sn');
select t.refuse($$insert into membres (prenom, nom, user_id) values ('X', 'Y', (select id from auth.users where email = 'inconnu@gmail.com'))$$, 'pas de compte relié à la création sans le droit « comptes »');
select t.refuse($$update membres set email = 'pirate@evil.sn' where id = (t.m('puissante@ap2a.sn')).id$$, 'bureau : pas d''email changé sur une fiche admin non reliée');
select t.qui('admin@ap2a.sn');
update roles set permissions = array['roles.gerer', 'membres.gerer', 'kits.gerer'] where nom = 'Comptes';
select t.qui('coord2@ap2a.sn');
select t.refuse($$update roles set permissions = '{kits.gerer}' where code = 'bureau'$$, 'pas de retrait de droits qu''on n''a pas');
select t.qui('admin@ap2a.sn');
update membres set role = 'bureau' where id = (t.m('coord2@ap2a.sn')).id;
select t.ok((select r.code from membres m join roles r on r.id = m.role_id where m.id = (t.m('coord2@ap2a.sn')).id) = 'bureau', 'ancien champ rôle : le rôle suit');
update membres set role = 'coordinateur' where id in ((t.m('coord@ap2a.sn')).id, (t.m('coord2@ap2a.sn')).id);
delete from roles where nom = 'Magasinier';
update membres set actif = false where id = (t.m('puissante@ap2a.sn')).id;
select t.ok(not exists (select 1 from roles where nom = 'Magasinier'), 'rôle personnalisé inutilisé supprimé');
select t.refuse($$select membre_a_permission((t.m('coord@ap2a.sn')).id, 'impact.voir')$$, 'droits d''un autre membre : pas lisibles depuis l''application');
select t.refuse($$select droits_membre((t.m('coord@ap2a.sn')).id)$$, 'liste des droits d''un autre membre : pas lisible');
reset role;
select t.ok(membre_a_permission((t.m('coord@ap2a.sn')).id, 'impact.voir') and not membre_a_permission((t.m('coord@ap2a.sn')).id, 'kits.gerer'), 'droits d''un autre membre (fonctions internes)');
set role authenticated;
reset role;
set role authenticated;
select t.qui('coord@ap2a.sn');
select t.ok((mon_apercu_rappels('hebdo') ->> 'prenom') is not null, 'aperçu des rappels dans l''application');
select t.ok(jsonb_typeof(mon_apercu_rappels('seances', current_date)) = 'object', 'aperçu des séances (vide ou non)');
reset role;
set role anon;
select t.refuse($$select mon_apercu_rappels('hebdo')$$, 'aperçu : pas pour les visiteurs');
reset role;
-- Numéros de carte : format, contrôle, unicité
select t.ok((select bool_and(numero_valide(n)) and count(distinct n) = 2000 from (select nouveau_numero('B') n from generate_series(1, 2000)) x), 'numéros : 2000 tirages valides et distincts');
select t.ok((select bool_and(n ~ '^B[0-9]{2}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{3}$') from (select nouveau_numero('B') n from generate_series(1, 200)) x), 'numéros : format B26-XXXX-XXC, sans I, L, O, U');
select t.ok(numero_valide(lower(replace(nouveau_numero('M'), '-', ' '))), 'numéros : saisie en minuscules et sans tirets acceptée');
-- toute faute sur un caractère est détectée
select t.ok(not exists (
  select 1 from (select nouveau_numero('B') n from generate_series(1, 50)) x,
    generate_series(1, 9) pos, generate_series(0, 31) v,
    lateral (select replace(x.n, '-', '') c) y
  where substr(y.c, pos + 1, 1) <> substr(alphabet_crockford(), v + 1, 1) and pos between 3 and 9
    and numero_valide(left(y.c, pos) || substr(alphabet_crockford(), v + 1, 1) || substr(y.c, pos + 2))), 'numéros : toute faute de frappe sur un caractère est détectée');
-- deux caractères voisins inversés : détecté (sauf paire particulière du Luhn mod 32)
select t.ok((select count(*) filter (where numero_valide(left(c, p - 1) || substr(c, p + 1, 1) || substr(c, p, 1) || substr(c, p + 2)))::float / count(*) < 0.01
  from (select replace(nouveau_numero('B'), '-', '') c from generate_series(1, 300)) x, generate_series(4, 9) p
  where substr(c, p, 1) <> substr(c, p + 1, 1)), 'numéros : inversion de deux caractères voisins détectée (> 99 %)');

-- ===== Suppressions et retrait des cibles =====
set role authenticated;
select t.qui('admin@ap2a.sn');
insert into cibles (categorie_id, nom, prenom) values (t.cat('Personne'), 'Asupprimer', 'Jamais'), (t.cat('Personne'), 'Aretirer', 'Ancienne');
insert into actions (type_id, titre, date_debut) values
  ((select id from types_action where code = 'formation'), 'Projet abandonné', current_date),
  ((select id from types_action where code = 'formation'), 'Remise faite', current_date),
  ((select id from types_action where code = 'formation'), 'Formation en cours', current_date);
insert into beneficiaires (action_id, cible_id) values
  ((select id from actions where titre = 'Projet abandonné'), (select id from cibles where nom = 'Asupprimer')),
  ((select id from actions where titre = 'Remise faite'), (select id from cibles where nom = 'Aretirer'));
insert into seances (action_id, date) values ((select id from actions where titre = 'Projet abandonné'), current_date);
insert into apports (beneficiaire_id, nature, description) select b.id, 'don', 'Sac de riz' from beneficiaires b join actions a on a.id = b.action_id where a.titre = 'Remise faite';
update actions set statut = 'en_cours' where titre = 'Formation en cours';
update actions set statut = 'annulee' where titre = 'Projet abandonné';
select supprimer_action((select id from actions where titre = 'Projet abandonné'));
select t.ok(not exists (select 1 from actions where titre = 'Projet abandonné'), 'action annulée jamais réalisée : supprimée avec ses listes');
select t.ok(not exists (select 1 from beneficiaires b join cibles c on c.id = b.cible_id where c.nom = 'Asupprimer'), 'ses bénéficiaires et séances partent avec elle');
select t.refuse($$select supprimer_action((select id from actions where titre = 'Remise faite'))$$, 'action avec un apport remis : pas supprimable');
select t.refuse($$select supprimer_action((select id from actions where titre = 'Formation en cours'))$$, 'action en cours : pas supprimable');
delete from actions where titre = 'Remise faite';
select t.ok(exists (select 1 from actions where titre = 'Remise faite'), 'suppression directe d''une action réalisée : sans effet');
delete from cibles where nom = 'Asupprimer';
select t.ok(not exists (select 1 from cibles where nom = 'Asupprimer'), 'cible sans aucune action : supprimée');
select t.refuse($$delete from cibles where nom = 'Aretirer'$$, 'cible qui a bénéficié d''une action : pas supprimable');
update cibles set retiree_le = now() where nom = 'Aretirer';
select t.ok((select retiree_le is not null and retiree_par = mon_membre_id() from cibles where nom = 'Aretirer'), 'cible retirée (date et auteur notés)');
update cibles set retiree_le = null where nom = 'Aretirer';
select t.ok((select retiree_le is null and retiree_par is null from cibles where nom = 'Aretirer'), 'cible réintégrée');
select t.qui('coord@ap2a.sn');
select t.refuse($$update cibles set retiree_le = now() where nom = 'Diop'$$, 'coordinateur : ne retire pas une cible');
select t.refuse($$select supprimer_membre((t.m('membre@ap2a.sn')).id)$$, 'coordinateur : ne supprime pas un membre');
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into membres (prenom, nom, email) values ('Partant', 'Test', 'partant@ap2a.sn');
select set_config('request.jwt.claim.sub', '', false);
insert into auth.users (email) values ('partant@ap2a.sn');
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.refuse($$select supprimer_membre(mon_membre_id())$$, 'admin : ne supprime pas sa propre fiche');
select supprimer_membre((t.m('partant@ap2a.sn')).id);
reset role;
select t.ok(not exists (select 1 from membres where lower(email) = 'partant@ap2a.sn') and not exists (select 1 from auth.users where email = 'partant@ap2a.sn'), 'membre supprimé avec son compte de connexion');

-- ===== Adresses des membres =====
set role authenticated;
select t.qui('admin@ap2a.sn');
insert into membres_adresses (membre_id, adresse, zone_id) values ((t.m('membre@ap2a.sn')).id, 'Villa 123, près de la mosquée', (select id from zones where nom = 'Unité 17'));
select t.ok((select count(*) from membres_adresses) = 1, 'gestion des membres : saisit et lit une adresse');
select t.qui('membre@ap2a.sn');
select t.ok((select adresse from membres_adresses) = 'Villa 123, près de la mosquée', 'membre : lit sa propre adresse');
update membres_adresses set adresse = 'Villa 124' where membre_id = mon_membre_id();
select t.ok((select adresse from membres_adresses) = 'Villa 124', 'membre : corrige sa propre adresse');
select t.qui('coord@ap2a.sn');
select t.ok((select count(*) from membres_adresses) = 0, 'autre membre : ne voit pas les adresses');
select t.refuse($$insert into membres_adresses (membre_id, adresse) values ((t.m('bureau@ap2a.sn')).id, 'x')$$, 'autre membre : ne saisit pas l''adresse d''un autre');
reset role;
set role anon;
select t.refuse($$select * from membres_adresses$$, 'anonyme : pas d''adresses');
reset role;

-- ===== Profil des membres : études, compétences =====
set role authenticated;
select t.qui('membre@ap2a.sn');
select maj_mon_profil('licence', array[' Électricité ', 'électricité', 'Comptabilité', '']);
select t.ok((select niveau_etude = 'licence' and competences = array['Électricité', 'Comptabilité'] from membres where id = (t.m('membre@ap2a.sn')).id), 'chacun complète son niveau et ses compétences (nettoyées)');
select t.refuse($$select maj_mon_profil('ingenieur-spatial', null)$$, 'niveau d''études hors liste');
update membres_adresses set repere = 'près de la mosquée' where membre_id = mon_membre_id();
select t.ok((select repere from membres_adresses) = 'près de la mosquée', 'membre : ajoute un repère à son adresse');
select t.qui('coord@ap2a.sn');
select t.ok((select competences[1] from membres where id = (t.m('membre@ap2a.sn')).id) = 'Électricité', 'les compétences sont visibles des autres membres');
update membres set niveau_etude = 'master' where id = (t.m('membre@ap2a.sn')).id;
select t.ok((t.m('membre@ap2a.sn')).niveau_etude = 'licence', 'coordinateur : ne change pas le niveau d''un autre');
select t.qui('admin@ap2a.sn');
select t.ok((select count(*) from membres_adresses) = 1, 'qui gère les membres voit les adresses');
insert into membres_adresses (membre_id, adresse) values ((t.m('coord@ap2a.sn')).id, 'Thiès, Cité Lamy');
select t.ok((select zone_id is null and adresse like 'Thiès%' from membres_adresses a join membres m on m.id = a.membre_id where m.id = (t.m('coord@ap2a.sn')).id), 'adresse hors Parcelles (« autre »)');
reset role;

-- ===== Comptes protégés =====
select set_config('request.jwt.claim.sub', '', false);
update membres set protege = true where id = (t.m('bureau@ap2a.sn')).id;
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.refuse($$select supprimer_membre((t.m('bureau@ap2a.sn')).id)$$, 'compte protégé : pas supprimé');
select t.refuse($$update membres set actif = false where id = (t.m('bureau@ap2a.sn')).id$$, 'compte protégé : pas désactivé');
select t.refuse($$update membres set protege = false where id = (t.m('bureau@ap2a.sn')).id$$, 'protection : pas retirée depuis l''application');
select t.refuse($$update membres set protege = true where id = (t.m('membre@ap2a.sn')).id$$, 'protection : pas posée depuis l''application');
update membres set fonction = 'Secrétaire' where id = (t.m('bureau@ap2a.sn')).id;
select t.ok((t.m('bureau@ap2a.sn')).fonction = 'Secrétaire', 'compte protégé : sa fiche reste modifiable');
reset role;

-- ===== États de l'accès =====
select set_config('request.jwt.claim.sub', '', false);
update auth.users set invited_at = now(), raw_user_meta_data = '{"mdp_choisi": true}' where email = 'coord2@ap2a.sn';
update auth.users set invited_at = now(), encrypted_password = '$2a$10$hash' where email = 'bureau@ap2a.sn';
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.ok((select etat from etats_acces() e join membres m on m.id = e.membre_id where m.id = (t.m('coord2@ap2a.sn')).id) = 'invite', 'accès : invité, mot de passe pas encore choisi (la marque « mdp_choisi » posée par l''utilisateur ne compte pas)');
select t.ok((select etat from etats_acces() e join membres m on m.id = e.membre_id where m.id = (t.m('bureau@ap2a.sn')).id) = 'actif', 'accès : activé (mot de passe choisi)');
select t.ok((select etat from etats_acces() e where e.membre_id = (t.m('puissante@ap2a.sn')).id) = 'aucun', 'accès : pas encore invité');
select t.qui('coord@ap2a.sn');
select t.ok((select count(*) from etats_acces()) = 0, 'accès : réservé à qui gère les membres');
reset role;

-- ===== Audit de sécurité du 5 novembre 2026 : chaque faille corrigée =====
select set_config('request.jwt.claim.sub', '', false);
insert into membres (prenom, nom, email, role) values ('Admin', 'Deux', 'admin2@ap2a.sn', 'admin');
set role authenticated;
-- E1 : le bureau ne touche pas à la fiche d'un administrateur
select t.qui('bureau@ap2a.sn');
select t.refuse($$update membres set actif = false where id = (t.m('admin2@ap2a.sn')).id$$, 'E1 : le bureau ne désactive pas un administrateur');
select t.refuse($$update membres set email = 'pirate@evil.sn' where id = (t.m('admin@ap2a.sn')).id$$, 'E1 : le bureau ne change pas l''email d''un administrateur relié');
update membres set fonction = 'Chargé de mission' where id = (t.m('membre@ap2a.sn')).id;
select t.ok((t.m('membre@ap2a.sn')).fonction = 'Chargé de mission', 'E1 : le bureau modifie toujours la fiche d''un simple membre');
-- E2 : un administrateur désactivé garde ses droits dans les comparaisons
reset role;
select set_config('request.jwt.claim.sub', '', false);
update membres set actif = false where id = (t.m('admin2@ap2a.sn')).id;
insert into roles (nom, permissions) values ('Suppression', array['membres.gerer', 'membres.supprimer']);
update membres set role_id = (select id from roles where nom = 'Suppression') where id = (t.m('coord2@ap2a.sn')).id;
set role authenticated;
select t.qui('coord2@ap2a.sn');
select t.refuse($$select supprimer_membre((t.m('admin2@ap2a.sn')).id)$$, 'E2 : pas de suppression d''un administrateur désactivé');
reset role;
select set_config('request.jwt.claim.sub', '', false);
update membres set role_id = (select id from roles where code = 'coordinateur') where id = (t.m('coord2@ap2a.sn')).id;
-- E6 : un compte créé hors invitation n'est jamais relié à une fiche
insert into membres (prenom, nom, email) values ('Fiche', 'Libre', 'libre@ap2a.sn'), ('Fiche', 'Piegee', 'piege@ap2a.sn');
insert into auth.users (email, invited_at) values ('libre@ap2a.sn', null);
insert into auth.users (email, invited_at, encrypted_password) values ('piege@ap2a.sn', now(), '$2a$10$attaquant');
select t.ok((t.m('libre@ap2a.sn')).user_id is null, 'E6 : inscription libre : compte non relié à la fiche');
select t.ok((t.m('piege@ap2a.sn')).user_id is null, 'E6 : compte qui avait déjà un mot de passe : non relié');
-- E4 : le compte relié à un accès partenaire ne se change pas
set role authenticated;
select t.qui('bureau@ap2a.sn');
select t.refuse($$update acces_partenaires set user_id = (select user_id from acces_partenaires where nom = 'Kane') where nom = 'Sarr'$$, 'E4 : pas de changement du compte relié à un accès partenaire');
insert into acces_partenaires (partenaire_id, type, nom, email) values ((select id from partenaires where sigle = '3FPT'), 'formateur', 'Nouveau', 'nouveau@3fpt.sn');
select t.ok((select user_id is null from acces_partenaires where nom = 'Nouveau'), 'E4 : un nouvel accès n''est relié à aucun compte existant');
select t.refuse($$insert into acces_partenaires (partenaire_id, type, nom, email) values ((select id from partenaires limit 1), 'formateur', 'X', '221771234567@tel.ap2a.invalid')$$, 'adresse interne des comptes par téléphone : refusée');
select t.refuse($$insert into membres (prenom, nom, email) values ('X', 'Y', 'nouveau@3fpt.sn')$$, 'email déjà celui d''un accès partenaire : refusé');
select t.refuse($$insert into membres (prenom, nom, email) values ('X', 'Y', 'MEMBRE@ap2a.sn')$$, 'email déjà celui d''un membre (majuscules comprises) : refusé');
-- M1 : annuaire
select t.qui('membre@ap2a.sn');
select t.refuse($$select email from membres$$, 'M1 : un membre ne lit pas les emails des autres');
select t.refuse($$select telephone from membres$$, 'M1 : un membre ne lit pas les téléphones des autres');
select t.ok((select count(*) from (select prenom, nom, fonction from membres) x) >= 5, 'M1 : un membre voit toujours les noms et fonctions');
select t.ok(ma_fiche() ->> 'email' = 'membre@ap2a.sn' and ma_fiche() -> 'role_info' ->> 'code' is not null, 'M1 : chacun lit sa propre fiche complète');
select t.refuse($$select membres_complets()$$, 'M1 : liste complète réservée à qui gère les membres');
select t.qui('admin@ap2a.sn');
select t.ok(jsonb_array_length(membres_complets()) >= 5 and membres_complets() -> 0 ? 'email', 'M1 : qui gère les membres a la liste complète');
-- M2 : jetons des cartes
select t.qui('membre@ap2a.sn');
select t.refuse($$select jeton from cartes$$, 'M2 : un membre ne lit pas les jetons des cartes');
select t.ok((select count(*) from cartes where jeton_hash is not null) > 0, 'M2 : seule l''empreinte des jetons est lisible');
select t.ok((select count(*) from jetons_cartes(array(select id from cartes where membre_id is not null))) <= 1, 'M2 : un membre n''obtient que le jeton de sa propre carte');
select t.qui('admin@ap2a.sn');
select t.ok((select count(*) from jetons_cartes(array(select id from cartes where membre_id is not null))) = (select count(*) from cartes where membre_id is not null) and (select count(*) from cartes where membre_id is not null) > 0, 'M2 : qui gère les membres obtient les jetons pour imprimer les cartes');
-- M3 : une action de santé avec consultations ne se supprime pas
select t.qui('coord@ap2a.sn');
insert into actions (type_id, titre, date_debut, responsable_id) values ((select id from types_action where code = 'sante'), 'Dépistage à annuler', current_date, mon_membre_id());
insert into beneficiaires (action_id, cible_id) values ((select id from actions where titre = 'Dépistage à annuler'), (select id from cibles where nom = 'Diop'));
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into consultations (beneficiaire_id, statut) select b.id, 'vu' from beneficiaires b join actions a on a.id = b.action_id where a.titre = 'Dépistage à annuler';
set role authenticated;
select t.qui('coord@ap2a.sn');
select t.refuse($$select supprimer_action((select id from actions where titre = 'Dépistage à annuler'))$$, 'M3 : action avec consultations : pas supprimable');
insert into actions (type_id, titre, date_debut, responsable_id) values ((select id from types_action where code = 'formation'), 'Projet sans suite', current_date, mon_membre_id());
insert into beneficiaires (action_id, cible_id) values ((select id from actions where titre = 'Projet sans suite'), (select id from cibles where nom = 'Diop'));
update actions set statut = 'annulee' where titre = 'Projet sans suite';
select supprimer_action((select id from actions where titre = 'Projet sans suite'));
select t.qui('admin@ap2a.sn');
select t.ok(exists (select 1 from journal where table_nom = 'actions' and operation = 'DELETE' and libelle = 'Projet sans suite')
  and exists (select 1 from journal where table_nom = 'beneficiaires' and operation = 'DELETE'), 'M3 : la suppression d''une action et de sa liste est journalisée');
-- M4 : relier un événement à une action qu'on ne gère pas
select t.qui('coord2@ap2a.sn');
insert into evenements (titre, date) values ('Réunion test M4', current_date + 3);
select t.refuse($$insert into evenement_actions values ((select id from evenements where titre = 'Réunion test M4'), (select id from actions where titre = 'Dépistage à annuler'))$$, 'M4 : pas de lien vers une action qu''on ne gère pas');
-- Auteur non modifiable (L7)
select t.qui('coord@ap2a.sn');
update actions set cree_par = (t.m('admin@ap2a.sn')).id where titre = 'Dépistage à annuler';
select t.ok((select cree_par from actions where titre = 'Dépistage à annuler') = (t.m('coord@ap2a.sn')).id, 'L7 : l''auteur d''une action ne change pas');
-- M6 : journal des rôles et des accès, avec le nom de l'auteur
select t.qui('admin@ap2a.sn');
update roles set description = 'Audit' where nom = 'Médecin référent';
select t.ok(exists (select 1 from journal where table_nom = 'roles' and auteur_nom like 'Fatou Kiné%'), 'M6 : changement de rôle journalisé, avec le nom de l''auteur');
select t.ok(exists (select 1 from journal where table_nom = 'acces_partenaires' and operation = 'INSERT'), 'M6 : création d''un accès partenaire journalisée');
select t.ok(exists (select 1 from journal where table_nom = 'consultations'), 'M6 : consultations journalisées (sans le détail médical)');
-- L6 : pas de nom pour une carte étrangère à l'action
select t.ok(not has_function_privilege('authenticated', 'public.garder_membre_protege()', 'execute'), 'fonctions de déclencheur : pas appelables directement');
select t.ok(not has_function_privilege('authenticated', 'public.rappels_dus(timestamp without time zone)', 'execute') and not has_function_privilege('authenticated', 'public.responsable_action(uuid)', 'execute'), 'fonctions internes : pas appelables depuis l''application');
select t.ok(not has_function_privilege('anon', 'public.date_longue(date)', 'execute') and has_function_privilege('anon', 'public.verifier_carte(text)', 'execute'), 'anonyme : seulement les fonctions publiques prévues');
reset role;

-- ===== Double authentification =====
set role authenticated;
select t.qui('admin@ap2a.sn', 'aal1');
select t.ok(not a_permission('membres.gerer') and not double_auth_ok(), 'double authentification : administrateur sans code validé, aucun droit');
select t.refuse($$select membres_complets()$$, 'double authentification : pas de liste complète sans code');
select t.ok(cardinality(mes_permissions()) = 0, 'double authentification : aucun droit dans les comparaisons sans code');
select t.qui('admin@ap2a.sn', 'aal2');
select t.ok(a_permission('membres.gerer') and double_auth_ok(), 'double authentification : avec le code, tous ses droits');
select t.qui('coord@ap2a.sn', 'aal1');
select t.ok(a_permission('actions.creer'), 'double authentification : rôle qui ne l''exige pas, droits sans code');
select t.qui('admin@ap2a.sn');
select t.refuse($$update roles set mfa_obligatoire = false where code = 'admin'$$, 'double authentification : jamais retirée à l''administrateur');
reset role;

-- ===== Localités, annonces, événements sur plusieurs dates =====
insert into membres_adresses (membre_id, zone_id) values ((t.m('membre@ap2a.sn')).id, (select id from zones where nom = 'Unité 17'))
  on conflict (membre_id) do update set zone_id = excluded.zone_id, adresse = null;
insert into membres_adresses (membre_id, zone_id, adresse) values ((t.m('coord2@ap2a.sn')).id, (select id from zones where niveau = 'commune' and nom = 'Grand Yoff'), 'Cité Millionnaire')
  on conflict (membre_id) do update set zone_id = excluded.zone_id, adresse = excluded.adresse;
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.ok((select localite = 'Unité 17' and tri = '1-017' from localites_membres() where membre_id = (t.m('membre@ap2a.sn')).id),
  'localité : unité des Parcelles, triée par numéro');
select t.ok((select localite = 'Grand Yoff' and tri like '2-%' and adresse = 'Cité Millionnaire' from localites_membres() where membre_id = (t.m('coord2@ap2a.sn')).id),
  'localité : adresse « Autre » rattachée à une commune');
select t.qui('coord@ap2a.sn');
select t.refuse($$select * from localites_membres()$$, 'localités : réservées à qui gère les membres');
select t.ok((select count(*) from membres_pour_annonce(p_action := (select id from actions where responsable_id = (t.m('coord@ap2a.sn')).id limit 1))) > 0,
  'annonce : le responsable de l''action voit les membres à informer');
select t.ok(not exists (select 1 from membres_pour_annonce(p_action := (select id from actions where responsable_id = (t.m('coord@ap2a.sn')).id limit 1)) where adresse is not null),
  'annonce : le responsable ne voit pas les adresses détaillées');
select t.ok((select localite from membres_pour_annonce(p_action := (select id from actions where responsable_id = (t.m('coord@ap2a.sn')).id limit 1)) where membre_id = (t.m('membre@ap2a.sn')).id) = 'Unité 17',
  'annonce : la localité (unité) est visible pour trier');
select t.qui('membre@ap2a.sn');
select t.refuse($$select * from membres_pour_annonce(p_action := (select id from actions limit 1))$$, 'annonce : un simple membre n''informe pas les autres');
select regler_annonces(false);
select t.qui('admin@ap2a.sn');
select t.ok((select not annonces from membres_pour_annonce(p_action := (select id from actions limit 1)) where membre_id = (t.m('membre@ap2a.sn')).id),
  'annonce : un membre peut refuser les annonces');
select t.ok((select adresse from membres_pour_annonce(p_action := (select id from actions limit 1)) where membre_id = (t.m('coord2@ap2a.sn')).id) = 'Cité Millionnaire',
  'annonce : qui gère les membres voit l''adresse');

-- Événement sur plusieurs dates
select t.qui('coord@ap2a.sn');
insert into evenements (titre, date, heure_debut, lieu) values ('Campagne de salubrité', current_date + 3, '09:00', 'Unité 17');
select t.ok((select count(*) = 1 and min(date) = current_date + 3 and min(heure_debut) = '09:00' from evenement_dates
  where evenement_id = (select id from evenements where titre = 'Campagne de salubrité')), 'événement : sa première date est créée');
insert into evenement_dates (evenement_id, date) select id, current_date + 1 from evenements where titre = 'Campagne de salubrité';
insert into evenement_dates (evenement_id, date) select id, current_date + 33 from evenements where titre = 'Campagne de salubrité';
select t.ok((select date = current_date + 1 and date_fin = current_date + 33 from evenements where titre = 'Campagne de salubrité'),
  'événement : première et dernière date tenues à jour');
select t.ok(pointer_evenement((select id from evenements where titre = 'Campagne de salubrité'), :'j_coord',
  (select id from evenement_dates where date = current_date + 1 and evenement_id = (select id from evenements where titre = 'Campagne de salubrité'))) ->> 'statut' = 'ok',
  'événement : pointage sur une date');
select t.ok(pointer_evenement((select id from evenements where titre = 'Campagne de salubrité'), :'j_coord',
  (select id from evenement_dates where date = current_date + 3 and evenement_id = (select id from evenements where titre = 'Campagne de salubrité'))) ->> 'statut' = 'ok',
  'événement : la même personne pointée à une autre date');
select t.ok((select count(*) from evenement_presences where evenement_id = (select id from evenements where titre = 'Campagne de salubrité')) = 2,
  'événement : une liste de présence par date');
insert into evenements (titre, date) values ('Réunion unique', current_date + 5);
select t.refuse($$delete from evenement_dates where evenement_id = (select id from evenements where titre = 'Réunion unique')$$,
  'événement : garde toujours au moins une date');
delete from evenement_dates where date = current_date + 33 and evenement_id = (select id from evenements where titre = 'Campagne de salubrité');
select t.ok((select date_fin from evenements where titre = 'Campagne de salubrité') = current_date + 3, 'événement : retirer une date met à jour la dernière date');
reset role;
insert into evenement_actions select e.id, a.id from evenements e, actions a where e.titre = 'Campagne de salubrité' and a.titre = 'Couture 2026';
select t.ok(exists (select 1 from calcul_rappels_cibles(current_date) r join evenement_dates d on d.id = r.objet_id
  where r.objet = 'evenement' and d.date = current_date + 1 and r.titre = 'Campagne de salubrité'),
  'événement : rappel aux bénéficiaires la veille d''une date intermédiaire');

-- Présence des bénéficiaires à un événement relié à une action
select jeton as j_benef from cartes where cible_id = (select id from cibles where nom = 'Diop' limit 1) and revoquee_le is null \gset
set role authenticated;
select t.qui('coord@ap2a.sn');
select t.ok((select count(*) from beneficiaires_evenement((select id from evenements where titre = 'Campagne de salubrité'))) >= 2,
  'événement : les participants des actions reliées sont les bénéficiaires invités');
select t.ok(pointer_evenement((select id from evenements where titre = 'Campagne de salubrité'), :'j_benef',
  (select id from evenement_dates where date = current_date + 1 and evenement_id = (select id from evenements where titre = 'Campagne de salubrité'))) ->> 'statut' = 'ok',
  'événement : un bénéficiaire invité est pointé par sa carte');
select t.ok(pointer_evenement((select id from evenements where titre = 'Campagne de salubrité'), :'j_benef',
  (select id from evenement_dates where date = current_date + 1 and evenement_id = (select id from evenements where titre = 'Campagne de salubrité'))) ->> 'statut' = 'deja',
  'événement : bénéficiaire déjà pointé à cette date');
insert into evenement_presences_cibles (evenement_id, date_id, cible_id)
select e.id, d.id, c.id from evenements e join evenement_dates d on d.evenement_id = e.id and d.date = current_date + 3, cibles c
where e.titre = 'Campagne de salubrité' and c.nom = 'Ndiaye' limit 1;
select t.ok((select count(*) from evenement_presences_cibles where evenement_id = (select id from evenements where titre = 'Campagne de salubrité')) = 2,
  'événement : bénéficiaires pointés à la main, une liste par date');
select t.ok((select pointe_par from evenement_presences_cibles where mode = 'manuel' limit 1) = mon_membre_id(), 'événement : l''auteur du pointage est noté');
select t.ok(pointer_evenement((select id from evenements where titre = 'Réunion unique'), :'j_diop') ->> 'statut' = 'carte_beneficiaire',
  'événement sans bénéficiaires invités : carte de bénéficiaire refusée');
select t.qui('membre@ap2a.sn');
select t.refuse($$select * from beneficiaires_evenement((select id from evenements where titre = 'Campagne de salubrité'))$$,
  'événement : qui ne gère pas l''événement n''obtient pas la liste des bénéficiaires invités');
reset role;

-- ===== Relecture critique : journal, conflits hors connexion, rappels =====
-- Journal : valeurs sensibles en empreinte HMAC, vérifiables par qui voit l'historique
update membres set telephone = '77 111 22 33' where email = 'membre@ap2a.sn';
set role authenticated;
select t.qui('admin@ap2a.sn');
select t.ok((select details->'telephone'->>1 from journal where table_nom = 'membres' and details ? 'telephone' order by id desc limit 1) like 'hmac:%',
  'journal : le nouveau téléphone n''est pas écrit en clair');
select t.ok(not exists (select 1 from journal where details::text like '%771112233%' or details::text like '%77 111 22 33%'),
  'journal : le numéro n''apparaît nulle part en clair');
select t.ok((select details->'telephone'->>1 from journal where table_nom = 'membres' and details ? 'telephone' order by id desc limit 1)
  = empreinte_journal('telephone', '+221 77 111 22 33'), 'journal : l''enquêteur retrouve un numéro donné (même mise en forme)');
select t.ok(empreinte_journal('telephone', '77 111 22 34') <> empreinte_journal('telephone', '77 111 22 33'), 'journal : deux numéros, deux empreintes');
select t.qui('coord@ap2a.sn');
select t.refuse($$select empreinte_journal('telephone', '771112233')$$, 'journal : recherche d''empreinte réservée à qui voit l''historique');
reset role;
select t.ok(not has_function_privilege('authenticated', 'public.empreinte_valeur(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.cle_journal()', 'execute'), 'journal : clé et calcul brut inaccessibles');

-- Suivis : une modification préparée sur une version dépassée est refusée
do $$
declare v_id uuid; v int;
begin
  select id, version into v_id, v from suivis order by echeance_mois limit 1;
  update suivis set commentaire = 'Saisie au bureau', version = v where id = v_id;
  if (select version from suivis where id = v_id) <> v + 1 then raise exception 'ÉCHEC : version non incrémentée'; end if;
  begin
    update suivis set commentaire = 'Saisie hors connexion', version = v where id = v_id;
    raise exception 'ÉCHEC (aurait dû être refusé) : suivi sur version dépassée';
  exception when serialization_failure then
    raise notice 'ok - refusé : suivi modifié entre-temps, la saisie sur l''ancienne version ne l''écrase pas';
  end;
  if (select commentaire from suivis where id = v_id) <> 'Saisie au bureau' then raise exception 'ÉCHEC : saisie écrasée'; end if;
  update suivis set activite = 'Mise à jour sans version' where id = v_id;
  raise notice 'ok - suivi : une modification sans version (serveur, anciennes versions) reste possible';
end $$;

-- Présences : l'observation la plus récente l'emporte
do $$
declare s uuid; b uuid;
begin
  perform set_config('ap2a.purge_demo', 'on', true);
  select p.seance_id, p.beneficiaire_id into s, b from presences p limit 1;
  if s is null then
    select se.id, be.id into s, b from seances se join beneficiaires be on be.action_id = se.action_id limit 1;
  end if;
  insert into presences (seance_id, beneficiaire_id, present, pointe_le) values (s, b, true, now() - interval '1 hour')
    on conflict (seance_id, beneficiaire_id) do update set present = excluded.present, pointe_le = excluded.pointe_le;
  insert into presences (seance_id, beneficiaire_id, present, pointe_le) values (s, b, false, now() - interval '3 hours')
    on conflict (seance_id, beneficiaire_id) do update set present = excluded.present, pointe_le = excluded.pointe_le;
  if not (select present from presences where seance_id = s and beneficiaire_id = b) then
    raise exception 'ÉCHEC : un pointage plus ancien a écrasé le plus récent';
  end if;
  raise notice 'ok - présences : un pointage plus ancien, arrivé plus tard, n''écrase pas le plus récent';
  insert into presences (seance_id, beneficiaire_id, present, pointe_le) values (s, b, false, now() + interval '2 days')
    on conflict (seance_id, beneficiaire_id) do update set present = excluded.present, pointe_le = excluded.pointe_le;
  if (select present or pointe_le > now() from presences where seance_id = s and beneficiaire_id = b) then
    raise exception 'ÉCHEC : pointage plus récent refusé ou heure future acceptée';
  end if;
  raise notice 'ok - présences : un pointage plus récent l''emporte ; heure du téléphone jamais dans le futur';
  perform set_config('ap2a.purge_demo', '', true);
end $$;

-- Rappels planifiés : réponse vérifiée, nouvel essai, échec visible (pg_net imité)
create schema net;
create table net._http_response (id bigint primary key, status_code int, content text, timed_out boolean, error_msg text);
create sequence net.req;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
  timeout_milliseconds int default 5000) returns bigint language sql as $$ select nextval('net.req') $$;
create schema vault;
create view vault.decrypted_secrets as select 'rappels_cle'::text as name, 'cle-de-test'::text as decrypted_secret;
insert into rappels_lancements (type, jour, requete_id) values ('hebdo', '2026-01-05', 900), ('seances', '2026-01-05', 901), ('sms', '2026-01-05', 902);
update rappels_lancements set essais = 3 where type = 'sms' and jour = '2026-01-05';
insert into net._http_response values (900, 500, 'Erreur', false, null), (901, 200, '{"envoyes":4,"echecs":1}', false, null), (902, null, null, true, null);
select verifier_rappels_lances();
select t.ok((select essais = 2 and statut = 'lance' and requete_id <> 900 from rappels_lancements where type = 'hebdo' and jour = '2026-01-05'),
  'rappels : réponse 500, nouvel essai lancé');
select t.ok((select essais = 2 and statut = 'lance' and erreur like '1 envoi%' from rappels_lancements where type = 'seances' and jour = '2026-01-05'),
  'rappels : envoi partiel, nouvel essai pour les seuls destinataires manqués');
select t.ok((select statut = 'echec' and erreur = 'délai dépassé' from rappels_lancements where type = 'sms' and jour = '2026-01-05'),
  'rappels : après 3 essais, échec visible avec sa cause');
insert into net._http_response select requete_id, 200, '{"envoyes":5,"echecs":0}', false, null from rappels_lancements where type = 'hebdo' and jour = '2026-01-05';
select verifier_rappels_lances();
select t.ok((select statut = 'reussi' from rappels_lancements where type = 'hebdo' and jour = '2026-01-05'), 'rappels : réponse 200 sans échec, lancement réussi');
drop schema net cascade;
drop schema vault cascade;

-- ===== Contrôle d'accès (événements à accréditation, badges KIIRAAY) =====
insert into auth.users (email) values ('ctrl-ab12@controle.ap2a.invalid');
insert into acc_controleurs (user_id, identifiant, nom) select id, 'CTRL-AB12', 'Porte A' from auth.users where email = 'ctrl-ab12@controle.ap2a.invalid';
create function t.badge(num text) returns text language sql security definer as $$ select jeton from public.acc_badges where numero = num $$;
grant execute on function t.badge(text) to authenticated;
set role authenticated;
select t.qui('admin@ap2a.sn');
insert into acc_evenements (nom, lieu) values ('Meeting KIIRAAY', 'Stade');
insert into acc_dates (evenement_id, date) select id, (now() at time zone 'Africa/Dakar')::date from acc_evenements where nom = 'Meeting KIIRAAY';
insert into acc_zones (evenement_id, nom) select id, z from acc_evenements, unnest(array['Tribune d''honneur', 'Coulisses']) z where nom = 'Meeting KIIRAAY';
insert into acc_categories (evenement_id, libelle, prefixe, modele) select id, 'VIP', 'VP', 'vip' from acc_evenements where nom = 'Meeting KIIRAAY';
insert into acc_categories (evenement_id, libelle, prefixe, modele) select id, 'Organisation', 'OR', 'organisation' from acc_evenements where nom = 'Meeting KIIRAAY';
insert into acc_categorie_zones (categorie_id, zone_id, evenement_id)
  select c.id, z.id, c.evenement_id from acc_categories c join acc_zones z on z.evenement_id = c.evenement_id and z.nom = 'Tribune d''honneur' where c.prefixe = 'VP';
insert into acc_postes (evenement_id, nom) select id, 'Entrée principale' from acc_evenements where nom = 'Meeting KIIRAAY';
insert into acc_postes (evenement_id, nom, zone_id) select e.id, 'Porte tribune', z.id from acc_evenements e join acc_zones z on z.evenement_id = e.id and z.nom = 'Tribune d''honneur' where e.nom = 'Meeting KIIRAAY';
insert into acc_categories (evenement_id, libelle, prefixe, modele, numero_depart) select id, 'Presse', 'PR', 'presse', 1 from acc_evenements where nom = 'Meeting KIIRAAY';
select t.refuse($$insert into acc_categories (evenement_id, libelle, prefixe, modele) select id, 'Faux', 'FX', 'inconnu' from acc_evenements$$, 'accès : modèle de badge inconnu refusé');
select t.ok(acc_generer_badges((select id from acc_categories where prefixe = 'VP'), 3) = 3 and acc_generer_badges((select id from acc_categories where prefixe = 'OR'), 2) = 2, 'accès : badges générés en série');
select t.ok((select string_agg(numero, ',' order by rang) from acc_badges b join acc_categories c on c.id = b.categorie_id where c.prefixe = 'VP') = 'VP101,VP102,VP103', 'accès : numéros VP101, VP102, VP103');
select acc_generer_badges((select id from acc_categories where prefixe = 'VP'), 1);
select acc_generer_badges((select id from acc_categories where prefixe = 'PR'), 2);
select t.ok((select string_agg(numero, ',' order by rang) from acc_badges b join acc_categories c on c.id = b.categorie_id where c.prefixe = 'PR') = 'PR1,PR2'
  and (select count(*) from acc_badges b join acc_categories c on c.id = b.categorie_id where c.prefixe = 'VP') = 4, 'accès : catégorie Presse ajoutée après coup, les badges existants ne bougent pas');
select acc_supprimer_badges((select id from acc_categories where prefixe = 'PR'));
select t.ok(exists (select 1 from acc_badges where numero = 'VP104') and (select count(distinct jeton) from acc_badges) = 6, 'accès : badges ajoutés à la suite, codes tous différents');
select t.ok((select bool_and(jeton ~ '^AC1[0-9A-F]{32}$') from acc_badges), 'accès : code secret aléatoire, sans le numéro');
select t.refuse($$update acc_categories set prefixe = 'VX' where prefixe = 'VP'$$, 'accès : préfixe figé une fois les badges créés');
select t.refuse($$update acc_badges set numero = 'VP999' where numero = 'VP101'$$, 'accès : le numéro d''un badge ne change pas');
select t.refuse($$insert into acc_badges (evenement_id, categorie_id, rang, numero) select evenement_id, id, 99, 'VP999' from acc_categories where prefixe = 'VP'$$, 'accès : pas de badge créé hors de la génération');
select t.ok((acc_importer_noms((select id from acc_evenements where nom = 'Meeting KIIRAAY'),
  '[{"numero":"vp 101","prenom":"Awa","nom":"Diop","place":"A12"},{"numero":"VP999","prenom":"X"},{"numero":"VP101","prenom":"Doublon"}]'::jsonb)) =
  '{"mis_a_jour":1,"inconnus":["VP999"],"doublons":["VP101"]}'::jsonb, 'accès : import des noms (numéro normalisé, inconnus et doublons signalés)');
select acc_importer_noms((select id from acc_evenements where nom = 'Meeting KIIRAAY'), '[{"numero":"VP101","nom":"Diop"}]'::jsonb);
select t.ok((select prenom = 'Awa' and place = 'A12' from acc_badges where numero = 'VP101'), 'accès : une colonne absente du tableau n''efface rien');
update acc_badges set revoque_le = now() where numero = 'VP103';

select t.qui('bureau@ap2a.sn');
select t.ok((select count(*) from acc_evenements) = 0 and (select count(*) from acc_badges) = 0, 'accès : le bureau sans ce droit ne voit rien du module');
select t.refuse($$select acc_scanner((select id from acc_postes limit 1), 'X', 'entree')$$, 'accès : scan refusé sans le droit');
select t.refuse($$select acc_contexte_scan()$$, 'accès : liste des postes refusée sans le droit');
select t.ok(not (acc_moi()->>'peut_scanner')::boolean, 'accès : le bureau ne peut pas scanner');

select t.qui('ctrl-ab12@controle.ap2a.invalid');
select t.ok((acc_moi()->>'controleur')::boolean and (acc_moi()->>'nom') = 'Porte A', 'accès : compte contrôleur reconnu');
select t.ok((select count(*) from membres) = 0 and (select count(*) from cibles) = 0 and (select count(*) from evenements) = 0, 'accès : le contrôleur ne voit rien de l''AP2A');
select t.ok((select count(*) from acc_badges) = 0 and (select count(*) from acc_passages) = 0, 'accès : le contrôleur ne lit pas les badges');
select t.refuse($$select acc_generer_badges((select id from acc_categories limit 1), 5)$$, 'accès : le contrôleur ne génère pas de badges');
select t.ok(jsonb_array_length(acc_contexte_scan()->0->'postes') = 2, 'accès : le contrôleur voit les postes de l''événement');
do $$
declare p_gen uuid; p_trib uuid; r jsonb;
begin
  select (x->>'id')::uuid into p_gen from jsonb_array_elements(acc_contexte_scan()->0->'postes') x where x->>'nom' = 'Entrée principale';
  select (x->>'id')::uuid into p_trib from jsonb_array_elements(acc_contexte_scan()->0->'postes') x where x->>'nom' = 'Porte tribune';
  r := acc_scanner(p_gen, lower(t.badge('VP101')), 'entree');
  if r->>'statut' <> 'ok' or r->>'prenom' <> 'Awa' or r->>'place' <> 'A12' or r->'zones' <> '["Tribune d''honneur"]' then raise exception 'ÉCHEC : scan VIP %', r; end if;
  r := acc_scanner(p_trib, t.badge('VP101'), 'entree');
  if r->>'statut' <> 'ok' or r->'dernier'->>'poste' <> 'Entrée principale' then raise exception 'ÉCHEC : VIP en tribune %', r; end if;
  r := acc_scanner(p_trib, t.badge('OR101'), 'entree');
  if r->>'statut' <> 'zone_refusee' or r->>'prenom' is not null then raise exception 'ÉCHEC : zone refusée %', r; end if;
  r := acc_scanner(p_gen, t.badge('VP103'), 'entree');
  if r->>'statut' <> 'revoque' then raise exception 'ÉCHEC : badge annulé %', r; end if;
  r := acc_scanner(p_gen, 'https://exemple.com/x', 'entree');
  if r <> '{"statut":"inconnu"}'::jsonb then raise exception 'ÉCHEC : code inconnu %', r; end if;
  r := acc_scanner(p_gen, t.badge('VP101'), 'sortie');
  if r->>'statut' <> 'ok' or r->>'sens' <> 'sortie' then raise exception 'ÉCHEC : sortie %', r; end if;
  raise notice 'ok - accès : scan autorisé, zone refusée, badge annulé, code inconnu, sortie et retour';
end $$;
reset role;
update acc_dates set date = date - 3;
set role authenticated;
select t.qui('ctrl-ab12@controle.ap2a.invalid');
select t.ok((acc_scanner((select (x->>'id')::uuid from jsonb_array_elements(acc_contexte_scan()->0->'postes') x where x->>'nom' = 'Entrée principale'),
  t.badge('VP102'), 'entree'))->>'statut' = 'hors_date', 'accès : badge refusé un jour sans l''événement');
reset role;
update acc_controleurs set actif = false;
set role authenticated;
select t.qui('ctrl-ab12@controle.ap2a.invalid');
select t.refuse($$select acc_scanner((select id from acc_postes limit 1), 'X', 'entree')$$, 'accès : contrôleur désactivé, scan refusé');
select t.qui('admin@ap2a.sn');
select t.ok((select count(*) from acc_passages) = 7 and (select count(*) from acc_passages where resultat = 'ok') = 3, 'accès : chaque scan est inscrit');
select t.ok(exists (select 1 from journal where table_nom = 'acc_badges' and operation = 'UPDATE'), 'accès : noms et annulations dans l''historique');
reset role;

-- Contrôle d'accès : suppressions (phase de test)
set role authenticated;
select t.qui('bureau@ap2a.sn');
select t.refuse($$select acc_supprimer_evenement((select id from acc_evenements limit 1))$$, 'accès : suppression d''événement refusée sans le droit');
select t.refuse($$select acc_supprimer_controleur((select id from acc_controleurs limit 1))$$, 'accès : suppression de contrôleur refusée sans le droit');
select t.qui('admin@ap2a.sn');
select t.ok(acc_supprimer_badges((select id from acc_categories where prefixe = 'OR')) = 2, 'accès : badges d''une catégorie supprimés');
select acc_generer_badges((select id from acc_categories where prefixe = 'OR'), 1);
select t.ok(exists (select 1 from acc_badges where numero = 'OR101'), 'accès : la numérotation repart du premier numéro');
select acc_supprimer_controleur((select id from acc_controleurs where identifiant = 'CTRL-AB12'));
select t.ok(not exists (select 1 from acc_controleurs) and not exists (select 1 from auth.users where email like 'ctrl-ab12@%'), 'accès : contrôleur supprimé avec son compte de connexion');
select acc_supprimer_evenement((select id from acc_evenements where nom = 'Meeting KIIRAAY'));
select t.ok((select count(*) from acc_evenements) + (select count(*) from acc_badges) + (select count(*) from acc_passages) + (select count(*) from acc_categories) = 0, 'accès : événement supprimé avec badges, catégories et passages');
reset role;
\echo 'Tous les tests sont passés.'
