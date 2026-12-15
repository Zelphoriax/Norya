// Contenu public de Norya, repris de noryalead.com. Sert aux écrans du bureau, à la version texte et aux données structurées.

export const SITE = "https://noryalead.com";
export const EMAIL = "contact.noryalead@gmail.com";

// Le plan posé sur le bureau : ce qu'est Norya, en quatre temps, une pièce du plan à chaque fois.
export const planMessage = [
  { titre: "Norya", texte: "L'agence qui construit l'image en ligne des pros du bâtiment." },
  { titre: "Ce que nous faisons", texte: "On repère ce qui fait hésiter vos clients, puis on corrige tout : site, fiche Google, avis, réseaux." },
  { titre: "Ce que vous y gagnez", texte: "Une image aussi sérieuse que votre travail. Plus d'appels, et des portes qui s'ouvrent." },
  { titre: "Pour qui", texte: "Artisans et entreprises du bâtiment. Votre audit est offert." },
];

export const accroche = "Vous perdez des clients sans le savoir.";
export const presentation =
  "Norya rend l'image en ligne des artisans et des entreprises du bâtiment aussi sérieuse que leur travail. Fiche Google, site, avis, réseaux : Norya identifie ce qui les retient et vous apporte une solution simple, avec un seul interlocuteur.";

export const methode = [
  { titre: "On localise le problème", texte: "On regarde ce que vos clients voient quand ils vous cherchent : votre fiche Google, votre site, vos avis et vos réseaux sociaux. On vous dit franchement ce qui vous freine, même si la réponse est « pas grand-chose »." },
  { titre: "On le traite simplement", texte: "On garde ce qui fonctionne et on corrige le reste, partout où un client peut vous trouver. Vous continuez vos chantiers, on s'occupe du reste." },
  { titre: "Vous en voyez l'effet", texte: "Votre image en ligne rassure enfin autant que votre travail : un client qui vous cherche a envie de vous choisir, pas d'hésiter." },
  { titre: "Tout est clair dès le départ", texte: "Chaque étape vous est expliquée simplement : vous savez ce qui est fait, pourquoi, et ce que ça change pour vous." },
];

export const audit = {
  intro: "On analyse votre fiche Google, votre site et vos avis, puis on vous présente le résultat en 30 minutes, par téléphone ou en visio. L'audit est gratuit et sans engagement : vous décidez après avoir vu le diagnostic, pas avant.",
  volets: [
    { titre: "Fiche Google", texte: "Note et nombre d'avis, photos de chantiers, catégorie de métier, horaires et téléphone, réponses aux avis." },
    { titre: "Site internet", texte: "Affichage et rapidité sur mobile, demande de devis en ligne, cohérence des coordonnées d'une page à l'autre." },
    { titre: "Avis clients", texte: "Leur nombre, leur note, leur fraîcheur et la façon dont vous y répondez." },
    { titre: "Réseaux sociaux", texte: "Vos pages actives, ce qu'elles montrent de votre travail et ce qu'elles disent de votre sérieux." },
  ],
  resultat: "Vous recevez un score global sur 100 et, pour chaque volet, ce qui donne confiance, ce qui fait hésiter et la priorité à traiter en premier : par exemple vos photos de chantiers et une réponse à chaque avis, ou un seul numéro partout et un devis en un clic.",
};

export const programme = {
  nom: "Programme Autorité Pro",
  prix: 2500,
  texte: "Une réalisation complète qui peut prendre jusqu'à deux semaines, puis un suivi les trois semaines suivantes pour ajuster. Le prix couvre tout ce travail, sans rien à gérer de votre côté.",
  contenu: [
    "L'audit de ce que vos clients voient",
    "La correction de votre image partout où l'on vous trouve",
    "La mise en avant de vos preuves de sérieux",
    "Le travail sur votre visibilité et vos avis",
    "Un suivi de trois semaines après la mise en ligne",
  ],
};

export const metiers = [
  "Couvreurs", "Façadiers", "Maçons", "Carreleurs", "Plombiers",
  "Électriciens", "Peintres", "Menuisiers", "Plaquistes et plâtriers",
];

export const realisations = [
  { nom: "Breizh Bâtiment", ville: "Rennes", site: "breizhbatiment.fr", url: "https://breizhbatiment.fr", note: "5,0", avis: 36, img: "/real/breizh-site.webp", texte: "Site, fiche Google et avis travaillés ensemble, pour qu'un client qui cherche l'entreprise tombe tout de suite sur une image sérieuse." },
  { nom: "Les 12 Travaux", ville: "Vezin-le-Coquet", site: "les12travaux.bzh", url: "https://www.les12travaux.bzh", note: "4,9", avis: 23, img: "/real/douze-site.webp", texte: "Un site, une fiche Google et des avis clients qui reflètent la qualité des chantiers." },
  { nom: "STAC", ville: "Saint-Grégoire", site: "stac35.com", url: "https://www.stac35.com", note: "4,7", avis: 23, img: "/real/stac-site.webp", texte: "Une présence en ligne cohérente, du site internet jusqu'aux avis Google." },
];

export const equipe = {
  nom: "Aksel Dudoret",
  role: "Chef de projet",
  titre: "Votre image en ligne, construite comme un chantier.",
  texte: "Il suit chaque dossier du diagnostic à la mise en ligne, puis pendant les semaines de suivi : vous savez toujours à qui vous adresser.",
  engagements: [
    "Vous montrer ce que vos clients voient vraiment, sans détour.",
    "Votre accord avant chaque mise en ligne.",
    "Un chef de projet qui suit votre dossier jusqu'au bout.",
    "Un prix et un délai annoncés avant de commencer.",
  ],
};

// Questions dont la réponse n'est pas déjà dans une autre partie de la page.
export const faq = [
  { q: "Pourquoi mon image en ligne compte autant ?", r: "Parce que c'est elle qu'on voit avant vous. Avant d'appeler une entreprise, la plupart des clients la cherchent sur internet, et ce qu'ils y trouvent décide s'ils vous appellent ou s'ils passent au suivant, même quand votre travail est excellent.\n\nUne image en ligne soignée reflète ce que vous faites vraiment sur vos chantiers : elle valorise votre savoir-faire, montre votre sérieux et donne confiance avant même le premier échange.\n\nElle travaille aussi pour vous dans la durée. Un architecte qui cherche un partenaire, un promoteur qui prépare un programme, une collectivité qui consulte, un particulier qui prépare un projet plus important ou un futur collaborateur qui veut vous rejoindre : sans cette mise en avant, ces opportunités ne vous voient pas, et vous ne savez même pas qu'elles existaient. Bien présentée, votre entreprise peut ouvrir des portes que vous n'imaginez pas encore." },
  { q: "J'ai déjà un site, est-ce utile pour moi ?", r: "Oui. Le site n'est qu'une partie de votre image : on regarde aussi votre fiche Google, vos avis et vos réseaux sociaux. On part de ce que vous avez déjà, on garde ce qui fonctionne et on corrige le reste." },
  { q: "Je dois m'en occuper moi-même ?", r: "Non. On vous demande seulement quelques informations sur votre entreprise, et votre accord avant chaque mise en ligne." },
  { q: "Comment on commence ?", r: "Contactez-nous ou prenez rendez-vous. On fait le point sur votre métier, puis on lance votre audit." },
];

// Données structurées pour les moteurs de recherche.
export function jsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfessionalService",
        "@id": `${SITE}/#norya`,
        name: "Norya",
        legalName: "Norya SAS",
        url: SITE,
        email: EMAIL,
        description: presentation,
        slogan: accroche,
        employee: { "@type": "Person", name: equipe.nom, jobTitle: equipe.role },
        knowsAbout: ["Fiche Google", "Site internet", "Avis clients", "Réseaux sociaux", "Image en ligne des entreprises du bâtiment"],
        audience: { "@type": "BusinessAudience", audienceType: "Artisans et entreprises du bâtiment" },
        makesOffer: [
          { "@type": "Offer", name: "Audit de présence en ligne", price: 0, priceCurrency: "EUR", description: audit.intro },
          { "@type": "Offer", name: programme.nom, price: programme.prix, priceCurrency: "EUR", description: programme.texte },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r.replace(/\n\n/g, " ") } })),
      },
    ],
  };
}
