# Architektur

## Überblick

Ein ioBroker-Adapter (TypeScript, Node.js ≥ 20, keine Python-Abhängigkeit) betreibt zwei Roboter in einer Instanz. Jeder Roboter hat eigene Zugangsdaten, einen eigenen Objektbaum (`evePlus.*`, `x20Plus.*`) und einen eigenen Poll-Timer. Ein Fehler bei einem Roboter setzt den anderen weder auf „getrennt“ noch stoppt er dessen Polling. `info.connection` auf Instanzebene ist nur dann `true`, wenn alle aktivierten Roboter erreichbar sind; deaktivierte Roboter zählen nicht.

```text
src/main.ts                     Adapter-Lifecycle, Objekte, Polling, Befehle beider Roboter
src/lib/
  config.ts                     Validierung der Instanzkonfiguration (IPv4, DID, Token, Intervalle)
  object-tree-migration.ts      Umzug alter flacher Datenpunkte in evePlus.* / x20Plus.*

  miio-packet.ts                miIO-Paketformat (Header, AES-Verschlüsselung, Prüfsumme)
  miio-client.ts                lokaler UDP-RPC-Client (Handshake, Timeout, Antwortzuordnung)
  follow-up-poll.ts             einmalige Status-Polls 5 s / 15 s nach angenommenem Steuerbefehl
  device-availability.ts        Neustart-Erkennung, Einstufung von Ausfällen fürs Log, Verbindungsstatistik (24 h / 7 Tage), Instanzstatus
  xiaomi-cloud-map.ts           Xiaomi-Cloud-Anmeldung (inkl. 2FA), MIoT über Cloud, Kartenabruf
  room-loading.ts               Laden der Räume: Fälligkeit (einmal am Tag), Meldungen der Einstellungsseite

  Roidmi EVE Plus
  roidmi-actions.ts             MIoT-Aktionen (Start, Pause, Fortsetzen, Station, Stopp)
  roidmi-settings.ts            schreibbare Einstellungen und Wertebereiche
  roidmi-status.ts              Status- und Fehlertexte
  roidmi-map.ts                 Parser für das Roidmi-Kartenarchiv (Räume, Raumprofile)
  room-map.ts                   Raumkonfiguration (Import, Validierung, Persistenz)
  room-cleaning.ts              Raumreinigungs-Aktion SIID 14 / AIID 1
  cleaning-schedules.ts         Zeitpläne lesen (SIID 8 / PIID 6)
  roidmi-cleaning-schedules.ts  bestehende Zeitpläne gezielt ändern und prüfen

  Xiaomi X20+
  xiaomi-x20plus-profile.ts     MIoT-Profil (Properties, Pollgruppen, Status- und Fehlertexte)
  xiaomi-dreame-map.ts          Parser für die Cloud-Karte des C102GL (Räume, aktive Auswahl)
  xiaomi-room-cleaning.ts       Raumreinigungs-Payload SIID 4 / AIID 1, Reinigungsart-Bits
  xiaomi-room-clean-status.ts   prüft nach dem Befehl, ob die Reinigung tatsächlich startet
  xiaomi-cleaning-schedules.ts  Zeitpläne (SIID 8 / PIID 2) lesen, schalten, bearbeiten
  x20-clean-water.ts            Schätzung des Frischwassertanks, Lernen des Verbrauchs je m²
```

`build/` enthält das kompilierte JavaScript. Es wird nach jedem erfolgreichen CI-Lauf auf `main` automatisch neu erzeugt und committet (Workflow „Build distribution“).

## Kommunikation

- **Lokal (Standard):** miIO über UDP 54321. Alle lokalen Transaktionen beider Roboter laufen nacheinander über eine gemeinsame Warteschlange. Der X20+ verwendet den letzten Handshake wieder; die Raumreinigung erzwingt einen frischen Handshake.
- **Xiaomi Cloud (optional):** Anmeldung über die Instanzeinstellungen, Sitzung verschlüsselt in `evePlus.map.cloudSession` gespeichert. Genutzt für Karten/Räume beider Roboter, für die Zeitpläne des X20+ und – wenn eingeschaltet – für Steuerbefehle.
- MIoT-Antworten werden über SIID/PIID zugeordnet, nicht über die Reihenfolge.

## Polling und Last

- Status wird gebündelt gelesen: EVE Plus höchstens 6 Properties pro RPC, X20+ in kleinen Gruppen (die Firmware verwirft zu große Antworten).
- Langsam veränderliche Werte (Verbrauchsmaterial, optionale Einstellungen) werden seltener abgefragt.
- Nach einem angenommenen Steuerbefehl (EVE Plus: alle über `sendAction`; X20+: Start, Pause, Station, Raumreinigung) läuft der normale Status-Poll einmalig nach 5 s und 15 s (`FollowUpPoll`, `lib/follow-up-poll.ts`), damit der neue Zustand nicht erst nach einem vollen Intervall erscheint. Kein eigener Poller; ein neuer Befehl ersetzt die beiden Termine, beim Beenden werden sie gelöscht.
- Polls überlappen nicht. Bei einem Timeout gibt es genau einen zweiten Versuch; schlägt auch der fehl, verlängert sich das Intervall (exponentieller Backoff, höchstens 1 Minute bzw. das eingestellte Intervall, falls länger; `nextPollDelayMs`).
- Meldung von Ausfällen (`OutageReporter`): Hat das Gerät während des Ausfalls neu gestartet, gibt es eine Info. Sonst wird erst gewarnt, wenn der Ausfall mindestens 5 Minuten dauert (`OUTAGE_WARN_AFTER_MS`), einmal pro Ausfall; die Wiederherstellung danach ist eine Info. Kürzere Ausfälle stehen nur im Debug-Log; die Zähler in `<roboter>.info` erfassen alle. Nach derselben Schwelle wird `<roboter>.info.connection` false (`isDisconnected`); bei kürzeren Ausfällen bleibt der letzte Stand, `info.connectionText` zeigt aber schon den Fehler. Hat der Roboter seit dem Adapterstart noch nie geantwortet, bleibt er getrennt.
- Nur geänderte Werte werden geschrieben (`setStateChangedAsync`).
- Karten und Zeitpläne gehören nicht ins Status-Polling. Karten werden einmal am Tag, nach jeder Cloud-Anmeldung und auf Knopfdruck geladen. Zeitpläne werden manuell oder über einen eigenen, optionalen Timer pro Roboter abgerufen.

## Schreibende Aktionen

- Einstellungen und Zeitpläne: aktuellen Wert lesen → nur die gewünschten Felder/Bits ändern → schreiben → gezielt zurücklesen. ioBroker-States werden erst nach bestätigtem Readback aktualisiert.
- Gepackte Werte (X20+ SIID 4 / PIID 23) werden bitgenau geändert; andere Bits bleiben erhalten.
- Nicht idempotente Befehle (Start, Raumreinigung) werden bei einem Timeout nicht wiederholt. Der Status meldet dann „Ausgang unbekannt“.

## Sicherheit

- Token, Cloud-Passwort und Cloud-Sitzung werden verschlüsselt gespeichert (`encryptedNative`, `protectedNative`) und nie protokolliert.
- Keine Zugangsdaten oder persönlichen Karten-/Raumdaten in Git oder Tests.
