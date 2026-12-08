// Hexnex v2: portada 3D con la mascota (pulpo de 6 tentáculos).
// 4 tentáculos son los servicios; 2 abrazan "tu negocio". Los servicios atrapan clientes y los llevan a la tienda.
// Es decorativa: el texto y los enlaces funcionan igual sin WebGL o si el visitante pidió menos movimiento.

const hero = document.querySelector('[data-hero3d]');
const canvas = hero ? hero.querySelector('.h3d-canvas') : null;
const chips = hero ? Array.from(hero.querySelectorAll('.h3d-services a')) : [];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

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
    buildScene(THREE);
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

// ---------- utilidades ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutBack = (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

function buildScene(THREE) {
  const V = THREE.Vector3;
  const small = window.matchMedia('(max-width: 760px)').matches;

  // ---------- render ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const BASE_Z = 10;
  camera.position.set(0, 0, 18);

  // Reflejos: una sala simple con paneles de luz de los colores de la marca.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(buildEnvScene(THREE), 0.04).texture;

  scene.add(new THREE.AmbientLight(0x4466bb, 0.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 6, 8);
  scene.add(key);
  const rimCyan = new THREE.PointLight(0x00cdea, 40, 25);
  rimCyan.position.set(-5, 1, 2);
  scene.add(rimCyan);
  const rimBlue = new THREE.PointLight(0x3d8bff, 40, 25);
  rimBlue.position.set(5, 3, -3);
  scene.add(rimBlue);
  const warm = new THREE.PointLight(0xffc857, 0, 6);
  scene.add(warm);

  const glowTex = makeGlowTexture(THREE);
  const logoTex = new THREE.TextureLoader().load('../logo-mark.png', () => { if (reduceMotion) renderOnce(); });
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  logoTex.wrapS = logoTex.wrapT = THREE.ClampToEdgeWrapping;
  logoTex.repeat.set(1.14, 1.14);
  logoTex.offset.set(-0.07, -0.07);

  // ---------- composición ----------
  const rig = new THREE.Group();
  scene.add(rig);
  const rigBase = new V();
  let rigScale = 1;

  // ---------- la mascota ----------
  const HEAD = new V(0, 0.6, 0);
  const body = new THREE.Group();
  body.position.copy(HEAD);
  rig.add(body);

  const headMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f6bff, roughness: 0.32, metalness: 0.05,
    clearcoat: 1, clearcoatRoughness: 0.12,
    sheen: 1, sheenColor: new THREE.Color(0x00cdea), sheenRoughness: 0.4,
    iridescence: 0.25, envMapIntensity: 1.2
  });
  const head = new THREE.Mesh(makeHeadGeometry(THREE), headMat);
  body.add(head);

  // Logo en la frente
  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.27, 6, Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: logoTex, emissiveIntensity: 0.22 })
  );
  badge.position.set(0, 0.62, 0.84);
  badge.rotation.x = -0.55;
  body.add(badge);

  // Ojos grandes que siguen al puntero y parpadean
  const eyes = new THREE.Group();
  body.add(eyes);
  const eyeWhite = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, clearcoat: 1 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x0e2358, roughness: 0.1, clearcoat: 1 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irises = [];
  [-1, 1].forEach((side) => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.36, 0.08, 0.8);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 24), eyeWhite);
    white.scale.set(1, 1.12, 0.62);
    eye.add(white);
    const iris = new THREE.Group();
    const irisBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), irisMat);
    irisBall.scale.set(1, 1.1, 0.5);
    iris.add(irisBall);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), shineMat);
    shine.position.set(0.05, 0.06, 0.07);
    iris.add(shine);
    iris.position.z = 0.12;
    eye.add(iris);
    eyes.add(eye);
    irises.push(iris);
  });

  // Sonrisa y mejillas
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 10, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x0e2358, roughness: 0.5 }));
  smile.position.set(0, -0.26, 0.9);
  smile.rotation.set(-0.25, 0, Math.PI);
  body.add(smile);
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.35 });
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), cheekMat);
    cheek.position.set(side * 0.62, -0.16, 0.72);
    cheek.scale.set(1, 0.6, 0.3);
    body.add(cheek);
  });

  // ---------- "tu negocio": la tienda ----------
  const SHOP = new V(0, -1.82, 0.5);
  const shop = buildShop(THREE);
  shop.group.position.copy(SHOP);
  rig.add(shop.group);
  const DOOR = SHOP.clone().add(new V(-0.2, -0.12, 0.45));
  warm.position.copy(SHOP).add(new V(0, 0.2, 1.2));

  // ---------- tentáculos ----------
  const tentacleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.34, metalness: 0.05,
    clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 1, sheenColor: new THREE.Color(0x7ff0ff), envMapIntensity: 1.1
  });

  // Servicios en el mismo orden que las etiquetas del texto: web, WhatsApp, sistemas, mantenimiento.
  const services = [
    { name: 'web', az: 160, hold: new V(-2.35, 1.3, 0.25), make: buildBrowserCard },
    { name: 'whatsapp', az: 20, hold: new V(2.35, 1.35, 0.25), make: buildChatBubble },
    { name: 'sistemas', az: 205, hold: new V(-2.15, -0.7, 0.4), make: buildDashboard },
    { name: 'mantenimiento', az: -25, hold: new V(2.15, -0.65, 0.4), make: buildGear }
  ];
  const hugs = [
    { az: 118, side: -1 },
    { az: 62, side: 1 }
  ];

  const tentacles = [];
  services.forEach((svc, i) => {
    const t = makeTentacle(THREE, tentacleMat, baseOn(svc.az), 0.17, small);
    t.service = i;
    t.hold = svc.hold;
    t.tip = new V(0, -1.2, 0.2).add(HEAD);
    t.target = t.tip.clone();
    t.phase = i * 1.7;
    svc.object = svc.make(THREE);
    svc.object.position.copy(svc.hold);
    rig.add(svc.object);
    tentacles.push(t);
    rig.add(t.mesh);
  });
  hugs.forEach((hug, i) => {
    const t = makeTentacle(THREE, tentacleMat, baseOn(hug.az), 0.15, small);
    t.hug = hug;
    t.tip = new V(hug.side * 0.5, -1.3, 0.6);
    t.target = t.tip.clone();
    t.phase = 3 + i * 2.1;
    t.curlCenter = SHOP.clone().add(new V(hug.side * 0.72, -0.05, 0.32));
    tentacles.push(t);
    rig.add(t.mesh);
  });

  // Punto del cuerpo (en reposo) llevado a la posición y giro actuales de la cabeza.
  function attachToBody(restPoint) {
    return restPoint.clone().sub(HEAD).applyEuler(body.rotation).add(body.position);
  }

  function baseOn(azDeg) {
    const a = THREE.MathUtils.degToRad(azDeg);
    return new V(Math.cos(a) * 0.62, -0.62, Math.sin(a) * 0.5).add(HEAD);
  }

  // ---------- clientes ----------
  const customers = [];
  for (let i = 0; i < 2; i++) {
    const c = buildCustomer(THREE);
    c.visible = false;
    rig.add(c);
    customers.push(c);
  }

  // ---------- partículas: burbujas que suben y chispas al llegar un cliente ----------
  const bubbles = makeBubbles(THREE, glowTex, small ? 26 : 50);
  rig.add(bubbles.points);
  const sparks = makeSparks(THREE, glowTex, 60);
  rig.add(sparks.points);

  // ---------- coreografía ----------
  const INTRO = 3.2;          // sube, despliega los tentáculos y saluda
  const SLOT = 3.6;           // tiempo de cada servicio
  const state = {
    time: 0, intro: reduceMotion ? 1 : 0, active: -1, lastActive: -2,
    pointer: new THREE.Vector2(), pointerSmooth: new THREE.Vector2(),
    scroll: 0, blinkAt: 2.5, blink: 0, squash: 0, wiggle: 0
  };

  function updateChoreography(dt) {
    const s = state;
    const t = s.time;
    const introE = easeOutExpo(clamp01(s.intro));

    // Salida desde abajo con rebote
    const rise = easeOutBack(clamp01(s.intro / 0.85));
    body.position.y = lerp(-6, HEAD.y, rise) + Math.sin(t * 1.3) * 0.06;
    shop.group.scale.setScalar(easeOutBack(clamp01((s.intro - 0.25) / 0.6)) || 0.0001);

    // Servicio activo (después de la intro)
    const cycleT = t - INTRO;
    const active = reduceMotion || cycleT < 0 ? -1 : Math.floor(cycleT / SLOT) % services.length;
    const u = cycleT < 0 ? 0 : cycleT % SLOT;
    if (active !== s.lastActive) {
      chips.forEach((chip, i) => chip.classList.toggle('is-active', i === active));
      s.lastActive = active;
      if (active >= 0 && services[active].name !== 'mantenimiento') spawnCustomer(active);
    }
    s.active = active;

    // Tentáculos de servicio
    tentacles.forEach((tn) => {
      tn.curl = 0;
      tn.pulse = -1;
      if (tn.hug) {
        const sway = Math.sin(t * 1.1 + tn.phase) * 0.05;
        tn.target.set(tn.hug.side * (0.86 + sway), -2.05 + sway, 0.95);
        tn.curl = 0.55 + Math.sin(t * 0.9 + tn.phase) * 0.1;
        tn.wrapCenter = tn.curlCenter;
        return;
      }
      const svc = services[tn.service];
      const bob = new V(Math.sin(t * 1.2 + tn.phase) * 0.08, Math.sin(t * 1.6 + tn.phase) * 0.1, 0);
      const holdPose = svc.hold.clone().add(bob);
      let tipTarget = holdPose;
      let carrying = true;

      // Intro: se despliegan desde debajo del cuerpo; WhatsApp saluda
      if (s.intro < 1) {
        const k = easeOutExpo(clamp01((s.intro - 0.2 - tn.service * 0.07) / 0.55));
        tipTarget = new V(0, -1.4, 0.3).add(body.position).lerp(holdPose, k);
        if (svc.name === 'whatsapp' && s.intro > 0.55) {
          tipTarget = tipTarget.clone().add(new V(Math.sin(t * 9) * 0.28, 0.35, 0.2));
        }
      } else if (tn.service === active) {
        const result = serviceStep(svc, tn, holdPose, u);
        tipTarget = result.tip;
        carrying = result.carrying;
      }
      tn.target.copy(tipTarget);
      // El objeto va en la punta, salvo mientras el tentáculo atrapa a un cliente
      const objPos = carrying ? tn.tip : holdPose;
      svc.object.position.lerp(objPos, carrying ? 0.35 : 0.08);
      svc.object.scale.setScalar(Math.max(0.0001, easeOutBack(clamp01((s.intro - 0.35 - tn.service * 0.06) / 0.5))));
      svc.object.rotation.y = Math.sin(t * 0.8 + tn.phase) * 0.35;
      svc.object.rotation.z = Math.sin(t * 1.1 + tn.phase) * 0.08;
      if (svc.name === 'mantenimiento') svc.object.userData.spin.rotation.z -= dt * (tn.service === active ? 6 : 0.8);
    });

    // La cabeza mira hacia el lado del servicio activo
    const lean = active >= 0 ? Math.sign(services[active].hold.x) : 0;
    body.rotation.z = lerp(body.rotation.z, -lean * 0.12, 0.05);
    body.rotation.y = lerp(body.rotation.y, lean * 0.18 + state.pointerSmooth.x * 0.25, 0.05);
    body.rotation.x = lerp(body.rotation.x, state.pointerSmooth.y * 0.12, 0.05);

    // Cámara: acercamiento inicial y paralaje del puntero
    camera.position.z = lerp(18, BASE_Z, introE) + s.scroll * 3;
    camera.position.x = s.pointerSmooth.x * 0.7;
    camera.position.y = -s.pointerSmooth.y * 0.45;
    camera.lookAt(0, 0, 0);
  }

  // Cada servicio: alcanzar, envolver, llevar a la tienda, soltar y volver.
  function serviceStep(svc, tn, holdPose, u) {
    if (svc.name === 'mantenimiento') {
      // Da golpecitos a la tienda con el engranaje
      const roof = SHOP.clone().add(new V(0.45, 0.62, 0.35));
      if (u < 0.9) return { tip: holdPose.clone().lerp(roof, easeInOut(u / 0.9)), carrying: true };
      if (u < 2.4) {
        const tap = Math.abs(Math.sin((u - 0.9) * Math.PI * 3));
        if (Math.floor((u - 0.9) * 3) !== tn.lastTap) { tn.lastTap = Math.floor((u - 0.9) * 3); sparks.burst(roof, 10, 0x7ff0ff); shop.flash = 1; }
        return { tip: roof.clone().add(new V(0, tap * 0.22, 0)), carrying: true };
      }
      tn.lastTap = -1;
      return { tip: roof.lerp(holdPose, easeInOut(clamp01((u - 2.4) / 1.0))), carrying: true };
    }

    const c = tn.customer;
    const out = new V(Math.sign(svc.hold.x), 0, 0);
    // Del lado del texto los clientes llegan más cerca para no cruzar por encima de las letras
    const leftSide = svc.hold.x < 0;
    const meet = svc.hold.clone().add(out.clone().multiplyScalar(leftSide ? 0.7 : 1.05)).add(new V(0, -0.15, 0.25));
    if (!c) return { tip: holdPose, carrying: true };

    if (u < 1.0) {                                   // el cliente llega y el tentáculo lo alcanza
      const k = easeInOut(u / 1.0);
      c.position.copy(meet.clone().add(out.clone().multiplyScalar((leftSide ? 0.9 : 1.9) * (1 - k))));
      c.scale.setScalar(lerp(0.4, 1, k));
      tn.pulse = -1;
      return { tip: holdPose.clone().lerp(meet, k), carrying: false };
    }
    if (u < 1.4) {                                   // lo envuelve
      c.position.copy(meet);
      tn.curl = easeInOut((u - 1.0) / 0.4);
      tn.wrapCenter = c.position;
      return { tip: meet, carrying: false };
    }
    if (u < 2.5) {                                   // lo lleva a la puerta; un pulso de luz viaja al cuerpo
      const k = easeInOut((u - 1.4) / 1.1);
      c.position.copy(meet.clone().lerp(DOOR, k));
      c.position.y += Math.sin(k * Math.PI) * 0.6;
      tn.curl = 1;
      tn.wrapCenter = c.position;
      tn.pulse = 1 - k;
      return { tip: c.position.clone(), carrying: false };
    }
    if (u < 2.8) {                                   // lo suelta: entra a la tienda
      const k = (u - 2.5) / 0.3;
      if (!tn.delivered) { tn.delivered = true; sparks.burst(DOOR, 24, 0xffd166); shop.flash = 1; }
      c.position.copy(DOOR).add(new V(0, 0, -0.25 * k));
      c.scale.setScalar(Math.max(0.0001, 1 - k));
      tn.curl = 1 - k;
      tn.wrapCenter = c.position;
      return { tip: DOOR.clone(), carrying: false };
    }
    c.visible = false;                               // vuelve a su objeto
    return { tip: DOOR.clone().lerp(holdPose, easeInOut(clamp01((u - 2.8) / 0.8))), carrying: u > 3.4 };
  }

  function spawnCustomer(serviceIndex) {
    const tn = tentacles[serviceIndex];
    const c = customers.find((x) => !x.visible) || customers[0];
    c.visible = true;
    c.scale.setScalar(0.4);
    tn.customer = c;
    tn.delivered = false;
  }

  // ---------- puntero, toque y scroll ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  if (finePointer && !reduceMotion) {
    window.addEventListener('pointermove', (event) => {
      state.pointer.set((event.clientX / window.innerWidth - 0.5) * 2, (event.clientY / window.innerHeight - 0.5) * 2);
      const box = canvas.getBoundingClientRect();
      ndc.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      canvas.classList.toggle('is-pointing', raycaster.intersectObject(head, false).length > 0);
    }, { passive: true });
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (reduceMotion) return;
    const box = canvas.getBoundingClientRect();
    ndc.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.intersectObject(head, false).length) { state.squash = 1; state.wiggle = 1; }
  });
  function readScroll() { state.scroll = clamp01(window.scrollY / Math.max(1, hero.offsetHeight)); }
  window.addEventListener('scroll', readScroll, { passive: true });
  readScroll();

  // ---------- tamaño ----------
  function layout() {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * BASE_Z;
    const visW = visH * camera.aspect;
    const wide = camera.aspect > 1.05;
    if (wide) {
      rigScale = Math.min(1, (visW * 0.5) / 6.4, (visH * 0.88) / 4.6);
      rigBase.set(visW * 0.24, -0.1, 0);
    } else {
      rigScale = Math.min(0.95, (visW * 0.94) / 6.4, (visH * 0.42) / 4.6);
      rigBase.set(0, visH * 0.5 - 2.4 * rigScale - visH * 0.04, 0);
    }
    if (reduceMotion) renderOnce();
  }
  window.addEventListener('resize', layout);
  layout();

  // ---------- bucle ----------
  let lastNow = performance.now();
  function frame() {
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    simulate(dt);
  }

  function simulate(dt) {
    state.time += dt;
    if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / INTRO);
    state.pointerSmooth.lerp(state.pointer, 0.05);

    updateChoreography(dt);

    // Parpadeo
    if (state.time > state.blinkAt) { state.blink = 1; state.blinkAt = state.time + 2.5 + Math.random() * 3; }
    state.blink = Math.max(0, state.blink - dt * 7);
    eyes.scale.y = 1 - Math.sin(state.blink * Math.PI) * 0.9;

    // Mirada: al cliente que se está atrapando, si no al puntero
    let look = new THREE.Vector2(state.pointerSmooth.x, -state.pointerSmooth.y);
    const tnActive = state.active >= 0 ? tentacles[state.active] : null;
    if (tnActive && tnActive.customer && tnActive.customer.visible) {
      const p = tnActive.customer.position;
      look = new THREE.Vector2(THREE.MathUtils.clamp((p.x - HEAD.x) / 2.5, -1, 1), THREE.MathUtils.clamp((p.y - body.position.y) / 2.5, -1, 1));
    }
    irises.forEach((iris) => { iris.position.x = look.x * 0.08; iris.position.y = look.y * 0.08; });

    // Apretón al tocarlo
    state.squash = Math.max(0, state.squash - dt * 1.8);
    state.wiggle = Math.max(0, state.wiggle - dt * 0.9);
    const sq = Math.sin(state.squash * Math.PI * 3) * state.squash * 0.14;
    head.scale.set(1 + sq, 1 - sq, 1 + sq);

    // Tentáculos
    tentacles.forEach((tn) => {
      tn.tip.lerp(tn.target, tn.hug ? 0.08 : 0.16);
      tn.base = attachToBody(tn.baseLocal);
      updateTentacle(THREE, tn, state.time, state.wiggle);
    });

    // Tienda, luz cálida y partículas
    shop.flash = Math.max(0, (shop.flash || 0) - dt * 1.6);
    shop.windowMat.emissiveIntensity = 0.6 + shop.flash * 2.4;
    warm.intensity = shop.flash * 6;
    bubbles.update(dt);
    sparks.update(dt);

    rig.position.copy(rigBase).add(new V(0, state.scroll * 1.6, 0));
    rig.scale.setScalar(rigScale * (1 - state.scroll * 0.2));
    rig.rotation.y = state.scroll * 0.5;

    renderer.render(scene, camera);
    if (!hero.classList.contains('is-ready')) hero.classList.add('is-ready');
  }

  function renderOnce() {
    state.intro = 1;
    state.time = INTRO - 0.01;
    updateChoreography(0);
    tentacles.forEach((tn) => {
      tn.tip.copy(tn.target);
      tn.base = attachToBody(tn.baseLocal);
      updateTentacle(THREE, tn, 0, 0);
    });
    services.forEach((svc) => { svc.object.position.copy(svc.hold); svc.object.scale.setScalar(1); });
    rig.position.copy(rigBase);
    rig.scale.setScalar(rigScale);
    renderer.render(scene, camera);
    hero.classList.add('is-ready');
  }

  // Solo para pruebas: ?debug avanza la animación a mano y mide el costo por cuadro.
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

  if (reduceMotion) {
    renderOnce();
    return;
  }

  // Solo anima mientras la portada se ve y la pestaña está activa.
  let visible = true;
  const io = new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; toggleLoop(); }, { threshold: 0 });
  io.observe(hero);
  document.addEventListener('visibilitychange', toggleLoop);
  function toggleLoop() {
    const run = visible && document.visibilityState === 'visible';
    if (run) lastNow = performance.now();
    renderer.setAnimationLoop(run ? frame : null);
  }
  toggleLoop();
}

// ---------- geometrías y modelos ----------

function buildEnvScene(THREE) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0a1a45);
  const panel = (color, intensity, pos, rot, size) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    env.add(mesh);
  };
  panel(0xffffff, 3, [0, 6, 2], [Math.PI / 2, 0, 0], [8, 4]);
  panel(0x00cdea, 2.5, [-7, 1, 0], [0, Math.PI / 2, 0], [4, 6]);
  panel(0x3d8bff, 2.5, [7, 0, -1], [0, -Math.PI / 2, 0], [4, 6]);
  panel(0xffffff, 1.2, [0, 0, 8], [0, Math.PI, 0], [6, 3]);
  return env;
}

// Cabeza redonda con seis caras suaves, como un hexágono inflado.
function makeHeadGeometry(THREE) {
  const geo = new THREE.SphereGeometry(1, 64, 48);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const phi = Math.atan2(v.z, v.x);
    const hex = 1 + 0.06 * Math.cos(6 * (phi - Math.PI / 2));
    const lower = v.y < -0.35 ? 1 - (-0.35 - v.y) * 0.55 : 1;   // base más angosta donde nacen los tentáculos
    v.x *= hex * lower;
    v.z *= hex * lower * 0.95;
    v.y *= 1.08;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeTentacle(THREE, material, base, radius, small) {
  const SEG = small ? 36 : 52;
  const RAD = small ? 10 : 14;
  const geo = new THREE.BufferGeometry();
  const verts = (SEG + 1) * RAD;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  const index = [];
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = i * RAD + j;
      const b = i * RAD + ((j + 1) % RAD);
      const c = (i + 1) * RAD + j;
      const d = (i + 1) * RAD + ((j + 1) % RAD);
      index.push(a, c, b, b, c, d);
    }
  }
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return {
    mesh, geo, SEG, RAD, radius, baseLocal: base.clone(), base: base.clone(),
    curl: 0, pulse: -1, service: -1,
    pts: Array.from({ length: SEG + 1 }, () => new THREE.Vector3()),
    colBase: new THREE.Color(0x1f5fe0), colTip: new THREE.Color(0x35d9f0), colPulse: new THREE.Color(0xfff2b0)
  };
}

function updateTentacle(THREE, tn, time, wiggle) {
  const V = THREE.Vector3;
  const { SEG, RAD, pts } = tn;
  const B = tn.base;
  const T = tn.tip;
  // Curva cúbica: sale hacia afuera y abajo del cuerpo, cae con peso y llega a la punta.
  const outward = new V(B.x - 0, 0, B.z).normalize();
  const c1 = B.clone().add(outward.clone().multiplyScalar(0.7)).add(new V(0, -0.85, 0));
  const c2 = T.clone().add(new V(0, -0.75, 0)).add(new V(-(T.x - B.x) * 0.15, 0, 0));
  const tmp = new V();
  const amp = 0.09 + wiggle * 0.25;
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG;
    const m = 1 - s;
    tmp.copy(B).multiplyScalar(m * m * m)
      .addScaledVector(c1, 3 * m * m * s)
      .addScaledVector(c2, 3 * m * s * s)
      .addScaledVector(T, s * s * s);
    const wave = Math.sin(time * 2.4 - s * 7 + tn.phase) * amp * Math.sin(s * Math.PI);
    tmp.x += wave * 0.6;
    tmp.z += wave;
    tmp.y += Math.cos(time * 1.9 - s * 6 + tn.phase) * amp * 0.5 * Math.sin(s * Math.PI);
    pts[i].copy(tmp);
  }
  // Enrollado de la punta alrededor de lo que atrapa
  if (tn.curl > 0.001 && tn.wrapCenter) {
    const sc = 0.74;
    const iStart = Math.floor(sc * SEG);
    const center = tn.wrapCenter;
    const start = pts[iStart].clone();
    const u = start.clone().sub(center);
    const R0 = Math.max(0.18, u.length());
    u.normalize();
    const tangent = pts[iStart].clone().sub(pts[iStart - 1]).normalize();
    let axis = new V().crossVectors(u, tangent);
    if (axis.lengthSq() < 1e-4) axis = new V(0, 0, 1);
    axis.normalize();
    const w = new V().crossVectors(axis, u).normalize();
    for (let i = iStart; i <= SEG; i++) {
      const k = (i - iStart) / (SEG - iStart);
      const theta = k * tn.curl * Math.PI * 1.9;
      const R = R0 * (1 - 0.45 * k * tn.curl);
      const spiral = center.clone()
        .addScaledVector(u, Math.cos(theta) * R)
        .addScaledVector(w, Math.sin(theta) * R)
        .addScaledVector(axis, k * tn.curl * 0.14);
      pts[i].lerp(spiral, Math.min(1, tn.curl * 1.15));
    }
  }

  // Malla: anillos con marco transportado (sin giros bruscos)
  const pos = tn.geo.attributes.position.array;
  const nor = tn.geo.attributes.normal.array;
  const col = tn.geo.attributes.color.array;
  const t = new V();
  let n = new V();
  const b = new V();
  const color = new THREE.Color();
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG;
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(SEG, i + 1)];
    t.subVectors(next, prev).normalize();
    if (i === 0) {
      n.crossVectors(t, Math.abs(t.z) > 0.9 ? new V(0, 1, 0) : new V(0, 0, 1)).normalize();
    } else {
      n.addScaledVector(t, -n.dot(t)).normalize();
    }
    b.crossVectors(t, n);
    const r = tn.radius * (1 - 0.86 * Math.pow(s, 0.9)) + 0.014;
    color.copy(tn.colBase).lerp(tn.colTip, s);
    if (tn.pulse >= 0) {
      const glow = Math.max(0, 1 - Math.abs(s - tn.pulse) / 0.09);
      color.lerp(tn.colPulse, glow).multiplyScalar(1 + glow * 1.6);
    }
    for (let j = 0; j < RAD; j++) {
      const ang = (j / RAD) * Math.PI * 2;
      const cx = Math.cos(ang);
      const cy = Math.sin(ang);
      const nx = n.x * cx + b.x * cy;
      const ny = n.y * cx + b.y * cy;
      const nz = n.z * cx + b.z * cy;
      const k = (i * RAD + j) * 3;
      // Ventosas insinuadas: la cara interna un poco más clara
      const inner = Math.max(0, -ny) * 0.35 * (1 - s * 0.5);
      pos[k] = pts[i].x + nx * r;
      pos[k + 1] = pts[i].y + ny * r;
      pos[k + 2] = pts[i].z + nz * r;
      nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      col[k] = Math.min(4, color.r + inner);
      col[k + 1] = Math.min(4, color.g + inner);
      col[k + 2] = Math.min(4, color.b + inner * 0.8);
    }
  }
  tn.geo.attributes.position.needsUpdate = true;
  tn.geo.attributes.normal.needsUpdate = true;
  tn.geo.attributes.color.needsUpdate = true;
}

function roundedPanel(THREE, w, h, d, color, opts = {}) {
  const r = Math.min(w, h) * 0.18;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 6 });
  geo.center();
  return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.6, ...opts }));
}

function bar(THREE, w, h, color, x, y, z, emissive) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: emissive || 0x000000, emissiveIntensity: emissive ? 0.8 : 0 }));
  mesh.position.set(x, y, z);
  return mesh;
}

// Sitios web: ventana de navegador
function buildBrowserCard(THREE) {
  const g = new THREE.Group();
  g.add(roundedPanel(THREE, 0.95, 0.68, 0.06, 0xf7f9fd));
  g.add(bar(THREE, 0.95, 0.12, 0x0073fe, 0, 0.28, 0.05));
  [-0.4, -0.33, -0.26].forEach((x) => g.add(bar(THREE, 0.04, 0.04, 0xffffff, x, 0.28, 0.065)));
  g.add(bar(THREE, 0.55, 0.06, 0x0e2358, -0.14, 0.12, 0.05));
  g.add(bar(THREE, 0.7, 0.035, 0xb8c4dc, -0.07, 0.01, 0.05));
  g.add(bar(THREE, 0.5, 0.035, 0xb8c4dc, -0.17, -0.07, 0.05));
  g.add(bar(THREE, 0.3, 0.09, 0x00cdea, -0.24, -0.2, 0.05, 0x00cdea));
  return g;
}

// Asistente de WhatsApp: burbuja de chat en el verde oficial
function buildChatBubble(THREE) {
  const g = new THREE.Group();
  g.add(roundedPanel(THREE, 0.9, 0.6, 0.12, 0x25d366, { roughness: 0.25 }));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 3), new THREE.MeshPhysicalMaterial({ color: 0x25d366, roughness: 0.25, clearcoat: 0.6 }));
  tail.position.set(-0.3, -0.33, 0);
  tail.rotation.z = Math.PI * 0.85;
  g.add(tail);
  const dotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  [-0.2, 0, 0.2].forEach((x, i) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), dotMat);
    dot.position.set(x, 0, 0.09);
    dot.userData.i = i;
    g.add(dot);
  });
  return g;
}

// Sistemas a medida: panel con gráfico de barras
function buildDashboard(THREE) {
  const g = new THREE.Group();
  g.add(roundedPanel(THREE, 0.95, 0.68, 0.06, 0x0e2358));
  g.add(bar(THREE, 0.4, 0.05, 0x9fb2d9, -0.2, 0.22, 0.05));
  [0.18, 0.32, 0.24, 0.42].forEach((h, i) => g.add(bar(THREE, 0.12, h, i === 3 ? 0x00cdea : 0x3d8bff, -0.27 + i * 0.18, -0.26 + h / 2, 0.05, i === 3 ? 0x00cdea : null)));
  return g;
}

// Mantenimiento: engranaje que gira
function buildGear(THREE) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xc9d6f2, metalness: 0.85, roughness: 0.25, clearcoat: 0.5 });
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 16, 32), mat));
  for (let i = 0; i < 8; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.12), mat);
    const a = (i / 8) * Math.PI * 2;
    tooth.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0);
    tooth.rotation.z = a;
    spin.add(tooth);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x00cdea, emissive: 0x00cdea, emissiveIntensity: 0.6 }));
  hub.rotation.x = Math.PI / 2;
  spin.add(hub);
  g.add(spin);
  g.userData.spin = spin;
  return g;
}

// Cliente: figurita amarilla
function buildCustomer(THREE) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffd166, roughness: 0.3, clearcoat: 0.8, emissive: 0xffb703, emissiveIntensity: 0.25 });
  const headM = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), mat);
  headM.position.y = 0.16;
  g.add(headM);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.12, 6, 16), mat);
  torso.position.y = -0.06;
  g.add(torso);
  return g;
}

// Tu negocio: tiendita con toldo, puerta y vitrina
function buildShop(THREE) {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshPhysicalMaterial({ color: 0xfaf7f0, roughness: 0.45, clearcoat: 0.3 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.78, 0.72), wallMat);
  group.add(walls);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.84), new THREE.MeshPhysicalMaterial({ color: 0x0e2358, roughness: 0.4 }));
  roof.position.y = 0.43;
  group.add(roof);
  for (let i = 0; i < 7; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.5 / 7, 0.05, 0.36), new THREE.MeshPhysicalMaterial({ color: i % 2 ? 0xffffff : 0xffd166, roughness: 0.45 }));
    stripe.position.set(-0.75 + (i + 0.5) * (1.5 / 7), 0.32, 0.5);
    stripe.rotation.x = 0.45;
    group.add(stripe);
  }
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.05), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffb703, emissiveIntensity: 0.35 }));
  sign.position.set(0, 0.6, 0.2);
  group.add(sign);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.48, 0.03), new THREE.MeshStandardMaterial({ color: 0x0e2358, roughness: 0.5 }));
  door.position.set(-0.2, -0.15, 0.37);
  group.add(door);
  const windowMat = new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffc857, emissiveIntensity: 0.6, roughness: 0.2 });
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), windowMat);
  win.position.set(0.32, -0.02, 0.37);
  group.add(win);
  return { group, windowMat, flash: 0 };
}

function makeGlowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBubbles(THREE, tex, count) {
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const reset = (i, anywhere) => {
    pos[i * 3] = (Math.random() - 0.5) * 9;
    pos[i * 3 + 1] = anywhere ? (Math.random() - 0.5) * 7 : -3.6;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 3 - 0.8;
    speed[i] = 0.15 + Math.random() * 0.35;
  };
  for (let i = 0; i < count; i++) reset(i, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.12, map: tex, color: 0x7ff0ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  return {
    points,
    update(dt) {
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] += speed[i] * dt;
        pos[i * 3] += Math.sin(pos[i * 3 + 1] * 2 + i) * 0.002;
        if (pos[i * 3 + 1] > 3.6) reset(i, false);
      }
      geo.attributes.position.needsUpdate = true;
    }
  };
}

function makeSparks(THREE, tex, count) {
  const pos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({ size: 0.16, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let cursor = 0;
  const c = new THREE.Color();
  return {
    points,
    burst(at, n, hex) {
      c.set(hex);
      for (let k = 0; k < n; k++) {
        const i = cursor;
        cursor = (cursor + 1) % count;
        pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
        const a = Math.random() * Math.PI * 2;
        const up = Math.random();
        vel[i * 3] = Math.cos(a) * (0.6 + Math.random());
        vel[i * 3 + 1] = 0.8 + up * 1.4;
        vel[i * 3 + 2] = Math.sin(a) * 0.6;
        life[i] = 1;
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
    },
    update(dt) {
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) { colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0; continue; }
        life[i] -= dt * 1.4;
        vel[i * 3 + 1] -= dt * 2.2;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const f = Math.max(0, life[i]);
        colors[i * 3] *= 0.5 + f * 0.5; colors[i * 3 + 1] *= 0.5 + f * 0.5; colors[i * 3 + 2] *= 0.5 + f * 0.5;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
  };
}
