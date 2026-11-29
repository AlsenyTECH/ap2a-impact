import type { MediaVitrine } from './vitrine'

/**
 * Réalisations mises en avant sur la page publique, de la plus récente à la plus ancienne.
 * Les photos sont livrées avec le site (dossier public/vitrine), compressées en WebP.
 * Faits tirés des dossiers de l'association et des bandeaux de ses reportages.
 */
export interface Realisation {
  id: string
  quand: string
  lieu: string
  titre: string
  texte: string
  chiffre?: { valeur: string; libelle: string }
  photos: { f: string; legende: string }[]
  /** Vidéos (dossier public/video) : fichier MP4 et image d'aperçu WebP du même nom. */
  videos?: { f: string; legende: string; vertical?: boolean }[]
}

export const REALISATIONS: Realisation[] = [
  {
    id: 'sargal-2026',
    quand: '29 novembre 2026',
    lieu: 'Terrain de l\'unité 25',
    titre: 'Sargal : les Parcelles rendent hommage à leur lionne',
    texte: 'Une journée d\'hommage organisée par les habitants, avec M. Moustapha Cissé, directeur général de SEN-CSU : inscription à la couverture maladie universelle le matin, puis conférence sur les maladies cardiovasculaires, remise des cartes SEN-CSU et des attestations de formation.',
    photos: [
      { f: 'affiche-sargal', legende: 'L\'affiche et le programme de la journée' },
    ],
  },
  {
    id: 'sos-villages-2026',
    quand: 'Novembre 2026',
    lieu: 'SOS Villages d\'Enfants',
    titre: 'Aux côtés de SOS Villages d\'Enfants',
    texte: 'Visite au village d\'enfants SOS, qui fête ses 50 ans : rencontre avec les enfants et l\'équipe, et découverte du tableau réalisé avec leur participation.',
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
    texte: 'Marraine de la finale de la zone 8B des Parcelles Assainies, en cadets et en seniors : tribunes pleines, hommage rendu par l\'ONCAV et un message porté sur le terrain, « Le fair-play, notre plus belle victoire ».',
    photos: [
      { f: 'finale-fair-play', legende: '« Le fair-play, notre plus belle victoire »' },
      { f: 'finale-hommage', legende: 'Un hommage remis lors de la finale' },
      { f: 'finale-officiels', legende: 'Avec les officiels sur la pelouse' },
      { f: 'finale-tribune', legende: 'En tribune pour la finale' },
      { f: 'affiche-finale', legende: 'L\'affiche de la finale, avec sa marraine' },
    ],
  },
  {
    id: 'regies-2026',
    quand: '19 novembre 2026',
    lieu: 'Parcelles Assainies et siège de l\'ADL',
    titre: 'Ambassadrice des régies de quartier du Sénégal',
    texte: 'Après une visite de terrain aux Parcelles Assainies, le titre d\'Ambassadrice des régies de quartier du Sénégal lui est remis au siège de l\'ADL. Les régies de quartier misent sur l\'environnement, l\'économie locale, les services de proximité et l\'insertion économique.',
    photos: [
      { f: 'affiche-regies', legende: 'L\'affiche de la journée' },
    ],
    videos: [
      { f: 'regies-tfm', legende: 'Au journal de 20 h de la TFM' },
      { f: 'regies-adl', legende: 'L\'accueil au siège de l\'ADL', vertical: true },
      { f: 'regies-signature', legende: 'La cérémonie officielle au siège de l\'ADL', vertical: true },
      { f: 'regies-terrain', legende: 'La visite de terrain aux Parcelles Assainies', vertical: true },
    ],
  },
  {
    id: 'kits-2026',
    quand: 'Novembre 2026',
    lieu: 'Les 20 unités des Parcelles Assainies',
    titre: 'Kits scolaires, 4e édition',
    texte: 'Pour la quatrième année, cartables et fournitures sont remis aux élèves, unité par unité, en porte à porte et lors de rassemblements de quartier, avec les familles, les notables et les bénévoles.',
    chiffre: { valeur: '20 unités', libelle: 'parcourues pour la rentrée' },
    photos: [
      { f: 'kits-rue', legende: 'Distribution en pleine rue' },
      { f: 'ministre-ancien-kit', legende: 'Remise d\'un kit, en présence des anciens' },
      { f: 'kits-foule', legende: 'Les familles rassemblées' },
      { f: 'kits-mere-fille', legende: 'Une mère et sa fille reçoivent le kit' },
      { f: 'kits-remise-pere', legende: 'Remise des fournitures' },
      { f: 'kits-table', legende: 'Cartables et fournitures prêts à être remis' },
      { f: 'kits-attestation', legende: 'Remise d\'une attestation' },
      { f: 'kits-assemblee', legende: 'Les parents et les bénévoles réunis' },
      { f: 'kits-salon', legende: 'Visite chez les familles' },
      { f: 'kits-notable', legende: 'Chez un notable du quartier' },
      { f: 'kits-assis', legende: 'Les élèves et leurs parents' },
      { f: 'kits-cour', legende: 'Dans une cour de l\'unité' },
      { f: 'kits-remise-rue', legende: 'Remise dans la rue' },
      { f: 'ministre-micro', legende: 'La ministre s\'adresse aux familles' },
    ],
  },
  {
    id: 'yeumbeul-2026',
    quand: 'Novembre 2026',
    lieu: 'Yeumbeul Sud',
    titre: 'Au Village planétaire de Yeumbeul',
    texte: 'Visite au maire Bara Gaye dans son Village planétaire : une soirée de rencontre avec les habitants de Yeumbeul Sud, sur scène et au milieu du public.',
    photos: [
      { f: 'yeumbeul-arrivee', legende: 'Arrivée au Village planétaire' },
      { f: 'yeumbeul-ministre-maire', legende: 'Aux côtés du maire Bara Gaye' },
      { f: 'yeumbeul-nuit', legende: 'Une soirée avec les habitants' },
      { f: 'fondatrice-sourire', legende: 'Fatou Kiné Diakhaté à Yeumbeul' },
      { f: 'yeumbeul-public', legende: 'Le public de Yeumbeul Sud' },
      { f: 'yeumbeul-echange', legende: 'Échanges pendant la soirée' },
      { f: 'yeumbeul-cote-a-cote', legende: 'Côte à côte avec les organisateurs' },
    ],
  },
  {
    id: 'rencontre-19-sept-2026',
    quand: '19 septembre 2026',
    lieu: 'Dakar',
    titre: 'Une salle comble pour échanger',
    texte: 'Grande rencontre avec les habitants, les responsables de quartier et les partenaires de l\'association : prises de parole, présentation des actions et échanges avec le public.',
    photos: [
      { f: '19sept-1690', legende: 'Une salle comble' },
      { f: '19sept-1682', legende: 'Fatou Kiné Diakhaté sur scène' },
      { f: '19sept-1713', legende: 'Au milieu du public' },
      { f: '19sept-1705', legende: 'Présentation devant les participants' },
      { f: '19sept-1695', legende: 'Prise de parole' },
      { f: '19sept-1670', legende: 'Les invités' },
      { f: '19sept-1675', legende: 'Écoute attentive' },
      { f: '19sept-1658', legende: 'Ouverture de la rencontre' },
    ],
  },
  {
    id: 'ouakam-2026',
    quand: '12 septembre 2026',
    lieu: 'Ouakam',
    titre: 'Avec la Fédération des femmes de Ouakam',
    texte: 'Rencontre avec les femmes de Ouakam et leurs responsables : écoute, échanges et soutien aux groupements.',
    photos: [
      { f: 'ouakam-femmes', legende: 'Accueillies par la Fédération des femmes de Ouakam' },
      { f: 'accueil-ancien', legende: 'Salutations aux anciens' },
      { f: '12sept1-1633', legende: 'Aux côtés des responsables de la Fédération' },
      { f: '12sept1-1642', legende: 'La table d\'honneur' },
      { f: '12sept1-1653', legende: 'Les participantes' },
      { f: '12sept1-1629', legende: 'Les produits des groupements de femmes' },
      { f: '12sept1-1626', legende: 'Une salle pleine' },
      { f: '12sept1-1637', legende: 'Échanges à la table d\'honneur' },
      { f: '12sept1-1648', legende: 'Accueil des invitées' },
      { f: '12sept2-1564', legende: 'Accueil chaleureux' },
      { f: '12sept2-1535', legende: 'Prise de parole' },
      { f: '12sept2-1517', legende: 'Les notables présents' },
      { f: '12sept2-1525', legende: 'Intervention d\'un responsable' },
      { f: '12sept2-1577', legende: 'La rencontre en salle' },
      { f: '12sept2-1581', legende: 'Échanges avec les participants' },
      { f: '12sept2-1593', legende: 'À l\'écoute' },
      { f: '12sept2-1607', legende: 'Les participants' },
    ],
  },
  {
    id: 'femmes-2026',
    quand: '15 août 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Vers l\'autonomie économique des femmes',
    texte: 'Une journée consacrée à l\'accompagnement des femmes : formation, certification et financement des groupements pour lancer des activités qui rapportent.',
    chiffre: { valeur: '700 femmes', libelle: 'certifiées par l\'AP2A' },
    photos: [
      { f: 'femmes-15aout', legende: 'Accompagnement des femmes vers l\'autonomie économique' },
      { f: '15aout-9318', legende: 'Sous la tente, des centaines de femmes' },
      { f: '15aout-9385', legende: 'Au milieu des femmes' },
      { f: '15aout-9478', legende: 'Une assemblée nombreuse' },
      { f: '15aout-9215', legende: 'Danses et accueil' },
      { f: '15aout-8878', legende: 'La table d\'honneur' },
      { f: '15aout-8934', legende: 'Les invités' },
      { f: '15aout-9039', legende: 'Les participants' },
      { f: '15aout-9137', legende: 'Prière d\'ouverture' },
    ],
  },
  {
    id: 'jeunes-2026',
    quand: '9 août 2026',
    lieu: 'Stade Léopold Sédar Senghor',
    titre: 'Cinquante jeunes formés et équipés',
    texte: 'Remise des titres de qualification professionnelle et des kits d\'installation aux jeunes formés en électricité bâtiment et en maintenance mécanique, et subventions aux associations sportives et culturelles des zones 8B et 8C.',
    chiffre: { valeur: '35 ASC', libelle: 'soutenues dans les zones 8B et 8C' },
    photos: [
      { f: 'fondatrice-applaudit', legende: 'Cérémonie de remise des titres de qualification' },
      { f: 'jeunes-09aout', legende: 'Les bénéficiaires au rendez-vous' },
      { f: '09aout-6526', legende: '« Parcelles Assainies unies et engagées »' },
      { f: '09aout-6262', legende: 'Les jeunes sportifs des ASC' },
      { f: '09aout-6691', legende: 'La jeunesse des zones 8B et 8C' },
      { f: '09aout-6393', legende: 'Arrivée à la cérémonie' },
      { f: '09aout-6156', legende: 'Une salle enthousiaste' },
      { f: '09aout-6213', legende: 'Discours officiel' },
      { f: '09aout-6602', legende: 'Un représentant des jeunes' },
      { f: '09aout-6311', legende: 'Les invités' },
    ],
  },
  {
    id: 'cataracte-2026',
    quand: '8 août 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Opérés de la cataracte en un week-end',
    texte: 'Campagne de dépistage et de chirurgie de la cataracte, en particulier pour les personnes âgées : consultations, interventions au bloc et suivi, entièrement pris en charge.',
    chiffre: { valeur: '85 opérés', libelle: 'et 280 personnes dépistées' },
    photos: [
      { f: '08aout-5876', legende: 'Une intervention au bloc opératoire' },
      { f: '08aout-5983', legende: 'Les patients et leurs familles' },
      { f: '08aout-6081', legende: 'Fatou Kiné Diakhaté à la campagne de chirurgie' },
      { f: '08aout-5850', legende: 'Un patient prêt pour l\'intervention' },
      { f: '08aout-5903', legende: 'Accueil des patients' },
      { f: '08aout-6038', legende: 'Avec l\'équipe médicale' },
      { f: '08aout-5793', legende: 'Préparation au bloc' },
      { f: '08aout-5930', legende: 'Sur place avec les familles' },
    ],
  },
  {
    id: 'inondations-2026',
    quand: 'Hivernage 2026',
    lieu: 'Parcelles Assainies',
    titre: 'Face aux inondations',
    texte: 'Sur le terrain avec les familles sinistrées et l\'administration : motopompes, pompage des eaux et concertation sur l\'assainissement.',
    chiffre: { valeur: '50 motopompes', libelle: 'remises aux unités' },
    photos: [
      { f: 'mass-terrain', legende: 'Aux côtés des familles sinistrées' },
      { f: 'mass-autorites', legende: 'Avec les autorités locales' },
      { f: 'mass-0658', legende: 'Des motopompes neuves pour les unités' },
      { f: 'mass-0669', legende: 'Motopompes et tuyaux remis aux quartiers' },
      { f: 'mass-0684', legende: 'Dans les rues inondées' },
      { f: 'mass-0675', legende: 'Sur le terrain avec les habitants' },
      { f: 'mass-0701', legende: 'Avec les notables du quartier' },
      { f: 'mass-0720', legende: 'Aux côtés des familles' },
      { f: 'mass-0707', legende: 'Concertation sur place' },
      { f: 'mass-0691', legende: 'Visite des quartiers touchés' },
    ],
  },
]

export const photoSite = (f: string) => `/vitrine/${f}.webp`

/** Les photos d'une réalisation, au format de la visionneuse. */
export const mediasRealisation = (r: Realisation): MediaVitrine[] => [
  ...(r.videos ?? []).map((v, i): MediaVitrine => ({
    id: `${r.id}-${v.f}`, type: 'video', emplacement: 'galerie', chemin: `/video/${v.f}.mp4`, apercu: `/video/${v.f}.webp`, youtube_id: null,
    titre: r.titre, legende: `${v.legende} — ${r.quand}.`, ordre: i, publie: true, cree_le: '2026-11-29',
  })),
  ...r.photos.map((p, i): MediaVitrine => ({
    id: `${r.id}-${p.f}`, type: 'photo', emplacement: 'galerie', chemin: photoSite(p.f), apercu: null, youtube_id: null,
    titre: r.titre, legende: `${p.legende} — ${r.quand}, ${r.lieu}.`, ordre: 100 + i, publie: true, cree_le: '2026-11-29',
  })),
]

/** Courtes vidéos montrées sous le film, au format des réseaux sociaux. */
export const VIDEOS_COURTES: MediaVitrine[] = [
  { f: 'regies-tfm', t: 'Au journal de 20 h de la TFM', l: 'Ambassadrice des régies de quartier du Sénégal — 19 novembre 2026.' },
  { f: 'jeunes-fete', t: 'La fête avec les jeunes', l: 'Avec la jeunesse des Parcelles Assainies — novembre 2026.' },
  { f: 'regies-terrain', t: 'Sur le terrain', l: 'Visite de terrain aux Parcelles Assainies — 19 novembre 2026.' },
  { f: 'regies-signature', t: 'La cérémonie officielle', l: 'Remise du titre d\'Ambassadrice des régies de quartier — 19 novembre 2026.' },
].map((v, i) => ({
  id: `court-${v.f}`, type: 'video', emplacement: 'video', chemin: `/video/${v.f}.mp4`, apercu: `/video/${v.f}.webp`, youtube_id: null,
  titre: v.t, legende: v.l, ordre: i, publie: true, cree_le: '2026-11-29',
}))
