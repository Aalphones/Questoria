# Grafische Kartenspiel-Bedienung

Alle sieben Kartenprofile verwenden den gleichen visuellen Schnellstart: drei
Piktogrammfolge-Kacheln, ein Ziel, sichtbare Starthand, Startbutton. Ausführliche
Regeln sind erst unter „?“ verfügbar. Kartendetails erscheinen auf Wunsch per
Info-Schalter oder erneutem Antippen der gewählten Karte. Tastaturfokus bleibt
im geöffneten Informationsbereich. Die eigentliche Spielregel- und
Replay-Implementierung ist unverändert.

- Farbige Kartenwerte, Aktions-/Zielmarkierungen, Energieanforderungen als
  gefüllte bzw. leere Elementmarken, Preiskartenstapel und ein bedienbares
  Tintenfass machen Fortschritt und legalen nächsten Schritt sichtbar.
- Die Ansichtsanimationen entstehen aus den vorhandenen deterministischen
  Spielzuständen: Kartenankunft, Verwandlung, Aufdecken, Treffer und Stärke,
  angelegte Energie, Sternpunkte, Rundenwechsel, abgelegte und ausgeschiedene
  Karten. Die Bewegungen sind rein visuell und ändern keine Aktion.
- Gwent, Kreaturen, Tinte und Ortsduell behalten ihre unterschiedlichen
  Spielflächen. Die älteren Reihen-, Ausdauer- und Ablageprofile erhalten
  denselben platzsparenden Vollbildrahmen und grafischen Einstieg; keine
  Altmission wird ersetzt.
- Im Hochformat liegt die Hand unten, im niedrigen Querformat daneben; die
  elementaren Aktionen bleiben im Sichtbereich. Nur die Hand und bei dicht
  belegten Zonen ihre Kartenstreifen scrollen. Direkte Einzelspiele nutzen
  den Vollbildmodus auch mit älteren Profilen. Reduzierte Bewegung wird
  respektiert, Schaltflächen bleiben mindestens 44 px groß.
