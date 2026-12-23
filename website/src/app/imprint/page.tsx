import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { APP_VERSION } from "@/lib/spoonful-data";

export const metadata: Metadata = { title: "Impressum" };

export default function ImprintPage() {
  return (
    <LegalPage eyebrow="LEGAL" title="Impressum">
      <h2 className="pt-4 font-serif text-2xl">Anbieter</h2>
      <p>
        Spoonful wird betrieben von: Salem Ibrahim, Geiersberg 13, 35578 Wetzlar, Deutschland.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Kontakt</h2>
      <p>
        E-Mail: spoonfulsupport@gmail.com. Anfragen beantworten wir in der Regel innerhalb weniger Werktage. Eine Telefonhotline betreiben wir derzeit nicht.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Verantwortlich für den Inhalt</h2>
      <p>
        Salem Ibrahim, Anschrift wie oben.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Gegenstand des Angebots</h2>
      <p>
        Gegenstand dieses Angebots ist die Koch- und Rezept-Web-App Spoonful, erreichbar unter spoonful-app.vercel.app.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Umsatzsteuer</h2>
      <p>
        Spoonful ist derzeit vollständig kostenlos. Eine Umsatzsteuer-Identifikationsnummer ist daher nicht angegeben; sie wird bei kostenpflichtigen Angeboten an dieser Stelle ergänzt.
      </p>
      <h2 className="pt-4 font-serif text-2xl">EU-Streitbeilegung und Verbraucherschlichtung</h2>
      <p>
        Die von der EU-Kommission bereitgestellte Plattform zur Online-Streitbeilegung (OS-Plattform) wurde zum 20. Juli 2025 eingestellt; einen Link hierzu gibt es daher nicht mehr. Wir sind nicht verpflichtet und nicht bereit, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Haftung für Inhalte und Links</h2>
      <p>
        Für eigene Inhalte sind wir nach den allgemeinen Gesetzen verantwortlich, nicht jedoch für übermittelte oder gespeicherte fremde Informationen (Nutzerinhalte). Für Inhalte extern verlinkter Seiten ist stets der jeweilige Anbieter verantwortlich; bei Bekanntwerden von Rechtsverstößen entfernen wir solche Links unverzüglich.
      </p>
      <h2 className="pt-4 font-serif text-2xl">Urheberrecht</h2>
      <p>
        Design, Texte und Code der Website und App sind urheberrechtlich geschützt. Von Nutzern hochgeladene Rezepte, Bilder und Kommentare bleiben Eigentum der jeweiligen Nutzer.
      </p>
    </LegalPage>
  );
}
