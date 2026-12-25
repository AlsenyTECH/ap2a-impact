/**
 * Module « Contrôle d'accès » : événements à accréditation (KIIRAAY...), badges à QR code,
 * contrôle aux entrées. Séparé du reste de l'application (tables acc_*).
 */
import { useQuery } from '@tanstack/react-query'
import { supabase, verifier } from './supabase'

export type Modele = 'vip' | 'organisation' | 'digital' | 'presse'
export const MODELES: [Modele, string][] = [['vip', 'VIP (rouge)'], ['organisation', 'Organisation (bleu)'], ['digital', 'Digital (bleu et rouge)'], ['presse', 'Presse (bleu nuit)']]
/** Page du PDF des maquettes (public/maquettes-badges/badges-kiiraay.pdf) pour chaque modèle. */
const PAGE_MODELE: Record<Modele, number> = { vip: 0, organisation: 1, digital: 2, presse: 3 }
/** Couleur du bandeau de chaque modèle, pour l'écran de scan. */
export const COULEUR_MODELE: Record<Modele, string> = { vip: '#cf202f', organisation: '#008dce', digital: '#6b3fa0', presse: '#0b2a4d' }

export interface AccEvenement { id: string; nom: string; organisateur: string; lieu: string | null; archive: boolean; cree_le: string }
export interface AccDate { id: string; evenement_id: string; date: string; heure_debut: string | null; heure_fin: string | null }
export interface AccZone { id: string; evenement_id: string; nom: string; ordre: number }
export interface AccCategorie {
  id: string; evenement_id: string; libelle: string; prefixe: string; numero_depart: number; modele: Modele; ordre: number
  zones: { zone_id: string }[]
}
export interface AccPoste { id: string; evenement_id: string; nom: string; zone_id: string | null }
export interface AccBadge {
  id: string; evenement_id: string; categorie_id: string; rang: number; numero: string; jeton: string
  prenom: string | null; nom: string | null; place: string | null; revoque_le: string | null
}
export interface AccPassage {
  id: number; badge_id: string | null; poste_id: string | null; sens: 'entree' | 'sortie'
  resultat: 'ok' | 'zone_refusee' | 'revoque' | 'inconnu' | 'hors_date'; scanne_le: string; controleur: string | null
}
export interface AccControleur { id: string; identifiant: string; nom: string; actif: boolean; cree_le: string }

export interface ResultatScan {
  statut: 'ok' | 'zone_refusee' | 'revoque' | 'inconnu' | 'hors_date'
  sens?: 'entree' | 'sortie'
  numero?: string; categorie?: string; modele?: Modele
  prenom?: string | null; nom?: string | null; place?: string | null
  zones?: string[]; zone_poste?: string | null
  dernier?: { sens: 'entree' | 'sortie'; le: string; poste: string | null } | null
}
export interface ContexteScan {
  id: string; nom: string; organisateur: string; lieu: string | null; aujourdhui: boolean; prochaine_date: string | null
  postes: { id: string; nom: string; zone: string | null }[]
}
export interface MoiAcces { controleur: boolean; nom: string | null; peut_scanner: boolean; gere: boolean }

export const useMoiAcces = (actif = true) => useQuery({
  queryKey: ['acc-moi'],
  enabled: actif,
  staleTime: 60_000,
  queryFn: async () => verifier(await supabase.rpc('acc_moi')) as MoiAcces,
})

export const useAccEvenements = () => useQuery({
  queryKey: ['acc-evenements'],
  queryFn: async () => verifier(await supabase.from('acc_evenements').select('*').order('cree_le', { ascending: false })) as AccEvenement[],
})

/** Tout le paramétrage d'un événement, en une fois. */
export const useAccEvenement = (id: string | undefined) => useQuery({
  queryKey: ['acc-evenement', id],
  enabled: !!id,
  queryFn: async () => {
    const [e, d, z, c, p] = await Promise.all([
      supabase.from('acc_evenements').select('*').eq('id', id!).single(),
      supabase.from('acc_dates').select('*').eq('evenement_id', id!).order('date'),
      supabase.from('acc_zones').select('*').eq('evenement_id', id!).order('ordre').order('nom'),
      supabase.from('acc_categories').select('*, zones:acc_categorie_zones(zone_id)').eq('evenement_id', id!).order('ordre').order('libelle'),
      supabase.from('acc_postes').select('*').eq('evenement_id', id!).order('nom'),
    ])
    return {
      evenement: verifier(e) as AccEvenement,
      dates: verifier(d) as AccDate[],
      zones: verifier(z) as AccZone[],
      categories: verifier(c) as AccCategorie[],
      postes: verifier(p) as AccPoste[],
    }
  },
})

/** Les badges d'un événement (par pages de 1 000 : au-delà, Supabase coupe). */
export const useAccBadges = (evenementId: string | undefined) => useQuery({
  queryKey: ['acc-badges', evenementId],
  enabled: !!evenementId,
  queryFn: async () => {
    const tous: AccBadge[] = []
    for (let de = 0; ; de += 1000) {
      const lot = verifier(await supabase.from('acc_badges').select('*').eq('evenement_id', evenementId!)
        .order('categorie_id').order('rang').range(de, de + 999)) as AccBadge[]
      tous.push(...lot)
      if (lot.length < 1000) return tous
    }
  },
})

export const useAccPassages = (evenementId: string | undefined) => useQuery({
  queryKey: ['acc-passages', evenementId],
  enabled: !!evenementId,
  refetchInterval: 15_000,
  queryFn: async () => {
    const tous: AccPassage[] = []
    for (let de = 0; de < 20000; de += 1000) {
      const lot = verifier(await supabase.from('acc_passages').select('id, badge_id, poste_id, sens, resultat, scanne_le, controleur')
        .eq('evenement_id', evenementId!).order('scanne_le', { ascending: false }).range(de, de + 999)) as AccPassage[]
      tous.push(...lot)
      if (lot.length < 1000) break
    }
    return tous
  },
})

export const useAccControleurs = () => useQuery({
  queryKey: ['acc-controleurs'],
  queryFn: async () => verifier(await supabase.from('acc_controleurs').select('id, identifiant, nom, actif, cree_le').order('cree_le')) as AccControleur[],
})

export const nomComplet = (b: { prenom?: string | null; nom?: string | null }) => [b.prenom, b.nom].filter(Boolean).join(' ')

/** Personnes à l'intérieur : badges dont le dernier passage accepté est une entrée. */
export function presents(passages: AccPassage[]) {
  const dernier = new Map<string, AccPassage>()
  for (const p of passages) {   // du plus récent au plus ancien
    if (p.resultat === 'ok' && p.badge_id && !dernier.has(p.badge_id)) dernier.set(p.badge_id, p)
  }
  return new Set([...dernier.values()].filter((p) => p.sens === 'entree').map((p) => p.badge_id!))
}

// ---------------------------------------------------------------------------
// PDF des badges à imprimer (A6, un badge par page, sur les maquettes KIIRAAY)
// ---------------------------------------------------------------------------
const MM = 72 / 25.4

/**
 * Fabrique le PDF des badges : la maquette de la catégorie en fond (à l'identique, en vecteurs),
 * le numéro en blanc dans le bandeau du bas, et le QR code (vectoriel, net à l'impression)
 * dans un carré blanc à droite. Rien n'est envoyé nulle part : tout se fait dans le navigateur.
 */
export async function pdfBadges(badges: (AccBadge & { modele: Modele })[]): Promise<Uint8Array> {
  const [{ PDFDocument, StandardFonts, rgb }, QRCode] = await Promise.all([import('pdf-lib'), import('qrcode')])
  const maquettes = await (await fetch('/maquettes-badges/badges-kiiraay.pdf')).arrayBuffer()
  const doc = await PDFDocument.create()
  doc.setTitle('Badges')
  doc.setCreator('Application AP2A')
  const fonds = await doc.embedPdf(maquettes, [0, 1, 2])
  // La maquette Presse est dans son propre fichier, chargé seulement s'il y a des badges presse :
  // le fichier des trois premières maquettes, et donc leurs badges, ne changent pas.
  if (badges.some((b) => b.modele === 'presse')) {
    const presse = await (await fetch('/maquettes-badges/badge-presse.pdf')).arrayBuffer()
    fonds.push(...(await doc.embedPdf(presse, [0])))
  }
  const police = await doc.embedFont(StandardFonts.HelveticaBold)
  const blanc = rgb(1, 1, 1)
  const noir = rgb(0, 0, 0)

  for (const b of badges) {
    const fond = fonds[PAGE_MODELE[b.modele]]
    const page = doc.addPage([fond.width, fond.height])
    page.drawPage(fond)
    const L = fond.width

    // Carré blanc du QR code : 25 mm de côté, à 4 mm du bord droit et à 2,8 mm du bas (marge de coupe).
    const cote = 25 * MM
    const x0 = L - cote - 4 * MM
    const y0 = 2.8 * MM
    page.drawRectangle({ x: x0, y: y0, width: cote, height: cote, color: blanc })
    const qr = QRCode.create(b.jeton, { errorCorrectionLevel: 'M' })
    const n = qr.modules.size
    const marge = 1.6 * MM          // zone de silence autour du code
    const m = (cote - 2 * marge) / n
    for (let r = 0; r < n; r++) {
      // Modules noirs d'une même ligne regroupés en bandes : fichier léger, rendu net.
      let debut = -1
      for (let c = 0; c <= n; c++) {
        const plein = c < n && qr.modules.get(r, c)
        if (plein && debut < 0) debut = c
        if (!plein && debut >= 0) {
          page.drawRectangle({ x: x0 + marge + debut * m, y: y0 + cote - marge - (r + 1) * m, width: (c - debut) * m + 0.05, height: m + 0.05, color: noir })
          debut = -1
        }
      }
    }

    // Numéro du badge, en grand, dans le bandeau du bas (22 mm de haut).
    const taille = 26
    page.drawText(b.numero, { x: 7 * MM, y: 7.6 * MM, size: taille, font: police, color: blanc })
    page.drawText('N° DE BADGE', { x: 7 * MM + 1, y: 7.6 * MM + taille * 0.85, size: 6.5, font: police, color: blanc, opacity: 0.85 })
  }
  return doc.save()
}

export function telechargerPdf(octets: Uint8Array, nom: string) {
  const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
