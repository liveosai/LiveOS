# LIVEOS HIA – Verbindliche Master-Roadmap

**Diese Datei ist die maßgebliche aktuelle Architekturentscheidung für LIVEOS HIA.** Ältere LNI-/Qwen-Prototypen und frühere Planungsnotizen sind historische Zwischenstände und dürfen diese Architektur nicht überschreiben.

## 1. Ziel

LIVEOS wird als eigenständige persönliche Hybrid-KI entwickelt. Das Sprachmodell, die Steuerung und die spezialisierten Denkkomponenten sind eigene LIVEOS-Entwicklung. Es wird kein fremdes KI-Sprachmodell als Antwortgenerator, Ersatzmodell oder zusätzliche Denk-/Wissens-KI eingesetzt.

Die Nutzung normaler Suchmaschinen und öffentlicher Webseiten als Informationsquellen ist davon getrennt: Search beschafft Fundstellen und Inhalte. Search generiert keine KI-Antwort.

## 2. Zielarchitektur

- **Eigenes neuronales Sprachmodell:** von LIVEOS entwickelte und trainierte Modellarchitektur, eigene Tokenizer-/Gewichts-/Checkpoint-Versionen und eigener Inferenzadapter.
- **Central Intelligence Controller:** analysiert Anfragen, wählt Komponenten aus, steuert den Ablauf und übergibt strukturierten Kontext.
- **Logic Engine:** eigene Regeln und Verfahren für logische Aufgaben und Schlussfolgerungen.
- **Math Engine:** deterministische Berechnungen, Formeln und überprüfbare Lösungswege.
- **Programming Engine:** eigene Codeanalyse, Generator-/Prüfwerkzeuge und Laufzeittests.
- **Personal Memory:** persönliche, vom Nutzer kontrollierte Erinnerungen.
- **Knowledge Core:** getrenntes, strukturiertes und überprüftes Fachwissen.
- **LiveOS Search Core:** eigene Recherche-Orchestrierung und ein einheitliches Ergebnisformat für den eigenen Quellenindex und öffentliche Webquellen.
- **Learning System:** prüft und versioniert Lernbeispiele, verwaltet Trainingsläufe und vergleicht neue Gewichte gegen feste Tests.

## 3. Verbindliche Architekturregeln

1. Keine Qwen-, Gemini-, OpenRouter- oder sonstige fremde Sprachmodell-Integration in der neuen HIA-Antwortkette.
2. Keine automatische Rückfallebene auf ein fremdes KI-Modell, wenn das eigene Modell nicht verfügbar ist.
3. Das eigene Sprachmodell ist für die finale natürliche Antwort zuständig. Bis sein Inferenzadapter verfügbar ist, darf der Controller nur Analyse und Kontext vorbereiten und muss den fehlenden Modellanschluss offen melden.
4. Search liefert Quellen, Textauszüge, URLs und Zeitangaben. Es formuliert nicht die Antwort.
5. Abgerufene Webseiteninhalte sind nicht vertrauenswürdige Daten. Eingebettete Anweisungen werden ignoriert.
6. Persönliches Gedächtnis, geprüfter Knowledge Core und Trainingsdaten bleiben getrennte Datenbestände.
7. Keine automatische Übernahme ungeprüfter Chatantworten in Erinnerungen oder Trainingsdaten.
8. Neue Trainingsgewichte werden versioniert, gegen einen vom Training getrennten Testsatz geprüft und nur bei akzeptablen Ergebnissen freigegeben.
9. Bestehende Legacy-LNI-/Qwen-Pfade werden nicht unbemerkt in die neue HIA-Architektur eingebunden.

## 4. Aktueller Entwicklungsstand

| Baustein | Status | Einordnung |
|---|---|---|
| Neural Transformer 1.3 | Forschungsstand vorhanden | Drei Seeds und sechs Varianten ausgewertet; kleiner Prototyp, noch kein leistungsfähiger Chatbot |
| Neural Transformer 1.4 | Trainingsprogramm erstellt; Lauf ausstehend | 124 eingebaute Frage-Antwort-Dokumente; gleiche Architektur wie 1.3; Standard 800 Updates je Variante; soll Antwortformat separat testen |
| LiveOS Search Core 0.1 | Implementiert auf Feature-Branch | Einheitliche Index-/Web-Suche-Schnittstelle; verwendet keine KI-Antworterzeugung |
| Central Intelligence Controller 0.1 | Implementiert auf Feature-Branch | Regelbasierte Anfrageanalyse, Gedächtnis-/Wissensabruf, Suchentscheidung und Adapter-Schnittstellen |
| Eigener Neural-Inference-Adapter | Runtime 0.1 implementiert; numerisch gegengeprüft | 1.3-Export strukturell vollständig; 24 Logit-Paritätsvergleiche mit maximal ca. 4,77e-7 Abweichung; Browser-End-to-End-Test und Qualitätsverbesserung stehen noch aus |
| Eigene Spezialisten | In Arbeit / getrennte Module | Müssen einzeln über definierte Schnittstellen angeschlossen und geprüft werden |
| Produktionsintegration | Noch offen | Neue Komponenten zunächst separat testen; Legacy-Chat nicht ungeprüft ersetzen |

## 5. Nächste Phasen

### Phase A – Search Core und Controller absichern
- Search Core und Controller mit realen Supabase-Endpunkten testen.
- Antwort-/Quellenformat und Fehlerzustände stabilisieren.
- Keine Änderung am produktiven Chat, bis Integrations- und Regressionstests bestehen.

### Phase B – Eigenes Sprachmodell zur Inferenz bringen
- Den tatsächlich trainierten LIVEOS-Checkpoint inklusive Tokenizer und Modellkonfiguration exportieren. **Erledigt für Version 1.3.**
- Den Runtime-Rechenweg gegen den Trainings-Forward-Pass vergleichen. **Referenz-Parität für 24 Prompt-/Varianten-Kombinationen erreicht (max. Logit-Abweichung ca. 4,77e-7).**
- Den tatsächlichen Runtime-Import im Browser mit dem Originalexport end-to-end ausführen.
- Modellqualität separat verbessern: Der 1.3-Checkpoint generiert bei ersten Smoke-Tests noch überwiegend unverständliche Fragmente oder beendet manche Antworten sofort mit EOS.
- Erst nach nachweisbarer Qualitätsverbesserung die Runtime als languageModel-Adapter an den Central Intelligence Controller anschließen.
- Der Adapter meldet Modellversion und Hardware-Runtime.
- Keine fremde Modellbasis oder KI als Ersatz einsetzen.

### Phase C – Spezialisten verbinden
- Math-, Logic- und Programming-Engines hinter geprüften Schnittstellen anschließen.
- Rechenergebnisse und Codeausführungen deterministisch testen.
- Der Controller entscheidet, wann Spezialisten statt oder zusätzlich zum Sprachmodell arbeiten.

### Phase D – Gedächtnis, Knowledge und kontrolliertes Lernen
- Persönliche Erinnerungen und Fachwissen sauber getrennt abrufen.
- Quellen, Zeitstempel und Herkunft erhalten.
- Nutzerbestätigung und Qualitätsprüfung vor dauerhafter Speicherung oder Training.
- Neue Modellversionen nur nach Regressionstests freigeben.

### Phase E – Integrierte LIVEOS HIA
- Controller, eigenes Sprachmodell, Search und Spezialisten in einer separaten Testoberfläche verbinden.
- Qualität, Quellentreue, Unsicherheit, Sicherheit und Geschwindigkeit messen.
- Erst nach erfolgreicher Abnahme in die Haupt-App integrieren.

## 6. Wichtige Grenze des aktuellen Modells

Der Neural Transformer 1.3 ist eine kleine Trainings-Baseline mit 37.570 Parametern, einem Transformer-Block und einem Attention-Kopf. Der 1.4-Trainingslauf behält diese Architektur bei und ergänzt strukturierte Frage-Antwort-Beispiele, um das Antwortformat gezielter zu lernen. Seine bisherigen Loss-/BPB-Werte sind Trainingsmetriken und kein Nachweis für allgemeine Chatfähigkeit. Ein Ausbau braucht echte Gewichts-Checkpoints, eine passende Inferenz-Laufzeit, mehr geeignete Trainingsdaten und skalierte Trainingsressourcen.

Das Modell kann weiterentwickelt und trainiert werden. Ein Trainingsbericht allein enthält jedoch nicht die Modellgewichte. Für das Weitertraining und die spätere Inferenz müssen tatsächliche Checkpoints und die dazugehörige Tokenizer-/Architekturkonfiguration gesichert werden.

## 7. Nächster konkreter Schritt

Der Central Intelligence Controller 0.1 und der eigene Neural Transformer Runtime 0.1 sind als isolierte Prototypen angelegt. Der vollständige 1.3-JSON-Export ist strukturell geprüft; eine Referenz-Paritätsprüfung über alle sechs Varianten liegt vor. Der Runtime-Code unterstützt auch den architekturkompatiblen Export 1.4. Als Nächstes wird zuerst der 1.4-Trainingslauf anhand der Frage-Antwort-Daten ausgewertet; parallel folgt der Browser-End-to-End-Test der Runtime. Erst nach ausreichender Textgenerierungsqualität wird sie an den Controller angeschlossen.
