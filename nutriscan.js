// NutriScan kitchen: from the foods a mother has to the best easy dishes for her child, what to buy and why.
// Same ranking as backend/app/ai/kitchen.py (recipes_from_foods, rules only), using DATA.kitchen and DATA.recipes.
// kitchenResult(foodKeys, ageMonths) -> { detected, swaps, best, others, ageNote, priceNote }.
function kitchenResult(foodKeys, age, gaps) {
  const K = DATA.kitchen, F = K.kf, gp = gaps || [];
  const req = (K.akg.find(([lo, hi]) => lo <= age && age < hi) || K.akg[K.akg.length - 1])[2];
  const have = new Set(foodKeys.filter(k => F[k]));
  for (const k of [...have]) for (const x of (K.same[k] || [])) have.add(x);
  const price = k => (k in K.price ? K.price[k] : 1000);
  const share = r => {
    const tot = Object.fromEntries(K.nut.map(n => [n, 0]));
    for (const key of r.f) { const f = F[key]; if (!f || key === 'asi') continue; for (const n of K.nut) tot[n] += f.v[n] * f.p / 100; }
    const out = {}; for (const n of K.nut) if (req[n]) out[n] = 100 * tot[n] / req[n]; return out;
  };
  const nscore = sh => Object.keys(sh).reduce((a, n) => a + Math.min(sh[n], 60) / 60 * (K.w[n] + (gp.includes(n) ? 1 : 0)), 0);
  const detected = [...new Set(foodKeys)].filter(k => F[k]).map(k => ({ key: k, name: F[k].n }));
  const swaps = Object.keys(K.swaps).filter(k => have.has(k)).map(k => ({ key: k, text: K.swaps[k] }));
  const base = { detected, swaps, priceNote: K.note };
  if (age < 6) return { ...base, best: null, others: [], ageNote: 'Si kecil belum 6 bulan: cukup ASI saja, tanpa makanan atau minuman lain.' };
  const score = r => {
    const foods = new Set(r.f.filter(f => F[f] && f !== 'asi')), need = [...foods].filter(f => !have.has(f));
    return 2.5 * [...foods].filter(f => have.has(f)).length + nscore(share(r)) - 0.8 * need.length - need.reduce((a, k) => a + price(k), 0) / 3000 - r.m / 20;
  };
  const ok = r => r.a <= age && (age >= 6 || r.a <= 6);
  const ranked = DATA.recipes.filter(ok).map(r => ({ r, s: score(r) })).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.r);
  const card = r => {
    const foods = r.f.filter(f => F[f] && f !== 'asi'), sh = share(r);
    const need = foods.filter(k => !have.has(k)).map(k => ({ key: k, name: F[k].n, price: price(k), where: K.where[k] || K.dwhere }));
    return {
      r, have: foods.filter(k => have.has(k)).map(k => ({ key: k, name: F[k].n })), need,
      needCost: need.reduce((a, x) => a + x.price, 0), totalCost: foods.reduce((a, k) => a + price(k), 0),
      benefits: K.bord.filter(k => foods.includes(k) && K.ben[k]).slice(0, 3).map(k => K.ben[k]),
      highlights: Object.keys(sh).map((n, i) => ({ n, i })).sort((a, b) => (-sh[a.n] * K.w[a.n]) - (-sh[b.n] * K.w[b.n]) || a.i - b.i)
        .map(x => x.n).filter(n => sh[n] >= 25).slice(0, 3).map(n => K.hl[n]),
      pct: Object.fromEntries(Object.entries(sh).map(([n, v]) => [K.nl[n], Math.round(v)]))
    };
  };
  const cards = ranked.map(card);
  return { ...base, ageNote: null, best: cards[0] || null, others: cards.slice(1) };
}
if (typeof module !== 'undefined') module.exports = { kitchenResult };
