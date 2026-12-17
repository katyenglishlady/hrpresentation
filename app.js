(function () {
  "use strict";
  const CFG = window.FUNHR_CONFIG || {};
  const CONTENT = window.FUNHR_CONTENT;
  const SPR = window.FUNHR_SPRITES;
  const qs = new URLSearchParams(location.search);
  const IS_HOST = qs.has("host") && qs.get("host") === String(CFG.HOST_SECRET || "");
  const FORCE_DEMO = qs.has("demo");
  const DEMO = FORCE_DEMO || !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase;
  const PKEY = "funhr-player-v1";
  const MAX_PLAYERS = Math.max(1, parseInt(CFG.MAX_PLAYERS, 10) || 50); // больше — не пускаем
  const REACTIONS = [
    { kind: "clap", emoji: "👏", label: "Аплодисменты" },
    { kind: "like", emoji: "❤️", label: "Лайк" },
    { kind: "lol", emoji: "😂", label: "Ха-ха" },
    { kind: "yay", emoji: "🎄", label: "Ура!" }
  ];
  const EMOJI = Object.fromEntries(REACTIONS.map((r) => [r.kind, r.emoji]));

  const store = { players: {}, votes: {}, kv: {} };
  let T = null;

  // ---------- helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") { for (const sk in v) { if (sk.startsWith("--")) el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; } }
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.appendChild(typeof kid === "string" || typeof kid === "number" ? document.createTextNode(String(kid)) : kid);
    }
    return el;
  }
  const uid = () => "p-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const safeUrl = (u) => typeof u === "string" && (u.startsWith("https://") || u.startsWith("data:image/") || u.startsWith("blob:")) ? u : null;
  function toast(msg, ms = 2200) {
    let t = $(".toast");
    if (!t) { t = h("div", { class: "toast" }); document.body.append(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), ms);
  }
  function guestUrl() {
    const u = new URL(location.href);
    u.search = FORCE_DEMO ? "?demo" : "";
    u.hash = "";
    return u.toString();
  }
  function avatarCanvas(look, scale) {
    const c = document.createElement("canvas");
    c.className = "px";
    SPR.drawAvatar(c, look, scale);
    return c;
  }
  function dogCanvas(v, scale) {
    const c = document.createElement("canvas");
    c.className = "px";
    SPR.drawDog(c, v, scale);
    return c;
  }
  async function resizeImage(file, max = 1600) {
    if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const png = file.type === "image/png";
    return await new Promise((res) => c.toBlob(res, png ? "image/png" : "image/jpeg", 0.88));
  }
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

  const awardOf = (nom) => (nom && nom.award) || { name: nom ? nom.title : "HRэмми", icon: "★", metal: "gold" };
  function hl(t) { return String(t || "").split(/\*\*(.+?)\*\*/).map((x, i) => i % 2 ? h("span", { class: "hl", text: x }) : document.createTextNode(x)); }
  function medalEl(a, cls, noPlaque) {
    if (typeof a === "string") a = { name: a, icon: "★", metal: "gold" };
    const metal = ["gold", "silver", "crystal"].includes(a.metal) ? a.metal : "gold";
    return h("div", { class: "medal m-" + metal + " " + (cls || "") },
      h("div", { class: "ribbon" }, h("span", { class: "r1" }), h("span", { class: "r2" })),
      h("div", { class: "disc" }, h("span", { class: a.icon === "★" ? "star" : "ico", text: a.icon || "★" })),
      noPlaque ? null : h("div", { class: "plaque", text: a.name }));
  }
  let actx = null;
  function audio() {
    try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) { actx = null; }
    return actx;
  }
  function fanfare() {
    const a = audio(); if (!a) return;
    const master = a.createGain(); master.gain.value = 0.2; master.connect(a.destination);
    const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(master);
    const t0 = a.currentTime + 0.05;
    const notes = [[392, 0, .12], [392, .14, .12], [392, .28, .12], [523.25, .42, .5], [466.16, .96, .14], [523.25, 1.12, .14], [659.25, 1.28, .3], [783.99, 1.6, 1.1]];
    notes.forEach(([f, t, d]) => {
      [["sawtooth", 1, .5], ["square", .5, .25], ["triangle", 2, .2]].forEach(([type, mul, vol]) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = type; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0, t0 + t);
        g.gain.linearRampToValueAtTime(vol, t0 + t + .02);
        g.gain.setValueAtTime(vol, t0 + t + d * .7);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + t + d + .15);
        o.connect(g); g.connect(lp); o.start(t0 + t); o.stop(t0 + t + d + .2);
      });
    });
    const len = a.sampleRate * 1.2, buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const n = a.createBufferSource(), ng = a.createGain(), hp = a.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 5000; ng.gain.value = .35;
    n.buffer = buf; n.connect(hp); hp.connect(ng); ng.connect(master); n.start(t0 + 1.6);
  }
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => { if (IS_HOST) audio(); }, { passive: true }));

  const STAT_PAGES = (() => { const per = CONTENT.statsPerSlide || 7, out = []; for (let i = 0; i < CONTENT.stats.length; i += per) out.push(CONTENT.stats.slice(i, i + per)); return out; })();
  const statRev = (page, n) => { const r = store.kv["st:" + page]; return Array.from({ length: n }, (_, i) => !!(Array.isArray(r) && r[i])); };

  // ---------- диаграммы для статистики ----------
  const VCOL = ["#ffd166", "#4cc9f0", "#ff4d6d", "#80ed99"];
  function svgEl(tag, attrs) { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function vizEl(v) {
    const box = h("div", { class: "viz viz-" + v.type });
    if (v.type === "big") box.append(h("div", { class: "vbig", text: v.text }));
    else if (v.type === "icons") box.append(h("div", { class: "vicons" }, Array.from({ length: v.n || 1 }, (_, i) => h("span", { style: { "--d": i * 0.15 + "s" }, text: v.icon }))));
    else if (v.type === "stamp") box.append(h("div", { class: "vstamp", text: v.text }));
    else if (v.type === "pie") {
      const svg = svgEl("svg", { viewBox: "0 0 120 120", width: 150, height: 150, class: "vpie" });
      let acc = 0; const total = v.parts.reduce((a, p) => a + p[0], 0);
      v.parts.forEach((p, i) => {
        const frac = p[0] / total, c = 2 * Math.PI * 42;
        const seg = svgEl("circle", { cx: 60, cy: 60, r: 42, fill: "none", stroke: VCOL[i % VCOL.length], "stroke-width": 30,
          "stroke-dasharray": (frac * c) + " " + c, "stroke-dashoffset": (-acc * c), transform: "rotate(-90 60 60)" });
        seg.style.setProperty("--len", frac * c); acc += frac; svg.append(seg);
      });
      box.append(svg, h("div", { class: "vlegend" }, v.parts.map((p, i) => h("span", {}, h("i", { style: { background: VCOL[i % VCOL.length] } }), p[0] + "% " + p[1]))));
    } else if (v.type === "gauge") {
      const svg = svgEl("svg", { viewBox: "0 0 140 84", width: 200, height: 120, class: "vgauge" });
      const L = Math.PI * 56;
      svg.append(svgEl("path", { d: "M14 74 A56 56 0 0 1 126 74", fill: "none", class: "gtrack", "stroke-width": 16, "stroke-linecap": "round" }));
      const f = svgEl("path", { d: "M14 74 A56 56 0 0 1 126 74", fill: "none", stroke: v.color || (v.pct >= 100 ? "#80ed99" : "#ff4d6d"), "stroke-width": 16, "stroke-linecap": "round", "stroke-dasharray": L, "stroke-dashoffset": L, class: "gfill" });
      f.style.setProperty("--to", L * (1 - v.pct / 100)); f.style.setProperty("--L", L);
      const t = svgEl("text", { x: 70, y: 72, "text-anchor": "middle", class: "gtext" }); t.textContent = v.text;
      svg.append(f, t); box.append(svg);
    } else if (v.type === "bars") {
      const max = Math.max(...v.bars);
      box.append(h("div", { class: "vbars" }, v.bars.map((b, i) => h("span", { style: { "--h": (b / max * 100) + "%", "--d": i * 0.08 + "s" } }))));
    } else if (v.type === "hbars") {
      const max = Math.max(...v.bars.map((b) => b[1]));
      box.append(h("div", { class: "vhbars" }, v.bars.map((b, i) => h("div", { class: "hb" }, h("b", { text: b[0] }),
        h("span", { class: "hbt" }, h("span", { class: "hbf", style: { "--w": Math.max(2, b[1] / max * 100) + "%", "--d": i * 0.2 + "s" } })), h("em", { text: String(b[1]) })))));
    }
    return box;
  }

  // ---------- slides ----------
  const SLIDES = [
    { type: "title", title: "Начало" },
    { type: "intro", title: "Привет!" },
    { type: "statsIntro", title: "Немного статистики" },
    ...STAT_PAGES.map((items, page) => ({ type: "stats", title: "Статистика " + (page + 1) + "/" + STAT_PAGES.length, items, page })),
    { type: "team", title: "Наша HR-команда" },
    { type: "awardIntro", title: "Награждение" },
    ...CONTENT.nominations.flatMap((n, k) => [{ type: "nomIntro", title: "Номинация: " + n.title, nom: n, k }, { type: "nom", title: n.title + " · истории", nom: n }]),
    { type: "dumpIntro", title: "Как мы поддерживаем себя" },
    ...CONTENT.dump.flatMap((d) => [{ type: "dumpTitle", title: d.rank + ". " + d.title, dump: d }, { type: "dumpPhotos", title: d.title + " · фото", dump: d }]),
    { type: "thanks", title: "Спасибо!" }
  ];
  const getState = () => {
    const s = store.kv.state || {};
    const slide = Math.max(0, Math.min(SLIDES.length - 1, s.slide | 0));
    return { slide, open: typeof s.open === "number" ? s.open : null };
  };
  const curSlide = () => SLIDES[getState().slide];
  const media = (slot) => safeUrl(store.kv["m:" + slot]);
  const revealed = (nomId, n) => { const r = store.kv["rev:" + nomId]; return Array.from({ length: n }, (_, i) => !!(Array.isArray(r) && r[i])); };
  const vstate = (nomId) => { const v = store.kv["vs:" + nomId]; return v === "open" || v === "done" ? v : "closed"; };
  const winner = (nomId) => { const w = store.kv["win:" + nomId]; return w && Array.isArray(w.opts) && w.opts.length ? w : null; };
  function tally(nomId) {
    const counts = [0, 0, 0, 0], by = {};
    for (const v of Object.values(store.votes)) {
      if (!v || v.nomination !== nomId || !store.players[v.player_id]) continue;
      const o = v.option | 0;
      if (o < 0 || o > 3) continue;
      counts[o]++; by[v.player_id] = o;
    }
    return { counts, by, total: counts.reduce((a, b) => a + b, 0) };
  }

  // ---------- transports ----------
  function DemoTransport() {
    const KEY = "funhr-demo-v1";
    const bc = "BroadcastChannel" in window ? new BroadcastChannel("funhr-demo") : null;
    let handler = () => {};
    const empty = () => ({ players: {}, votes: {}, kv: {} });
    const load = () => { try { return Object.assign(empty(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return empty(); } };
    const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { toast("Хранилище браузера переполнено — картинку не сохранить в демо"); } };
    if (bc) bc.onmessage = (e) => handler(e.data);
    const emit = (ev) => { handler(ev); if (bc) bc.postMessage(ev); };
    return {
      async init(hd) { handler = hd; return load(); },
      async upsertPlayer(p) { const s = load(); s.players[p.id] = p; save(s); emit({ type: "player", row: p }); },
      async playerIds() { return Object.keys(load().players); },
      async vote(row) { const s = load(); s.votes[row.player_id + "|" + row.nomination] = row; save(s); emit({ type: "vote", row }); },
      async setKV(key, value) { const s = load(); s.kv[key] = value; save(s); emit({ type: "kv", key, value }); },
      async reaction(r) { emit({ type: "reaction", r }); },
      async upload(blob) { return await blobToDataURL(blob); },
      async resetVotes() { const s = load(); s.votes = {}; save(s); emit({ type: "resetVotes" }); },
      async resetAll() { const s = load(); s.votes = {}; s.players = {}; save(s); emit({ type: "resetAll" }); }
    };
  }

  function SupaTransport() {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    let handler = () => {}, ch = null, rch = null;
    const vkey = (r) => r.player_id + "|" + r.nomination;
    const bcast = (event, payload) => { try { ch && ch.send({ type: "broadcast", event, payload }); } catch (e) { console.warn(e); } };
    const must = ({ error }) => { if (error) throw error; };
    return {
      async init(hd) {
        handler = hd;
        const [p, v, k] = await Promise.all([
          sb.from("players").select("*"), sb.from("votes").select("*"), sb.from("kv").select("*")
        ]);
        [p, v, k].forEach(must);
        const snap = { players: {}, votes: {}, kv: {} };
        p.data.forEach((r) => (snap.players[r.id] = r));
        v.data.forEach((r) => (snap.votes[vkey(r)] = r));
        k.data.forEach((r) => (snap.kv[r.key] = r.value));
        // Чтобы не упереться в лимит Supabase (100 сообщений/с на бесплатном плане),
        // голоса, игроков и реакции получает только экран ведущего. Телефоны слушают лишь смену слайдов.
        ch = sb.channel("funhr-room", { config: { broadcast: { self: false } } })
          .on("postgres_changes", { event: "*", schema: "public", table: "kv" }, (e) => {
            if (e.new && e.new.key) handler({ type: "kv", key: e.new.key, value: e.new.value });
          })
          .on("broadcast", { event: "reset" }, ({ payload }) => handler({ type: payload && payload.all ? "resetAll" : "resetVotes" }));
        if (IS_HOST) {
          ch.on("postgres_changes", { event: "*", schema: "public", table: "players" }, (e) => {
              if (e.eventType === "DELETE") handler({ type: "playerDel", id: e.old && e.old.id });
              else handler({ type: "player", row: e.new });
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "votes" }, (e) => {
              if (e.eventType === "DELETE") handler({ type: "voteDel", row: e.old });
              else handler({ type: "vote", row: e.new });
            });
          rch = sb.channel("funhr-react", { config: { broadcast: { self: false } } })
            .on("broadcast", { event: "reaction" }, ({ payload }) => handler({ type: "reaction", r: payload }))
            .subscribe();
        } else {
          rch = sb.channel("funhr-react"); // не подписываемся: реакции уходят через HTTP и не приходят обратно
        }
        ch.subscribe();
        return snap;
      },
      async upsertPlayer(p) { handler({ type: "player", row: p }); must(await sb.from("players").upsert(p)); },
      async playerIds() { const r = await sb.from("players").select("id"); must(r); return r.data.map((x) => x.id); },
      async vote(row) { handler({ type: "vote", row }); must(await sb.from("votes").upsert(row)); },
      async setKV(key, value) { handler({ type: "kv", key, value }); must(await sb.from("kv").upsert({ key, value })); },
      async reaction(r) {
        handler({ type: "reaction", r });
        try { if (rch && rch.httpSend) await rch.httpSend("reaction", r); else if (rch) rch.send({ type: "broadcast", event: "reaction", payload: r }); } catch (e) { console.warn(e); }
      },
      async upload(blob) {
        const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg").replace("svg+xml", "svg");
        const path = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
        must(await sb.storage.from("media").upload(path, blob, { contentType: blob.type, upsert: false }));
        return sb.storage.from("media").getPublicUrl(path).data.publicUrl;
      },
      async resetVotes() { must(await sb.from("votes").delete().neq("player_id", "__none__")); handler({ type: "resetVotes" }); bcast("reset", { all: false }); },
      async resetAll() {
        must(await sb.from("votes").delete().neq("player_id", "__none__"));
        must(await sb.from("players").delete().neq("id", "__none__"));
        handler({ type: "resetAll" }); bcast("reset", { all: true });
      }
    };
  }

  // ---------- events ----------
  let raf = 0;
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; (IS_HOST ? Host : Guest).render(); });
  }
  function onEvent(ev) {
    if (!ev || !ev.type) return;
    switch (ev.type) {
      case "player": if (ev.row && ev.row.id) store.players[ev.row.id] = ev.row; break;
      case "playerDel": delete store.players[ev.id]; break;
      case "vote": if (ev.row) store.votes[ev.row.player_id + "|" + ev.row.nomination] = ev.row; break;
      case "voteDel": if (ev.row) delete store.votes[ev.row.player_id + "|" + ev.row.nomination]; break;
      case "kv": store.kv[ev.key] = ev.value; break;
      case "resetVotes": store.votes = {}; break;
      case "resetAll": store.votes = {}; store.players = {}; if (!IS_HOST) Guest.forget(); break;
      case "reaction": (IS_HOST ? Host : Guest).reaction(ev.r); return;
    }
    schedule();
  }

  // =====================================================================
  // HOST
  // =====================================================================
  const Host = (() => {
    const SW = 1600, SH = 900;
    let stage, slidesEl, avLayer, fxLayer, overlay, panel, bar, snowCanvas, fileInput;
    let scale = 1, lastSlide = -1, editing = false, popPerson = null, placing = null, layoutDirty = true;
    const avatars = new Map();
    let pendingSlot = null;
    const bots = new Set();

    function start() {
      document.body.classList.add("host");
      const app = $("#app");
      stage = h("div", { class: "stage", id: "stage" });
      app.append(stage);
      snowCanvas = h("canvas", { class: "snow", width: SW, height: SH });
      stage.append(h("div", { class: "bg" }), snowCanvas, makeTrees(), makeGarland());
      stage.append(h("div", { class: "brand" }, h("img", { src: "logo.png", alt: "" }), h("span", { text: "Just AI" })));
      slidesEl = h("div", { class: "slides" });
      stage.append(slidesEl);
      SLIDES.forEach((s, i) => slidesEl.append(buildSlide(s, i)));
      avLayer = h("div", { class: "avlayer" });
      fxLayer = h("div", { class: "fxlayer" });
      overlay = h("div", { class: "overlay", onclick: (e) => { if (e.target === overlay || e.target.closest(".bigcard,.personcard")) closeOverlay(); } });
      stage.append(avLayer, fxLayer, overlay);
      panel = buildPanel();
      stage.append(panel);
      bar = buildBar();
      const barOpen = h("button", { class: "baropen", onclick: () => toggleBarMin(false), title: "Показать панель (H)" }, "⚙");
      document.body.append(barOpen);
      try { if (localStorage.getItem(BKEY) === "1") document.body.classList.add("barmin"); } catch (e) {}
      app.append(bar);
      fileInput = h("input", { type: "file", accept: "image/*", style: { display: "none" }, onchange: onFile });
      app.append(fileInput);
      if (DEMO) app.append(h("div", { class: "demo-badge", text: "ДЕМО: синхронизация только между вкладками этого браузера" }));
      fit(); addEventListener("resize", fit);
      document.addEventListener("keydown", onKey);
      let hideT; document.addEventListener("mousemove", () => { bar.classList.add("show"); clearTimeout(hideT); hideT = setTimeout(() => bar.classList.remove("show"), 2500); });
      if (!store.kv.state) T.setKV("state", { slide: 0, open: null });
      render();
      let last = performance.now();
      const loop = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; tick(dt); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      setInterval(wander, 1400);
      if (DEMO) setInterval(botTick, 1800);
    }

    function fit() {
      scale = Math.min(innerWidth / SW, innerHeight / SH);
      stage.style.transform = `translate(-50%,-50%) scale(${scale})`;
      layoutDirty = true;
    }
    function rectIn(el) {
      const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
      return { x: (r.left - s.left) / scale, y: (r.top - s.top) / scale, w: r.width / scale, h: r.height / scale };
    }

    // ---------- decorations ----------
    function makeGarland() {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", "garland"); svg.setAttribute("viewBox", `0 0 ${SW} 70`); svg.setAttribute("width", SW); svg.setAttribute("height", 70);
      const yAt = (x) => 6 + 28 * Math.sin(Math.PI * ((x % 200) / 200));
      let d = "M0 " + yAt(0);
      for (let x = 4; x <= SW; x += 4) d += " L" + x + " " + yAt(x).toFixed(1);
      const wire = document.createElementNS(NS, "path");
      wire.setAttribute("d", d); wire.setAttribute("class", "wire");
      svg.append(wire);
      const colors = ["#ff4d6d", "#ffd166", "#4cc9f0", "#80ed99", "#f4a3ff"];
      let i = 0;
      for (let x = 20; x < SW; x += 40) {
        const y = yAt(x);
        const g = document.createElementNS(NS, "g");
        g.setAttribute("transform", `translate(${x} ${y.toFixed(1)})`);
        const cap = document.createElementNS(NS, "rect");
        cap.setAttribute("x", -4); cap.setAttribute("y", 0); cap.setAttribute("width", 8); cap.setAttribute("height", 6); cap.setAttribute("rx", 1.5); cap.setAttribute("class", "cap");
        const b = document.createElementNS(NS, "ellipse");
        b.setAttribute("cx", 0); b.setAttribute("cy", 15); b.setAttribute("rx", 7); b.setAttribute("ry", 10);
        b.setAttribute("fill", colors[i % colors.length]); b.setAttribute("class", "bulb");
        b.style.animationDelay = (i % 7) * 0.31 + "s";
        g.append(cap, b); svg.append(g); i++;
      }
      return svg;
    }
    function tree(x, size, flip) {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 100 140"); svg.setAttribute("width", size); svg.setAttribute("height", size * 1.4);
      svg.setAttribute("class", "tree"); svg.style.left = x + "px";
      svg.innerHTML = '<rect x="44" y="118" width="12" height="18" rx="2" fill="#6b4226"/>' +
        '<polygon points="50,40 12,122 88,122" fill="#1f8a4c"/><polygon points="50,24 18,92 82,92" fill="#2aa35c"/>' +
        '<polygon points="50,10 26,62 74,62" fill="#36b96b"/>' +
        '<circle cx="36" cy="104" r="4" fill="#ff4d6d" class="orn"/><circle cx="62" cy="80" r="4" fill="#ffd166" class="orn"/>' +
        '<circle cx="45" cy="70" r="3.5" fill="#4cc9f0" class="orn"/><circle cx="68" cy="110" r="4" fill="#f4a3ff" class="orn"/>' +
        '<polygon points="50,0 54,9 63,9 56,14 59,23 50,17 41,23 44,14 37,9 46,9" fill="#ffd166" class="star"/>';
      if (flip) svg.style.transform = "scaleX(-1)";
      return svg;
    }
    function makeTrees() {
      return h("div", { class: "trees" }, tree(-10, 150), tree(110, 100), tree(SW - 140, 150, true), tree(SW - 230, 95, true));
    }
    const flakes = Array.from({ length: 90 }, () => ({ x: rnd(0, SW), y: rnd(0, SH), r: rnd(1, 3.2), v: rnd(18, 55), d: rnd(0, 6.28) }));
    function drawSnow(dt) {
      const c = snowCanvas.getContext("2d");
      c.clearRect(0, 0, SW, SH);
      c.fillStyle = "rgba(255,255,255,.85)";
      for (const f of flakes) {
        f.y += f.v * dt; f.d += dt; f.x += Math.sin(f.d) * 0.3;
        if (f.y > SH + 4) { f.y = -4; f.x = rnd(0, SW); }
        c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.283); c.fill();
      }
    }
    function dog(v, cls) { const d = dogCanvas(v, 6); d.classList.add("dog"); if (cls) cls.split(" ").forEach((c) => d.classList.add(c)); return d; }

    // ---------- media slots ----------
    function slot(key, label, cls) {
      const el = h("div", { class: "slot " + (cls || ""), "data-slot": key },
        h("img", { alt: "" }),
        h("div", { class: "ph" }, dogCanvas([...key].reduce((a, c) => a + c.charCodeAt(0), 0) % 3, 4), h("span", { text: label || "Фото" })),
        h("button", { class: "upl", onclick: (e) => { e.stopPropagation(); pendingSlot = key; fileInput.value = ""; fileInput.click(); } }, "⬆ Загрузить")
      );
      return el;
    }
    async function onFile() {
      const f = fileInput.files && fileInput.files[0];
      if (!f || !pendingSlot) return;
      const key = pendingSlot; pendingSlot = null;
      try {
        toast("Загружаю…", 6000);
        const blob = await resizeImage(f);
        const url = await T.upload(blob);
        await T.setKV("m:" + key, url);
        toast("Готово!");
      } catch (e) { console.error(e); toast("Не получилось загрузить: " + (e.message || e)); }
    }
    function applyMedia() {
      stage.querySelectorAll("[data-slot]").forEach((el) => {
        const url = media(el.dataset.slot) || el.dataset.def;
        const img = el.querySelector("img");
        if (url) { if (img.getAttribute("src") !== url) img.src = url; el.classList.add("has"); }
        else { img.removeAttribute("src"); el.classList.remove("has"); }
      });
    }

    // ---------- slides ----------
    function qrSvg(text, cell) {
      if (!window.qrcode) return h("div", { class: "qr-missing", text: text });
      const q = window.qrcode(0, "M"); q.addData(text); q.make();
      const n = q.getModuleCount(), NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `0 0 ${n} ${n}`); svg.setAttribute("width", n * cell); svg.setAttribute("height", n * cell);
      svg.setAttribute("shape-rendering", "crispEdges");
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.setAttribute("fill", "#0b2a5b");
      svg.append(p); return svg;
    }

    function buildSlide(s, i) {
      const el = h("section", { class: "slide s-" + s.type, "data-i": i });
      if (s.type === "title") {
        el.append(
          h("div", { class: "title-left" },
            h("div", { class: "pill", text: CONTENT.tag }),
            h("h1", { class: "mega", text: CONTENT.title }),
            h("p", { class: "lead", text: "Сканируй QR-код, собери своего новогоднего человечка и голосуй за лучшие истории года" }),
            h("div", { class: "count-line" }, h("b", { class: "pcount", text: "0" }), " человечков уже в зале")
          ),
          h("div", { class: "qrcard big" }, qrSvg(guestUrl(), 10), h("div", { class: "qrcap", text: "Наведи камеру 📱" })),
          dog(0, "d-title1"), dog(2, "d-title2")
        );
      } else if (s.type === "intro") {
        const I = CONTENT.intro;
        el.append(
          h("div", { class: "kicker", text: I.kicker }),
          h("h1", { class: "big", text: I.headline }),
          h("p", { class: "lead", text: I.sub }),
          h("div", { class: "hosts" }, I.hosts.map((x) => h("div", { class: "hostcard" }, avatarCanvas(x.look, 8), h("b", { text: x.name })))),
          dog(1, "d-intro1"), dog(0, "d-intro2")
        );
      } else if (s.type === "statsIntro") {
        const I = CONTENT.statsIntro;
        el.append(
          h("div", { class: "sintro" },
            h("div", { class: "pill", text: "Итоги года" }),
            h("h1", { class: "mega center", text: I.title }),
            h("p", { class: "lead center", text: I.sub }),
            h("div", { class: "sdeco" }, vizEl({ type: "pie", parts: [[70, ""], [30, ""]] }), vizEl({ type: "bars", bars: [2, 4, 3, 6, 5, 8] }), vizEl({ type: "gauge", pct: 64, text: "?" }))),
          dog(2, "d-stats"));
      } else if (s.type === "stats") {
        el.append(
          h("h2", { class: "stitle center", text: "Итоги года, но по-честному" }),
          h("div", { class: "stiles n" + s.items.length }, s.items.map((it, k) =>
            h("div", { class: "stile", "data-k": k, onclick: () => statClick(s.page, k) },
              h("div", { class: "slabel", text: it.label }),
              h("div", { class: "sq", text: "?" }),
              h("div", { class: "sbody" }, vizEl(it.viz), h("div", { class: "svalue", text: it.value }))))));
      } else if (s.type === "team") {
        const rot = [-4, 3, -2, 4, -3, 2, -5, 3, -2];
        el.append(
          h("h2", { class: "stitle center", text: "Наша HR-команда" }),
          h("p", { class: "hint center", text: "Нажмите на человека, чтобы узнать, кто есть кто" }),
          h("div", { class: "teampols" }, CONTENT.team.map((p, k) =>
            h("button", { class: "tpol", style: { "--r": rot[k % rot.length] + "deg" }, onclick: () => showPerson(p) },
              h("img", { src: p.photo, alt: p.name, loading: "eager" }),
              h("span", { class: "tname", text: p.name })))),
          dog(0, "d-team")
        );
      } else if (s.type === "awardIntro") {
        const A = CONTENT.awardIntro;
        el.append(
          h("div", { class: "awintro" },
            h("h1", { class: "mega center", text: A.title }),
            h("div", { class: "awsteps" }, A.steps.map((x, k) =>
              h("div", { class: "awstep", style: { "--d": (0.25 + k * 0.25) + "s" } },
                h("div", { class: "awnum", text: String(k + 1) }),
                h("div", { class: "awicon", text: x.icon }),
                h("h3", { text: x.title }),
                h("p", { text: x.text }))))),
          medalEl("HRэмми", "intro-medal aw-medal"));
      } else if (s.type === "nomIntro") {
        const n = s.nom;
        el.append(
          h("div", { class: "nomintro2" },
            h("div", { class: "nileft" },
              h("div", { class: "pill", text: "Номинация " + (s.k + 1) + " из " + CONTENT.nominations.length }),
              h("h1", { class: "mega", text: n.title }),
              h("p", { class: "lead" }, ...hl(n.lead)),
              h("div", { class: "nominees" }, n.stories.map((x, k) => h("span", { class: "nback" }, h("b", { text: String(k + 1) }), "?")),
                h("span", { class: "ntext", text: n.stories.length + " истории в борьбе за награду" }))),
            h("div", { class: "awardbox" },
              medalEl(awardOf(n), "box-medal", true),
              h("div", { class: "awwho", text: "Кому же достанется…" }),
              h("div", { class: "awname", text: awardOf(n).name }))),
          dog(s.k, "d-ni1"), dog(s.k + 1, "d-ni2")
        );
      } else if (s.type === "nom") {
        const n = s.nom;
        const grid = h("div", { class: "cards n" + n.stories.length });
        n.stories.forEach((st, k) => {
          grid.append(h("div", { class: "card closed", "data-opt": k, onclick: () => cardClick(k) },
            h("div", { class: "num", text: String(k + 1) }),
            h("div", { class: "pin" }),
            h("div", { class: "inner" },
              h("div", { class: "face front" },
                (() => { const sl = slot(n.id + "-" + k, st.title, "cardslot"); if (st.img) { sl.dataset.def = st.img; if (/\.png$/i.test(st.img)) sl.classList.add("fitc"); } return sl; })(),
                h("h3", { text: st.title }),
                h("p", { text: st.short }),
                h("div", { class: "vbar" }, h("span", { class: "vfill" }), h("b", { class: "vcount", text: "0" }))),
              h("div", { class: "face back" },
                h("div", { class: "bq", text: "?" }),
                dogCanvas(k, 6),
                h("div", { class: "bhint", text: "Нажмите или клавиша " + (k + 1) })))
          ));
        });
        el.append(
          h("div", { class: "nomhead" },
            h("div", { class: "pill", text: "Номинация" }),
            h("h2", { class: "nomtitle", text: n.title }),
            h("p", { class: "nomlead" }, ...hl(n.lead))),
          grid,
          h("div", { class: "thinking", text: "🤔 думают" }),
          h("div", { class: "vbanner" })
        );
      } else if (s.type === "dumpIntro") {
        const I = CONTENT.dumpIntro;
        el.append(
          h("div", { class: "sintro" },
            h("div", { class: "pill", text: "Финал" }),
            h("h1", { class: "mega center", text: I.title }),
            h("p", { class: "lead center", text: I.sub }),
            h("div", { class: "ranks" }, CONTENT.dump.map((d) => h("div", { class: "rank small" }, String(d.rank))))),
          dog(0, "d-nomi1"), dog(1, "d-nomi2"));
      } else if (s.type === "dumpTitle") {
        const d = s.dump;
        el.append(
          h("div", { class: "dtitle" },
            h("div", { class: "rank huge", text: String(d.rank) }),
            h("div", { class: "pill", text: "Топ-3: как мы справляемся" }),
            h("h1", { class: "mega center", text: d.title }),
            h("p", { class: "lead center", text: d.text })),
          dog(d.rank, "d-dump"));
      } else if (s.type === "dumpPhotos") {
        const d = s.dump;
        const rot = [-4, 3, -2, 4, -3, 2];
        el.append(
          h("div", { class: "dumphead" }, h("div", { class: "rank", text: String(d.rank) }), h("h2", { class: "big", text: d.title })),
          Array.isArray(d.photos) && d.photos.length
            ? h("div", { class: "polaroids big" + (d.photos.length === 5 ? " five" : d.photos.length === 4 ? " four" : d.photos.length > 3 ? " collage" : d.photos.length === 3 ? " three" : d.photos.length === 2 && d.photos.some((p) => p.wide) ? " pair" : "") }, d.photos.map((p, k) => {
                const sl = slot(d.id + "-" + k, p.cap || "Фото " + (k + 1), "polslot" + (p.wide ? " wide" : ""));
                if (p.src) sl.dataset.def = p.src;
                if (p.fit === "dark") sl.classList.add("fitd");
                return h("div", { class: "pol", style: { transform: `rotate(${rot[k % rot.length]}deg)` } }, sl, p.cap ? h("div", { class: "polcap", text: p.cap }) : null);
              }))
            : h("div", { class: "polaroids grid" }, rot.map((r, k) => h("div", { class: "pol", style: { transform: `rotate(${r}deg)` } }, slot(d.id + "-" + k, "Фото " + (k + 1), "polslot")))));
      } else if (s.type === "thanks") {
        const t = CONTENT.thanks;
        el.append(
          h("h1", { class: "mega center", text: t.title }),
          h("p", { class: "lead center big2", text: t.sub }),
          h("p", { class: "lead center", text: t.small }),
          dog(0, "d-th1"), dog(1, "d-th2"), dog(2, "d-th3")
        );
      }
      return el;
    }

    function renderTeamEditor() {}
    function renderHotspots() {}
    function showPerson(p) {
      popPerson = p;
      const grp = p.group && CONTENT.teamGroups && CONTENT.teamGroups[p.group];
      if (grp) {
        const people = CONTENT.team.filter((x) => x.group === p.group);
        overlay.replaceChildren(h("div", { class: "personcard duo" + (people.length > 2 ? " trio" : "") },
          h("div", { class: "duophotos" }, people.map((x) => h("figure", {}, h("img", { src: x.photo, alt: x.name }), h("figcaption", { text: x.name })))),
          h("div", { class: "ptext" }, h("div", { class: "pill", text: grp.role }), h("h2", { text: grp.title || people.map((x) => x.name).join(" и ") }), h("p", { text: grp.text }))));
      } else {
        overlay.replaceChildren(h("div", { class: "personcard solo" },
          h("img", { class: "pphoto", src: p.photo, alt: p.name }),
          h("div", { class: "ptext" }, h("div", { class: "pill", text: p.role }), h("h2", { text: p.name }), h("p", { text: p.text }))));
      }
      overlay.classList.add("on");
    }
    function openZoom(src) {
      let z = $(".zoom");
      if (!z) { z = h("div", { class: "zoom", onclick: closeZoom }, h("img", { alt: "" }), h("div", { class: "zhint", text: "Нажмите или Esc, чтобы закрыть" })); document.body.append(z); }
      z.querySelector("img").src = src; z.classList.add("on");
    }
    function closeZoom() { const z = $(".zoom"); if (z && z.classList.contains("on")) { z.classList.remove("on"); return true; } return false; }
    function closeOverlay() {
      if (popPerson) { popPerson = null; overlay.classList.remove("on"); return; }
      const st = getState();
      if (st.open != null) T.setKV("state", { slide: st.slide, open: null });
    }
    function cardClick(k) {
      const st = getState();
      const s = SLIDES[st.slide];
      if (s.type !== "nom" || k >= s.nom.stories.length) return;
      const rev = revealed(s.nom.id, s.nom.stories.length);
      if (!rev[k]) {
        rev[k] = true;
        T.setKV("rev:" + s.nom.id, rev);
        T.setKV("state", { slide: st.slide, open: k });
        return;
      }
      T.setKV("state", { slide: st.slide, open: st.open === k ? null : k });
    }
    function statClick(page, k) {
      const items = STAT_PAGES[page]; if (!items) return;
      const rev = statRev(page, items.length); rev[k] = !rev[k];
      T.setKV("st:" + page, rev);
    }
    function revealNextStat() {
      const s = curSlide(); if (s.type !== "stats") return false;
      const rev = statRev(s.page, s.items.length), k = rev.indexOf(false);
      if (k < 0) return false;
      rev[k] = true; T.setKV("st:" + s.page, rev); return true;
    }
    async function newGame() {
      if (!confirm("Начать новую игру?\n\nУдалятся все человечки и голоса, карточки и статистика перевернутся обратно, презентация вернётся на первый слайд. Загруженные фото и метки на общем фото останутся.")) return;
      try {
        await T.resetAll(); bots.clear();
        const keys = [];
        CONTENT.nominations.forEach((n) => keys.push("rev:" + n.id, "vs:" + n.id, "win:" + n.id));
        STAT_PAGES.forEach((_, i) => keys.push("st:" + i));
        for (const k of keys) if (store.kv[k] != null) await T.setKV(k, null);
        for (const k in medalSeen) delete medalSeen[k];
        await T.setKV("state", { slide: 0, open: null });
        if (editing) toggleEdit(); // выходим из режима правки, чтобы не было плашек «Загрузить»
        toast("Новая игра! Все могут собирать человечков заново");
      } catch (e) { console.error(e); toast("Не получилось сбросить: " + (e.message || e)); }
    }
    function setVoting(on) {
      const s = curSlide();
      if (s.type !== "nom") { toast("Голосование включается на слайде с карточками"); return; }
      if (on) { T.setKV("win:" + s.nom.id, null); T.setKV("vs:" + s.nom.id, "open"); }
      else T.setKV("vs:" + s.nom.id, "closed");
    }
    function finishVoting() {
      const s = curSlide();
      if (s.type !== "nom") { toast("Итоги подводятся на слайде с карточками"); return; }
      const t = tally(s.nom.id);
      if (!t.total) { toast("Пока нет ни одного голоса"); return; }
      const max = Math.max(...t.counts);
      const opts = t.counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0 && i < s.nom.stories.length);
      T.setKV("vs:" + s.nom.id, "done");
      T.setKV("win:" + s.nom.id, { opts, ts: Date.now() });
    }
    function go(n) {
      n = Math.max(0, Math.min(SLIDES.length - 1, n));
      popPerson = null;
      T.setKV("state", { slide: n, open: null });
    }

    // ---------- panel & bar ----------
    function buildPanel() {
      const p = h("aside", { class: "qrpanel" },
        h("button", { class: "qrtab", onclick: () => p.classList.toggle("open") }, "QR"),
        h("div", { class: "qrinner" },
          h("div", { class: "qrhead", text: "Голосуй с телефона" }),
          h("div", { class: "qrcard" }, qrSvg(guestUrl(), 6)),
          h("div", { class: "qrurl", text: guestUrl().replace(/^https?:\/\//, "") }),
          h("div", { class: "count-line small" }, h("b", { class: "pcount", text: "0" }), " в зале")
        ));
      return p;
    }
    function buildBar() {
      const b = h("div", { class: "hostbar" },
        h("button", { onclick: () => go(getState().slide - 1), title: "Назад (←)" }, "◀"),
        h("span", { class: "counter" }),
        h("button", { onclick: () => go(getState().slide + 1), title: "Вперёд (→ / пробел)" }, "▶"),
        h("button", { onclick: () => panel.classList.toggle("open"), title: "Панель QR (Q)" }, "QR"),
        h("button", { class: "nomonly", onclick: () => setVoting(vstate(curSlide().nom ? curSlide().nom.id : "") !== "open"), title: "Открыть/закрыть голосование (V)" }, "🗳 Голосование"),
        h("button", { class: "nomonly", onclick: finishVoting, title: "Подвести итоги сейчас (W)" }, "🏅 Итоги"),
        h("button", { class: "editbtn", onclick: toggleEdit, title: "Режим правки (E)" }, "✎ Правка"),
        h("button", { onclick: toggleFull, title: "Полный экран (F)" }, "⛶"),
        h("button", { class: "minbtn", onclick: () => toggleBarMin(), title: "Свернуть панель (H)" }, "▾ Свернуть"),
        h("span", { class: "editonly" },
          h("button", { onclick: async () => { if (confirm("Обнулить все голоса?")) { await T.resetVotes(); toast("Голоса обнулены"); } } }, "Обнулить голоса"),
          h("button", { class: "newgame", onclick: newGame }, "🔄 Новая игра"),
          DEMO ? h("button", { onclick: addBots }, "🤖 +5 ботов") : null)
      );
      return b;
    }
    const BKEY = "funhr-bar-min";
    function toggleBarMin(force) {
      const min = typeof force === "boolean" ? force : !document.body.classList.contains("barmin");
      document.body.classList.toggle("barmin", min);
      try { localStorage.setItem(BKEY, min ? "1" : "0"); } catch (e) {}
    }
    function toggleEdit() {
      editing = !editing; placing = null;
      document.body.classList.toggle("editing", editing);
      renderTeamEditor(); renderHotspots();
    }
    function toggleFull() {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
    }
    function onKey(e) {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const st = getState();
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); if (!revealNextStat()) go(st.slide + 1); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(st.slide - 1); }
      else if (/^[1-4]$/.test(e.key)) cardClick(+e.key - 1);
      else if (e.key === "h" || e.key === "H" || e.key === "р" || e.key === "Р") toggleBarMin();
      else if (["v", "V", "м", "М"].includes(e.key)) setVoting(vstate(curSlide().nom ? curSlide().nom.id : "") !== "open");
      else if (["w", "W", "ц", "Ц"].includes(e.key)) finishVoting();
      else if (e.key === "Escape") { if (!closeZoom()) closeOverlay(); }
      else if (e.key === "q" || e.key === "Q" || e.key === "й" || e.key === "Й") panel.classList.toggle("open");
      else if (e.key === "e" || e.key === "E" || e.key === "у" || e.key === "У") toggleEdit();
      else if (e.key === "f" || e.key === "F" || e.key === "а" || e.key === "А") toggleFull();
    }

    // ---------- render ----------
    function render() {
      const st = getState();
      const s = SLIDES[st.slide];
      if (st.slide !== lastSlide) {
        slidesEl.querySelectorAll(".slide").forEach((el, i) => el.classList.toggle("active", i === st.slide));
        const cur = slidesEl.children[st.slide];
        const loader = cur.querySelector(".loader");
        if (loader) { loader.classList.remove("play"); void loader.offsetWidth; loader.classList.add("play"); }
        stage.dataset.type = s.type; document.body.dataset.slide = s.type;
        lastSlide = st.slide; layoutDirty = true;
        avatars.forEach((a) => (a.wt = 0));
      }
      bar.querySelector(".counter").textContent = `${st.slide + 1} / ${SLIDES.length} · ${s.title}`;
      const n = Object.keys(store.players).length;
      stage.querySelectorAll(".pcount").forEach((el) => (el.textContent = n >= MAX_PLAYERS ? n + " из " + MAX_PLAYERS + " · мест нет" : String(n)));
      applyMedia();
      renderHotspots();
      if (s.type === "nom") { updateNom(s.nom, st); updateVotes(s.nom); }
      if (s.type === "stats") {
        const rev = statRev(s.page, s.items.length);
        slidesEl.children[st.slide].querySelectorAll(".stile").forEach((t, k) => t.classList.toggle("on", rev[k]));
      }
      // overlay
      if (!popPerson) {
        if (s.type === "nom" && st.open != null && s.nom.stories[st.open]) {
          const k = st.open, story = s.nom.stories[k], url = media(s.nom.id + "-" + k) || story.img || null;
          overlay.replaceChildren(h("div", { class: "bigcard" + (story.wideImg && url ? " wideimg" : "") },
            h("div", { class: "num", text: String(k + 1) }),
            (() => {
              const list = [url, ...(Array.isArray(story.imgs) ? story.imgs : [])].filter(Boolean);
              const im = (src) => h("img", { class: "bigimg", src, alt: "", title: "Нажмите, чтобы приблизить", onclick: (e) => { e.stopPropagation(); openZoom(src); } });
              if (!list.length) return null;
              if (list.length === 1) return im(list[0]);
              return h("div", { class: "bigimgs" }, list.map(im));
            })(),
            h("div", { class: "bigtext" }, h("div", { class: "pill", text: s.nom.title }), h("h2", { text: story.title }), h("p", { text: story.text }))));
          overlay.classList.add("on");
          slidesEl.children[st.slide].querySelectorAll(".card").forEach((c, i) => c.classList.toggle("opened", i === k));
        } else {
          overlay.classList.remove("on");
          const cur = slidesEl.children[st.slide];
          cur.querySelectorAll(".card.opened").forEach((c) => c.classList.remove("opened"));
        }
      }
      syncAvatars();
      layoutDirty = true;
    }
    let autoOpenT = 0, autoFinishT = 0;
    const medalSeen = {}, animating = new Set();
    function updateNom(nom, st) {
      const cur = slidesEl.children[st.slide];
      const n = nom.stories.length;
      const rev = revealed(nom.id, n);
      const vs = vstate(nom.id);
      const win = winner(nom.id);
      cur.classList.toggle("vopen", vs === "open");
      cur.classList.toggle("vdone", vs === "done");
      cur.querySelectorAll(".card").forEach((c, k) => c.classList.toggle("closed", !rev[k]));
      const banner = cur.querySelector(".vbanner");
      const left = rev.filter((x) => !x).length;
      banner.textContent = vs === "open" ? "🗳 Голосование открыто — голосуйте с телефонов!" :
        vs === "done" ? (win ? "🏅 Победитель номинации «" + nom.title + "»" : "Голосование завершено") :
        left ? "Открываем истории: осталось " + left : "Все истории прочитаны";
      // автооткрытие голосования, когда все карточки открыты и прочитаны
      clearTimeout(autoOpenT);
      if (vs === "closed" && !left && st.open == null && !win)
        autoOpenT = setTimeout(() => { const s2 = curSlide(); if (s2.nom === nom && vstate(nom.id) === "closed" && getState().open == null) T.setKV("vs:" + nom.id, "open"); }, 900);
      // автоитоги, когда проголосовали все
      clearTimeout(autoFinishT);
      const players = Object.keys(store.players).length;
      if (vs === "open" && players > 0 && tally(nom.id).total >= players)
        autoFinishT = setTimeout(() => { const s2 = curSlide(); if (s2.nom === nom && vstate(nom.id) === "open" && tally(nom.id).total >= Object.keys(store.players).length) finishVoting(); }, 2200);
      // медаль
      if (win && medalSeen[nom.id] !== win.ts) {
        medalSeen[nom.id] = win.ts;
        if (Date.now() - win.ts < 20000 && !document.hidden) playMedal(nom, win.opts, cur);
      }
      renderPins(nom, cur, win);
    }
    function renderPins(nom, cur, win) {
      cur.querySelectorAll(".card").forEach((c, k) => {
        const on = !!(win && win.opts.includes(k)) && !animating.has(nom.id + k);
        c.classList.toggle("winner", on);
        const pin = c.querySelector(".pin");
        if (on && !pin.firstChild) pin.append(medalEl(awardOf(nom), "pinned"));
        if (!on && pin.firstChild) pin.replaceChildren();
      });
    }
    function playMedal(nom, opts, cur) {
      fanfare();
      const cards = [...cur.querySelectorAll(".card")];
      const flash = h("div", { class: "winflash" }, h("div", { class: "wintitle", text: (opts.length > 1 ? "Ничья! «" + awardOf(nom).name + "» получают сразу несколько историй" : "«" + awardOf(nom).name + "» получает…") }));
      fxLayer.append(flash);
      flash.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 3000, fill: "forwards" }).onfinish = () => flash.remove();
      confetti(SW / 2, SH / 2 - 120, 90);
      opts.forEach((o, i) => {
        if (!cards[o]) return;
        animating.add(nom.id + o);
        const r = rectIn(cards[o]);
        const m = medalEl(awardOf(nom), "flying");
        fxLayer.append(m);
        const cx = SW / 2 - 100 + (i - (opts.length - 1) / 2) * 240, cy = SH / 2 - 230;
        const tx = r.x + r.w - 122, ty = r.y - 118;
        m.animate([
          { transform: `translate(${cx}px,${cy + 200}px) scale(.2) rotate(-40deg)`, opacity: 0 },
          { transform: `translate(${cx}px,${cy}px) scale(1.9) rotate(8deg)`, opacity: 1, offset: .22 },
          { transform: `translate(${cx}px,${cy}px) scale(1.75) rotate(-5deg)`, opacity: 1, offset: .55 },
          { transform: `translate(${tx}px,${ty}px) scale(.62) rotate(0deg)`, opacity: 1 }
        ], { duration: 3400, delay: i * 300, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" }).onfinish = () => {
          m.remove(); animating.delete(nom.id + o);
          renderPins(nom, cur, winner(nom.id));
          confetti(r.x + r.w / 2, r.y + 20, 60);
          cards[o].animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 500, easing: "ease-out" });
        };
      });
    }
    function confetti(x, y, n) {
      const colors = ["#ffd166", "#ff4d6d", "#4cc9f0", "#80ed99", "#f4a3ff", "#ffffff"];
      for (let i = 0; i < n; i++) {
        const c = h("div", { class: "conf", style: { background: colors[i % colors.length] } });
        fxLayer.append(c);
        const ang = rnd(0, Math.PI * 2), sp = rnd(150, 520);
        const dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp * .6;
        c.animate([
          { transform: `translate(${x}px,${y}px) rotate(0deg)`, opacity: 1 },
          { transform: `translate(${x + dx}px,${y + dy}px) rotate(${rnd(180, 540)}deg)`, opacity: 1, offset: .45 },
          { transform: `translate(${x + dx * 1.2}px,${y + dy + rnd(250, 500)}px) rotate(${rnd(540, 900)}deg)`, opacity: 0 }
        ], { duration: rnd(1600, 2600), easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" }).onfinish = () => c.remove();
      }
    }
    function updateVotes(nom) {
      const t = tally(nom.id);
      const max = Math.max(1, ...t.counts);
      const cur = slidesEl.children[getState().slide];
      cur.querySelectorAll(".card").forEach((c, k) => {
        c.querySelector(".vcount").textContent = String(t.counts[k]);
        c.querySelector(".vfill").style.width = (t.counts[k] / max * 100) + "%";
        c.classList.toggle("leader", vstate(nom.id) !== "closed" && t.total > 0 && t.counts[k] === max);
      });
    }

    // ---------- avatars ----------
    function syncAvatars() {
      const seen = new Set();
      for (const p of Object.values(store.players)) {
        if (!p || !p.id) continue;
        seen.add(p.id);
        let a = avatars.get(p.id);
        const key = SPR.lookKey(p.look) + "|" + (p.name || "");
        if (!a) {
          const el = h("div", { class: "av" }, h("div", { class: "sprite" }), h("div", { class: "nm" }));
          avLayer.append(el);
          a = { el, x: -60, y: rnd(735, 790), tx: rnd(80, 600), ty: rnd(735, 790), key: "", wt: 0, mode: "wander" };
          avatars.set(p.id, a);
        }
        if (a.key !== key) {
          a.key = key;
          a.el.querySelector(".sprite").replaceChildren(avatarCanvas(p.look, 4));
          a.el.querySelector(".nm").textContent = String(p.name || "").slice(0, 16);
        }
      }
      for (const [id, a] of avatars) if (!seen.has(id)) { a.el.remove(); avatars.delete(id); }
    }
    function layout() {
      layoutDirty = false;
      const st = getState(), s = SLIDES[st.slide];
      if (s.type === "nom" && vstate(s.nom.id) !== "closed") {
        const t = tally(s.nom.id);
        const cards = [...slidesEl.children[st.slide].querySelectorAll(".card")].map(rectIn);
        const groups = cards.map(() => []), waiting = [];
        for (const id of avatars.keys()) { const o = t.by[id]; if (o != null && groups[o]) groups[o].push(id); else waiting.push(id); }
        groups.forEach((ids, k) => {
          const r = cards[k]; const cols = Math.max(1, Math.floor((r.w - 4) / 44));
          ids.sort().forEach((id, i) => { const a = avatars.get(id); a.mode = "fixed"; a.tx = r.x + 4 + (i % cols) * 44; a.ty = r.y + r.h + 16 + Math.floor(i / cols) * 54; });
        });
        waiting.sort().forEach((id, i) => { const a = avatars.get(id); a.mode = "fixed"; a.tx = 14 + (i % 3) * 40; a.ty = 300 + Math.floor(i / 3) * 56; });
      } else if (s.type === "thanks") {
        const ids = [...avatars.keys()].sort(); const per = 15;
        ids.forEach((id, i) => { const a = avatars.get(id); a.mode = "dance"; const row = Math.floor(i / per), inRow = Math.min(per, ids.length - row * per); a.tx = SW / 2 - inRow * 26 + (i % per) * 52; a.ty = 690 + row * 70; });
      } else {
        avatars.forEach((a) => { if (a.mode !== "wander") { a.mode = "wander"; a.wt = 0; } });
        wander(true);
      }
    }
    function wander(all) {
      avatars.forEach((a) => {
        if (a.mode !== "wander") return;
        if (all === true || !a.wt || Math.random() < 0.18) { a.tx = rnd(40, SW - 90); a.ty = rnd(735, 790); a.wt = 1; }
      });
    }
    function tick(dt) {
      drawSnow(dt);
      if (layoutDirty) layout();
      const speed = 420;
      avatars.forEach((a) => {
        const dx = a.tx - a.x, dy = a.ty - a.y, dist = Math.hypot(dx, dy);
        const moving = dist > 2;
        if (moving) { const k = Math.min(1, speed * dt / dist); a.x += dx * k; a.y += dy * k; if (Math.abs(dx) > 1) a.el.classList.toggle("left", dx < 0); }
        a.el.classList.toggle("walk", moving);
        a.el.classList.toggle("dance", !moving && a.mode === "dance");
        a.el.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`;
        a.el.style.zIndex = String(Math.round(a.y));
      });
    }

    // ---------- reactions ----------
    let runners = 0;
    function reaction(r) {
      if (!r || !EMOJI[r.kind]) return;
      const p = store.players[r.pid];
      const emoji = EMOJI[r.kind];
      const a = avatars.get(r.pid);
      let ox = rnd(200, SW - 200), oy = 740;
      if (a) { ox = a.x + 24; oy = a.y; a.el.classList.remove("hop"); void a.el.offsetWidth; a.el.classList.add("hop"); }
      for (let i = 0; i < 4; i++) {
        const e = h("div", { class: "float", text: emoji });
        fxLayer.append(e);
        const dx = rnd(-60, 60);
        e.animate([{ transform: `translate(${ox}px,${oy}px) scale(.6)`, opacity: 1 }, { transform: `translate(${ox + dx}px,${oy - rnd(160, 300)}px) scale(1.3)`, opacity: 0 }],
          { duration: rnd(1300, 2000), delay: i * 120, easing: "ease-out", fill: "both" }).onfinish = () => e.remove();
      }
      if (p && runners < 10) {
        runners++;
        const fromLeft = Math.random() < 0.5;
        const y = rnd(600, 780);
        const run = h("div", { class: "runner" + (fromLeft ? "" : " left") },
          h("div", { class: "bubble", text: emoji }), h("div", { class: "sprite" }, avatarCanvas(p.look, 4)), h("div", { class: "nm", text: String(p.name || "").slice(0, 16) }));
        fxLayer.append(run);
        const x0 = fromLeft ? -90 : SW + 30, x1 = fromLeft ? SW + 30 : -90;
        run.animate([{ transform: `translate(${x0}px,${y}px)` }, { transform: `translate(${x1}px,${y}px)` }], { duration: rnd(3200, 4400), easing: "linear" })
          .onfinish = () => { run.remove(); runners--; };
      }
    }

    // ---------- demo bots ----------
    const BOT_NAMES = ["Петя", "Маша", "Олег", "Даша", "Ира", "Гоша", "Вика", "Стас", "Женя", "Соня", "Костя", "Нина", "Тёма", "Аля", "Рома"];
    function addBots() {
      for (let i = 0; i < 5; i++) {
        const id = "bot-" + Math.random().toString(36).slice(2, 8);
        const look = { g: Math.random() < 0.5 ? "m" : "f", hair: (Math.random() * 6) | 0, outfit: (Math.random() * 6) | 0, hc: (Math.random() * 5) | 0, skin: (Math.random() * 3) | 0 };
        bots.add(id);
        T.upsertPlayer({ id, name: BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0], look });
      }
    }
    function botTick() {
      const s = curSlide();
      for (const id of bots) {
        if (!store.players[id]) { bots.delete(id); continue; }
        if (Math.random() < 0.12) T.reaction({ pid: id, kind: REACTIONS[(Math.random() * 4) | 0].kind, ts: Date.now() });
        if (s.type === "nom" && vstate(s.nom.id) === "open") {
          const voted = store.votes[id + "|" + s.nom.id];
          if ((!voted && Math.random() < 0.35) || Math.random() < 0.03)
            T.vote({ player_id: id, nomination: s.nom.id, option: (Math.random() * s.nom.stories.length) | 0, updated_at: new Date().toISOString() });
        }
      }
    }

    return { start, render, reaction };
  })();

  // =====================================================================
  // GUEST (телефон участника)
  // =====================================================================
  const Guest = (() => {
    let me = null, root, building = false, draft = null, lastReact = 0, lastSig = "";
    try { me = JSON.parse(localStorage.getItem(PKEY)) || null; } catch (e) { me = null; }
    if (me && (!me.id || !me.look)) me = null;

    function start() {
      document.body.classList.add("guest");
      root = $("#app");
      if (me && !store.players[me.id]) T.upsertPlayer(me).catch(() => {});
      render();
    }
    function showFull() {
      building = true; lastSig = "";
      root.replaceChildren(h("section", { class: "watch full" },
        h("div", { class: "pill", text: "Мест больше нет" }),
        h("h1", { text: "В игре уже " + MAX_PLAYERS + " человечков 🙈" }),
        h("p", { class: "muted", text: "Экран больше не вмещает. Смотрите на большой экран, смейтесь и болейте за истории вместе со всеми!" }),
        h("button", { class: "ghost", onclick: () => { lastSig = ""; drawBuilder(); } }, "Попробовать ещё раз")));
    }
    function forget() { me = null; try { localStorage.removeItem(PKEY); } catch (e) {} building = false; lastSig = ""; }

    function header() {
      return h("header", { class: "gh" }, h("img", { src: "logo.png", alt: "" }), h("span", { class: "gbrand", text: "Just AI" }), h("span", { class: "gtitle", text: CONTENT.title }));
    }

    // ----- builder -----
    function openBuilder() {
      building = true;
      draft = me ? { id: me.id, name: me.name, look: Object.assign({}, me.look) } : { id: uid(), name: "", look: { g: Math.random() < 0.5 ? "m" : "f", hair: 0, outfit: 0, hc: 0, skin: 0 } };
      drawBuilder();
    }
    function drawBuilder() {
      const L = draft.look;
      const hairs = L.g === "m" ? SPR.BOY_HAIR : SPR.GIRL_HAIR;
      const outfits = L.g === "m" ? SPR.BOY_OUTFITS : SPR.GIRL_OUTFITS;
      const set = (patch) => { Object.assign(draft.look, patch); drawBuilder(); };
      const tile = (label, look, on, onclick) => h("button", { class: "tile" + (on ? " on" : ""), onclick }, avatarCanvas(look, 3), h("span", { text: label }));
      const name = h("input", { class: "name", maxlength: 16, placeholder: "Как тебя подписать?", value: draft.name || "", oninput: (e) => (draft.name = e.target.value) });
      root.replaceChildren(
        header(),
        h("main", { class: "builder" },
          h("h1", { text: me ? "Меняем образ" : "Собери своего человечка" }),
          h("div", { class: "preview" }, avatarCanvas(L, 9)),
          name,
          h("div", { class: "seg" },
            h("button", { class: L.g === "m" ? "on" : "", onclick: () => set({ g: "m", hair: 0, outfit: 0 }) }, "Мальчик"),
            h("button", { class: L.g === "f" ? "on" : "", onclick: () => set({ g: "f", hair: 0, outfit: 0 }) }, "Девочка")),
          h("h2", { text: "Причёска" }),
          h("div", { class: "tiles" }, hairs.map((x, i) => tile(x.name, Object.assign({}, L, { hair: i }), L.hair === i, () => set({ hair: i })))),
          h("h2", { text: "Цвет волос" }),
          h("div", { class: "swatches" }, SPR.HAIR_COLORS.map((c, i) => h("button", { class: "sw" + (L.hc === i ? " on" : ""), style: { background: c }, "aria-label": "Цвет " + (i + 1), onclick: () => set({ hc: i }) }))),
          h("h2", { text: "Новогодний наряд" }),
          h("div", { class: "tiles" }, outfits.map((x, i) => tile(x.name, Object.assign({}, L, { outfit: i }), L.outfit === i, () => set({ outfit: i })))),
          h("h2", { text: "Тон кожи" }),
          h("div", { class: "swatches" }, SPR.SKINS.map((c, i) => h("button", { class: "sw" + (L.skin === i ? " on" : ""), style: { background: c }, "aria-label": "Тон " + (i + 1), onclick: () => set({ skin: i }) }))),
          h("button", { class: "go", onclick: submit }, me ? "Сохранить" : "Готово! Бегу на экран 🏃"),
          me ? h("button", { class: "ghost", onclick: () => { building = false; lastSig = ""; render(); } }, "Отмена") : null
        )
      );
    }
    async function submit() {
      const name = String(draft.name || "").trim().slice(0, 16);
      if (!name) { toast("Как подписать твоего человечка?"); const i = $(".name"); i && i.focus(); return; }
      if (!me) {
        // новый игрок: проверяем, есть ли свободные места
        try {
          const ids = await T.playerIds();
          if (!ids.includes(draft.id) && ids.length >= MAX_PLAYERS) { showFull(); return; }
        } catch (e) { console.warn(e); }
      }
      me = { id: draft.id, name, look: SPR.normLook(draft.look) };
      try { localStorage.setItem(PKEY, JSON.stringify(me)); } catch (e) {}
      building = false; lastSig = "";
      render();
      try { await T.upsertPlayer(me); } catch (e) { console.error(e); toast("Нет связи — попробуйте ещё раз"); }
    }

    // ----- main -----
    function render() {
      if (!me || building) { if (!building) openBuilder(); return; }
      const st = getState(), s = SLIDES[st.slide];
      const myVote = s.type === "nom" ? store.votes[me.id + "|" + s.nom.id] : null;
      const vs = s.nom ? vstate(s.nom.id) : "";
      const win = s.nom ? winner(s.nom.id) : null;
      const revN = s.nom ? revealed(s.nom.id, s.nom.stories.length).filter(Boolean).length : 0;
      const sig = [st.slide, myVote ? myVote.option : "-", me.name, SPR.lookKey(me.look), !!store.players[me.id], vs, win ? win.ts : 0, revN].join("|");
      if (sig === lastSig) return;
      lastSig = sig;
      let body;
      if (s.type === "nomIntro") {
        body = h("section", { class: "watch" },
          h("div", { class: "pill", text: "Следующая номинация" }),
          h("h1", { text: s.nom.title }),
          h("p", { class: "muted" }, ...hl(s.nom.lead)),
          medalEl(awardOf(s.nom), "guest-medal"));
      } else if (s.type === "nom" && vs === "closed") {
        body = h("section", { class: "watch" },
          h("div", { class: "pill", text: s.nom.title }),
          h("h1", { text: "Слушаем истории 👂" }),
          h("p", { class: "muted", text: "Открыто " + revN + " из " + s.nom.stories.length + ". Голосование откроется, когда прочитаем все." }),
          dogCanvas(revN, 7));
      } else if (s.type === "nom" && vs === "done") {
        const titles = win ? win.opts.map((o) => s.nom.stories[o] && s.nom.stories[o].title).filter(Boolean) : [];
        body = h("section", { class: "watch" },
          h("div", { class: "pill", text: s.nom.title }),
          medalEl(awardOf(s.nom), "guest-medal"),
          h("h1", { text: titles.length ? "Побеждает: " + titles.join(" и ") : "Голосование завершено" }),
          myVote && s.nom.stories[myVote.option] ? h("p", { class: "muted", text: "Твой голос: " + s.nom.stories[myVote.option].title }) : null);
      } else if (s.type === "nom") {
        body = h("section", { class: "vote" },
          h("div", { class: "pill", text: "Номинация" }),
          h("h1", { text: s.nom.title }),
          h("p", { class: "muted", text: myVote ? "Голос принят! Твой человечек уже бежит к истории. Можно передумать." : "Выбери историю — твой человечек побежит к ней на экране" }),
          h("div", { class: "opts" }, s.nom.stories.map((x, k) =>
            h("button", { class: "opt" + (myVote && myVote.option === k ? " on" : ""), onclick: () => vote(s.nom, k) },
              h("span", { class: "onum", text: String(k + 1) }),
              h("span", { class: "otext" }, h("b", { text: x.title }), h("small", { text: x.short }))))));
      } else {
        const msg = {
          title: "Твой человечек уже на экране — найди себя!",
          intro: "Церемония начинается. Смотри на большой экран 👀",
          stats: "Итоги года в цифрах — смотри на экран 📊",
          statsIntro: "Немного статистики… Смотри на экран 📊",
          dumpIntro: "Как мы поддерживаем себя",
          dumpTitle: "Как мы справляемся: смотри на экран",
          dumpPhotos: "Фото на экране 📸",
          team: "Знакомимся с HR-командой",
          awardIntro: "Переходим к награждению! Скоро голосуем 🏅",
          dump: "Как мы справляемся: смотри фото на экране",
          thanks: "Спасибо, что были с нами! С наступающим 🎄"
        }[s.type];
        body = h("section", { class: "watch" }, h("div", { class: "pill", text: s.title }), h("h1", { text: msg }), dogCanvas(st.slide, 7));
      }
      root.replaceChildren(
        header(),
        h("main", { class: "gmain" },
          h("div", { class: "meline" }, avatarCanvas(me.look, 4), h("b", { text: me.name }), h("button", { class: "link", onclick: openBuilder }, "изменить")),
          body),
        h("nav", { class: "reacts" }, REACTIONS.map((r) =>
          h("button", { onclick: (e) => react(r, e.currentTarget) }, h("span", { class: "em", text: r.emoji }), h("small", { text: r.label }))))
      );
    }
    async function vote(nom, k) {
      if (vstate(nom.id) !== "open") { toast("Голосование уже закрыто"); return; }
      try { await T.vote({ player_id: me.id, nomination: nom.id, option: k, updated_at: new Date().toISOString() }); if (navigator.vibrate) navigator.vibrate(30); }
      catch (e) { console.error(e); toast("Голос не дошёл — попробуйте ещё раз"); }
    }
    function react(r, btn) {
      const now = Date.now();
      if (now - lastReact < 700) return;
      lastReact = now;
      btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
      const f = h("div", { class: "gfloat", text: r.emoji });
      const rect = btn.getBoundingClientRect();
      f.style.left = rect.left + rect.width / 2 + "px"; f.style.top = rect.top + "px";
      document.body.append(f); setTimeout(() => f.remove(), 1200);
      T.reaction({ pid: me.id, kind: r.kind, ts: now }).catch(() => {});
    }
    function reaction() {}
    return { start, render, reaction, forget };
  })();

  // ---------- boot ----------
  async function main() {
    T = DEMO ? DemoTransport() : SupaTransport();
    try {
      const snap = await T.init(onEvent);
      store.players = snap.players || {}; store.votes = snap.votes || {}; store.kv = snap.kv || {};
    } catch (e) {
      console.error(e);
      $("#app").replaceChildren(h("div", { class: "fatal" }, h("h1", { text: "Не удалось подключиться" }), h("p", { text: String(e.message || e) }), h("p", { text: "Проверьте настройки Supabase в config.js" })));
      return;
    }
    (IS_HOST ? Host : Guest).start();
  }
  main();
})();
