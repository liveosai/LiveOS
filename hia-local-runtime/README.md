# LiveOS HIA – lokaler Neural Core

Dieses Build-Paket bindet den LNI Neural Core an **LiquidAI LFM3-1.7B** über
`webgllm@0.4.3`.

- Inferenz erfolgt direkt im Browser auf dem Gerät.
- WebGPU wird verwendet, sofern verfügbar; andernfalls WebGL 2.
- Es gibt keinen GPU-Server, keine bezahlte Modell-API und keinen entfernten
  Inferenz-Fallback.
- Die Modellgewichte werden beim ersten Chat automatisch von Hugging Face
  geladen (QAD Q4_0, ca. 1,05 GB) und im privaten Origin Private File System
  des Browsers gespeichert. Folgeaufrufe verwenden den lokalen Bestand.
- Die Kontextlänge ist für Browser-/Mobilgeräte auf 8.192 Tokens begrenzt.
- Die Anwendung bleibt mit der bestehenden HIA-Architektur und dem
  `LiveOSHIA.generate(payload)`-Vertrag verbunden.

Das Modell ist ein Open-Weights-Modell unter der **LFM Open License v1.0**,
nicht MIT/Apache. Laut Liquid AI ist kommerzielle Nutzung unter dieser
kostenfreien Lizenz an eine Umsatzgrenze von 10 Mio. USD/Jahr geknüpft.
Vor einer darüber hinausgehenden kommerziellen Nutzung ist eine gesonderte
Lizenz erforderlich.

Das Projekt verwendet die Bibliothek webgllm unter Apache-2.0.
