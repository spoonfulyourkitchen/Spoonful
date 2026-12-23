import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Cookies" };

export default function CookiesPage() {
  return (
    <LegalPage eyebrow="LEGAL" title="Cookie-Richtlinie">
      <h2 className="pt-4 font-serif text-2xl">Technisch notwendige Cookies und LocalStorage</h2>
      <p>
        Diese Website ist eine Web-App. Anstelle klassischer Cookies nutzen wir primär den LocalStorage und SessionStorage deines Browsers, um die App funktionsfähig zu halten.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Was im Browser gespeichert wird:</h2>
      <ul className="list-disc space-y-2 pl-5 mt-2">
        <li>Anmeldung und Sitzung (Session-Token, bis zum Ausloggen bzw. Ablauf)</li>
        <li>Design-Auswahl (dauerhaft)</li>
        <li>Sprache (dauerhaft)</li>
        <li>Status der E-Mail-Bestätigung (bis zur Bestätigung)</li>
        <li>Erinnerungs-Einstellungen und Nährwert-Zielwerte (änderbar)</li>
        <li>Offline-Zwischenspeicher für Rezepte, Tracker und Einkaufsliste</li>
        <li>Bibliotheksfilter und KI-Verlauf (bis zur Löschung)</li>
        <li>Infrastruktur-Cookies des Hosters Vercel (z. B. <code>__vercel_jwt</code> für das Laden der Seite, maximal wenige Stunden gültig)</li>
      </ul>
      <h2 className="pt-4 font-serif text-2xl">Zweck</h2>
      <p>
        Diese Speicher sind technisch erforderlich, damit die Web-App dich angemeldet hält, offline funktioniert und deine Einstellungen behält. Eine Einwilligung nach § 25 Abs. 1 TDDDG ist für technisch notwendige Speicher nicht nötig.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Kein Tracking</h2>
      <p>
        Es gibt keine Tracking-, Analyse- oder Werbe-Cookies und keine Werbe-Netzwerke von Drittanbietern. Wir bilden keine Nutzerprofile.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Externe Verbindungen</h2>
      <p>
        Nur wenn die jeweilige Funktion genutzt wird, verbindet sich die App mit externen Diensten: Supabase (Daten und Anmeldung, EU), Google (E-Mail-Versand, Übersetzung), MyMemory/Translated SRL (Übersetzung, EU), OpenRouter (KI-Funktionen) sowie Bildserver beim Laden externer Rezeptbilder. Dabei wird technisch bedingt deine IP-Adresse an den jeweiligen Anbieter übermittelt.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Löschen und Verwalten</h2>
      <p>
        Du kannst den LocalStorage und Cookies in deinen Browser-Einstellungen jederzeit löschen. Achtung: Dadurch wirst du ausgeloggt und Einstellungen gehen verloren. Dein Konto löschst du dauerhaft in den App-Einstellungen über "Delete my account".
      </p>
    </LegalPage>
  );
}
