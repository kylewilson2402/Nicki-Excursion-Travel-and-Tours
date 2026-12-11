// 3D Jamaica: detailed terrain (rivers, roads, towns, runways baked in),
// a sea shader with reef shallows and shoreline foam, real time mountain
// shadows, instanced forests, map labels, sunset mode, clickable stops with
// clustering, a trip route line and a little black van that drives there.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';

const V_EXAG = 0.0042 * 4.2;   // km per metre * exaggeration for land
const SEA_EXAG = 0.0042 * 1.1; // gentler for the sea floor
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const GEO_LABELS = [
  { name: 'Blue Mountains', lat: 18.07, lon: -76.64, kind: 'mtn' },
  { name: 'John Crow Mts', lat: 18.07, lon: -76.37, kind: 'mtn' },
  { name: 'Cockpit Country', lat: 18.31, lon: -77.60, kind: 'mtn' },
  { name: 'Dry Harbour Mts', lat: 18.32, lon: -77.33, kind: 'mtn' },
  { name: 'Santa Cruz Mts', lat: 17.99, lon: -77.67, kind: 'mtn' },
  { name: 'Caribbean Sea', lat: 17.72, lon: -77.55, kind: 'sea' },
  { name: 'Caribbean Sea', lat: 18.60, lon: -77.20, kind: 'sea' },
  { name: 'Kingston Harbour', lat: 17.955, lon: -76.81, kind: 'water' },
];
const AIRPORTS = [
  { code: 'MBJ', name: 'Sangster Intl', lat: 18.5037, lon: -77.9134 },
  { code: 'KIN', name: 'Norman Manley Intl', lat: 17.9357, lon: -76.7875 },
];

const PRESETS = {
  day: { sky: '#0a3f78', fog: '#0a3f78', sun: '#fff1d0', sunI: 1.9, sunPos: [-120, 160, -90], hemiSky: '#d9f1ff', hemiGround: '#0a3f78', hemiI: 1.0, exposure: 1.05, deep: '#0b4a8a', mid: '#1792c9', shallow: '#5fe0d6', glint: '#fff6dc' },
  sunset: { sky: '#2a1b3d', fog: '#5a2d4a', sun: '#ff9a4d', sunI: 2.4, sunPos: [-230, 45, 10], hemiSky: '#ffb380', hemiGround: '#2a1b3d', hemiI: 0.75, exposure: 1.1, deep: '#1f2f63', mid: '#2f6c9a', shallow: '#5fc9c2', glint: '#ffb066' },
};

export async function createIsland({ stage, canvas, pinLayer, places, towns, regions, onSelect, compass }) {
  const base = 'assets/map/';
  const isSmall = matchMedia('(max-width: 760px)').matches;
  const lowPower = isSmall || (navigator.hardwareConcurrency || 8) <= 4;
  const meta = await fetch(base + 'meta.json').then((r) => r.json());
  const [buf, treeBuf] = await Promise.all([
    fetch(base + (lowPower ? 'jamaica-height-sm.bin' : 'jamaica-height.bin')).then((r) => r.arrayBuffer()),
    fetch(base + 'jamaica-trees.bin').then((r) => r.arrayBuffer()),
  ]);
  const heights = new Int16Array(buf);
  const gw = lowPower ? meta.gwSm : meta.gw, gh = lowPower ? meta.ghSm : meta.gh;
  const { widthKm: W, heightKm: H, lon0, lon1, lat0, lat1 } = meta;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isSmall ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PRESETS.day.sky);
  scene.fog = new THREE.Fog(PRESETS.day.fog, 280, 680);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
  // phones: turn the island so its long axis runs down the tall screen
  const home = isSmall ? { pos: new THREE.Vector3(250, 330, 0), target: new THREE.Vector3(0, 0, 0) } : { pos: new THREE.Vector3(0, 170, 185), target: new THREE.Vector3(0, 0, 6) };
  camera.position.copy(home.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(home.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 14;
  controls.maxDistance = 420;
  controls.maxPolarAngle = 1.25;
  controls.screenSpacePanning = false;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.55;
  controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_ROTATE }; // one finger scrolls the page
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.18;

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(PRESETS.day.hemiSky, PRESETS.day.hemiGround, PRESETS.day.hemiI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(PRESETS.day.sun, PRESETS.day.sunI);
  sun.position.set(...PRESETS.day.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lowPower ? 2048 : 4096, lowPower ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 700 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);

  // ---- terrain ----
  const loader = new THREE.TextureLoader();
  const tex = loader.load(base + (lowPower ? 'jamaica-color-sm.jpg' : 'jamaica-color.jpg'));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const geo = new THREE.PlaneGeometry(W, H, gw - 1, gh - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const h = heights[i]; pos.setY(i, h > 0 ? h * V_EXAG + 0.15 : h * SEA_EXAG); }
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93, metalness: 0 }));
  terrain.castShadow = true; terrain.receiveShadow = true;
  scene.add(terrain);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: '#0a3a6e' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3.4; scene.add(floor);

  // ---- sea: depth coloured, reef shallows, shoreline foam, sun glints ----
  const depthTex = loader.load(base + 'jamaica-depth.png');
  depthTex.colorSpace = THREE.NoColorSpace;
  const waterUniforms = {
    uTime: { value: 0 }, uDepth: { value: depthTex }, uSize: { value: new THREE.Vector2(W, H) },
    uShallow: { value: new THREE.Color(PRESETS.day.shallow) }, uMid: { value: new THREE.Color(PRESETS.day.mid) }, uDeep: { value: new THREE.Color(PRESETS.day.deep) },
    uSunDir: { value: new THREE.Vector3() }, uGlint: { value: new THREE.Color(PRESETS.day.glint) },
    fogColor: { value: scene.fog.color }, fogNear: { value: scene.fog.near }, fogFar: { value: scene.fog.far },
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1), new THREE.ShaderMaterial({
    uniforms: waterUniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 vWorld; varying float vFog;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vec4 mv = viewMatrix * w; vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform sampler2D uDepth; uniform vec2 uSize;
      uniform vec3 uShallow, uMid, uDeep, uSunDir, uGlint, fogColor; uniform float fogNear, fogFar;
      varying vec3 vWorld; varying float vFog;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 uv = vec2((vWorld.x + uSize.x * 0.5) / uSize.x, 1.0 - (vWorld.z + uSize.y * 0.5) / uSize.y);
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float d = mix(1.0, texture2D(uDepth, uv).r, inside);
        vec3 col = mix(uShallow, uMid, smoothstep(0.0, 0.3, d));
        col = mix(col, uDeep, smoothstep(0.3, 0.95, d));
        vec2 p = vWorld.xz * 0.35;
        float t = uTime;
        float h1 = noise(p + vec2(t * 0.25, t * 0.15)), h2 = noise(p * 2.3 - vec2(t * 0.35, -t * 0.2));
        vec3 n = normalize(vec3((h1 - 0.5) * 0.35 + (h2 - 0.5) * 0.2, 1.0, (h2 - 0.5) * 0.35 - (h1 - 0.5) * 0.2));
        vec3 view = normalize(cameraPosition - vWorld);
        float spec = pow(max(dot(reflect(-uSunDir, n), view), 0.0), 90.0);
        float fres = pow(1.0 - max(dot(n, view), 0.0), 3.0);
        col += uGlint * spec * 1.4 + vec3(0.6, 0.8, 1.0) * fres * 0.12;
        float near = 1.0 - smoothstep(0.0, 0.09, d);
        float bands = smoothstep(0.55, 1.0, sin(d * 140.0 - t * 1.8 + noise(vWorld.xz * 0.8) * 3.0));
        float foam = near * bands * 0.75 + (1.0 - smoothstep(0.0, 0.018, d)) * 0.85;
        col = mix(col, vec3(1.0), clamp(foam, 0.0, 1.0) * inside);
        float alpha = mix(0.38, 0.94, smoothstep(0.0, 0.5, d));
        alpha = max(alpha, foam * 0.9);
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, vFog));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.03; scene.add(water);

  // ---- geo helpers ----
  const toXZ = (lat, lon) => [((lon - lon0) / (lon1 - lon0)) * W - W / 2, ((lat1 - lat) / (lat1 - lat0)) * H - H / 2];
  const heightAt = (x, z) => {
    const gx = ((x + W / 2) / W) * (gw - 1), gz = ((z + H / 2) / H) * (gh - 1);
    const x0 = Math.max(0, Math.min(gw - 2, Math.floor(gx))), z0 = Math.max(0, Math.min(gh - 2, Math.floor(gz)));
    const fx = gx - x0, fz = gz - z0;
    const h = (a, b) => { const v = heights[b * gw + a]; return v > 0 ? v * V_EXAG + 0.15 : v * SEA_EXAG; };
    return (h(x0, z0) * (1 - fx) + h(x0 + 1, z0) * fx) * (1 - fz) + (h(x0, z0 + 1) * (1 - fx) + h(x0 + 1, z0 + 1) * fx) * fz;
  };

  // ---- forests: instanced broadleaf canopy and highland pines ----
  {
    const t = new Float32Array(treeBuf);
    const count = Math.floor(t.length / 3), take = lowPower ? Math.min(count, 4000) : count;
    const leafGeo = new THREE.IcosahedronGeometry(0.34, 0); leafGeo.scale(1, 0.8, 1); leafGeo.translate(0, 0.3, 0);
    const pineGeo = new THREE.ConeGeometry(0.24, 0.85, 6); pineGeo.translate(0, 0.42, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    const leaf = new THREE.InstancedMesh(leafGeo, mat, take), pine = new THREE.InstancedMesh(pineGeo, mat, take);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    let li = 0, pi = 0;
    for (let i = 0; i < take; i++) {
      const u = t[i * 3], v = t[i * 3 + 1], kind = t[i * 3 + 2];
      const x = u * W - W / 2, z = v * H - H / 2, y = heightAt(x, z);
      if (y < 0.4) continue;
      const k = 0.7 + ((i * 9301 + 49297) % 233280) / 233280 * 0.7;
      q.setFromAxisAngle(up, i * 2.39);
      p.set(x, y - 0.05, z); s.set(k, k * (0.9 + (i % 7) * 0.05), k); m.compose(p, q, s);
      c.setHSL(0.26 + (i % 11) * 0.008, 0.55, 0.16 + (i % 13) * 0.012);
      if (kind > 0.5) { pine.setMatrixAt(pi, m); pine.setColorAt(pi++, c.offsetHSL(0.03, -0.1, -0.03)); }
      else { leaf.setMatrixAt(li, m); leaf.setColorAt(li++, c); }
    }
    leaf.count = li; pine.count = pi;
    [leaf, pine].forEach((mesh) => { mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; scene.add(mesh); });
  }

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
    s.position.set((Math.random() - 0.5) * W * 1.3, 24 + Math.random() * 14, (Math.random() - 0.5) * H * 1.2);
    s.userData.v = 0.6 + Math.random() * 0.8; scene.add(s); clouds.push(s);
  }

  // ---- labels: towns, mountains, sea, airports ----
  const labelEls = [];
  const addLabel = (lat, lon, html, cls, lift = 1) => {
    const [x, z] = toXZ(lat, lon);
    const el = document.createElement('span'); el.className = cls; el.innerHTML = html; el.setAttribute('aria-hidden', 'true');
    pinLayer.appendChild(el);
    labelEls.push({ el, v: new THREE.Vector3(x, Math.max(0.2, heightAt(x, z)) + lift, z), cls });
  };
  towns.forEach((t) => addLabel(t.lat, t.lon, t.name, 'town'));
  GEO_LABELS.forEach((g) => addLabel(g.lat, g.lon, g.name, `geo-label geo-label--${g.kind}`, g.kind === 'mtn' ? 3 : 0.3));
  AIRPORTS.forEach((a) => addLabel(a.lat, a.lon, `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>${a.code}`, 'airport', 1.2));

  // ---- stop markers (3D stem + ground ring) and HTML pins ----
  const markerGroup = new THREE.Group(); scene.add(markerGroup);
  const ringGeo = new THREE.RingGeometry(0.9, 1.35, 40); ringGeo.rotateX(-Math.PI / 2);
  const stemGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 8);
  const clusterEls = [];
  let select;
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

  // ---- the van ----
  const van = new THREE.Group();
  {
    const black = new THREE.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.25, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: '#2b3d48', roughness: 0.1, metalness: 0.8 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.2, metalness: 1 });
    const add = (g, mt, x, y, z) => { const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); o.castShadow = true; van.add(o); return o; };
    add(new THREE.BoxGeometry(4.6, 1.7, 2.1), black, 0, 1.25, 0);
    add(new THREE.BoxGeometry(3.5, 0.9, 1.98), glass, -0.35, 2.3, 0);
    add(new THREE.BoxGeometry(3.55, 0.18, 2.02), black, -0.35, 2.82, 0);
    add(new THREE.BoxGeometry(0.8, 1.0, 2.05), black, 2.5, 0.95, 0);
    add(new THREE.BoxGeometry(0.08, 0.5, 1.2), chrome, 2.92, 1.0, 0);
    const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.35, 18); wGeo.rotateX(Math.PI / 2);
    const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 });
    [[-1.4, 1.0], [-1.4, -1.0], [1.6, 1.0], [1.6, -1.0]].forEach(([x, z]) => add(wGeo, tyre, x, 0.48, z));
    add(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), chrome, -2.0, 3.5, 0.6);
    const fc = document.createElement('canvas'); fc.width = 120; fc.height = 60; const g = fc.getContext('2d');
    g.fillStyle = '#009B3A'; g.fillRect(0, 0, 120, 60); g.fillStyle = '#000';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(60, 30); g.lineTo(0, 60); g.fill(); g.beginPath(); g.moveTo(120, 0); g.lineTo(60, 30); g.lineTo(120, 60); g.fill();
    g.strokeStyle = '#FED100'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(120, 60); g.moveTo(120, 0); g.lineTo(0, 60); g.stroke();
    const flagTex = new THREE.CanvasTexture(fc); flagTex.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6, 8, 1), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
    flag.position.set(-2.62, 4.0, 0.6); van.add(flag); van.userData.flag = flag;
  }
  scene.add(van);
  const vanState = { from: null, to: null, t: 1, dur: 1 };
  const startStop = pins.find((q) => q.p.id === 'doctors-cave') || pins[0];
  van.position.copy(startStop.ground).add(new THREE.Vector3(-3, 0.05, 2)); van.rotation.y = 0.4;

  // ---- trip route ----
  const routeMat = new THREE.MeshBasicMaterial({ color: '#FED100', transparent: true, opacity: 0.95 });
  const routeGlow = new THREE.MeshBasicMaterial({ color: '#FED100', transparent: true, opacity: 0.25, depthWrite: false });
  let route = null, routeCurve = null;
  const runner = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  runner.visible = false; scene.add(runner);
  function setTrip(ids) {
    if (route) { scene.remove(route); route.traverse((o) => o.geometry?.dispose()); route = null; routeCurve = null; }
    const stops = ids.map((id) => pins.find((q) => q.p.id === id)).filter(Boolean);
    runner.visible = false;
    if (stops.length < 2) return;
    const pts = [];
    for (let k = 0; k < stops.length - 1; k++) {
      const a = stops[k].ground, b = stops[k + 1].ground, len = a.distanceTo(b), n = Math.max(6, Math.ceil(len / 2.5));
      for (let i = 0; i < n; i++) {
        const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        pts.push(new THREE.Vector3(x, Math.max(0.4, heightAt(x, z)) + 1.2 + Math.sin(t * Math.PI) * Math.min(8, len * 0.09), z));
      }
    }
    pts.push(stops.at(-1).ground.clone().add(new THREE.Vector3(0, 1.2, 0)));
    routeCurve = new THREE.CatmullRomCurve3(pts);
    const seg = Math.min(1200, pts.length * 4);
    route = new THREE.Group();
    route.add(new THREE.Mesh(new THREE.TubeGeometry(routeCurve, seg, 0.32, 6), routeMat));
    route.add(new THREE.Mesh(new THREE.TubeGeometry(routeCurve, seg, 0.9, 8), routeGlow));
    scene.add(route); runner.visible = true;
  }

  // ---- sunset mode ----
  let mode = 'day', modeAnim = null;
  const tmpA = new THREE.Color(), tmpB = new THREE.Color();
  function setSunset(on) { modeAnim = { t0: performance.now(), from: PRESETS[mode], to: PRESETS[on ? 'sunset' : 'day'] }; mode = on ? 'sunset' : 'day'; }
  function stepMode(now) {
    if (!modeAnim) return;
    const k = Math.min(1, (now - modeAnim.t0) / 1600), e = ease(k), { from: a, to: b } = modeAnim;
    const mix = (key) => tmpA.set(a[key]).lerp(tmpB.set(b[key]), e);
    scene.background.copy(mix('sky')); scene.fog.color.copy(mix('fog'));
    sun.color.copy(mix('sun')); sun.intensity = a.sunI + (b.sunI - a.sunI) * e;
    sun.position.set(...a.sunPos.map((val, i) => val + (b.sunPos[i] - val) * e));
    hemi.color.copy(mix('hemiSky')); hemi.groundColor.copy(mix('hemiGround')); hemi.intensity = a.hemiI + (b.hemiI - a.hemiI) * e;
    renderer.toneMappingExposure = a.exposure + (b.exposure - a.exposure) * e;
    waterUniforms.uDeep.value.copy(mix('deep')); waterUniforms.uMid.value.copy(mix('mid')); waterUniforms.uShallow.value.copy(mix('shallow')); waterUniforms.uGlint.value.copy(mix('glint'));
    stage.closest('.island').style.setProperty('--sea', `#${scene.background.getHexString()}`);
    if (k >= 1) modeAnim = null;
  }

  // ---- camera fly ----
  let fly = null;
  function flyTo(target, dist, polar = 0.86, az = null, dur = 1600) {
    const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    fly = { t0: performance.now(), dur, fromT: controls.target.clone(), toT: target.clone(), fromS: sph, toS: new THREE.Spherical(dist, polar, az ?? sph.theta) };
    controls.autoRotate = false;
  }
  function stepFly(now) {
    if (!fly) return;
    const k = Math.min(1, (now - fly.t0) / fly.dur), e = ease(k);
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    let dTheta = fly.toS.theta - fly.fromS.theta; if (dTheta > Math.PI) dTheta -= 2 * Math.PI; if (dTheta < -Math.PI) dTheta += 2 * Math.PI;
    const s = new THREE.Spherical(fly.fromS.radius + (fly.toS.radius - fly.fromS.radius) * e, fly.fromS.phi + (fly.toS.phi - fly.fromS.phi) * e, fly.fromS.theta + dTheta * e);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
    if (k >= 1) fly = null;
  }

  // ---- selection ----
  select = (id, { open = true } = {}) => {
    const pin = pins.find((q) => q.p.id === id); if (!pin) return;
    pins.forEach((q) => q.btn.classList.toggle('is-active', q === pin));
    flyTo(pin.ground.clone(), isSmall ? 64 : 46, 0.92, isSmall ? Math.PI / 2 : null);
    const from = van.position.clone(), to = pin.ground.clone().add(new THREE.Vector3(-2.2, 0, 2.0));
    Object.assign(vanState, { from, to, t: 0, dur: Math.min(2600, 700 + from.distanceTo(to) * 14), t0: performance.now() });
    if (open) onSelect(pin.p);
  };
  function showRegion(key) {
    stage.closest('.island').classList.toggle('show-labels', key !== 'all');
    pins.forEach((q) => { const inR = key === 'all' || q.p.region === key; q.btn.classList.toggle('in-region', inR && key !== 'all'); q.btn.classList.toggle('is-dim', !inR); });
    if (key === 'all') { const hs = new THREE.Spherical().setFromVector3(home.pos.clone().sub(home.target)); flyTo(home.target, hs.radius, hs.phi, hs.theta, 1800); setTimeout(() => (controls.autoRotate = true), 1900); return; }
    const r = regions[key]; const [x, z] = toXZ(r.lat, r.lon);
    flyTo(new THREE.Vector3(x, 0, z), (isSmall ? 1.6 : 1) * r.zoom, isSmall ? 0.7 : (r.polar ?? 0.82), isSmall ? Math.PI / 2 : (r.az ?? 0));
  }

  // ---- resize + render loop ----
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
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
    stepFly(now); stepMode(now);
    controls.update();
    const t = now / 1000;
    waterUniforms.uTime.value = t;
    waterUniforms.uSunDir.value.copy(sun.position).normalize();
    const camDist = camera.position.distanceTo(controls.target);
    const cloudOp = THREE.MathUtils.clamp((camDist - 90) / 120, 0, 0.75);
    clouds.forEach((c) => { c.position.x += c.userData.v * 0.03; if (c.position.x > W * 0.75) c.position.x = -W * 0.75; c.material.opacity = cloudOp; c.visible = cloudOp > 0.01; });
    pins.forEach((q, i) => { const s = 1 + 0.25 * Math.sin(t * 2.4 + i); q.ring.scale.set(s, 1, s); q.ring.material.opacity = 0.95 - (s - 1) * 2; });
    if (routeCurve) { runner.position.copy(routeCurve.getPointAt((t * 0.08) % 1)); routeGlow.opacity = 0.18 + 0.12 * Math.sin(t * 3); }
    van.scale.setScalar(THREE.MathUtils.clamp(camDist / 150, 0.16, 0.9));
    if (vanState.t < 1) {
      vanState.t = Math.min(1, (now - vanState.t0) / vanState.dur);
      const e = ease(vanState.t), p = new THREE.Vector3().lerpVectors(vanState.from, vanState.to, e), dir = new THREE.Vector3().subVectors(vanState.to, vanState.from);
      van.position.set(p.x, Math.max(0.1, heightAt(p.x, p.z)) + 0.05 + Math.sin(e * Math.PI) * 6, p.z);
      van.rotation.y = Math.atan2(-dir.z, dir.x);
    }
    const flag = van.userData.flag, fp = flag.geometry.attributes.position;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); fp.setZ(i, Math.sin(x * 4 + t * 9) * 0.08 * (x + 0.6)); }
    fp.needsUpdate = true;

    renderer.render(scene, camera);

    // ---- project HTML overlays ----
    const w = stage.clientWidth, h = stage.clientHeight;
    const labels = stage.closest('.island').classList.contains('show-labels');
    const pts = pins.map((q) => { v.copy(q.anchor).project(camera); return { q, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind: v.z > 1 }; });
    const clusters = [];
    if (!labels) pts.forEach((s) => {
      if (s.q.btn.classList.contains('is-active')) return;
      const c = clusters.find((cl) => Math.hypot(cl.x - s.x, cl.y - s.y) < 44);
      if (c) { c.items.push(s); c.x = c.items.reduce((a, b) => a + b.x, 0) / c.items.length; c.y = c.items.reduce((a, b) => a + b.y, 0) / c.items.length; }
      else clusters.push({ x: s.x, y: s.y, items: [s] });
    });
    const multi = clusters.filter((c) => c.items.length > 1);
    while (clusterEls.length < multi.length) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cluster';
      b.addEventListener('click', () => { const ids = b.dataset.ids.split(','); const g = pins.filter((q) => ids.includes(q.p.id)); const c = g.reduce((a, q) => a.add(q.ground), new THREE.Vector3()).multiplyScalar(1 / g.length); flyTo(c, Math.max(36, camera.position.distanceTo(controls.target) / 2.6), 0.86, isSmall ? Math.PI / 2 : null, 1300); });
      pinLayer.appendChild(b); clusterEls.push(b);
    }
    clusterEls.forEach((b, i) => {
      const c = multi[i]; b.hidden = !c; if (!c) return;
      b.textContent = c.items.length; b.dataset.ids = c.items.map((s) => s.q.p.id).join(',');
      b.dataset.label = c.items.map((s) => pins.indexOf(s.q) + 1).sort((a, b2) => a - b2).join(' · ');
      b.setAttribute('aria-label', `${c.items.length} stops: ${c.items.map((s) => s.q.p.name).join(', ')}. Zoom in`);
      b.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%)`;
    });
    const hiddenIds = new Set(multi.flatMap((c) => c.items.map((s) => s.q.p.id)));
    const placed = [];
    pts.filter((s) => { const hide = hiddenIds.has(s.q.p.id); s.q.btn.classList.toggle('is-hidden', hide || s.behind); return !hide; })
      .sort((a, b) => b.y - a.y)
      .forEach((s) => {
        const bw = labels && s.q.btn.classList.contains('in-region') ? (s.q.lw ||= s.q.btn.querySelector('.pin__label').offsetWidth + 8) : 38;
        const bh = labels ? 66 : 40;
        let lift = 0;
        for (let k = 0; k < 6; k++) { if (!placed.some((o) => Math.abs(o.x - s.x) < (o.w + bw) / 2 && Math.abs((o.y - o.lift) - (s.y - lift)) < bh)) break; lift += bh * 0.9; }
        placed.push({ x: s.x, y: s.y, lift, w: bw });
        s.q.btn.style.setProperty('--lift', `${lift}px`);
        s.q.btn.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      });
    labelEls.forEach((l) => {
      v.copy(l.v).project(camera);
      l.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
      const show = v.z < 1 && (l.cls === 'town' ? camDist < 300 : l.cls.includes('sea') ? camDist > 120 : camDist < 330);
      l.el.style.opacity = show ? 1 : 0;
    });
    if (compass) compass.style.setProperty('--rot', `${-controls.getAzimuthalAngle()}rad`);
  }
  loop();

  return {
    select, showRegion, setTrip, setSunset,
    zoom(f) { const off = camera.position.clone().sub(controls.target).multiplyScalar(f); const d = off.length(); if (d < controls.minDistance || d > controls.maxDistance) return; flyTo(controls.target.clone(), d, new THREE.Spherical().setFromVector3(off).phi, null, 500); },
    reset() { showRegion('all'); },
  };
}

// 2D fallback when WebGL is unavailable: the baked relief image with pins
export function createFlatIsland({ stage, pinLayer, places, regions, onSelect, meta }) {
  const img = document.createElement('img');
  img.src = 'assets/map/jamaica-color-sm.jpg'; img.alt = 'Relief map of Jamaica';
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
  return { select() {}, showRegion() {}, zoom() {}, reset() {}, setTrip() {}, setSunset() {} };
}
