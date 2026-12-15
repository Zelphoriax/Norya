import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { SITE, jsonLd } from "@/lib/norya";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-serif" });

const description =
  "Norya rend l'image en ligne des artisans et entreprises du bâtiment aussi sérieuse que leur travail : audit gratuit de votre fiche Google, site et avis, puis Programme Autorité Pro.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Norya · Image en ligne des artisans et entreprises du bâtiment",
  description,
  alternates: { canonical: "/" }, // la page de référence reste noryalead.com
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Norya",
    title: "Norya · Vous perdez des clients sans le savoir.",
    description,
    images: [{ url: "/frames/bureau.jpg", width: 1280, height: 720, alt: "Le bureau Norya" }],
  },
  twitter: { card: "summary_large_image" },
  // Prototype : non indexé tant qu'il ne remplace pas le site en ligne. Passer à true le jour de la mise en ligne.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${serif.variable}`}>
      <body>
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()) }} />
      </body>
    </html>
  );
}
