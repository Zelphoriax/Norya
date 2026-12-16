// Blog Norya : articles qui répondent aux questions des artisans et des entreprises du bâtiment
// sur leur image en ligne. Chaque chiffre renvoie à sa source (liste en bas de chaque article).

export type Source = { nom: string; url: string };
export type Bloc = { h: string; p?: string[]; liste?: string[] };
export type Article = {
  slug: string;
  titre: string;
  description: string; // chapô, aussi utilisé pour les moteurs de recherche
  date: string; // AAAA-MM-JJ
  lecture: number; // minutes
  blocs: Bloc[];
  sources: Source[];
};

const S = {
  googleFiche: {
    nom: "Google, aide Fiche d'établissement : « Conseils pour améliorer votre fiche »",
    url: "https://support.google.com/business/answer/10515606?hl=fr",
  },
  googleClassement: {
    nom: "Google, aide Fiche d'établissement : « Améliorer votre classement local sur Google »",
    url: "https://support.google.com/business/answer/7091?hl=fr",
  },
  brightlocal2025: {
    nom: "BrightLocal, Local Consumer Review Survey 2025",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey-2025/",
  },
  brightlocal2024: {
    nom: "BrightLocal, Local Consumer Review Survey 2024",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey-2024/",
  },
  thinkLocal: {
    nom: "Think with Google, recherches « à proximité » sur mobile",
    url: "https://www.thinkwithgoogle.com/data/mobile-near-me-searches/",
  },
  thinkVitesse: {
    nom: "Think with Google, « Find out how you stack up to new industry benchmarks for mobile page speed »",
    url: "https://www.thinkwithgoogle.com/marketing-strategies/app-and-mobile/mobile-page-speed-new-industry-benchmarks/",
  },
  franceNum2024: {
    nom: "Ministère de l'Économie, baromètre France Num 2024 de la transformation numérique des TPE et PME",
    url: "https://www.economie.gouv.fr/actualites/transformation-numerique-france-num-sort-son-barometre-2024-ou-en-sont-les-tpepme",
  },
  franceNumPrix: {
    nom: "France Num, « Combien payer pour un site web ou un site e-commerce ? »",
    url: "https://www.francenum.gouv.fr/guides-et-conseils/developpement-commercial/site-web/combien-payer-pour-un-site-web-ou-un-site-e",
  },
  arcep2025: {
    nom: "Arcep, Arcom, CGE et ANCT (enquête Crédoc), Baromètre du numérique, édition 2025",
    url: "https://www.arcep.fr/cartes-et-donnees/nos-publications-chiffrees/barometre-du-numerique/le-barometre-du-numerique-edition-2025.html",
  },
  unbounce: {
    nom: "Unbounce, Conversion Benchmark Report, secteur Home improvement",
    url: "https://unbounce.com/industry/home-improvement/",
  },
  calcunet: {
    nom: "Calcunet, « Combien coûte un site internet en 2026 ? » (relevé de tarifs)",
    url: "https://calcunet.fr/articles/combien-coute-site-internet-2026/",
  },
  fabrique: {
    nom: "La Fabrique du Net, « Prix et devis d'un site internet » (relevé de tarifs d'agences)",
    url: "https://www.lafabriquedunet.fr/agences/pages/agences-site-internet/tarifs",
  },
  sdes: {
    nom: "SDES / ONRE, rénovations énergétiques d'ampleur aidées en 2024 (infographie)",
    url: "https://www.statistiques.developpement-durable.gouv.fr/sites/default/files/2026-07/statistiques_sdes_rapport_18_onre_renovations_energetiques_ampleur_2024_infographie.pdf",
  },
  mentions: {
    nom: "Service-public.fr, « Quelles sont les mentions obligatoires sur un site internet ? »",
    url: "https://entreprendre.service-public.gouv.fr/vosdroits/F31228",
  },
  zepros: {
    nom: "Zepros Bâti, « Les rénovations en repli au premier trimestre 2024 »",
    url: "https://bati.zepros.fr/actu-generale/renovations-repli-premier-trimestre-2024",
  },
} satisfies Record<string, Source>;

export const articles: Article[] = [
  {
    slug: "combien-rapporte-un-site-internet",
    titre: "Combien peut vous rapporter votre site internet, par mois et par an ?",
    description:
      "Un calcul simple, avec de vrais taux de conversion, pour estimer ce qu'un site bien fait rapporte à une entreprise du bâtiment. Et pourquoi la réponse dépend surtout de ce que vos clients voient.",
    date: "2026-12-16",
    lecture: 7,
    blocs: [
      {
        h: "La bonne question n'est pas « combien coûte un site », mais « combien il rapporte »",
        p: [
          "Un site internet ne rapporte rien par lui-même : il rapporte quand un client qui vous cherche le trouve, a confiance, et vous appelle. Pour estimer ce qu'il peut vous apporter, il suffit de suivre ce chemin, étape par étape, avec vos propres chiffres.",
          "Ce chemin existe déjà, que vous ayez un site ou non. Selon le baromètre France Num 2024, mené auprès de 10 125 entreprises, 56 % des TPE et PME tirent déjà au moins 5 % de leurs clients d'internet. Vos clients passent par là ; la question est de savoir s'ils s'arrêtent chez vous ou chez un concurrent.",
        ],
      },
      {
        h: "La formule, en quatre chiffres",
        liste: [
          "Le nombre de visiteurs par mois sur votre site (votre fiche Google vous donne aussi le nombre d'appels et de demandes d'itinéraire).",
          "Le taux de conversion : la part de visiteurs qui vous appellent ou demandent un devis.",
          "Votre taux de signature : sur les devis envoyés, combien deviennent des chantiers.",
          "Votre panier moyen : le montant moyen d'un chantier.",
        ],
      },
      {
        h: "Le calcul",
        p: ["Chiffre d'affaires mensuel = visiteurs × taux de conversion × taux de signature × panier moyen. Multipliez par douze pour l'année."],
      },
      {
        h: "Le taux de conversion : ce que disent les données",
        p: [
          "Unbounce a analysé 4 372 pages de sociétés de travaux et d'amélioration de l'habitat : la moitié d'entre elles transforment plus de 2,6 % de leurs visiteurs en demandes, et les meilleures (le quart supérieur) atteignent 19,5 %. Unbounce note aussi que les pages de services à domicile font environ 1,5 fois mieux que la moyenne de ce secteur.",
          "L'écart entre 2,6 % et 19,5 % est tout l'enjeu : à trafic égal, une page qui rassure, qui montre des chantiers et qui permet d'appeler en un geste peut recevoir sept fois plus de demandes qu'une page qui fait hésiter.",
        ],
      },
      {
        h: "Un exemple chiffré (à remplacer par vos chiffres)",
        p: [
          "Les chiffres ci-dessous sont des hypothèses d'illustration, pas des promesses. Seul le taux de conversion médian (2,6 %) vient de l'étude citée.",
        ],
        liste: [
          "Petite entreprise, 100 visiteurs par mois : 100 × 2,6 % ≈ 2,6 demandes. Si vous en signez une sur trois avec un panier moyen de 4 000 €, cela fait environ 3 500 € par mois, soit près de 42 000 € par an.",
          "Entreprise plus visible, 300 visiteurs par mois : 300 × 2,6 % ≈ 7,8 demandes, soit environ 2,6 chantiers signés et 10 400 € par mois, autour de 125 000 € par an.",
          "Même trafic de 300 visiteurs, avec un taux de conversion de 6 % (bien en dessous des meilleurs du secteur) : environ 18 demandes et 6 chantiers par mois, soit 24 000 €.",
        ],
      },
      {
        h: "Et pour les gros chantiers ?",
        p: [
          "Un seul gros projet change complètement le calcul. D'après le service statistique du ministère (SDES), les rénovations énergétiques d'ampleur aidées en 2024 représentaient en moyenne autour de 53 000 € de travaux pour les ménages modestes et 60 000 € pour les plus aisés. Un seul chantier de ce type gagné grâce à votre image en ligne rembourse plusieurs fois le prix d'un site.",
        ],
      },
      {
        h: "Ce qui fait vraiment varier le résultat",
        liste: [
          "Votre fiche Google : c'est souvent elle qu'on voit avant le site, et elle génère des appels directs.",
          "Vos avis : leur nombre, leur note et vos réponses décident souvent si l'on vous appelle.",
          "Vos photos de chantiers : ce sont vos meilleures preuves.",
          "La facilité de contact : un numéro cliquable sur mobile et une demande de devis en quelques champs.",
        ],
      },
      {
        h: "Notre approche",
        p: [
          "C'est pour cela que Norya ne travaille pas le site seul : on regarde tout ce que vos clients voient, puis on corrige ce qui les fait hésiter. L'audit est offert : vous voyez le diagnostic avant de décider quoi que ce soit.",
        ],
      },
    ],
    sources: [S.franceNum2024, S.unbounce, S.sdes],
  },
  {
    slug: "combien-coute-un-site-internet",
    titre: "Combien coûte un site internet pour une entreprise du bâtiment ?",
    description:
      "Création, nom de domaine, hébergement, maintenance : les vrais postes de coût d'un site, les fourchettes de prix relevées sur le marché, et les questions à poser avant de signer.",
    date: "2026-12-16",
    lecture: 6,
    blocs: [
      {
        h: "Pourquoi les prix vont du simple au décuple",
        p: [
          "France Num, le service de l'État qui accompagne les entreprises dans le numérique, le résume ainsi : le prix d'un site dépend surtout du nombre de pages et des fonctionnalités, et il faut ajouter des frais qui reviennent chaque année (hébergement, nom de domaine, maintenance). Deux devis peuvent donc parler de deux choses très différentes.",
        ],
      },
      {
        h: "Les fourchettes relevées sur le marché",
        p: [
          "Il n'existe pas de grille officielle. Les relevés de tarifs publiés en 2025 et 2026 donnent des ordres de grandeur pour un site vitrine :",
        ],
        liste: [
          "Créateur de site à faire soi-même : quelques dizaines à quelques centaines d'euros par an, mais tout le travail (textes, photos, réglages) est pour vous.",
          "Indépendant (freelance) : à partir d'environ 1 000 €.",
          "Agence : le plus souvent entre 2 000 € et 8 000 € pour un site vitrine.",
          "Frais annuels (hébergement et maintenance) : de 80 € à 1 400 € par an selon les relevés.",
        ],
      },
      {
        h: "Les coûts qu'on oublie",
        liste: [
          "Le nom de domaine, à renouveler chaque année : vérifiez qu'il est bien à votre nom.",
          "L'hébergement et les mises à jour de sécurité.",
          "Les textes et les photos : un site vide ou générique ne rassure personne.",
          "La fiche Google et les avis : un site seul, sans fiche complète ni avis récents, travaille à moitié.",
          "Votre temps : un site « pas cher » que vous devez remplir le soir après les chantiers coûte souvent plus qu'il n'y paraît.",
        ],
      },
      {
        h: "Les questions à poser avant de signer",
        liste: [
          "Qu'est-ce qui est inclus exactement : textes, photos, fiche Google, avis ?",
          "Quels frais reviendront chaque année, et combien ?",
          "Le nom de domaine et le site sont-ils à mon nom ?",
          "Le site est-il pensé d'abord pour le téléphone ?",
          "Qui suit mon dossier, et que se passe-t-il après la mise en ligne ?",
        ],
      },
      {
        h: "Chez Norya",
        p: [
          "Le Programme Autorité Pro coûte 2 500 €, prix confirmé avant de commencer. Il ne couvre pas seulement un site : l'audit, la correction de votre image partout où l'on vous trouve (site, fiche Google, avis, réseaux), la mise en avant de vos preuves de sérieux, puis trois semaines de suivi après la mise en ligne. L'audit, lui, est offert et sans engagement.",
          "Pour juger un prix, comparez-le à ce que le site peut vous rapporter : nous détaillons le calcul dans l'article « Combien peut vous rapporter votre site internet ? ».",
        ],
      },
    ],
    sources: [S.franceNumPrix, S.calcunet, S.fabrique],
  },
  {
    slug: "de-quoi-a-besoin-votre-site",
    titre: "De quoi votre site a-t-il vraiment besoin pour fonctionner ?",
    description:
      "Pas de gadgets : les éléments qui font qu'un visiteur appelle une entreprise du bâtiment plutôt qu'une autre, et les obligations à ne pas oublier.",
    date: "2026-12-16",
    lecture: 6,
    blocs: [
      {
        h: "D'abord, un site pensé pour le téléphone",
        p: [
          "Selon le Baromètre du numérique 2025 (enquête du Crédoc pour l'Arcep et l'Arcom), 94 % des Français utilisent internet et le smartphone est devenu l'équipement le plus répandu. Votre client vous cherche souvent depuis son téléphone, parfois depuis le chantier d'un voisin : votre site doit être lisible et utilisable d'un pouce.",
          "Il doit aussi être rapide. Les données de Google sur la vitesse des pages mobiles montrent que 53 % des visites sont abandonnées quand une page met plus de trois secondes à s'afficher.",
        ],
      },
      {
        h: "Les sept éléments qui font appeler",
        liste: [
          "Votre métier et votre zone d'intervention, visibles tout de suite : le visiteur doit savoir en une seconde qu'il est au bon endroit.",
          "Un numéro de téléphone cliquable, en haut de chaque page.",
          "Une demande de devis courte : quelques champs, pas un formulaire administratif.",
          "Des photos de vos vrais chantiers, avant et après si possible.",
          "Vos avis clients, ou un lien vers votre fiche Google.",
          "Vos preuves de sérieux : assurance décennale, qualifications et labels (RGE par exemple), années d'expérience.",
          "Des coordonnées identiques partout : même nom, même adresse, même numéro que sur votre fiche Google et vos devis.",
        ],
      },
      {
        h: "Les obligations à ne pas oublier",
        p: [
          "Un site professionnel doit afficher des mentions légales : identité de l'entreprise, numéro d'immatriculation, coordonnées, hébergeur, et une information sur les données personnelles dès que vous collectez des contacts par un formulaire. Service-public.fr en donne la liste complète.",
        ],
      },
      {
        h: "Ce dont il n'a pas besoin",
        liste: [
          "D'une animation d'accueil qui fait attendre.",
          "De dizaines de pages vides ou de textes copiés d'ailleurs.",
          "D'un vocabulaire technique que vos clients ne comprennent pas.",
        ],
      },
      {
        h: "Un site ne travaille jamais seul",
        p: [
          "Beaucoup de clients voient votre fiche Google avant votre site, et lisent vos avis avant de vous appeler. C'est pour cela que l'audit Norya regarde les quatre ensemble : fiche Google, site, avis et réseaux sociaux, avec un score sur 100 et la priorité à traiter en premier.",
        ],
      },
    ],
    sources: [S.arcep2025, S.thinkVitesse, S.mentions],
  },
  {
    slug: "pourquoi-une-fiche-google-complete",
    titre: "Pourquoi une fiche Google complète change tout",
    description:
      "Selon Google, une fiche complète rend une entreprise 2,7 fois plus digne de confiance aux yeux des clients. Ce que « complète » veut vraiment dire, et comment Google classe les entreprises locales.",
    date: "2026-12-16",
    lecture: 6,
    blocs: [
      {
        h: "Votre fiche Google, c'est souvent votre première impression",
        p: [
          "Quand quelqu'un tape « couvreur » ou « plombier » suivi du nom de sa ville, Google affiche une carte et trois entreprises avant même les sites internet. C'est là que se joue une grande partie des appels.",
          "Think with Google indique que les trois quarts environ des personnes qui recherchent quelque chose à proximité sur leur smartphone se rendent dans un établissement lié dans la journée. La recherche locale est un moment de décision.",
        ],
      },
      {
        h: "Ce que Google dit lui-même des fiches complètes",
        p: [
          "Dans son aide officielle, Google indique que les clients sont 2,7 fois plus susceptibles de considérer une entreprise comme fiable quand sa fiche est complète, 70 % plus susceptibles de s'y rendre et 50 % plus susceptibles d'envisager un achat.",
        ],
      },
      {
        h: "Comment Google choisit les entreprises qu'il montre",
        p: [
          "Google explique que le classement local repose sur trois critères : la pertinence (votre fiche correspond-elle à la recherche ?), la distance et la notoriété. Le nombre d'avis et leur note comptent dans la notoriété. Google précise aussi qu'on ne peut pas payer pour obtenir un meilleur classement local : il se travaille.",
        ],
      },
      {
        h: "Une fiche complète, concrètement",
        liste: [
          "La bonne catégorie principale (votre métier exact) et les catégories secondaires utiles.",
          "Votre zone d'intervention, vos horaires et un numéro qui répond.",
          "Une description claire de ce que vous faites et pour qui.",
          "La liste de vos services.",
          "Des photos récentes de vos chantiers, de votre équipe, de vos véhicules.",
          "Des avis réguliers, et une réponse à chacun.",
          "Les mêmes coordonnées que sur votre site et vos devis.",
        ],
      },
      {
        h: "L'erreur la plus fréquente",
        p: [
          "Créer la fiche puis l'oublier. Une fiche sans photo récente, avec des avis sans réponse ou des horaires faux, envoie le message inverse de votre sérieux sur les chantiers. C'est le premier volet de l'audit Norya : note et nombre d'avis, photos, catégorie, horaires, téléphone et réponses aux avis.",
        ],
      },
    ],
    sources: [S.googleFiche, S.googleClassement, S.thinkLocal],
  },
  {
    slug: "etre-mis-en-avant-en-ligne-batiment",
    titre: "De quoi une entreprise du bâtiment a besoin pour être mise en avant en ligne",
    description:
      "Fiche Google, avis, site, photos, réseaux : les briques d'une image en ligne qui rassure, dans l'ordre où vos clients les voient.",
    date: "2026-12-16",
    lecture: 6,
    blocs: [
      {
        h: "Vos clients vous cherchent avant de vous appeler",
        p: [
          "Même recommandé par un voisin, vous serez cherché sur internet. Dans l'enquête BrightLocal 2025, seuls 4 % des consommateurs disent ne jamais lire d'avis en ligne sur les entreprises locales. Ce qu'ils trouvent décide s'ils vous appellent.",
          "Côté entreprises, le baromètre France Num 2024 montre que 65 % des TPE et PME ont un site internet : ne pas en avoir, ou en avoir un qui fait daté, vous met en retrait face à vos concurrents.",
        ],
      },
      {
        h: "Les briques, dans l'ordre où le client les voit",
        liste: [
          "La fiche Google : souvent la première chose vue, avec votre note et vos photos.",
          "Les avis : leur nombre, leur fraîcheur et vos réponses.",
          "Le site : il confirme votre sérieux et transforme la visite en appel.",
          "Les photos de chantiers : la preuve concrète de votre savoir-faire.",
          "Les réseaux sociaux : pas obligatoires, mais une page abandonnée depuis trois ans fait plus de mal que pas de page du tout.",
          "La cohérence : même nom, même numéro, même logo partout.",
        ],
      },
      {
        h: "Les preuves de sérieux propres au bâtiment",
        p: [
          "Dans votre métier, la confiance repose sur des preuves : assurance décennale, qualifications, labels comme RGE pour les travaux de rénovation énergétique, années d'expérience, chantiers comparables déjà réalisés. Elles existent souvent, mais restent invisibles en ligne. Les mettre en avant est l'un des leviers les plus simples.",
        ],
      },
      {
        h: "Ce que Norya met en place",
        p: [
          "On localise ce qui fait hésiter vos clients, on le traite partout où l'on vous trouve, puis on suit le résultat pendant trois semaines. Vous gardez la main : rien n'est mis en ligne sans votre accord.",
        ],
      },
    ],
    sources: [S.brightlocal2025, S.franceNum2024],
  },
  {
    slug: "deja-un-site-et-booke",
    titre: "« J'ai déjà un site et je suis booké » : à quoi sert une mise en avant en ligne ?",
    description:
      "Quand l'agenda est plein, l'image en ligne ne sert plus à trouver des chantiers mais à choisir les bons, mieux les vendre, recruter et tenir quand le marché ralentit.",
    date: "2026-12-16",
    lecture: 5,
    blocs: [
      {
        h: "Être plein, c'est une bonne nouvelle. Ce n'est pas une garantie",
        p: [
          "Le marché du bâtiment monte et descend. Début 2024, la presse professionnelle relevait déjà un repli des rénovations. Les entreprises qui traversent le mieux ces périodes sont celles qu'on trouve et qu'on choisit facilement quand les demandes se raréfient.",
        ],
      },
      {
        h: "Choisir ses chantiers au lieu de les subir",
        p: [
          "Une image en ligne solide fait venir plus de demandes que vous ne pouvez en traiter. C'est exactement ce qui vous permet de trier : garder les chantiers les plus intéressants, dans votre zone, au bon prix, et dire non au reste sans inquiétude.",
        ],
      },
      {
        h: "Être payé au juste prix",
        p: [
          "Un client qui a vu vos chantiers, vos avis et vos preuves de sérieux discute moins le devis. Une image qui reflète la qualité de votre travail rend votre prix légitime avant même le premier rendez-vous.",
        ],
      },
      {
        h: "Les opportunités qui ne vous appellent pas",
        p: [
          "Un architecte qui cherche un partenaire, un promoteur qui prépare un programme, une collectivité qui consulte, un client qui prépare un gros projet : ces personnes vous cherchent en ligne avant de vous contacter. Si elles ne trouvent rien de rassurant, elles passent au suivant, et vous ne saurez jamais qu'elles existaient.",
        ],
      },
      {
        h: "Recruter",
        p: [
          "Un compagnon ou un apprenti qui hésite entre deux entreprises regarde lui aussi ce qu'il trouve en ligne. Une entreprise qui montre ses chantiers, son équipe et ses avis attire plus facilement de bons profils.",
        ],
      },
      {
        h: "Et le bouche-à-oreille ?",
        p: [
          "Il reste votre meilleur canal, mais il passe désormais par Google : la personne recommandée tape votre nom avant d'appeler. Dans l'enquête BrightLocal 2025, seuls 4 % des consommateurs ne lisent jamais d'avis. Votre image en ligne confirme, ou fragilise, la recommandation.",
        ],
      },
    ],
    sources: [S.zepros, S.brightlocal2025],
  },
  {
    slug: "avis-google-repondre",
    titre: "Avis Google : pourquoi chaque réponse compte",
    description:
      "88 % des consommateurs choisiraient une entreprise qui répond à tous ses avis. Comment obtenir des avis réguliers et y répondre sans y passer vos soirées.",
    date: "2026-12-16",
    lecture: 5,
    blocs: [
      {
        h: "Répondre, c'est déjà rassurer",
        p: [
          "Dans l'enquête BrightLocal 2024, 88 % des consommateurs disent qu'ils feraient appel à une entreprise qui répond à tous ses avis, contre 47 % pour une entreprise qui n'y répond pas du tout. Vos réponses sont lues par les futurs clients autant que les avis eux-mêmes.",
        ],
      },
      {
        h: "Les avis comptent aussi pour Google",
        p: [
          "Google indique que le nombre d'avis et leur note entrent dans le classement local. Des avis réguliers vous rendent plus visible sur la carte, là où les clients choisissent.",
        ],
      },
      {
        h: "Comment obtenir des avis régulièrement",
        liste: [
          "Demander au bon moment : à la fin du chantier, quand le client est satisfait.",
          "Rendre la chose facile : un lien direct vers votre fiche, par SMS.",
          "Ne jamais acheter ni inventer d'avis : c'est interdit, et Google les supprime.",
        ],
      },
      {
        h: "Comment répondre",
        liste: [
          "À un avis positif : remercier, citer le chantier, rester sobre.",
          "À un avis négatif : répondre calmement, reconnaître ce qui doit l'être, proposer d'en parler directement. Le futur client juge surtout votre réaction.",
        ],
      },
      {
        h: "Avec Norya",
        p: [
          "Le travail sur vos avis fait partie du Programme Autorité Pro : on met en place une façon simple de les demander et d'y répondre, pour que vos avis reflètent la qualité de vos chantiers.",
        ],
      },
    ],
    sources: [S.brightlocal2024, S.googleClassement],
  },
  {
    slug: "site-ou-fiche-google-par-quoi-commencer",
    titre: "Site internet ou fiche Google : par quoi commencer ?",
    description:
      "Quand on n'a ni le temps ni l'envie de tout faire, voici l'ordre qui rapporte le plus vite, et pourquoi les deux finissent par travailler ensemble.",
    date: "2026-12-16",
    lecture: 4,
    blocs: [
      {
        h: "Si vous ne deviez faire qu'une chose cette semaine",
        p: [
          "Complétez votre fiche Google. Elle est gratuite, elle apparaît souvent avant les sites, et Google indique qu'une fiche complète rend une entreprise 2,7 fois plus digne de confiance aux yeux des clients.",
        ],
      },
      {
        h: "Pourquoi le site vient juste après",
        p: [
          "La fiche donne envie ; le site confirme. Il montre vos chantiers en détail, explique vos services, et permet une demande de devis. Et dans les données d'Unbounce, l'écart entre une page moyenne (2,6 % de visiteurs qui demandent un contact) et les meilleures (19,5 %) montre qu'un site bien construit fait une vraie différence.",
        ],
      },
      {
        h: "L'ordre que nous recommandons",
        liste: [
          "1. Fiche Google complète, avec photos et bonnes catégories.",
          "2. Une méthode simple pour obtenir des avis et y répondre.",
          "3. Un site rapide, pensé pour le téléphone, avec vos chantiers.",
          "4. Les mêmes coordonnées partout.",
          "5. Les réseaux sociaux, seulement si vous pouvez les faire vivre.",
        ],
      },
      {
        h: "Ou laisser quelqu'un regarder pour vous",
        p: [
          "L'audit Norya vous donne en 30 minutes un score sur 100 et la priorité à traiter en premier, volet par volet. Il est offert et sans engagement.",
        ],
      },
    ],
    sources: [S.googleFiche, S.unbounce],
  },
];

export const articleBySlug = (slug: string) => articles.find((a) => a.slug === slug);
