import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Moon, Palette, Sun,
  ArrowRight, ArrowUpRight, BadgeCheck, Droplets, Eye, GraduationCap, HandHeart, HeartPulse, Instagram,
  Download, Landmark, MapPin, Menu, Play, Smartphone, ShieldCheck, Trophy, UsersRound, X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import logo from '@/assets/logo_AP2A.jpeg'
import { FondAccueil, LecteurFilm, MurImages, Visionneuse } from '@/components/VitrineMedias'
import { RENDEZ_VOUS, REALISATIONS, TEMPS_FORTS, couverture, mediasRealisation } from '@/lib/realisations'
import { choisirMode, choisirTheme, useMode, useTheme } from '@/lib/theme'
import { MEDIAS_PAR_DEFAUT, melanger, urlVitrine, useMediasVitrine, type EmplacementMedia, type MediaVitrine } from '@/lib/vitrine'

/** Coordonnées publiques de l'association (à compléter par le bureau). */
const INSTAGRAM = 'https://www.instagram.com/ap2a_sn/'

/** Le film au format vertical, pour les téléphones et le partage sur WhatsApp. */
const FILM_VERTICAL: MediaVitrine = {
  id: 'film-vertical', type: 'video', emplacement: 'video', chemin: '/video/ap2a-film-vertical.mp4', apercu: '/video/ap2a-film-vertical.webp',
  youtube_id: null, titre: 'Une année d\'actions, en une minute', legende: 'Version verticale, à partager sur WhatsApp et TikTok.', ordre: 0, publie: true, cree_le: '2026-11-30',
}

/* ------------------------------------------------------------------ */
/* Petits outils d'animation                                          */
/* ------------------------------------------------------------------ */

/** Fait apparaître un bloc quand il entre à l'écran. */
function Apparait({ children, className, delai = 0 }: { children: ReactNode; className?: string; delai?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [vu, setVu] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVu(true); obs.disconnect() } }, { threshold: 0.15 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return <div ref={ref} className={cn('vitrine-apparait', vu && 'visible', className)} style={{ transitionDelay: `${delai}ms` }}>{children}</div>
}

/** Nombre qui défile jusqu'à sa valeur quand il devient visible. */
function Compteur({ valeur, suffixe = '', duree = 1800 }: { valeur: number; suffixe?: string; duree?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      obs.disconnect()
      const debut = performance.now()
      const pas = (t: number) => {
        const p = Math.min(1, (t - debut) / duree)
        setN(Math.round(valeur * (1 - Math.pow(1 - p, 3))))
        if (p < 1) raf = requestAnimationFrame(pas)
      }
      raf = requestAnimationFrame(pas)
    }, { threshold: 0.4 })
    obs.observe(el)
    return () => { obs.disconnect(); cancelAnimationFrame(raf) }
  }, [valeur, duree])
  return <span ref={ref} className="tabular-nums">{n.toLocaleString('fr-FR')}{suffixe}</span>
}

/* ------------------------------------------------------------------ */
/* Contenu (faits rapportés par la presse sénégalaise)                */
/* ------------------------------------------------------------------ */

const REPERES = [
  { valeur: 875, suffixe: '', libelle: 'personnes formées', detail: 'en 13 sessions de formation' },
  { valeur: 700, suffixe: '', libelle: 'femmes certifiées', detail: 'des groupements des Parcelles Assainies' },
  { valeur: 60, suffixe: '', libelle: 'groupements de femmes', detail: 'accompagnés et financés' },
  { valeur: 280, suffixe: '', libelle: 'personnes dépistées', detail: 'lors de la campagne contre la cataracte' },
]

const DOMAINES = [
  {
    icone: GraduationCap, titre: 'Formation professionnelle', couleur: 'var(--v-vert)',
    texte: 'Des formations qualifiantes qui ouvrent un métier : électricité bâtiment, maintenance mécanique, plomberie… avec un titre de qualification et un kit pour démarrer.',
    chiffre: '50 jeunes', legende: 'formés et équipés de kits d\'insertion',
  },
  {
    icone: HandHeart, titre: 'Autonomie des femmes', couleur: '#b4561f',
    texte: 'Former, certifier et financer les groupements de femmes : la certification devient un passeport vers l\'autonomie financière.',
    chiffre: '700 femmes', legende: 'ont reçu leur attestation de formation',
  },
  {
    icone: HeartPulse, titre: 'Santé', couleur: '#a3264a',
    texte: 'Des campagnes de dépistage et de soins au plus près des habitants, en particulier des personnes âgées, avec prise en charge chirurgicale.',
    chiffre: '280 dépistés', legende: 'et 85 opérés de la cataracte en un week-end',
  },
  {
    icone: Trophy, titre: 'Jeunesse et sport', couleur: '#8a6a10',
    texte: 'Soutenir les associations sportives et culturelles (ASC) qui font vivre les quartiers et encadrent la jeunesse.',
    chiffre: '+20 M FCFA', legende: 'mobilisés pour le sport et l\'avenir de la jeunesse',
  },
  {
    icone: Droplets, titre: 'Cadre de vie', couleur: '#0b5cad',
    texte: 'Face aux inondations récurrentes : aide d\'urgence aux sinistrés, motopompes pour les unités, et concertation entre habitants et experts sur l\'assainissement.',
    chiffre: '50 motopompes', legende: 'remises pour lutter contre les inondations',
  },
  {
    icone: UsersRound, titre: 'Citoyenneté', couleur: '#4b3a8f',
    texte: 'Mobiliser les délégués de quartier, les associations et les habitants des vingt-six unités autour de projets communautaires concrets.',
    chiffre: 'Toutes les unités', legende: 'des Parcelles Assainies, et au-delà',
  },
]

const PARCOURS = [
  { quand: 'Les débuts', titre: 'Baccalauréat scientifique', texte: 'Au Groupe scolaire Marie Dior Sarr, à Dakar.' },
  { quand: 'Études en France', titre: 'Économie, banque et finance', texte: 'BTS banque-finance-assurance, licence d\'économie et finance à Paris 8, puis masters en économie internationale et en gestion des risques bancaires à l\'Université Sorbonne Paris Nord.' },
  { quand: 'Carrière', titre: 'De la banque au développement', texte: 'La Banque Postale, Société Générale, Crédit Agricole CIB, puis l\'Agence française de développement : gestion financière des projets, contrôle qualité, innovation financière.' },
  { quand: '12 mai 2024', titre: 'Une première historique', texte: 'Nommée Directrice de Cabinet adjointe du Président de la République : la première femme à occuper ce poste au Sénégal.' },
  { quand: 'Sur le terrain', titre: 'Fondatrice de l\'AP2A', texte: 'Elle porte l\'association aux Parcelles Assainies : formation, santé, autonomie des femmes, jeunesse et cadre de vie.' },
]

const METHODE = [
  { n: '01', titre: 'Identifier', texte: 'Repérer avec les quartiers les personnes, ménages et groupements qui en ont le plus besoin.' },
  { n: '02', titre: 'Former et équiper', texte: 'Formations certifiantes avec nos partenaires, kits d\'insertion, soins, financements.' },
  { n: '03', titre: 'Suivre', texte: 'Chaque bénéficiaire est suivi à 3, 6 et 12 mois : a-t-il trouvé un emploi, lancé son activité ?' },
  { n: '04', titre: 'Rendre compte', texte: 'Des rapports chiffrés et vérifiables pour nos partenaires et bailleurs.' },
]

interface Chiffres { actions: number; personnes: number; femmes: number; jeunes: number; certificats: number; kits: number; valeur_remise: number; seances: number; membres: number; partenaires: number }

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */


export function Vitrine({ connecte = false }: { connecte?: boolean }) {
  // Couleurs (bleu AP2A ou vert) et affichage (clair ou sombre), au choix du visiteur.
  const theme = useTheme()
  const { sombre } = useMode()
  const [menu, setMenu] = useState(false)
  const [defile, setDefile] = useState(false)
  useEffect(() => {
    const f = () => setDefile(window.scrollY > 40)
    f()
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  useEffect(() => { document.title = 'AP2A — Association Parcelles Assainies en Action' }, [])

  const { data: chiffres } = useQuery({
    queryKey: ['chiffres-publics'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('chiffres_publics')
      if (error) throw error
      return data as Chiffres
    },
    staleTime: 5 * 60 * 1000,
  })
  const enDirect = chiffres ? ([
    [chiffres.personnes, 'personnes accompagnées'],
    [chiffres.actions, 'actions menées'],
    [chiffres.seances, 'séances de formation'],
    [chiffres.kits, 'kits remis'],
    [chiffres.certificats, 'certificats délivrés'],
    [chiffres.partenaires, 'partenaires'],
  ] as [number, string][]).filter(([n]) => n >= 10) : []

  const { data: publies = [] } = useMediasVitrine()
  // Pour chaque emplacement : ce que le bureau a publié, sinon les médias livrés avec le site.
  const du = (e: EmplacementMedia) => {
    const l = publies.filter((m) => m.emplacement === e)
    return l.length ? l : MEDIAS_PAR_DEFAUT.filter((m) => m.emplacement === e)
  }
  const fonds = du('accueil')
  // Un ordre différent à chaque visite pour la galerie.
  const [graine] = useState(() => Math.random())
  const film = du('video')[0]
  // La galerie additionne les photos du bureau et celles livrées avec le site.
  const galerie = melanger([...publies.filter((m) => m.emplacement === 'galerie'), ...MEDIAS_PAR_DEFAUT.filter((m) => m.emplacement === 'galerie')], graine)
  const portrait = du('fondatrice').find((m) => m.type === 'photo')
  const urlPortrait = urlVitrine(portrait?.chemin) ?? '/photos/ministre-rouge.webp'
  const [filmOuvert, setFilmOuvert] = useState(false)
  const [visio, setVisio] = useState<{ medias: MediaVitrine[]; i: number } | null>(null)

  const liens: [string, string][] = [
    ['#temps-forts', 'Temps forts'], ['#realisations', 'Réalisations'], ['#ministre', 'La ministre'],
    ['#film', 'Le film'], ['#images', 'Images'], ['#rejoindre', 'Nous rejoindre'],
  ]
  const espace = connecte ? '/' : '/connexion'

  return (
    <div className="min-h-dvh scroll-smooth bg-v-papier text-foreground [font-feature-settings:'ss01']">
      {/* ---------------- Navigation ---------------- */}
      <header className={cn('fixed inset-x-0 top-0 z-50 transition-all duration-300', defile ? 'bg-v-nuit/95 shadow-lg backdrop-blur' : 'bg-transparent')}>
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3.5 sm:gap-3 sm:px-5 md:px-8">
          <a href="#haut" className="flex shrink-0 items-center gap-2.5">
            <img src={logo} alt="" className="h-10 w-14 rounded-lg bg-white object-contain p-1" />
            <span className="leading-tight text-white">
              <span className="block font-heading text-lg font-bold tracking-tight">AP2A</span>
              <span className="hidden text-[11px] text-white/70 sm:block">Parcelles Assainies en Action</span>
            </span>
          </a>
          <nav className="ml-auto hidden items-center gap-1 lg:flex">
            {liens.map(([h, l]) => <a key={h} href={h} className="rounded-full px-3.5 py-2 text-sm font-medium text-white/85 transition hover:bg-white/10 hover:text-white">{l}</a>)}
          </nav>
          <Link to={espace} className="ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-v-or px-3.5 py-2 text-sm font-semibold text-v-nuit shadow transition hover:bg-v-or-clair sm:px-4 lg:ml-3">
            <span className="min-[400px]:hidden">{connecte ? 'Appli' : 'Membres'}</span>
            <span className="hidden min-[400px]:inline sm:hidden">{connecte ? 'Application' : 'Espace membres'}</span>
            <span className="hidden sm:inline">{connecte ? 'Retour à l\'application' : 'Espace membres'}</span> <ArrowRight className="size-4" />
          </Link>
          <button onClick={() => choisirTheme(theme === 'ap2a' ? 'parcelles' : 'ap2a')} className="hidden rounded-full p-2 text-white/85 sm:inline-flex hover:bg-white/10 hover:text-white"
            title={theme === 'ap2a' ? 'Couleurs : vert des Parcelles' : 'Couleurs : bleu AP2A'} aria-label="Changer les couleurs"><Palette className="size-5" /></button>
          <button onClick={() => choisirMode(sombre ? 'clair' : 'sombre')} className="-ml-2 hidden rounded-full p-2 text-white/85 sm:inline-flex hover:bg-white/10 hover:text-white"
            title={sombre ? 'Affichage clair' : 'Affichage sombre'} aria-label={sombre ? 'Affichage clair' : 'Affichage sombre'}>{sombre ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
          <button className="rounded-lg p-2 text-white lg:hidden" onClick={() => setMenu(!menu)} aria-label="Menu">{menu ? <X /> : <Menu />}</button>
        </div>
        {menu ? (
          <nav className="mx-4 mb-3 grid rounded-2xl bg-v-nuit p-2 shadow-xl lg:hidden">
            {liens.map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)} className="rounded-xl px-4 py-3 text-white/90 hover:bg-white/10">{l}</a>)}
            <div className="mt-1 flex gap-2 border-t border-white/10 px-2 pt-3 sm:hidden">
              <button onClick={() => choisirTheme(theme === 'ap2a' ? 'parcelles' : 'ap2a')} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-sm text-white/90 hover:bg-white/10">
                <Palette className="size-4" /> {theme === 'ap2a' ? 'Vert' : 'Bleu AP2A'}
              </button>
              <button onClick={() => choisirMode(sombre ? 'clair' : 'sombre')} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-sm text-white/90 hover:bg-white/10">
                {sombre ? <Sun className="size-4" /> : <Moon className="size-4" />} {sombre ? 'Clair' : 'Sombre'}
              </button>
            </div>
          </nav>
        ) : null}
      </header>

      {/* ---------------- Haut de page : la vidéo du terrain ---------------- */}
      <section id="haut" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-v-nuit text-white">
        {fonds.length ? <FondAccueil medias={fonds} /> : null}
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-5 pb-10 pt-32 md:px-8 md:pb-14">
          <div className="max-w-4xl">
            <Apparait>
              <a href="#ministre" className="inline-flex items-center gap-3 rounded-full bg-black/35 py-1.5 pl-1.5 pr-4 text-sm text-white backdrop-blur transition hover:bg-black/50">
                <img src={urlPortrait} alt="" className="size-9 rounded-full object-cover object-top" />
                <span><b className="font-semibold">Fatou Kiné Diakhaté</b><span className="text-white/75">, fondatrice de l'AP2A</span></span>
              </a>
            </Apparait>
            <Apparait delai={120}>
              <h1 className="mt-6 text-balance font-heading text-[clamp(2.7rem,7.2vw,6.6rem)] font-bold leading-[0.94] tracking-[-0.02em] text-white">
                Au service des Parcelles Assainies, sur le terrain.
              </h1>
            </Apparait>
            <Apparait delai={240}>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85 md:text-xl">
                Kits scolaires dans les vingt unités, jeunes formés et équipés, femmes certifiées, familles soutenues face aux inondations :
                l'AP2A agit avec les habitants, et rend compte de chaque action.
              </p>
            </Apparait>
            <Apparait delai={360} className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => setFilmOuvert(true)} className="inline-flex items-center gap-2.5 rounded-full bg-v-or py-3 pl-3 pr-6 font-semibold text-v-nuit shadow-lg shadow-black/30 transition hover:bg-v-or-clair focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <span className="flex size-9 items-center justify-center rounded-full bg-v-nuit text-v-or"><Play className="ml-0.5 size-4 fill-current" /></span>
                Regarder le film (1 min)
              </button>
              <a href="#temps-forts" className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-black/20 px-6 py-3 font-semibold text-white backdrop-blur transition hover:bg-white/10">
                Voir les réalisations
              </a>
            </Apparait>
          </div>
        </div>
        <div className="border-t border-white/15 bg-v-nuit/75 backdrop-blur-md">
          <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 px-5 md:grid-cols-4 md:px-8">
            {REPERES.map((r) => (
              <div key={r.libelle} className="py-5 md:py-6">
                <dd className="font-heading text-3xl font-bold text-white md:text-4xl"><Compteur valeur={r.valeur} suffixe={r.suffixe} /></dd>
                <dt className="mt-0.5 text-sm text-white/70">{r.libelle}, {r.detail}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------- Trois temps forts ---------------- */}
      <section id="temps-forts" className="scroll-mt-16 bg-v-papier py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Apparait className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl font-heading text-[clamp(2.4rem,5vw,4rem)] font-bold leading-[1] tracking-[-0.02em]">Trois temps forts de l'année.</h2>
            <p className="max-w-md text-lg leading-relaxed text-v-texte">Chacun en vidéo courte, à regarder ici ou à partager sur WhatsApp.</p>
          </Apparait>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {TEMPS_FORTS.map((r, k) => {
              const medias = mediasRealisation(r)
              const nbVideos = r.videos?.length ?? 0
              return (
                <Apparait key={r.id} delai={k * 120}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-v-nuit text-white shadow-xl">
                    <button onClick={() => setVisio({ medias, i: 0 })} aria-label={`Regarder la vidéo : ${r.titre}`}
                      className="relative block aspect-[4/5] w-full overflow-hidden text-left focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-v-or">
                      <img src={couverture(r)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" />
                      <span className="absolute inset-0 bg-gradient-to-t from-v-nuit via-v-nuit/40 to-transparent" />
                      <span className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                        <Play className="size-3.5 fill-current" /> Vidéo de {r.videos?.[0].duree}
                      </span>
                      <span className="absolute right-5 top-1/3 flex size-16 items-center justify-center rounded-full bg-v-or text-v-nuit opacity-90 shadow-2xl transition group-hover:scale-110 group-hover:opacity-100">
                        <Play className="ml-1 size-7 fill-current" />
                      </span>
                      <span className="absolute inset-x-0 bottom-0 p-6">
                        <span className="block text-sm font-semibold text-v-or">{r.quand}</span>
                        <span className="mt-1 block font-heading text-2xl font-bold leading-tight md:text-[1.7rem]">{r.titre}</span>
                        {r.chiffre ? (
                          <span className="mt-4 block">
                            <span className="block font-heading text-3xl font-bold leading-none">{r.chiffre.valeur}</span>
                            <span className="mt-1 block text-sm text-white/75">{r.chiffre.libelle}</span>
                          </span>
                        ) : null}
                      </span>
                    </button>
                    <div className="flex flex-1 flex-col gap-4 p-6 pt-5">
                      <p className="flex-1 text-[15px] leading-relaxed text-white/75">{r.texte}</p>
                      <div className="flex flex-wrap gap-2">
                        {r.photos.length ? (
                          <button onClick={() => setVisio({ medias, i: nbVideos })} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
                            Voir les {r.photos.length} photos
                          </button>
                        ) : null}
                        {r.videos?.slice(1).map((v, j) => (
                          <button key={v.f} onClick={() => setVisio({ medias, i: j + 1 })} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
                            {v.legende}
                          </button>
                        ))}
                      </div>
                    </div>
                  </article>
                </Apparait>
              )
            })}
          </div>
        </div>
      </section>

      {/* ---------------- Toute l'année ---------------- */}
      <section id="realisations" className="scroll-mt-16 bg-v-papier-2 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Apparait className="max-w-3xl">
            <h2 className="font-heading text-[clamp(2.2rem,4.5vw,3.6rem)] font-bold leading-[1.02] tracking-[-0.02em]">Et tout au long de l'année.</h2>
            <p className="mt-4 text-lg text-v-texte">Touchez une réalisation pour ouvrir ses photos.</p>
          </Apparait>
          <ol className="mt-12 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {REALISATIONS.map((r) => {
              const medias = mediasRealisation(r)
              return (
                <li key={r.id}>
                  <button onClick={() => setVisio({ medias, i: 0 })} aria-label={`Voir les photos : ${r.titre}`}
                    className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-v-nuit-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v-vert">
                    <img src={couverture(r)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                    <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-v-nuit">{r.quand}</span>
                    <span className="absolute inset-x-0 bottom-0 p-5 text-white">
                      <span className="block font-heading text-xl font-bold leading-tight">{r.titre}</span>
                      <span className="mt-1 flex items-center gap-1.5 text-sm text-white/80"><MapPin className="size-3.5 shrink-0" /> {r.lieu}</span>
                    </span>
                    <span className="absolute right-4 top-4 rounded-full bg-black/50 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{r.photos.length} photos</span>
                  </button>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{r.texte}</p>
                  {r.chiffre ? <p className="mt-2 font-heading text-lg font-bold text-v-vert">{r.chiffre.valeur} <span className="font-sans text-sm font-normal text-muted-foreground">{r.chiffre.libelle}</span></p> : null}
                </li>
              )
            })}
          </ol>

          <Apparait className="mt-16">
            <div className="grid items-center gap-6 overflow-hidden rounded-[1.75rem] bg-v-nuit p-5 text-white sm:grid-cols-[11rem_1fr] sm:p-6 md:gap-10">
              <button onClick={() => setVisio({ medias: [{ id: 'affiche-rdv', type: 'photo', emplacement: 'galerie', chemin: RENDEZ_VOUS.affiche, apercu: null, youtube_id: null, titre: RENDEZ_VOUS.titre, legende: `${RENDEZ_VOUS.quand}, ${RENDEZ_VOUS.lieu}.`, ordre: 0, publie: true, cree_le: '2026-11-30' }], i: 0 })}
                className="mx-auto block w-40 overflow-hidden rounded-xl shadow-xl sm:w-full" aria-label="Voir l'affiche en grand">
                <img src={RENDEZ_VOUS.affiche} alt={`Affiche : ${RENDEZ_VOUS.titre}`} loading="lazy" className="w-full" />
              </button>
              <div>
                <div className="text-sm font-semibold text-v-or">Dernier rendez-vous, {RENDEZ_VOUS.quand.toLowerCase()}, {RENDEZ_VOUS.lieu.toLowerCase()}</div>
                <h3 className="mt-2 font-heading text-2xl font-bold text-white md:text-3xl">{RENDEZ_VOUS.titre}</h3>
                <p className="mt-3 max-w-2xl leading-relaxed text-white/75">{RENDEZ_VOUS.texte}</p>
              </div>
            </div>
          </Apparait>
        </div>
      </section>

      {/* ---------------- La ministre ---------------- */}
      <section id="ministre" className="scroll-mt-16 overflow-hidden bg-v-papier py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 md:px-8 lg:grid-cols-[1fr_1.05fr] lg:items-start lg:gap-20">
          <Apparait className="relative mx-auto w-full max-w-md lg:sticky lg:top-24">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-v-nuit shadow-2xl">
              <img src={urlPortrait} alt="Fatou Kiné Diakhaté" loading="lazy" className="size-full object-cover object-top" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-6 pt-20 text-white">
                <div className="flex items-center gap-2 text-sm"><Landmark className="size-4 shrink-0 text-v-or" /> Nommée le 12 mai 2024, une première au Sénégal</div>
              </div>
            </div>
            <img src="/photos/sos-portrait.webp" alt="Fatou Kiné Diakhaté en visite" loading="lazy"
              className="absolute -bottom-10 -right-4 hidden aspect-[4/5] w-40 rounded-2xl object-cover shadow-2xl ring-8 ring-v-papier sm:block md:-right-12 md:w-48" />
          </Apparait>
          <div>
            <Apparait>
              <h2 className="font-heading text-[clamp(2.6rem,5.5vw,4.6rem)] font-bold leading-[0.98] tracking-[-0.02em]">Fatou Kiné Diakhaté</h2>
              <p className="mt-4 text-xl text-v-texte">Directrice de Cabinet adjointe du Président de la République, première femme à ce poste, Ambassadrice des régies de quartier du Sénégal et fondatrice de l'AP2A.</p>
            </Apparait>
            <Apparait delai={100}>
              <blockquote className="mt-10 border-l-4 border-v-vert pl-6 font-heading text-2xl font-semibold leading-snug md:text-3xl">
                « Refaire des Parcelles cette cité assainie où il fait bon vivre. »
              </blockquote>
              <p className="mt-6 text-lg leading-relaxed text-v-texte">
                Économiste et financière, passée par de grandes banques françaises puis par l'Agence française de développement,
                elle met son expérience du financement de projets au service de sa commune. On la retrouve auprès des familles sinistrées
                lors des inondations, des femmes qui reçoivent leur certification, des élèves à la rentrée.
              </p>
            </Apparait>
            <ol className="mt-10 space-y-6 border-l-2 border-v-vert/25 pl-7">
              {PARCOURS.map((p) => (
                <li key={p.titre} className="relative">
                  <span className="absolute -left-[35px] top-1.5 size-3 rounded-full bg-v-vert ring-4 ring-v-papier" />
                  <div className="text-sm font-semibold text-v-vert">{p.quand}</div>
                  <div className="font-heading text-lg font-semibold">{p.titre}</div>
                  <p className="mt-0.5 leading-relaxed text-muted-foreground">{p.texte}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------------- Le film ---------------- */}
      <section id="film" className="scroll-mt-16 bg-v-nuit py-20 text-white md:py-24">
        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <Apparait className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="max-w-2xl font-heading text-4xl font-bold leading-tight tracking-tight text-white md:text-5xl">{film?.titre || 'Une année d\'actions, en une minute'}</h2>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setVisio({ medias: [FILM_VERTICAL], i: 0 })} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-semibold hover:bg-white/10">
                <Smartphone className="size-4" /> Version téléphone
              </button>
              <a href={FILM_VERTICAL.chemin!} download="AP2A-une-annee-d-actions.mp4" className="inline-flex items-center gap-2 rounded-full bg-v-or px-4 py-2 text-sm font-semibold text-v-nuit hover:bg-v-or-clair">
                <Download className="size-4" /> Télécharger pour WhatsApp
              </a>
            </div>
          </Apparait>
          <Apparait delai={100}>
            <LecteurFilm media={film} defaut={{ src: '/video/ap2a-film.mp4', affiche: '/photos/yeumbeul-arrivee.webp', titre: 'Une année d\'actions' }} />
          </Apparait>
        </div>
      </section>

      {/* ---------------- Domaines, en chiffres ---------------- */}
      <section id="actions" className="scroll-mt-16 bg-v-papier-2 py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Apparait className="max-w-2xl">
            <h2 className="font-heading text-3xl font-bold leading-tight tracking-tight md:text-4xl">Six domaines, des résultats mesurés.</h2>
          </Apparait>
          <dl className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {DOMAINES.map((d) => (
              <div key={d.titre} className="flex gap-4 bg-card p-6">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: d.couleur }}><d.icone className="size-5" /></span>
                <div>
                  <dt className="text-sm font-semibold text-muted-foreground">{d.titre}</dt>
                  <dd className="mt-1 font-heading text-3xl font-bold" style={{ color: d.couleur }}>{d.chiffre}</dd>
                  <dd className="text-sm leading-snug text-muted-foreground">{d.legende}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------- Toutes les images ---------------- */}
      <section id="images" className="scroll-mt-16 overflow-hidden bg-v-nuit py-20 text-white md:py-24">
        <div className="mx-auto mb-10 flex max-w-7xl flex-wrap items-end justify-between gap-4 px-5 md:px-8">
          <h2 className="font-heading text-4xl font-bold leading-tight tracking-tight text-white md:text-5xl">Les images du terrain</h2>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">
            <Instagram className="size-4" /> Suivre @ap2a_sn
          </a>
        </div>
        <MurImages medias={galerie} />
      </section>

      {/* ---------------- Méthode ---------------- */}
      <section id="methode" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 md:px-8 md:py-28">
        <Apparait className="mx-auto max-w-2xl text-center">
          <span className="text-base font-semibold text-v-vert">Notre méthode</span>
          <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">Transparence et suivi, à chaque étape.</h2>
          <p className="mt-4 text-lg text-v-texte">
            Chaque action, chaque bénéficiaire et chaque franc remis sont enregistrés dans notre application de suivi.
            Nos partenaires savent précisément ce que devient leur soutien.
          </p>
        </Apparait>
        <div className="mt-14 grid gap-5 md:grid-cols-4">
          {METHODE.map((m, i) => (
            <Apparait key={m.n} delai={i * 120}>
              <div className="relative h-full rounded-3xl border border-border bg-card p-7">
                <div className="font-heading text-5xl font-bold text-v-papier-3">{m.n}</div>
                <h3 className="mt-2 font-heading text-xl font-bold">{m.titre}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{m.texte}</p>
                {i < METHODE.length - 1 ? <ArrowRight className="absolute -right-4 top-1/2 hidden size-7 -translate-y-1/2 rounded-full bg-v-vert p-1.5 text-white md:block" /> : null}
              </div>
            </Apparait>
          ))}
        </div>

        {/* Montré seulement quand l'application a assez de données pour impressionner. */}
        {enDirect.length >= 3 ? (
          <Apparait className="mt-14">
            <div className="rounded-[2rem] bg-gradient-to-br from-v-vert to-v-nuit p-8 text-white md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-v-or"><span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-v-or opacity-75" /><span className="relative inline-flex size-2.5 rounded-full bg-v-or" /></span> En direct de notre application</div>
                  <h3 className="mt-1 font-heading text-2xl font-bold text-white md:text-3xl">L'impact suivi au jour le jour</h3>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs"><Eye className="size-3.5" /> Totaux anonymes, mis à jour en temps réel</div>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
                {enDirect.map(([n, l]) => (
                  <div key={l}>
                    <div className="font-heading text-4xl font-bold"><Compteur valeur={n} /></div>
                    <div className="text-sm text-white/70">{l}</div>
                  </div>
                ))}
              </div>
            </div>
          </Apparait>
        ) : null}
      </section>

      {/* ---------------- Nous rejoindre ---------------- */}
      <section id="rejoindre" className="scroll-mt-20 bg-v-papier-2 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Apparait className="max-w-2xl">
            <span className="text-base font-semibold text-v-vert">Agir avec nous</span>
            <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">Chacun peut faire avancer les Parcelles.</h2>
          </Apparait>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              [UsersRound, 'Devenir membre', 'Rejoignez une équipe engagée et participez aux actions sur le terrain.', 'Écrire à l\'AP2A'],
              [ShieldCheck, 'Devenir partenaire', 'Centres de formation, structures de santé, entreprises : construisons ensemble des programmes mesurables.', 'Proposer un partenariat'],
              [HandHeart, 'Soutenir un projet', 'Un kit, une formation, une opération : votre soutien est suivi et vous en recevez le rapport.', 'Nous contacter'],
            ].map(([Icone, t, d, cta], i) => {
              const I = Icone as typeof UsersRound
              return (
                <Apparait key={t as string} delai={i * 110}>
                  <div className="flex h-full flex-col rounded-3xl bg-card p-7 shadow-sm ring-1 ring-black/5">
                    <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-v-nuit text-v-or"><I className="size-6" /></span>
                    <h3 className="mt-5 font-heading text-2xl font-bold">{t as string}</h3>
                    <p className="mt-2 flex-1 leading-relaxed text-muted-foreground">{d as string}</p>
                    <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-v-vert hover:gap-2.5">{cta as string} <ArrowUpRight className="size-4" /></a>
                  </div>
                </Apparait>
              )
            })}
          </div>

          <Apparait className="mt-10">
            <a href={INSTAGRAM} target="_blank" rel="noreferrer"
              className="group flex flex-col items-start justify-between gap-5 overflow-hidden rounded-[2rem] bg-gradient-to-r from-[#833ab4] via-[#e1306c] to-[#f77737] p-8 text-white shadow-xl md:flex-row md:items-center md:p-10">
              <div className="flex items-center gap-4">
                <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-white/20"><Instagram className="size-7" /></span>
                <div>
                  <div className="font-heading text-2xl font-bold md:text-3xl">Suivez-nous sur Instagram</div>
                  <div className="text-white/85">@ap2a_sn — nos actions en images, au fil des jours</div>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-semibold text-[#c13584] transition group-hover:gap-3">Voir le compte <ArrowUpRight className="size-5" /></span>
            </a>
          </Apparait>
        </div>
      </section>

      {/* ---------------- Pied de page ---------------- */}
      <footer className="bg-v-nuit-2 text-white/70">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-[1.5fr_1fr_1fr] md:px-8">
          <div>
            <div className="flex items-center gap-3">
              <img src={logo} alt="" className="h-11 w-14 rounded-lg bg-white object-contain p-1" />
              <div>
                <div className="font-heading text-lg font-bold text-white">AP2A</div>
                <div className="text-sm">Association Parcelles Assainies en Action</div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed">Parcelles Assainies, Dakar — Sénégal. Formation, santé, autonomie des femmes, jeunesse et cadre de vie.</p>
          </div>
          <div className="text-sm">
            <div className="mb-3 font-semibold text-white">L'association</div>
            {liens.map(([h, l]) => <a key={h} href={h} className="block py-1 hover:text-white">{l}</a>)}
          </div>
          <div className="text-sm">
            <div className="mb-3 font-semibold text-white">Accès</div>
            <Link to={espace} className="flex items-center gap-1.5 py-1 hover:text-white"><BadgeCheck className="size-4" /> {connecte ? 'Retour à l\'application' : 'Espace membres et partenaires'}</Link>
            <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 py-1 hover:text-white"><Instagram className="size-4" /> Instagram</a>
          </div>
        </div>
        <div className="border-t border-white/10 px-5 py-5 text-center text-xs text-white/45">
          © {new Date().getFullYear()} AP2A — Association Parcelles Assainies en Action. Les données personnelles des bénéficiaires ne sont jamais publiées.
        </div>
      </footer>
      {filmOuvert && film ? <Visionneuse medias={[film]} index={0} changer={() => setFilmOuvert(false)} /> : null}
      {visio ? <Visionneuse medias={visio.medias} index={visio.i} changer={(i) => setVisio(i === null ? null : { ...visio, i })} /> : null}
    </div>
  )
}
