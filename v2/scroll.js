// Hexnex v2: animaciones sincronizadas con el scroll (vanilla, sin librerías).
// Cada efecto lee la posición del elemento en pantalla y escribe variables CSS (--p, --e, --bp...).
// Con "reducir movimiento" no se arma nada: la página queda completa y quieta.
(function () {
  const root = document.documentElement;
  const bar = document.querySelector('.bar');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function updateBar() {
    if (bar) bar.classList.toggle('is-scrolled', window.scrollY > 8);
  }

  if (reduceMotion) {
    root.classList.add('no-motion');
    window.addEventListener('scroll', updateBar, { passive: true });
    updateBar();
    return;
  }
  root.classList.add('js-motion');

  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const vh = () => window.innerHeight;

  // 0 cuando el borde superior del elemento entra por abajo (from) y 1 cuando llega a (to); fracciones de la pantalla.
  function enter(el, from, to) {
    const top = el.getBoundingClientRect().top;
    return clamp01((vh() * from - top) / (vh() * (from - to)));
  }
  // 0 cuando el elemento aparece por abajo y 1 cuando termina de salir por arriba.
  function through(el) {
    const r = el.getBoundingClientRect();
    return clamp01((vh() - r.top) / (vh() + r.height));
  }

  // Envuelve cada palabra de un elemento, conservando los <span> internos (como .accent).
  function splitWords(el, makeWord) {
    const words = [];
    Array.from(el.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { fragment.appendChild(document.createTextNode(part)); return; }
          const word = makeWord(part, words.length);
          fragment.appendChild(word.outer);
          words.push(word.inner);
        });
        node.replaceWith(fragment);
      } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'svg') {
        const inner = splitWords(node, (text, i) => makeWord(text, words.length + i));
        words.push(...inner);
      }
    });
    return words;
  }

  // ---------- títulos cinéticos ----------
  const headings = Array.from(document.querySelectorAll('main .display-2, .band h2, .back h2'));
  headings.forEach((h) => {
    h.classList.add('kt');
    splitWords(h, (text, i) => {
      const outer = document.createElement('span');
      outer.className = 'w';
      const inner = document.createElement('span');
      inner.className = 'wi';
      inner.style.setProperty('--i', i);
      inner.textContent = text;
      outer.appendChild(inner);
      return { outer, inner };
    });
  });

  // ---------- párrafos que se encienden ----------
  function splitLit(el) {
    return splitWords(el, (text) => {
      const span = document.createElement('span');
      span.className = 'kw';
      span.textContent = text;
      return { outer: span, inner: span };
    });
  }
  const litParagraphs = Array.from(document.querySelectorAll('.offer-head p, .works-head p')).map((el) => {
    el.classList.add('kp');
    return { el, words: splitLit(el) };
  });

  // Titular del bloque 24 h (usa los estilos .is-kinetic de la portada)
  const kinetic = document.querySelector('[data-kinetic]');
  const kineticWords = kinetic ? splitLit(kinetic) : [];
  if (kinetic) kinetic.classList.add('is-kinetic');
  const impact = document.querySelector('.impact');
  const counters = Array.from(document.querySelectorAll('[data-count-to]'));

  // ---------- servicios ----------
  const story = document.querySelector('.svc-story');
  const rows = story ? Array.from(story.querySelectorAll('.offer-row')) : [];
  const uis = story ? Array.from(story.querySelectorAll('.ui')) : [];
  const svcNum = story ? story.querySelector('.svc-num') : null;
  const rail = story ? story.querySelector('.svc-rail') : null;
  let activeService = -1;

  // ---------- pasos ----------
  const method = document.querySelector('.method');
  const steps = method ? Array.from(method.children) : [];

  // ---------- trabajos ----------
  const cards = Array.from(document.querySelectorAll('.folio-card'));
  const thread = document.querySelector('[data-thread]');
  const threadMsgs = thread ? Array.from(thread.children) : [];
  if (thread) thread.classList.add('is-armed');

  // ---------- transiciones ----------
  const opening = Array.from(document.querySelectorAll('.impact, .back'));
  const bandInner = document.querySelector('.band-inner');

  // ---------- apariciones por IntersectionObserver ----------
  const revealOnce = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      revealOnce.unobserve(entry.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });

  headings.forEach((h) => revealOnce.observe(h));
  Array.from(document.querySelectorAll('.feat-grid li')).forEach((li, i) => {
    li.style.setProperty('--i', i);
    revealOnce.observe(li);
  });
  const generic = ['.impact-label', '.impact-foot', '.works-note', '.steps-head p', '.faq-item', '.privacy', '.back-side'];
  generic.forEach((selector) => {
    Array.from(document.querySelectorAll(selector)).forEach((el, i) => {
      if (el.getBoundingClientRect().top < vh()) return;
      el.classList.add('rv2');
      el.style.setProperty('--i', Math.min(i, 5));
      revealOnce.observe(el);
    });
  });

  // ---------- bucle de scroll ----------
  let ticking = false;
  function update() {
    ticking = false;
    updateBar();
    root.style.setProperty('--sy', window.scrollY.toFixed(1));

    headings.forEach((h) => {
      h.style.setProperty('--p', through(h).toFixed(3));
      h.style.setProperty('--fill', enter(h, 0.95, 0.45).toFixed(3));
    });

    litParagraphs.forEach(({ el, words }) => {
      const count = Math.round(enter(el, 0.95, 0.5) * words.length);
      words.forEach((w, i) => w.classList.toggle('is-lit', i < count));
    });

    if (impact) {
      const p = through(impact);
      impact.style.setProperty('--p', p.toFixed(3));
      const lit = clamp01((p - 0.22) / 0.3);
      const count = Math.round(lit * kineticWords.length);
      kineticWords.forEach((w, i) => w.classList.toggle('is-lit', i < count));
    }
    counters.forEach((c) => {
      const target = Number(c.dataset.countTo);
      const host = c.closest('section') || c;
      c.textContent = String(Math.round(target * enter(host, 0.85, 0.35)));
    });

    if (story && rows.length) {
      const mid = vh() * 0.55;
      let active = 0;
      rows.forEach((row, i) => { if (row.getBoundingClientRect().top < mid) active = i; });
      rows.forEach((row, i) => row.classList.toggle('is-active', i === active));
      uis.forEach((ui, i) => {
        ui.classList.toggle('is-active', i === active);
        let bp = i < active ? 1 : 0;
        if (i === active) {
          const r = rows[i].getBoundingClientRect();
          bp = clamp01((vh() * 0.95 - r.top) / (r.height * 0.75));
        }
        ui.style.setProperty('--bp', bp.toFixed(3));
      });
      if (active !== activeService) {
        activeService = active;
        if (svcNum) {
          svcNum.textContent = String(active + 1).padStart(2, '0');
          svcNum.classList.remove('is-flip');
          void svcNum.offsetWidth;
          svcNum.classList.add('is-flip');
        }
      }
      if (rail) {
        const r = story.getBoundingClientRect();
        rail.style.setProperty('--total', clamp01((vh() * 0.55 - r.top) / Math.max(1, r.height - vh() * 0.3)).toFixed(3));
      }
    }

    if (method) {
      const p = enter(method, 0.85, 0.35);
      method.style.setProperty('--p', p.toFixed(3));
      steps.forEach((li, i) => li.classList.toggle('is-on', p >= (i / Math.max(1, steps.length - 1)) * 0.98));
    }

    cards.forEach((card) => {
      const img = card.querySelector('.shot img');
      if (!img) return;
      const shot = img.parentElement;
      const range = Math.max(0, img.offsetHeight - shot.clientHeight);
      const p = clamp01((through(card) - 0.15) / 0.7);
      img.style.setProperty('--shift', (range * p).toFixed(1));
    });
    if (thread) {
      const host = thread.closest('.folio-card') || thread;
      const count = Math.floor(enter(host, 0.9, 0.3) * threadMsgs.length + 0.001);
      threadMsgs.forEach((m, i) => m.classList.toggle('is-shown', i < count));
    }

    opening.forEach((el) => el.style.setProperty('--e', enter(el, 1, 0.55).toFixed(3)));
    if (bandInner) bandInner.style.setProperty('--e', enter(bandInner, 1, 0.6).toFixed(3));
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestUpdate);
  update();
})();
