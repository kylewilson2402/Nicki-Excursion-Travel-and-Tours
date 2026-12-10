// 3D Jamaica: terrain from coastline + modelled relief, animated sea,
// clickable stops, region fly-throughs and a little black van that drives
// to whichever stop you pick.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';

const V_EXAG = 0.0042 * 4.2;   // km per metre * exaggeration for land
const SEA_EXAG = 0.0042 * 1.1; // gentler for the sea floor
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createIsland({ stage, canvas, pinLayer, places, towns, regions, onSelect, compass }) {
  const base = 'assets/map/';
  const [meta, buf] = await Promise.all([
    fetch(base + 'meta.json').then((r) => r.json()),
    fetch(base + 'jamaica-height.bin').then((r) => r.arrayBuffer()),
  ]);
  const heights = new Int16Array(buf);
  const { gw, gh, widthKm: W, heightKm: H, lon0, lon1, lat0, lat1 } = meta;

  const isSmall = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isSmall ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const deep = new THREE.Color('#0a3f78');
  scene.background = deep;
  scene.fog = new THREE.Fog(deep, 260, 620);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
  // phones: turn the island so its long axis runs down the tall screen
  const home = isSmall ? { pos: new THREE.Vector3(250, 330, 0), target: new THREE.Vector3(0, 0, 0) } : { pos: new THREE.Vector3(0, 170, 185), target: new THREE.Vector3(0, 0, 6) };
  camera.position.copy(home.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(home.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 22;
  controls.maxDistance = 420;
  controls.maxPolarAngle = 1.22;
  controls.screenSpacePanning = false;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.55;
  // one finger scrolls the page on touch screens; two fingers move the island
  controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.18;

  // ---- lights ----
  scene.add(new THREE.HemisphereLight('#d9f1ff', '#0a3f78', 1.15));
  const sun = new THREE.DirectionalLight('#fff1d0', 1.6);
  sun.position.set(-120, 160, -90);
  scene.add(sun);

  // ---- terrain ----
  const tex = new THREE.TextureLoader().load(base + (isSmall ? 'jamaica-color-sm.jpg' : 'jamaica-color.jpg'));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const geo = new THREE.PlaneGeometry(W, H, gw - 1, gh - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = heights[i];
    pos.setY(i, h > 0 ? h * V_EXAG + 0.15 : h * SEA_EXAG);
  }
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }));
  scene.add(terrain);

  // sides of the terrain block fade into the deep sea floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: '#0a3a6e' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3.4; scene.add(floor);

  // ---- sea: transparent, with a procedural animated normal map for glints ----
  const nCanvas = document.createElement('canvas'); nCanvas.width = nCanvas.height = 256;
  {
    const ctx = nCanvas.getContext('2d'); const img = ctx.createImageData(256, 256);
    const hgt = new Float32Array(256 * 256);
    for (let o = 0; o < 4; o++) {
      const f = 4 << o, amp = 1 / (o + 1);
      const rx = Math.random() * 10, ry = Math.random() * 10;
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        hgt[y * 256 + x] += amp * (Math.sin((x / 256) * f * 6.283 + rx + Math.sin((y / 256) * 6.283 * 2 + ry)) + Math.cos((y / 256) * f * 6.283 + ry + Math.cos((x / 256) * 6.283 * 3)));
      }
    }
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const dx = hgt[y * 256 + ((x + 1) & 255)] - hgt[y * 256 + ((x + 255) & 255)];
      const dy = hgt[((y + 1) & 255) * 256 + x] - hgt[((y + 255) & 255) * 256 + x];
      const n = new THREE.Vector3(-dx * 0.9, -dy * 0.9, 1).normalize();
      img.data[i * 4] = (n.x * 0.5 + 0.5) * 255; img.data[i * 4 + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i * 4 + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const waterNormal = new THREE.CanvasTexture(nCanvas);
  waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping;
  waterNormal.repeat.set(26, 26);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ color: '#1c8fd0', transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.25, normalMap: waterNormal, normalScale: new THREE.Vector2(0.35, 0.35), depthWrite: false })
  );
  water.rotation.x = -Math.PI / 2; water.position.y = 0.02; scene.add(water);

  // ---- clouds ----
  const cCanvas = document.createElement('canvas'); cCanvas.width = cCanvas.height = 128;
  {
    const c = cCanvas.getContext('2d');
    for (let k = 0; k < 7; k++) {
      const x = 30 + Math.random() * 68, y = 50 + Math.random() * 28, r = 22 + Math.random() * 18;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
  }
  const cloudTex = new THREE.CanvasTexture(cCanvas);
  const clouds = [];
  for (let i = 0; i < (isSmall ? 7 : 12); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.75, depthWrite: false, fog: true }));
    const sc = 18 + Math.random() * 26; s.scale.set(sc * 1.8, sc, 1);
    s.position.set((Math.random() - 0.5) * W * 1.3, 22 + Math.random() * 14, (Math.random() - 0.5) * H * 1.2);
    s.userData.v = 0.6 + Math.random() * 0.8; scene.add(s); clouds.push(s);
  }

  // ---- geo helpers ----
  const toXZ = (lat, lon) => [((lon - lon0) / (lon1 - lon0)) * W - W / 2, ((lat1 - lat) / (lat1 - lat0)) * H - H / 2];
  const heightAt = (x, z) => {
    const gx = ((x + W / 2) / W) * (gw - 1), gz = ((z + H / 2) / H) * (gh - 1);
    const x0 = Math.max(0, Math.min(gw - 2, Math.floor(gx))), z0 = Math.max(0, Math.min(gh - 2, Math.floor(gz)));
    const fx = gx - x0, fz = gz - z0;
    const h = (a, b) => { const v = heights[b * gw + a]; return v > 0 ? v * V_EXAG + 0.15 : v * SEA_EXAG; };
    return (h(x0, z0) * (1 - fx) + h(x0 + 1, z0) * fx) * (1 - fz) + (h(x0, z0 + 1) * (1 - fx) + h(x0 + 1, z0 + 1) * fx) * fz;
  };

  // ---- stop markers (3D stem + ground ring) and HTML pins ----
  const markerGroup = new THREE.Group(); scene.add(markerGroup);
  const ringGeo = new THREE.RingGeometry(0.9, 1.35, 40); ringGeo.rotateX(-Math.PI / 2);
  const stemGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 8);
  const clusterEls = [];
  const pins = places.map((p, i) => {
    const [x, z] = toXZ(p.lat, p.lon);
    const y = Math.max(0.1, heightAt(x, z));
    const col = new THREE.Color(regions[p.region].color);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.position.set(x, y + 0.12, z); markerGroup.add(ring);
    const stem = new THREE.Mesh(stemGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    stem.scale.y = 4; stem.position.set(x, y + 2, z); markerGroup.add(stem);
    const btn = document.createElement('button');
    btn.className = 'pin'; btn.type = 'button';
    btn.style.setProperty('--c', regions[p.region].color);
    btn.setAttribute('aria-label', `${p.name}, ${regions[p.region].name}. Open photos and info`);
    btn.innerHTML = `<span class="pin__dot"><b>${i + 1}</b></span><span class="pin__label">${p.name}</span>`;
    btn.addEventListener('click', () => select(p.id));
    pinLayer.appendChild(btn);
    return { p, anchor: new THREE.Vector3(x, y + 4.2, z), ground: new THREE.Vector3(x, y, z), ring, btn };
  });
  const townEls = towns.map((t) => {
    const [x, z] = toXZ(t.lat, t.lon);
    const el = document.createElement('span');
    el.className = 'town'; el.textContent = t.name; el.setAttribute('aria-hidden', 'true');
    pinLayer.appendChild(el);
    return { el, v: new THREE.Vector3(x, Math.max(0.2, heightAt(x, z)) + 1, z) };
  });

  // ---- the van ----
  const van = new THREE.Group();
  {
    const black = new THREE.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.25, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: '#2b3d48', roughness: 0.1, metalness: 0.8 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.2, metalness: 1 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.7, 2.1), black); body.position.y = 1.25; van.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.9, 1.98), glass); cab.position.set(-0.35, 2.3, 0); van.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.18, 2.02), black); roof.position.set(-0.35, 2.82, 0); van.add(roof);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 2.05), black); nose.position.set(2.5, 0.95, 0); van.add(nose);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 1.2), chrome); grille.position.set(2.92, 1.0, 0); van.add(grille);
    const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.35, 18); wGeo.rotateX(Math.PI / 2);
    const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 });
    [[-1.4, 1.0], [-1.4, -1.0], [1.6, 1.0], [1.6, -1.0]].forEach(([x, z]) => { const w = new THREE.Mesh(wGeo, tyre); w.position.set(x, 0.48, z); van.add(w); });
    // flag on a little pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), chrome); pole.position.set(-2.0, 3.5, 0.6); van.add(pole);
    const fc = document.createElement('canvas'); fc.width = 120; fc.height = 60; const g = fc.getContext('2d');
    g.fillStyle = '#009B3A'; g.fillRect(0, 0, 120, 60); g.fillStyle = '#000';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(60, 30); g.lineTo(0, 60); g.fill(); g.beginPath(); g.moveTo(120, 0); g.lineTo(60, 30); g.lineTo(120, 60); g.fill();
    g.strokeStyle = '#FED100'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(120, 60); g.moveTo(120, 0); g.lineTo(0, 60); g.stroke();
    const flagTex = new THREE.CanvasTexture(fc); flagTex.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6, 8, 1), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
    flag.position.set(-2.62, 4.0, 0.6); van.add(flag); van.userData.flag = flag;
  }
  van.scale.setScalar(0.85);
  scene.add(van);
  const vanState = { from: null, to: null, t: 1, dur: 1 };
  function placeVan(v3, heading = 0) { van.position.set(v3.x, heightAt(v3.x, v3.z) + 0.05, v3.z); van.rotation.y = heading; }
  const startStop = pins.find((q) => q.p.id === 'doctors-cave') || pins[0];
  placeVan(startStop.ground.clone().add(new THREE.Vector3(-3, 0, 2)), 0.4);

  // ---- camera fly ----
  let fly = null;
  function flyTo(target, dist, polar = 0.86, az = null, dur = 1600) {
    const offset = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    const endSph = new THREE.Spherical(dist, polar, az ?? sph.theta);
    fly = { t0: performance.now(), dur, fromT: controls.target.clone(), toT: target.clone(), fromS: sph, toS: endSph };
    controls.autoRotate = false;
  }
  function stepFly(now) {
    if (!fly) return;
    const k = Math.min(1, (now - fly.t0) / fly.dur), e = ease(k);
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    let dTheta = fly.toS.theta - fly.fromS.theta; if (dTheta > Math.PI) dTheta -= 2 * Math.PI; if (dTheta < -Math.PI) dTheta += 2 * Math.PI;
    const s = new THREE.Spherical(
      fly.fromS.radius + (fly.toS.radius - fly.fromS.radius) * e,
      fly.fromS.phi + (fly.toS.phi - fly.fromS.phi) * e,
      fly.fromS.theta + dTheta * e
    );
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
    if (k >= 1) fly = null;
  }

  // ---- selection ----
  let activeRegion = 'all', activeId = null;
  function select(id, { open = true } = {}) {
    const pin = pins.find((q) => q.p.id === id); if (!pin) return;
    activeId = id;
    pins.forEach((q) => q.btn.classList.toggle('is-active', q === pin));
    flyTo(pin.ground.clone(), isSmall ? 70 : 52, 0.9, isSmall ? Math.PI / 2 : null);
    // drive the van there
    const from = van.position.clone(), to = pin.ground.clone().add(new THREE.Vector3(-2.6, 0, 2.4));
    const dist = from.distanceTo(to);
    vanState.from = from; vanState.to = to; vanState.t = 0; vanState.dur = Math.min(2600, 700 + dist * 14);
    vanState.t0 = performance.now();
    if (open) onSelect(pin.p);
  }
  function showRegion(key) {
    activeRegion = key;
    stage.closest('.island').classList.toggle('show-labels', key !== 'all');
    pins.forEach((q) => {
      const inR = key === 'all' || q.p.region === key;
      q.btn.classList.toggle('in-region', inR && key !== 'all');
      q.btn.classList.toggle('is-dim', !inR);
    });
    if (key === 'all') { const hs = new THREE.Spherical().setFromVector3(home.pos.clone().sub(home.target)); flyTo(home.target, hs.radius, hs.phi, hs.theta, 1800); setTimeout(() => (controls.autoRotate = true), 1900); return; }
    const r = regions[key]; const [x, z] = toXZ(r.lat, r.lon);
    flyTo(new THREE.Vector3(x, 0, z), (isSmall ? 1.6 : 1) * r.zoom, isSmall ? 0.7 : (r.polar ?? 0.82), isSmall ? Math.PI / 2 : (r.az ?? 0));
  }

  // ---- resize + render loop ----
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage); resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '100px' }).observe(stage);
  controls.addEventListener('start', () => { fly = null; controls.autoRotate = false; });

  const v = new THREE.Vector3();
  let raf = 0;
  function loop(now = performance.now()) {
    cancelAnimationFrame(raf);
    if (!visible) return;
    raf = requestAnimationFrame(loop);
    stepFly(now);
    controls.update();
    const t = now / 1000;
    waterNormal.offset.set(t * 0.012, t * 0.008);
    const cd = camera.position.distanceTo(controls.target), cloudOp = THREE.MathUtils.clamp((cd - 90) / 120, 0, 0.75);
    clouds.forEach((c) => { c.position.x += c.userData.v * 0.03; if (c.position.x > W * 0.75) c.position.x = -W * 0.75; c.material.opacity = cloudOp; c.visible = cloudOp > 0.01; });
    pins.forEach((q, i) => { const s = 1 + 0.25 * Math.sin(t * 2.4 + i); q.ring.scale.set(s, 1, s); q.ring.material.opacity = 0.95 - (s - 1) * 2; });
    // van drive
    if (vanState.t < 1) {
      vanState.t = Math.min(1, (now - vanState.t0) / vanState.dur);
      const e = ease(vanState.t);
      const p = new THREE.Vector3().lerpVectors(vanState.from, vanState.to, e);
      const dir = new THREE.Vector3().subVectors(vanState.to, vanState.from);
      van.position.set(p.x, Math.max(0.1, heightAt(p.x, p.z)) + 0.05 + Math.sin(e * Math.PI) * 6, p.z);
      van.rotation.y = Math.atan2(-dir.z, dir.x);
    }
    const flag = van.userData.flag; const fp = flag.geometry.attributes.position;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); fp.setZ(i, Math.sin(x * 4 + t * 9) * 0.08 * (x + 0.6)); }
    fp.needsUpdate = true;

    renderer.render(scene, camera);

    // project HTML pins
    const w = stage.clientWidth, h = stage.clientHeight;
    const labels = stage.closest('.island').classList.contains('show-labels');
    const camDist = camera.position.distanceTo(controls.target);
    van.scale.setScalar(THREE.MathUtils.clamp(camDist / 150, 0.16, 0.9));
    // overview: merge pins that sit on top of each other into numbered clusters
    const pts = pins.map((q) => { v.copy(q.anchor).project(camera); return { q, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind: v.z > 1 }; });
    const clusters = [];
    if (!labels) pts.forEach((s) => {
      if (s.q.btn.classList.contains('is-active')) return;
      const c = clusters.find((c) => Math.hypot(c.x - s.x, c.y - s.y) < 44);
      if (c) { c.items.push(s); c.x = c.items.reduce((a, b) => a + b.x, 0) / c.items.length; c.y = c.items.reduce((a, b) => a + b.y, 0) / c.items.length; }
      else clusters.push({ x: s.x, y: s.y, items: [s] });
    });
    const multi = clusters.filter((c) => c.items.length > 1);
    while (clusterEls.length < multi.length) { const b = document.createElement('button'); b.type = 'button'; b.className = 'cluster'; b.addEventListener('click', () => { const ids = b.dataset.ids.split(','); const g = pins.filter((q) => ids.includes(q.p.id)); const c = g.reduce((a, q) => a.add(q.ground), new THREE.Vector3()).multiplyScalar(1 / g.length); flyTo(c, Math.max(40, camera.position.distanceTo(controls.target) / 2.6), 0.86, isSmall ? Math.PI / 2 : null, 1300); }); pinLayer.appendChild(b); clusterEls.push(b); }
    clusterEls.forEach((b, i) => {
      const c = multi[i]; b.hidden = !c; if (!c) return;
      b.textContent = c.items.length; b.dataset.ids = c.items.map((s) => s.q.p.id).join(',');
      b.dataset.label = c.items.map((s) => pins.indexOf(s.q) + 1).sort((a, b) => a - b).join(' · ');
      b.setAttribute('aria-label', `${c.items.length} stops: ${c.items.map((s) => s.q.p.name).join(', ')}. Zoom in`);
      b.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%)`;
    });
    const hiddenIds = new Set(multi.flatMap((c) => c.items.map((s) => s.q.p.id)));
    const placed = [];
    pts.filter((s) => { const hide = hiddenIds.has(s.q.p.id); s.q.btn.classList.toggle('is-hidden', hide || s.behind); return !hide; })
      .sort((a, b) => b.y - a.y) // nearest to the viewer (lowest on screen) keeps its place
      .forEach((s) => {
        const bw = labels && s.q.btn.classList.contains('in-region') ? (s.q.lw ||= s.q.btn.querySelector('.pin__label').offsetWidth + 8) : 38;
        const bh = labels ? 66 : 40;
        let lift = 0;
        for (let k = 0; k < 6; k++) {
          const hit = placed.some((o) => Math.abs(o.x - s.x) < (o.w + bw) / 2 && Math.abs((o.y - o.lift) - (s.y - lift)) < bh);
          if (!hit) break; lift += bh * 0.9;
        }
        placed.push({ x: s.x, y: s.y, lift, w: bw });
        s.q.btn.style.setProperty('--lift', `${lift}px`);
        s.q.btn.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      });
    const dist = camera.position.distanceTo(controls.target);
    townEls.forEach((tq) => {
      v.copy(tq.v).project(camera);
      tq.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
      tq.el.style.opacity = dist < 300 ? 1 : 0;
    });
    if (compass) compass.style.setProperty('--rot', `${-controls.getAzimuthalAngle()}rad`);
  }
  loop();

  return {
    select, showRegion,
    zoom(f) { const off = camera.position.clone().sub(controls.target).multiplyScalar(f); const d = off.length(); if (d < controls.minDistance || d > controls.maxDistance) return; flyTo(controls.target.clone(), d, new THREE.Spherical().setFromVector3(off).phi, null, 500); },
    reset() { showRegion('all'); },
  };
}

// 2D fallback when WebGL is unavailable: the baked relief image with pins
export function createFlatIsland({ stage, pinLayer, places, regions, onSelect, meta }) {
  const img = document.createElement('img');
  img.src = 'assets/map/jamaica-color.jpg'; img.alt = 'Relief map of Jamaica';
  img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain';
  stage.prepend(img);
  places.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.className = 'pin'; btn.type = 'button'; btn.style.setProperty('--c', regions[p.region].color);
    btn.innerHTML = `<span class="pin__dot"><b>${i + 1}</b></span><span class="pin__label">${p.name}</span>`;
    const place = () => {
      const r = img.getBoundingClientRect(), s = stage.getBoundingClientRect();
      const ar = meta.widthKm / meta.heightKm, w = Math.min(r.width, r.height * ar), h = w / ar;
      const ox = (r.width - w) / 2 + r.left - s.left, oy = (r.height - h) / 2 + r.top - s.top;
      const x = ox + ((p.lon - meta.lon0) / (meta.lon1 - meta.lon0)) * w, y = oy + ((meta.lat1 - p.lat) / (meta.lat1 - meta.lat0)) * h;
      btn.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    };
    addEventListener('resize', place); img.addEventListener('load', place);
    btn.addEventListener('click', () => onSelect(p));
    pinLayer.appendChild(btn);
  });
  return { select() {}, showRegion() {}, zoom() {}, reset() {} };
}
