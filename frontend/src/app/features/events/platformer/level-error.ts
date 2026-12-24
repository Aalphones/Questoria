/** Zeile und Spalte kommen ab 0 gezählt herein und stehen ab 1 gezählt in der Meldung. */
export function levelError(row: number, column: number, message: string): Error {
  return new Error(
    `Level Zeile ${Math.max(row, 0) + 1}, Spalte ${Math.max(column, 0) + 1}: ${message}.`,
  );
}
