// 口音展开（和 dialect-system/accent.py 的 expand_syllable 保持一致）
// 数据来自 data/accent-data.json（由 tools/build_data.py 从 syllable_map.tsv 的 legal=1 行导出）。
// 规则：精确匹配排第一；每走一条规则惩罚 +1（同一候选取最小惩罚）；每个音节最多 8 个变体。
// 本文件不依赖 DOM，浏览器和 node 都能直接 import。

// 规则 id → 颜色（3D 场景和页面上的规则标签共用）
export const RULE_COLORS = {
  zhejiang_nasal: "#22b8cf", hunan_nl: "#ff922b", hunan_hf: "#f06595", retroflex: "#845ef7",
  sichuan_en_eng: "#ff6b6b", in_ing: "#fcc419", nl_full: "#94d82d",
};
export const MODE_ORDER = ["zhejiang", "hunan", "sichuan", "guangdong"];

export function buildAdjacency(mode) {
  const adj = new Map();
  for (const [typed, cand, rule] of mode.edges) {
    if (!adj.has(typed)) adj.set(typed, []);
    adj.get(typed).push([cand, rule]);
  }
  return adj;
}

export function expandSyllable(syllable, mode, adj = mode._adj || (mode._adj = buildAdjacency(mode))) {
  const raw = String(syllable).trim().toLowerCase();
  if (!raw) return [];
  const lambda = mode.penalty_per_rule;
  const best = new Map([[raw, { pinyin: raw, penalty: 0, rules: [] }]]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const v of [...best.values()]) {
      for (const [cand, rule] of adj.get(v.pinyin) || []) {
        const old = best.get(cand);
        const pen = v.penalty + lambda;
        if (!old || pen < old.penalty) {
          best.set(cand, { pinyin: cand, penalty: pen, rules: [...v.rules, rule] });
          changed = true;
        }
      }
    }
  }
  const list = [...best.values()].sort((a, b) =>
    a.penalty - b.penalty ||
    (a.pinyin === raw ? 0 : 1) - (b.pinyin === raw ? 0 : 1) ||
    (a.pinyin < b.pinyin ? -1 : a.pinyin > b.pinyin ? 1 : 0));
  return list.slice(0, mode.max_variants);
}

export function splitInput(text) {
  return String(text).toLowerCase().replace(/[^a-züv\s']/g, " ").split(/[\s']+/).filter(Boolean);
}

// 候选词：只在测试词表（lexicon）里找。typed 的每个音节展开成变体，词的标准拼音每个音节都落在变体里就算命中。
// mode 为 null 表示标准（口音关闭），只有精确匹配。
export function matchWords(syllables, mode, lexicon) {
  const n = syllables.length;
  if (!n) return [];
  const variantMaps = syllables.map(s => {
    const m = new Map();
    const vs = mode ? expandSyllable(s, mode) : [{ pinyin: s.toLowerCase(), penalty: 0, rules: [] }];
    for (const v of vs) m.set(v.pinyin, v);
    return m;
  });
  const out = [];
  for (const e of lexicon) {
    if (mode && !e.m.includes(mode.id)) continue;
    const ps = e.p.split(" ");
    if (ps.length !== n) continue;
    let total = 0; const rules = []; let ok = true;
    for (let i = 0; i < n; i++) {
      const v = variantMaps[i].get(ps[i]);
      if (!v) { ok = false; break; }
      total += v.penalty; rules.push(...v.rules);
    }
    if (ok) out.push({ word: e.w, pinyin: e.p, freq: e.f, penalty: total, rules, exact: total === 0 });
  }
  out.sort((a, b) => a.penalty - b.penalty || b.freq - a.freq || (a.word < b.word ? -1 : 1));
  return out;
}

// 实时对比：同一段拼音，左边「普通模式」（不开口音，只有原样命中），右边「当前口音模式」（展开变体后的候选）。
// mode 为 null 时右边为空。top = 口音模式下排第一的候选（可能是原样命中）；
// fuzzy = 排第一的「纠错候选」（需要走规则的），corrected 表示有这样的候选；
// triggered = fuzzy 走过的规则；ruleCounts = 所有纠错候选各规则出现的候选数。
export function compare(text, mode, lexicon) {
  const syllables = splitInput(text);
  const empty = { syllables, normal: [], accent: [], top: null, fuzzy: null, corrected: false, triggered: [], ruleCounts: {}, perSyllable: [] };
  if (!syllables.length) return empty;
  const normal = matchWords(syllables, null, lexicon).filter(h => h.exact);
  const accent = mode ? matchWords(syllables, mode, lexicon) : [];
  const top = accent[0] || null;
  const fuzzy = accent.find(h => !h.exact) || null;
  const corrected = !!fuzzy;
  const triggered = fuzzy ? [...new Set(fuzzy.rules)] : [];
  const ruleCounts = {};
  for (const h of accent) if (!h.exact) for (const r of new Set(h.rules)) ruleCounts[r] = (ruleCounts[r] || 0) + 1;
  const perSyllable = syllables.map(s => ({
    syllable: s,
    variants: mode ? expandSyllable(s, mode) : [{ pinyin: s, penalty: 0, rules: [] }],
  }));
  return { syllables, normal, accent, top, fuzzy, corrected, triggered, ruleCounts, perSyllable };
}
