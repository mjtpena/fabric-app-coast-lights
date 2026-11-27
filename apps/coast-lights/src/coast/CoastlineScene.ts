import * as THREE from 'three';

import type { CoastSnapshot } from '../domain/coast';
import type { CoastLens } from '../domain/today';
import {
  lighthouseColorForLens,
  normalizedTowerHeight,
  type CoastPalette,
} from './theme';

export interface CoastlineCallbacks {
  onPickEvent(eventId: string | null): void;
  onPickCapsule(): void;
  onReady(): void;
  onError(message: string): void;
}

interface LighthouseEntry {
  eventId: string;
  group: THREE.Group;
  beamPivot: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  lampMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  sweepSpeed: number; // rad/s inversely proportional to gapDaysFromPrev
  phase: number;
  basePos: THREE.Vector3;
}

interface BuoyEntry {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
}

const MONTH_SPAN_X = 28; // -14 (Jan) to +14 (Dec)

function dateToCoastX(iso: string): number {
  const m = Number(iso.slice(5, 7)) - 1;
  const d = Number(iso.slice(8, 10)) - 1;
  const frac = (m + d / 31) / 12;
  return -MONTH_SPAN_X / 2 + frac * MONTH_SPAN_X;
}

function monthToCoastX(monthIdx: number): number {
  const frac = (monthIdx + 0.5) / 12;
  return -MONTH_SPAN_X / 2 + frac * MONTH_SPAN_X;
}

export class CoastlineScene {
  private host: HTMLElement;
  private cb: CoastlineCallbacks;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private rootGroup = new THREE.Group();
  private lighthousesGroup = new THREE.Group();
  private sightLinesGroup = new THREE.Group();
  private fogBanksGroup = new THREE.Group();
  private buoysGroup = new THREE.Group();
  private chestGroup = new THREE.Group();
  private chestLidPivot: THREE.Group | null = null;
  private chestGlowMesh: THREE.Mesh | null = null;

  private waterMesh: THREE.Mesh | null = null;
  private waterBaseY: Float32Array | null = null;
  private headlandMat: THREE.MeshStandardMaterial | null = null;
  private headlandFarMat: THREE.MeshStandardMaterial | null = null;
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private horizonLight: THREE.DirectionalLight;

  private lighthouses: LighthouseEntry[] = [];
  private buoys: BuoyEntry[] = [];
  private pickables: THREE.Object3D[] = [];

  private palette: CoastPalette | null = null;
  private snapshot: CoastSnapshot | null = null;
  private lens: CoastLens = 'attendance';
  private focusEventId: string | null = null;
  private focusCapsule = false;
  private shiftPx = 0;
  private reduced = false;

  private yaw = 0.06;
  private pitch = 0.25;
  private distance = 25.5;
  private target = new THREE.Vector3(0.4, 1.1, 0.5);
  private dragging = false;
  private dragMoved = false;
  private lastPtr = { x: 0, y: 0 };

  private rafId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();

  constructor(host: HTMLElement, cb: CoastlineCallbacks) {
    this.host = host;
    this.cb = cb;

    const w = Math.max(host.clientWidth, 320);
    const h = Math.max(host.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 160);

    this.ambientLight = new THREE.AmbientLight(0x88b2d6, 0.72);
    this.keyLight = new THREE.DirectionalLight(0xffdfaa, 1.15);
    this.keyLight.position.set(-14, 12, -16);
    this.horizonLight = new THREE.DirectionalLight(0x4cc9e0, 0.55);
    this.horizonLight.position.set(14, 6, 12);
    this.scene.add(this.ambientLight, this.keyLight, this.horizonLight);

    this.scene.add(this.rootGroup);
    this.rootGroup.add(
      this.lighthousesGroup,
      this.sightLinesGroup,
      this.fogBanksGroup,
      this.buoysGroup,
      this.chestGroup,
    );

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      host.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch (err) {
      cb.onError(err instanceof Error ? err.message : 'WebGL initialization failed');
      this.resizeObserver = new ResizeObserver(() => undefined);
      return;
    }

    this.buildStaticCoast();
    this.buildQuayAndChest();
    this.bindInput();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(host);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.updateCamera();
    cb.onReady();
    this.loop();
  }

  private buildStaticCoast() {
    // Sea plane with vertex grid for slow swell
    const seaGeo = new THREE.PlaneGeometry(76, 46, 56, 32);
    seaGeo.rotateX(-Math.PI / 2);
    const pos = seaGeo.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.waterBaseY[i] = pos.getY(i);
    }
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0b2236,
      roughness: 0.28,
      metalness: 0.35,
      flatShading: true,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.set(0, 0, 8);
    this.waterMesh = sea;
    this.rootGroup.add(sea);

    // Sculpted rocky headlands along the north shore (z around -1.5 to -7)
    this.headlandMat = new THREE.MeshStandardMaterial({
      color: 0x152d40,
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    });
    this.headlandFarMat = new THREE.MeshStandardMaterial({
      color: 0x102436,
      roughness: 0.95,
      metalness: 0.05,
      flatShading: true,
    });

    // Near rocky coastline shelf
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = -16 + t * 32;
      const radius = 2.4 + ((i * 37) % 10) * 0.14;
      const height = 1.2 + Math.sin(t * Math.PI * 3.2 + 0.5) * 0.55 + ((i * 19) % 5) * 0.18;
      const geo = new THREE.ConeGeometry(radius, height, 7);
      const rock = new THREE.Mesh(geo, this.headlandMat);
      rock.scale.set(1.55, 1, 0.95);
      rock.position.set(x, height * 0.35 - 0.3, -2.1 - Math.sin(t * Math.PI * 2) * 0.9);
      this.rootGroup.add(rock);
    }

    // Distant mountain/headland silhouette behind the shore
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const x = -20 + t * 40;
      const h = 3.2 + Math.sin(t * Math.PI * 2.5 + 1.1) * 1.4;
      const geo = new THREE.ConeGeometry(4.6, h, 6);
      const ridge = new THREE.Mesh(geo, this.headlandFarMat);
      ridge.scale.set(1.8, 1, 0.7);
      ridge.position.set(x, h * 0.42 - 0.4, -7.8 - (i % 2) * 1.4);
      this.rootGroup.add(ridge);
    }
  }

  private buildQuayAndChest() {
    this.chestGroup.clear();
    const quayX = 11.4;
    const quayZ = 4.2;

    // Stone quay jetty
    const quayMat = new THREE.MeshStandardMaterial({ color: 0x22384a, roughness: 0.85 });
    const quay = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 2.2), quayMat);
    quay.position.set(quayX, 0.25, quayZ);
    this.chestGroup.add(quay);

    // Capsule chest base
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.7 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b85c, roughness: 0.3, metalness: 0.7 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.62, 0.85), woodMat);
    base.position.set(quayX, 0.92, quayZ);
    base.userData = { pickKind: 'capsule' };
    this.chestGroup.add(base);

    // Brass clasp
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.08), brassMat);
    clasp.position.set(quayX, 1.08, quayZ + 0.44);
    clasp.userData = { pickKind: 'capsule' };
    this.chestGroup.add(clasp);

    // Hinged lid pivot at rear top edge of chest
    const lidPivot = new THREE.Group();
    lidPivot.position.set(quayX, 1.23, quayZ - 0.42);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 0.88), woodMat);
    lid.position.set(0, 0.09, 0.42);
    lid.userData = { pickKind: 'capsule' };
    const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.9), brassMat);
    lidTrim.position.set(0, 0.02, 0.42);
    lidPivot.add(lid, lidTrim);
    this.chestGroup.add(lidPivot);
    this.chestLidPivot = lidPivot;

    // Soft interior glow visible when lid opens
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xffe299, transparent: true, opacity: 0.0 }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(quayX, 1.24, quayZ);
    this.chestGroup.add(glow);
    this.chestGlowMesh = glow;
  }

  public setTheme(palette: CoastPalette) {
    this.palette = palette;
    if (this.waterMesh) {
      (this.waterMesh.material as THREE.MeshStandardMaterial).color.set(palette.seaNear);
    }
    if (this.headlandMat) this.headlandMat.color.set(palette.headlandNear);
    if (this.headlandFarMat) this.headlandFarMat.color.set(palette.headlandFar);
    this.ambientLight.intensity = palette.isDark ? 0.68 : 1.08;
    this.keyLight.intensity = palette.isDark ? 1.15 : 1.35;
    this.rebuildDataMeshes();
  }

  public setData(snapshot: CoastSnapshot, lens: CoastLens) {
    this.snapshot = snapshot;
    this.lens = lens;
    this.rebuildDataMeshes();
  }

  public setFocus(eventId: string | null, capsuleFocused: boolean) {
    this.focusEventId = eventId;
    this.focusCapsule = capsuleFocused;
    for (const lh of this.lighthouses) {
      lh.ringMesh.visible = lh.eventId === eventId;
    }
    if (capsuleFocused) {
      this.target.set(10.5, 1.1, 3.8);
      this.distance = 13.5;
    } else if (eventId) {
      const found = this.lighthouses.find((l) => l.eventId === eventId);
      if (found) {
        this.target.set(found.basePos.x, 1.4, found.basePos.z + 0.6);
        this.distance = 14.5;
      }
    } else {
      this.target.set(0, 1.1, 0.5);
      this.distance = 22.5;
    }
    this.updateCamera();
  }

  public setShift(shiftPx: number) {
    this.shiftPx = shiftPx;
    this.updateCamera();
  }

  public setReduced(reduced: boolean) {
    this.reduced = reduced;
  }

  public zoom(factor: number) {
    this.distance = Math.max(9, Math.min(34, this.distance * factor));
    this.updateCamera();
  }

  public rotateBy(rad: number) {
    this.yaw = Math.max(-0.85, Math.min(0.85, this.yaw + rad));
    this.updateCamera();
  }

  public resetView() {
    this.yaw = 0.08;
    this.pitch = 0.24;
    this.distance = 22.5;
    this.target.set(0, 1.1, 0.5);
    this.updateCamera();
  }

  private rebuildDataMeshes() {
    if (!this.snapshot || !this.palette) return;
    const palette = this.palette;
    const snapshot = this.snapshot;

    this.lighthousesGroup.clear();
    this.sightLinesGroup.clear();
    this.fogBanksGroup.clear();
    this.buoysGroup.clear();
    this.lighthouses = [];
    this.buoys = [];
    this.pickables = [];

    // Register chest pickables
    this.chestGroup.traverse((obj) => {
      if (obj.userData?.pickKind === 'capsule') this.pickables.push(obj);
    });

    const posByEventId = new Map<string, THREE.Vector3>();

    // 1. Lighthouses along the coast in date order (west to east)
    const towerGeoCache = new THREE.CylinderGeometry(0.16, 0.28, 1, 10);
    const lanternGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10);
    const capGeo = new THREE.ConeGeometry(0.24, 0.22, 10);
    const beamGeo = new THREE.ConeGeometry(0.42, 3.4, 14, 1, true);
    beamGeo.translate(0, -1.7, 0);
    beamGeo.rotateZ(Math.PI / 2);

    const ringGeo = new THREE.RingGeometry(0.45, 0.58, 24);
    ringGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < snapshot.eventMetrics.length; i++) {
      const m = snapshot.eventMetrics[i];
      const x = dateToCoastX(m.event.on);
      const z = -1.2 - Math.sin((i / Math.max(1, snapshot.eventMetrics.length)) * Math.PI * 2.2) * 0.85;
      const normH = normalizedTowerHeight(m.event.attended);
      const towerH = 1.2 + normH * 2.3;

      const group = new THREE.Group();
      group.position.set(x, 0.25, z);

      const accentHex = lighthouseColorForLens(m, this.lens, palette);
      const towerMat = new THREE.MeshStandardMaterial({
        color: palette.towerBody,
        roughness: 0.65,
      });
      const tower = new THREE.Mesh(towerGeoCache, towerMat);
      tower.scale.set(1, towerH, 1);
      tower.position.y = towerH / 2;
      tower.userData = { pickKind: 'event', eventId: m.event.id };
      group.add(tower);
      this.pickables.push(tower);

      // Painted mid-band matching lens color
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.235, Math.max(0.28, towerH * 0.22), 10),
        new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5 }),
      );
      band.position.y = towerH * 0.55;
      band.userData = { pickKind: 'event', eventId: m.event.id };
      group.add(band);
      this.pickables.push(band);

      // Lantern room glowing bulb
      const lampMat = new THREE.MeshBasicMaterial({ color: accentHex });
      const lantern = new THREE.Mesh(lanternGeo, lampMat);
      lantern.position.y = towerH + 0.12;
      lantern.userData = { pickKind: 'event', eventId: m.event.id };
      group.add(lantern);
      this.pickables.push(lantern);

      const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: palette.towerBand, roughness: 0.4 }));
      cap.position.y = towerH + 0.34;
      group.add(cap);

      // Sweeping twin light beams (brightness = newcomer share, speed inversely proportional to gap)
      const beamOpacity = Math.min(0.42, 0.1 + m.newcomerShare * 1.15);
      const beamMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: beamOpacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamPivot = new THREE.Group();
      beamPivot.position.y = towerH + 0.14;
      const beamA = new THREE.Mesh(beamGeo, beamMat);
      const beamB = new THREE.Mesh(beamGeo, beamMat);
      beamB.rotation.y = Math.PI;
      beamPivot.add(beamA, beamB);
      group.add(beamPivot);

      // Focus ring at base
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: palette.focusRing, side: THREE.DoubleSide }),
      );
      ringMesh.position.y = 0.08;
      ringMesh.visible = this.focusEventId === m.event.id;
      group.add(ringMesh);

      this.lighthousesGroup.add(group);
      const topPos = new THREE.Vector3(x, towerH + 0.38, z);
      posByEventId.set(m.event.id, topPos);

      // Sweep period proportional to gapDaysFromPrev (short gap -> brisk sweep; long gap -> slow sweep)
      const sweepSpeed = 1.6 / Math.max(0.8, Math.min(4.5, m.gapDaysFromPrev / 10));
      this.lighthouses.push({
        eventId: m.event.id,
        group,
        beamPivot,
        beamMat,
        lampMat,
        ringMesh,
        sweepSpeed,
        phase: i * 0.72,
        basePos: new THREE.Vector3(x, 0.25, z),
      });
    }

    // 2. Retention sight-lines joining lighthouses that shared attendees
    const lineHighlight = this.lens === 'retention';
    for (const link of snapshot.overlaps) {
      const a = posByEventId.get(link.fromEventId);
      const b = posByEventId.get(link.toEventId);
      if (!a || !b) continue;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += 0.45 + Math.min(1.1, link.sharedCount * 0.04);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(18);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const opacity = lineHighlight
        ? Math.min(0.95, 0.35 + link.sharedCount * 0.03)
        : Math.min(0.5, 0.14 + link.sharedCount * 0.015);
      const mat = new THREE.LineBasicMaterial({
        color: palette.sightLine,
        transparent: true,
        opacity,
      });
      this.sightLinesGroup.add(new THREE.Line(geo, mat));
    }

    // 3. Fog banks over months with zero events (e.g., July)
    const fogMat = new THREE.MeshBasicMaterial({
      color: palette.fogColor,
      transparent: true,
      opacity: palette.isDark ? 0.14 : 0.22,
      depthWrite: false,
    });
    for (const mIdx of snapshot.fogMonths) {
      const fx = monthToCoastX(mIdx);
      for (let k = 0; k < 4; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.95 + (k % 2) * 0.35, 10, 8), fogMat);
        puff.scale.set(1.6, 0.32, 0.75);
        puff.position.set(fx + (k - 1.5) * 0.65, 0.42 + (k % 2) * 0.22, -1.1 + k * 0.28);
        this.fogBanksGroup.add(puff);
      }
    }

    // 4. Offshore contributor buoys (capped to top 36 contributors for crisp readability)
    const buoysToShow = snapshot.contributors.slice(0, 36);
    const maxPts = Math.max(1, buoysToShow[0]?.totalPoints ?? 1);
    const buoyGeo = new THREE.OctahedronGeometry(0.16, 1);

    for (let i = 0; i < buoysToShow.length; i++) {
      const c = buoysToShow[i];
      const t = (i + 0.5) / Math.max(1, buoysToShow.length);
      const bx = -12.5 + t * 23;
      const bz = 2.4 + ((i * 29) % 7) * 0.62;
      const scale = 0.65 + (c.totalPoints / maxPts) * (this.lens === 'points' ? 1.55 : 1.05);

      const mat = new THREE.MeshStandardMaterial({
        color: c.namedOk ? palette.buoyConsented : palette.buoyAnonymous,
        emissive: c.namedOk ? palette.buoyConsented : 0x000000,
        emissiveIntensity: c.namedOk ? (this.lens === 'points' ? 0.7 : 0.35) : 0,
        roughness: 0.45,
      });
      const buoy = new THREE.Mesh(buoyGeo, mat);
      buoy.scale.setScalar(scale);
      buoy.position.set(bx, 0.14, bz);
      this.buoysGroup.add(buoy);
      this.buoys.push({ mesh: buoy, baseY: 0.14, phase: i * 0.63 });
    }
  }

  private handleResize() {
    if (!this.renderer || this.disposed) return;
    const w = Math.max(this.host.clientWidth, 320);
    const h = Math.max(this.host.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.updateCamera();
  }

  private updateCamera() {
    const x = this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
    const y = this.target.y + Math.sin(this.pitch) * this.distance;
    const z = this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;
    this.camera.position.set(x, Math.max(1.8, y), z);
    this.camera.lookAt(this.target);

    if (this.shiftPx > 0 && this.host.clientWidth > 0) {
      const w = this.host.clientWidth;
      const h = this.host.clientHeight;
      this.camera.setViewOffset(w, h, this.shiftPx * 0.42, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
  }

  private bindInput() {
    const dom = this.renderer?.domElement;
    if (!dom) return;

    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.dragMoved = true;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.yaw = Math.max(-0.9, Math.min(0.9, this.yaw - dx * 0.005));
      this.pitch = Math.max(0.12, Math.min(0.65, this.pitch + dy * 0.004));
      this.updateCamera();
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved && e.target === dom) {
        this.pickAt(e.clientX, e.clientY);
      }
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.08 : 0.92);
      },
      { passive: false },
    );
  }

  private pickAt(clientX: number, clientY: number) {
    if (!this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length === 0) {
      this.cb.onPickEvent(null);
      return;
    }
    const data = hits[0].object.userData;
    if (data?.pickKind === 'capsule') {
      this.cb.onPickCapsule();
    } else if (data?.pickKind === 'event' && data.eventId) {
      this.cb.onPickEvent(data.eventId);
    }
  }

  private onVisibilityChange = () => {
    if (!document.hidden && !this.disposed) {
      this.clock.getDelta();
    }
  };

  private loop = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (document.hidden || !this.renderer) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    // Gentle ocean swell + lighthouse sweeps + buoy bobbing (paused when reduced motion)
    if (!this.reduced) {
      if (this.waterMesh && this.waterBaseY) {
        const pos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const wave = Math.sin(x * 0.25 + t * 0.85) * 0.08 + Math.cos(z * 0.35 + t * 0.65) * 0.06;
          pos.setY(i, this.waterBaseY[i] + wave);
        }
        pos.needsUpdate = true;
      }

      for (const lh of this.lighthouses) {
        lh.beamPivot.rotation.y = lh.phase + t * lh.sweepSpeed;
      }

      for (const b of this.buoys) {
        b.mesh.position.y = b.baseY + Math.sin(t * 1.4 + b.phase) * 0.05;
      }
    }

    // Capsule lid animation: open when capsule is opened
    if (this.chestLidPivot && this.chestGlowMesh) {
      const opened = this.snapshot?.capsule?.status === 'opened';
      const targetAngle = opened ? -1.35 : 0;
      this.chestLidPivot.rotation.x += (targetAngle - this.chestLidPivot.rotation.x) * Math.min(1, dt * 4);
      const glowMat = this.chestGlowMesh.material as THREE.MeshBasicMaterial;
      const targetGlow = opened ? 0.78 : this.focusCapsule ? 0.25 : 0;
      glowMat.opacity += (targetGlow - glowMat.opacity) * Math.min(1, dt * 4);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
  }
}
