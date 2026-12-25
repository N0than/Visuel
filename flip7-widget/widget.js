// Scores Flip 7. On saisit joueur après joueur ; tout (manche, totaux, vainqueur) se déduit de la liste des scores.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const NIGHT = "#111827", KEY = "#334155", WHITE = "#FFFFFF", GRAY = "#A9B6C8", YELLOW = "#FACC15", PINK = "#FB7185", GREEN = "#4ADE80", BUST = "#7F1D1D", GOLD = "#403718";
const GOAL = 200, BONUS = ["+2", "+4", "+6", "+8", "+10", "×2"];
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

// Règles du jeu
const namesOf = ctx => { const l = String(settingsOf(ctx).name ?? "").split(/[,;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 8); while (l.length < 2) l.push("Joueur " + (l.length + 1)); return l; };
const logOf = (ctx, names = namesOf(ctx)) => ctx.state.logs[names.length] ?? [];   // une partie par nombre de joueurs
const handScore = (cards, bonus) => cards.reduce((a, b) => a + b, 0) * (bonus.includes("×2") ? 2 : 1) + bonus.filter(b => b !== "×2").reduce((a, b) => a + Number(b), 0) + (cards.length === 7 ? 15 : 0);
const entryOf = s => s.typed !== "" ? Number(s.typed) : s.cards.length || s.bonus.length ? handScore(s.cards, s.bonus) : null;   // null : rien de saisi
const game = ctx => {
  const names = namesOf(ctx), log = logOf(ctx, names), n = names.length, full = log.length - log.length % n, totals = names.map((_, i) => log.reduce((t, v, k) => t + (k < full && k % n === i ? v : 0), 0));   // seules les manches complètes comptent
  const best = Math.max(...totals), done = log.length > 0 && log.length % n === 0 && best >= GOAL;
  const ranks = names.map((name, i) => ({ name, i, total: totals[i], place: 1 + totals.filter(x => x > totals[i]).length })).sort((a, b) => b.total - a.total || a.i - b.i);
  return { names, log, n, totals, best, done, ranks, turn: log.length % n, round: Math.floor(log.length / n) + 1, winners: ranks.filter(r => r.place === 1).map(r => r.name) };
};
const clear = s => { s.typed = ""; s.cards = []; s.bonus = []; };
const count = (n, one, many = one + "s") => n + " " + (+n < 2 ? one : many);   // en français, 0 est au singulier
const flip = (list, x) => list.includes(x) ? list.filter(y => y !== x) : [...list, x];

// Éléments
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: WHITE, lineLimit: 1, ...o });
const key = (label, action, args, w, h, o = {}) => Button({ action, args, hidden: o.hidden }, ZStack({ width: w, height: h, background: o.fill ?? KEY, cornerRadius: 9 },
  o.icon ? Icon(o.icon, { font: 17, weight: "semibold", color: WHITE, label }) : t(label, o.font ?? 15, "semibold", { color: o.ink ?? WHITE })));
const pick = (label, action, args, on, w, h, hidden) => Button({ action, args, hidden, label: (action === "card" ? "Carte " : "Bonus ") + label + (on ? ", choisie" : ", non choisie") }, ZStack({ width: w, height: h, background: on ? YELLOW : KEY, cornerRadius: 9 }, t(label, 15, on ? "bold" : "semibold", { color: on ? NIGHT : WHITE })));
const back = (ctx, g, w, h) => { const has = entryOf(ctx.state) !== null; return key(has ? "Effacer la saisie" : "Revenir au joueur précédent", "back", {}, w, h, { icon: has ? "x" : "arrow-bend-up-left", hidden: !has && !g.log.length }); };
// Rien de saisi : Bust, qui vaut 0. Sinon la touche valide le score. Un champ vide ne devient donc jamais un zéro par erreur.
const submit = (ctx, g, w, h, yes, font = 15) => { const has = entryOf(ctx.state) !== null; return key(has ? yes : "Bust", "submit", { at: g.log.length }, w, h, { fill: has ? YELLOW : BUST, ink: has ? NIGHT : WHITE, font }); };
const value = (ctx, font, o = {}) => { const v = entryOf(ctx.state); return t(v ?? "–", font, "bold", { color: v === null ? GRAY : YELLOW, contentTransition: "numericText", accentable: true, ...o }); };
const winWord = g => g.winners.length > 1 ? "Ex æquo !" : "Victoire !";
const brief = x => x.length <= 8 ? x : x.split(" ")[0].length <= 8 ? x.split(" ")[0] : x.slice(0, 7) + ".";   // un prénom long, en taille moyenne
const again = (label, w, h) => key(label, "newGame", {}, w, h, { fill: YELLOW, ink: NIGHT });

const ranking = (g, h, extra, title = "Classement") => {
  const row = r => HStack({ spacing: 8, height: h, maxWidth: "infinity" },
    r.place === 1 && r.total ? Icon("crown", { font: 17, style: "fill", color: YELLOW, width: 20, label: "Premier" }) : t(r.place, 15, "regular", { color: GRAY, width: 20 }),
    VStack({ spacing: 4, maxWidth: "infinity" }, HStack({ spacing: 8 }, t(r.name, 15, "semibold", LEFT), t(r.total, 15, "bold", { color: YELLOW, fixedSize: true, monospacedDigit: true, contentTransition: "numericText" })), Progress({ value: Math.min(r.total, GOAL), total: GOAL, style: "linear", tint: YELLOW })));
  const list = List({ id: "ranks", spacing: 0 }, Header({ spacing: 0, height: 32, padding: { trailing: extra ? 36 : 0 } }, t(title, 17, "semibold", { minScale: 0.77, ...LEFT })), g.ranks.map(row));
  return extra ? ZStack({ align: "topTrailing", ...FULL }, list, extra) : list;
};
const corner = (icon, label, action) => Button({ action }, Icon(icon, { label, font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing" }));

// La feuille de scores : une ligne par manche, les plus récentes
const sheet = (g, w, rows) => {
  const cw = (w - 28) / g.n, first = Math.max(0, Math.ceil(g.log.length / g.n) - rows);
  const line = (head, cells, o = {}) => HStack({ spacing: 0, height: 22 }, t(head, 13, "regular", { color: GRAY, width: 28, frameAlign: "leading" }), cells.map(c => t(c, 13, "regular", { width: cw, frameAlign: "trailing", monospacedDigit: true, ...o })));
  return VStack({ spacing: 0, align: "leading", height: 28 + 22 * (rows + 1) }, t("Manches", 15, "semibold", { height: 28 }),
    line("", g.names.map(x => { const k = Math.max(2, Math.floor(cw / 8.6)); return x.length > k ? (/ \d+$/.test(x) ? x[0] + x.match(/\d+$/)[0] : x.slice(0, k)) : x; }), { color: GRAY }),
    Array.from({ length: rows }, (_, i) => line(first + i + 1, g.names.map((_, p) => g.log[(first + i) * g.n + p] ?? "·"))));
};

// Tour en cours, grande taille : joueur, score, touche principale, puis les cartes
const turn = (ctx, g, w) => {
  const s = ctx.state, seven = s.cards.length === 7, cw = (w + 8 - 48) / 7, bw = (w + 8 - 40) / 6, h = 34;
  const card = c => pick(c, "card", { c }, s.cards.includes(c), cw, h, seven && !s.cards.includes(c));
  return VStack({ spacing: 0, height: 174 },
    HStack({ spacing: 12, height: 44, margin: { trailing: -4 } }, VStack({ align: "leading", spacing: 6, ...LEFT }, t(g.names[g.turn], 17, "semibold", LEFT), seven ? t("Flip 7 ! +15", 15, "semibold", { color: GREEN }) : t("Manche " + g.round, 15, "regular", { color: GRAY })),
      value(ctx, 28, { fixedSize: true }), submit(ctx, g, 84, 40, "Valider")),
    VStack({ spacing: 8, margin: { horizontal: -4 }, padding: { top: 12 } },
      HStack({ spacing: 8 }, [0, 1, 2, 3, 4, 5, 6].map(card)),
      HStack({ spacing: 8 }, [7, 8, 9, 10, 11, 12].map(card), back(ctx, g, cw, h)),
      HStack({ spacing: 8 }, BONUS.map(b => pick(b, "bonus", { b }, s.bonus.includes(b), bw, h)))));
};
const victory = (ctx, g, w) => { const cw = (w + 8 - 48) / 7; return VStack({ spacing: 8, height: 132, margin: { horizontal: -4 } },   // « Revenir » garde la place qu'il a pendant le jeu
  HStack({ spacing: 12, height: 94, maxWidth: "infinity", padding: { horizontal: 16 }, background: GOLD, cornerRadius: 16, margin: { top: -4 } }, Icon("trophy", { font: 40, style: "duotone", color: YELLOW, fill: PINK, label: "Coupe" }),
    VStack({ align: "leading", spacing: 6, ...LEFT }, t(winWord(g), 15), t(g.winners.join(" et "), 20, "bold", { minScale: 0.65, ...LEFT })),
    t(g.best, 34, "bold", { color: YELLOW, fixedSize: true, accentable: true })),
  HStack({ spacing: 8 }, again("Nouvelle partie", w - cw, 34), back(ctx, g, cw, 34))); };

widget = {
  layout: 2,
  settings: { name: { title: "Nom", type: "text", default: "Joueur 1, Joueur 2, Joueur 3" } },   // les prénoms, séparés par des virgules
  initialState: { logs: {}, backup: {}, typed: "", cards: [], bonus: [] },
  actions: {
    digit(ctx, { d }) { const s = ctx.state, next = String(Number(s.typed + d)); if (next.length > 3) return; clear(s); s.typed = next; },
    add(ctx, { by }) { const s = ctx.state, next = (entryOf(s) ?? 0) + by; if (next > 999) return; clear(s); s.typed = String(next); },
    card(ctx, { c }) { const s = ctx.state; s.typed = ""; if (s.cards.includes(c) || s.cards.length < 7) s.cards = flip(s.cards, c); },
    bonus(ctx, { b }) { const s = ctx.state; s.typed = ""; s.bonus = flip(s.bonus, b); },
    submit(ctx, { at }) { const g = game(ctx), s = ctx.state; if (g.done || at !== g.log.length) return;   // un double appui ne compte qu'une fois
      s.logs = { ...s.logs, [g.n]: [...g.log, entryOf(s) ?? 0] }; clear(s); },
    back(ctx) { const g = game(ctx), s = ctx.state; if (entryOf(s) !== null) return clear(s);
      s.logs = { ...s.logs, [g.n]: g.log.slice(0, -1) }; },
    newGame(ctx) { const g = game(ctx), s = ctx.state; if (!g.log.length) return;
      s.backup = { ...s.backup, [g.n]: g.log }; s.logs = { ...s.logs, [g.n]: [] }; clear(s); },
    restore(ctx) { const g = game(ctx), s = ctx.state; if (g.log.length || !s.backup[g.n]) return;
      s.logs = { ...s.logs, [g.n]: s.backup[g.n] }; s.backup = { ...s.backup, [g.n]: null }; clear(s); },
  },
  leftOut: { small: ["digit", "card", "bonus", "restore"], medium: ["add", "card", "bonus", "restore"], large: ["digit", "add"], extraLarge: ["digit", "add"] },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const W = ctx.width - 40, f = ctx.family, g = game(ctx), s = ctx.state;
    const root = { containerBackground: { linear: [NIGHT, NIGHT] }, tint: YELLOW, color: WHITE, padding: 4, ...FULL };
    if (f === "small") {
      const w = (W + 8 - 8) / 2, h = 32;
      if (g.done) return VStack({ ...root, padding: { horizontal: 4, top: 4 }, align: "leading", spacing: 0 }, t(winWord(g), 15, "regular", { color: GRAY }), t(g.winners.join(" et "), 17, "semibold", { minScale: 0.77, ...LEFT }), t(g.best, 34, "bold", { color: YELLOW, accentable: true }), Spacer({ minLength: 0 }),
        HStack({ spacing: 8, margin: { horizontal: -4 } }, back(ctx, g, 40, h), key("Rejouer", "newGame", {}, W - 40, h, { fill: YELLOW, ink: NIGHT, font: 13 })));
      return VStack({ ...root, padding: { horizontal: 4, top: 4 }, spacing: 0 },
        t(g.names[g.turn], 15, "semibold", { minScale: 0.87, height: 18, ...LEFT }), HStack({ spacing: 8, height: 24 }, value(ctx, 20, LEFT), t(count(g.totals[g.turn], "pt"), 15, "regular", { color: GRAY, fixedSize: true })), Spacer({ minLength: 0 }),
        VStack({ spacing: 8, margin: { horizontal: -4 } }, HStack({ spacing: 8 }, key("+10", "add", { by: 10 }, w, h), key("+1", "add", { by: 1 }, w, h)), HStack({ spacing: 8 }, back(ctx, g, 40, h), submit(ctx, g, W - 40, h, "OK"))));
    }
    if (f === "medium") {
      const L = 118, k = (W + 4 - L - 12 - 24) / 4, h = 38, d = x => key(x, "digit", { d: x }, k, h, { font: 17 });
      if (g.done) return HStack({ ...root, padding: { leading: 4 }, spacing: 16 }, VStack({ ...FULL, padding: { vertical: 4 } }, ranking(g, 45, null, "Scores")), VStack({ align: "leading", spacing: 0, width: 134, maxHeight: "infinity" },
        HStack({ spacing: 0, height: 38 }, t(winWord(g), 15, "regular", { color: GRAY, ...LEFT }), back(ctx, g, k, h)), Spacer({ minLength: 0 }), Icon("trophy", { font: 34, style: "duotone", color: YELLOW, fill: PINK, label: "Coupe", maxWidth: "infinity" }), Spacer({ minLength: 0 }), again("Rejouer", 134, h)));
      const small = r => HStack({ spacing: 4, height: 17 }, t(r.place + ". " + brief(r.name), 13, "regular", { color: GRAY, ...LEFT }), t(r.total, 13, "semibold", { fixedSize: true }));
      return HStack({ ...root, padding: { leading: 4 }, spacing: 12 }, VStack({ align: "leading", spacing: 0, width: L, height: 122 }, t("Manche " + g.round, 15, "regular", { color: GRAY }), t(g.names[g.turn], 17, "semibold", LEFT), value(ctx, 28), Spacer({ minLength: 0 }), VStack({ spacing: 4 }, g.ranks.slice(0, 2).map(small))),
        VStack({ spacing: 8 }, HStack({ spacing: 8 }, d(1), d(2), d(3), back(ctx, g, k, h)), HStack({ spacing: 8 }, d(4), d(5), d(6), d(0)), HStack({ spacing: 8 }, d(7), d(8), d(9), submit(ctx, g, k, h, "OK", 13))));
    }
    const xl = f === "extraLarge", wide = f === "extraWide", w = wide ? (W - 32) / 2 : W, top = g.done ? 132 : 174, room = (ctx.height - 40) - top - 8 - (xl ? 172 : 0) - 32;
    const shown = Math.min(g.n, Math.max(1, Math.floor(room / 34)));
    const extra = g.log.length ? (g.done ? null : corner("arrow-counter-clockwise", "Nouvelle partie", "newGame")) : s.backup[g.n] ? corner("arrow-bend-up-left", "Reprendre la partie effacée", "restore") : null;
    const main = VStack({ spacing: 8, ...(wide ? { width: w, maxHeight: "infinity" } : FULL) }, g.done ? victory(ctx, g, w) : turn(ctx, g, w), ranking(g, room / shown, extra), xl ? sheet(g, w, 5) : null);
    if (wide) return HStack({ ...root, align: "top", spacing: 32 }, main, sheet(g, w, 12));
    return ZStack(root, main);
  },
};
