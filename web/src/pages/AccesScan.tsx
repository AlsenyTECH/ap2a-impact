import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import QrScanner from 'qr-scanner'
import { CameraOff, LogIn, LogOut, MapPin, SwitchCamera, Ticket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Chargement, Champ, Erreur, Liste, Pastilles } from '@/components/champs'
import { COULEUR_MODELE, nomComplet, type ContexteScan, type ResultatScan } from '@/lib/acces'
import { heure } from '@/lib/format'
import { messageErreur, supabase, verifier } from '@/lib/supabase'
import { cn } from '@/lib/utils'

const lireReglage = (cle: string) => { try { return localStorage.getItem(cle) } catch { return null } }
const ecrireReglage = (cle: string, v: string) => { try { localStorage.setItem(cle, v) } catch { /* rien */ } }

const STATUTS: Record<ResultatScan['statut'], { titre: string; fond: string }> = {
  ok: { titre: 'Accès autorisé', fond: 'bg-[#0f8a3c]' },
  zone_refusee: { titre: 'Zone non autorisée', fond: 'bg-[#d97706]' },
  hors_date: { titre: "Pas d'événement aujourd'hui", fond: 'bg-[#d97706]' },
  revoque: { titre: 'Badge annulé', fond: 'bg-[#b91c1c]' },
  inconnu: { titre: 'Badge inconnu', fond: 'bg-[#b91c1c]' },
}

/** Signal sonore et vibration : le contrôleur n'a pas besoin de regarder l'écran pour savoir. */
function signal(bon: boolean) {
  try {
    navigator.vibrate?.(bon ? 90 : [70, 60, 70, 60, 70])
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = bon ? 900 : 200
    g.gain.value = 0.1
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + (bon ? 0.15 : 0.45))
    o.onended = () => ctx.close()
  } catch { /* pas de son */ }
}

/**
 * Contrôle des badges aux entrées : le contrôleur choisit son poste, entrée ou sortie, et
 * scanne. Le serveur vérifie tout et ne renvoie que ce qu'il faut afficher.
 */
export function AccesScan() {
  const contexte = useQuery({
    queryKey: ['acc-contexte-scan'],
    queryFn: async () => verifier(await supabase.rpc('acc_contexte_scan')) as ContexteScan[],
    refetchInterval: 60_000,
  })
  const evenements = contexte.data ?? []
  const [evenementId, setEvenementId] = useState(() => lireReglage('acc-evenement') ?? '')
  const evenement = evenements.find((e) => e.id === evenementId) ?? (evenements.length === 1 ? evenements[0] : undefined)
  const [posteId, setPosteId] = useState(() => lireReglage('acc-poste') ?? '')
  const poste = evenement?.postes.find((p) => p.id === posteId) ?? (evenement?.postes.length === 1 ? evenement.postes[0] : undefined)
  const [sens, setSens] = useState<'entree' | 'sortie'>('entree')
  const [enCours, setEnCours] = useState(false)

  if (contexte.isLoading) return <Chargement />
  if (contexte.error) return <Erreur erreur={contexte.error} />
  if (!evenements.length) {
    return <p className="rounded-2xl bg-card p-6 text-center text-muted-foreground shadow-sm">Aucun événement en cours pour le moment.</p>
  }

  if (!enCours || !evenement || !poste) {
    return (
      <div className="mx-auto max-w-md space-y-5 rounded-2xl bg-card p-5 shadow-sm">
        <div>
          <h1 className="font-heading text-2xl font-bold">Contrôle des badges</h1>
          <p className="text-sm text-muted-foreground">Choisissez votre poste, puis scannez les badges à l'entrée.</p>
        </div>
        {evenements.length > 1 ? (
          <Champ label="Événement">
            <Liste value={evenement?.id ?? ''} onChange={(e) => { setEvenementId(e.target.value); ecrireReglage('acc-evenement', e.target.value); setPosteId('') }}>
              <option value="">— Choisir —</option>
              {evenements.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
            </Liste>
          </Champ>
        ) : <p className="font-heading text-lg font-semibold">{evenement?.nom}</p>}
        {evenement && !evenement.aujourdhui ? (
          <p className="rounded-xl bg-or-soft p-3 text-sm text-[#7a5600]">
            L'événement n'a pas lieu aujourd'hui{evenement.prochaine_date ? ` (prochaine date : ${new Date(evenement.prochaine_date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })})` : ''} : les badges seront refusés.
          </p>
        ) : null}
        {evenement ? (
          evenement.postes.length ? (
            <Champ label="Votre poste de contrôle">
              <Liste value={poste?.id ?? ''} onChange={(e) => { setPosteId(e.target.value); ecrireReglage('acc-poste', e.target.value) }}>
                <option value="">— Choisir —</option>
                {evenement.postes.map((p) => <option key={p.id} value={p.id}>{p.nom}{p.zone ? ` — ${p.zone}` : ' — entrée générale'}</option>)}
              </Liste>
            </Champ>
          ) : <p className="text-sm text-muted-foreground">Aucun poste de contrôle n'est encore défini pour cet événement.</p>
        ) : null}
        <Button className="w-full" size="lg" disabled={!evenement || !poste} onClick={() => setEnCours(true)}>
          <Ticket /> Commencer le contrôle
        </Button>
      </div>
    )
  }

  return (
    <Controle evenement={evenement} poste={poste} sens={sens} setSens={setSens} arreter={() => setEnCours(false)} />
  )
}

function Controle({ evenement, poste, sens, setSens, arreter }: {
  evenement: ContexteScan
  poste: ContexteScan['postes'][number]
  sens: 'entree' | 'sortie'
  setSens: (s: 'entree' | 'sortie') => void
  arreter: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const scanner = useRef<QrScanner | null>(null)
  const recents = useRef(new Map<string, number>())
  const occupe = useRef(false)
  const sensRef = useRef(sens)
  sensRef.current = sens
  const [resultat, setResultat] = useState<ResultatScan | null>(null)
  const [historique, setHistorique] = useState<(ResultatScan & { cle: number; le: Date })[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([])
  const [camera, setCamera] = useState(0)
  const minuteur = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!video.current) return
    const s = new QrScanner(video.current, async (r) => {
      const code = r.data.trim()
      const maintenant = Date.now()
      // Le même badge devant la caméra : un seul passage toutes les 4 secondes.
      if (occupe.current || (recents.current.get(code) ?? 0) > maintenant - 4000) return
      recents.current.set(code, maintenant)
      occupe.current = true
      try {
        const res = verifier(await supabase.rpc('acc_scanner', { p_poste: poste.id, p_code: code, p_sens: sensRef.current })) as ResultatScan
        signal(res.statut === 'ok')
        setResultat(res)
        setHistorique((h) => [{ ...res, cle: maintenant, le: new Date() }, ...h].slice(0, 12))
        window.clearTimeout(minuteur.current)
        minuteur.current = window.setTimeout(() => setResultat(null), res.statut === 'ok' ? 2500 : 4000)
      } catch (e) {
        signal(false)
        setErreur(messageErreur(e))
        window.setTimeout(() => setErreur(null), 4000)
      } finally {
        occupe.current = false
      }
    }, { highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 6, preferredCamera: 'environment' })
    scanner.current = s
    s.start().then(() => QrScanner.listCameras(true).then(setCameras)).catch(() => setErreur("Caméra inaccessible : autorisez la caméra pour ce site dans le navigateur."))
    return () => { s.destroy(); scanner.current = null; window.clearTimeout(minuteur.current) }
  }, [poste.id])

  function changerCamera() {
    if (cameras.length < 2 || !scanner.current) return
    const suivante = (camera + 1) % cameras.length
    setCamera(suivante)
    scanner.current.setCamera(cameras[suivante].id)
  }

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-card p-3 shadow-sm">
        <div className="min-w-0">
          <div className="truncate font-heading font-semibold">{evenement.nom}</div>
          <div className="flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin className="size-3.5" /> {poste.nom}{poste.zone ? ` — ${poste.zone}` : ''}</div>
        </div>
        <Button variant="outline" size="sm" onClick={arreter}>Changer</Button>
      </div>

      <Pastilles options={[['entree', 'Entrée'], ['sortie', 'Sortie']]} value={sens} onChange={setSens} />

      <div className="relative aspect-square overflow-hidden rounded-2xl bg-black">
        <video ref={video} className="size-full object-cover" muted playsInline />
        {cameras.length > 1 ? (
          <button onClick={changerCamera} className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white" aria-label="Changer de caméra"><SwitchCamera className="size-5" /></button>
        ) : null}
        {erreur && !resultat ? (
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl bg-[#b91c1c] p-3 text-sm font-medium text-white"><CameraOff className="size-4 shrink-0" /> {erreur}</div>
        ) : null}
        {resultat ? <Verdict r={resultat} fermer={() => setResultat(null)} /> : null}
      </div>

      {historique.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {historique.map((h) => (
            <li key={h.cle} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className={cn('size-2.5 shrink-0 rounded-full', STATUTS[h.statut].fond)} />
              <span className="font-mono text-xs">{h.numero ?? '—'}</span>
              <span className="min-w-0 flex-1 truncate">{nomComplet(h) || STATUTS[h.statut].titre}</span>
              {h.sens === 'sortie' ? <LogOut className="size-3.5 text-muted-foreground" /> : <LogIn className="size-3.5 text-muted-foreground" />}
              <span className="text-xs text-muted-foreground">{heure(h.le.toISOString())}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-center text-sm text-muted-foreground">Présentez un badge devant la caméra.</p>}
    </div>
  )
}

/** Résultat d'un scan, en grand, sur toute la zone de la caméra. */
function Verdict({ r, fermer }: { r: ResultatScan; fermer: () => void }) {
  const s = STATUTS[r.statut]
  const nom = nomComplet(r)
  return (
    <button onClick={fermer} className={cn('absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-white', s.fond)}>
      <div className="font-heading text-3xl font-bold leading-tight">{r.statut === 'ok' && r.sens === 'sortie' ? 'Sortie enregistrée' : s.titre}</div>
      {r.numero ? (
        <>
          <div className="mt-1 rounded-full px-4 py-1 font-heading text-lg font-bold" style={{ background: r.modele ? COULEUR_MODELE[r.modele] : '#333', boxShadow: '0 0 0 2px #fff' }}>
            {r.categorie} · {r.numero}
          </div>
          <div className="font-heading text-2xl font-semibold">{nom || 'Badge non nominatif'}</div>
          {r.place ? <div className="text-lg">Place <b>{r.place}</b></div> : null}
          <div className="text-sm opacity-90">
            {r.zones?.length ? `Zones : ${r.zones.join(', ')}` : 'Aucune zone réservée'}
          </div>
          {r.statut === 'zone_refusee' && r.zone_poste ? <div className="text-sm font-semibold">Ce poste contrôle : {r.zone_poste}</div> : null}
          {r.dernier ? (
            <div className="text-xs opacity-85">
              Dernier passage : {r.dernier.sens === 'entree' ? 'entrée' : 'sortie'} à {heure(r.dernier.le)}{r.dernier.poste ? ` (${r.dernier.poste})` : ''}
            </div>
          ) : null}
        </>
      ) : <div className="text-sm opacity-90">Ce code n'est pas un badge de cet événement.</div>}
    </button>
  )
}
