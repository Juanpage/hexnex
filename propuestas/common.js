// Base de la escena de la portada (embudo.js): render, luz, encuadre, ciclo de servicios,
// puntero, scroll, pausa fuera de pantalla y movimiento reducido.

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const NAVY = 0x0e2358;
export const BLUE = 0x0073fe;
export const DEEP = 0x0240af;
export const CYAN = 0x00cdea;

// opts.post: clases de postprocesado ya cargadas ({ EffectComposer, RenderPass, UnrealBloomPass, SMAAPass, OutputPass }).
export function runScene(THREE, ctx, build, opts = {}) {
  const { hero, canvas, chips, reduceMotion, finePointer, STACKED } = ctx;
  const small = window.matchMedia('(max-width: 760px)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  // Con postprocesado: Neutral (Khronos PBR Neutral) conserva los colores del modelo y de marca;
  // AgX los lavaba en la prueba. Lo aplica OutputPass al final de la cadena.
  renderer.toneMapping = opts.post ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const BASE_Z = 11;
  camera.position.set(0, 0, BASE_Z);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio(THREE), 0.03).texture;
  scene.add(new THREE.AmbientLight(0x3355aa, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 5, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x00cdea, 1.2);
  rim.position.set(-6, 2, -4);
  scene.add(rim);

  // Postprocesado: escena → brillo (bloom) → bordes suaves (SMAA) → color final (OutputPass)
  let composer = null;
  let bloom = null;
  if (opts.post) {
    const P = opts.post;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
    composer = new P.EffectComposer(renderer, target);
    composer.addPass(new P.RenderPass(scene, camera));
    bloom = new P.UnrealBloomPass(new THREE.Vector2(256, 256), small ? 0.32 : 0.4, 0.55, 0.82);
    composer.addPass(bloom);
    if (small) composer.addPass(new P.SMAAPass());
    composer.addPass(new P.OutputPass());
  }

  const rig = new THREE.Group();
  scene.add(rig);
  const rigBase = new THREE.Vector3();
  let rigScale = 1;

  const api = build(THREE, { scene, rig, camera, renderer, small });
  const INTRO = api.intro || 2.4;
  const SLOT = 3.6;
  const state = {
    time: 0, dt: 0, intro: 0, active: -1, slotT: 0, scroll: 0,
    pointer: new THREE.Vector2(), pointerSmooth: new THREE.Vector2()
  };

  function layout() {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * BASE_Z;
    const visW = visH * camera.aspect;
    const [bw, bh] = api.size;
    if (!STACKED.matches) {
      rigScale = Math.min(1.15, (visW * 0.5) / bw, (visH * 0.86) / bh);
      // La escena queda al centro de la cámara y se corre a la derecha desplazando el encuadre
      // (como el descentrado de una lente): sin esto, al estar fuera del eje, la perspectiva
      // la deformaba y la hacía ver ladeada.
      rigBase.set(0, -(api.center || 0) * rigScale, 0);
      camera.setViewOffset(w, h, -w * 0.23, 0, w, h);
    } else {
      camera.clearViewOffset();
      // La escena ocupa el alto que deja libre hero3d.css (30svh, o 24svh en celulares bajos)
      const sceneShare = window.innerHeight <= 700 ? 0.21 : 0.28;
      rigScale = Math.min(1, (visW * 0.92) / bw, (visH * sceneShare) / bh);
      rigBase.set(0, visH * 0.5 - (bh / 2) * rigScale - visH * 0.025 - (api.center || 0) * rigScale, 0);
    }
  }
  window.addEventListener('resize', () => { layout(); if (reduceMotion) simulate(0); });
  layout();

  if (finePointer && !reduceMotion) {
    window.addEventListener('pointermove', (e) => {
      state.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    }, { passive: true });
  }
  let scrollTarget = 0;
  const readScroll = () => { scrollTarget = clamp01(window.scrollY / Math.max(1, hero.offsetHeight)); };
  window.addEventListener('scroll', readScroll, { passive: true });
  readScroll();
  state.scroll = scrollTarget;

  let lastActive = -2;
  function simulate(dt) {
    state.time += dt;
    state.dt = dt;
    state.intro = clamp01(state.time / INTRO);
    state.pointerSmooth.lerp(state.pointer, 0.05);
    // Scroll amortiguado: la escena sigue al scroll con inercia, sin saltos
    state.scroll = dt > 0 ? lerp(state.scroll, scrollTarget, 1 - Math.exp(-dt * 8)) : scrollTarget;
    const cycle = state.time - INTRO;
    state.active = cycle < 0 ? -1 : Math.floor(cycle / SLOT) % 4;
    state.slotT = cycle < 0 ? 0 : (cycle % SLOT) / SLOT;
    if (state.active !== lastActive) {
      chips.forEach((chip, i) => chip.classList.toggle('is-active', i === state.active));
      lastActive = state.active;
    }
    api.update(state);
    rig.position.copy(rigBase).add(new THREE.Vector3(0, state.scroll * 1.4, 0));
    rig.scale.setScalar(rigScale * (1 - state.scroll * 0.15));
    camera.position.x = state.pointerSmooth.x * 0.6;
    camera.position.y = -state.pointerSmooth.y * 0.4;
    camera.position.z = BASE_Z + state.scroll * 2.5;
    camera.lookAt(0, 0, 0);
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    if (!hero.classList.contains('is-ready')) hero.classList.add('is-ready');
  }

  if (new URLSearchParams(window.location.search).has('debug')) {
    window.hexnexDebug = {
      advance(seconds, step = 1 / 60) {
        const start = performance.now();
        let frames = 0;
        for (let x = 0; x < seconds; x += step) { simulate(step); frames++; }
        return { msPerFrame: +((performance.now() - start) / frames).toFixed(2), time: +state.time.toFixed(2), active: state.active };
      }
    };
  }

  const control = { renderNow: () => simulate(0) };
  if (reduceMotion) {
    state.time = INTRO + SLOT * 0.5;
    simulate(0);
    return control;
  }

  let visible = true;
  let raf = 0;
  let last = performance.now();
  function frame() {
    const now = performance.now();
    simulate(Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(frame);
  }
  function toggle() {
    const run = visible && !document.hidden;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; toggle(); }).observe(hero);
  document.addEventListener('visibilitychange', toggle);
  toggle();
  return control;
}

// Estudio de luz: paneles emisivos que dan reflejos limpios al metal y al vidrio.
function studio(THREE) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x050b1f);
  const panel = (color, intensity, w, h, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    s.add(m);
  };
  panel(0xffffff, 3, 6, 2, [0, 6, 4], [0, 0, 0]);
  panel(0x00cdea, 2.2, 2, 8, [-7, 0, 1], [0, 0, 0]);
  panel(0x0073fe, 2.2, 2, 8, [7, 1, -2], [0, 0, 0]);
  panel(0xffffff, 1.2, 8, 1, [0, -5, 5], [0, 0, 0]);
  return s;
}

// Textura de brillo suave para partículas
export function glowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(190,245,255,0.8)');
  grad.addColorStop(1, 'rgba(0,205,234,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Hexágono plano (vértices en punta arriba) como THREE.Shape
export function hexShape(THREE, r, cornerRound = 0) {
  const shape = new THREE.Shape();
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 3;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  if (!cornerRound) {
    shape.setFromPoints(pts);
    return shape;
  }
  for (let i = 0; i < 6; i++) {
    const p = pts[i];
    const prev = pts[(i + 5) % 6];
    const next = pts[(i + 1) % 6];
    const a = p.clone().lerp(prev, cornerRound);
    const b = p.clone().lerp(next, cornerRound);
    if (i === 0) shape.moveTo(a.x, a.y);
    else shape.lineTo(a.x, a.y);
    shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  shape.closePath();
  return shape;
}

// Íconos de línea de los cuatro servicios, dibujados en un canvas
export function serviceIcon(THREE, kind, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.strokeStyle = '#bff6ff';
  g.fillStyle = '#bff6ff';
  g.lineWidth = size * 0.045;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const u = size / 100;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x * u, y * u, w * u, h * u, r * u); g.stroke(); };
  if (kind === 'web') {
    rr(18, 24, 64, 52, 7);
    g.beginPath(); g.moveTo(18 * u, 38 * u); g.lineTo(82 * u, 38 * u); g.stroke();
    [27, 34, 41].forEach((x) => { g.beginPath(); g.arc(x * u, 31 * u, 2.2 * u, 0, Math.PI * 2); g.fill(); });
    g.beginPath(); g.moveTo(28 * u, 52 * u); g.lineTo(58 * u, 52 * u); g.moveTo(28 * u, 63 * u); g.lineTo(48 * u, 63 * u); g.stroke();
  } else if (kind === 'chat') {
    g.beginPath();
    g.roundRect(18 * u, 22 * u, 64 * u, 44 * u, 12 * u);
    g.moveTo(32 * u, 66 * u); g.lineTo(26 * u, 80 * u); g.lineTo(44 * u, 66 * u);
    g.stroke();
    [36, 50, 64].forEach((x) => { g.beginPath(); g.arc(x * u, 44 * u, 3.4 * u, 0, Math.PI * 2); g.fill(); });
  } else if (kind === 'system') {
    g.beginPath(); g.moveTo(20 * u, 80 * u); g.lineTo(82 * u, 80 * u); g.stroke();
    [[26, 56], [42, 40], [58, 50], [74, 26]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x * u, 72 * u); g.lineTo(x * u, y * u); g.stroke(); });
  } else {
    g.beginPath(); g.arc(50 * u, 50 * u, 14 * u, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo((50 + Math.cos(a) * 22) * u, (50 + Math.sin(a) * 22) * u);
      g.lineTo((50 + Math.cos(a) * 31) * u, (50 + Math.sin(a) * 31) * u);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function loadLogo(THREE) {
  const tex = new THREE.TextureLoader().load('logo-mark.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
