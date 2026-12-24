import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ActivationDoubleAuth, CodeDoubleAuth } from '@/components/DoubleAuth'
import { Layout } from '@/components/Layout'
import { Chargement } from '@/components/champs'
import { useAuth } from '@/lib/auth'
import { identifiantLisible } from '@/lib/identifiant'
import { configurationManquante, lienAChoisirMotDePasse } from '@/lib/supabase'
import { Activer, Connexion, NouveauMotDePasse, SansFiche, Verrou } from '@/pages/Connexion'
import { Accueil } from '@/pages/Accueil'
import { Cibles } from '@/pages/Cibles'
import { CibleDetail } from '@/pages/CibleDetail'
import { Actions } from '@/pages/Actions'
import { ActionDetail } from '@/pages/ActionDetail'
import { Membres } from '@/pages/Membres'
import { Partenaires } from '@/pages/Partenaires'
import { Suivis } from '@/pages/Suivis'
import { Impact } from '@/pages/Impact'
import { Categories } from '@/pages/Categories'
import { RapportAction } from '@/pages/RapportAction'
import { RapportAnnuel } from '@/pages/RapportAnnuel'
import { Verification } from '@/pages/Verification'
import { PortailPartenaire, usePortail } from '@/pages/Portail'
import { Acces } from '@/pages/Acces'
import { AccesEvenement } from '@/pages/AccesEvenement'
import { AccesScan } from '@/pages/AccesScan'
import { useMoiAcces } from '@/lib/acces'
import { Cartes } from '@/pages/Cartes'
import { Evenements } from '@/pages/Evenements'
import { EvenementDetail } from '@/pages/EvenementDetail'
import { Vitrine } from '@/pages/Vitrine'
import { MediasVitrine } from '@/pages/MediasVitrine'
import { ReglagesRappels } from '@/pages/ReglagesRappels'
import { RappelsAEnvoyer } from '@/pages/RappelsAEnvoyer'
import { Kits } from '@/pages/Kits'
import { BonRemise } from '@/pages/BonRemise'
import { Roles } from '@/pages/Roles'
import { Journal } from '@/pages/Journal'

export function App() {
  const { session, membre, chargement, deconnecter, verrouille, deverrouiller, aal, rechargerAal } = useAuth()
  const { pathname } = useLocation()
  const qc = useQueryClient()

  if (configurationManquante) {
    return <p className="p-6 text-sm">Configuration manquante : VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (voir web/.env.example).</p>
  }
  // Lien envoyé par l'application (email, SMS, WhatsApp) : il ouvre la session, puis le choix du mot de passe.
  if (pathname === '/activer') return <Activer />
  // Arrivée par un lien d'invitation ou de mot de passe oublié : choisir son mot de passe d'abord.
  // Sans ce lien, la page n'est pas accessible : une session ouverte (téléphone laissé sans
  // surveillance) ne change pas le mot de passe sans connaître l'ancien (« Mon profil » le demande).
  if (lienAChoisirMotDePasse()) return <NouveauMotDePasse />
  if (pathname === '/nouveau-mot-de-passe') return <Navigate to={session ? '/' : '/connexion'} replace />
  // Vérification d'une carte : page publique, sans compte.
  if (pathname.startsWith('/v/')) return <Routes><Route path="v/:jeton" element={<Verification />} /></Routes>
  if (chargement) return <Chargement />
  // Sans compte : la page vitrine de l'association sur l'accueil, la connexion ailleurs.
  if (!session) return pathname === '/' || pathname === '/association' ? <Vitrine /> : <Connexion />
  if (pathname === '/association') return <Vitrine connecte />
  if (verrouille) return <Verrou identifiant={identifiantLisible(session.user.email)} deverrouiller={deverrouiller} deconnecter={deconnecter} />
  if (pathname === '/connexion') return <Navigate to="/" replace />
  if (!membre) return <SansFicheOuPartenaire email={identifiantLisible(session.user.email) ?? undefined} deconnecter={deconnecter} />
  // Double authentification : code demandé si elle est activée ; activation imposée si le rôle l'exige.
  // (La base ne reconnaît de toute façon aucun droit de ce rôle sans elle.)
  if (aal && aal.suivant === 'aal2' && aal.actuel !== 'aal2') {
    return <CodeDoubleAuth valide={() => { rechargerAal(); qc.invalidateQueries() }} deconnecter={deconnecter} />
  }
  if (membre.role_info?.mfa_obligatoire && aal?.actuel !== 'aal2') {
    return <ActivationDoubleAuth obligatoire termine={() => { rechargerAal(); qc.invalidateQueries() }} annuler={deconnecter} />
  }

  return (
    <Routes>
      {/* Rapports : pleine page, sans menu, prêts à imprimer */}
      <Route path="actions/:id/rapport" element={<RapportAction />} />
      <Route path="actions/:id/remises" element={<BonRemise />} />
      <Route path="rapport" element={<RapportAnnuel />} />
      <Route path="cartes" element={<Cartes />} />
      <Route element={<Layout />}>
        <Route index element={<Accueil />} />
        <Route path="cibles" element={<Cibles />} />
        <Route path="cibles/:id" element={<CibleDetail />} />
        <Route path="actions" element={<Actions />} />
        <Route path="actions/:id" element={<ActionDetail />} />
        <Route path="suivis" element={<Suivis />} />
        <Route path="evenements" element={<Evenements />} />
        <Route path="evenements/:id" element={<EvenementDetail />} />
        <Route path="impact" element={<Impact />} />
        <Route path="categories" element={<Categories />} />
        <Route path="medias" element={<MediasVitrine />} />
        <Route path="reglages-rappels" element={<ReglagesRappels />} />
        <Route path="rappels" element={<RappelsAEnvoyer />} />
        <Route path="membres" element={<Membres />} />
        <Route path="partenaires" element={<Partenaires />} />
        <Route path="kits" element={<Kits />} />
        <Route path="roles" element={<Roles />} />
        <Route path="journal" element={<Journal />} />
        <Route path="acces" element={<Acces />} />
        <Route path="acces/scan" element={<AccesScan />} />
        <Route path="acces/:id" element={<AccesEvenement />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

/** Compte sans fiche de membre : partenaire invité, ou personne inconnue. */
function SansFicheOuPartenaire({ email, deconnecter }: { email?: string; deconnecter: () => void }) {
  const { data, isLoading } = usePortail(true)
  const controle = useMoiAcces()
  if (isLoading || controle.isLoading) return <Chargement />
  // Compte contrôleur (module « Contrôle d'accès ») : l'écran de scan, rien d'autre.
  if (controle.data?.controleur) return <EspaceControleur nom={controle.data.nom} deconnecter={deconnecter} />
  if (data?.acces) return <PortailPartenaire portail={data} deconnecter={deconnecter} />
  return <SansFiche email={email} deconnecter={deconnecter} />
}

/** Ce que voit un compte contrôleur : le scan des badges et la déconnexion. */
function EspaceControleur({ nom, deconnecter }: { nom: string | null; deconnecter: () => void }) {
  return (
    <div className="min-h-dvh bg-background p-4">
      <div className="mx-auto mb-4 flex max-w-md items-center justify-between text-sm">
        <span className="font-medium">{nom}</span>
        <button onClick={deconnecter} className="text-muted-foreground underline">Se déconnecter</button>
      </div>
      <AccesScan />
    </div>
  )
}
