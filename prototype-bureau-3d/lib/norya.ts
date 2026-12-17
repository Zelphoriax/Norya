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

// Réalisations. Les faits sur chaque entreprise viennent de leur propre site (activité, zone, clientèle,
// ce que le site affiche) ; la note et le nombre d'avis Google sont ceux affichés sur leur fiche.
// À COMPLÉTER par Norya : le contexte exact de la demande et les dates, que seuls Norya et le client connaissent.
export const realisations = [
  {
    slug: "breizh-batiment",
    nom: "Breizh Bâtiment", ville: "Rennes", site: "breizhbatiment.fr", url: "https://breizhbatiment.fr",
    note: "5,0", avis: 36, img: "/real/breizh-site.webp",
    texte: "Site, fiche Google et avis travaillés ensemble, pour qu'un client qui cherche l'entreprise tombe tout de suite sur une image sérieuse.",
    metier: "Entreprise générale de bâtiment",
    client: "Breizh Bâtiment est une entreprise générale de bâtiment installée à Rennes. Elle réalise du ravalement de façade et de l'isolation par l'extérieur, de la peinture, du carrelage, des sols, du gros œuvre et des menuiseries, en rénovation comme en construction neuve, pour des particuliers, des promoteurs et bailleurs, et des collectivités.",
    enjeu: "Trois publics très différents la cherchent en ligne : un particulier qui veut refaire sa façade, un promoteur qui confie des lots de finition sur un programme neuf, une collectivité qui consulte. Chacun doit trouver vite ce qui le concerne, et la même image d'entreprise sérieuse, que ce soit sur Google ou sur le site.",
    fait: [
      "Un site d'une seule page, rapide à parcourir : à propos, services, réalisations, partenaires et demande de devis.",
      "Un formulaire de devis qui distingue particuliers et professionnels, avec les prestations à cocher.",
      "Les réalisations présentées en photos, avec le lieu de chaque chantier.",
      "Les preuves de sérieux mises en avant : garantie décennale, chiffres clés, partenaires, questions fréquentes.",
      "Les avis Google affichés directement sur le site, avec un lien vers la fiche.",
      "La fiche Google et les avis travaillés en même temps que le site, pour une image identique partout.",
    ],
    chiffres: [["250+", "projets livrés, affichés sur le site"], ["6", "pôles métiers présentés"], ["5,0 ★", "note Google, 36 avis"]],
    accroche: "« L'Art de Bâtir, L'Exigence de la Finition. »",
  },
  {
    slug: "les-12-travaux",
    nom: "Les 12 Travaux", ville: "Vezin-le-Coquet", site: "les12travaux.bzh", url: "https://www.les12travaux.bzh",
    note: "4,9", avis: 23, img: "/real/douze-site.webp",
    texte: "Un site, une fiche Google et des avis clients qui reflètent la qualité des chantiers.",
    metier: "Rénovation, extension et construction",
    client: "Les 12 Travaux, basée à Vezin-le-Coquet près de Rennes, coordonne des travaux de rénovation, d'extension et de construction en Ille-et-Vilaine et dans le Grand Ouest. L'entreprise sert d'intermédiaire entre ses clients et un réseau d'artisans partenaires, de la maçonnerie à la décoration, pour les particuliers comme pour les professionnels.",
    enjeu: "Quand on confie ses travaux à un intermédiaire, la confiance se joue avant le premier rendez-vous. Il fallait montrer clairement comment l'entreprise travaille, la taille de son réseau d'artisans et ce qu'en disent ses clients, pour donner envie de lui parler de son projet.",
    fait: [
      "Un site organisé autour de ce que cherche le client : services, réalisations, conseils et devis.",
      "Une accroche simple, « Tous vos travaux, tout simplement », et une méthode expliquée en trois temps : rendez-vous, devis gratuit, lancement des travaux.",
      "Un formulaire « Parlez-nous de votre projet » avec un rappel sous 24 heures.",
      "Les derniers chantiers mis en avant dès la page d'accueil.",
      "Un blog de conseils, la note Google et les réseaux sociaux reliés au site.",
      "La fiche Google et les avis travaillés pour refléter la qualité des chantiers.",
    ],
    chiffres: [["120", "artisans partenaires, affichés sur le site"], ["24 h", "délai de rappel annoncé"], ["4,9 ★", "note Google, 23 avis"]],
    accroche: "« Tous vos travaux, tout simplement. »",
  },
  {
    slug: "stac",
    nom: "STAC", ville: "Saint-Grégoire", site: "stac35.com", url: "https://www.stac35.com",
    note: "4,7", avis: 23, img: "/real/stac-site.webp",
    texte: "Une présence en ligne cohérente, du site internet jusqu'aux avis Google.",
    metier: "Entreprise générale de rénovation",
    client: "La STAC, installée à Saint-Grégoire, est une entreprise générale de bâtiment qui intervient à Rennes et en Ille-et-Vilaine depuis près de quarante ans. Née de l'aménagement de combles, elle réalise aujourd'hui des rénovations complètes et énergétiques, des extensions et des surélévations pour les particuliers, avec un pilotage complet du chantier.",
    enjeu: "Une entreprise ancienne et reconnue doit le montrer en ligne aussi clairement que sur ses chantiers : son expérience, ses garanties et un interlocuteur unique, pour qu'un particulier qui prépare de gros travaux ose prendre rendez-vous.",
    fait: [
      "Un site organisé par type de projet : aménagement de combles, rénovation, extensions et surélévation.",
      "La prise de rendez-vous accessible partout, avec le téléphone visible.",
      "L'expérience et les garanties mises en avant : plus de 3 000 clients, certification RGE Qualibat, assurance décennale.",
      "Le pilotage complet et l'interlocuteur unique expliqués simplement.",
      "Des témoignages de clients sur le site.",
      "Une présence cohérente, du site jusqu'à la fiche Google et aux avis.",
    ],
    chiffres: [["3 000+", "clients, affichés sur le site"], ["≈ 40 ans", "d'expérience"], ["4,7 ★", "note Google, 23 avis"]],
    accroche: "« Rénovation, extensions, surélévation, aménagement de combles. »",
  },
];

export const realisationBySlug = (slug: string) => realisations.find((r) => r.slug === slug);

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

// Notre garantie : uniquement des engagements que Norya affiche déjà (prix, délai, accord, suivi, audit offert).
export const garantie =
  "Notre garantie : un prix et un délai annoncés avant de commencer, rien n'est mis en ligne sans votre accord, et un chef de projet qui suit votre dossier jusqu'au bout. L'audit est offert et sans engagement : si votre image en ligne n'a pas besoin de nous, on vous le dit.";

// Questions dont la réponse n'est pas déjà dans une autre partie de la page.
export const faq = [
  { q: "Pourquoi mon image en ligne compte autant ?", r: "Parce que c'est elle qu'on voit avant vous. Avant d'appeler une entreprise, la plupart des clients la cherchent sur internet, et ce qu'ils y trouvent décide s'ils vous appellent ou s'ils passent au suivant, même quand votre travail est excellent.\n\nUne image en ligne soignée reflète ce que vous faites vraiment sur vos chantiers : elle valorise votre savoir-faire, montre votre sérieux et donne confiance avant même le premier échange.\n\nElle travaille aussi pour vous dans la durée. Un architecte qui cherche un partenaire, un promoteur qui prépare un programme, une collectivité qui consulte, un particulier qui prépare un projet plus important ou un futur collaborateur qui veut vous rejoindre : sans cette mise en avant, ces opportunités ne vous voient pas, et vous ne savez même pas qu'elles existaient. Bien présentée, votre entreprise peut ouvrir des portes que vous n'imaginez pas encore." },
  { q: "J'ai déjà un site, est-ce utile pour moi ?", r: "Oui. Le site n'est qu'une partie de votre image : on regarde aussi votre fiche Google, vos avis et tous vos réseaux sociaux, partout où un client peut vous trouver. On part de ce que vous avez déjà : l'audit montre ce qui donne confiance et ce qui fait hésiter. On garde ce qui fonctionne et on corrige le reste." },
  { q: "Qui s'occupe de mon projet ?", r: "Un chef de projet suit votre dossier du diagnostic à la mise en ligne, puis pendant le suivi. Vous savez toujours à qui vous adresser." },
  { q: "Je dois m'en occuper moi-même ?", r: "Non. On vous demande seulement quelques informations sur votre entreprise, et votre accord avant chaque mise en ligne." },
  { q: "Comment on commence ?", r: "Réservez un créneau sur la tablette : on vous appelle, on fait le point sur votre métier, puis on lance votre audit." },
  { q: "Comment ça se déroule ?", r: "En quatre étapes.\n\n1. L'audit : on analyse votre fiche Google, votre site, vos avis et vos réseaux, puis on vous présente le résultat en 30 minutes, par téléphone ou en visio.\n\n2. Le cadrage : on vous annonce le prix et le délai avant de commencer, et on vous demande quelques informations sur votre entreprise et vos chantiers.\n\n3. La réalisation, qui peut prendre jusqu'à deux semaines : on corrige votre image partout où l'on vous trouve. Vous validez avant chaque mise en ligne.\n\n4. Le suivi : pendant les trois semaines qui suivent la mise en ligne, on ajuste ce qui doit l'être." },
  { q: "Combien de temps faut-il ?", r: "La réalisation peut prendre jusqu'à deux semaines, puis vient un suivi de trois semaines pour ajuster. L'audit, lui, se présente en 30 minutes." },
  { q: "Combien ça coûte ?", r: "L'audit est offert. Le Programme Autorité Pro coûte 2 500 €, prix confirmé avant de commencer : il couvre l'audit, la correction de votre image partout où l'on vous trouve, la mise en avant de vos preuves de sérieux, le travail sur vos avis et trois semaines de suivi." },
  { q: "Qu'est-ce que je dois fournir ?", r: "Quelques informations sur votre entreprise, vos services et votre zone d'intervention, et des photos de vos chantiers si vous en avez. On s'occupe du reste, et on vous demande votre accord avant chaque mise en ligne." },
  { q: "Vous faites seulement des sites ?", r: "Non. Un site seul travaille à moitié : on regarde tout ce que vos clients voient avant de vous appeler, c'est-à-dire votre fiche Google, votre site, vos avis et vos réseaux sociaux, et on corrige ce qui les fait hésiter, avec un seul interlocuteur." },
  { q: "Pouvez-vous me garantir la première place sur Google ?", r: "Non, et personne ne peut honnêtement vous la promettre : Google indique lui-même qu'on ne peut pas payer pour un meilleur classement local. Ce qu'on travaille, ce sont les critères que Google décrit : une fiche complète et pertinente, des avis réguliers et une présence cohérente partout." },
  { q: "En combien de temps je verrai un effet ?", r: "Ce que vos clients voient change dès la mise en ligne : une fiche complète, un site clair, des avis avec réponses. La visibilité dans Google, elle, progresse sur plusieurs semaines, c'est pour cela qu'on suit votre dossier après la mise en ligne." },
  { q: "J'ai peu d'avis, ou des avis négatifs : c'est un problème ?", r: "C'est fréquent et ça se travaille. On met en place une façon simple de demander un avis à vos clients satisfaits et de répondre à chacun, y compris aux avis négatifs, calmement. Jamais de faux avis : c'est interdit et Google les supprime." },
  { q: "Je suis débordé, je n'ai pas le temps de m'en occuper.", r: "C'est justement le principe : vous continuez vos chantiers, on s'occupe du reste. Votre rôle se limite à nous donner quelques informations et à valider avant chaque mise en ligne." },
  { q: "Quels métiers accompagnez-vous ?", r: "Les artisans et les entreprises du bâtiment, seuls ou en équipe : couvreurs, façadiers, maçons, carreleurs, plombiers, électriciens, peintres, menuisiers, plaquistes et plâtriers, et les autres corps d'état." },
  { q: "Pourquoi l'audit est-il gratuit ?", r: "Pour que vous puissiez décider en connaissant la situation. Vous voyez le diagnostic, le score sur 100 et la priorité à traiter en premier, puis vous choisissez. Si votre image en ligne n'a pas besoin de nous, on vous le dit." },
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
