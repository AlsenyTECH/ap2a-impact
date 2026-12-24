import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { BarChart3, History, BellRing, CalendarCheck, CalendarHeart, Handshake, Home, ImagePlay, Landmark, MessageCircle, ListChecks, LogOut, Menu, Moon, Package, Palette, Sun, Shapes, ShieldCheck, Target, Ticket, UsersRound, X } from 'lucide-react'
import { MonProfil } from '@/components/MonProfil'
import { BandeauHorsLigne } from '@/components/BandeauHorsLigne'
import { useAuth } from '@/lib/auth'
import { nomRole, type Permission } from '@/lib/droits'
import { choisirMode, choisirTheme, useMode, useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/design'
import logo from '@/assets/logo_AP2A.jpeg'

type Lien = { vers: string; libelle: string; icone: typeof Home; droit?: Permission | Permission[] }
const GROUPES: { titre: string; liens: Lien[] }[] = [
  {
    titre: 'Pilotage',
    liens: [
      { vers: '/', libelle: 'Accueil', icone: Home },
      { vers: '/actions', libelle: 'Actions', icone: CalendarCheck },
      { vers: '/suivis', libelle: 'Suivis', icone: ListChecks },
      { vers: '/evenements', libelle: 'Événements', icone: CalendarHeart },
      { vers: '/rappels', libelle: 'Rappels à envoyer', icone: MessageCircle },
      { vers: '/impact', libelle: 'Impact', icone: BarChart3 },
      { vers: '/acces', libelle: "Contrôle d'accès", icone: Ticket, droit: ['acces.gerer', 'acces.scanner'] },
    ],
  },
  {
    titre: 'Répertoire',
    liens: [
      { vers: '/cibles', libelle: 'Cibles', icone: Target },
      { vers: '/membres', libelle: 'Membres', icone: UsersRound },
      { vers: '/partenaires', libelle: 'Partenaires', icone: Handshake },
      { vers: '/kits', libelle: 'Kits et stock', icone: Package },
    ],
  },
  {
    titre: 'Réglages',
    liens: [
      { vers: '/categories', libelle: 'Catégories', icone: Shapes },
      { vers: '/roles', libelle: 'Rôles et droits', icone: ShieldCheck, droit: 'roles.gerer' },
      { vers: '/journal', libelle: 'Historique', icone: History, droit: 'journal.voir' },
      { vers: '/reglages-rappels', libelle: 'Rappels', icone: BellRing, droit: 'rappels.voir' },
      { vers: '/medias', libelle: 'Médias du site', icone: ImagePlay, droit: 'vitrine.gerer' },
      { vers: '/association', libelle: "L'association", icone: Landmark },
    ],
  },
]
const TOUS: Lien[] = GROUPES.flatMap((g) => g.liens)
// Barre du bas sur téléphone : les 5 écrans du quotidien.
const BAS = ['/', '/cibles', '/actions', '/suivis', '/impact'].map((v) => TOUS.find((l) => l.vers === v)!)

export function Layout() {
  const { membre, deconnecter, peut } = useAuth()
  // Les réglages réservés n'apparaissent qu'à qui a le droit correspondant.
  const visible = (l: Lien) => !l.droit || (Array.isArray(l.droit) ? l.droit.some(peut) : peut(l.droit))
  const theme = useTheme()
  const autreTheme = theme === 'ap2a' ? 'parcelles' : 'ap2a'
  const libelleTheme = theme === 'ap2a' ? 'Passer au vert des Parcelles' : 'Passer au bleu AP2A'
  const { sombre } = useMode()
  const libelleMode = sombre ? 'Passer en mode clair' : 'Passer en mode sombre'
  const [profil, setProfil] = useState(false)
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="min-h-dvh bg-background md:flex">
      {/* Ordinateur : barre latérale */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex items-center gap-3 px-5 pb-6 pt-6">
          <img src={logo} alt="" className="h-10 w-14 rounded-lg bg-white object-contain p-1" />
          <div className="leading-tight">
            <div className="font-heading text-lg font-semibold">AP2A</div>
            <div className="text-[11px] text-sidebar-muted">Parcelles Assainies en Action</div>
          </div>
        </div>
        <nav className="defilement-fin flex-1 space-y-6 overflow-y-auto px-3">
          {GROUPES.map((g) => (
            <div key={g.titre}>
              <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/80">{g.titre}</div>
              <div className="space-y-0.5">
                {g.liens.filter(visible).map(({ vers, libelle, icone: Icone }) => (
                  <NavLink
                    key={vers}
                    to={vers}
                    end={vers === '/'}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive ? 'bg-sidebar-active text-white' : 'text-sidebar-foreground/75 hover:bg-white/5 hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-marque" /> : null}
                        <Icone className={cn('size-[18px]', isActive ? 'text-marque' : 'text-sidebar-muted group-hover:text-white')} />
                        {libelle}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="m-3 flex items-center gap-1 rounded-xl bg-white/5 p-1.5">
          <button onClick={() => setProfil(true)} title="Mon profil et mes rappels" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5 text-left hover:bg-white/10">
            {membre ? <Avatar prenom={membre.prenom} nom={membre.nom} taille="sm" /> : null}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium">{membre?.prenom} {membre?.nom}</div>
              <div className="truncate text-[11px] text-sidebar-muted">{membre ? `${nomRole(membre)} · ${membre.numero_adherent}` : ''}</div>
            </div>
          </button>
          <button onClick={() => choisirTheme(autreTheme)} title={libelleTheme} aria-label={libelleTheme} className="rounded-lg p-2 text-sidebar-muted hover:bg-white/10 hover:text-white">
            <Palette className="size-4" />
          </button>
          <button onClick={() => choisirMode(sombre ? 'clair' : 'sombre')} title={libelleMode} aria-label={libelleMode} className="rounded-lg p-2 text-sidebar-muted hover:bg-white/10 hover:text-white">
            {sombre ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button onClick={deconnecter} title="Se déconnecter" className="rounded-lg p-2 text-sidebar-muted hover:bg-white/10 hover:text-white">
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>

      {/* Téléphone : barre du haut */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/85 px-4 py-2.5 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-2.5">
          <img src={logo} alt="" className="h-8 w-11 rounded-md bg-white object-contain" />
          <span className="font-heading text-lg font-semibold">AP2A</span>
        </div>
        <button onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu} className="-mr-2 rounded-lg p-2 text-muted-foreground hover:bg-muted">
          {menu ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        {menu ? (
          <>
            <div className="fixed inset-0 top-[57px] bg-black/20" onClick={() => setMenu(false)} />
            <div className="absolute right-3 top-full z-40 mt-2 max-h-[calc(100dvh-57px-5.5rem-env(safe-area-inset-bottom))] w-64 animate-apparition overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-2 shadow-haute">
              <div className="flex items-center gap-3 border-b border-border px-2 pb-3 pt-1">
                {membre ? <Avatar prenom={membre.prenom} nom={membre.nom} taille="sm" /> : null}
                <div className="leading-tight">
                  <div className="text-sm font-semibold">{membre?.prenom} {membre?.nom}</div>
                  <div className="text-xs text-muted-foreground">{membre ? nomRole(membre) : ''}</div>
                </div>
              </div>
              <div className="py-1">
                {TOUS.filter((l) => !BAS.includes(l) && visible(l)).map(({ vers, libelle, icone: Icone }) => (
                  <NavLink key={vers} to={vers} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">
                    <Icone className="size-[18px] text-muted-foreground" /> {libelle}
                  </NavLink>
                ))}
              </div>
              <button onClick={() => { setMenu(false); setProfil(true) }} className="flex w-full items-center gap-3 rounded-lg border-t border-border px-3 py-2.5 text-sm font-medium hover:bg-muted">
                <BellRing className="size-[18px] text-muted-foreground" /> Mon profil et mes rappels
              </button>
              <button onClick={() => choisirTheme(autreTheme)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">
                <Palette className="size-[18px] text-muted-foreground" /> {libelleTheme}
              </button>
              <button onClick={() => choisirMode(sombre ? 'clair' : 'sombre')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">
                {sombre ? <Sun className="size-[18px] text-muted-foreground" /> : <Moon className="size-[18px] text-muted-foreground" />} {libelleMode}
              </button>
              <button onClick={deconnecter} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-destructive hover:bg-muted">
                <LogOut className="size-[18px]" /> Se déconnecter
              </button>
            </div>
          </>
        ) : null}
      </header>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-[57px] z-20 md:top-0"><BandeauHorsLigne /></div>
        <main className="mx-auto w-full max-w-6xl flex-1 animate-apparition px-4 pb-28 pt-5 md:px-10 md:pb-12 md:pt-9" key={pathname}>
          <Outlet />
        </main>
      </div>

      {/* Téléphone : barre du bas */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="grid grid-cols-5">
          {BAS.map(({ vers, libelle, icone: Icone }) => (
            <NavLink key={vers} to={vers} end={vers === '/'} className="flex flex-col items-center gap-1 py-2">
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive ? 'bg-primary-soft text-primary' : 'text-muted-foreground')}>
                    <Icone className="size-5" />
                  </span>
                  <span className={cn('text-[11px]', isActive ? 'font-semibold text-primary' : 'text-muted-foreground')}>{libelle}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <MonProfil ouvert={profil} fermer={() => setProfil(false)} />
    </div>
  )
}
