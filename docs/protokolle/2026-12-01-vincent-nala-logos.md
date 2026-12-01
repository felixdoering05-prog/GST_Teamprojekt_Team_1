# nala-Logos in App-Farben

Datum: 01.12.2026. Technischer Arbeitsbericht, kein Teamtermin.

## Änderung und Anlass

Vincent hat einen Pull Request für beide zuletzt ausgewählten Logo-Dateien beauftragt. Das vollständige Logo zeigt „nala“ und das Gebäudesymbol in hellerem Oliv, angelehnt an den Navigationsakzent der App (`#778b4e` in `src/index.css`). Der senkrechte Balken und „SOLUTIONS“ bleiben schwarz auf cremefarbenem Hintergrund. Die zweite Datei enthält nur das Gebäudesymbol in derselben Farbgebung.

Beide PNG-Dateien werden unverändert unter `dashboard/base44-frontend/public/projekt/bilder/` gespeichert: `nala-solutions.png` (1639 × 959) und `nala-symbol.png` (1254 × 1254). Das vollständige Logo wird im Seitenkopf eingebunden. Die Anzeige begrenzt den Leerraum über CSS. Ein Alternativtext und der zugängliche Link zum Seitenanfang bleiben vorhanden. Der Projektname „KI trifft Gebäude“, die sechs Teammitglieder, die Demo-Kennzeichnung, der Dashboard-Link sowie PDF und Bildhinweise bleiben erhalten. Keine Änderungen an Webapp, API, Serverrechten oder Datenbank.

## Prüfung

- Am 01.12.2026 mit den finalen Logo-Dateien: `npm ci`, `npm run build` und `npm run lint` erfolgreich. Nach der Aktualisierung auf den neuen `main` mussten dessen neue Schrift-Abhängigkeiten installiert werden; der erste Build davor scheiterte am fehlenden Paket. Der abschließende Build ist erfolgreich und meldet die bestehende Größenwarnung für ein JavaScript-Bündel. Keine Abhängigkeitsdateien geändert.
- `npm ci` meldet vier Audit-Funde im vorhandenen Lockfile (zwei niedrig, einer hoch, einer kritisch). Diese Abhängigkeiten wurden in diesem Logo-PR nicht verändert.
- Beide PNG-Dateien im Quellordner und im Produktionsbuild sind bytegleich mit den ausgewählten Originaldateien. SHA-256: vollständiges Logo `783fc4a3d48da7e48ce5acd7b583a33e334b69e93a3c8590972913a8e71fe513`, separates Symbol `5a5afac093b66a3061ce39296a8376f9d16856b5607add504b36fc21d9726e2c`.
- Lokale Datei- und Fragmentverweise geprüft; HTML, CSS, JavaScript, Logo, Gebäudeaufnahme und PDF liefern in der lokalen Vorschau HTTP 200 und dieselben Bytes wie im Quellordner. Fehlende Datei liefert HTTP 404.
- Sichtbare Browserprüfung in großer Ansicht und bei 390 px: neues Oliv-Logo samt schwarzem Balken und schwarzem Zusatz lesbar; bei 390 px Logo geladen und kein horizontaler Seitenüberlauf. Gebäude-Navigation und Team-Link per Eingabetaste geprüft. Der Logo-Link und die Gebäudeaufnahme samt Bildhinweisen wurden zusätzlich bei der Vorprüfung am 25.11.2026 geprüft und unverändert erhalten.
- Demo auf „Beispielraum B“ und „CO₂-Konzentration“ umgestellt und Datenstatus-Schaltfläche betätigt: der Hinweis auf fehlende Daten erscheint korrekt.
- Dashboard-Link geöffnet: führt zur Anmeldeseite unter `https://nala-solutions.de/login?returnTo=%2F`.
- PDF-Link öffnet die richtige lokale Datei. Geprüft sind HTTP 200, PDF-Kennung und die unveränderte Datei; die sichtbare Darstellung der PDF-Seiten konnte in der integrierten Browseransicht nicht bestätigt werden.
- Vorschauaufnahmen lokal außerhalb des Repositorys unter `outputs/nala-logo/logo-pr-vorschau.jpg` und `logo-pr-mobil.jpg` gespeichert. Keine Produktionsprüfung oder Veröffentlichung durchgeführt.

## Branch, Pull Request und Veröffentlichung

- Branch: `feat/vincent-nala-logo`, am 01.12.2026 auf den aktuellen `main` (`ba565838c270d1e41d3b861ccdd497c98cd5ce85`) aktualisiert. Der frühere Entwurf war lokal vorbereitet und wurde nicht als Pull Request veröffentlicht. Es wurden keine fremden lokalen Änderungen oder passenden offenen Pull Requests gefunden.
- Pull Request: [#326 – Landingpage: beide nala-Logos in App-Farben ergänzen](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/pull/326).
- Status: Pull Request am 01.12.2026 erstellt, weder zusammengeführt noch veröffentlicht.
- Übergabe an Felix: Pull Request prüfen und zusammenführen; anschließend nach Datenbanksicherung über `d21-deploy` veröffentlichen und `/projekt/` auf dem Server prüfen. Ein Merge allein bestätigt keine Veröffentlichung.
