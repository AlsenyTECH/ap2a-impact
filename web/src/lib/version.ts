// Après une mise à jour, une page restée ouverte demande des fichiers de l'ancienne version, qui
// n'existent plus (« Importing a module script failed »). On recharge alors la page, une seule fois
// par minute pour ne pas boucler si le réseau est simplement coupé.
export function rechargerSiVersionPerimee() {
  if (!navigator.onLine) return false
  try {
    const dernier = Number(sessionStorage.getItem('ap2a-rechargement') ?? 0)
    if (Date.now() - dernier < 60_000) return false
    sessionStorage.setItem('ap2a-rechargement', String(Date.now()))
  } catch { /* stockage indisponible : on recharge quand même */ }
  window.location.reload()
  return true
}

/** L'erreur vient-elle d'un fichier de l'application introuvable (ancienne version) ? */
export const estErreurDeChargement = (e: unknown) =>
  /module script|dynamically imported module|Failed to fetch dynamically|error loading dynamically/i.test(e instanceof Error ? e.message : String(e))
