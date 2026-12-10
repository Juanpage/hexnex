// Hexnex v2: portada 3D con el embudo de clientes (propuestas/embudo.js).
// Los visitantes caen por el embudo, atraviesan un anillo por servicio y salen convertidos en clientes.
// Es decorativa: el texto y los enlaces funcionan igual sin WebGL o si el visitante pidió menos movimiento.
// Las escenas anteriores (pulpos, propuestas a/b/c, panal) quedaron archivadas fuera del sitio.

const hero = document.querySelector('[data-hero3d]');
const canvas = hero ? hero.querySelector('.h3d-canvas') : null;
const chips = hero ? Array.from(hero.querySelectorAll('.h3d-services a')) : [];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
// Misma regla que hero3d.css: en celular y tablet vertical la escena va arriba del texto.
const STACKED = window.matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)');

if (hero && canvas) {
  if (document.readyState === 'complete') scheduleStart();
  else window.addEventListener('load', scheduleStart, { once: true });
}

function scheduleStart() {
  if ('requestIdleCallback' in window) window.requestIdleCallback(startScene, { timeout: 1200 });
  else setTimeout(startScene, 200);
}

async function startScene() {
  try {
    if (!hasWebGL()) throw new Error('el navegador no tiene WebGL');
    const THREE = await import('./vendor/three.module.min.js');
    const mod = await import('./propuestas/embudo.js?v=20261210p');
    mod.default(THREE, { hero, canvas, chips, reduceMotion, finePointer, STACKED });
  } catch (error) {
    hero.classList.add('is-static');
    console.warn('Hexnex 3D:', error.message);
  }
}

function hasWebGL() {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch (error) {
    return false;
  }
}
