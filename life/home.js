/* Home: a solid bar once you leave the hero, and sections that ease in. */
(() => {
  "use strict";
  const root = document.documentElement;
  const bar = document.getElementById("bar");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dock = document.querySelector(".dock");
  const hero = document.querySelector(".hero");
  const contact = document.getElementById("contact");
  const onScroll = () => {
    bar.classList.toggle("is-solid", scrollY > 40);
    if (!dock) return;
    // The dock appears once the hero's own buttons have scrolled away, and
    // steps aside at the contact section, which has the same buttons.
    const pastHero = hero.getBoundingClientRect().bottom < innerHeight * 0.35;
    const atContact = contact.getBoundingClientRect().top < innerHeight * 0.75;
    dock.classList.toggle("is-on", pastHero && !atContact);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (reduce || !("IntersectionObserver" in window)) return;
  root.classList.add("js");
  const targets = document.querySelectorAll(
    ".head, .service, .split__copy, .sprint li, .ledger, .record__img, .co, .why li, .story__inner, .contact__inner"
  );
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  targets.forEach((el, i) => {
    el.classList.add("reveal");
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io.observe(el);
  });
})();
