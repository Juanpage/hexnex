// Propuesta "Embudo de clientes": un vórtice de luz. Los visitantes (partículas) caen girando por arriba,
// atraviesan cuatro anillos (uno por servicio) y salen por abajo convertidos en clientes: hexágonos que
// orbitan el logo. En cada anillo algunos visitantes se escapan; el anillo del servicio activo se enciende.
// Es la escena por defecto de /v2/. ?logo=blanco|color cambia la versión del logo (por defecto, plata).
import { EffectComposer } from '../vendor/pp/EffectComposer.js';
import { RenderPass } from '../vendor/pp/RenderPass.js';
import { UnrealBloomPass } from '../vendor/pp/UnrealBloomPass.js';
import { SMAAPass } from '../vendor/pp/SMAAPass.js';
import { OutputPass } from '../vendor/pp/OutputPass.js';
import { runScene, clamp01, lerp, easeOutExpo, easeInOut, glowTexture, serviceIcon, hexShape } from './common.js';

const TOP_Y = 2.0;
const DROP = 3.3;                         // altura del embudo
const RING_U = [0.16, 0.38, 0.6, 0.82];   // posición de cada anillo de servicio (0 arriba, 1 abajo)
const KINDS = ['web', 'chat', 'system', 'care'];
const TILT = 0.42;
const MAX_CLIENTS = 16;

const radiusAt = (u) => 0.26 + 1.95 * Math.pow(1 - clamp01(u), 1.7);
const heightAt = (u) => TOP_Y - DROP * u;

export default function (THREE, ctx) {
  const post = { EffectComposer, RenderPass, UnrealBloomPass, SMAAPass, OutputPass };
  runScene(THREE, ctx, build, { post });
}

function build(THREE, { rig, camera, small }) {
  const V = THREE.Vector3;
  const glow = glowTexture(THREE);

  const funnel = new THREE.Group();
  funnel.rotation.order = 'YXZ';
  funnel.rotation.x = TILT;
  funnel.position.y = 0.35;
  rig.add(funnel);

  // ---- superficie del embudo: vidrio con borde luminoso (fresnel) ----
  const prof = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    prof.push(new THREE.Vector2(radiusAt(u), heightAt(u)));
  }
  const surfMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uIntro: { value: 0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = normalize(-mv.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uIntro;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec3 n = length(vN) > 1e-4 ? normalize(vN) : vec3(0.0, 0.0, 1.0);
        float f = pow(clamp(1.0 - abs(dot(n, normalize(vV))), 0.0, 1.0), 2.2);
        float bands = 0.5 + 0.5 * sin(vY * 9.0 + uTime * 2.2);
        vec3 c = mix(vec3(0.05, 0.45, 1.0), vec3(0.3, 0.92, 1.0), f);
        float a = (0.05 + f * 0.42) * (0.75 + 0.25 * bands) * uIntro;
        gl_FragColor = vec4(c * a, a);
      }`
  });
  glowBlend(THREE, surfMat);
  const surface = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), surfMat);
  funnel.add(surface);

  // Borde superior: aro brillante que marca la boca del embudo
  const lip = new THREE.Mesh(
    new THREE.TorusGeometry(radiusAt(0), 0.022, 10, 120),
    new THREE.MeshBasicMaterial({ color: 0x8eeaff, transparent: true, opacity: 0.8, toneMapped: false })
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.y = heightAt(0);
  funnel.add(lip);

  // ---- anillos de servicio con su insignia ----
  const ringMat = () => new THREE.MeshPhysicalMaterial({ color: 0x2f86ff, metalness: 0.4, roughness: 0.25, clearcoat: 1, emissive: 0x0a4fd0, emissiveIntensity: 0.4, envMapIntensity: 1.3 });
  const rings = RING_U.map((u, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radiusAt(u), 0.045, 14, 120), ringMat());
    m.rotation.x = Math.PI / 2;
    m.position.y = heightAt(u);
    funnel.add(m);
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture(THREE, KINDS[i]), transparent: true, toneMapped: false, depthWrite: false }));
    funnel.add(badge);
    return { mesh: m, badge, u, on: 0, flash: 0 };
  });

  // ---- visitantes: partículas que caen en espiral ----
  const N = small ? 260 : 520;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(N * 3);
  const pCol = new Float32Array(N * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, glowBlend(THREE, new THREE.PointsMaterial({ size: small ? 0.17 : 0.15, map: glow, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  points.frustumCulled = false;
  funnel.add(points);

  const spawn = (p, first) => {
    p.u = first ? -0.35 + Math.random() * 1.35 : -0.25 - Math.random() * 0.25;
    p.th = Math.random() * Math.PI * 2;
    p.sp = 0.09 + Math.random() * 0.06;
    p.jit = 0.82 + Math.random() * 0.16;
    p.leak = 0; p.lx = 0; p.ly = 0; p.lz = 0;
    p.boost = 0;
    p.ring = RING_U.findIndex((ru) => ru > p.u);
    if (p.ring < 0) p.ring = 4;
  };
  const parts = Array.from({ length: N }, () => { const p = {}; spawn(p, true); return p; });

  // ---- clientes: hexágonos que orbitan el logo ----
  const emblem = new THREE.Group();
  rig.add(emblem);
  const tipLocal = new V(0, heightAt(1), 0);
  const tipWorld = () => tipLocal.clone().applyEuler(funnel.rotation).add(funnel.position);
  const EMB_Y = small ? -1.72 : -1.95;
  emblem.position.set(0, EMB_Y, 0.2);

  // Sin placa ni borde: el logo recortado flota sobre un brillo claro que lo separa del fondo azul
  // Versión del logo: plata (por defecto), blanco (guardado como alternativa) o color original. ?logo=blanco|color
  const logoKind = new URLSearchParams(window.location.search).get('logo') || 'plata';
  const LOGOS = { blanco: 'logo-mark-blanco.png', plata: 'logo-mark-plata.png', color: 'logo-mark-alpha.png' };
  const logoTex = new THREE.TextureLoader().load(LOGOS[logoKind] || LOGOS.plata);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = 8;
  // color > 1: el logo se ve con su brillo real sobre la placa oscura (sin tone mapping)
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: logoTex, color: new THREE.Color(...(logoKind === 'color' ? [1.2, 1.2, 1.2] : [1, 1, 1])), transparent: true, toneMapped: false, depthWrite: false }));
  logo.position.set(0.03, 0.02, 0.0);
  emblem.add(logo);
  const halo = new THREE.Sprite(glowBlend(THREE, new THREE.SpriteMaterial({ map: glow, color: 0x39c9ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })));
  halo.scale.setScalar(1.6);
  halo.position.z = -0.1;
  emblem.add(halo);

  const cGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.06, 6, 1);
  cGeo.rotateX(Math.PI / 2);
  const cMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.2, clearcoat: 1, emissive: 0x0b6fb8, emissiveIntensity: 0.35, envMapIntensity: 1.3 });
  const clientsMesh = new THREE.InstancedMesh(cGeo, cMat, MAX_CLIENTS);
  clientsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rig.add(clientsMesh);
  const clients = Array.from({ length: MAX_CLIENTS }, (_, i) => ({ alive: false, born: 0, slot: i, from: new V(), die: -1 }));
  const cyanC = new THREE.Color(0x29d6f5);
  const whiteC = new THREE.Color(0xffffff);
  const cc = new THREE.Color();

  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  const pos = new V();
  const scl = new V();
  let convertCd = 0;
  let pulse = 0;
  let nextSlot = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) clients.slice(0, 9).forEach((c) => { c.alive = true; c.born = -10; });

  function convert(t) {
    let c = clients.find((x) => !x.alive);
    if (!c) {
      // Órbita llena: sale el cliente más antiguo y su lugar lo toma el nuevo
      c = clients.reduce((a, b) => (a.born < b.born ? a : b));
    }
    c.alive = true;
    c.born = t;
    c.slot = nextSlot++;
    c.from.copy(tipWorld());
  }

  function update(s) {
    const t = s.time;
    const dt = s.dt;

    funnel.rotation.x = TILT + s.pointerSmooth.y * 0.08 + s.scroll * 0.2;
    funnel.rotation.z = -s.pointerSmooth.x * 0.08;
    // El embudo está a la derecha de la cámara: inclinado hacia ella sin más, la perspectiva lo
    // hacía ver ladeado a la derecha. Se gira para que su inclinación apunte a la cámara.
    funnel.rotation.y = Math.atan2(-rig.position.x, camera.position.z);
    funnel.position.y = 0.5 + Math.sin(t * 0.7) * 0.04;
    surface.rotation.y = t * 0.4;
    surfMat.uniforms.uTime.value = t;
    surfMat.uniforms.uIntro.value = s.intro;
    lip.material.opacity = 0.8 * s.intro;

    // Anillos: aparecen de arriba abajo; el activo se enciende y gira su insignia al frente
    rings.forEach((r, i) => {
      const k = easeOutExpo(clamp01((s.intro * 1.6 - i * 0.18) / 0.7));
      const on = s.active === i ? 1 : 0;
      r.on = dt > 0 ? lerp(r.on, on, 1 - Math.exp(-dt * 5)) : on;
      r.flash = Math.max(0, r.flash - dt * 2.5);
      const glowAmt = r.on * 0.8 + r.flash * 0.5;
      r.mesh.scale.setScalar(Math.max(0.0001, k * (1 + r.on * 0.04)));
      r.mesh.material.emissive.setRGB(lerp(0.04, 0.1, glowAmt), lerp(0.3, 0.85, glowAmt), lerp(0.82, 1.0, glowAmt));
      r.mesh.material.emissiveIntensity = 0.35 + glowAmt * 1.1;
      const R = radiusAt(r.u) * k;
      const a = 0.55;
      r.badge.position.set(Math.cos(a) * (R + 0.34), heightAt(r.u) + 0.02, Math.sin(a) * (R + 0.34));
      r.badge.scale.setScalar(Math.max(0.0001, k * (0.5 + r.on * 0.16)));
      r.badge.material.opacity = k * (0.75 + r.on * 0.25);
    });

    // Visitantes
    const intro = s.intro;
    convertCd -= dt;
    parts.forEach((p, i) => {
      let x; let y; let z; let br;
      if (p.leak > 0) {
        // Se escapa del embudo hacia afuera y se apaga
        p.leak += dt;
        p.lx *= 1 + dt * 1.2; p.lz *= 1 + dt * 1.2; p.ly -= dt * 0.25;
        x = p.lx; y = p.ly; z = p.lz;
        br = Math.max(0, 0.6 - p.leak * 0.6);
        if (p.leak > 1) spawn(p, false);
      } else {
        p.u += dt * p.sp;
        const R = radiusAt(p.u);
        p.th += dt * (0.45 + 1.1 / R);
        // Cruza un anillo: algunos se escapan, el resto se ilumina
        if (p.ring < 4 && p.u >= RING_U[p.ring]) {
          if (Math.random() < 0.13) {
            p.leak = 0.001;
            p.lx = Math.cos(p.th) * R; p.ly = heightAt(p.u); p.lz = Math.sin(p.th) * R;
          } else {
            p.boost = s.active === p.ring ? 1 : 0.45;
            if (s.active === p.ring) rings[p.ring].flash = Math.min(1, rings[p.ring].flash + 0.06);
          }
          p.ring++;
        }
        p.boost = Math.max(0, p.boost - dt * 1.6);
        if (p.u < 0) {
          // Nube de visitantes sobre la boca del embudo
          const spread = 1 + -p.u * 1.6;
          x = Math.cos(p.th) * radiusAt(0) * spread * p.jit;
          z = Math.sin(p.th) * radiusAt(0) * spread * p.jit;
          y = heightAt(0) + -p.u * 1.4;
        } else {
          x = Math.cos(p.th) * R * p.jit;
          z = Math.sin(p.th) * R * p.jit;
          y = heightAt(p.u);
        }
        br = p.u < 0 ? clamp01(1 + p.u * 2.4) * 0.55 : 0.55 + p.u * 0.35;
        if (p.u >= 1) {
          if (convertCd <= 0 && intro >= 1) { convertCd = small ? 0.75 : 0.55; convert(t); }
          spawn(p, false);
        }
      }
      pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
      const u = clamp01(p.u);
      const b = (br * 1.35) * intro + p.boost * 0.7;
      pCol[i * 3] = lerp(0.6, 0.35, u) * b + p.boost * 0.3;
      pCol[i * 3 + 1] = lerp(0.75, 0.95, u) * b;
      pCol[i * 3 + 2] = b;
    });
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;

    // Clientes: salen de la punta y se acomodan en órbita alrededor del logo
    const emK = easeOutExpo(clamp01((s.intro - 0.4) / 0.6));
    emblem.scale.setScalar(Math.max(0.0001, emK * (1 + pulse * 0.12)));
    emblem.position.y = EMB_Y + Math.sin(t * 0.9) * 0.05;
    emblem.rotation.y = Math.sin(t * 0.6) * 0.18 + s.pointerSmooth.x * 0.2;
    pulse = Math.max(0, pulse - dt * 2.2);
    halo.material.opacity = 0.32 + pulse * 0.4;

    clients.forEach((c, i) => {
      if (!c.alive) { m4.makeScale(0.0001, 0.0001, 0.0001); clientsMesh.setMatrixAt(i, m4); return; }
      const age = c.born < -5 ? 99 : t - c.born;
      const a = c.slot * ((Math.PI * 2) / MAX_CLIENTS) * 2.618 + t * 0.35;
      // Órbita inclinada: por delante pasa debajo del logo, nunca encima
      const orbit = new V(Math.cos(a) * 1.15, -Math.sin(a) * 0.5 - 0.12, Math.sin(a) * 0.45).add(emblem.position);
      const FLY = 0.8;
      if (age < FLY) {
        const e = easeInOut(age / FLY);
        pos.lerpVectors(c.from, orbit, e);
        pos.y -= Math.sin(e * Math.PI) * 0.15;
        if (age + dt >= FLY && dt > 0) pulse = 1;
      } else pos.copy(orbit);
      const pop = age < FLY ? 0.5 + 0.5 * (age / FLY) : 1;
      e4.set(0.25, a * 0.5 + t, 0);
      q4.setFromEuler(e4);
      const sc = pop * (small ? 1.15 : 1);
      scl.set(sc, sc, sc);
      m4.compose(pos, q4, scl);
      clientsMesh.setMatrixAt(i, m4);
      cc.copy(cyanC).lerp(whiteC, age < 1.6 ? 1 - age / 1.6 : 0);
      clientsMesh.setColorAt(i, cc);
    });
    clientsMesh.instanceMatrix.needsUpdate = true;
    if (clientsMesh.instanceColor) clientsMesh.instanceColor.needsUpdate = true;
  }

  if (new URLSearchParams(window.location.search).has('debug')) window.hexnexScene = { rig, funnel, emblem, rings, parts };
  // En celular la escena va arriba del texto: se reserva más alto para que el logo no lo tape
  return { size: small ? [6.4, 7.3] : [6.4, 6.9], center: small ? -0.35 : 0, intro: 2.2, update };
}

// Insignia hexagonal con el ícono del servicio
function badgeTexture(THREE, kind) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const hex = (r) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const x = S / 2 + Math.cos(a) * r;
      const y = S / 2 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  };
  hex(S * 0.46);
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#1d7dff');
  grad.addColorStop(1, '#0a3fb0');
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = S * 0.035;
  g.strokeStyle = '#7fe9ff';
  g.stroke();
  const icon = serviceIcon(THREE, kind, S).image;
  g.drawImage(icon, S * 0.18, S * 0.18, S * 0.64, S * 0.64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Mezcla aditiva que no toca la transparencia del lienzo: sin esto, las partículas apagadas
// se ven como puntos oscuros sobre el fondo de la página.
function glowBlend(THREE, mat) {
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.SrcAlphaFactor;
  mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  return mat;
}
