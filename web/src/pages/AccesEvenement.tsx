import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, CalendarPlus, Download, FileSpreadsheet, Plus, Printer, RotateCcw, ScanLine, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Champ, Chargement, EnTete, Erreur, Liste } from '@/components/champs'
import {
  COULEUR_MODELE, MODELES, nomComplet, pdfBadges, presents, telechargerPdf,
  useAccBadges, useAccEvenement, useAccPassages,
  type AccBadge, type AccCategorie, type AccPassage, type Modele,
} from '@/lib/acces'
import { exporterExcel } from '@/lib/export'
import { date, heure } from '@/lib/format'
import { correspond } from '@/lib/recherche'
import { messageErreur, supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { estErreurDeChargement, rechargerSiVersionPerimee } from '@/lib/version'

type Donnees = NonNullable<ReturnType<typeof useAccEvenement>['data']>

/** Un événement à accréditation : paramétrage, badges, invités, passages. */
export function AccesEvenement() {
  const { id } = useParams()
  const { data, isLoading, error } = useAccEvenement(id)
  if (isLoading) return <Chargement />
  if (error || !data) return <Erreur erreur={error ?? 'Événement introuvable'} />
  const e = data.evenement
  return (
    <div className="space-y-5">
      <Link to="/acces" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> KIIRAAY</Link>
      <EnTete
        titre={e.nom}
        sousTitre={[e.organisateur, e.lieu, data.dates.map((d) => date(d.date)).join(', ')].filter(Boolean).join(' · ')}
        actions={<Button variant="secondary" asChild><Link to="/acces/scan"><ScanLine /> Scanner</Link></Button>}
      />
      <Tabs defaultValue={data.categories.length && data.dates.length ? 'badges' : 'parametrage'}>
        <TabsList className="mb-4 w-full overflow-x-auto md:w-auto">
          <TabsTrigger value="parametrage">Paramétrage</TabsTrigger>
          <TabsTrigger value="badges">Badges</TabsTrigger>
          <TabsTrigger value="invites">Noms des invités</TabsTrigger>
          <TabsTrigger value="passages">Passages</TabsTrigger>
        </TabsList>
        <TabsContent value="parametrage"><Parametrage d={data} /></TabsContent>
        <TabsContent value="badges"><Badges d={data} /></TabsContent>
        <TabsContent value="invites"><Invites d={data} /></TabsContent>
        <TabsContent value="passages"><Passages d={data} /></TabsContent>
      </Tabs>
    </div>
  )
}

function Bloc({ titre, aide, children }: { titre: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 shadow-sm">
      <div>
        <h2 className="font-heading text-lg font-semibold">{titre}</h2>
        {aide ? <p className="text-sm text-muted-foreground">{aide}</p> : null}
      </div>
      {children}
    </section>
  )
}

/** Écriture en base puis rafraîchissement ; l'erreur s'affiche en clair. */
function useEcrire(evenementId: string) {
  const qc = useQueryClient()
  return async (op: () => PromiseLike<{ error: unknown }>, succes?: string) => {
    const { error } = await op()
    if (error) { toast.error(messageErreur(error)); return false }
    if (succes) toast.success(succes)
    qc.invalidateQueries({ queryKey: ['acc-evenement', evenementId] })
    qc.invalidateQueries({ queryKey: ['acc-evenements'] })
    qc.invalidateQueries({ queryKey: ['acc-badges', evenementId] })
    return true
  }
}

// ---------------------------------------------------------------------------
// Paramétrage
// ---------------------------------------------------------------------------
function Parametrage({ d }: { d: Donnees }) {
  const e = d.evenement
  const ecrire = useEcrire(e.id)
  const [nom, setNom] = useState(e.nom)
  const [lieu, setLieu] = useState(e.lieu ?? '')
  const [jour, setJour] = useState('')
  const [zone, setZone] = useState('')
  const [poste, setPoste] = useState({ nom: '', zone_id: '' })

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bloc titre="L'événement">
        <Champ label="Nom"><Input value={nom} maxLength={120} onChange={(x) => setNom(x.target.value)} onBlur={() => nom.trim() && nom !== e.nom && ecrire(() => supabase.from('acc_evenements').update({ nom: nom.trim() }).eq('id', e.id))} /></Champ>
        <Champ label="Lieu"><Input value={lieu} maxLength={200} onChange={(x) => setLieu(x.target.value)} onBlur={() => lieu !== (e.lieu ?? '') && ecrire(() => supabase.from('acc_evenements').update({ lieu: lieu.trim() || null }).eq('id', e.id))} /></Champ>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>Archivé <span className="text-muted-foreground">(n'apparaît plus au scan)</span></span>
          <Switch checked={e.archive} onCheckedChange={(v) => ecrire(() => supabase.from('acc_evenements').update({ archive: v }).eq('id', e.id))} />
        </label>
        <SupprimerEvenement id={e.id} nom={e.nom} />
      </Bloc>

      <Bloc titre="Dates" aide="Un badge n'est accepté que les jours de l'événement.">
        <div className="flex flex-wrap gap-2">
          {d.dates.map((x) => (
            <span key={x.id} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-sm">
              {date(x.date)}
              <button aria-label="Retirer" onClick={() => ecrire(() => supabase.from('acc_dates').delete().eq('id', x.id))}><Trash2 className="size-3.5 text-muted-foreground" /></button>
            </span>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (jour) ecrire(() => supabase.from('acc_dates').insert({ evenement_id: e.id, date: jour })).then((ok) => ok && setJour('')) }}>
          <Input type="date" value={jour} onChange={(x) => setJour(x.target.value)} />
          <Button type="submit" variant="secondary" disabled={!jour}><CalendarPlus /> Ajouter</Button>
        </form>
      </Bloc>

      <Bloc titre="Zones" aide="Espaces réservés (tribune d'honneur, coulisses...). Les zones autorisées d'un badge s'affichent au scan.">
        <div className="flex flex-wrap gap-2">
          {d.zones.map((z) => (
            <span key={z.id} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-sm">
              {z.nom}
              <button aria-label="Retirer" onClick={() => confirm(`Retirer la zone « ${z.nom} » ?`) && ecrire(() => supabase.from('acc_zones').delete().eq('id', z.id))}><Trash2 className="size-3.5 text-muted-foreground" /></button>
            </span>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (zone.trim()) ecrire(() => supabase.from('acc_zones').insert({ evenement_id: e.id, nom: zone.trim(), ordre: d.zones.length })).then((ok) => ok && setZone('')) }}>
          <Input value={zone} maxLength={80} onChange={(x) => setZone(x.target.value)} placeholder="Tribune d'honneur" />
          <Button type="submit" variant="secondary" disabled={!zone.trim()}><Plus /> Ajouter</Button>
        </form>
      </Bloc>

      <Bloc titre="Postes de contrôle" aide="Chaque contrôleur choisit son poste. Un poste qui garde une zone refuse les badges qui n'y ont pas accès ; une entrée générale accepte tous les badges valides.">
        <ul className="divide-y rounded-xl border">
          {d.postes.map((p) => (
            <li key={p.id} className="flex items-center gap-2 p-2 text-sm">
              <span className="flex-1 font-medium">{p.nom}</span>
              <Liste className="w-44" value={p.zone_id ?? ''} onChange={(x) => ecrire(() => supabase.from('acc_postes').update({ zone_id: x.target.value || null }).eq('id', p.id))}>
                <option value="">Entrée générale</option>
                {d.zones.map((z) => <option key={z.id} value={z.id}>{z.nom}</option>)}
              </Liste>
              <Button variant="ghost" size="sm" aria-label="Supprimer" onClick={() => confirm(`Supprimer le poste « ${p.nom} » ?`) && ecrire(() => supabase.from('acc_postes').delete().eq('id', p.id))}><Trash2 /></Button>
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (poste.nom.trim()) ecrire(() => supabase.from('acc_postes').insert({ evenement_id: e.id, nom: poste.nom.trim(), zone_id: poste.zone_id || null })).then((ok) => ok && setPoste({ nom: '', zone_id: '' })) }}>
          <Input value={poste.nom} maxLength={60} onChange={(x) => setPoste({ ...poste, nom: x.target.value })} placeholder="Porte tribune" />
          <Liste className="w-44" value={poste.zone_id} onChange={(x) => setPoste({ ...poste, zone_id: x.target.value })}>
            <option value="">Entrée générale</option>
            {d.zones.map((z) => <option key={z.id} value={z.id}>{z.nom}</option>)}
          </Liste>
          <Button type="submit" variant="secondary" disabled={!poste.nom.trim()}><Plus /></Button>
        </form>
      </Bloc>

      <div className="lg:col-span-2"><Categories d={d} /></div>
    </div>
  )
}

/** Suppression définitive, confirmée en retapant le nom (utile pendant les essais). */
function SupprimerEvenement({ id, nom }: { id: string; nom: string }) {
  const qc = useQueryClient()
  const aller = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const [saisie, setSaisie] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function supprimer() {
    setEnvoi(true)
    const { error } = await supabase.rpc('acc_supprimer_evenement', { p_evenement: id })
    setEnvoi(false)
    if (error) return toast.error(messageErreur(error))
    toast.success('Événement supprimé')
    qc.invalidateQueries({ queryKey: ['acc-evenements'] })
    aller('/acces')
  }

  if (!ouvert) {
    return <button className="text-sm text-destructive hover:underline" onClick={() => setOuvert(true)}><Trash2 className="mr-1 inline size-4" />Supprimer l'événement</button>
  }
  return (
    <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <p>Tout sera effacé : dates, zones, postes, catégories, <b>tous les badges</b> et tous les passages. Les badges imprimés ne passeront plus. Pour confirmer, tapez le nom de l'événement :</p>
      <Input value={saisie} onChange={(x) => setSaisie(x.target.value)} placeholder={nom} />
      <div className="flex gap-2">
        <Button variant="destructive" size="sm" disabled={envoi || saisie.trim() !== nom.trim()} onClick={supprimer}><Trash2 /> Supprimer définitivement</Button>
        <Button variant="ghost" size="sm" onClick={() => { setOuvert(false); setSaisie('') }}>Annuler</Button>
      </div>
    </div>
  )
}

function Categories({ d }: { d: Donnees }) {
  const e = d.evenement
  const ecrire = useEcrire(e.id)
  const { data: badges = [] } = useAccBadges(e.id)
  const nb = (c: string) => badges.filter((b) => b.categorie_id === c).length
  const [nouvelle, setNouvelle] = useState({ libelle: '', prefixe: '', modele: 'vip' as Modele })

  async function basculerZone(c: AccCategorie, zoneId: string, oui: boolean) {
    await ecrire(() => oui
      ? supabase.from('acc_categorie_zones').insert({ categorie_id: c.id, zone_id: zoneId, evenement_id: e.id })
      : supabase.from('acc_categorie_zones').delete().eq('categorie_id', c.id).eq('zone_id', zoneId))
  }

  return (
    <Bloc titre="Catégories de badges" aide="Préfixe et premier numéro donnent les numéros imprimés (VP101, VP102...) : ils ne changent plus une fois des badges générés.">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {d.categories.map((c) => {
          const n = nb(c.id)
          return (
            <div key={c.id} className="space-y-3 rounded-xl border p-3" style={{ borderTop: `4px solid ${COULEUR_MODELE[c.modele]}` }}>
              <div className="grid grid-cols-2 gap-2">
                <Champ label="Libellé" className="col-span-2">
                  <Input defaultValue={c.libelle} maxLength={40} onBlur={(x) => x.target.value.trim() && x.target.value !== c.libelle && ecrire(() => supabase.from('acc_categories').update({ libelle: x.target.value.trim() }).eq('id', c.id))} />
                </Champ>
                <Champ label="Préfixe">
                  <Input defaultValue={c.prefixe} disabled={n > 0} maxLength={4} className="uppercase"
                    onBlur={(x) => { const v = x.target.value.toUpperCase().replace(/[^A-Z]/g, ''); if (v && v !== c.prefixe) ecrire(() => supabase.from('acc_categories').update({ prefixe: v }).eq('id', c.id)) }} />
                </Champ>
                <Champ label="Premier numéro">
                  <Input type="number" min={1} defaultValue={c.numero_depart} disabled={n > 0}
                    onBlur={(x) => { const v = Number(x.target.value); if (v >= 1 && v !== c.numero_depart) ecrire(() => supabase.from('acc_categories').update({ numero_depart: v }).eq('id', c.id)) }} />
                </Champ>
                <Champ label="Modèle de badge" className="col-span-2">
                  <Liste value={c.modele} onChange={(x) => ecrire(() => supabase.from('acc_categories').update({ modele: x.target.value }).eq('id', c.id))}>
                    {MODELES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Liste>
                </Champ>
              </div>
              <div className="space-y-1.5">
                <div className="text-sm font-medium">Zones autorisées</div>
                {d.zones.length ? d.zones.map((z) => (
                  <label key={z.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={c.zones.some((x) => x.zone_id === z.id)} onCheckedChange={(v) => basculerZone(c, z.id, v === true)} />
                    {z.nom}
                  </label>
                )) : <p className="text-xs text-muted-foreground">Ajoutez d'abord des zones.</p>}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{n} badge(s)</span>
                {n === 0 ? <button className="text-destructive" onClick={() => confirm(`Supprimer la catégorie « ${c.libelle} » ?`) && ecrire(() => supabase.from('acc_categories').delete().eq('id', c.id))}>Supprimer</button> : null}
              </div>
            </div>
          )
        })}
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={(x) => {
        x.preventDefault()
        ecrire(() => supabase.from('acc_categories').insert({ evenement_id: e.id, libelle: nouvelle.libelle.trim(), prefixe: nouvelle.prefixe, modele: nouvelle.modele, ordre: d.categories.length + 1 }))
          .then((ok) => ok && setNouvelle({ libelle: '', prefixe: '', modele: 'vip' }))
      }}>
        <Input className="w-40" value={nouvelle.libelle} maxLength={40} onChange={(x) => setNouvelle({ ...nouvelle, libelle: x.target.value })} placeholder="Presse" />
        <Input className="w-24 uppercase" value={nouvelle.prefixe} maxLength={4} onChange={(x) => setNouvelle({ ...nouvelle, prefixe: x.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} placeholder="PR" />
        <Liste className="w-48" value={nouvelle.modele} onChange={(x) => setNouvelle({ ...nouvelle, modele: x.target.value as Modele })}>
          {MODELES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Liste>
        <Button type="submit" variant="secondary" disabled={!nouvelle.libelle.trim() || !nouvelle.prefixe}><Plus /> Catégorie</Button>
      </form>
    </Bloc>
  )
}

// ---------------------------------------------------------------------------
// Badges : génération en série, PDF à imprimer, annulation
// ---------------------------------------------------------------------------
function Badges({ d }: { d: Donnees }) {
  const e = d.evenement
  const qc = useQueryClient()
  const ecrire = useEcrire(e.id)
  const { data: badges = [], isLoading } = useAccBadges(e.id)
  const [quantites, setQuantites] = useState<Record<string, string>>({})
  const [plages, setPlages] = useState<Record<string, { de: string; a: string }>>({})
  const [occupe, setOccupe] = useState<string | null>(null)
  const [recherche, setRecherche] = useState('')
  const modele = useMemo(() => new Map(d.categories.map((c) => [c.id, c.modele])), [d.categories])

  async function generer(c: AccCategorie) {
    const n = Number(quantites[c.id])
    if (!(n >= 1)) return
    setOccupe(c.id)
    const { error } = await supabase.rpc('acc_generer_badges', { p_categorie: c.id, p_quantite: n })
    setOccupe(null)
    if (error) return toast.error(messageErreur(error))
    toast.success(`${n} badge(s) ${c.libelle} créés`)
    setQuantites({ ...quantites, [c.id]: '' })
    qc.invalidateQueries({ queryKey: ['acc-badges', e.id] })
  }

  async function supprimerBadges(c: AccCategorie, n: number) {
    if (!confirm(`Supprimer les ${n} badge(s) ${c.libelle} et leurs passages ?\n\nLes badges déjà imprimés ne passeront plus au scan. La numérotation repartira de ${c.prefixe}${c.numero_depart}.`)) return
    setOccupe(c.id)
    const { error } = await supabase.rpc('acc_supprimer_badges', { p_categorie: c.id })
    setOccupe(null)
    if (error) return toast.error(messageErreur(error))
    toast.success(`Badges ${c.libelle} supprimés`)
    qc.invalidateQueries({ queryKey: ['acc-badges', e.id] })
    qc.invalidateQueries({ queryKey: ['acc-passages', e.id] })
  }

  async function imprimer(liste: AccBadge[], nom: string) {
    if (!liste.length) return toast.error('Aucun badge à imprimer')
    setOccupe(nom)
    try {
      const octets = await pdfBadges(liste.map((b) => ({ ...b, modele: modele.get(b.categorie_id) ?? 'vip' })))
      // Téléphone : le PDF se partage directement (WhatsApp, impression, Fichiers...). Le partage demande
      // un geste de la personne, d'où le bouton ; sur ordinateur, le fichier se télécharge.
      const fichier = new File([octets as BlobPart], `${nom}.pdf`, { type: 'application/pdf' })
      if (navigator.canShare?.({ files: [fichier] })) {
        toast.success(`PDF prêt : ${liste.length} badge(s)`, {
          duration: 120_000,
          action: { label: 'Partager ou imprimer', onClick: () => { navigator.share({ files: [fichier], title: `${nom}.pdf` }).catch(() => undefined) } },
          cancel: { label: 'Télécharger', onClick: () => telechargerPdf(octets, `${nom}.pdf`) },
        })
      } else {
        telechargerPdf(octets, `${nom}.pdf`)
      }
    } catch (x) {
      // Page restée ouverte pendant une mise à jour : on la recharge, puis il suffit de redemander le PDF.
      if (estErreurDeChargement(x)) {
        toast.message("L'application vient d'être mise à jour : la page se recharge, redemandez ensuite le PDF.")
        if (rechargerSiVersionPerimee()) return
      }
      toast.error(`PDF impossible : ${messageErreur(x)}`)
    } finally {
      setOccupe(null)
    }
  }

  const trouves = recherche.trim() ? badges.filter((b) => correspond(recherche, b.numero, b.prenom, b.nom, b.place)).slice(0, 50) : []

  if (isLoading) return <Chargement />
  return (
    <div className="space-y-4">
      {!d.dates.length ? <p className="rounded-xl bg-or-soft p-3 text-sm text-[#7a5600]">Ajoutez les dates de l'événement (onglet Paramétrage) : sans date, les badges seront refusés au scan.</p> : null}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {d.categories.map((c) => {
          const liste = badges.filter((b) => b.categorie_id === c.id)
          const plage = plages[c.id] ?? { de: '', a: '' }
          return (
            <section key={c.id} className="space-y-3 rounded-2xl bg-card p-4 shadow-sm" style={{ borderTop: `5px solid ${COULEUR_MODELE[c.modele]}` }}>
              <div className="flex items-baseline justify-between">
                <h3 className="font-heading text-lg font-semibold">{c.libelle}</h3>
                <span className="text-sm text-muted-foreground">{liste.length} badge(s){liste.length ? ` · ${liste[0].numero} → ${liste[liste.length - 1].numero}` : ''}</span>
              </div>
              <div className="flex gap-2">
                <Input type="number" min={1} max={2000} placeholder="Combien ?" value={quantites[c.id] ?? ''} onChange={(x) => setQuantites({ ...quantites, [c.id]: x.target.value })} />
                <Button onClick={() => generer(c)} disabled={occupe === c.id || !(Number(quantites[c.id]) >= 1)}><Plus /> {liste.length ? 'Ajouter' : 'Générer'}</Button>
              </div>
              {liste.length ? (
                <>
                  <Button variant="secondary" className="w-full" disabled={!!occupe} onClick={() => imprimer(liste, `badges-${c.prefixe}-tous`)}>
                    <Printer /> PDF à imprimer ({liste.length})
                  </Button>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Du n°</span>
                    <Input className="h-8" placeholder={liste[0].numero} value={plage.de} onChange={(x) => setPlages({ ...plages, [c.id]: { ...plage, de: x.target.value } })} />
                    <span className="text-muted-foreground">au</span>
                    <Input className="h-8" placeholder={liste[liste.length - 1].numero} value={plage.a} onChange={(x) => setPlages({ ...plages, [c.id]: { ...plage, a: x.target.value } })} />
                    <Button size="sm" variant="ghost" disabled={!!occupe} title="PDF de cette plage" onClick={() => {
                      const rang = (s: string, defaut: number) => { const m = s.toUpperCase().match(/(\d+)$/); return m ? Number(m[1]) - c.numero_depart + 1 : defaut }
                      const de = rang(plage.de, 1)
                      const a = rang(plage.a, liste.length)
                      imprimer(liste.filter((b) => b.rang >= de && b.rang <= a), `badges-${c.prefixe}-${c.numero_depart + de - 1}-${c.numero_depart + a - 1}`)
                    }}><Download /></Button>
                  </div>
                  <button className="text-xs text-destructive hover:underline" disabled={!!occupe} onClick={() => supprimerBadges(c, liste.length)}>
                    Supprimer les {liste.length} badge(s) {c.libelle}
                  </button>
                </>
              ) : null}
            </section>
          )
        })}
      </div>
      {badges.length ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!!occupe} onClick={() => imprimer(badges, 'badges-tous')}><Printer /> Tous les badges en un PDF ({badges.length})</Button>
          {occupe && !d.categories.some((c) => c.id === occupe) ? <span className="self-center text-sm text-muted-foreground">Préparation du PDF…</span> : null}
        </div>
      ) : null}

      <Bloc titre="Retrouver un badge" aide="Annuler un badge perdu ou volé : il sera refusé au scan.">
        <Input value={recherche} onChange={(x) => setRecherche(x.target.value)} placeholder="Numéro, nom ou place" />
        {trouves.length ? (
          <ul className="divide-y rounded-xl border">
            {trouves.map((b) => (
              <li key={b.id} className="flex items-center gap-3 p-2 text-sm">
                <span className="font-mono font-semibold">{b.numero}</span>
                <span className="min-w-0 flex-1 truncate">{nomComplet(b) || <span className="text-muted-foreground">non nominatif</span>}{b.place ? ` · place ${b.place}` : ''}</span>
                {b.revoque_le ? (
                  <Button size="sm" variant="ghost" onClick={() => ecrire(() => supabase.from('acc_badges').update({ revoque_le: null }).eq('id', b.id), `${b.numero} réactivé`)}><RotateCcw /> Réactiver</Button>
                ) : (
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Annuler le badge ${b.numero} ? Il sera refusé à l'entrée.`) && ecrire(() => supabase.from('acc_badges').update({ revoque_le: new Date().toISOString() }).eq('id', b.id), `${b.numero} annulé`)}><Ban /> Annuler</Button>
                )}
              </li>
            ))}
          </ul>
        ) : recherche.trim() ? <p className="text-sm text-muted-foreground">Aucun badge trouvé.</p> : null}
      </Bloc>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Noms des invités (tableau Excel)
// ---------------------------------------------------------------------------
const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

function Invites({ d }: { d: Donnees }) {
  const e = d.evenement
  const qc = useQueryClient()
  const { data: badges = [] } = useAccBadges(e.id)
  const libelle = new Map(d.categories.map((c) => [c.id, c.libelle]))
  const [envoi, setEnvoi] = useState(false)
  const [bilan, setBilan] = useState<{ mis_a_jour: number; inconnus: string[]; doublons: string[] } | null>(null)
  const nominatifs = badges.filter((b) => b.prenom || b.nom).length

  async function modele() {
    await exporterExcel(`invites-${e.nom.replace(/[^\w-]+/g, '-').toLowerCase()}`, badges, [
      { titre: 'Numéro', valeur: (b) => b.numero, largeur: 12 },
      { titre: 'Catégorie', valeur: (b) => libelle.get(b.categorie_id), largeur: 16 },
      { titre: 'Prénom', valeur: (b) => b.prenom, largeur: 22 },
      { titre: 'Nom', valeur: (b) => b.nom, largeur: 22 },
      { titre: 'Place', valeur: (b) => b.place, largeur: 12 },
    ], 'Invités')
  }

  async function importer(fichier: File) {
    setEnvoi(true)
    setBilan(null)
    try {
      const { default: readXlsxFile } = await import('read-excel-file')
      const rangees = await readXlsxFile(fichier)
      const iEntete = rangees.findIndex((r) => r.some((c) => ['numero', 'n°', 'numero de badge', 'badge'].includes(sansAccent(String(c ?? '')))))
      if (iEntete < 0) throw new Error('Colonne « Numéro » introuvable dans la feuille')
      const entetes = rangees[iEntete].map((c) => sansAccent(String(c ?? '')))
      const col = (...noms: string[]) => entetes.findIndex((x) => noms.includes(x))
      const iNum = col('numero', 'n°', 'numero de badge', 'badge')
      const iPrenom = col('prenom', 'prenoms')
      const iNom = col('nom', 'nom de famille')
      const iPlace = col('place', 'siege', 'numero de place')
      const texte = (r: unknown[], i: number) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '')
      const lignes = rangees.slice(iEntete + 1)
        .map((r) => ({
          numero: texte(r, iNum),
          ...(iPrenom >= 0 ? { prenom: texte(r, iPrenom) } : {}),
          ...(iNom >= 0 ? { nom: texte(r, iNom) } : {}),
          ...(iPlace >= 0 ? { place: texte(r, iPlace) } : {}),
        }))
        .filter((l) => l.numero)
      if (!lignes.length) throw new Error('Aucune ligne avec un numéro de badge')
      const { data, error } = await supabase.rpc('acc_importer_noms', { p_evenement: e.id, p_lignes: lignes })
      if (error) throw error
      setBilan(data)
      toast.success(`${data.mis_a_jour} badge(s) mis à jour`)
      qc.invalidateQueries({ queryKey: ['acc-badges', e.id] })
    } catch (x) {
      toast.error(messageErreur(x))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bloc titre="1. Télécharger le tableau" aide="Il contient tous les badges déjà générés, avec leur numéro. Remplissez Prénom, Nom et Place, sans toucher à la colonne Numéro.">
        <Button variant="secondary" onClick={modele} disabled={!badges.length}><FileSpreadsheet /> Tableau des invités ({badges.length} badges)</Button>
        <p className="text-sm text-muted-foreground">{nominatifs} badge(s) ont déjà un nom.</p>
      </Bloc>
      <Bloc titre="2. Importer le tableau rempli" aide="Les noms apparaissent aussitôt au scan, sans réimprimer. Une case vidée efface la valeur. Vous pouvez importer autant de fois que nécessaire.">
        <label className={cn('flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm font-medium hover:bg-muted/50', envoi && 'pointer-events-none opacity-60')}>
          <Upload className="size-5" /> {envoi ? 'Import en cours…' : 'Choisir le fichier Excel (.xlsx)'}
          <input type="file" accept=".xlsx" className="hidden" onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) importer(f) }} />
        </label>
        {bilan ? (
          <div className="space-y-1 rounded-xl bg-muted p-3 text-sm">
            <div><b>{bilan.mis_a_jour}</b> badge(s) mis à jour.</div>
            {bilan.inconnus.length ? <div className="text-destructive">Numéros inconnus : {bilan.inconnus.join(', ')}</div> : null}
            {bilan.doublons.length ? <div className="text-[#7a5600]">En double dans le tableau (seule la 1re ligne compte) : {bilan.doublons.join(', ')}</div> : null}
          </div>
        ) : null}
      </Bloc>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Passages : tableau de bord en direct
// ---------------------------------------------------------------------------
const LIBELLE_RESULTAT: Record<AccPassage['resultat'], string> = {
  ok: 'Autorisé', zone_refusee: 'Zone refusée', revoque: 'Badge annulé', inconnu: 'Inconnu', hors_date: 'Hors date',
}

function Passages({ d }: { d: Donnees }) {
  const e = d.evenement
  const { data: badges = [] } = useAccBadges(e.id)
  const { data: passages = [], isLoading } = useAccPassages(e.id)
  const badge = useMemo(() => new Map(badges.map((b) => [b.id, b])), [badges])
  const categorie = new Map(d.categories.map((c) => [c.id, c]))
  const poste = new Map(d.postes.map((p) => [p.id, p.nom]))
  const dedans = presents(passages)
  const venus = new Set(passages.filter((p) => p.resultat === 'ok' && p.sens === 'entree' && p.badge_id).map((p) => p.badge_id!))
  const refus = passages.filter((p) => p.resultat !== 'ok').length

  if (isLoading) return <Chargement />
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Chiffre valeur={dedans.size} libelle="à l'intérieur" />
        <Chiffre valeur={venus.size} libelle="badges venus" />
        <Chiffre valeur={passages.length} libelle="scans" />
        <Chiffre valeur={refus} libelle="refus" ton={refus ? 'rouge' : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloc titre="Par catégorie">
          <ul className="space-y-2 text-sm">
            {d.categories.map((c) => {
              const total = badges.filter((b) => b.categorie_id === c.id).length
              const v = [...venus].filter((id) => badge.get(id)?.categorie_id === c.id).length
              const i = [...dedans].filter((id) => badge.get(id)?.categorie_id === c.id).length
              return (
                <li key={c.id} className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: COULEUR_MODELE[c.modele] }} />
                  <span className="flex-1">{c.libelle}</span>
                  <span className="text-muted-foreground">{i} dedans · {v}/{total} venus</span>
                </li>
              )
            })}
          </ul>
        </Bloc>
        <Bloc titre="Par poste">
          <ul className="space-y-2 text-sm">
            {d.postes.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>{p.nom}</span>
                <span className="text-muted-foreground">{passages.filter((x) => x.poste_id === p.id && x.resultat === 'ok' && x.sens === 'entree').length} entrées · {passages.filter((x) => x.poste_id === p.id && x.resultat !== 'ok').length} refus</span>
              </li>
            ))}
          </ul>
        </Bloc>
      </div>
      <Bloc titre="Derniers passages">
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" disabled={!passages.length} onClick={() => exporterExcel(`passages-${e.nom.replace(/[^\w-]+/g, '-').toLowerCase()}`, passages, [
            { titre: 'Date et heure', valeur: (p) => new Date(p.scanne_le).toLocaleString('fr-FR'), largeur: 20 },
            { titre: 'Numéro', valeur: (p) => (p.badge_id ? badge.get(p.badge_id)?.numero : ''), largeur: 10 },
            { titre: 'Catégorie', valeur: (p) => (p.badge_id ? categorie.get(badge.get(p.badge_id)?.categorie_id ?? '')?.libelle : ''), largeur: 14 },
            { titre: 'Prénom et nom', valeur: (p) => (p.badge_id ? nomComplet(badge.get(p.badge_id) ?? {}) : ''), largeur: 26 },
            { titre: 'Sens', valeur: (p) => (p.sens === 'entree' ? 'Entrée' : 'Sortie'), largeur: 8 },
            { titre: 'Résultat', valeur: (p) => LIBELLE_RESULTAT[p.resultat], largeur: 14 },
            { titre: 'Poste', valeur: (p) => (p.poste_id ? poste.get(p.poste_id) : ''), largeur: 18 },
            { titre: 'Contrôleur', valeur: (p) => p.controleur, largeur: 22 },
          ], 'Passages')}><Download /> Excel</Button>
        </div>
        {passages.length ? (
          <ul className="divide-y rounded-xl border text-sm">
            {passages.slice(0, 100).map((p) => {
              const b = p.badge_id ? badge.get(p.badge_id) : undefined
              return (
                <li key={p.id} className="flex items-center gap-3 p-2">
                  <span className="w-12 text-xs text-muted-foreground">{heure(p.scanne_le)}</span>
                  <span className="w-16 font-mono text-xs">{b?.numero ?? '—'}</span>
                  <span className="min-w-0 flex-1 truncate">{b ? nomComplet(b) || 'non nominatif' : ''}</span>
                  <span className="hidden text-xs text-muted-foreground md:inline">{p.poste_id ? poste.get(p.poste_id) : ''}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', p.resultat === 'ok' ? 'bg-[#e2f4e2] text-[#0b6b0b]' : 'bg-[#fbe6e6] text-[#a32b2b]')}>
                    {p.resultat === 'ok' ? (p.sens === 'entree' ? 'Entrée' : 'Sortie') : LIBELLE_RESULTAT[p.resultat]}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-sm text-muted-foreground">Aucun passage pour le moment. Mise à jour automatique toutes les 15 secondes.</p>}
      </Bloc>
    </div>
  )
}

function Chiffre({ valeur, libelle, ton }: { valeur: number; libelle: string; ton?: 'rouge' }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-sm">
      <div className={cn('font-heading text-3xl font-bold', ton === 'rouge' && 'text-[#b91c1c]')}>{valeur}</div>
      <div className="text-sm text-muted-foreground">{libelle}</div>
    </div>
  )
}
