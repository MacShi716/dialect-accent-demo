import { compare, expandSyllable, RULE_COLORS, MODE_ORDER } from "./accent.js";
import { initScene } from "./scene.js";

const state = { mode: "none", data: null, scene: null, ruleLabel: {}, lastSig: "" };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAX_SHOWN = 10;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function ruleTag(id) {
  const t = el("span", "rtag", state.ruleLabel[id] || id);
  t.style.setProperty("--rc", RULE_COLORS[id] || "#888");
  t.dataset.rule = id;
  return t;
}
const ruleNames = rules => [...new Set(rules)].map(r => state.ruleLabel[r] || r).join("＋");

async function boot() {
  const res = await fetch("data/accent-data.json");
  state.data = await res.json();
  for (const [id, m] of Object.entries(state.data.modes)) {
    m.id = id;
    for (const r of m.rules) state.ruleLabel[r.id] = r.label;
  }
  $$("[data-mode]").forEach(b => b.addEventListener("click", () => {
    const toggleOff = state.mode === b.dataset.mode && b.classList.contains("mode-btn");
    setMode(toggleOff ? "none" : b.dataset.mode);
  }));
  $("#pinyin").addEventListener("input", () => render(true));
  renderFacts();
  renderSentences();
  setMode("none");
  try {
    state.scene = await initScene($("#scene"), state.data, { onPickMode: m => setMode(m) });
    state.scene.setMode(state.mode);
    render(false);
  } catch (err) {
    console.warn("3D 场景没能启动：", err && err.message);
    $("#hero").appendChild(el("div", "fallback", "这台设备没能启动 3D 场景，下面的对比纠错照常可用。"));
  }
  document.documentElement.dataset.ready = "1";
}

function setMode(mode) {
  state.mode = mode;
  document.body.className = "mode-" + mode;
  $$("[data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === mode));
  const m = state.data.modes[mode];
  const desc = $("#mode-desc");
  desc.replaceChildren();
  if (m) {
    desc.appendChild(el("span", null, m.name + "：" + m.description + "。每条规则惩罚 " + m.penalty_per_rule + "，每个音节最多 " + m.max_variants + " 个变体。"));
  } else {
    desc.appendChild(el("span", null, "关闭口音：不做任何变换，音节只按原样匹配。选一个口音模式，右边会出现纠错结果。"));
  }
  renderExamples();
  if (state.scene) state.scene.setMode(mode);
  render(false);
}

function setTyped(text, mode) {
  if (mode && mode !== state.mode) setMode(mode);
  $("#pinyin").value = text;
  render(true);
}

function renderExamples() {
  const box = $("#examples");
  box.replaceChildren();
  if (state.mode === "none") {
    box.appendChild(el("span", "note", "示例（点一下会切到对应口音模式）："));
    for (const id of MODE_ORDER) {
      const p = state.data.presets[id][0];
      const b = el("button", null, state.data.modes[id].name.replace("人模式", "") + "：" + p.typed);
      b.type = "button"; b.dataset.preset = p.typed;
      b.addEventListener("click", () => setTyped(p.typed, id));
      box.appendChild(b);
    }
    return;
  }
  for (const p of state.data.presets[state.mode]) {
    const b = el("button", null, p.word ? p.typed + " → " + p.word : p.typed + "（边界）");
    b.type = "button"; b.dataset.preset = p.typed;
    if (p.note) b.title = p.note;
    b.addEventListener("click", () => setTyped(p.typed));
    box.appendChild(b);
  }
}

function candItem(h, withRules) {
  const li = el("li");
  li.appendChild(el("span", "w", h.word));
  li.appendChild(el("span", "p", h.pinyin));
  if (withRules) {
    if (h.exact) li.appendChild(el("span", "tag", "原样命中"));
    else {
      const wrap = el("span", "tag fuzzy", "+" + h.penalty + " ");
      for (const r of new Set(h.rules)) wrap.appendChild(ruleTag(r));
      li.appendChild(wrap);
    }
  } else li.appendChild(el("span", "tag", "原样命中"));
  return li;
}

function presetNote(text) {
  const syl = text.trim().toLowerCase().split(/\s+/).join(" ");
  const p = state.data.presets[state.mode] && state.data.presets[state.mode].find(x => x.typed === syl && x.note);
  return p ? p.note : "";
}

function render(fromInput) {
  const mode = state.data.modes[state.mode] || null;
  const text = $("#pinyin").value;
  const r = compare(text, mode, state.data.lexicon);
  const legal = new Set(state.data.legal_syllables);

  // 左：普通模式
  const nb = $("#cmp-normal");
  nb.replaceChildren();
  nb.appendChild(el("h3", null, "普通模式（未开纠错）"));
  nb.appendChild(el("p", "cmp-sub", "音节只按原样匹配"));
  // 右：口音模式
  const ab = $("#cmp-accent");
  ab.replaceChildren();
  ab.appendChild(el("h3", null, mode ? mode.name + "（纠错后）" : "口音模式（纠错后）"));
  ab.appendChild(el("p", "cmp-sub", mode ? "音节按规则展开，再对词表" : "还没选口音模式"));

  const trig = $("#triggered");
  trig.replaceChildren();
  const vbox = $("#variants");
  vbox.replaceChildren();
  const note = $("#cand-note");

  if (!r.syllables.length) {
    nb.appendChild(el("p", "empty", "还没有输入。"));
    ab.appendChild(el("p", "empty", mode ? "还没有输入。" : "选一个口音模式，再输入拼音。"));
    vbox.appendChild(el("p", "empty", "还没有输入。"));
    note.textContent = "";
    if (state.scene) state.scene.setResult(null);
    state.lastSig = "";
    return;
  }

  // 普通模式列表
  const bad = r.syllables.filter(s => !legal.has(s));
  if (bad.length) nb.appendChild(el("p", "warn", "不是合法音节：" + bad.join("、")));
  if (r.normal.length) {
    const ul = el("ul", "cands");
    r.normal.slice(0, MAX_SHOWN).forEach(h => ul.appendChild(candItem(h, false)));
    nb.appendChild(ul);
  } else {
    nb.appendChild(el("p", "miss", "没有对上的词"));
  }

  // 口音模式列表
  if (!mode) {
    ab.appendChild(el("p", "empty", "先在上面选一个口音模式，这里会显示纠错后的候选和触发的规则。"));
  } else {
    if (r.corrected) {
      const best = el("div", "best");
      best.appendChild(el("span", "best-k", "纠错候选"));
      best.appendChild(el("span", "best-w", r.fuzzy.word));
      best.appendChild(el("span", "best-p", r.syllables.join(" ") + " → " + r.fuzzy.pinyin));
      ab.appendChild(best);
    }
    if (r.accent.length) {
      const ul = el("ul", "cands");
      r.accent.slice(0, MAX_SHOWN).forEach(h => ul.appendChild(candItem(h, true)));
      ab.appendChild(ul);
    } else {
      ab.appendChild(el("p", "miss", "测试词表里没有对上的词"));
    }
    const pn = presetNote(text);
    if (pn) ab.appendChild(el("p", "pnote", pn));
  }

  // 触发规则
  if (mode) {
    if (r.triggered.length) {
      trig.appendChild(el("b", null, "触发的规则："));
      for (const id of r.triggered) {
        const info = mode.rules.find(x => x.id === id);
        const t = ruleTag(id);
        trig.appendChild(t);
        if (info) trig.appendChild(el("span", "rdesc", info.desc));
      }
    } else if (r.accent.length) {
      trig.appendChild(el("span", "rdesc", "候选都是原样命中，没有触发口音规则。"));
    } else {
      trig.appendChild(el("span", "rdesc", "没有候选，所以没有触发规则。"));
    }
  }

  // 音节变体
  r.perSyllable.forEach((ps, i) => {
    const col = el("div", "vcol");
    col.appendChild(el("div", "vhead", "第 " + (i + 1) + " 个音节"));
    ps.variants.forEach(v => {
      const c = el("div", "chip" + (v.penalty === 0 ? " exact" : ""));
      c.appendChild(el("span", null, v.pinyin));
      c.appendChild(el("small", null, v.penalty === 0 ? "原样" : "+" + v.penalty + " " + ruleNames(v.rules)));
      col.appendChild(c);
    });
    if (!legal.has(ps.syllable)) col.appendChild(el("div", "chip bad", "不是合法音节"));
    vbox.appendChild(col);
  });
  const n = mode ? state.data.lexicon.filter(e => e.m.includes(mode.id)).length : state.data.lexicon.length;
  note.textContent = "候选来自测试词表（" + n + " 条），不是完整输入法词库；没命中不代表现实里没有这个词。";

  if (state.scene) {
    const last = r.perSyllable[r.perSyllable.length - 1].variants;
    const shown = r.fuzzy || r.top;
    state.scene.setResult({ variants: last, word: shown ? shown.word : null, corrected: r.corrected, rules: r.triggered }, fromInput);
  }
}

function renderFacts() {
  const d = state.data;
  const rows = MODE_ORDER.map(id => d.modes[id]);
  const facts = [
    ["本地运行", "规则和词表都在这个页面里，输入的拼音不会发给任何服务器。"],
    ["默认关闭", "口音模式默认不开，用户自己打开才生效；上面的「关闭口音」就是默认状态。"],
    ["只出合法音节", "变体只用「换完还是普通话合法音节」的映射，共 " + d.legal_syllables.length + " 个合法音节作依据；所以 duan 不会变成 duang。"],
    ["四个模式的数据量", rows.map(m => m.name.replace("人模式", "") + " " + m.counts.map_rows_legal + " 条映射、" + m.counts.test_cases + " 条测试用例").join("；") + "。"],
    ["打分方式", "原样匹配排第一；每走一条规则惩罚 1；每个音节最多留 8 个变体；同一条规则被几个开关同时用到，只算一次。"],
    ["湖南 n/l 的边界", "n、l 只在 a、o、e、u 开头的韵母前互换：lai 能变 nai（牛赖→牛奶），liu 不会变 niu（流奶保持不变）。"],
  ];
  const box = $("#facts");
  box.replaceChildren();
  for (const [t, p] of facts) {
    const c = el("div", "card");
    c.appendChild(el("b", null, t));
    c.appendChild(el("span", null, p));
    box.appendChild(c);
  }
  const rb = $("#rule-cards");
  rb.replaceChildren();
  const imgs = { zhejiang: "assets/ai-water-town.jpg", hunan: "assets/ai-mountains.jpg" };
  for (const id of MODE_ORDER) {
    const m = d.modes[id];
    const c = el("div", "rcard rcard-" + id);
    if (imgs[id]) { c.style.backgroundImage = "url(" + imgs[id] + ")"; c.appendChild(el("span", "tag", "AI 概念图")); }
    c.appendChild(el("h3", null, m.name));
    c.appendChild(el("p", null, m.description));
    const rl = el("p", "rlist");
    for (const r of m.rules) { rl.appendChild(ruleTag(r.id)); }
    c.appendChild(rl);
    c.appendChild(el("p", null, "合法映射 " + m.counts.map_rows_legal + " 条（另有 " + (m.counts.map_rows - m.counts.map_rows_legal) + " 条换完不是合法音节，已排除）；测试词 " + m.counts.test_words + " 个。"));
    rb.appendChild(c);
  }
  $("#sources").textContent = "数据来源：合法音节表来自 pypinyin 0.55.0（MIT）；测试词与词频来自 jieba 0.42.1 词典（MIT）；规则本身 CC0。测试词表共 " + d.lexicon.length + " 条（词，拼音）组合。其他口音包没有放进这个页面。";
}

function renderSentences() {
  const box = $("#sentences");
  box.replaceChildren();
  for (const s of state.data.sentences) {
    const c = el("div", "sent");
    c.appendChild(el("span", "tag", state.data.modes[s.mode].name));
    c.appendChild(el("span", "sw", s.text));
    c.appendChild(el("span", "arrow", "→"));
    c.appendChild(el("span", "sw out", s.corrected));
    c.appendChild(el("span", "tag" + (s.corrected !== s.text ? " fuzzy" : ""), s.corrected !== s.text ? "已纠错" : "保持不变"));
    box.appendChild(c);
  }
}

boot();
