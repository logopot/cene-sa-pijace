// Search of the product index (/cena): works without diacritics ("lesnik" finds
// "Lešnik", "djurdjevak" finds "Đurđevak") and by synonyms ("svinje" finds Tovljenici).

export function foldText(text) {
  return String(text ?? '')
    .toLocaleLowerCase('sr')
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// The text a group is searched in: its names and synonyms in the page language.
export function searchTextOf(hub, lang) {
  const names = [lang === 'en' ? hub.en : hub.sr, ...(hub.synonyms?.[lang] ?? [])]
  return foldText(names.join(' '))
}

// Every word of the query is in the text.
export function matchesSearch(haystack, query) {
  const words = foldText(query).split(' ').filter(Boolean)
  return words.every((word) => haystack.includes(word))
}
