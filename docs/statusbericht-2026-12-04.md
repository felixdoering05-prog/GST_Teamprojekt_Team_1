# Statusbericht · Stand und Änderungen seit 6. November 2026

Für den Termin mit dem betreuenden Professor am Freitag, 4. Dezember 2026. Zeitraum: 6. November bis 1. Dezember 2026 (Datenstand 1.12., mittags). Grundlage sind die in `main` gemergten Pull Requests, der [Changelog](../CHANGELOG.md) und die Arbeitsberichte unter [docs/protokolle](protokolle/README.md). Kein Teamtermin und keine fachliche Abnahme.

[← Startseite](../README.md)

## Auf einen Blick

| Kennzahl | Stand 6.11. | Stand 1.12. |
| :--- | :--- | :--- |
| Gemergte Pull Requests im Zeitraum | – | **198** (#100 bis #335) |
| iPhone-App | 1.0.98, „KI trifft Gebäude“ | **Nala 1.0.156** (Quellstand), externe TestFlight-Beta vorbereitet |
| Web-Dashboard | Prototyp | **Nala Solutions** auf [nala-solutions.de](https://nala-solutions.de) mit Konto-Anmeldung |
| Öffentliche Seite | – | Landingpage auf [kitrifftgebäude.de](https://kitrifftgebäude.de) |
| Echte Messdaten | keine | ESP32 + BME280 (Testaufbau) und 171 Vilisto-Thermostate im D21 (nur lesend, seit 29.11.) |
| Qualitätssicherung | manuell | Tests bei jedem PR (GitHub Actions), automatische Veröffentlichung nur nach grünen Tests, Datenbanksicherung vor jedem Deployment |

Beiträge nach gemergten PRs im Zeitraum: Felix 140, Emir 21, Lukas 17, Benjamin 16, Vincent 4. Die Zahl der PRs ist kein Leistungsmaß; Umfang und Schwierigkeit unterscheiden sich stark.

## Was neu ist, nach Themen

### 1. Produkt und Auftritt
- Produktname **Nala** (App) und **Nala Solutions** (Web), Gebäudeassistentin „Nala“ mit eigenem Reiter ([#198](../../pull/198)–[#201](../../pull/201)). Neue Logos ([#326](../../pull/326), [#331](../../pull/331), [#333](../../pull/333)).
- Dashboard-Domain mit ausschließlicher Konto-Anmeldung ([#193](../../pull/193)); Landingpage getrennt ([#181](../../pull/181), [#221](../../pull/221)).
- Web und iPhone auf Englisch umstellbar ([#255](../../pull/255)/[#257](../../pull/257), [#294](../../pull/294)). Dark Mode, wählbare Schrift und Schriftgröße ([#323](../../pull/323), [#324](../../pull/324)).

### 2. Vom Grundriss zum IFC-Modell
- Grundrisse werden automatisch zu prüfbaren IFC-Entwürfen ([#108](../../pull/108)): Vektorpläne werden vermessen statt geschätzt ([#169](../../pull/169)), Fotos und Scans erkannt, mit Korrektur-Editor ([#185](../../pull/185)), Raumerkennung mit Planbeschriftungen und Geschossen ([#218](../../pull/218)).
- Realistischere Entwürfe: Materialien, Dach, Fenster, Türen, Treppen, Brandschutz, Gelände ([#203](../../pull/203), [#204](../../pull/204)); große Gebäude passen ins Modell ([#211](../../pull/211)).
- **LiDAR-Raumscan** am iPhone, IFC4 wird auf dem Server erzeugt ([#144](../../pull/144), [#160](../../pull/160)).
- Ergebnisse bleiben ausdrücklich prüfpflichtige Entwürfe.

### 3. BIM-Viewer und Modellanalyse
- IFC-Hintergrundanalyse mit Modellbericht, Raumindex und Raumflächen aus der Geometrie ([#150](../../pull/150), [#162](../../pull/162)).
- 3D-Modell auf der Karte mit Ausrichtung und Schatten ([#146](../../pull/146), [#206](../../pull/206)); Sonne und Schatten im Modell ([#226](../../pull/226)); BIM mit 2D-Plänen ([#320](../../pull/320)).
- **Raum-Popups**: Messwerte schweben im angeklickten Raum, Raumnamen per Doppelklick änderbar, neue Sensoren werden automatisch zugeordnet ([#205](../../pull/205)–[#212](../../pull/212)).
- „Wo bin ich?“ – Raumerkennung mit ARKit/LiDAR im IFC-Modell und AR-Ansicht ([#142](../../pull/142), [#143](../../pull/143)).
- Mängelmelder mit Foto und Ort im 3D-Modell ([#163](../../pull/163)); Raumkarte per QR-Code mit Fotomeldung ([#274](../../pull/274), [#295](../../pull/295)).

### 4. Sensorik und Raumklima
- **ESP32**: zuerst simuliert (ESP32-S3, [#175](../../pull/175)), dann echt mit BME280 im IFC-Raum ([#188](../../pull/188)). Zwei Geräte liefen im Testaufbau mehrere Tage im Dauerbetrieb.
- **D21**: 171 **Vilisto-Thermostate**, nur lesend angebunden, mit Gerätezeitstempel ([#306](../../pull/306)–[#311](../../pull/311)). Damit liegen erstmals echte D21-Werte mit Quelle und Zeitstempel vor.
- **Home Assistant**: Sensoren, Geräte und Lampen übernehmen, ohne Installation ([#179](../../pull/179), [#182](../../pull/182), [#184](../../pull/184)); Lampen per Nala schalten ([#224](../../pull/224)).
- **Heatmaps**: gemessen und simuliert ([#113](../../pull/113), [#134](../../pull/134)), weiche Farbfelder über IFC-Grundrissen ([#317](../../pull/317)), Frankfurter Wetterdaten als Referenz.
- **Raumklima live** (iPhone) für viele Sensoren ([#312](../../pull/312)); Verlauf im Web mit Zeitraum 12 Std bis Max ([#327](../../pull/327)), für D21 aus dem Vilisto-Archiv ([#335](../../pull/335)).
- Raumweise Hinweise zum hydraulischen Abgleich ([#316](../../pull/316)).
- Experimentell: **WLAN-Präsenz** mit RuView, Personen je Raum geschätzt ([#270](../../pull/270), [#271](../../pull/271), [#298](../../pull/298)).

### 5. KI-Gebäudeassistentin Nala
- Gemini-Assistent mit lesenden Werkzeugen für Räume, Flächen, Bauteile, Messwerte, Wetter und Geräte ([#161](../../pull/161)); Mengen, Kollisionen, Filter und Modellvergleich ([#164](../../pull/164)).
- Echtzeit-Sprachgespräch ohne Fremd-SDK und „sprechendes Gebäude“ ([#125](../../pull/125)–[#128](../../pull/128)); Nala kennt die Raumwerte ([#313](../../pull/313)).
- Automationen in normaler Sprache ([#225](../../pull/225)); Nala liest freigegebene Unterlagen ([#226](../../pull/226)); nachvollziehbare Antworten mit Sensorbezug ([#330](../../pull/330)).
- Grenzen: Dateiinhalte nur nach Freigabe der konkreten Datei; Kontingente je Konto ([#129](../../pull/129), [#178](../../pull/178)).

### 6. Betrieb und Facility Management
- **Kommandozentrale** mit Meldungen, Kennzahlen und anpassbaren Widgets ([#183](../../pull/183), [#247](../../pull/247), [#248](../../pull/248)).
- **Energie**: Strom und Wasser, Live-Daten, PV, Speicher, Abrechnung ([#290](../../pull/290), [#291](../../pull/291)).
- **Wartung und Lebenszyklus**, Wartungsdokumente mit IFC-Anlagenbezug ([#225](../../pull/225), [#275](../../pull/275)); Gebäudepass ([#253](../../pull/253)).
- Kalender mit Wartungsterminen und fällige Aufgaben ([#239](../../pull/239), [#297](../../pull/297), [#300](../../pull/300), [#304](../../pull/304)).

### 7. Teams und Zusammenarbeit
- Teams mit Rollen je Gebäude, Gebäudegruppen, Zeitplanung, Kontakten und Team-Branding ([#229](../../pull/229), [#233](../../pull/233), [#236](../../pull/236), [#238](../../pull/238)).
- Teamweite Gebäudeauswahl und Gruppenverwaltung per Drag-and-drop ([#269](../../pull/269), [#292](../../pull/292), [#304](../../pull/304)); Einladungen und Kontaktanfragen korrigiert ([#309](../../pull/309)).

### 8. Qualität, Betrieb und Datenschutz
- Tests bei jedem Pull Request: Backend, Home Assistant, IFC-Viewer, iOS-Simulator-Build ([#176](../../pull/176)).
- Automatische Veröffentlichung erst nach erfolgreich geprüftem Merge, mit Datenbanksicherung und Funktionsprüfung ([#231](../../pull/231)).
- Datenschutzseite öffentlich für die App-Store-Prüfung ([#132](../../pull/132)); externe TestFlight-Beta vorbereitet ([#119](../../pull/119)); Serverübersicht für Admins ([#299](../../pull/299)).

### 9. Recherche
- Marktforschung zu Autodesk Tandem, Siemens, Bentley, Tacit Twin u. a., mit Lizenz- und Preisvergleich (u. a. [#140](../../pull/140), [#156](../../pull/156), [#245](../../pull/245), [#305](../../pull/305)).
- Ideenradar: zweimal tägliche Recherche mit Berichten ([#126](../../pull/126) und Folgeberichte).

## Was offen ist

| Thema | Stand |
| :--- | :--- |
| Revit → Server | Modell- und IFC-Arbeit vorhanden, reproduzierbarer automatischer Prozess fehlt noch. |
| D21-Messdaten | Vilisto liefert Temperatur seit 29.11. (nur lesend, kein CO₂, keine Feuchte). Weitere D21-Sensorik, Schnittstellen und Datenrechte sind abzustimmen ([#102](../../issues/102)). |
| Datenhaltung | Prototyp-Limit von 20.000 Datensätzen pro Konto. Ein Konto mit zwei ESP32 erreichte es nach wenigen Tagen; seit 27.11. werden dort keine neuen ESP32-Werte gespeichert. Für D21 bleiben alle Werte im Vilisto-Archiv erhalten. |
| Plan → IFC | Liefert Entwürfe, keine geprüften Bestandsmodelle. |
| Dokumente in der KI | Serverseitig vorbereitet; Auswahl- und Freigabeoberfläche in den Apps fehlt. |
| Protokolle | Entwurf vom 10.11. noch nicht durch Beteiligte freigegeben; Termin vom 23.11. nicht nachgewiesen. |
| Hochschulvorgaben | KI-Einsatz, Zitierweise und Hochschul-KI-Infrastruktur sind noch zu klären ([#101](../../issues/101)). |
| Abgabe | Geplant am 5. Februar 2027. |

## Vorschlag für die Vorführung (ca. 15 Minuten)

1. Landingpage und Anmeldung bei Nala Solutions.
2. Kommandozentrale D21: Raumklima mit Vilisto-Verlauf (24 Std, 7 Tage), Heat Map im Grundriss.
3. BIM-Viewer: Raum anklicken, Messwert-Popup, Raum umbenennen.
4. iPhone: Grundriss fotografieren → IFC-Entwurf; LiDAR-Raumscan; „Wo bin ich?“.
5. Nala: Frage nach dem kältesten Raum per Sprache.
6. Teams, Kalender und Meldungen mit QR-Raumkarte.
7. Offene Punkte und nächste Schritte bis zur Abgabe.
