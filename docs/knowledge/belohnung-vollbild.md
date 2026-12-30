# Belohnungen in Vollbild

Der `reward`-Schritt (v2) akzeptiert optional `presentation: "chest" | "booster" | "spotlight"`.
Die Angabe ist rein visuell. Ein bisheriges Paket öffnet sich standardmäßig als Truhe, eine einzelne Karte
als direkte Anzeige (spotlight); direkte Kartentruhen behalten die Truhenpräsentation. Keine neuen
Währungen, Kaufoptionen, Zufallsquellen oder Buchungsschritte. Bestehende Belohnungen bleiben gültig.

- Truhe: sichtbarer Deckel, Öffnungsanimation, Leuchten und gestaffelt aufsteigende Artikelsymbole mit Mengen.
- Booster: aufreißbare Folie (Wischgeste oder Öffnen-Taste), einzelne Karten umdrehen, Alle aufdecken,
  danach Zusammenfassung. Kartenbilder und Beschriftungen stammen aus dem Weltkatalog.
- Direkt auf Kartenknoten wird erst auf Öffnen hin über die bestehende einmalige `chest_opened`-Aktion
  gebucht; die Bühne zeigt die tatsächlichen Gutschriften und ggf. Lagerüberlauf. Bereits abgeholte oder
  gesperrte Knoten bleiben gesperrt. Die Anzeige selbst verbucht nichts.
- Inline zeigt das bereits bestimmte Paket vor dem Missionsabschluss. Eine Auswahl bleibt im vorhandenen
  persistierten Lauf-Cursor gespeichert. Ein alter Spielstand darf die Animation erneut sehen, aber keinen
  zweiten Gewinn buchen oder eine andere Wahl ziehen. Auch „Alle aufdecken“ ändert keine Vergaben.
- reduzierte Bewegung: keine Übergänge; berührbare oder tastaturbedienbare Schaltflächen, responsives Layout.

Beispiel für einen bestehenden dreikartigen, kostenlos erspielten Reward-Paket-Inhalt:
`{"type":"reward","config":{"reward_id":"<gültige Paket-ID>","presentation":"booster"}}`.
Die Paketdefinition enthält wie bisher `card_ids`; es werden genau die Karten des gewählten Pakets angezeigt.
Optional kann ein Paket aus vorhandenen Paketen gewählt werden (bereits vorhandene `choice`-Logik),
nicht jedoch die Auswahl durch die Animation rerollen. Ein Labor-Importbeispiel verwendet vorhandene
Kapitelkarten und das vorhandene Labor-Ressourcenpaket; vor Import jeweils mit aktueller Mission und Release abgleichen.
