-- Le module de contrôle d'accès s'appelle « KIIRAAY » dans l'application.
update public.permissions set groupe = 'KIIRAAY' where code in ('acces.gerer', 'acces.scanner');
