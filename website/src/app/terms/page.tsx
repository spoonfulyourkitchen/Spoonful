import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "AGB" };

export default function TermsPage() {
  return (
    <LegalPage eyebrow="LEGAL" title="Allgemeine Geschäftsbedingungen">
      <h2 className="pt-4 font-serif text-2xl">1. Geltungsbereich und Anbieter</h2>
      <p>
        Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für die Nutzung der Web-App Spoonful, betrieben von Salem Ibrahim, Geiersberg 13, 35578 Wetzlar, Deutschland (nachfolgend "wir"). Vertragspartner wird, wer ein Konto anlegt oder die App nutzt. Abweichende Bedingungen erkennen wir nur an, wenn wir ihnen ausdrücklich zustimmen.
      </p>
      <h2 className="pt-4 font-serif text-2xl">2. Leistungsumfang</h2>
      <p>
        Spoonful bietet: Rezeptbibliothek mit Suche und Sortierung, eigene und gespeicherte Rezepte mit Sammlungen, KI-Rezeptgenerierung und Nährwert-Schätzung, Rezept-Übersetzungen, Community-Bereich (Teilen, Kommentare, Fotos, Likes, Bewertungen, Follower), Melde-Funktion für Inhalte, Kochmodus mit Timern, Kalorien- und Gewichts-Tracker mit Wochenauswertung, Einkaufsliste mit Sortierung und Teilen, Erinnerungen sowie Datenexport und Kontolöschung. Die Nutzung ist derzeit kostenlos. Wir behalten uns vor, künftig kostenpflichtige Funktionen einzuführen; diese kündigen wir vorher an.
      </p>
      <h2 className="pt-4 font-serif text-2xl">3. Registrierung, Konto und Mindestalter</h2>
      <p>
        Für die Nutzung ist ein Konto ab 13 Jahren erforderlich. Du verpflichtest dich zu wahrheitsgemäßen Angaben, zur Geheimhaltung deiner Zugangsdaten und dazu, dein Konto nicht an Dritte zu überlassen. Die E-Mail-Adresse bestätigst du mit einem 8-stelligen Code. Du bist für Aktivitäten über dein Konto verantwortlich. Bei Missbrauch, Täuschung oder Verstößen gegen diese AGB dürfen wir Konten sperren oder löschen.
      </p>
      <h2 className="pt-4 font-serif text-2xl">4. Nutzerinhalte und Rechteeinräumung</h2>
      <p>
        Du bleibst Inhaber aller Rechte an deinen Inhalten (Rezepte, Bilder, Kommentare, Bewertungen). Damit wir sie speichern, sichern, anzeigen und — nur bei von dir geteilten Inhalten — anderen Nutzern zugänglich machen können, räumst du uns ein einfaches, unentgeltliches, nicht ausschließliches und auf die Dauer der Nutzung begrenztes Nutzungsrecht ein. Geteilte Rezepte dürfen zur Anzeige in andere Sprachen übersetzt werden. Du sicherst zu, dass du die erforderlichen Rechte besitzt und keine Rechte Dritter verletzt.
      </p>
      <h2 className="pt-4 font-serif text-2xl">5. Community-Regeln, Meldungen und Moderation</h2>
      <p>
        Untersagt sind rechtswidrige, beleidigende, diskriminierende, gewaltverherrlichende, irreführende oder werbliche Inhalte sowie das Hochladen fremder Bilder. Nutzer können Inhalte über die Melde-Funktion anzeigen; wir prüfen Meldungen und können Inhalte entfernen, ausblenden oder Konten sperren. Bei schweren oder wiederholten Verstößen behalten wir uns die endgültige Löschung des Kontos vor.
      </p>
      <h2 className="pt-4 font-serif text-2xl">6. KI-Inhalte und Nährwertangaben</h2>
      <p>
        Rezepte des AI Chef und Nährwert-Schätzungen werden automatisiert erstellt und können fehlerhaft oder unvollständig sein. Sie stellen keine medizinische, allergologische oder Ernährungsberatung dar. Prüfe Zutaten, Allergene, Mengen und Garzeiten stets selbst und beachte die Hinweise auf Lebensmittelverpackungen. Angaben zu Kalorien und Nährwerten sind Schätzwerte ohne Gewähr.
      </p>
      <h2 className="pt-4 font-serif text-2xl">7. Verfügbarkeit, Updates und Änderungen der Web-App</h2>
      <p>
        Wir bemühen uns um eine hohe Verfügbarkeit, können sie aber nicht garantieren (Wartung, Störungen, Internetverbindung, Dienste Dritter). Die Web-App wird regelmäßig aktualisiert. Funktionen können entfallen oder sich ändern, wenn dies technisch oder rechtlich erforderlich ist.
      </p>
      <h2 className="pt-4 font-serif text-2xl">8. Haftung</h2>
      <p>
        Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit sowie bei übernommenen Garantien. Bei einfacher Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren, vertragstypischen Schaden. Für Inhalte, die Nutzer eingestellt haben, haften wir als Diensteanbieter nicht; sobald wir von einem klaren Rechtsverstoß Kenntnis erhalten, entfernen wir den Inhalt unverzüglich.
      </p>
      <h2 className="pt-4 font-serif text-2xl">9. Laufzeit, Kündigung und Kontolöschung</h2>
      <p>
        Du kannst dein Konto jederzeit in der App unter Einstellungen → "Delete my account" löschen; damit endet die Nutzung. Wir können den Nutzungsvertrag bei Verstößen gegen diese AGB oder bei Missbrauch mit sofortiger Wirkung kündigen. Nach der Löschung ist eine Wiederherstellung deiner Daten nicht möglich – nutze vorher bei Bedarf "Export my data".
      </p>
      <h2 className="pt-4 font-serif text-2xl">10. Änderungen dieser AGB</h2>
      <p>
        Wir passen diese AGB an, wenn sich Funktionen, Dienste oder Rechtslage ändern. Änderungen kündigen wir in der App mit angemessener Frist an. Wenn du nicht zustimmst, kannst du die Nutzung beenden und dein Konto löschen; deine gesetzlichen Rechte bleiben unberührt.
      </p>
      <h2 className="pt-4 font-serif text-2xl">11. Schlussbestimmungen</h2>
      <p>
        Es gilt deutsches Recht unter Ausschluss des UN-Kaufrechts; zwingende Verbraucherschutzvorschriften deines Aufenthaltsstaats bleiben unberührt. Sollte eine Bestimmung unwirksam sein, bleibt der übrige Vertrag wirksam. Anbieter und Verbraucher sind nicht verpflichtet, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. Fragen zu diesen AGB: spoonfulsupport@gmail.com.
      </p>
    </LegalPage>
  );
}
