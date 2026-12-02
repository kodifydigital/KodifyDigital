import * as THREE from "three";

const BLUE = 0x0d5bf5;
const SKY = 0x5c93ff;
const PAPER = 0xeef3f9;

type SceneParts = { update: (t: number) => void };
type Builder = (rig: THREE.Group) => SceneParts;

// ---------------------------------------------------------------- helpers
let glowTex: THREE.CanvasTexture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(92,147,255,0.55)");
  grad.addColorStop(1, "rgba(13,91,245,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

const basic = (color: number, opacity = 0.6) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide });
const lineMat = (color: number, opacity = 0.6) =>
  new THREE.LineBasicMaterial({ color, transparent: true, opacity });
const solid = (color: number, emissive = 0.4) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.25, emissive: BLUE, emissiveIntensity: emissive });

function glow(rig: THREE.Group, size: number, opacity: number) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  s.scale.set(size, size, 1);
  rig.add(s);
  return s;
}

function edged(mesh: THREE.Mesh, color = PAPER, opacity = 0.7) {
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), lineMat(color, opacity)));
  return mesh;
}

// ----------------------------------------------------------------- scenes
const SCENES: Record<string, Builder> = {
  // Home — glass core, orbit rings, orbiting service nodes
  core(rig) {
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.35, 1),
      new THREE.MeshPhysicalMaterial({ color: 0x0a1a52, metalness: 0.7, roughness: 0.18, emissive: BLUE, emissiveIntensity: 0.35, flatShading: true })
    );
    rig.add(core);
    const shell = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.75, 1)), lineMat(SKY, 0.55));
    rig.add(shell);
    const halo = glow(rig, 5.2, 0.45);

    const rings: THREE.Mesh[] = [];
    [
      { r: 2.6, tilt: [1.2, 0.2, 0], speed: 0.25 },
      { r: 3.2, tilt: [0.4, 0.9, 0.3], speed: -0.18 },
      { r: 3.8, tilt: [-0.6, 0.3, 1.0], speed: 0.12 },
    ].forEach((cfg, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, 0.012, 8, 160), basic(i === 1 ? PAPER : SKY, i === 1 ? 0.35 : 0.6));
      ring.rotation.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
      ring.userData.speed = cfg.speed;
      rig.add(ring);
      rings.push(ring);
    });

    const geos = [
      new THREE.BoxGeometry(0.42, 0.42, 0.42),
      new THREE.OctahedronGeometry(0.34),
      new THREE.TetrahedronGeometry(0.38),
      new THREE.BoxGeometry(0.3, 0.3, 0.3),
      new THREE.OctahedronGeometry(0.26),
      new THREE.TetrahedronGeometry(0.3),
      new THREE.BoxGeometry(0.36, 0.36, 0.36),
    ];
    const nodes = geos.map((geo, i) => {
      const mesh = edged(new THREE.Mesh(geo, solid(i % 2 ? PAPER : 0x1a4fe0, i % 2 ? 0.05 : 0.45)));
      rig.add(mesh);
      return {
        mesh,
        radius: 2.7 + (i % 3) * 0.6,
        speed: (0.18 + (i % 4) * 0.05) * (i % 2 ? -1 : 1),
        phase: (i / geos.length) * Math.PI * 2,
        tilt: (i - 3) * 0.28,
      };
    });

    return {
      update(t) {
        core.rotation.set(t * 0.2, -t * 0.35, 0);
        shell.rotation.set(0, t * 0.15, t * 0.1);
        core.scale.setScalar(1 + Math.sin(t * 1.6) * 0.03);
        (halo.material as THREE.SpriteMaterial).opacity = 0.45 + Math.sin(t * 1.6) * 0.1;
        rings.forEach((r) => (r.rotation.z += r.userData.speed * 0.01));
        nodes.forEach((n) => {
          const a = t * n.speed + n.phase;
          n.mesh.position.set(Math.cos(a) * n.radius, Math.sin(a * 1.3) * 1.1 + n.tilt, Math.sin(a) * n.radius);
          n.mesh.rotation.set(t * 0.7 + n.phase, t * 0.5, 0);
        });
      },
    };
  },

  // Services — seven stacked tiles (one per service line) on a glowing spine
  services(rig) {
    const tiles = Array.from({ length: 7 }, (_, i) => {
      const tile = edged(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 1.8), solid(i % 2 ? 0x0e2a78 : 0x1a4fe0, 0.35)));
      rig.add(tile);
      return tile;
    });
    rig.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 6.6, 8), basic(SKY, 0.7)));
    glow(rig, 6, 0.35);
    return {
      update(t) {
        rig.rotation.z = 0.18;
        tiles.forEach((tile, i) => {
          const a = t * 0.4 + i * 0.9;
          tile.position.set(Math.cos(a) * 0.35, (i - 3) * 0.85 + Math.sin(t * 0.9 + i) * 0.06, Math.sin(a) * 0.35);
          tile.rotation.y = t * 0.35 + i * 0.55;
        });
      },
    };
  },

  // Portfolio — floating glass "screens" orbiting a small core
  portfolio(rig) {
    const panels = Array.from({ length: 6 }, (_, i) => {
      const g = new THREE.Group();
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.3), basic(i % 2 ? BLUE : 0x14161d, 0.35));
      g.add(plane);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(plane.geometry), lineMat(SKY, 0.9)));
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.1), basic(PAPER, 0.7));
      bar.position.set(-0.3, 0.38, 0.01);
      const bar2 = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.07), basic(SKY, 0.8));
      bar2.position.set(-0.5, 0.2, 0.01);
      g.add(bar, bar2);
      rig.add(g);
      return g;
    });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), solid(0x1a4fe0, 0.6));
    orb.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.95, 1)), lineMat(SKY, 0.6)));
    rig.add(orb);
    glow(rig, 6.5, 0.4);
    return {
      update(t) {
        orb.rotation.y = t * 0.5;
        panels.forEach((g, i) => {
          const a = t * 0.22 + (i / panels.length) * Math.PI * 2;
          g.position.set(Math.cos(a) * 3.1, Math.sin(t * 0.6 + i) * 0.35, Math.sin(a) * 3.1);
          g.lookAt(0, g.position.y, 0);
        });
      },
    };
  },

  // About — wireframe globe with a pulsing Malaysia pin and satellites
  about(rig) {
    const R = 2.3;
    const globe = new THREE.Group();
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.985, 48, 32),
        new THREE.MeshStandardMaterial({ color: 0x07123a, metalness: 0.4, roughness: 0.5, emissive: BLUE, emissiveIntensity: 0.15 })
      )
    );
    for (let i = 1; i < 8; i++) {
      const lat = (i / 8) * Math.PI - Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * Math.cos(lat), 0.007, 6, 96), basic(SKY, 0.45));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = R * Math.sin(lat);
      globe.add(ring);
    }
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.007, 6, 96), basic(SKY, 0.4));
      m.rotation.y = (i / 10) * Math.PI;
      globe.add(m);
    }
    const lat = (3 * Math.PI) / 180;
    const lon = (101.8 * Math.PI) / 180; // Malaysia
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), basic(0xffffff, 1));
    pin.position.set(R * Math.cos(lat) * Math.sin(lon), R * Math.sin(lat), R * Math.cos(lat) * Math.cos(lon));
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32), basic(SKY, 0.9));
    pulse.position.copy(pin.position);
    pulse.lookAt(pin.position.clone().multiplyScalar(2));
    globe.add(pin, pulse);
    rig.add(globe);

    const sats = Array.from({ length: 4 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), solid(PAPER, 0.2));
      rig.add(m);
      const r = 3.1 + i * 0.35;
      const tilt = (i - 1.5) * 0.45;
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 6, 128), basic(SKY, 0.25));
      orbit.rotation.x = Math.PI / 2 + tilt;
      rig.add(orbit);
      return { m, r, tilt, sp: 0.3 + i * 0.08, ph: i * 1.6 };
    });
    glow(rig, 6.8, 0.4);
    const v = new THREE.Vector3();
    return {
      update(t) {
        globe.rotation.y = -t * 0.12 + 1.2;
        const k = (t * 0.8) % 1;
        pulse.scale.setScalar(1 + k * 3);
        (pulse.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
        sats.forEach((s) => {
          const a = t * s.sp + s.ph;
          v.set(Math.cos(a) * s.r, 0, Math.sin(a) * s.r).applyAxisAngle(new THREE.Vector3(1, 0, 0), s.tilt);
          s.m.position.copy(v);
          s.m.rotation.y = t;
        });
      },
    };
  },

  // Contact — broadcast rings pulsing out from a signal node
  contact(rig) {
    const node = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), solid(0x1a4fe0, 0.8));
    node.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.8, 1)), lineMat(PAPER, 0.6)));
    rig.add(node);
    const waves = Array.from({ length: 4 }, () => {
      const w = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), basic(SKY, 0.6));
      w.rotation.x = Math.PI / 2.4;
      rig.add(w);
      return w;
    });
    const sats = Array.from({ length: 5 }, (_, i) => {
      const m = edged(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), solid(i % 2 ? PAPER : 0x1a4fe0, 0.3)));
      rig.add(m);
      return m;
    });
    glow(rig, 6, 0.45);
    return {
      update(t) {
        node.rotation.set(t * 0.3, t * 0.6, 0);
        node.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05);
        waves.forEach((w, i) => {
          const k = (t * 0.28 + i / waves.length) % 1;
          w.scale.setScalar(0.8 + k * 3.6);
          (w.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - k);
        });
        sats.forEach((m, i) => {
          const a = t * 0.5 + (i / sats.length) * Math.PI * 2;
          m.position.set(Math.cos(a) * 2.6, Math.sin(a * 2) * 0.6, Math.sin(a) * 2.6);
          m.rotation.set(t, t * 0.7, 0);
        });
      },
    };
  },
};

// ------------------------------------------------------------------ mount
const target = { x: 0, y: 0 };
const current = { x: 0, y: 0 };
let pointerBound = false;

function bindPointer() {
  if (pointerBound) return;
  pointerBound = true;
  window.addEventListener(
    "pointermove",
    (e) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2;
      target.y = (e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );
}

function mountScene(host: HTMLElement) {
  const kind = host.dataset.scene ?? "core";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    host.dataset.fallback = "true";
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const baseZ = kind === "core" ? 9 : 10.5;
  camera.position.set(0, 0, baseZ);

  scene.add(new THREE.AmbientLight(0x6688ff, 0.6));
  const key = new THREE.PointLight(SKY, 60, 30);
  key.position.set(4, 4, 6);
  const rim = new THREE.PointLight(0x2244ff, 40, 30);
  rim.position.set(-5, -3, -2);
  scene.add(key, rim);

  const rig = new THREE.Group();
  scene.add(rig);
  const parts = (SCENES[kind] ?? SCENES.core)(rig);

  // particle field
  const COUNT = 600;
  const pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const r = 5 + Math.random() * 9;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i * 3 + 2] = r * Math.cos(phi) - 2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: SKY, size: 0.045, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(particles);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = camera.aspect < 1 ? baseZ / Math.max(camera.aspect, 0.7) : baseZ;
    camera.updateProjectionMatrix();
  };
  resize();

  const clock = new THREE.Clock();
  const draw = (t: number) => {
    rig.rotation.y = t * 0.1 + current.x * 0.6;
    rig.rotation.x = current.y * 0.35 + Math.sin(t * 0.3) * 0.08;
    rig.position.y = Math.sin(t * 0.8) * 0.12 - Math.min(window.scrollY, 900) * 0.0012;
    rig.rotation.z = Math.min(window.scrollY, 900) * 0.0009;
    parts.update(t);
    particles.rotation.y = t * 0.02;
    renderer.render(scene, camera);
  };

  if (reduced) {
    new ResizeObserver(() => {
      resize();
      draw(1.5);
    }).observe(host);
    draw(1.5);
  } else {
    bindPointer();
    new ResizeObserver(resize).observe(host);
    let visible = true;
    new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(host);
    const frame = () => {
      requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      current.x += (target.x - current.x) * 0.05;
      current.y += (target.y - current.y) * 0.05;
      draw(clock.getElapsedTime());
    };
    frame();
  }
  host.classList.add("is-ready");
}

export function initHero3D() {
  document.querySelectorAll<HTMLElement>("[data-scene]").forEach(mountScene);
}

export function initTiltCards() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(hover: hover)").matches) return;

  document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty("--rx", `${(0.5 - py) * 10}deg`);
      el.style.setProperty("--ry", `${(px - 0.5) * 12}deg`);
      el.style.setProperty("--gx", `${px * 100}%`);
      el.style.setProperty("--gy", `${py * 100}%`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  });
}
