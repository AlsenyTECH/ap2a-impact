import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Moon, Palette, Sun,
  ArrowRight, ArrowUpRight, Award, BadgeCheck, Droplets, Eye, GraduationCap, HandHeart, HeartPulse, Instagram,
  Landmark, Menu, Quote, ShieldCheck, Sparkles, Trophy, UsersRound, X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import logo from '@/assets/logo_AP2A.jpeg'
import illusHero from '@/assets/illustrations/hero-communaute.svg'
import illusFormation from '@/assets/illustrations/formation.svg'
import illusFemmes from '@/assets/illustrations/femmes.svg'
import illusSante from '@/assets/illustrations/sante.svg'
import illusJeunesse from '@/assets/illustrations/jeunesse.svg'
import illusCadre from '@/assets/illustrations/cadre-de-vie.svg'
import illusCitoyennete from '@/assets/illustrations/citoyennete.svg'
import bleuHero from '@/assets/illustrations/ap2a/hero-communaute.svg'
import bleuFormation from '@/assets/illustrations/ap2a/formation.svg'
import bleuFemmes from '@/assets/illustrations/ap2a/femmes.svg'
import bleuSante from '@/assets/illustrations/ap2a/sante.svg'
import bleuJeunesse from '@/assets/illustrations/ap2a/jeunesse.svg'
import bleuCadre from '@/assets/illustrations/ap2a/cadre-de-vie.svg'
import bleuCitoyennete from '@/assets/illustrations/ap2a/citoyennete.svg'
import { FondAccueil, Galerie, LecteurFilm } from '@/components/VitrineMedias'
import { choisirMode, choisirTheme, useMode, useTheme } from '@/lib/theme'
import { MEDIAS_PAR_DEFAUT, melanger, urlVitrine, useMediasVitrine, type EmplacementMedia } from '@/lib/vitrine'

/** Coordonnées publiques de l'association (à compléter par le bureau). */
const INSTAGRAM = 'https://www.instagram.com/ap2a_sn/'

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

/** Mots qui se succèdent dans le titre. */
function MotsAlternes({ mots }: { mots: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % mots.length), 2600); return () => clearInterval(t) }, [mots.length])
  return (
    <span className="relative inline-block min-w-[6.5ch] text-v-or">
      <span key={i} className="inline-block" style={{ animation: 'vitrine-mot 2.6s ease-in-out both' }}>{mots[i]}</span>
    </span>
  )
}

/** Motif géométrique discret, inspiré des tissus wax. */
function Motif({ className, couleur = '#ffffff', cle = 'blanc' }: { className?: string; couleur?: string; cle?: string }) {
  return (
    <svg aria-hidden className={className} width="100%" height="100%">
      <defs>
        <pattern id={`motif-${cle}`} width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="14" cy="14" r="3" style={{ fill: couleur }} />
          <path d="M28 0 L56 28 L28 56 L0 28 Z" fill="none" style={{ stroke: couleur }} strokeWidth="1" />
          <circle cx="42" cy="42" r="8" fill="none" style={{ stroke: couleur }} strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#motif-${cle})`} />
    </svg>
  )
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
    icone: GraduationCap, titre: 'Formation professionnelle', illus: illusFormation, couleur: 'var(--v-vert)',
    texte: 'Des formations qualifiantes qui ouvrent un métier : électricité bâtiment, maintenance mécanique, plomberie… avec un titre de qualification et un kit pour démarrer.',
    chiffre: '50 jeunes', legende: 'formés et équipés de kits d\'insertion',
  },
  {
    icone: HandHeart, titre: 'Autonomie des femmes', illus: illusFemmes, couleur: '#b4561f',
    texte: 'Former, certifier et financer les groupements de femmes : la certification devient un passeport vers l\'autonomie financière.',
    chiffre: '700 femmes', legende: 'ont reçu leur attestation de formation',
  },
  {
    icone: HeartPulse, titre: 'Santé', illus: illusSante, couleur: '#a3264a',
    texte: 'Des campagnes de dépistage et de soins au plus près des habitants, en particulier des personnes âgées, avec prise en charge chirurgicale.',
    chiffre: '280 dépistés', legende: 'et 85 opérés de la cataracte en un week-end',
  },
  {
    icone: Trophy, titre: 'Jeunesse et sport', illus: illusJeunesse, couleur: '#8a6a10',
    texte: 'Soutenir les associations sportives et culturelles (ASC) qui font vivre les quartiers et encadrent la jeunesse.',
    chiffre: '+20 M FCFA', legende: 'mobilisés pour le sport et l\'avenir de la jeunesse',
  },
  {
    icone: Droplets, titre: 'Cadre de vie', illus: illusCadre, couleur: '#0b5cad',
    texte: 'Face aux inondations récurrentes : aide d\'urgence aux sinistrés, motopompes pour les unités, et concertation entre habitants et experts sur l\'assainissement.',
    chiffre: '50 motopompes', legende: 'remises pour lutter contre les inondations',
  },
  {
    icone: UsersRound, titre: 'Citoyenneté', illus: illusCitoyennete, couleur: '#4b3a8f',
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

const BLEUS = new Map([
  [illusHero, bleuHero], [illusFormation, bleuFormation], [illusFemmes, bleuFemmes], [illusSante, bleuSante],
  [illusJeunesse, bleuJeunesse], [illusCadre, bleuCadre], [illusCitoyennete, bleuCitoyennete],
])

export function Vitrine({ connecte = false }: { connecte?: boolean }) {
  // Couleurs (bleu AP2A ou vert) et affichage (clair ou sombre), au choix du visiteur.
  const theme = useTheme()
  const { sombre } = useMode()
  const illus = (u: string) => (theme === 'ap2a' ? BLEUS.get(u) ?? u : u)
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
  ] as [number, string][]).filter(([n]) => n > 0) : []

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

  const liens: [string, string][] = [
    ['#mission', 'Mission'], ['#actions', 'Nos actions'], ['#film', 'En vidéo'],
    ...(galerie.length ? [['#images', 'En images'] as [string, string]] : []),
    ['#fondatrice', 'La fondatrice'], ['#rejoindre', 'Nous rejoindre'],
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

      {/* ---------------- Accroche ---------------- */}
      <section id="haut" className="relative isolate overflow-hidden bg-v-nuit text-white">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,var(--v-vert-clair)_0%,transparent_55%),radial-gradient(ellipse_at_bottom_left,var(--v-vert-fonce)_0%,transparent_60%)]" />
        {fonds.length ? <FondAccueil medias={fonds} /> : null}
        <Motif className="absolute inset-0 -z-10 opacity-[0.06]" />
        <div className="vitrine-halo absolute -right-32 top-24 -z-10 size-[30rem] rounded-full bg-v-or/20 blur-3xl" />
        <div className="vitrine-flotte absolute right-[8%] top-[22%] -z-10 hidden size-28 rounded-full border-[10px] border-v-or/40 md:block" />
        <div className="vitrine-flotte absolute bottom-[18%] right-[30%] -z-10 hidden size-12 rotate-45 rounded-lg bg-v-or/30 md:block" style={{ animationDelay: '-3s' }} />

        <div className="mx-auto grid max-w-7xl gap-12 px-5 pb-14 pt-32 md:px-8 md:pb-16 md:pt-40 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div>
            <Apparait>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur">
                <Sparkles className="size-3.5 text-v-or" /> Association de développement communautaire · Dakar, Sénégal
              </span>
            </Apparait>
            <Apparait delai={120}>
              <h1 className="mt-6 font-heading text-white text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
                Ensemble, faire des Parcelles une cité où il fait <span className="text-v-or">bon vivre</span>.
              </h1>
            </Apparait>
            <Apparait delai={240}>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/80">
                L'AP2A — Association Parcelles Assainies en Action — agit pour <b className="text-white">former, soigner et rendre autonomes</b> les jeunes,
                les femmes et les familles de la commune, avec des résultats mesurés et suivis dans la durée.
              </p>
            </Apparait>
            <Apparait delai={360}>
              <p className="mt-6 font-heading text-2xl font-semibold sm:text-3xl">
                Nous agissons pour <MotsAlternes mots={['former.', 'soigner.', 'équiper.', 'financer.', 'assainir.', 'rassembler.']} />
              </p>
            </Apparait>
            <Apparait delai={480} className="mt-9 flex flex-wrap gap-3">
              <a href="#rejoindre" className="inline-flex items-center gap-2 rounded-full bg-v-or px-6 py-3.5 font-semibold text-v-nuit shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:bg-v-or-clair">
                Nous soutenir <HandHeart className="size-5" />
              </a>
              <a href="#actions" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 font-semibold text-white transition hover:bg-white/10">
                Découvrir nos actions <ArrowRight className="size-5" />
              </a>
            </Apparait>
          </div>

          {/* Illustration et compteurs flottants */}
          <Apparait delai={300} className="relative mx-auto w-full max-w-xl">
            <div className="relative">
              <div className="absolute inset-[6%] rounded-full border-[14px] border-v-or/15" />
              <img src={illus(illusHero)} alt="Des habitants des Parcelles Assainies, jeunes, femmes et aînés, avancent ensemble" className="relative w-full drop-shadow-2xl" />
              <div className="vitrine-flotte absolute -left-2 top-[8%] rounded-2xl border border-white/15 bg-v-nuit/80 px-4 py-3 shadow-2xl backdrop-blur-md sm:-left-6">
                <div className="font-heading text-3xl font-bold text-white"><Compteur valeur={50} /></div>
                <div className="text-xs font-semibold text-v-or">jeunes formés et équipés</div>
              </div>
              <div className="vitrine-flotte absolute -right-1 bottom-[14%] rounded-2xl border border-white/15 bg-v-nuit/80 px-4 py-3 shadow-2xl backdrop-blur-md sm:-right-4" style={{ animationDelay: '-4.5s' }}>
                <div className="font-heading text-3xl font-bold text-v-or"><Compteur valeur={85} /></div>
                <div className="text-xs font-semibold text-white">opérés de la cataracte</div>
              </div>
            </div>
          </Apparait>
        </div>

        {/* Chiffres clés */}
        <div className="mx-auto max-w-7xl px-5 pb-12 md:px-8">
          <Apparait>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 md:grid-cols-4">
              {REPERES.map((r) => (
                <div key={r.libelle} className="bg-v-nuit/90 p-5 backdrop-blur md:p-6">
                  <div className="font-heading text-4xl font-bold text-white md:text-5xl"><Compteur valeur={r.valeur} suffixe={r.suffixe} /></div>
                  <div className="mt-1 text-sm font-semibold text-v-or">{r.libelle}</div>
                  <div className="mt-0.5 text-xs leading-snug text-white/60">{r.detail}</div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-white/45">Chiffres rapportés par la presse sénégalaise (APS, Dakaractu, PressAfrik), 2026.</p>
          </Apparait>
        </div>

        {/* Bandeau défilant */}
        <div className="border-y border-white/10 bg-v-nuit-2 py-4">
          <div className="flex overflow-hidden">
            <div className="vitrine-defile flex shrink-0 gap-10 whitespace-nowrap pr-10 font-heading text-lg font-semibold text-white/70">
              {[...Array(2)].flatMap((_, k) => ['Formation professionnelle', 'Autonomie des femmes', 'Santé de proximité', 'Jeunesse et sport', 'Lutte contre les inondations', 'Citoyenneté', 'Suivi des bénéficiaires'].map((t) => (
                <span key={`${k}-${t}`} className="inline-flex items-center gap-10">{t}<span className="size-2 rounded-full bg-v-or" /></span>
              )))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Mission ---------------- */}
      <section id="mission" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 md:px-8 md:py-28">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <Apparait>
            <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">Notre mission</span>
            <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">Donner à chacun les moyens de se prendre en main.</h2>
            <p className="mt-5 text-lg leading-relaxed text-v-texte">
              Aux Parcelles Assainies, l'AP2A mise sur la <b>formation professionnelle</b> et l'<b>autonomisation des jeunes, des femmes et des personnes
              vivant avec un handicap</b>, tout en améliorant le <b>cadre de vie</b> des familles. Son plan d'action couvre quatre piliers et s'étend
              désormais à d'autres communes.
            </p>
          </Apparait>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              [HeartPulse, 'Santé', 'Dépistages, soins et prise en charge, au plus près des habitants.'],
              [GraduationCap, 'Éducation', 'Accompagner les élèves et les établissements du quartier.'],
              [Award, 'Formation', 'Des métiers concrets, des titres de qualification reconnus.'],
              [HandHeart, 'Autonomisation', 'Financements et kits pour lancer une activité génératrice de revenus.'],
            ].map(([Icone, t, d], i) => {
              const I = Icone as typeof HeartPulse
              return (
                <Apparait key={t as string} delai={i * 100}>
                  <div className="group h-full rounded-3xl border border-border bg-card p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-v-vert/30 hover:shadow-xl">
                    <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-v-papier-3 text-v-vert transition group-hover:bg-v-vert group-hover:text-white"><I className="size-6" /></span>
                    <h3 className="mt-4 font-heading text-xl font-bold">{t as string}</h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{d as string}</p>
                  </div>
                </Apparait>
              )
            })}
          </div>
        </div>
      </section>

      {/* ---------------- Actions ---------------- */}
      <section id="actions" className="scroll-mt-20 bg-v-papier-2 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Apparait className="max-w-2xl">
            <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">Nos actions</span>
            <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">Sur le terrain, des résultats concrets.</h2>
            <p className="mt-4 text-lg text-v-texte">Six domaines d'intervention, une même exigence : que chaque action change durablement une vie.</p>
          </Apparait>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {DOMAINES.map((d, i) => (
              <Apparait key={d.titre} delai={(i % 3) * 110}>
                <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-black/5 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl">
                  <div className="relative overflow-hidden bg-v-papier px-6 pt-6">
                    <img src={illus(d.illus)} alt="" loading="lazy" className="mx-auto aspect-[4/3] w-full object-contain transition duration-700 group-hover:scale-[1.04]" />
                    <span className="absolute left-5 top-5 inline-flex size-11 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: d.couleur }}><d.icone className="size-5" /></span>
                  </div>
                  <div className="flex flex-1 flex-col p-7 pt-5">
                  <h3 className="font-heading text-2xl font-bold">{d.titre}</h3>
                  <p className="mt-2 flex-1 leading-relaxed text-muted-foreground">{d.texte}</p>
                  <div className="mt-6 border-t border-border pt-4">
                    <div className="font-heading text-3xl font-bold" style={{ color: d.couleur }}>{d.chiffre}</div>
                    <div className="text-sm text-muted-foreground">{d.legende}</div>
                  </div>
                  </div>
                </article>
              </Apparait>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Film ---------------- */}
      <section id="film" className="relative isolate scroll-mt-20 overflow-hidden py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-8 lg:grid-cols-[1fr_1.1fr]">
          <Apparait>
            <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">En vidéo</span>
            <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">{film?.titre || 'L\'AP2A en action'}</h2>
            <p className="mt-4 text-lg leading-relaxed text-v-texte">
              {film?.legende || 'Formations certifiantes, groupements de femmes, campagnes de santé, lutte contre les inondations : découvrez en images ce que l\'association accomplit avec les habitants des Parcelles Assainies.'}
            </p>
            <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 font-semibold text-v-vert hover:gap-3">
              <Instagram className="size-5" /> Plus de vidéos sur @ap2a_sn <ArrowUpRight className="size-4" />
            </a>
          </Apparait>
          <Apparait delai={150}>
            <LecteurFilm media={film} defaut={{ src: '/ap2a-promo.mp4', affiche: '/ap2a-promo-apercu.webp', titre: 'L\'AP2A en 30 secondes' }} />
          </Apparait>
        </div>
      </section>

      {/* ---------------- Galerie ---------------- */}
      {galerie.length ? (
        <section id="images" className="scroll-mt-20 bg-v-papier-2 py-20 md:py-28">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <Apparait className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">En images</span>
                <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl">Sur le terrain, avec les habitants.</h2>
              </div>
              <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-v-vert/30 px-4 py-2 text-sm font-semibold text-v-vert hover:bg-card">
                <Instagram className="size-4" /> Toutes nos photos
              </a>
            </Apparait>
            <Galerie medias={galerie} />
          </div>
        </section>
      ) : null}

      {/* ---------------- Fondatrice ---------------- */}
      <section id="fondatrice" className="relative isolate scroll-mt-20 overflow-hidden bg-v-nuit py-20 text-white md:py-28">
        <Motif className="absolute inset-0 -z-10 opacity-[0.05]" couleur="var(--v-or)" cle="or" />
        <div className="mx-auto grid max-w-7xl gap-14 px-5 md:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <Apparait className="lg:sticky lg:top-24 lg:self-start">
            <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-or">La fondatrice</span>
            <h2 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight text-white md:text-5xl">Fatou Kiné Diakhaté</h2>
            <p className="mt-2 text-lg text-white/75">Première femme Directrice de Cabinet adjointe du Président de la République du Sénégal</p>

            {/* Portrait typographique */}
            <div className="relative mt-10 aspect-[4/5] max-w-sm overflow-hidden rounded-[2rem] bg-gradient-to-br from-v-vert-clair via-v-vert-profond to-v-nuit-2 shadow-2xl ring-1 ring-white/10">
              {portrait ? (
                <>
                  <img src={urlVitrine(portrait.chemin)!} alt="Fatou Kiné Diakhaté, fondatrice de l'AP2A" className="absolute inset-0 size-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-v-nuit via-transparent to-transparent" />
                </>
              ) : (
              <>
              <Motif className="absolute inset-0 opacity-10" couleur="var(--v-or)" cle="or" />
              <div className="vitrine-halo absolute left-1/2 top-1/3 size-56 -translate-x-1/2 rounded-full bg-v-or/25 blur-2xl" />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="flex size-40 items-center justify-center rounded-full border-4 border-v-or bg-v-nuit/60 font-heading text-6xl font-bold tracking-tight text-v-or shadow-xl">FKD</div>
                <div className="mt-6 text-center">
                  <div className="font-heading text-xl font-semibold">Fatou Kiné Diakhaté</div>
                  <div className="text-sm text-white/70">Fondatrice de l'AP2A</div>
                </div>
              </div>
              </>
              )}
              <div className="absolute bottom-5 left-5 right-5 flex items-center gap-2 rounded-2xl bg-black/30 px-4 py-3 text-xs backdrop-blur">
                <Landmark className="size-4 shrink-0 text-v-or" /> Nommée le 12 mai 2024 — une première dans l'histoire du Sénégal
              </div>
            </div>
          </Apparait>

          <div>
            <Apparait>
              <figure className="relative rounded-[2rem] bg-white/[0.06] p-8 ring-1 ring-white/10 md:p-10">
                <Quote className="absolute -top-5 left-8 size-10 rounded-xl bg-v-or p-2 text-v-nuit" />
                <blockquote className="font-heading text-2xl font-semibold leading-snug md:text-3xl">
                  « Refaire des Parcelles cette cité assainie où il fait bon vivre. »
                </blockquote>
                <figcaption className="mt-4 text-sm text-white/65">L'ambition portée par Fatou Kiné Diakhaté pour la commune (PressAfrik, 2026).</figcaption>
              </figure>
            </Apparait>
            <Apparait delai={100}>
              <p className="mt-8 text-lg leading-relaxed text-white/80">
                Économiste et financière de formation, passée par de grandes banques françaises puis par l'Agence française de développement,
                Fatou Kiné Diakhaté met son expertise du financement de projets au service de sa commune. Femme de terrain, elle est aux côtés
                des familles sinistrées lors des inondations, des femmes qui reçoivent leur certification, des jeunes qui démarrent leur métier.
              </p>
            </Apparait>
            <ol className="relative mt-10 space-y-7 border-l-2 border-white/15 pl-8">
              {PARCOURS.map((p, i) => (
                <Apparait key={p.titre} delai={i * 90}>
                  <li className="relative">
                    <span className="absolute -left-[41px] top-1 flex size-5 items-center justify-center rounded-full bg-v-or ring-4 ring-v-nuit"><span className="size-1.5 rounded-full bg-v-nuit" /></span>
                    <div className="text-xs font-bold uppercase tracking-wider text-v-or">{p.quand}</div>
                    <div className="mt-0.5 font-heading text-xl font-semibold">{p.titre}</div>
                    <p className="mt-1 leading-relaxed text-white/70">{p.texte}</p>
                  </li>
                </Apparait>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------------- Méthode ---------------- */}
      <section id="methode" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 md:px-8 md:py-28">
        <Apparait className="mx-auto max-w-2xl text-center">
          <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">Notre méthode</span>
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

        {enDirect.length ? (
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
            <span className="text-sm font-bold uppercase tracking-[0.18em] text-v-vert">Agir avec nous</span>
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
    </div>
  )
}
