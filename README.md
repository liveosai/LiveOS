# LiveOS HIA – Neural Transformer

Die aktive LiveOS-Weboberfläche wird auf den eigenen HIA-Neural-Core vorbereitet. Das Ziel ist eine schlanke Chat-App, deren Antworten ausschließlich vom angeschlossenen LiveOS-HIA-Modell erzeugt werden.

- Live-App: https://liveosai.github.io/LiveOS/
- Repository: https://github.com/liveosai/LiveOS
- Supabase-Projekt: `hwopliqwicmzpeuvzvlk` (EU Central / Frankfurt)
- Aktueller UI-Arbeitszweig: `hia-only-cleanup`
- Veröffentlichungsstatus: Die Änderungen dieses Zweigs sind noch nicht in `main` übernommen.

## Aktive HIA-Oberfläche

- `index.html` – schlanke HIA-Chatoberfläche mit Kontoanmeldung, privatem Chatverlauf und responsivem Layout.
- `assets/liveos-hia-bridge.js` – stabile Schnittstelle zwischen Chatoberfläche und späterem HIA-Inferenzadapter. Die Datei enthält keine Modellgewichte und trainiert kein Modell.
- `sw.js` – Cache ausschließlich für die HIA-Oberfläche und die dafür erforderlichen Dateien.
- `rechtliches.html` – aktuelle Transparenz- und Datenschutzhinweise zur tatsächlich aktiven Oberfläche.
- Die Oberfläche zeigt keinen Bonuscode-Bereich und keinen lokalen KI-Statusindikator.

## Chat- und Vorschaufunktionen

- Anmeldung und private Unterhaltungssynchronisierung erfolgen über Supabase Auth und `public.liveos_ai_conversations`.
- Die Tabelle hat aktivierte Row-Level-Security. Chatdaten werden dem jeweiligen Konto zugeordnet.
- Fertige Antworten in anderen Chats werden als dezente Benachrichtigung oben rechts angezeigt. Die Synchronisierung nutzt Supabase Realtime; weitere geöffnete Tabs desselben Browsers erhalten Hinweise zusätzlich über BroadcastChannel.
- HTML-Codeblöcke werden in einer eingebetteten Projektvorschau dargestellt. Die Vorschau läuft in einem isolierten `iframe` ohne Same-Origin-Rechte; eine Content-Security-Policy blockiert externe Netzwerkverbindungen. CSS- und JavaScript-Codeblöcke können an ein HTML-Projekt angefügt werden.
- Für andere Programmiersprachen zeigt die Karte den Quellcode an. Eine echte Live-Vorschau wird derzeit für HTML/CSS/JavaScript unterstützt.
- Während die HIA-Antwort erstellt wird, zeigt der Chat einen eigenen Schreibindikator.

## HIA-Integration

Der HIA-Bridge-Vertrag ist vorbereitet:

- `LiveOSHIA.connect(engine, modelInfo)`
- `LiveOSHIA.generate({ messages, options })`
- `LiveOSHIA.getStatus()`
- `LiveOSHIA.subscribe(listener)`

In diesem UI-Zweig ist noch kein HIA-Modelladapter verbunden. Das Nachrichtenfeld bleibt daher gesperrt, bis der echte Neural Core angeschlossen wurde. Es gibt keinen externen KI-Fallback und keine Weiterleitung neuer Prompts an einen anderen Modellanbieter.

Die HIA-Trainingsumgebung, Modellgewichte, Tokenizer, Checkpoints und die separate LNI-Forschungsroadmap wurden in diesem UI-Arbeitszweig nicht bearbeitet.

## Bewusst getrennte Bestandsdateien

`index-alltagsassistent-backup.html` bleibt als unveränderte Sicherung des früheren Alltagsassistenten erhalten. Ältere Module und Backend-Funktionen werden nicht von der neuen HIA-Oberfläche geladen. Bestehende Konten und Chatdatensätze werden nicht pauschal gelöscht.

## Datenschutz und Betrieb

Die Chatoberfläche nutzt Supabase zur Anmeldung und Synchronisierung privater Unterhaltungen. Der HIA-Modelladapter ist in diesem Zweig noch nicht verbunden; solange er fehlt, werden Nachrichten nicht an ein KI-Modell gesendet. Die Datenflüsse müssen vor Aktivierung der späteren HIA-Laufzeit erneut geprüft und in `rechtliches.html` ergänzt werden.

Die öffentlichen LiveOS-Dateien enthalten ausschließlich den für den Browser vorgesehenen Supabase-Publishable-Key. Ein Supabase-Service-Role-Key oder andere geheime Server-Schlüssel dürfen niemals in Frontend-Dateien abgelegt werden.

## Veröffentlichungsablauf

1. Änderungen auf `hia-only-cleanup` prüfen.
2. HTML/JavaScript, Vorschau-Sandbox, Authentifizierung, Chatverlauf und Realtime-Hinweise testen.
3. Pull Request nach `main` erstellen und erst nach erfolgreicher Prüfung veröffentlichen.
4. Vor öffentlicher Aktivierung des HIA-Modells Modelllaufzeit, Datenfluss und Lizenzinformationen dokumentieren.
