/**
 * What two file names, or a name and one written in a text, are compared by: case does not
 * matter, and neither does how a letter is spelled. macOS writes "ü" as u and a combining mark,
 * most texts as one character. Only for comparing: a name is shown and opened as it is.
 */
export const nameKey = (name: string): string => name.toLowerCase().normalize('NFC');
