# LNI Neural Core – Architektur- und Entwicklungsfahrplan

Status: Bestehende HIA/LNI-Architektur bestätigt. Basismodell ausgewählt: MoonshotAI Kimi K3.1 Pro. Laufzeitadapter und selbst gehosteter Modellbetrieb sind noch nicht implementiert.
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

**Entscheidung: MoonshotAI Kimi K3.1 Pro wird das Basismodell des LNI Neural Core.**

Begründung: Im Artificial Analysis Intelligence Index v5.1 vom 18. Dezember 2026 liegt Kimi K3.1 Pro unter den Modellen mit offenen Gewichten auf Platz 1 (43 Punkte). DeepSeek V4.1 Flash 1214 folgt mit 38 Punkten. Kimi K3.2 Flash ist zwar neuer, seine Gewichte sind aktuell aber nicht öffentlich verfügbar und es ist deshalb kein selbst hostbarer Ersatz.

Offizielle Modellangaben:
- Mixture-of-Experts-Modell mit 2,8 Billionen Gesamtparametern und 104 Milliarden aktiven Parametern pro Token.
- 93 Schichten, 896 Experten, 16 ausgewählte Experten pro Token.
- 1 Million Token Kontextfenster.
- MXFP4-Gewichtsquantisierung und MXFP8-Aktivierungen.
- Modellgewichte und Modellcode sind unter der Kimi K3.1-Pro-Lizenz verfügbar.

**Lizenzhinweis:** Kimi K3.1 Pro ist Open-Weight, aber nicht unter einer unveränderten MIT- oder Apache-2.0-Lizenz veröffentlicht. Die Kimi-Lizenz erlaubt Nutzung, Änderung, Deployment und Weitergabe. Für ein Model-as-a-Service-Geschäft oberhalb von 20 Millionen US-Dollar Umsatz über zwölf Monate ist eine separate Vereinbarung vorgeschrieben; bei sehr großen Produkten gelten außerdem UI-Kennzeichnungspflichten. Die Lizenz muss vor einer kommerziellen Skalierung erneut geprüft werden.

**Permissive Lizenzalternative:** DeepSeek V4.1 Flash 1214 steht unter MIT-Lizenz und ist nach Artificial Analysis das stärkste permissiv lizenzierte Open-Weight-Modell im Index v5.1. Es hat laut Modellkarte 763 Milliarden Parameter. Die offizielle Referenzkonvertierung verwendet FP4-Expertengewichte und Tensor-Parallelismus mit MP=8. Es ist damit ebenfalls kein realistisches Browser- oder Einzelgeräte-Modell.

### Was sich in HIA ändert – und was ausdrücklich gleich bleibt

Es wird **keine neue HIA-Architektur** eingeführt. Wir behalten die bestehende äußere Architektur bei:

Input → LiveOS Orchestrator → Knowledge Core + LiveOS Search → LNI Neural Core → unabhängiger Verifier → Antwort → LNI Learning System.

Nur die interne Sprachmodell-Implementierung hinter dem vorhandenen LNI-Neural-Core-Vertrag wird auf Kimi K3.1 Pro umgestellt. Der Neural Core erhält eine schmale Laufzeit-Implementierung, die die Nachrichten an das selbst gehostete Modell weitergibt und dessen Antwort zurückliefert. Die übrigen HIA-Komponenten bleiben zuständig für Orchestrierung, geprüftes Wissen, Suche, Verifikation und Lernen.

- Der Knowledge Core bleibt eine eigene geprüfte Wissensschicht und wird nicht durch das Basismodell ersetzt.
- LiveOS Search bleibt eine eigene Recherche- und Quellenkomponente.
- Formel- und Logik-Engines bleiben eigenständige HIA-Komponenten; sie werden nicht in einen neuen Agenten oder eine neue Architektur verschoben.
- Der Verifier bleibt unabhängig vom Antwortmodell.
- Das Learning System verwaltet geprüfte Beispiele und freigegebene Modellanpassungen.
- Qwen bleibt – falls überhaupt genutzt – eine getrennte optionale Wissensquelle und erzeugt keine finale sichtbare LNI-Antwort.
- Das bestehende HIA-2.1-Scratch-Modell mit 24.610.704 Parametern und seine Checkpoints bleiben erhalten. Sie werden weder gelöscht noch fälschlich in Kimi-Gewichte umgewandelt. Sie bleiben unser eigener Forschungs- und Vergleichszweig.

Die Gewichte von HIA 2.1 können nicht einfach in Kimi hineinkopiert werden: Architektur, Tokenizer, Parameterformen und Modellumfang sind verschieden. Kimi muss in seiner nativen Architektur geladen werden. LNI-spezifische Anpassungen erfolgen später nur über einen kompatiblen, getesteten Adapter- oder Fine-Tuning-Weg.

### Technische Grenze

Kimi K3.1 Pro ist mit 2,8 Billionen Parametern nicht für GitHub Pages, Safari, iPad oder ein gewöhnliches einzelnes Gerät gedacht. Schon die reine 4-Bit-Gewichtsspeicherung liegt rechnerisch in der Größenordnung von etwa 1,4 TB vor Laufzeit- und KV-Cache-Overhead. Der produktive Betrieb braucht deshalb eine leistungsfähige verteilte Inferenzumgebung.

Die Modellgewichte bleiben offen und können selbst gehostet werden. Wir verwenden keinen Moonshot-Cloud-API-Dienst als versteckten Ersatz. GitHub Pages bleibt nur die Oberfläche; der Inferenzdienst muss separat auf eigener geeigneter Hardware betrieben werden.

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

Der Neural Core wird hinter der bereits vorhandenen stabilen Schnittstelle gekapselt. Die vorhandene Datei `assets/liveos-hia-bridge.js` stellt dafür den Vertrag `LiveOSHIA.generate(payload)` bereit. Die Modelloberfläche wird nicht direkt an Kimi-spezifische Formate gekoppelt.

Geplante Laufzeitaufgaben:
- `generate(messages, options)` – erzeugt einen LNI-Antwortentwurf über den selbst gehosteten Kimi-Laufzeitdienst;
- `getModelInfo()` – liefert Modellbasis, Laufzeitversion, Gerät und ggf. freigegebene Anpassung;
- `loadAdapter(version)` – lädt nur kompatible und freigegebene LNI-Anpassungen;
- `unload()` – gibt Modellressourcen frei.

Kimi besitzt ein eigenes Prompt-/Tokenformat. Der Integrationsadapter muss das offizielle Kimi-Format bzw. einen nachweislich kompatiblen Inferenzserver verwenden. Ein gewöhnliches Tokenizer-Mapping oder das alte HIA-Byte-BPE reicht nicht aus.

**Wichtig:** Die HIA-Weboberfläche und der Modellserver sind zwei getrennte Komponenten. GitHub Pages stellt weder die Modellgewichte noch die Inferenz-Rechenleistung bereit. Der produktive Chat darf erst auf Kimi umgeschaltet werden, wenn ein selbst gehosteter Endpunkt verfügbar ist und ein deutscher Regressionstest bestanden wurde. Bis dahin bleibt die bisherige Chat-Laufzeit unangetastet.

## 7. Umsetzungsphasen und Abnahmekriterien

### Phase 0 – Bestandsaufnahme und Modellauswahl
- Abgeschlossen: bestehende HIA/LNI-Komponenten und Modellrollen dokumentiert.
- Abgeschlossen: Kimi K3.1 Pro als stärkstes offenes Gewichtemodell im Artificial Analysis Intelligence Index v5.1 ausgewählt.
- Abgeschlossen: Lizenz und Hardwaregrenze dokumentiert; DeepSeek V4.1 Flash 1214 bleibt die permissive MIT-Alternative.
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

Phase 1 vorbereiten: den Kimi-K3.1-Pro-Inferenzruntime auf geeigneter eigener Hardware bereitstellen und die offizielle Prompt-/Tokenizer-Verarbeitung prüfen. Danach den vorhandenen `LiveOSHIA`-Bridge-Vertrag mit einem dünnen Kimi-Adapter verbinden. Einen festen deutschen Testdatensatz aus Allgemeinwissen, Mathematik, Logik, Programmierung und Quellenbindung durchlaufen lassen. Erst nach bestandenen Tests wird der Neural Core im produktiven LiveOS-Chat aktiviert.
