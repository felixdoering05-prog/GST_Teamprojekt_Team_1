# ESP32 + kapazitiver Bodenfeuchtesensor (Minze in der Küche)

Klassischer ESP32 mit kapazitivem Bodenfeuchtesensor v2.0. Sendet alle 60 Sekunden die Bodenfeuchte in Prozent an Nala Solutions. Im **Web-Dashboard** erscheint im zugeordneten Raum eine Kachel **Bodenfeuchte**:

| Bodenfeuchte | Anzeige |
|---|---|
| ≥ 40 % | normal |
| 30–39 % | Warnung (gelb) |
| < 30 % | **rot**, Hinweis „Zu trocken – bitte gießen.“, Meldung im regelbasierten Prüflauf |

Die Grenzwerte lassen sich unter **Daten & Einstellungen → Grenzwerte → Bodenfeuchte** ändern.

Im **BIM-Viewer** zeigt das Popup des zugeordneten IFC-Raums (Klick in die Küche) die Bodenfeuchte; bei kritischem Wert ist das Popup rot.

> **iPhone-App:** Bodenfeuchte wird bewusst nur im Web-Dashboard angezeigt. Die App dekodiert Messgrößen als festes Enum (`TelemetryMetric`) und würde Antworten mit unbekannten Messgrößen verwerfen. Die App-Endpunkte (`/telemetry`, `/telemetry/esp32`, `/telemetry/live`, `/telemetry/room-temperatures`) liefern `soil_moisture` deshalb nicht aus. `/sensor-overlay` liefert sie, weil die App `metric` dort als Text dekodiert. Für eine App-Anzeige müsste zuerst `TelemetryMetric` erweitert werden.

## Verkabelung

| Sensor | ESP32 |
|---|---|
| VCC | **5V / VIN** |
| GND | GND |
| AOUT | **GPIO 34** (ADC1, funktioniert bei aktivem WLAN) |

Viele günstige v2.0-Sensoren haben einen NE555 statt TLC555. An 3,3 V fallen sie nach wenigen Sekunden auf 0 ab. An 5 V bleibt AOUT dank des 3,3-V-Reglers (662K) auf dem Sensor unter 3,3 V.

## Kalibrierung

Im Sketch `TROCKEN_WERT` (Sensor an der Luft) und `NASS_WERT` (Sensor im Wasser bis zur Markierung) mit eigenen Rohwerten setzen. Aktuell: 2835 / 980 bei 5-V-Versorgung.

## Gerät in Nala Solutions anlegen

1. Gerät anlegen (Kontositzung, Eigentümer): `POST /api/v1/buildings/:id/sensor-devices` mit `{"room":"Küche Minze"}`. Die Antwort enthält den Geräteschlüssel **einmalig**.
2. Auf Bodenfeuchte umstellen und dem IFC-Raum Küche zuordnen: `PUT /api/v1/sensor-devices/:device` mit `{"hardware":"soil_moisture","document_id":…, "space_id":…, "revision":0}`. Raum-IDs liefert `GET /api/v1/documents/:id/model-rooms`.
3. Danach erwartet `/app-api/v1/sensor-input` genau `request_key` und `soil_moisture` (0–100). Gespeichert wird als `source=real`.

Ein echtes Gerät kann nicht auf eine andere Hardware umgestellt werden. Für einen weiteren Sensortyp ein neues Gerät anlegen.

## Firmware aufspielen

1. `secrets.example.h` nach `secrets.h` kopieren (liegt in `.gitignore`, **niemals committen**).
2. WLAN-Name, WLAN-Passwort, Geräteschlüssel, `INPUT_URL` und die Root-CA des Servers eintragen.
3. In der Arduino IDE Board **ESP32 Dev Module** wählen, hochladen, Seriellen Monitor auf 115200 Baud.
4. Erwartete Ausgabe: `Rohwert: … | Bodenfeuchte: … %` und `Gesendet: HTTP 201`.

Bei `HTTP 400` ist das Gerät meist noch nicht auf `soil_moisture` umgestellt. Rohwert 0 bedeutet: Versorgung oder Verkabelung prüfen. Dann wird nichts gesendet.
