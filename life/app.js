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
  const fade = (el, o) => { if (el) el.style.opacity = o >= 1 ? "" : o.toFixed(3); };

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
    [l.plate, l.word, l.mid, l.fig, l.front].forEach((el) => { clip(el, 1); fade(el, 1); });
  }

  let live = -1, sideNow = "";
  function frame() {
    queued = false;
    ptr.x += (ptr.tx - ptr.x) * 0.08;
    ptr.y += (ptr.ty - ptr.y) * 0.08;
    const moving = Math.abs(ptr.tx - ptr.x) > 0.002 || Math.abs(ptr.ty - ptr.y) > 0.002;

    const y = scrollY;
    // Which scene owns the stage, and are we inside a change?
    let k = 0;
    for (let i = 0; i < N; i++) if (tops[i] <= y + vh * 0.55) k = i;
    let from = -1, to = -1, t = 0;
    if (!reduce.matches) {
      for (let i = 1; i < N; i++) {
        const a = tops[i] - vh * 0.92, b = tops[i] - vh * 0.18;
        if (y > a && y < b) { from = i - 1; to = i; t = (y - a) / (b - a); break; }
      }
    }
    const base = to >= 0 ? from : k;

    for (let i = 0; i < N; i++) setOn(i, i === base || i === to);
    [base - 1, base, base + 1, base + 2].forEach((i) => i >= 0 && i < N && load(i));

    const prog = (i) => clamp((y - (tops[i] - vh)) / (heights[i] + vh));
    reset(base);
    place(base, prog(base));

    let seamX = -1, seamFigX = -1, seamO = 0;
    if (to >= 0) {
      const inc = L[to];
      place(to, prog(to));
      if (to === QUIET) {
        // The room empties: people and Jack leave, then the house lights come up.
        const out = 1 - ease(clamp(t / 0.55));
        fade(L[from].mid, out);
        fade(L[from].fig, out);
        fade(inc.plate, ease(clamp((t - 0.4) / 0.6)));
        clip(inc.plate, 1);
      } else {
        const pRoom = ease(t);
        const pFig = ease(clamp((t - 0.16) / 0.72));
        clip(inc.plate, pRoom);
        clip(inc.word, pRoom);
        clip(inc.mid, ease(clamp(t * 1.08)));
        clip(inc.fig, pFig);
        clip(inc.front, ease(clamp(t * 1.12)));
        [inc.plate, inc.word, inc.mid, inc.fig, inc.front].forEach((el) => fade(el, 1));
        seamX = pRoom * vw;
        seamFigX = pFig * vw;
        seamO = Math.sin(Math.PI * clamp(t)) * 1.4;
      }
    }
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

  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", measure);
  reduce.addEventListener?.("change", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.querySelector("main"));

  /* ------------------------------------------------------------ start -- */
  measure();
  const intro = load(0);
  load(1);
  const reveal = () => requestAnimationFrame(() => document.body.classList.remove("is-loading"));
  Promise.race([intro, new Promise((r) => setTimeout(r, 2600))]).then(reveal);
  document.fonts?.ready.then(measure);
})();
