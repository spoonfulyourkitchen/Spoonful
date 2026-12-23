import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Outfit } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { CookieBanner } from "@/components/CookieBanner";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MagneticProvider } from "@/components/MagneticProvider";
import { MagneticTutorial } from "@/components/MagneticTutorial";
import { LanguageProvider } from "@/lib/language-context";
import { formatNumber } from "@/lib/interpolate";
import { LANGUAGES } from "@/lib/i18n";
import { SCREENS } from "@/lib/screens";
import { APK_URL, APP_VERSION, LIBRARY_COUNT } from "@/lib/spoonful-data";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const SITE_URL = "https://spoonful-app.vercel.app";

const SITE_TITLE = "Spoonful — A Calmer Kitchen";

const SITE_DESCRIPTION =
  "Spoonful is a free cooking, nutrition and household app: " +
  `${formatNumber(LIBRARY_COUNT)} recipes, an AI Chef, your own recipe editor, ` +
  "calorie tracker, shopping list, community and shared household. Android APK, " +
  "web app and iOS waitlist.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Spoonful",
  title: {
    default: SITE_TITLE,
    template: "%s · Spoonful",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Spoonful",
    "Spoonful App",
    "Spoonful — A Calmer Kitchen",
    "A Calmer Kitchen",
    "spoonful a calmer kitchen",
    "spoonful vercel",
    "spoonful-app.vercel.app",
    "cooking app",
    "recipe app",
    "AI recipe generator",
    "AI Chef",
    "recipe creation",
    "Rezept erstellen",
    "Koch-App",
    "Rezepte-App",
    "calorie tracker",
    "Kalorien tracker",
    "shopping list app",
    "Einkaufsliste App",
    "household cooking app",
  ],
  authors: [{ name: "Spoonful", url: SITE_URL }],
  creator: "Spoonful",
  publisher: "Spoonful",
  category: "food & drink",
  icons: { icon: "/logo/mark.png" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Spoonful",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/logo/logo.png",
        width: 1024,
        height: 1024,
        alt: "Spoonful — A Calmer Kitchen",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/logo/logo.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_TITLE,
      alternateName: ["Spoonful", "Spoonful App", "A Calmer Kitchen", "spoonful vercel"],
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Spoonful",
      url: `${SITE_URL}/`,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/logo/logo.png`,
        width: 1024,
        height: 1024,
      },
      email: "spoonfulsupport@gmail.com",
      founder: { "@type": "Person", name: "Salem Ibrahim" },
      address: {
        "@type": "PostalAddress",
        addressLocality: "Wetzlar",
        addressCountry: "DE",
      },
    },
    {
      "@type": ["SoftwareApplication", "MobileApplication"],
      "@id": `${SITE_URL}/#app`,
      name: SITE_TITLE,
      alternateName: "Spoonful",
      applicationCategory: "LifestyleApplication",
      applicationSubCategory: "Cooking, recipes, nutrition, household",
      operatingSystem: "Android, iOS",
      softwareVersion: APP_VERSION,
      url: `${SITE_URL}/`,
      downloadUrl: APK_URL,
      installUrl: `${SITE_URL}/`,
      isAccessibleForFree: true,
      inLanguage: LANGUAGES.map((language) => language.code),
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
      },
      featureList: [
        ...SCREENS.map(
          (screen) => `${screen.title}: ${screen.description} ${screen.points.join(", ")}.`,
        ),
        "Create your own recipes in My Kitchen: title, description, ingredients, steps, time, servings, difficulty, calories and a cropped photo, saved privately and optionally shared with the household or the community.",
        "AI Chef can generate a recipe from ingredients or a video link and save it to My Kitchen.",
        "Magnetic UI in the native Android app: interface elements follow a real magnet via the magnetometer, with touch fallback.",
        "16 languages and 20 themes.",
        "Data export and account deletion in the settings.",
      ],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "What is Spoonful — A Calmer Kitchen?",
          acceptedAnswer: {
            "@type": "Answer",
            text: `Spoonful is a free cooking, nutrition and household app with ${formatNumber(LIBRARY_COUNT)} recipes, an AI Chef, its own recipe editor, a calorie tracker, a shopping list, a community and a shared household.`,
          },
        },
        {
          "@type": "Question",
          name: "Can I create my own recipes in Spoonful?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. In My Kitchen, tap + / Create your first recipe, enter title, description, ingredients, steps, time, servings, difficulty and calories, add a photo with crop, then save it privately or share it with the household or community. AI Chef recipes can be saved there too.",
          },
        },
        {
          "@type": "Question",
          name: "Is Spoonful free and which platforms does it support?",
          acceptedAnswer: {
            "@type": "Answer",
            text: `Spoonful is free. It runs on Android (APK, version ${APP_VERSION}), iOS (waitlist) and as a web app at ${SITE_URL}. AI Chef includes three free generations per day.`,
          },
        },
      ],
    },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable}`}>
      <body className="font-sans bg-cream text-ink antialiased min-h-screen flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <LanguageProvider>
          <MagneticProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <CookieBanner />
            <MagneticTutorial />
          </MagneticProvider>
        </LanguageProvider>
        <Analytics />
      </body>
    </html>
  );
}
