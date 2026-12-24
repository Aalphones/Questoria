const WORDS = [
  'Abend', 'Acker', 'Adler', 'Affe', 'Amsel', 'Anker', 'Apfel', 'Asche',
  'Bach', 'Bahn', 'Balkon', 'Baum', 'Besen', 'Birke', 'Blatt', 'Blume',
  'Bohne', 'Boot', 'Brot', 'Brunnen', 'Burg', 'Dach', 'Dachs', 'Dattel',
  'Dose', 'Drache', 'Efeu', 'Eiche', 'Eimer', 'Elch', 'Ente', 'Erde',
  'Esel', 'Eule', 'Fackel', 'Falter', 'Feder', 'Feld', 'Fels', 'Feuer',
  'Fink', 'Fisch', 'Flamme', 'Floh', 'Fluss', 'Frosch', 'Fuchs', 'Gabel',
  'Gans', 'Garten', 'Glocke', 'Gold', 'Gurke', 'Hafen', 'Hahn', 'Halle',
  'Hammer', 'Hase', 'Hecke', 'Herd', 'Herz', 'Himmel', 'Honig', 'Horn',
  'Hund', 'Insel', 'Jacke', 'Kabel', 'Kahn', 'Kamel', 'Karte', 'Kater',
  'Kelle', 'Kern', 'Kiefer', 'Kiesel', 'Kiste', 'Klee', 'Knopf', 'Korb',
  'Kran', 'Krone', 'Krug', 'Kuh', 'Lampe', 'Laub', 'Lehm', 'Leiter',
  'Lerche', 'Licht', 'Linde', 'Luchs', 'Maus', 'Meer', 'Mond', 'Moos',
  'Muschel', 'Nadel', 'Nebel', 'Nelke', 'Ofen', 'Otter', 'Panda', 'Park',
  'Perle', 'Pfad', 'Pferd', 'Pilz', 'Post', 'Puma', 'Regen', 'Reh',
  'Rose', 'Sand', 'Schaf', 'Segel', 'Seil', 'Sonne', 'Stein', 'Stern',
  'Sturm', 'Tanne', 'Taube', 'Tor', 'Turm', 'Ufer', 'Wald', 'Welle',
] as const;

export function suggestPassword(): string {
  const words = Array.from({ length: 3 }, () => WORDS[randomBelow(WORDS.length)]);
  const digits = randomBelow(100_000_000).toString().padStart(8, '0');
  return [...words, digits].join('-');
}

function randomBelow(limit: number): number {
  const bytes = new Uint8Array(4);
  const view = new DataView(bytes.buffer);
  // Überschüssige Werte verwerfen, damit jede mögliche Zahl gleich wahrscheinlich ist.
  const cutoff = 2 ** 32 - (2 ** 32 % limit);
  let value: number;
  do {
    crypto.getRandomValues(bytes);
    value = view.getUint32(0);
  } while (value >= cutoff);
  return value % limit;
}
