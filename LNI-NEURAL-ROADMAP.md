> **HISTORISCHER PLANUNGSSTAND – NICHT MEHR VERBINDLICH**
>
> Diese ältere Roadmap enthält überholte Modellstrategie-Entscheidungen (unter anderem ein offenes Fremd-Basismodell und Qwen als optionale Wissensquelle). Sie ist nur noch zur historischen Nachvollziehbarkeit vorhanden.
>
> Die aktuelle, verbindliche Architektur ist **LIVEOS HIA mit eigenem, von LIVEOS entwickeltem und trainiertem Sprachmodell**. Es werden keine fremden KI-Sprachmodelle als Antwortgenerator, Ersatzmodell oder zusätzliche Denk-/Wissens-KI eingesetzt.
>
> Maßgeblich ist jetzt: [docs/LIVEOS_HIA_MASTER_ROADMAP.md](./docs/LIVEOS_HIA_MASTER_ROADMAP.md).

---

# LNI Neural Core – Architektur- und Entwicklungsfahrplan

Status: Architekturentscheidung beschlossen; Umsetzung noch nicht begonnen.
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

## 3. Modellstrategie

Wir trainieren nicht von null. Zuerst wird ein geeignetes offenes Basismodell ausgewählt und als unveränderliche Basis versioniert. LNI-spezifische Anpassungen erfolgen zunächst über PEFT/LoRA-Adapter. Das hält Trainingsartefakte kleiner und lässt die Basisgewichte unangetastet.

Qwen bleibt eine getrennte Wissensquelle. Daher wird für den ersten LNI-Neural-Core nicht automatisch das bestehende Qwen-Modell als LNI-Antwortmodell übernommen. Kandidaten werden anhand folgender Kriterien verglichen:
- offene, für den geplanten Einsatz passende Lizenz;
- gute deutsche Sprach- und allgemeine Instruktionsfähigkeiten;
- Modellgröße, Kontextfenster und lokale Speicher-/GPU-Anforderungen;
- verfügbare Base- und Instruct-Gewichte;
- kompatible Trainings- und Inferenzformate;
- reproduzierbare Konvertierung und lokaler Betrieb ohne bezahlte API.

Die Modellauswahl wird erst nach einem kleinen Vergleichstest festgeschrieben. Ein Modellname oder eine Lizenz wird nicht allein aus einer Drittanbieter-Modellliste übernommen; maßgeblich sind die offiziellen Modellkarten und Lizenzdateien.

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

Der Neural Core wird hinter einer stabilen Schnittstelle gekapselt, damit die Inferenz-Engine später austauschbar bleibt. Die Chatoberfläche soll nicht direkt an ein bestimmtes Modellformat gekoppelt sein.

Geplante Schnittstelle:
- `generate(messages, options)` – erzeugt einen LNI-Antwortentwurf;
- `getModelInfo()` – liefert Basis, Adapter, Version und Laufzeit;
- `loadAdapter(version)` – lädt nur freigegebene Adapter;
- `unload()` – gibt Modellressourcen frei.

Die erste Trainingspipeline und die Browser-Inferenz sind getrennte Komponenten. Browser/WebGPU-Inferenz ist ein mögliches lokales Ziel, aber WebGPU-Inferenz allein bedeutet nicht, dass das Modell im Browser auch trainiert werden kann. Training benötigt eine passende ML-Trainingsumgebung und geeignete Rechenressourcen.

## 7. Umsetzungsphasen und Abnahmekriterien

### Phase 0 – Bestandsaufnahme und Modellauswahl
- Bestehende Qwen-Laufzeit, Knowledge Core, Search, LNI v1 und OS3 dokumentieren.
- Kandidaten nach Lizenz, Deutschqualität, Hardwarebedarf und Inferenzkompatibilität vergleichen.
- Einen kleinen, festen deutschen Evaluationssatz definieren.
- Ergebnis: begründete Modellentscheidung, noch keine Änderung am produktiven Chat.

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

Phase 0 abschließen: offizielle Modellkarten/Lizenzen und Laufzeitkompatibilität der besten offenen Kandidaten prüfen, einen kleinen deutschen Benchmark festlegen und erst danach den LNI Neural Core implementieren.
