import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

/**
 * Médias de la page publique : photos et vidéos déposées par le bureau
 * dans le compartiment public « vitrine », publiées quand il le décide.
 */
export type EmplacementMedia = 'galerie' | 'accueil' | 'video' | 'fondatrice'
export interface MediaVitrine {
  id: string
  type: 'photo' | 'video' | 'youtube'
  emplacement: EmplacementMedia
  chemin: string | null
  apercu: string | null
  youtube_id: string | null
  titre: string
  legende: string
  ordre: number
  publie: boolean
  cree_le: string
}

export const LIBELLES_EMPLACEMENT: Record<EmplacementMedia, string> = {
  galerie: 'Galerie de photos',
  accueil: 'Fond du haut de page',
  video: 'Film mis en avant',
  fondatrice: 'Portrait de la fondatrice',
}

const BASE = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/storage/v1/object/public/vitrine/`
// Un chemin commençant par « / » désigne un fichier livré avec le site (médias par défaut).
export const urlVitrine = (chemin: string | null | undefined) => (chemin ? (chemin.startsWith('/') ? chemin : BASE + chemin) : null)

/** Médias livrés avec le site, montrés tant que le bureau n'a rien publié au même emplacement. */
const defaut = (n: number, emplacement: EmplacementMedia, fichier: string, titre: string, legende = ''): MediaVitrine => ({
  id: `defaut-${emplacement}-${fichier}`, type: 'photo', emplacement, chemin: `/vitrine/${fichier}.webp`, apercu: null, youtube_id: null,
  titre, legende, ordre: 1000 + n, publie: true, cree_le: '2026-11-28',
})
export const MEDIAS_PAR_DEFAUT: MediaVitrine[] = [
  // Diaporama du haut de page (photos en largeur).
  ...['yeumbeul-nuit', 'kits-assemblee', 'femmes-15aout', 'jeunes-09aout', 'ouakam-femmes', 'kits-table', 'accueil-ancien']
    .map((f, n) => defaut(n, 'accueil', f, '')),
  defaut(0, 'fondatrice', 'fondatrice-sourire', 'Fatou Kiné Diakhaté'),
  defaut(1, 'galerie', 'kits-table', 'Remise des kits scolaires', 'Cartables et fournitures prêts à être remis aux élèves — 1er novembre 2026.'),
  defaut(2, 'galerie', 'mass-terrain', 'Aux côtés des familles sinistrées', 'Opération contre les inondations : la fondatrice sur le terrain avec les habitants.'),
  defaut(3, 'galerie', 'femmes-15aout', 'Autonomisation économique des femmes', 'Rencontre d\'accompagnement des femmes — 15 août 2026.'),
  defaut(4, 'galerie', 'kits-assemblee', 'Rentrée scolaire avec les familles', 'Les parents, les aînés et les bénévoles réunis pour la remise des kits.'),
  defaut(5, 'galerie', 'fondatrice-applaudit', 'Jeunes formés et équipés', 'Remise des titres de qualification et des kits d\'installation — 9 août 2026.'),
  defaut(6, 'galerie', 'ouakam-femmes', 'Avec la Fédération des femmes de Ouakam', '12 septembre 2026.'),
  defaut(7, 'galerie', 'mass-autorites', 'Avec les autorités locales', 'Opération d\'assainissement menée avec l\'administration.'),
  defaut(8, 'galerie', 'jeunes-09aout', 'Les bénéficiaires au rendez-vous', 'Cérémonie du 9 août 2026, salon d\'honneur du stade Léopold Sédar Senghor.'),
  defaut(9, 'galerie', 'accueil-ancien', 'À l\'écoute des anciens', 'Échanges avec les notables du quartier.'),
  defaut(10, 'galerie', 'yeumbeul-nuit', 'Village planétaire de Yeumbeul', 'Une soirée avec les habitants — novembre 2026.'),
]

/** Mélange stable pour une visite : même ordre tant que la graine ne change pas. */
export function melanger<T extends { id: string }>(liste: T[], graine: number): T[] {
  const poids = (id: string) => {
    let h = Math.floor(graine * 2 ** 31) ^ 0x9e3779b9
    for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 0x5bd1e995) ^ (h >>> 15)
    return h >>> 0
  }
  return [...liste].sort((a, b) => poids(a.id) - poids(b.id))
}

/** Image d'aperçu d'un média (photo, vignette de vidéo ou de YouTube). */
export function apercuMedia(m: MediaVitrine) {
  if (m.type === 'photo') return urlVitrine(m.chemin)
  if (m.type === 'youtube') return `https://i.ytimg.com/vi/${m.youtube_id}/hqdefault.jpg`
  return urlVitrine(m.apercu)
}

/** Identifiant d'une vidéo YouTube à partir d'un lien (watch, youtu.be, shorts, embed). */
export function idYoutube(lien: string): string | null {
  const t = lien.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t
  try {
    const u = new URL(t)
    const hote = u.hostname.replace(/^(www\.|m\.)/, '')
    let id: string | null = null
    if (hote === 'youtu.be') id = u.pathname.slice(1)
    else if (hote === 'youtube.com' || hote === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ?? null
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

/** Réduit une photo (2000 px max, WebP) avant l'envoi : page rapide même en 3G. */
export async function reduirePhoto(fichier: File, max = 2000): Promise<Blob> {
  const image = await createImageBitmap(fichier)
  const r = Math.min(1, max / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * r)
  canvas.height = Math.round(image.height * r)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image illisible'))), 'image/webp', 0.85))
}

/** Vignette d'une vidéo : l'image à 1 s (ou au début si elle est plus courte). */
export function vignetteVideo(fichier: File): Promise<Blob> {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(fichier)
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.src = url
    const fin = (e?: Error, b?: Blob | null) => { URL.revokeObjectURL(url); if (b) ok(b); else ko(e ?? new Error('Vidéo illisible')) }
    v.onerror = () => fin(new Error('Format de vidéo non lu par ce navigateur (utilisez du MP4)'))
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 2) }
    v.onseeked = () => {
      const r = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(v.videoWidth * r)
      c.height = Math.round(v.videoHeight * r)
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
      c.toBlob((b) => fin(undefined, b), 'image/webp', 0.8)
    }
  })
}

export const TAILLE_MAX = 50 * 1024 * 1024
const COLONNES_PUBLIQUES = 'id,type,emplacement,chemin,apercu,youtube_id,titre,legende,ordre,publie,cree_le'

/** Envoie un fichier dans « vitrine » sous un nom aléatoire ; renvoie le chemin. */
export async function deposer(blob: Blob, extension: 'webp' | 'mp4' | 'webm' | 'jpg' | 'png', type: string) {
  const chemin = `${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('vitrine').upload(chemin, blob, { contentType: type, cacheControl: '3600' })
  if (error) throw error
  return chemin
}

/** Médias publiés (page publique) ou tous (écran de gestion du bureau). */
export const useMediasVitrine = (tous = false) => useQuery({
  queryKey: ['vitrine-medias', tous],
  staleTime: tous ? 0 : 5 * 60 * 1000,
  queryFn: async () => {
    // Le public ne lit que les colonnes affichées (pas l'auteur).
    let q = supabase.from('vitrine_medias').select(tous ? '*' : COLONNES_PUBLIQUES).order('emplacement').order('ordre').order('cree_le')
    if (!tous) q = q.eq('publie', true)
    const { data, error } = await q
    if (error) throw error
    return data as unknown as MediaVitrine[]
  },
})
