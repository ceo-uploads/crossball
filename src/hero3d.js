import * as THREE from 'three';
import triondaTextureUrl from './assets/trionda_color.jpg?url';

export function mountHero(canvas) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: !matchMedia('(pointer: coarse)').matches, alpha: true, powerPreference: 'low-power' });
  R.setPixelRatio(Math.min(devicePixelRatio, 1.5)); R.shadowMap.enabled = false;
  const S = new THREE.Scene(); S.fog = new THREE.FogExp2(0x050c1a, 0.032);
  const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 200); cam.position.set(0, 3.4, 10);

  // Pitch texture
  const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 640; const g = pc.getContext('2d');
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#1d7a43' : '#238a4d'; g.fillRect(i * 85.4, 0, 86, 640); }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.strokeRect(30, 30, 964, 580);
  g.beginPath(); g.moveTo(512, 30); g.lineTo(512, 610); g.stroke();
  g.beginPath(); g.arc(512, 320, 80, 0, 7); g.stroke();
  g.strokeRect(30, 170, 140, 300); g.strokeRect(854, 170, 140, 300);
  const tex = new THREE.CanvasTexture(pc); tex.anisotropy = 8;
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(44, 27.5), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 }));
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; S.add(pitch);

  // Goals
  const goal = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: .4 });
  [-1, 1].forEach(d => { const gp = new THREE.Group(); [[-1.8, 0], [1.8, 0]].forEach(([z]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.6, 8), goal); p.position.set(0, .8, z); gp.add(p); }); const bar = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.6, 8), goal); bar.rotation.x = Math.PI / 2; bar.position.y = 1.6; gp.add(bar); gp.position.x = d * 21.2; S.add(gp); });
  // Stands + crowd
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(34, 24, 9, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x0c1a33, side: THREE.DoubleSide, roughness: .7 }));
  bowl.position.y = 4; S.add(bowl);
  const N = 1400, cp = new Float32Array(N * 3), cc = new Float32Array(N * 3), pal = [0xffb020, 0xffffff, 0x3fa7ff, 0xff5a5a].map(c => new THREE.Color(c));
  for (let i = 0; i < N; i++) {
    const a = Math.random() * 6.283, t = Math.random(), r = 33 - t * 9, y = .5 + t * 8;
    cp.set([Math.cos(a) * r, y, Math.sin(a) * r * .72], i * 3);
    const c = pal[(Math.random() * 4) | 0]; cc.set([c.r, c.g, c.b], i * 3);
  }
  const crowd = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: .16, vertexColors: true, transparent: true, opacity: .85 }));
  crowd.geometry.setAttribute('position', new THREE.BufferAttribute(cp, 3)); crowd.geometry.setAttribute('color', new THREE.BufferAttribute(cc, 3)); S.add(crowd);

  // Floodlights
  const cones = [];
  S.add(new THREE.AmbientLight(0xc9d8f0, 1.25));
  S.add(new THREE.HemisphereLight(0xffefd6, 0x223653, 1.35));
  const keyLight = new THREE.DirectionalLight(0xffe6c1, 2.2); keyLight.position.set(-5, 12, 8); S.add(keyLight);
  [[-18, -11], [18, -11], [-18, 11], [18, 11]].forEach(([x, z], i) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 15, 8), new THREE.MeshStandardMaterial({ color: 0x1a2640 }));
    tower.position.set(x, 7.5, z); S.add(tower);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, .3), new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));
    lamp.position.set(x, 15.2, z); lamp.lookAt(0, 0, 0); S.add(lamp);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 20, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff3d1, transparent: true, opacity: .05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.set(x * .5, 7.6, z * .5); cone.lookAt(x, 15.2, z); cone.rotateX(Math.PI / 2); cone.userData.ph = i * 1.7; cones.push(cone); S.add(cone);
  });

  const ballTexture = new THREE.TextureLoader().load(triondaTextureUrl, undefined, undefined, error => console.error('Could not load the Trionda ball texture.', error));
  ballTexture.colorSpace = THREE.SRGBColorSpace;
  const ball = new THREE.Group();
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ map: ballTexture, roughness: .42, metalness: .025 }));
  ball.add(ballMesh);
  const ico = new THREE.IcosahedronGeometry(1, 0), icoPos = ico.getAttribute('position'), vertices = [], vertexIds = new Map(), faces = [], neighbors = [];
  const vertexId = p => {
    const v = new THREE.Vector3().fromBufferAttribute(icoPos, p).normalize(), key = v.toArray().map(x => x.toFixed(5)).join(',');
    if (!vertexIds.has(key)) { vertexIds.set(key, vertices.length); vertices.push(v); neighbors.push(new Set()); }
    return vertexIds.get(key);
  };
  for (let i = 0; i < icoPos.count; i += 3) {
    const face = [vertexId(i), vertexId(i + 1), vertexId(i + 2)];
    faces.push(face);
    face.forEach((v, j) => { neighbors[v].add(face[(j + 1) % 3]); neighbors[v].add(face[(j + 2) % 3]); });
  }
  const panels = [
    ...vertices.map((v, i) => [...neighbors[i]].map(n => v.clone().multiplyScalar(2 / 3).add(vertices[n].clone().multiplyScalar(1 / 3)).normalize())),
    ...faces.map(([a, b, c]) => [
      vertices[a].clone().lerp(vertices[b], 1 / 3).normalize(), vertices[b].clone().lerp(vertices[a], 1 / 3).normalize(),
      vertices[b].clone().lerp(vertices[c], 1 / 3).normalize(), vertices[c].clone().lerp(vertices[b], 1 / 3).normalize(),
      vertices[c].clone().lerp(vertices[a], 1 / 3).normalize(), vertices[a].clone().lerp(vertices[c], 1 / 3).normalize(),
    ]),
  ];
  const seamPositions = [], panelEdges = new Set();
  panels.forEach(panel => {
    const center = panel.reduce((sum, v) => sum.add(v), new THREE.Vector3()).normalize();
    const axis = Math.abs(center.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(axis, center).normalize(), up = new THREE.Vector3().crossVectors(center, right).normalize();
    panel.sort((a, b) => Math.atan2(a.dot(up), a.dot(right)) - Math.atan2(b.dot(up), b.dot(right)));
    const surface = panel.map(v => v.clone().normalize().multiplyScalar(1.02));
    for (let i = 0; i < surface.length; i++) {
      const a = surface[i], b = surface[(i + 1) % surface.length];
      const ak = a.toArray().map(v => v.toFixed(4)).join(','), bk = b.toArray().map(v => v.toFixed(4)).join(','), key = ak < bk ? `${ak}|${bk}` : `${bk}|${ak}`;
      if (!panelEdges.has(key)) { panelEdges.add(key); seamPositions.push(...a.toArray(), ...b.toArray()); }
    }
  });
  const seams = new THREE.BufferGeometry(); seams.setAttribute('position', new THREE.Float32BufferAttribute(seamPositions, 3));
  ball.add(new THREE.LineSegments(seams, new THREE.LineBasicMaterial({ color: 0x695940, transparent: true, opacity: .72 })));
  ball.scale.setScalar(1.15); S.add(ball);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .02; S.add(blob);

  // Dust
  const dp = new Float32Array(240 * 3).map(() => (Math.random() - .5) * 40);
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: .05, color: 0xfff3d1, transparent: true, opacity: .6 }));
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(dp, 3)); S.add(dust);

  const m = { x: 0, y: 0 }; let sy = 0, run = true, active = false, raf, t0 = performance.now(), lastFrame = 0;
  const onMove = ev => { m.x = ev.clientX / innerWidth - .5; m.y = ev.clientY / innerHeight - .5; };
  const onScroll = () => { sy = scrollY; };
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  addEventListener('pointermove', onMove); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', resize); resize();
  const camZ = () => (canvas.clientWidth < 700 ? 13 : 10);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const loop = () => {
    if (!run || !active || document.visibilityState !== 'visible') return;
    const now = performance.now();
    if (!reduce) raf = requestAnimationFrame(loop);
    if (!reduce && now - lastFrame < 1000 / 30) return;
    lastFrame = now;
    const t = (now - t0) / 1000, s = reduce ? 0 : 1;
    const ph = Math.abs(Math.sin(t * 1.6)), y = 1.2 + ph * 2.4 * s;
    const mobile = canvas.clientWidth < 700, ballX = mobile ? 1.1 : 5.7;
    ball.position.set(ballX + Math.sin(t * .5) * .75 * s, y + (mobile ? 1.3 : .8), Math.cos(t * .5) * 1.2 * s - sy * .004);
    ball.rotation.x += .012 * s; ball.rotation.y += .018 * s;
    blob.position.x = ball.position.x; blob.position.z = ball.position.z; blob.scale.setScalar(1.1 - ph * .35);
    crowd.rotation.y = t * .01 * s; dust.rotation.y = t * .02 * s;
    const prog = Math.min(1, sy / innerHeight); cones.forEach(c => { c.material.opacity = .045 + .025 * Math.sin(t * 1.3 + c.userData.ph); c.rotation.z = Math.sin(t * .4 + c.userData.ph) * .06 * s; });
    cam.position.z += (camZ() - prog * 6 - cam.position.z) * .06; cam.position.x += (m.x * 4 - cam.position.x) * .04; cam.position.y += (3.4 - m.y * 2 + sy * .004 - cam.position.y) * .04;
    cam.lookAt(0, 1.8 - sy * .002, 0); R.render(S, cam);
  };
  const observer = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (active) loop();
  });
  const onVisibility = () => { cancelAnimationFrame(raf); if (document.visibilityState === 'visible' && active) loop(); };
  observer.observe(canvas);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    run = false; cancelAnimationFrame(raf);
    observer.disconnect(); document.removeEventListener('visibilitychange', onVisibility);
    removeEventListener('pointermove', onMove); removeEventListener('scroll', onScroll); removeEventListener('resize', resize);
    S.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); ballTexture.dispose(); R.dispose();
  };
}
