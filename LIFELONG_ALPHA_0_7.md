# LiveOS LIFELONG Alpha 0.7

## Öffnen

1. Melde dich im selben Browser in der normalen LiveOS-App an: https://liveosai.github.io/LiveOS/
2. Öffne anschließend https://liveosai.github.io/LiveOS/lifelong.html.
3. Prüfe im Chat unter **LiveOS Search**, ob der Status „angemeldet · bereit“ angezeigt wird.

Die Anmeldung wird über dieselbe Supabase-Auth-Sitzung auf derselben GitHub-Pages-Domain wiederverwendet. Eine lokale Datei mit `file://` kann die Search-Anbindung nicht nutzen; Qwen und das lokale Gedächtnis bleiben dort weiterhin lokal verfügbar.

## Ablauf

- Chatverlauf, Erinnerungen und Wissensbasis werden in IndexedDB im Browser gespeichert.
- Qwen 2.5 0.5B läuft lokal in WebAssembly auf der CPU. Es wird kein externer KI-Anbieter aufgerufen.
- Bei erkannten aktuellen oder faktischen Fragen kann Alpha 0.7 die bestehende `liveos-search`-Edge-Function verwenden. Der Aufruf setzt `localOnly: true` und fragt ausschließlich den kuratierten LiveOS-RSS-/Atom-Index ab.
- Nur der daraus abgeleitete Suchbegriff und die passenden Quellenauszüge werden für die Recherche an Supabase übermittelt. Persönliche Erinnerungen, der vollständige Chatverlauf und die Qwen-Inferenz bleiben lokal.
- Gefundene Auszüge werden an Qwen übergeben. Die Chatantwort speichert die ausgegebenen Quellenlinks lokal.
- Wenn Anmeldung, Netzwerk oder Index nicht verfügbar sind, antwortet Qwen mit lokalem Wissen und kennzeichnet die Einschränkung.

## Hinweise

Die aktive Supabase-Funktion war bereits vor dieser Integration auf Version 10 mit der LiveOS-GitHub-Pages-Origin konfiguriert. Das Repository wurde in diesem Branch mit genau dieser aktiven Funktion synchronisiert; es wurde keine ältere Funktion in Produktion deployed. Für die LIFELONG-Seite selbst ist nach dem Merge nur der normale GitHub-Pages-Deploy erforderlich.

Die automatische Suchauswahl ist regelbasiert und kann passende Fragen übersehen oder unnötig suchen. Suchtreffer sind Quellenmaterial, keine Garantie für die Richtigkeit der generierten Antwort. Qwen-Gewichte werden nicht trainiert oder verändert.
