# LiveOS – persönliche Allzweck-KI

Responsive KI-Chat-App mit E-Mail-Registrierung, Passwort-Wiederherstellung, privaten synchronisierten Chats und einer Local-First-KI. Normale Textnachrichten werden direkt im Browser über WebGPU mit einem passenden Qwen-2.5-Modell verarbeitet. Externe KI-Fallbacks sind deaktiviert.

## Projekt
- Live-App: https://liveosai.github.io/LiveOS/
- Repository: https://github.com/liveosai/LiveOS
- Supabase-Projekt: `hwopliqwicmzpeuvzvlk` (eu-central-1)
- Lokale Modelle: Qwen2.5 Instruct in 0.5B-, 1.5B-, 3B- und 7B-MLC-Varianten; die Auswahl richtet sich nach Gerät, freigeschalteter Stufe und WebGPU-Fähigkeiten
- Laufzeit: WebLLM über WebGPU; Modellgewichte werden beim ersten Start geladen und im Browsercache gespeichert.

## LiveOS-Stufen und Zugangscodes
LiveOS verwendet ein kostenloses, codebasiertes Freischaltungssystem. Es gibt keine Bezahlfunktion, keine Preise, keine Zahlungsdaten und keine wiederkehrenden Abbuchungen.

- **Free:** automatische Hardware-Auswahl; auf Touch-Geräten wird zunächst die kompakte Qwen-2.5-Variante mit 0,5B Parametern gewählt.
- **Pro:** Freischaltung des größeren Qwen 2.5 · 7B, sofern das Gerät die lokale Ausführung unterstützt.
- **Ultra:** Zugriff auf das beste Modell, das LiveOS für das jeweilige Gerät anbietet. Aktuell ist Qwen 2.5 · 7B das größte integrierte Modell; Ultra ist für stärkere künftige Modelle vorbereitet.
- Der Administrator kann auf der Bonusseite einen Pro- oder Ultra-Code erstellen und ihn gezielt an eine Person weitergeben.
- Jeder Code ist einmalig einlösbar und muss innerhalb von 24 Stunden nach Erstellung eingelöst werden.
- Nach der Einlösung bleibt die freigeschaltete Stufe aktiv, bis der Administrator genau diesen Code widerruft.
- Ein höherer Code kann eine niedrigere Stufe upgraden. Ein Code auf gleicher oder niedrigerer Stufe wird nicht verbraucht.
- Der Administrator sieht erstellte Codes, Einlösestatus und zugeordnete Nutzer und kann Codes einzeln widerrufen.
- Der Server prüft Adminrechte, Codegültigkeit, Einmalverwendung und Stufenwechsel. Die lokale Modellwahl bekommt anschließend die bestätigte Stufe.

## KI, Recherche und LIFELONG
- Normale Textantworten werden ausschließlich lokal auf dem Gerät mit Qwen über WebGPU erzeugt. Es gibt keinen externen KI-Fallback.
- Die Qwen-Modellvarianten werden anhand der freigeschalteten Stufe und der Gerätehardware gewählt. Die Modellzuordnung ist zentral im lokalen Engine-Modul hinterlegt, damit eine spätere Qwen-Generation ergänzt werden kann, ohne einen zweiten KI-Anbieter einzubauen.
- Bei aktuellen oder ausdrücklich recherchierten Fragen fragt LiveOS zuerst den eigenen, kuratierten Supabase-Quellenindex über `liveos-search` ab.
- Wenn der eigene Index keine passenden Treffer liefert, kann `liveos-web-research` DuckDuckGo-Suchergebnisse über die öffentliche HTML-Seite abrufen und ausgewählte öffentliche Webseiten auslesen. Dafür wird kein bezahlter Such-API-Key verwendet. Es ist aber ein Netzwerkzugriff zu DuckDuckGo und den gefundenen Webseiten.
- Die Rechercheauszüge werden an das lokale Qwen-Modell übergeben. Qwen formuliert daraus die Antwort und LiveOS zeigt die Originalquellen an. Wenn Qwen bei einer normalen Frage selbst eine Wissenslücke signalisiert, kann LiveOS einmal nachrecherchieren und lokal neu formulieren.
- LIFELONG speichert bestätigte persönliche Erinnerungen und offene Erinnerungsvorschläge in IndexedDB im Browser. Die Daten sind nach LiveOS-Konto getrennt, bleiben aber lokal auf dem jeweiligen Gerät und werden nicht mit anderen Geräten synchronisiert. Neue Erinnerungsvorschläge werden nicht ohne Bestätigung gespeichert.
- Diktat nutzt die browserseitige SpeechRecognition-/webkitSpeechRecognition-Schnittstelle. Der erkannte Text wird zunächst nur in das Chat-Eingabefeld geschrieben; die Nachricht wird nicht automatisch gesendet. Die konkrete Spracherkennung und deren Datenverarbeitung hängen vom Browser und Betriebssystem ab und sind nicht Teil der lokalen Qwen-Inferenz.
- Die lokale KI kann Text- und Code-Dateien verarbeiten. Bild- und PDF-Analysen sind deaktiviert.
- KI kann Fehler machen. Wichtige Informationen und Entscheidungen sollten anhand verlässlicher Quellen geprüft werden.

## Backend
- `public.liveos_ai_conversations`: private Chatdaten, RLS ist aktiviert.
- `public.liveos_user_preferences`: persönliche Einstellungen.
- `public.liveos_ai_bonus_codes`: gehashte einmalige Zugangscodes mit Stufe, Einlösefrist und Widerrufsstatus.
- `liveos-bonus`: Authentifizierung, Pro-/Ultra-Code-Erstellung, Einlösung, Stufenstatus, Code-Liste und Einzelwiderruf.
- `liveos-search`: eigener Quellenindex mit geschützter Suche und synchronisierten RSS-/Atom-Quellen. Wird als erste Recherchequelle verwendet.
- `liveos-web-research`: browserauthentifizierte Web-Recherche ohne bezahlten Such-API-Key; wird nur verwendet, wenn der eigene Quellenindex keine passenden Treffer liefert.
- `liveos-openrouter`: nimmt keine KI-Anfragen mehr an und antwortet mit HTTP 410 (`LOCAL_ONLY_MODE`).
- `liveos-chat`: Legacy-Backend für alte externe Chat-Sitzungen. Neue KI-Anfragen werden mit HTTP 410 zurückgewiesen; die öffentliche Chatoberfläche nutzt die Funktion ausschließlich, um bestehende externe Alt-Sitzungen beim Löschen alter Chats zu bereinigen.

## Datenschutz und Betrieb
- Chatnachrichten werden weiterhin im privaten LiveOS-Konto synchronisiert. Die Kontosynchronisierung und der Suchindex benötigen Internetzugang.
- Der eigentliche Prompt wird für normale Textantworten nicht an einen KI-Anbieter übertragen.
- Fehler werden dem betroffenen Nutzer in LiveOS angezeigt. Private Chats, Zugangsdaten, Tokens und interne Schlüssel werden nicht öffentlich geteilt.
- Lokale KI bedeutet nicht, dass die gesamte App garantiert kostenfrei oder offline betrieben werden kann: Hosting, Datenbank, Speicher, Datenverkehr und der erstmalige Modell-Download benötigen weiterhin Infrastruktur.
- Die lokale Modellwahl im Browser ist eine Produktfreischaltung, kein Schutz dagegen, dass technisch versierte Nutzer öffentliche Modellgewichte unabhängig davon laden.

## Rechtliches, Datenschutz und Lizenzen
- Öffentliche Transparenzseite: https://liveosai.github.io/LiveOS/rechtliches.html
- Die Seite dokumentiert die tatsächlichen Datenflüsse: Supabase für Authentifizierung, private Chats, Einstellungen und Search; lokale WebGPU-Inferenz ohne externen KI-Fallback.
- Achtung Modelllizenz: Qwen2.5-3B-Instruct wird aktuell als MLC-Quantisierung verwendet; die Basismodell-Lizenz ist Qwen Research und erlaubt nur nicht-kommerzielle Nutzung. Kommerzielle Nutzung erfordert eine gesonderte Alibaba-Cloud-Lizenz. Vor geschäftlichem Einsatz die Modellwahl und Lizenz rechtlich prüfen.
- LiveOS bindet keine eigenen Werbe- oder Analyse-Tracker ein. Die zusätzliche lokale Chat-Kopie ist standardmäßig aus und wird erst nach aktivem Einschalten in den Einstellungen gespeichert; Konto- und Cloud-Chats bleiben davon unabhängig. Die übrigen Browser-Speicher (Auth-Sitzung, Einstellungen, PWA-/Modellcache) werden in der öffentlichen Speicherinformation beschrieben.
- Betreibername, ladungsfähige Anschrift und Datenschutzkontakt müssen vor dem geschäftsmäßigen Regelbetrieb ergänzt und rechtlich geprüft werden.
- Drittanbieter-Hinweise und Lizenzquellen: [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- Individuelle Stacktraces, Prompts, Tokens und private Serverprotokolle werden nicht öffentlich geteilt; die Transparenzseite erklärt häufige Fehlermeldungen allgemein.

## Originales App-Icon
Das unveränderte LiveOS-Gehirn-SVG liegt in `assets/liveos-icon.svg`.

## Notfallkopie
Die vorherige Alltagsassistent-Version bleibt als `index-alltagsassistent-backup.html` erhalten.
