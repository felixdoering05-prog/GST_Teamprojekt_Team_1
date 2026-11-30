# Vilisto-Anbindung für D21

Stand: 29.11.2026. Der Projektserver ruft die Werte direkt bei Vilisto ab, ohne Home Assistant. Die Anbindung liest nur. Quelle: [API-Referenz](https://docs.vilisto.net/api), [Developers](https://docs.vilisto.net/documentation/developers) und die dort verlinkte OpenAPI-Datei (Version 1.0.0).

## Was die API bietet

| Thema | Laut Dokumentation |
|---|---|
| Anmeldung | `POST /v1/auth/login` mit E-Mail und Passwort eines **API-Nutzers**; Antwort: JWT. Gültigkeitsdauer nicht genannt. Einen API-Schlüssel gibt es nicht. |
| Lesen | `GET /v1/customers/{customer_id}/thermostats`: alle Thermostate, die der Nutzer sehen darf |
| Werte | Thermostat-ID, Kunden-ID, letzte Temperatur, letzte Solltemperatur, Einstellungen. Eine Einheit ist nicht angegeben; die Anbindung nimmt °C an (Beispielwert 21.04). |
| Rate-Limit | 20 Anfragen pro Minute |
| Nicht beschrieben | **Messzeitpunkt**, Zeitzone, Raum, Gebäude, Luftfeuchte, CO₂, Verlauf, Paging |

Widerspruch in der Doku: Das Beispiel unter „Developers“ nennt `POST /v1/api/customers/…`, API-Referenz und OpenAPI-Datei nennen `GET /v1/customers/…`. Verwendet wird nur der zweite Weg. Bei `http_error:404` den richtigen Pfad bei Vilisto erfragen.

Die Schreib-Endpunkte (`…/settings`, `…/settings/unset`) sind nicht eingebaut.

## Wie Werte gespeichert werden

- Abruf alle 15 Minuten (einstellbar: 5–60). Üblich ist eine Anfrage, mit neuer Anmeldung zwei, höchstens drei.
- Jedes Thermostat wird ein Sensor `VILISTO-<ID>` für Temperatur. Bei neuen Messwerten mit Zeitangabe von Vilisto speichert das Archiv auch den mitgelieferten Sollwert und die aktuelle Raumzuordnung.
- `measured_at` ist die Zeit aus **`lastUpdates.time`**, wenn sie eine Zeitzone hat und nicht mehr als 60 Sekunden in der Zukunft liegt. Eine neuere Zeit ergibt einen Messwert, auch bei gleicher Temperatur. Dieselbe oder eine ältere Zeit ergibt bei gleicher Temperatur keinen. Vilisto dokumentiert das Feld nicht. Grundlage ist ein Vergleich von zwei Abrufen am 29.11.2026: Bei 162 von 171 Geräten änderten sich Wert und Zeit, bei 8 nur die Zeit, bei keinem nur der Wert. Ob das Feld genau die Messung oder den letzten Kontakt angibt, muss Vilisto noch bestätigen.
- Ohne brauchbare Zeit werden der erste Wert und danach nur Änderungen mit dem **Abrufzeitpunkt** gespeichert. Das gilt auch für Änderungen ohne neuere Zeit. In der Notiz am Messwert steht, woher der Zeitpunkt stammt und ob der Wert älter sein kann; die Anzeigen zeigen die Notiz nicht. `summary.source_time` und `summary.uncertain` zählen diese Fälle. Vor dieser Umstellung gespeicherte Werte behalten ihren Abrufzeitpunkt.
- Ohne neuen Messwert zeigt die Web-App den letzten nach 24 Stunden als veraltet, die iPhone-Raumkarte sowie 3D-Popup und „Smart Home“ nach zwei Stunden. Der letzte Wert bleibt überall sichtbar.
- Vollständiges Archiv der gespeicherten Änderungen: `app_vilisto_samples`. Die Anzeigen nutzen `Measurement`-Datensätze der letzten 48 Stunden, höchstens etwa 6.000, weil ein Konto auf 20.000 Datensätze begrenzt ist. Der neueste Wert je Thermostat bleibt immer erhalten. Das Archiv wird nicht automatisch gelöscht.
- Bei einem Ausfall bleiben alle Werte erhalten. Die Pausen werden bis auf eine Stunde verlängert, nach abgelehnter Anmeldung sind es mindestens 30 Minuten. `Retry-After` wird bis 24 Stunden beachtet. Pausen gelten auch nach einem Neustart.
- Der Fühler sitzt im Thermostat. Ob Vilisto auf Raumtemperatur umrechnet, sagt die Doku nicht.

## Hydraulischen Abgleich prüfen

Im Web unter **Gebäude → Räume**, auf der iPhone-Ansicht **Live-Raumklima** und im Nala-Textchat erscheint die Empfehlung je Raum. Nala wertet mindestens drei Messpaare mit konstantem Sollwert über mindestens zwei Stunden aus. Für den Prüfhinweis muss die Isttemperatur bei jedem dieser Messpunkte mindestens 1 °C unter Soll liegen und darf im Verlauf höchstens um 0,3 °C steigen. Jede Messlücke und das Alter des jüngsten Messpaars dürfen höchstens 75 Minuten betragen. Bei mehreren vergleichbaren Thermostaten im gleichen Raum müssen die Sollwerte und Bewertungen übereinstimmen.

Für die Auswertung zählen neue Messpaare mit Zeitangabe von Vilisto und der beim Abruf gespeicherten Zuordnung zum selben Raum. Die angezeigte Isttemperatur stammt vom Thermostat am Heizkörper. Der Hinweis empfiehlt eine Prüfung durch einen Fachbetrieb.

## Einrichten

1. Bei support@vilisto.de E-Mail und Passwort eines API-Nutzers anfordern, möglichst **nur mit Leserechten**. Diese Daten nicht per Chat weitergeben.
2. Auf dem Server anmelden und die Zugangsdatei anlegen. Im Editor einfügen: `{"email": "…", "password": "…"}`. Ein `"` oder `\` im Passwort braucht ein `\` davor.

   ```bash
   ssh root@185.56.151.249
   ```

   ```bash
   install -d -m 700 /etc/d21-vilisto
   ```

   ```bash
   (umask 077; nano /etc/d21-vilisto/credentials.json)
   ```

3. In `/opt/gst/dashboard/.env` ergänzen (keine Geheimnisse). `D21_CAMPUS_BUILDING_ID` muss dort schon auf das D21-Gebäude zeigen.

   ```
   VILISTO_ENABLED=true
   VILISTO_BASE_URL=https://api-003.vilisto.net/v1/
   VILISTO_CUSTOMER_ID=<Kunden-ID>
   D21_VILISTO_CONFIG_DIR=/etc/d21-vilisto
   ```

4. Einmalig den API-Container mit den neuen Einstellungen neu anlegen. Die Datenbank bleibt unberührt. Spätere Änderungen an der Zugangsdatei wirken ohne Neustart, nach einer abgelehnten Anmeldung erst nach der Pause.

   ```bash
   cd /opt/gst/dashboard && docker-compose -p d21 rm -sf api && docker-compose -p d21 up --no-build --no-deps -d api
   ```

## Räume zuordnen

Die API nennt keine Räume, deshalb rät der Server nicht. Welche Thermostat-ID in welchem Raum hängt, steht laut Doku im Vilisto-Dashboard. **Am einfachsten im 3D-Modell:** Das hochgeladene D21-Modell im BIM-Viewer öffnen. Über dem Modell die Zeile „Neue Sensoren zuordnen“ aufklappen und den Raum wählen. Danach erscheint der Wert im Raum-Popup und unter **Räume & Geräte → Smart Home**, sobald ein Messwert gespeichert wurde. Ein Raum, der in der Sensorik schon gewählt wurde, wird nur bei eindeutigem Namen automatisch mit dem Modell verknüpft. „Nicht in diesem Modell“ blendet die Frage dauerhaft aus. Steht ein Raum doppelt im IFC, zeigen beide Einträge im Modell und unter „Smart Home“ denselben Wert. Dafür müssen Raumnummer, Lage und Außenmaße übereinstimmen (`src/space-twins.js`, Abweichung höchstens 0,5 % der größten Abmessung). Raumformen, die der Server nicht lesen kann, bleiben getrennt. Gespeicherte Raumnamen und Zuordnungen werden nicht kopiert. Die Web-App zeigt im 3D-Modell bis zu 500 Räume mit Werten, der Viewer der iPhone-App bis zu 50. Das geschützte Campusmodell (`campus-d21`) hat kein Smart-Home-Panel.

Alternativ in der Web-App unter **Sensorik** den Sensor `VILISTO-<ID>` bearbeiten und den Raum wählen; in der iPhone-App geht es über die Sensorzuordnung. Ohne Raum erscheint der Wert in der Sensorik, aber nicht in 3D-Modell, Raumkarte und Heatmap. Die Zuordnung gilt auch für bereits angezeigte Werte. Hängen mehrere Thermostate in einem Raum, zeigen Raumkarte und Heatmap den zuletzt geänderten Wert, keinen Mittelwert.

Die Telemetrie-Schnittstelle (u. a. iPhone-Dashboard) zeigt höchstens 100 Sensoren und 500 Messwerte, die Grenzwert-Automationen prüfen höchstens 100 Sensoren.

## Kontrolle

Administratorkonten sehen unter `GET /api/v1/admin/vilisto`, ob die Anbindung bereit ist, dazu letzten Erfolg und Fehler, die zuletzt gelesenen Werte und wie viele Thermostate keinen Raum haben. `summary.extra_fields` nennt Felder, die Vilisto zusätzlich zur Doku sendet, bei Objekten auch deren direkte Unterfelder, nur mit Namen. Taucht dort ein Messzeitpunkt oder Raum auf, lässt sich die Anbindung nach Klärung mit Vilisto erweitern.

`VILISTO_NAME_LOOKUP_IDS` (kommagetrennte Thermostat-IDs, höchstens 20, normalerweise leer) gibt einzelne Geräte zum Auslesen von `operation.name` frei. Der Name steht in `summary.lookup_names`, solange das Gerät keinen Raum hat. Er wird nicht für die automatische Zuordnung verwendet. Bei allen anderen Geräten wird er nicht gespeichert. Nach der Zuordnung die Einstellung wieder leeren und den API-Container neu anlegen.

`summary.time_probe` prüft das undokumentierte Feld `lastUpdates.time`: Formate als Muster (Ziffern werden zu `9`), Alter in Sekunden und in `pairs`, ob sich Wert und Zeit zwischen zwei Abrufen gemeinsam ändern. Zeiten ohne Zeitzone werden dabei nur versuchsweise als UTC gelesen. Der Vergleich dient nur der Kontrolle.

| Fehler | Bedeutung |
|---|---|
| `login_rejected` | E-Mail oder Passwort abgelehnt |
| `access_rejected` | Token trotz neuer Anmeldung abgelehnt |
| `http_error:403` / `:404` | Keine Rechte / Kunden-ID oder Pfad prüfen |
| `rate_limited` | Vilisto bremst, der Server wartet |
| `unreachable` | Keine Verbindung, Weiterleitung oder Zeitlimit (15 s) |
| `invalid_response`, `response_too_large` | Antwort weicht von der Doku ab oder ist über 2 MB groß |
| `account_limit`, `storage_error` | Datensatzlimit des Kontos / Datenbankfehler |

## Prüfstand

Automatische Tests mit nachgebildeten Antworten: `dashboard/backend/test/vilisto.test.js`.

Erster echter Abruf am 29.11.2026: Anmeldung und Pfad `/v1/customers/{id}/thermostats` funktionieren. 171 Thermostate, alle mit Temperatur (16,49 bis 25,13). Nicht dokumentierte Felder: `customerName`, `operation`, `lastUpdates.time`. **Noch offen:** Bedeutung von `lastUpdates.time`, Einheit, Art der Temperatur, Token-Laufzeit und ob alle Geräte in D21 hängen.
