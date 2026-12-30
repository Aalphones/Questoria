# Gemeinsame Schatztruhen- und Messstationsgrafiken

Eigene neu erzeugte Raster-Spielgrafiken (ImageGen, 30.12.2026), keine fremden
Artwork-Kopien. Der lokale Worker war mit anderen Aufträgen ausgelastet;
doppelte eigene noch offene Renderaufträge wurden nicht weiter benötigt.

- `frontend/public/deco/reward-chest-closed.webp` und `reward-chest-open.webp`:
  ein gemeinsames transparentes Zwei-Posen-Sprite-Sheet, anschließend getrennt,
  am Körpermittelpunkt und an gemeinsamer Standlinie ausgerichtet und als
  512×512 RGBA-WebP gespeichert. Die Scharnierverbindung ist physisch im
  offenen Bild sichtbar; die Runtime animiert die Pose und den Lichtakzent,
  nicht einen künstlich schwebenden Deckel.
- `frontend/public/deco/measure-pour-bottle.webp`: handgemalte 3D-Glasflasche,
  transparente RGBA-WebP 240×272. Derselbe Sprite wird proportional für
  eine/zwei Messeinheiten verwendet, Volumenlabel ist dynamischer Text.

Generierungsbeschreibung: hochwertige handgemalte 3D-Storybook-Truhe aus
Walnussholz mit goldenen Messingbeschlägen, frontale Dreiviertelansicht,
links geschlossen/rechts identische Truhe mit offenem, befestigtem
Scharnierdeckel; kein Hintergrund, keine Beschriftung. Glasflasche aus
türkisfarbenem Glas mit blauem Wasser und neutralem Etikett; keine
Beschriftung oder zusätzliche Objekte. Alle finalen Assets visuell geprüft.
