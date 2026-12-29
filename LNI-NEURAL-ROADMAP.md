# LNI Neural Core – Architektur- und Entwicklungsfahrplan

Status: Bestehende HIA/LNI-Architektur bestätigt. Lokaler Neural-Core-Kandidat ausgewählt: LiquidAI LFM3-1.7B. Browser-Laufzeit wird direkt auf dem Endgerät betrieben; kein externer GPU- oder Inferenzserver.
Ziel: LNI wird ein eigenständiges, lokal ausführbares Sprachmodell auf Basis eines offenen Basismodells. LNI erhält eigene, versionierte Trainingsadapter und kann durch geprüfte Trainingsläufe verbessert werden.

## 1. Verbindliche Rollen

- **LiveOS Orchestrator:** klassifiziert die Anfrage, wählt Quellen und steuert den Ablauf.
- **Knowledge Core:** persistentes, geprüftes Fachwissen und wiederverwendbare Fähigkeiten. Kein Sprachmodell.
- **LiveOS Search:** recherchiert externe und aktuelle Informationen.
- **Qwen:** optionale zusätzliche Wissensquelle. Qwen darf nicht die finale sichtbare Antwort für LNI erzeugen.
- **LNI Neural Core:** das eigentliche generative Sprachmodell. Es versteht die Anfrage und formuliert die Antwort.
- **Verifier:** unabhängige Prüfschicht für Antwortqualität, Belege, Sicherheit und Aufgabenerfüllung.
- **LNI Learning System:** sammelt freigegebene Beispiele, erstellt Trainingsdatensätze, trainiert Adapter und prüft neue Modellversionen.

## 2. Wichtige Abgrenzung zum bestehenden OS3

Die bestehende Engine unter `training/skillnet-core.js` trainiert einen kleinen Intent-Klassifikator (512 Eingabefeatures, 64 Hidden-Neuronen, 19 Klassen). Sie trainiert kein generatives Sprachmodell. Sie bleibt als Intent-Router nutzbar, wird aber nicht als LNI Neural Core bezeichnet.

Der bestehende LNI v1 in `assets/liveos-lni-core.js` ist ein regelbasierter Orchestrierungs-/Antwortprototyp. Er ist kein trainiertes Sprachmodell und soll nicht durch immer mehr Begrüßungs- oder Antwortregeln zu einem vermeintlichen LLM ausgebaut werden.

## 3. Modellstrategie und verbindliche Modellauswahl

**Entscheidung für den sofort nutzbaren lokalen Neural Core: LiquidAI LFM3-1.7B.**

Die ursprüngliche Auswahl Kimi K3.1 Pro wird für die Endgeräte-Integration verworfen. Kimi ist als Open-Weight-Modell zwar sehr leistungsfähig, aber mit 2,8 Billionen Gesamtparametern nicht ohne einen großen verteilten Inferenzverbund auf üblichen Endgeräten ausführbar. Das widerspricht der verbindlichen Vorgabe, keinen externen GPU-Server und keinen Cloud-Inferenzdienst zu verwenden.

LFM3-1.7B ist der passendere Kompromiss für diesen Betriebsmodus:
- 1,73 Milliarden Parameter, tri-hybride Architektur.
- Deutsch gehört zu den 16 unterstützten Sprachen.
- 256K natives Kontextfenster; HIA begrenzt es im Browser zunächst auf 8.192 Tokens, um Speicherverbrauch und Stabilität zu schützen.
- Offizielle QAD-Q4_0-GGUF-Gewichte: ungefähr 1,05 GB.
- Für lokale Edge-Geräte und lokale Agenten gedacht.

**Modellgrenze:** LFM3-1.7B ist kein Frontier-Modell. Liquid AI weist selbst darauf hin, dass es wegen seiner Größe nicht für komplexe mehrstufige Schlussfolgerungen oder agentische Programmierung empfohlen wird. HIA behält deshalb seine bestehenden Wissens-, Such-, Logik-, Formel- und Verifier-Komponenten als getrennte Schichten.

**Lizenz:** LFM3-1.7B steht unter der LFM Open License v1.0, nicht unter MIT oder Apache-2.0. Die Lizenz gewährt breite Nutzungs-, Änderungs- und Weitergaberechte. Die kostenfreie kommerzielle Nutzung ist an die Umsatzgrenze von 10 Mio. USD/Jahr gebunden; darüber ist eine gesonderte Lizenz erforderlich. Die Lizenz wird in den Third-Party-Hinweisen des Projekts dokumentiert.

### Lokale Laufzeit ohne GPU-Server

- Bibliothek: `webgllm@0.4.3` (Apache-2.0).
- Laufzeit: direkt im Browser in einem isolierten Web Worker.
- Rechenbackend: WebGPU, falls der Browser es unterstützt; sonst WebGL 2. Beides läuft auf dem lokalen Gerät, nicht auf einem Server.
- Die 1,05-GB-Modellgewichte werden beim ersten Chat automatisch vom Modellhost geladen und im Origin Private File System des Browsers gespeichert. Ab dem zweiten Besuch werden sie lokal wiederverwendet.
- Es wird kein Inferenz-API-Endpunkt aufgerufen. Nutzernachrichten und Modellantworten bleiben bei der Inferenz im Browser.
- Auf Mobilgeräten ist die begrenzte Kontextlänge von 8.192 Tokens wichtig, damit Browser-Tabs nicht wegen zu hohen Speicherbedarfs beendet werden.
- Wenn der Browser die benötigten WebGL-2-Funktionen nicht bereitstellt, zeigt LiveOS einen Fehler statt heimlich einen externen Dienst aufzurufen.

### Was sich in HIA ändert – und was ausdrücklich gleich bleibt

Es wird **keine neue HIA-Architektur** eingeführt. Die bestehende äußere Architektur bleibt:

Input → LiveOS Orchestrator → Knowledge Core + LiveOS Search → LNI Neural Core → unabhängiger Verifier → Antwort → LNI Learning System.

Nur die Implementierung des generativen Sprachkerns wird auf LFM3-1.7B umgestellt. Die bestehende Schnittstelle `LiveOSHIA.generate(payload)` bleibt erhalten. Der Browser-Adapter übersetzt HIA-Nachrichten in das Modellformat und liefert gestreamte Antworttokens zurück.

- Knowledge Core bleibt eine eigene geprüfte Wissensschicht.
- LiveOS Search bleibt eine eigene Recherche- und Quellenkomponente.
- Formel- und Logik-Engines bleiben eigenständige HIA-Komponenten.
- Der Verifier bleibt unabhängig vom Antwortmodell.
- Das Learning System verwaltet geprüfte Beispiele und freigegebene Modellanpassungen.
- Qwen bleibt – falls überhaupt genutzt – eine getrennte optionale Wissensquelle und erzeugt keine finale sichtbare LNI-Antwort.
- Das vorhandene HIA-2.1-Scratch-Modell und seine 24.610.704 Parameter umfassenden Checkpoints bleiben erhalten. Sie werden weder gelöscht noch in fremde Modellgewichte umgewandelt; sie bleiben unser eigener Forschungszweig.

LFM3 wird nicht als neues HIA-System behandelt und ersetzt nicht den Orchestrator, Knowledge Core, Search, Verifier oder Learning System. Es ist ausschließlich das Sprachmodell hinter dem vorhandenen Neural-Core-Vertrag.

## 4. Lernkreislauf

1. Gespräche und Aufgaben werden nicht automatisch ungeprüft zu Trainingsdaten.
2. Das Learning System markiert mögliche Lernbeispiele (Anfrage, Kontext, Antwort, Quellen, Prüfergebnis).
3. Datenschutzfilter entfernen persönliche oder vertrauliche Inhalte, sofern keine ausdrückliche Freigabe zur Verwendung vorliegt.
4. Ein Verifier bewertet fachliche Richtigkeit, Aufgabenbezug, Quellenlage, Sicherheit und Duplikate.
5. Nur freigegebene Beispiele gelangen in einen versionierten Trainingsdatensatz.
6. Ein Trainingslauf erstellt einen neuen LoRA-Adapter; der Basismodell-Checkpoint bleibt unverändert.
7. Eine feste, vom Training getrennte Testmenge prüft Regressionen, Deutsch, Dialog, Programmierung, Schlussfolgern, Faktenbindung und Sicherheit.
8. Neue Adapter werden nur übernommen, wenn sie die Mindestschwellen erreichen und keine kritischen Regressionen verursachen.
9. Jeder Lauf ist reproduzierbar und speichert Basisversion, Datensatzversion, Trainingskonfiguration, Metriken und Adapter-Hash.

## 5. Verifier und Schutz vor Selbstverstärkung

- Der Verifier darf nicht einfach dieselbe ungeprüfte Modellantwort als Wahrheit bestätigen.
- Quellenprüfung, deterministische Tests und Modellkritik werden als getrennte Prüfsignale behandelt.
- Das Modell darf seine eigenen Ausgaben nicht ohne externe oder deterministische Prüfung als Trainingswahrheit verwenden.
- Train/Validation/Test-Daten werden getrennt gehalten; Testdaten gelangen nicht in Trainingsläufe.
- Neue Adapter werden gegen den vorherigen freigegebenen Stand verglichen; bei Regression bleibt der alte Stand aktiv.
- Es gibt Rollback und nachvollziehbare Modellversionen.

## 6. Laufzeitarchitektur

Der Neural Core wird hinter der bereits vorhandenen stabilen Schnittstelle gekapselt. `assets/liveos-hia-bridge.js` stellt den Vertrag `LiveOSHIA.generate(payload)` bereit und unterstützt Antwort-Streaming sowie Laufzeit-/Downloadfortschritt.

Die Browser-Runtime liegt in `hia-local-runtime/` und wird durch GitHub Actions nach `assets/hia-runtime/` gebaut. Sie enthält keinen Modellcheckpoint; Modellgewichte werden nicht in GitHub Pages eingecheckt.

- `generate(messages, options, onToken)` – erzeugt eine Antwort auf dem lokalen Gerät.
- `getModelInfo()` – liefert Modellbasis, Laufzeitversion und Backend.
- `unload()` – gibt GPU-/Browser-Ressourcen frei.
- `deleteLocalModel()` – entfernt nur auf ausdrückliche Nutzeraktion die im Browser gespeicherten Gewichte.

WebGLLM lädt die Modellgewichte direkt in den lokalen Origin Private File System-Speicher und verwendet einen Web Worker zur Inferenz. Die Webseite bleibt die Benutzeroberfläche, kein Model-as-a-Service-Server. Es gibt keinen Remote-Fallback.

Die HIA-Chatoberfläche darf erst Antworten zeigen, wenn das Modell erfolgreich lokal geladen wurde. Browser ohne ausreichende WebGL-2-Unterstützung erhalten eine sichtbare Fehlermeldung. Der produktive Chat sendet weder Prompts noch Antworten an einen externen Inferenzdienst.

## 7. Umsetzungsphasen und Abnahmekriterien

### Phase 0 – Bestandsaufnahme und Modellauswahl
- Abgeschlossen: bestehende HIA/LNI-Komponenten und Modellrollen dokumentiert.
- Abgeschlossen: Kimi als zu groß für den Server-losen Endgerätebetrieb ausgeschlossen.
- Abgeschlossen: LFM3-1.7B als lokaler Open-Weights-Neural-Core ausgewählt; Lizenz und Gerätegrenzen dokumentiert.
- Abgeschlossen: WebGLLM als Browserlaufzeit mit WebGPU/WebGL-2-Backend ausgewählt.
- Noch offen: fester deutscher Evaluationssatz für die Abnahme.

### Phase 1 – LNI Neural Core als austauschbare Laufzeit
- Modelladapter-Schnittstelle implementieren.
- Eigenes LNI-Basismodell laden und Antworten erzeugen lassen.
- LNI bleibt für die finale Formulierung zuständig; Qwen wird nicht als Antwort-Fallback verwendet.
- Ergebnis: freie, natürliche Gespräche statt regelbasierter Begrüßungslisten.

### Phase 2 – Learning Data Pipeline
- Datenformat für geprüfte Dialog- und Aufgabenbeispiele.
- Vorschlags-, Prüf-, Freigabe- und Versionsverwaltung.
- Knowledge Core bleibt vom Trainingsdatensatz getrennt.
- Ergebnis: sichere, nachvollziehbare Trainingsdaten.

### Phase 3 – LoRA-Training und Modellprüfung
- Reproduzierbare SFT/LoRA-Trainingsläufe.
- Adapter-Checkpoints und Metriken speichern.
- Regressionstests und Rollback.
- Ergebnis: nachweisbar verbesserte, versionierte LNI-Adapter.

### Phase 4 – Kontinuierliche Weiterentwicklung
- Regelmäßige, kontrollierte Trainingsläufe mit freigegebenen Daten.
- Modellvergleich und Freigabeprozess automatisieren.
- Lokal ausführbare, quantisierte Adapter-/Modellpakete veröffentlichen.
- Ergebnis: LNI verbessert seine trainierten Fähigkeiten über mehrere Versionen.

## 8. Realistische Grenzen

- Ein großes Sprachmodell entsteht nicht allein durch das Speichern von Chats. Modellgewichte müssen mit geeigneten Trainingsdaten und Rechenressourcen tatsächlich optimiert werden.
- LoRA verbessert ein vorhandenes Basismodell, macht aus einem kleinen Modell aber nicht automatisch ein Frontier-LLM.
- Ein iPad oder Browser kann später eine kleine/quantisierte Version ausführen; größere Trainingsläufe benötigen typischerweise eine geeignete GPU-Trainingsumgebung.
- Kostenfreiheit ist ein Ziel, aber kostenlose GPU-Kontingente sind begrenzt und nicht garantiert. Es wird kein kostenpflichtiger Anbieter vorausgesetzt.
- Knowledge-Core-Lernen und Modellgewichtstraining bleiben zwei getrennte Lernwege.

## 9. Sicherheits- und Produktregeln

- Keine automatische Übernahme ungeprüfter Chatverläufe.
- Keine Modell- oder Adapterfreigabe ohne Regressionstests.
- Keine bezahlten KI-APIs als versteckter LNI-Ersatz.
- Keine Änderung am produktiven LiveOS-Chat, bevor der Neural Core separat getestet wurde.
- Bei jedem Trainingslauf klar anzeigen, ob der Nutzer selbst einen Lauf starten muss; keine stillschweigende Behauptung, dass im Hintergrund trainiert wurde.

## 10. Nächster konkreter Entwicklungsschritt

Phase 1 umsetzen: die lokale WebGLLM-Runtime mit LFM3-1.7B hinter den vorhandenen `LiveOSHIA`-Bridge-Vertrag hängen und den produktiven Chat verbinden. Danach Browser-Smoke-Tests, den deutschen Evaluationssatz und Gerätemessungen auf Safari und Chrome durchführen. Die übrigen HIA-Schichten bleiben getrennt und werden schrittweise an den Neural Core angebunden.
