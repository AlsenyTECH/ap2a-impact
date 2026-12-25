import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Copy, KeyRound, Plus, ScanLine, ShieldCheck, Ticket, Trash2, UserRoundPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Champ, Chargement, EnTete, Erreur } from '@/components/champs'
import { useAccControleurs, useAccEvenements, type AccControleur } from '@/lib/acces'
import { useAuth } from '@/lib/auth'
import { date } from '@/lib/format'
import { messageErreur, supabase, verifier } from '@/lib/supabase'

/** Module « Contrôle d'accès » : événements à accréditation et comptes contrôleurs. */
export function Acces() {
  const { peut } = useAuth()
  const gere = peut('acces.gerer')
  const { data: evenements = [], isLoading, error } = useAccEvenements()
  const [creation, setCreation] = useState(false)

  if (!gere) {
    return (
      <div className="space-y-5">
        <EnTete titre="KIIRAAY" sousTitre="Contrôle des badges aux entrées des événements à accréditation." />
        <Button asChild size="lg"><Link to="/acces/scan"><ScanLine /> Scanner les badges</Link></Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <EnTete
        titre="KIIRAAY"
        sousTitre="Événements à accréditation : badges à QR code, noms des invités, contrôle aux entrées. Séparé du reste de l'application."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" asChild><Link to="/acces/scan"><ScanLine /> Scanner</Link></Button>
            <Button onClick={() => setCreation(true)}><Plus /> Nouvel événement</Button>
          </div>
        }
      />
      {isLoading ? <Chargement /> : error ? <Erreur erreur={error} /> : evenements.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {evenements.map((e) => (
            <li key={e.id}>
              <Link to={`/acces/${e.id}`} className="flex items-center gap-3 p-4 hover:bg-muted/50">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#cf202f]/10 text-[#cf202f]"><Ticket className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{e.nom}{e.archive ? <span className="ml-2 text-xs font-normal text-muted-foreground">(archivé)</span> : null}</div>
                  <div className="truncate text-sm text-muted-foreground">{[e.organisateur, e.lieu, `créé le ${date(e.cree_le)}`].filter(Boolean).join(' · ')}</div>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Ticket} title="Aucun événement" description="Créez un événement, ses zones et ses catégories de badges, puis générez les badges à imprimer." />
      )}

      <Controleurs />
      <NouvelEvenement ouvert={creation} fermer={() => setCreation(false)} />
    </div>
  )
}

function NouvelEvenement({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const qc = useQueryClient()
  const aller = useNavigate()
  const [nom, setNom] = useState('')
  const [organisateur, setOrganisateur] = useState('KIIRAAY')
  const [lieu, setLieu] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function creer(ev: FormEvent) {
    ev.preventDefault()
    setEnvoi(true)
    try {
      const e = verifier(await supabase.from('acc_evenements').insert({ nom: nom.trim(), organisateur: organisateur.trim() || 'KIIRAAY', lieu: lieu.trim() || null }).select('id').single()) as { id: string }
      // Point de départ : une entrée générale et les trois catégories des maquettes.
      verifier(await supabase.from('acc_postes').insert({ evenement_id: e.id, nom: 'Entrée principale' }))
      verifier(await supabase.from('acc_categories').insert([
        { evenement_id: e.id, libelle: 'VIP', prefixe: 'VP', modele: 'vip', ordre: 1 },
        { evenement_id: e.id, libelle: 'Organisation', prefixe: 'OR', modele: 'organisation', ordre: 2 },
        { evenement_id: e.id, libelle: 'Digital', prefixe: 'DG', modele: 'digital', ordre: 3 },
        { evenement_id: e.id, libelle: 'Presse', prefixe: 'PR', modele: 'presse', ordre: 4 },
      ]))
      qc.invalidateQueries({ queryKey: ['acc-evenements'] })
      fermer()
      aller(`/acces/${e.id}`)
    } catch (e) {
      toast.error(messageErreur(e))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && fermer()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nouvel événement</DialogTitle>
          <DialogDescription>Les catégories VIP, Organisation, Digital et Presse et une entrée principale sont créées d'office : vous les ajusterez ensuite.</DialogDescription>
        </DialogHeader>
        <form onSubmit={creer} className="space-y-4">
          <Champ label="Nom de l'événement"><Input required maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Grand meeting KIIRAAY" /></Champ>
          <Champ label="Organisateur"><Input maxLength={80} value={organisateur} onChange={(e) => setOrganisateur(e.target.value)} /></Champ>
          <Champ label="Lieu"><Input maxLength={200} value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Stade, salle..." /></Champ>
          <Button type="submit" className="w-full" disabled={envoi || !nom.trim()}>Créer l'événement</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Comptes réservés au scan : un identifiant CTRL-XXXXX et un mot de passe, rien d'autre de l'application. */
function Controleurs() {
  const qc = useQueryClient()
  const { data: controleurs = [], isLoading } = useAccControleurs()
  const [nom, setNom] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [acces, setAcces] = useState<{ identifiant: string; mot_de_passe: string; nom: string } | null>(null)

  async function appeler(corps: Record<string, unknown>) {
    setEnvoi(true)
    try {
      const { data, error } = await supabase.functions.invoke('rappels', { body: corps })
      if (error) {
        const r = await (error as { context?: Response }).context?.json?.().catch(() => null)
        throw new Error(r?.erreur ?? error.message)
      }
      setAcces(data)
      setNom('')
      qc.invalidateQueries({ queryKey: ['acc-controleurs'] })
    } catch (e) {
      toast.error(messageErreur(e))
    } finally {
      setEnvoi(false)
    }
  }

  async function supprimer(c: AccControleur) {
    if (!confirm(`Supprimer le compte « ${c.nom} » (${c.identifiant}) ? Il ne pourra plus se connecter.`)) return
    const { error } = await supabase.rpc('acc_supprimer_controleur', { p_controleur: c.id })
    if (error) return toast.error(messageErreur(error))
    toast.success('Compte supprimé')
    qc.invalidateQueries({ queryKey: ['acc-controleurs'] })
  }

  async function basculer(c: AccControleur) {
    const { error } = await supabase.from('acc_controleurs').update({ actif: !c.actif }).eq('id', c.id)
    if (error) return toast.error(messageErreur(error))
    qc.invalidateQueries({ queryKey: ['acc-controleurs'] })
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold"><ShieldCheck className="size-5" /> Comptes contrôleurs</h2>
        <p className="text-sm text-muted-foreground">
          Pour les personnes qui ne sont pas membres : elles se connectent avec leur identifiant et ne voient que l'écran de scan.
          Un membre peut aussi scanner si son rôle a le droit « Scanner les badges » (rôle « Contrôleur d'accès »).
        </p>
      </div>
      <form className="space-y-1.5" onSubmit={(e) => {
        e.preventDefault()
        if (!nom.trim()) return toast.error('Écrivez d\'abord le nom du contrôleur (ex. Porte A — Moussa), puis touchez Créer')
        appeler({ type: 'controleur', nom })
      }}>
        <label className="text-sm font-medium" htmlFor="nom-controleur">Nom du contrôleur ou du poste</label>
        <div className="flex gap-2">
          <Input id="nom-controleur" value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} placeholder="ex. Porte A — Moussa" />
          <Button type="submit" disabled={envoi}><UserRoundPlus /> {envoi ? 'Création…' : 'Créer'}</Button>
        </div>
      </form>
      {isLoading ? <Chargement /> : controleurs.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
          {controleurs.map((c) => (
            <li key={c.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.nom}</div>
                <div className="font-mono text-xs text-muted-foreground">{c.identifiant}</div>
              </div>
              <Button variant="ghost" size="sm" disabled={envoi} onClick={() => appeler({ type: 'controleur_mdp', controleur_id: c.id })} title="Nouveau mot de passe">
                <KeyRound />
              </Button>
              <Switch checked={c.actif} onCheckedChange={() => basculer(c)} aria-label={c.actif ? 'Désactiver' : 'Activer'} />
              <Button variant="ghost" size="sm" disabled={envoi} title="Supprimer le compte" onClick={() => supprimer(c)}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={!!acces} onOpenChange={(o) => !o && setAcces(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Accès de {acces?.nom}</DialogTitle>
            <DialogDescription>Notez-les maintenant : le mot de passe ne sera plus affiché. Connexion sur l'application AP2A, comme un membre.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-xl bg-muted p-4 font-mono text-lg">
            <div><span className="text-xs text-muted-foreground">Identifiant</span><br />{acces?.identifiant}</div>
            <div><span className="text-xs text-muted-foreground">Mot de passe</span><br />{acces?.mot_de_passe}</div>
          </div>
          <Button variant="secondary" onClick={() => {
            navigator.clipboard?.writeText(`Application AP2A — ${location.origin}\nIdentifiant : ${acces?.identifiant}\nMot de passe : ${acces?.mot_de_passe}`)
            toast.success('Copié')
          }}><Copy /> Copier pour l'envoyer</Button>
        </DialogContent>
      </Dialog>
    </section>
  )
}
