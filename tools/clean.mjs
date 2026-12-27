// The sources name sectors in many ways. This puts their own labels into a short list, and never guesses from a company's name.
const CODES = { A: 'Food and farming', B: 'Energy, water and mining', C: 'Manufacturing', D: 'Energy, water and mining', E: 'Energy, water and mining', F: 'Construction and property', G: 'Retail and wholesale', H: 'Transport', I: 'Travel, hotels and restaurants', J: 'Technology and telecoms', K: 'Finance and insurance', L: 'Construction and property', M: 'Business services', N: 'Business services', O: 'Government', P: 'Education', Q: 'Healthcare', R: 'Arts, games and media', S: 'Other services', T: 'Other services', U: 'Government' };
const WORDS = [
  [/multiple|unattributed/i, 'Several sectors'], [/health|clinic/i, 'Healthcare'], [/education|universit/i, 'Education'], [/government|public admin|public safety|judiciary|social security|regulator/i, 'Government'],
  [/crypto|financ|bank|insurance|fintech/i, 'Finance and insurance'], [/accommodation|restaurant|travel|tourism|hotel/i, 'Travel, hotels and restaurants'], [/gam(es?|ing|bling)|entertain|media|arts|streaming/i, 'Arts, games and media'],
  [/transport|aviation|logistic/i, 'Transport'], [/food|agricult|farm/i, 'Food and farming'], [/manufactur/i, 'Manufacturing'], [/retail|commerce|wholesale/i, 'Retail and wholesale'], [/utilit|energy|water|electric|mining|oil/i, 'Energy, water and mining'],
  [/construction|real estate|housing/i, 'Construction and property'], [/telecom|technolog|software|information|saas/i, 'Technology and telecoms'], [/legal|professional|administration\/support|business|employee|automotive inspection/i, 'Business services'], [/service|households/i, 'Other services']
];
export function sectorGroup(text) {
  const parts = (text ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!parts.length || /^unknown$/i.test(parts[0])) return undefined;
  const found = new Set(parts.filter((p) => !/^other$/i.test(p)).map((p) => { const code = p.match(/^([A-U]) (?:-|\()/); return code ? CODES[code[1]] : WORDS.find(([r]) => r.test(p))?.[1] ?? 'Other'; }));
  return found.size > 1 ? 'Several sectors' : [...found][0] ?? 'Other';
}
// The first 78 entries name their country in words instead of a code.
const names = new Intl.DisplayNames('en', { type: 'region' }), codes = new Map();
for (let i = 65; i < 91; i++) for (let j = 65; j < 91; j++) { const code = String.fromCharCode(i, j); let n; try { n = names.of(code); } catch { continue; } if (n && n !== code && !codes.has(n)) codes.set(n, code); }
codes.set('Germany', 'DE'); codes.set('Hong Kong', 'HK'); codes.set('Turkey', 'TR'); codes.set('Cabo Verde', 'CV');
export function countryCode(a) { return a.country_code || codes.get(a.place.split(',').at(-1).replace(/^\s*across /, '').trim()); }
export const cleanPlace = (place) => place.replace(/\s*\(.*\)\s*$/, '');
