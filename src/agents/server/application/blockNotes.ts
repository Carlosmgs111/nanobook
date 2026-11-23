/** Une los avisos presentes en un solo texto; `undefined` si no hay ninguno. */
export function joinNotes(...notes: ReadonlyArray<string | undefined>): string | undefined {
  const present = notes.filter((note): note is string => Boolean(note));
  return present.length > 0 ? present.join("\n\n") : undefined;
}
