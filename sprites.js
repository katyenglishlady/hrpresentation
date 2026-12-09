// Пиксельные человечки и собачки. Всё рисуется из сеток символов.
(function () {
  const W = 12, H = 16;
  const OUTLINE = "#0b1d3f";
  const FIXED = { E: "#1b1b2f", C: "#f4a3a3", M: "#c0392b" };

  const BASE = [
    "............",
    "............",
    "...SSSSSS...",
    "...SSSSSS...",
    "...SESSES...",
    "...CSSSSC...",
    "...SSMMSS...",
    "....SSSS....",
    "..BBBBBBBB..",
    ".BBBBBBBBBB.",
    ".BBBBBBBBBB.",
    ".BBBBBBBBBB.",
    ".SBBBBBBBBS.",
    "...PPPPPP...",
    "...PP..PP...",
    "...FF..FF..."
  ];

  const PANTS = ["...PPPPPP...", "...PP..PP...", "...FF..FF..."];

  const BOY_OUTFITS = [
    { name: "Свитер с оленем", c: { B: "#d6303a", A: "#ffffff", P: "#2f5aa8", F: "#3b2a20" },
      g: ["..BBBBBBBB..", ".BBBBBBBBBB.", ".BABABABABB.", ".BBBBAABBBB.", ".SBBBBBBBBS.", ...PANTS] },
    { name: "Дед Мороз", c: { B: "#c8102e", W: "#ffffff", K: "#222222", G: "#f5c542", P: "#c8102e", F: "#222222" },
      g: ["..WBBBBBBW..", ".BBBBWWBBBB.", ".BBBBWWBBBB.", ".KKKKGGKKKK.", ".SWBBWWBBWS.", ...PANTS] },
    { name: "Костюм ёлки", c: { B: "#1f8a4c", R: "#e63946", G: "#f5c542", A: "#4cc9f0", P: "#6b3f22", F: "#222222" },
      g: ["..BBBBBBBB..", ".BBRBBBBGBB.", ".BBBBGBBBBB.", ".BABBBBRBBB.", ".SBBBGBBBBS.", ...PANTS] },
    { name: "Пижама", c: { B: "#3a6fd8", W: "#ffffff", P: "#3a6fd8", F: "#9ad1ff" },
      g: ["..BBBBBBBB..", ".BBWBBBBWBB.", ".BBBBBWBBBB.", ".BWBBBBBBWB.", ".SBBBWBBBBS.", "...PPPPPP...", "...PW..WP...", "...FF..FF..."] },
    { name: "Снеговик", c: { B: "#f4f8ff", K: "#222222", R: "#e85d04", P: "#f4f8ff", F: "#222222" },
      g: ["..RRRRRRRR..", ".BBBBRBBBBB.", ".BBBBKBBBBB.", ".BBBBBBBBBB.", ".SBBBKBBBBS.", ...PANTS] },
    { name: "Смокинг", c: { B: "#1d1d2b", W: "#ffffff", R: "#d62839", P: "#1d1d2b", F: "#000000" },
      g: ["..BBWRRWBB..", ".BBBBWWBBBB.", ".BBBBWWBBBB.", ".BBBBWWBBBB.", ".SBBBWWBBBS.", ...PANTS] }
  ];

  const GIRL_OUTFITS = [
    { name: "Снегурочка", c: { B: "#6ec6ff", W: "#ffffff", F: "#ffffff" },
      g: ["..WBBBBBBW..", ".BBBBWWBBBB.", ".BBBBWWBBBB.", ".BBBBWWBBBB.", ".SBBBWWBBBS.", "..BBBWWBBB..", "..WWWWWWWW..", "...FF..FF..."] },
    { name: "Свитер с оленем", c: { B: "#2a9d58", A: "#ffffff", P: "#1d3557", F: "#6b3f22" },
      g: ["..BBBBBBBB..", ".BBBBBBBBBB.", ".BABABABABB.", ".BBBBAABBBB.", ".SBBBBBBBBS.", "..PPPPPPPP..", "...SS..SS...", "...FF..FF..."] },
    { name: "Платье-ёлка", c: { B: "#1f8a4c", R: "#e63946", G: "#f5c542", F: "#c8102e" },
      g: ["..BBBBBBBB..", ".BBBGBBBBBB.", ".BBBBBBRBBB.", ".BRBBBBBBBB.", ".SBBBBGBBBS.", ".BBBRBBBGBB.", "BBBBBBBBBBBB", "...FF..FF..."] },
    { name: "Золотое платье", c: { B: "#f2c14e", A: "#fff3c4", F: "#8a5a00" },
      g: ["..BBBBBBBB..", ".BBABBBBABB.", ".BBBBABBBBB.", ".BABBBBBABB.", ".SBBBABBBBS.", "..BBBBBBAB..", ".BBBABBBBBB.", "...FF..FF..."] },
    { name: "Эльф", c: { B: "#2f9e44", R: "#d62839", G: "#f5c542", K: "#222222", F: "#2f9e44" },
      g: ["..RRRRRRRR..", ".BBBBBBBBBB.", ".BBBBGBBBBB.", ".KKKKGGKKKK.", ".SBBBBBBBBS.", "..BBBBBBBB..", "...RR..RR...", "...FF..FF..."] },
    { name: "Пижама с пингвином", c: { B: "#f7a1c4", K: "#222222", W: "#ffffff", R: "#f39c12", P: "#f7a1c4", F: "#ffffff" },
      g: ["..BBBBBBBB..", ".BBBBKKBBBB.", ".BBBKWWKBBB.", ".BBBKWWKBBB.", ".SBBBRRBBBS.", ...PANTS] }
  ];

  const BOY_HAIR = [
    { name: "Классика", g: ["............", "...HHHHHH...", "..HHHHHHHH..", "..H......H.."] },
    { name: "Ёжик", g: ["...H.H.H.H..", "..HHHHHHHH..", "..HHHHHHHH.."] },
    { name: "Кудри", g: ["..HH.HH.HH..", ".HHHHHHHHHH.", ".HHHHHHHHHH.", ".HH......HH.", ".H........H."] },
    { name: "Чёлка", g: ["............", "...HHHHHH...", "..HHHHHHHH..", "..HHHHH..H.."] },
    { name: "Колпак Санты", c: { T: "#d62839", W: "#ffffff" },
      g: ["....TTTTTW..", "...TTTTTTT..", "..WWWWWWWW..", "..H......H.."] },
    { name: "Ушанка", c: { K: "#6b4226", W: "#e9dcc9" },
      g: ["...KKKKKK...", "..KKKKKKKK..", "..WWWWWWWW..", ".WW......WW.", ".WW......WW.", ".WW......WW."] }
  ];

  const GIRL_HAIR = [
    { name: "Каре", g: ["............", "...HHHHHH...", "..HHHHHHHH..", "..HHHHHHHH..", "..H......H..", "..H......H..", "..H......H..", "..HH....HH.."] },
    { name: "Хвостики", g: ["............", "...HHHHHH...", "..HHHHHHHH..", "HHH......HHH", "HH........HH", "H..........H", "H..........H"] },
    { name: "Длинные", g: ["............", "...HHHHHH...", "..HHHHHHHH..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..HH....HH..", "..HH....HH..", "..HH....HH.."] },
    { name: "Пучок", g: ["....HHHH....", "...HHHHHH...", "..HHHHHHHH..", "..H......H..", "..H......H.."] },
    { name: "Кокошник", c: { T: "#5fb8ff", G: "#f5c542", W: "#ffffff" },
      g: ["...TTTTTT...", "..TTGTTGTT..", "..WWWWWWWW..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..H......H..", "..G......G.."] },
    { name: "Колпак эльфа", c: { T: "#2f9e44", W: "#ffffff", G: "#f5c542" },
      g: ["......TTTG..", "...TTTTTT...", "..WWWWWWWW..", "..H......H..", "..H......H..", "..H......H.."] }
  ];

  const HAIR_COLORS = ["#6b3f22", "#e8c46a", "#2b2b2b", "#c8572a", "#f29bc1"];
  const SKINS = ["#f6d2b3", "#e0ac83", "#9c6b4a"];

  function fix(row, w) { row = row || ""; return (row + ".".repeat(w)).slice(0, w); }

  function normLook(l) {
    l = l || {};
    const g = l.g === "m" ? "m" : "f";
    const clamp = (v, n) => { v = v | 0; return v < 0 ? 0 : v >= n ? n - 1 : v; };
    return { g, hair: clamp(l.hair, 6), outfit: clamp(l.outfit, 6), hc: clamp(l.hc, HAIR_COLORS.length), skin: clamp(l.skin, SKINS.length) };
  }

  function composeAvatar(look) {
    look = normLook(look);
    const outfit = (look.g === "m" ? BOY_OUTFITS : GIRL_OUTFITS)[look.outfit];
    const hair = (look.g === "m" ? BOY_HAIR : GIRL_HAIR)[look.hair];
    const skin = SKINS[look.skin], hc = HAIR_COLORS[look.hc];
    const cells = [];
    for (let y = 0; y < H; y++) {
      cells.push([]);
      const row = fix(BASE[y], W);
      for (let x = 0; x < W; x++) {
        const ch = row[x];
        let col = null;
        if (ch === "S") col = skin;
        else if (FIXED[ch]) col = FIXED[ch];
        else if (ch !== ".") col = outfit.c[ch] || null;
        cells[y].push(col);
      }
    }
    outfit.g.forEach((r, i) => {
      const y = 8 + i; r = fix(r, W);
      for (let x = 0; x < W; x++) {
        const ch = r[x];
        if (ch === ".") continue;
        if (ch === "_") cells[y][x] = null;
        else if (ch === "S") cells[y][x] = skin;
        else cells[y][x] = outfit.c[ch] || cells[y][x];
      }
    });
    hair.g.forEach((r, y) => {
      r = fix(r, W);
      for (let x = 0; x < W; x++) {
        const ch = r[x];
        if (ch === ".") continue;
        cells[y][x] = ch === "H" ? hc : (hair.c && hair.c[ch]) || hc;
      }
    });
    return cells;
  }

  function paint(canvas, cells, scale) {
    const h = cells.length, w = cells[0].length;
    canvas.width = (w + 2) * scale;
    canvas.height = (h + 2) * scale;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && !!cells[y][x];
    ctx.fillStyle = OUTLINE;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (filled(x, y)) continue;
      if (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1))
        ctx.fillRect((x + 1) * scale, (y + 1) * scale, scale, scale);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!cells[y][x]) continue;
      ctx.fillStyle = cells[y][x];
      ctx.fillRect((x + 1) * scale, (y + 1) * scale, scale, scale);
    }
    return canvas;
  }

  function drawAvatar(canvas, look, scale) {
    return paint(canvas, composeAvatar(look), scale || 4);
  }

  // ---------- Собачки ----------
  const DOG = [
    "..............", "..............", "..............",
    ".EE........EE.", "EEEE......EEEE", "EEFFFFFFFFFFEE", ".EFFFFFFFFFFE.",
    "..FFKFFFFKFF..", "..FFFFFFFFFF..", "..FFFWNNWFFF..", "...FFWWWWFF...",
    "....FFTTFF....", "...FFFFFFFF...", "..FFFFWWFFFF..", "..FFFFWWFFFF..",
    "..FF.FFFF.FF..", "..WW.WWWW.WW.."
  ];
  const DOG_ACC = {
    santa: { c: { R: "#d62839", W: "#ffffff" }, rows: { 0: "........RRW...", 1: ".....RRRRR....", 2: "....RRRRRRR...", 3: "...WWWWWWWWW.." } },
    antlers: { c: { A: "#8b5a2b", R: "#e63946", W: "#ffffff" }, rows: { 0: ".A.A......A.A.", 1: ".AAA......AAA.", 2: "..A........A..", 12: "...RRRRRRRR...", 13: "..FFFFWWRRFF.." } },
    elf: { c: { G: "#2f9e44", Y: "#f5c542", W: "#ffffff" }, rows: { 0: "..........GY..", 1: ".....GGGGGG...", 2: "....GGGGGGG...", 3: "...WWWWWWWWW.." } }
  };
  const DOGS = [
    { c: { F: "#f0a35e", E: "#c9742f", W: "#ffffff" }, acc: "santa" },
    { c: { F: "#eef3fa", E: "#7d8ea8", W: "#ffffff" }, acc: "antlers" },
    { c: { F: "#e3c29b", E: "#3b2a20", W: "#6b4b36" }, acc: "elf" }
  ];
  function drawDog(canvas, variant, scale) {
    const d = DOGS[((variant | 0) % DOGS.length + DOGS.length) % DOGS.length];
    const acc = DOG_ACC[d.acc];
    const base = { K: "#1b1b2f", N: "#1b1b2f", T: "#ff6b8b" };
    const cells = DOG.map((r, y) => {
      const row = fix(acc.rows[y] ? mergeRow(fix(r, 14), fix(acc.rows[y], 14)) : r, 14);
      return [...row].map((ch, x) => {
        if (ch === ".") return null;
        const accCh = acc.rows[y] ? fix(acc.rows[y], 14)[x] : ".";
        if (accCh !== "." && acc.c[accCh]) return acc.c[accCh];
        return d.c[ch] || base[ch] || null;
      });
    });
    return paint(canvas, cells, scale || 6);
  }
  function mergeRow(a, b) { let o = ""; for (let i = 0; i < a.length; i++) o += b[i] !== "." ? b[i] : a[i]; return o; }

  window.FUNHR_SPRITES = {
    BOY_OUTFITS, GIRL_OUTFITS, BOY_HAIR, GIRL_HAIR, HAIR_COLORS, SKINS,
    normLook, drawAvatar, drawDog,
    lookKey: (l) => { l = normLook(l); return [l.g, l.hair, l.outfit, l.hc, l.skin].join("") }
  };
})();
