// Hexnex: conversación de ejemplo, barra al hacer scroll, hexágono 3D, titular cinético y revelado de secciones.
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // La conversación es visible por defecto; solo se anima si el visitante no pidió menos movimiento.
  const thread = document.querySelector('[data-thread]');
  if (thread && !reduceMotion && 'IntersectionObserver' in window) {
    const messages = Array.from(thread.children);
    thread.classList.add('is-armed');
    const observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      messages.forEach(function (msg, i) {
        setTimeout(function () { msg.classList.add('is-shown'); }, 250 + i * 650);
      });
    }, { threshold: 0.35 });
    observer.observe(thread);
  }

  // Hexágono 3D: capas de grosor detrás de la cara (decorativas, el hero se ve igual sin ellas).
  const hexBody = document.querySelector('[data-hex3d]');
  if (hexBody) {
    const LAYERS = 12;
    const fragment = document.createDocumentFragment();
    for (let z = LAYERS; z >= 1; z--) {
      const layer = document.createElement('span');
      layer.className = 'hex3d-layer';
      layer.style.setProperty('--z', z);
      fragment.appendChild(layer);
    }
    hexBody.prepend(fragment);

    // Inclinación siguiendo el puntero, solo con mouse.
    const graphic = hexBody.closest('.hero-graphic');
    const tilt = hexBody.parentElement;
    if (graphic && tilt && finePointer && !reduceMotion) {
      graphic.addEventListener('pointermove', function (event) {
        const box = graphic.getBoundingClientRect();
        const dx = (event.clientX - box.left) / box.width - 0.5;
        const dy = (event.clientY - box.top) / box.height - 0.5;
        tilt.style.setProperty('--tx', (dx * 30).toFixed(2) + 'deg');
        tilt.style.setProperty('--ty', (dy * -24).toFixed(2) + 'deg');
      });
      graphic.addEventListener('pointerleave', function () {
        tilt.style.setProperty('--tx', '0deg');
        tilt.style.setProperty('--ty', '0deg');
      });
    }
  }

  // Titular cinético: cada palabra se enciende según avanza el scroll sobre el bloque.
  const kinetic = document.querySelector('[data-kinetic]');
  const impact = kinetic ? kinetic.closest('.impact') : null;
  let words = [];
  if (kinetic) {
    words = splitWords(kinetic);
    if (!reduceMotion) kinetic.classList.add('is-kinetic');
  }

  function splitWords(root) {
    const result = [];
    Array.from(root.childNodes).forEach(function (node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            fragment.appendChild(document.createTextNode(part));
            return;
          }
          const span = document.createElement('span');
          span.className = 'kw';
          span.textContent = part;
          fragment.appendChild(span);
          result.push(span);
        });
        node.replaceWith(fragment);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        result.push.apply(result, splitWords(node));
      }
    });
    return result;
  }

  // Revelado de secciones: los grupos entran escalonados y luego se limpian las clases.
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const groups = [
      '.offer-head > *', '.offer-row',
      '.feats h2', '.feat-grid li',
      '.works-head > *', '.folio-card', '.works-note',
      '.band-inner',
      '.steps-head > *', '.method li',
      '.faq-item',
      '.privacy',
      '.back-inner > *'
    ];
    const revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        revealObserver.unobserve(entry.target);
        entry.target.classList.add('is-in');
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    groups.forEach(function (selector) {
      Array.from(document.querySelectorAll(selector)).forEach(function (el, i) {
        if (el.getBoundingClientRect().top < window.innerHeight) return; // ya visible al cargar
        el.style.setProperty('--d', (Math.min(i, 5) * 0.09).toFixed(2) + 's');
        el.classList.add('rv');
        el.addEventListener('transitionend', function done(event) {
          if (event.target !== el || event.propertyName !== 'transform') return;
          el.removeEventListener('transitionend', done);
          el.classList.remove('rv', 'is-in');
          el.style.removeProperty('--d');
        });
        revealObserver.observe(el);
      });
    });
  }

  const bar = document.querySelector('.bar');
  let ticking = false;

  function updateOnScroll() {
    ticking = false;
    if (bar) bar.classList.toggle('is-scrolled', window.scrollY > 8);
    if (impact && !reduceMotion) {
      const box = impact.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = Math.min(1, Math.max(0, (vh - box.top) / (vh + box.height)));
      impact.style.setProperty('--p', progress.toFixed(3));
      // Las palabras se encienden entre el 25 % y el 55 % del recorrido del bloque por la pantalla.
      const lit = Math.min(1, Math.max(0, (progress - 0.25) / 0.3));
      const count = Math.round(lit * words.length);
      words.forEach(function (word, i) { word.classList.toggle('is-lit', i < count); });
    }
  }
  window.addEventListener('scroll', function () {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateOnScroll);
    }
  }, { passive: true });
  window.addEventListener('resize', updateOnScroll);
  updateOnScroll();
})();
