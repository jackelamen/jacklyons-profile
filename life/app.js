/* =====================================================================
   The quick-change stage.

   Every <section class="scene"> in <main> has a matching .set on the
   fixed stage. Scrolling across a scene boundary drags an amber seam over
   the stage: the room changes first, then Jack's costume, on separate
   planes at separate speeds. Park the scroll mid-change and he stands
   split between two lives.

   The one exception is the intermission (s08): no seam. The audience and
   Jack fade out of the FAME room, and the empty venue comes up after.
   ===================================================================== */
(() => {
  "use strict";

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 860px)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const scenes = $$("main .scene");
  const sets = $$(".stage .set");
  const seam = $("#seam");
  const scrim = $("#scrim");
  const castList = $("#castList");
  const castLinks = $$("[data-cast]");
  const peakWords = $$(".peak__head span");
  const N = scenes.length;
  const QUIET = scenes.findIndex((s) => s.id === "s08");
  const PEAK = scenes.findIndex((s) => s.id === "s04");
  // The pivot is the forced turn after FAME closes: into the year of relearning.
  const PIVOT = scenes.findIndex((s) => s.id === "s08b");
  const turn = $("#turn");
  const turnA = $(".turn__line--a"), turnB = $(".turn__line--b");
  const turnTitle = $(".turn__title"), turnFrom = $(".turn__from"), turnTo = $(".turn__to");

  // A second, shorter seam that rides on Jack's plane, trailing the room's.
  const seamFig = seam.cloneNode();
  seamFig.removeAttribute("id");
  seamFig.classList.add("seam--fig");
  seam.after(seamFig);
  Object.assign(seamFig.style, { top: "16svh", width: "2px", marginLeft: "-1px" });

  const L = sets.map((set) => ({
    set,
    plate: $(".L-plate", set),
    word: $(".L-word", set),
    mid: $(".L-mid", set),
    fig: $(".L-fig", set),
    front: $(".L-front", set),
    loaded: false,
    on: false,
  }));

  /* ---------------------------------------------------------- loading -- */
  const assetUrl = (key) => `life/assets/s/${key}${phone.matches ? "-m" : ""}.webp`;
  function load(i) {
    const l = L[i];
    if (!l || l.loaded) return Promise.resolve();
    l.loaded = true;
    return Promise.all(
      $$("img[data-src]", l.set).map((img) => new Promise((res) => {
        img.decoding = "async";
        img.onload = img.onerror = res;
        img.src = assetUrl(img.dataset.src);
      }))
    );
  }

  /* ---------------------------------------------------------- measure -- */
  let tops = [], heights = [], vh = innerHeight, vw = innerWidth;
  function measure() {
    vh = innerHeight; vw = innerWidth;
    const y = scrollY;
    tops = scenes.map((s) => s.getBoundingClientRect().top + y);
    heights = scenes.map((s) => s.offsetHeight);
    request();
  }

  /* ---------------------------------------------------------- pointer -- */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener("pointermove", (e) => {
    if (!finePointer.matches || reduce.matches) return;
    ptr.tx = (e.clientX / vw) * 2 - 1;
    ptr.ty = (e.clientY / vh) * 2 - 1;
    request();
  }, { passive: true });

  /* ----------------------------------------------------------- render -- */
  const tf = (el, x, y, s = 1) => {
    if (el) el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
  };
  const clip = (el, p) => {
    if (!el) return;
    el.style.clipPath = p >= 1 ? "none" : `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`;
  };
  // The outgoing costume: only the part still right of the figure seam shows.
  const clipL = (el, p) => {
    if (!el) return;
    el.style.clipPath = p <= 0 ? "none" : `inset(0 0 0 ${(p * 100).toFixed(2)}%)`;
  };
  const z = (el, v) => { if (el) el.style.zIndex = v; };
  const fade = (el, o) => { if (el) el.style.opacity = o >= 1 ? "" : o.toFixed(3); };
  // Opens from the centre line outwards, top and bottom at once.
  const clipV = (el, q) => {
    if (!el) return;
    const e = ((1 - q) * 50).toFixed(2);
    el.style.clipPath = q >= 1 ? "none" : `inset(${e}% 0 ${e}% 0)`;
  };

  function setOn(i, on) {
    if (L[i].on === on) return;
    L[i].on = on;
    L[i].set.classList.toggle("is-on", on);
  }

  // Depth: each plane drifts at its own rate through the scene, and leans a
  // little against the pointer. Nearer planes move further.
  function place(i, u) {
    const l = L[i];
    const still = reduce.matches;
    const d = still ? 0 : 0.5 - u;
    const px = still ? 0 : ptr.x, py = still ? 0 : ptr.y;
    tf(l.plate, px * -10, d * 0.04 * vh + py * -6, 1 + (still ? 0 : (1 - u) * 0.035));
    tf(l.mid, px * -18, d * 0.08 * vh + py * -8);
    if (l.word) {
      const s = i === PEAK && !still ? 0.84 + 0.26 * u : 1;
      tf(l.word, px * -24, d * 0.16 * vh, s);
    }
    tf(l.fig, px * 12, d * 0.025 * vh + py * 4, 1 + (still ? 0 : u * 0.025));
    tf(l.front, px * 30, d * 0.14 * vh + py * 10);
  }

  function reset(i) {
    const l = L[i];
    [l.plate, l.word, l.mid, l.fig, l.front].forEach((el) => { clip(el, 1); fade(el, 1); z(el, ""); });
    if (l.plate) l.plate.style.filter = "";
  }

  // The stage follows the scroll with a short glide, so a fast flick plays
  // the change through instead of jumping across it. A long jump (a cast
  // link, the keyboard End key) cuts most of the way and glides the rest.
  let ys = scrollY, lastT = 0;
  let live = -1, sideNow = "";
  function frame(now) {
    queued = false;
    const target = scrollY;
    const dt = lastT ? Math.min(64, now - lastT) : 16.7;
    lastT = now;
    if (reduce.matches) ys = target;
    else {
      if (Math.abs(target - ys) > vh * 3) ys = target - Math.sign(target - ys) * vh * 0.6;
      ys += (target - ys) * (1 - Math.pow(1 - 0.17, dt / 16.7));
      if (Math.abs(target - ys) < 0.5) ys = target;
    }
    const gliding = ys !== target;
    ptr.x += (ptr.tx - ptr.x) * 0.08;
    ptr.y += (ptr.ty - ptr.y) * 0.08;
    const moving = gliding || Math.abs(ptr.tx - ptr.x) > 0.002 || Math.abs(ptr.ty - ptr.y) > 0.002;

    const y = ys;
    // Which scene owns the stage, and are we inside a change?
    let k = 0;
    for (let i = 0; i < N; i++) if (tops[i] <= y + vh * 0.55) k = i;
    let from = -1, to = -1, t = 0;
    if (!reduce.matches) {
      for (let i = 1; i < N; i++) {
        // The pivot out of FAME gets the longest, slowest change on the page.
        const a = tops[i] - vh * (i === PIVOT ? 1.7 : 0.92), b = tops[i] - vh * (i === PIVOT ? 0.1 : 0.18);
        if (y > a && y < b) { from = i - 1; to = i; t = (y - a) / (b - a); break; }
      }
    }
    const base = to >= 0 ? from : k;

    for (let i = 0; i < N; i++) setOn(i, i === base || i === to);
    [base - 1, base, base + 1, base + 2, base + 3].forEach((i) => i >= 0 && i < N && load(i));

    const prog = (i) => clamp((y - (tops[i] - vh)) / (heights[i] + vh));
    reset(base);
    place(base, prog(base));

    let seamX = -1, seamFigX = -1, seamO = 0, turnOn = false;
    if (to >= 0) {
      const inc = L[to];
      reset(to);
      place(to, prog(to));
      if (to === QUIET) {
        // The room empties: people and Jack leave, then the house lights come up.
        const out = 1 - ease(clamp(t / 0.55));
        fade(L[from].mid, out);
        fade(L[from].fig, out);
        fade(inc.plate, ease(clamp((t - 0.4) / 0.6)));
        clip(inc.plate, 1);
      } else if (to === PIVOT) {
        // The pivot. The empty room drains and goes dark, one amber line is drawn
        // across it, then the line splits and opens onto the new world.
        turnOn = true;
        const dark = ease(clamp(t / 0.22));
        L[from].plate.style.filter = `brightness(${(1 - 0.78 * dark).toFixed(3)}) saturate(${(1 - dark).toFixed(3)})`;
        const draw = ease(clamp((t - 0.14) / 0.3));
        const open = ease(clamp((t - 0.5) / 0.38));
        const rise = ease(clamp((t - 0.62) / 0.38));
        clipV(inc.plate, open);
        clipV(inc.mid, open);
        // Jack fades up whole once the room is open: no band across him.
        clipV(inc.fig, 1);
        clipV(inc.front, 1);
        fade(inc.front, rise);
        fade(inc.plate, open > 0 ? 1 : 0);
        fade(inc.mid, open > 0 ? 1 : 0);
        fade(inc.fig, rise);
        if (inc.fig && !reduce.matches) inc.fig.style.transform += ` translate3d(0, ${((1 - rise) * 0.07 * vh).toFixed(1)}px, 0)`;
        const lineO = 1 - ease(clamp((t - 0.86) / 0.14));
        turnA.style.transform = `translate3d(0, ${(-open * 0.5 * vh).toFixed(1)}px, 0) scaleX(${draw.toFixed(4)})`;
        turnB.style.transform = `translate3d(0, ${(open * 0.5 * vh).toFixed(1)}px, 0) scaleX(${draw.toFixed(4)})`;
        turnA.style.opacity = turnB.style.opacity = lineO.toFixed(3);
        const words = clamp((t - 0.22) / 0.16) * (1 - clamp((t - 0.52) / 0.14));
        turnTitle.style.opacity = words.toFixed(3);
        turnTitle.style.transform = `translate3d(0, ${((1 - clamp((t - 0.22) / 0.16)) * 24 - open * 0.5 * vh).toFixed(1)}px, 0)`;
        turnFrom.style.opacity = (clamp((t - 0.26) / 0.14) * (1 - clamp((t - 0.5) / 0.12))).toFixed(3);
        turnTo.style.opacity = (clamp((t - 0.34) / 0.14) * (1 - clamp((t - 0.56) / 0.12))).toFixed(3);
      } else {
        const pRoom = ease(t);
        const pFig = ease(clamp((t - 0.16) / 0.72));
        clip(inc.plate, pRoom);
        clip(inc.word, pRoom);
        clip(inc.mid, ease(clamp(t * 1.08)));
        clip(inc.fig, pFig);
        clip(inc.front, ease(clamp(t * 1.12)));
        // Split costume: the old Jack keeps standing in the new room until
        // the figure seam reaches him, then the new Jack replaces him.
        const out = L[from];
        z(out.fig, 3); z(out.front, 3);
        clipL(out.fig, pFig); clipL(out.front, pFig);
        z(inc.fig, 4); z(inc.front, 5);
        seamX = pRoom * vw;
        seamFigX = pFig * vw;
        seamO = Math.sin(Math.PI * clamp(t)) * 1.4;
      }
    }
    if (turn) turn.style.visibility = turnOn ? "visible" : "hidden";
    if (seamX >= 0) {
      seam.style.transform = `translate3d(${seamX.toFixed(1)}px,0,0)`;
      seamFig.style.transform = `translate3d(${seamFigX.toFixed(1)}px,0,0)`;
      seam.style.opacity = clamp(seamO).toFixed(3);
      seamFig.style.opacity = clamp(seamO * (seamFigX > 2 && seamFigX < vw - 2 ? 1 : 0)).toFixed(3);
    } else {
      seam.style.opacity = "0";
      seamFig.style.opacity = "0";
    }

    // The peak: "Make some noise" lands one word at a time.
    if (PEAK >= 0 && peakWords.length) {
      const local = reduce.matches ? 1 : clamp((y - tops[PEAK] + vh * 0.35) / (vh * 0.7));
      peakWords.forEach((w, j) => w.style.setProperty("--k", clamp(local * 3 - j).toFixed(3)));
    }

    // Chrome follows whoever holds the stage at the midpoint of a change.
    const owner = to >= 0 && t > 0.5 ? to : base;
    const side = scenes[owner].dataset.side || "left";
    if (side !== sideNow) { scrim.dataset.side = side; sideNow = side; }
    if (owner !== live) {
      live = owner;
      castLinks.forEach((a, i) => {
        a.classList.toggle("is-live", i === owner);
        a.classList.toggle("is-past", i < owner);
        if (i === owner) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current");
      });
      const a = castLinks[owner];
      if (a && castList) {
        const left = a.offsetLeft - castList.clientWidth / 2 + a.offsetWidth / 2;
        castList.scrollTo({ left: Math.max(0, left), behavior: reduce.matches ? "auto" : "smooth" });
      }
    }

    if (moving) request();
  }

  let queued = false;
  function request() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }
  function snap() { ys = scrollY; request(); }

  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", () => { measure(); snap(); });
  reduce.addEventListener?.("change", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.querySelector("main"));

  /* ------------------------------------------------------------ start -- */
  measure();
  const intro = load(0);
  load(1);
  const reveal = () => requestAnimationFrame(() => document.body.classList.remove("is-loading"));
  Promise.race([intro, new Promise((r) => setTimeout(r, 2600))]).then(reveal);
  // Then fetch the rest of the cast in order, one scene at a time, so a fast
  // scroll never reaches a room that has not arrived yet.
  intro.then(async () => {
    for (let i = 1; i < N; i++) await load(i);
  });
  document.fonts?.ready.then(measure);
})();
