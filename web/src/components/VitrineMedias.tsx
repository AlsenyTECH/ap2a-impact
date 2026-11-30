import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Play, Volume2, VolumeX, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { apercuMedia, urlVitrine, type MediaVitrine } from '@/lib/vitrine'

const DUREE_DIAPO = 6000

/**
 * Fond du haut de page : courte vidéo muette en boucle si le bureau en a publié une,
 * sinon un diaporama des photos (fondu enchaîné et zoom lent). Seules la photo
 * affichée, la précédente (qui s'efface) et la suivante sont chargées.
 */
export function FondAccueil({ medias }: { medias: MediaVitrine[] }) {
  const [reduit, setReduit] = useState(false)
  const [i, setI] = useState(0)
  useEffect(() => { setReduit(window.matchMedia('(prefers-reduced-motion: reduce)').matches) }, [])
  const video = medias[0]?.type === 'video' ? medias[0] : null
  const photos = medias.filter((m) => m.type === 'photo' && m.chemin)
  const n = photos.length
  useEffect(() => {
    if (video || reduit || n < 2) return
    const t = window.setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % n) }, DUREE_DIAPO)
    return () => window.clearInterval(t)
  }, [video, reduit, n])
  const proches = new Set([i, (i + 1) % n, (i - 1 + n) % n])
  return (
    <div className="absolute inset-0 -z-20 overflow-hidden" aria-hidden>
      {video && !reduit ? (
        <video className="size-full object-cover" src={urlVitrine(video.chemin)!} poster={urlVitrine(video.apercu) ?? undefined} autoPlay muted loop playsInline preload="metadata" />
      ) : video ? (
        <img className="size-full object-cover" src={urlVitrine(video.apercu) ?? ''} alt="" />
      ) : (
        photos.map((m, k) => proches.has(k) ? (
          <img key={m.id} src={urlVitrine(m.chemin)!} alt="" decoding="async" fetchPriority={k === 0 ? 'high' : 'low'}
            className={cn('absolute inset-0 size-full object-cover transition-opacity duration-[1600ms] ease-in-out', k === i ? 'vitrine-zoom opacity-100' : 'opacity-0')} />
        ) : null)
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-v-nuit via-v-nuit/75 to-v-nuit/25" />
      <div className="absolute inset-0 bg-gradient-to-t from-v-nuit via-transparent to-v-nuit/60" />
    </div>
  )
}

/** Vidéo YouTube : seule la vignette est chargée tant qu'on ne clique pas (page rapide, pas de traceur). */
function YoutubeLeger({ id, titre }: { id: string; titre: string }) {
  const [lance, setLance] = useState(false)
  if (lance) {
    return (
      <iframe
        className="size-full"
        src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`}
        title={titre || 'Vidéo'}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    )
  }
  return (
    <button className="group relative size-full" onClick={() => setLance(true)} aria-label={`Lire la vidéo ${titre}`}>
      <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="size-full object-cover" />
      <BoutonLecture />
    </button>
  )
}

function BoutonLecture() {
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/10">
      <span className="relative flex size-20 items-center justify-center rounded-full bg-v-or text-v-nuit shadow-2xl transition group-hover:scale-110">
        <span className="absolute inset-0 animate-ping rounded-full bg-v-or/50" />
        <Play className="relative ml-1 size-8 fill-current" />
      </span>
    </span>
  )
}

/** Fichier vidéo : vignette puis lecture avec les contrôles du navigateur. */
function VideoFichier({ src, affiche, titre, vertical }: { src: string; affiche?: string | null; titre: string; vertical?: boolean }) {
  const [lance, setLance] = useState(false)
  if (lance) return <video className="size-full bg-black object-contain" src={src} poster={affiche ?? undefined} controls autoPlay playsInline />
  return (
    <button className="group relative size-full bg-v-nuit" onClick={() => setLance(true)} aria-label={`Lire la vidéo ${titre}`}>
      {affiche ? <img src={affiche} alt="" className={cn('size-full', vertical ? 'object-cover' : 'object-cover')} /> : null}
      <BoutonLecture />
    </button>
  )
}

function FilmAuto({ src, affiche }: { src: string; affiche: string | null }) {
  const [avecSon, setAvecSon] = useState(false)
  const ref = useRef<HTMLVideoElement>(null)
  if (avecSon) {
    return <div className="aspect-video overflow-hidden rounded-[1.75rem] bg-black shadow-2xl"><video ref={ref} className="size-full bg-black object-contain" src={src} poster={affiche ?? undefined} controls autoPlay playsInline /></div>
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-[1.75rem] bg-black shadow-2xl ring-1 ring-black/10">
      <VideoAuto src={src} affiche={affiche} className="size-full object-cover" />
      <button onClick={() => setAvecSon(true)} className="group absolute inset-0 flex items-end justify-start p-5" aria-label="Regarder le film avec le son">
        <span className="inline-flex items-center gap-2 rounded-full bg-v-or px-5 py-3 text-sm font-semibold text-v-nuit shadow-xl transition group-hover:scale-105">
          <Volume2 className="size-4" /> Regarder avec le son
        </span>
      </button>
    </div>
  )
}

/** Le film mis en avant : YouTube, fichier déposé par le bureau, ou le film court de l'association. */
export function LecteurFilm({ media, defaut }: { media?: MediaVitrine; defaut: { src: string; affiche: string; titre: string } }) {
  if (media?.type === 'youtube' && media.youtube_id) {
    return <div className="aspect-video overflow-hidden rounded-[1.75rem] bg-black shadow-2xl ring-1 ring-black/10"><YoutubeLeger id={media.youtube_id} titre={media.titre} /></div>
  }
  if (media?.type === 'video' && media.chemin) return <FilmAuto src={urlVitrine(media.chemin)!} affiche={urlVitrine(media.apercu)} />
  // Film vertical dans un cadre de téléphone.
  return (
    <div className="relative mx-auto w-[min(78vw,300px)]">
      <div className="vitrine-halo absolute -inset-10 -z-10 rounded-full bg-v-or/25 blur-3xl" />
      <div className="rounded-[2.6rem] bg-v-nuit-2 p-2.5 shadow-2xl ring-1 ring-white/10">
        <div className="relative aspect-[9/16] overflow-hidden rounded-[2.1rem] bg-black">
          <VideoFichier src={defaut.src} affiche={defaut.affiche} titre={defaut.titre} vertical />
          <span className="pointer-events-none absolute left-1/2 top-2 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
        </div>
      </div>
    </div>
  )
}

/** Galerie en mosaïque ; un clic ouvre la visionneuse plein écran. */
export function Galerie({ medias }: { medias: MediaVitrine[] }) {
  const [ouvert, setOuvert] = useState<number | null>(null)
  return (
    <>
      <div className="columns-2 gap-3 sm:gap-4 md:columns-3 [&>*]:mb-3 sm:[&>*]:mb-4">
        {medias.map((m, i) => (
          <button
            key={m.id}
            onClick={() => setOuvert(i)}
            className="group relative block w-full break-inside-avoid overflow-hidden rounded-2xl bg-v-papier-3 text-left shadow-sm ring-1 ring-black/5"
          >
            <img src={apercuMedia(m) ?? ''} alt={m.titre || m.legende || 'Action de l\'AP2A'} loading="lazy" className="w-full transition duration-700 group-hover:scale-105" />
            {m.type !== 'photo' ? <span className="absolute right-3 top-3 flex size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"><Play className="ml-0.5 size-4 fill-current" /></span> : null}
            {m.titre ? (
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10 text-sm font-semibold text-white opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
                {m.titre}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {ouvert !== null ? <Visionneuse medias={medias} index={ouvert} changer={setOuvert} /> : null}
    </>
  )
}

export function Visionneuse({ medias, index, changer }: { medias: MediaVitrine[]; index: number; changer: (i: number | null) => void }) {
  const m = medias[index]
  const aller = useCallback((d: number) => changer((index + d + medias.length) % medias.length), [index, medias.length, changer])
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') changer(null)
      if (e.key === 'ArrowRight') aller(1)
      if (e.key === 'ArrowLeft') aller(-1)
    }
    window.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', touche); document.body.style.overflow = avant }
  }, [aller, changer])
  const [depart, setDepart] = useState<number | null>(null)

  return (
    <div
      role="dialog"
      aria-modal
      aria-label={m.titre || 'Photo'}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white"
      onTouchStart={(e) => setDepart(e.touches[0].clientX)}
      onTouchEnd={(e) => { if (depart !== null) { const dx = e.changedTouches[0].clientX - depart; if (Math.abs(dx) > 50) aller(dx < 0 ? 1 : -1) } setDepart(null) }}
    >
      <div className="flex items-center justify-between p-3 text-sm text-white/70">
        <span>{index + 1} / {medias.length}</span>
        <button onClick={() => changer(null)} className="rounded-full p-2 hover:bg-white/10" aria-label="Fermer"><X /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-16" onClick={(e) => e.target === e.currentTarget && changer(null)}>
        {m.type === 'photo' ? (
          <img key={m.id} src={urlVitrine(m.chemin)!} alt={m.titre || m.legende || ''} className="max-h-full max-w-full animate-apparition rounded-lg object-contain" />
        ) : m.type === 'video' ? (
          <video key={m.id} src={urlVitrine(m.chemin)!} poster={urlVitrine(m.apercu) ?? undefined} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg" />
        ) : (
          <div className="aspect-video w-full max-w-5xl"><YoutubeLeger id={m.youtube_id!} titre={m.titre} /></div>
        )}
        {medias.length > 1 ? (
          <>
            <button onClick={() => aller(-1)} className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20 md:block" aria-label="Précédente"><ChevronLeft /></button>
            <button onClick={() => aller(1)} className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20 md:block" aria-label="Suivante"><ChevronRight /></button>
          </>
        ) : null}
      </div>
      {m.titre || m.legende ? (
        <div className="mx-auto w-full max-w-3xl p-4 text-center">
          {m.titre ? <div className="font-heading text-lg font-semibold">{m.titre}</div> : null}
          {m.legende ? <p className="mt-1 text-sm text-white/70">{m.legende}</p> : null}
        </div>
      ) : <div className="h-6" />}
    </div>
  )
}

/** Vignette légère d'une photo livrée avec le site (public/photos/mini), sinon l'aperçu normal. */
function vignette(m: MediaVitrine) {
  const u = apercuMedia(m) ?? ''
  return u.startsWith('/photos/') ? u.replace('/photos/', '/photos/mini/') : u
}

/**
 * Mur d'images : deux rangées qui défilent lentement en sens opposés (pause au survol) ;
 * un clic ouvre la photo en grand. Les vignettes (légères) sont toutes demandées dès que la
 * section approche de l'écran : le chargement différé du navigateur arrive trop tard sur une
 * bande qui défile de côté. Chaque vignette apparaît en fondu une fois prête.
 */
export function MurImages({ medias }: { medias: MediaVitrine[] }) {
  const [ouvert, setOuvert] = useState<number | null>(null)
  const [proche, setProche] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setProche(true); obs.disconnect() } }, { rootMargin: '1200px 0px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  const moitie = Math.ceil(medias.length / 2)
  const rangees = [medias.slice(0, moitie).map((m, i) => [m, i] as const), medias.slice(moitie).map((m, i) => [m, moitie + i] as const)]
  return (
    <>
      <div ref={ref} className="space-y-3 sm:space-y-4">
        {rangees.map((r, k) => (
          <div key={k} className="group flex overflow-hidden motion-reduce:overflow-x-auto">
            <div className={cn('vitrine-defile flex shrink-0 gap-3 pr-3 group-hover:[animation-play-state:paused] sm:gap-4 sm:pr-4', k === 1 && '[animation-direction:reverse]')}
              style={{ animationDuration: `${Math.max(40, r.length * 7)}s` }}>
              {[0, 1].flatMap((copie) => r.map(([m, i]) => (
                <button key={`${copie}-${m.id}`} onClick={() => setOuvert(i)} tabIndex={copie ? -1 : 0} aria-hidden={copie ? true : undefined}
                  className="relative aspect-[16/9] h-44 shrink-0 overflow-hidden rounded-xl bg-v-nuit-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v-or sm:h-60 lg:h-72">
                  {proche ? (
                    <img src={vignette(m)} alt={copie ? '' : (m.legende || m.titre || 'Action de l\'AP2A')} decoding="async"
                      onLoad={(e) => e.currentTarget.classList.remove('opacity-0')}
                      className="size-full object-cover opacity-0 transition duration-500 hover:scale-105" />
                  ) : null}
                </button>
              )))}
            </div>
          </div>
        ))}
      </div>
      {ouvert !== null ? <Visionneuse medias={medias} index={ouvert} changer={setOuvert} /> : null}
    </>
  )
}

/**
 * Vidéo qui se lance seule, sans le son (seul cas autorisé par les navigateurs), quand elle
 * est à l'écran, et se met en pause quand on l'a quittée. Rien n'est téléchargé avant
 * qu'elle approche de l'écran. Si le visiteur limite les animations, seule l'image reste.
 */
export function VideoAuto({ src, affiche, son = false, boucle = true, className, surFin }: {
  src: string; affiche?: string | null; son?: boolean; boucle?: boolean; className?: string; surFin?: () => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [proche, setProche] = useState(false)
  const [reduit] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => { if (ref.current) ref.current.muted = !son }, [son])
  useEffect(() => {
    const v = ref.current
    if (!v || reduit) return
    const pres = new IntersectionObserver(([e]) => { if (e.isIntersecting) setProche(true) }, { rootMargin: '300px' })
    const vue = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {})
      else v.pause()
    }, { threshold: 0.35 })
    pres.observe(v); vue.observe(v)
    return () => { pres.disconnect(); vue.disconnect() }
  }, [reduit, proche])
  if (reduit) return affiche ? <img src={affiche} alt="" className={className} /> : null
  return (
    <video ref={ref} className={className} src={proche ? src : undefined} poster={affiche ?? undefined}
      muted={!son} loop={boucle} playsInline preload="none" onEnded={surFin} aria-hidden />
  )
}

/** Bouton son, en surimpression sur une vidéo. */
export function BoutonSon({ actif, basculer, className }: { actif: boolean; basculer: () => void; className?: string }) {
  return (
    <button onClick={basculer} aria-label={actif ? 'Couper le son' : 'Activer le son'} aria-pressed={actif}
      className={cn('inline-flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-v-or', className)}>
      {actif ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {actif ? 'Son activé' : 'Activer le son'}
    </button>
  )
}
