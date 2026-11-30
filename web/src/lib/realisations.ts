import type { MediaVitrine } from './vitrine'

/**
 * Réalisations mises en avant sur la page publique.
 * Photos (public/photos) : sélectionnées, recadrées sans les bandeaux incrustés et étalonnées.
 * Vidéos (public/video) : montées pour le web, avec une image d'aperçu WebP du même nom.
 */
export interface Realisation {
  id: string
  quand: string
  lieu: string
  titre: string
  texte: string
  chiffre?: { valeur: string; libelle: string }
  /** Photo de couverture (sans extension). */
  couverture: string
  photos: { f: string; legende: string }[]
  videos?: { f: string; legende: string; duree: string }[]
}

/** Les trois temps forts, chacun avec sa vidéo courte. */
export const TEMPS_FORTS: Realisation[] = [
  {
    id: 'kits-2026',
    quand: 'Novembre 2026',
    lieu: 'Les 20 unités des Parcelles Assainies',
    titre: 'Kits scolaires, 4e édition',
    texte: 'Pour la quatrième année, cartables et fournitures sont remis aux élèves, unité par unité, en porte à porte et lors de rassemblements de quartier.',
    chiffre: { valeur: '20 unités', libelle: 'parcourues pour la rentrée' },
    couverture: 'kits-rue',
    videos: [{ f: 'reel-kits', legende: 'Les kits scolaires dans les 20 unités', duree: '20 s' }],
    photos: [
      { f: 'kits-rue', legende: 'Distribution en pleine rue' },
      { f: 'kits-ancien', legende: 'Remise d\'un kit, en présence des anciens' },
      { f: 'kits-mere-fille', legende: 'Une mère et sa fille reçoivent le kit' },
      { f: 'kits-foule', legende: 'Les familles rassemblées' },
      { f: 'kits-table', legende: 'Cartables et fournitures prêts à être remis' },
      { f: 'ministre-micro', legende: 'La ministre s\'adresse aux familles' },
    ],
  },
  {
    id: 'cataracte-2026',
    quand: '8 août 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Opérés de la cataracte en un week-end',
    texte: 'Dépistage et chirurgie de la cataracte, en particulier pour les personnes âgées : consultations, interventions au bloc et suivi, entièrement pris en charge.',
    chiffre: { valeur: '85 opérés', libelle: 'et 280 personnes dépistées' },
    couverture: 'cataracte-bloc',
    videos: [{ f: 'reel-cataracte', legende: 'La campagne de chirurgie de la cataracte', duree: '14 s' }],
    photos: [
      { f: 'cataracte-bloc', legende: 'Une intervention au bloc opératoire' },
      { f: 'cataracte-patiente', legende: 'Une patiente entourée de ses proches' },
      { f: 'cataracte-equipe', legende: 'Avec l\'équipe de la campagne' },
      { f: 'ministre-rouge', legende: 'Fatou Kiné Diakhaté à la campagne de chirurgie' },
    ],
  },
  {
    id: 'regies-2026',
    quand: '19 novembre 2026',
    lieu: 'Parcelles Assainies et siège de l\'ADL',
    titre: 'Ambassadrice des régies de quartier du Sénégal',
    texte: 'Après une visite de terrain aux Parcelles Assainies, le titre d\'Ambassadrice des régies de quartier du Sénégal lui est remis au siège de l\'ADL. Au cœur des régies : l\'environnement, l\'économie locale, les services de proximité et l\'insertion économique.',
    chiffre: { valeur: 'Au 20 h', libelle: 'du journal de la TFM' },
    couverture: 'regies-couverture',
    videos: [
      { f: 'reel-regies', legende: 'La journée du 19 novembre', duree: '18 s' },
      { f: 'tfm-regies', legende: 'Extrait du journal de 20 h de la TFM', duree: '25 s' },
    ],
    photos: [],
  },
]

/** Le reste de l'année, de la plus récente à la plus ancienne. */
export const REALISATIONS: Realisation[] = [
  {
    id: 'sos-villages-2026',
    quand: 'Novembre 2026',
    lieu: 'SOS Villages d\'Enfants',
    titre: 'Aux côtés de SOS Villages d\'Enfants',
    texte: 'Visite au village d\'enfants SOS, qui fête ses 50 ans, et découverte du tableau réalisé avec les enfants.',
    couverture: 'sos-enfants',
    photos: [
      { f: 'sos-enfants', legende: 'Avec les enfants, devant le tableau réalisé ensemble' },
      { f: 'sos-visite', legende: 'Visite du village d\'enfants' },
      { f: 'sos-portrait', legende: 'Fatou Kiné Diakhaté au village d\'enfants SOS' },
    ],
  },
  {
    id: 'finale-zonale-2026',
    quand: '20 novembre 2026',
    lieu: 'Stade de Yoff',
    titre: 'Marraine de la finale de la zone 8B',
    texte: 'En cadets et en seniors, devant des tribunes pleines : « Le fair-play, notre plus belle victoire ».',
    couverture: 'finale-hommage',
    photos: [
      { f: 'finale-fair-play', legende: '« Le fair-play, notre plus belle victoire »' },
      { f: 'finale-hommage', legende: 'Un hommage remis lors de la finale' },
      { f: 'finale-officiels', legende: 'Avec les officiels sur la pelouse' },
    ],
  },
  {
    id: 'yeumbeul-2026',
    quand: 'Novembre 2026',
    lieu: 'Yeumbeul Sud',
    titre: 'Au Village planétaire de Yeumbeul',
    texte: 'Visite au maire Bara Gaye : une soirée avec les habitants de Yeumbeul Sud, sur scène et au milieu du public.',
    couverture: 'yeumbeul-arrivee',
    photos: [
      { f: 'yeumbeul-arrivee', legende: 'Aux côtés du maire Bara Gaye' },
      { f: 'yeumbeul-nuit', legende: 'Une soirée avec les habitants' },
      { f: 'yeumbeul-portrait', legende: 'Fatou Kiné Diakhaté à Yeumbeul' },
    ],
  },
  {
    id: 'rencontre-19-sept-2026',
    quand: '19 septembre 2026',
    lieu: 'Dakar',
    titre: 'Une salle comble pour échanger',
    texte: 'Grande rencontre avec les habitants, les responsables de quartier et les partenaires de l\'association.',
    couverture: 'rencontre-salle',
    photos: [
      { f: 'rencontre-salle', legende: 'Une salle comble' },
      { f: 'rencontre-scene', legende: 'Fatou Kiné Diakhaté sur scène' },
      { f: 'rencontre-public', legende: 'Au milieu du public' },
    ],
  },
  {
    id: 'ouakam-2026',
    quand: '12 septembre 2026',
    lieu: 'Ouakam',
    titre: 'Avec les femmes de Ouakam',
    texte: 'Rencontre avec la Fédération des femmes de Ouakam : écoute, échanges et soutien aux groupements.',
    couverture: 'ouakam-femmes',
    photos: [
      { f: 'ouakam-femmes', legende: 'Accueillies par la Fédération des femmes de Ouakam' },
      { f: 'ouakam-produits', legende: 'Les produits des groupements de femmes' },
      { f: 'ouakam-table', legende: 'La table d\'honneur' },
      { f: 'ouakam-ancien', legende: 'Salutations aux anciens' },
    ],
  },
  {
    id: 'femmes-2026',
    quand: '15 août 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Vers l\'autonomie économique des femmes',
    texte: 'Formation, certification et financement des groupements, pour lancer des activités qui rapportent.',
    chiffre: { valeur: '700 femmes', libelle: 'certifiées' },
    couverture: 'femmes-tente',
    photos: [
      { f: 'femmes-tente', legende: 'Sous la tente, des centaines de femmes' },
      { f: 'femmes-ministre', legende: 'Au milieu des femmes' },
      { f: 'femmes-table', legende: 'La table d\'honneur' },
      { f: 'femmes-danse', legende: 'Danses et accueil' },
    ],
  },
  {
    id: 'jeunes-2026',
    quand: '9 août 2026',
    lieu: 'Stade Léopold Sédar Senghor',
    titre: 'Cinquante jeunes formés et équipés',
    texte: 'Titres de qualification et kits d\'installation en électricité et en mécanique, subventions aux associations sportives des zones 8B et 8C.',
    chiffre: { valeur: '35 ASC', libelle: 'soutenues' },
    couverture: 'jeunes-ministre',
    photos: [
      { f: 'jeunes-salle', legende: '« Parcelles Assainies unies et engagées »' },
      { f: 'jeunes-sport', legende: 'Les jeunes sportifs des ASC' },
      { f: 'jeunes-casquettes', legende: 'La jeunesse des zones 8B et 8C' },
      { f: 'jeunes-ministre', legende: 'Cérémonie de remise des titres de qualification' },
    ],
  },
  {
    id: 'inondations-2026',
    quand: 'Hivernage 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Face aux inondations',
    texte: 'Motopompes et tuyaux remis aux quartiers, et présence sur le terrain avec les familles sinistrées.',
    chiffre: { valeur: '50 motopompes', libelle: 'remises aux unités' },
    couverture: 'inondations-motopompes',
    photos: [
      { f: 'inondations-motopompes', legende: 'Des motopompes neuves pour les unités' },
      { f: 'inondations-tuyaux', legende: 'Motopompes et tuyaux remis aux quartiers' },
      { f: 'inondations-ministre', legende: 'Aux côtés des familles sinistrées' },
      { f: 'inondations-rue', legende: 'Dans les rues inondées' },
    ],
  },
]

/** Le dernier rendez-vous annoncé (affiche), en attendant ses photos. */
export const RENDEZ_VOUS = {
  quand: 'Dimanche 29 novembre 2026',
  lieu: 'Terrain de l\'unité 25',
  titre: 'Sargal : les Parcelles rendent hommage à leur lionne',
  texte: 'Avec M. Moustapha Cissé, directeur général de SEN-CSU : inscription à la couverture maladie universelle, conférence sur les maladies cardiovasculaires, remise des cartes SEN-CSU et des attestations de formation.',
  affiche: '/vitrine/affiche-sargal.webp',
}

export const photoSite = (f: string) => `/photos/${f}.webp`
export const couverture = (r: Realisation) => photoSite(r.couverture)

/** Les vidéos puis les photos d'une réalisation, au format de la visionneuse. */
export const mediasRealisation = (r: Realisation): MediaVitrine[] => [
  ...(r.videos ?? []).map((v, i): MediaVitrine => ({
    id: `${r.id}-${v.f}`, type: 'video', emplacement: 'galerie', chemin: `/video/${v.f}.mp4`, apercu: `/video/${v.f}.webp`, youtube_id: null,
    titre: r.titre, legende: `${v.legende} — ${r.quand}.`, ordre: i, publie: true, cree_le: '2026-11-30',
  })),
  ...r.photos.map((p, i): MediaVitrine => ({
    id: `${r.id}-${p.f}`, type: 'photo', emplacement: 'galerie', chemin: photoSite(p.f), apercu: null, youtube_id: null,
    titre: r.titre, legende: `${p.legende} — ${r.quand}, ${r.lieu}.`, ordre: 100 + i, publie: true, cree_le: '2026-11-30',
  })),
]

/** Toutes les photos (sans les vidéos) pour le mur d'images. */
export const PHOTOS_TERRAIN: MediaVitrine[] = [...TEMPS_FORTS, ...REALISATIONS].flatMap((r) => mediasRealisation(r).filter((m) => m.type === 'photo'))
