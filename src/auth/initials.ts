/** As iniciais do avatar: a do nome e a do último sobrenome. Com um nome só, uma letra. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // Array.from em vez de [0]: não parte ao meio um caractere de dois códigos
  return picked.map((w) => Array.from(w)[0] ?? '').join('');
}
