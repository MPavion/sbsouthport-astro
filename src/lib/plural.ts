// Category names are stored singular ("Estate agent") because one listing is one
// business. Lists show them as plurals ("Estate agents") unless only one listing has
// that category. Only the last word changes: "Beauty salon" -> "Beauty salons".

// Last words that are already plural or have no plural (mass nouns, activities).
const KEEP = /([^s]s|(?<!build|r|w)ing|care|ride|hire|maintenance|equipment|furniture|clothing|accommodation|storage|advice|wear|ware|food|produce|machinery|hygiene|aid|health|tuition|music|media|art|software|catering|scouting)$/i;
const ODD: Record<string, string> = { man: 'men', woman: 'women', child: 'children', person: 'people', centre: 'centres', bus: 'buses', cafe: 'cafes', café: 'cafés' };

function pluralWord(w: string): string {
  const lower = w.toLowerCase();
  if (ODD[lower]) return w[0] + ODD[lower].slice(1);
  if (/[^aeiou]y$/i.test(w)) return w.slice(0, -1) + 'ies';
  if (/(ch|sh|ss|x|z)$/i.test(w)) return w + 'es';
  return w + 's';
}

/** "Estate agent", 38 -> "Estate agents"; any name, 1 -> unchanged. */
export function plural(name: string, count = 2): string {
  if (count === 1) return name;
  // "Place of worship" -> "Places of worship": the plural goes on the word before "of".
  const of = name.match(/^(.*?)(\s+of\s+.*)$/i);
  if (of) return plural(of[1]) + of[2];
  const words = name.split(' ');
  const last = words[words.length - 1];
  if (!last || KEEP.test(last)) return name;
  words[words.length - 1] = pluralWord(last);
  return words.join(' ');
}
