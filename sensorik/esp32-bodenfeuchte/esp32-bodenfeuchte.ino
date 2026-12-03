// Klassischer ESP32 + kapazitiver Bodenfeuchtesensor v2.0 (Minze in der Küche).
// Sendet alle 60 s die Bodenfeuchte in % an Nala Solutions (/app-api/v1/sensor-input).
// Das Gerät muss im Dashboard auf Hardware "soil_moisture" umgestellt sein.
// Zugangsdaten stehen nur lokal in secrets.h (siehe secrets.example.h), niemals committen.
//
// Verkabelung:
//   Sensor VCC  -> 5V/VIN  (viele v2.0-Boards haben einen NE555, der an 3,3 V nach Sekunden ausfällt)
//   Sensor GND  -> GND
//   Sensor AOUT -> GPIO 34 (ADC1, funktioniert auch bei aktivem WLAN)
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <esp_system.h>
#include <time.h>
#include "secrets.h"

const int SENSOR_PIN = 34;

// Kalibrierung (Rohwerte bei 5 V Versorgung, eigener Sensor):
const int TROCKEN_WERT = 2835;  // Sensor an der Luft  -> 0 %
const int NASS_WERT    = 980;   // Sensor im Wasser    -> 100 %

const unsigned long SEND_INTERVAL_MS = 60000;  // Server erlaubt höchstens 1 Paket pro 55 s
unsigned long nextSend = 0;
String pending;

String uuid() {
  char b[37]; uint8_t x[16]; esp_fill_random(x, 16);
  x[6] = (x[6] & 15) | 64; x[8] = (x[8] & 63) | 128;
  snprintf(b, sizeof(b), "%02x%02x%02x%02x-%02x%02x-%02x%02x-%02x%02x-%02x%02x%02x%02x%02x%02x",
           x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], x[8], x[9], x[10], x[11], x[12], x[13], x[14], x[15]);
  return String(b);
}

int leseRohwert() {
  long summe = 0;
  for (int i = 0; i < 20; i++) { summe += analogRead(SENSOR_PIN); delay(10); }
  return summe / 20;
}

int rohwertInProzent(int roh) {
  int prozent = map(roh, TROCKEN_WERT, NASS_WERT, 0, 100);
  return constrain(prozent, 0, 100);
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  WiFi.setAutoReconnect(true);
  configTime(0, 0, "pool.ntp.org", "time.cloudflare.com");
  Serial.println("Nala Solutions: Bodenfeuchte Minze");
}

void loop() {
  delay(50);
  if ((long)(millis() - nextSend) < 0) return;
  nextSend = millis() + SEND_INTERVAL_MS;

  int roh = leseRohwert();
  int prozent = rohwertInProzent(roh);
  Serial.printf("Rohwert: %d | Bodenfeuchte: %d %%\n", roh, prozent);
  if (roh == 0) { Serial.println("Rohwert 0: Verkabelung/Versorgung pruefen, nichts gesendet"); pending = ""; return; }

  if (WiFi.status() != WL_CONNECTED) { Serial.println("WLAN nicht verbunden"); return; }
  if (time(nullptr) < 1700000000) { Serial.println("Warte auf NTP fuer TLS-Zertifikatspruefung"); return; }

  // Ein noch nicht bestätigtes Paket wird mit demselben request_key wiederholt (idempotent am Server).
  if (pending.length() == 0) pending = "{\"request_key\":\"" + uuid() + "\",\"soil_moisture\":" + String(prozent) + "}";

  WiFiClientSecure client; client.setCACert(SERVER_ROOT_CA);
  HTTPClient http; http.setTimeout(12000); http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  if (!http.begin(client, INPUT_URL)) { Serial.println("HTTPS-Konfiguration ungueltig"); return; }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-D21-Device", DEVICE_TOKEN);
  int code = http.POST(pending);
  http.end();
  Serial.printf("Gesendet: HTTP %d\n", code);
  if (code == 200 || code == 201) pending = "";
  else if (code == 400 || code == 409) { Serial.println("Server lehnt Paket ab: Geraet im Dashboard auf Hardware 'soil_moisture' umgestellt?"); pending = ""; }
  // Zugangsdaten und Antworttexte werden nie ausgegeben.
}
