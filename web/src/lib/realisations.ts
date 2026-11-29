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
}

export const REALISATIONS: Realisation[] = [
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
    id: 'ouakam-2026',
    quand: '12 septembre 2026',
    lieu: 'Ouakam',
    titre: 'Avec la Fédération des femmes de Ouakam',
    texte: 'Rencontre avec les femmes de Ouakam et leurs responsables : écoute, échanges et soutien aux groupements.',
    photos: [
      { f: 'ouakam-femmes', legende: 'Accueillies par la Fédération des femmes de Ouakam' },
      { f: 'accueil-ancien', legende: 'Salutations aux anciens' },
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
    ],
  },
]

export const photoSite = (f: string) => `/vitrine/${f}.webp`

/** Les photos d'une réalisation, au format de la visionneuse. */
export const mediasRealisation = (r: Realisation): MediaVitrine[] => r.photos.map((p, i) => ({
  id: `${r.id}-${p.f}`, type: 'photo', emplacement: 'galerie', chemin: photoSite(p.f), apercu: null, youtube_id: null,
  titre: r.titre, legende: `${p.legende} — ${r.quand}, ${r.lieu}.`, ordre: i, publie: true, cree_le: '2026-11-29',
}))
