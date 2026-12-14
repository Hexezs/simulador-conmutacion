import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const NODE_DEFS = {
  A:  { id: 'A',  label: 'Host A', role: 'Emisor',   type: 'host',   pos: [-6.6, 0,  0.0] },
  R1: { id: 'R1', label: 'R1',     role: 'Switch',   type: 'router', pos: [-2.2, 0, -2.5] },
  R2: { id: 'R2', label: 'R2',     role: 'Switch',   type: 'router', pos: [-2.2, 0,  2.5] },
  R3: { id: 'R3', label: 'R3',     role: 'Switch',   type: 'router', pos: [ 2.2, 0, -2.5] },
  R4: { id: 'R4', label: 'R4',     role: 'Switch',   type: 'router', pos: [ 2.2, 0,  2.5] },
  B:  { id: 'B',  label: 'Host B', role: 'Receptor', type: 'host',   pos: [ 6.6, 0,  0.0] },
};

export const LINK_DEFS = [
  ['A', 'R1'],
  ['A', 'R2'],
  ['R1', 'R3'],
  ['R1', 'R4'],
  ['R2', 'R3'],
  ['R2', 'R4'],
  ['R1', 'R2'],
  ['R3', 'R4'],
  ['R3', 'B'],
  ['R4', 'B'],
];

export function linkKey(a, b) {
  return [a, b].sort().join('-');
}

export class NetworkScene3D {
  constructor(container, labelsLayer) {
    this.container = container;
    this.labelsLayer = labelsLayer;
    this.nodes = new Map();
    this.links = new Map();
    this.particles = [];
    this.shockwaves = [];
    this.clickableMeshes = [];
    this.onNodeClick = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._pointerDownPos = { x: 0, y: 0 };
    this.defaultCamPos = new THREE.Vector3(2.1, 11.4, 16.8);
    this.defaultTarget = new THREE.Vector3(2.1, 0.2, 0.2);

    this._initRenderer();
    this._initLights();
    this._initFloor();
    this._buildTopology();
    this._initLabels();
    this._initInteraction();

    window.addEventListener('resize', () => this.onResize());
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f6fa);
    this.scene.fog = new THREE.Fog(0xf4f6fa, 22, 46);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 7;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.12;
    this.controls.minPolarAngle = 0.25;
  }

  _initLights() {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbe3ee, 1.15);
    hemi.position.set(0, 15, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.05);
    key.position.set(6, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 36;
    const d = 12;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 4;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xe0ecff, 0.45);
    fill.position.set(-9, 7, -6);
    this.scene.add(fill);
  }

  _initFloor() {
    const floorGeo = new THREE.PlaneGeometry(80, 80);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6fa,
      roughness: 0.95,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(32, 32, 0xdbe3ee, 0xe8edf5);
    grid.position.y = 0.002;
    this.scene.add(grid);

    // Subtle central stage pad
    const padGeo = new THREE.CylinderGeometry(8.8, 9.0, 0.06, 64);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
      transparent: true,
      opacity: 0.55,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = -0.02;
    pad.receiveShadow = true;
    this.scene.add(pad);
  }

  _buildTopology() {
    // Dynamic entities group (packets, cells, signals)
    this.entitiesGroup = new THREE.Group();
    this.scene.add(this.entitiesGroup);

    // Build Nodes
    Object.values(NODE_DEFS).forEach((def) => {
      const group = new THREE.Group();
      group.position.set(def.pos[0], 0, def.pos[2]);

      const whiteMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.05,
      });
      const softSlateMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.5,
        metalness: 0.05,
      });

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0x94a3b8,
        emissiveIntensity: 0.12,
        roughness: 0.3,
        metalness: 0.1,
      });

      let bufferFillMesh = null;
      let bufferContainer = null;
      let chassisMat = whiteMat;

      if (def.type === 'host') {
        // Minimalist pedestal + sleek screen/terminal
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.36, 32), whiteMat);
        base.position.y = 0.18;
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.045, 16, 48), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.36;
        group.add(ring);

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.85), whiteMat);
        body.position.y = 0.78;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        const screen = new THREE.Mesh(
          new THREE.BoxGeometry(0.92, 0.52, 0.06),
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            emissive: 0x3b82f6,
            emissiveIntensity: 0.18,
            roughness: 0.2,
          })
        );
        screen.position.set(0, 0.82, 0.41);
        group.add(screen);
      } else {
        // Minimalist Router / Switch node (individually toggleable)
        chassisMat = whiteMat.clone();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.94, 0.24, 32), softSlateMat);
        base.position.y = 0.12;
        base.castShadow = true;
        base.receiveShadow = true;
        base.userData.nodeId = def.id;
        group.add(base);

        const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.66, 1.18), chassisMat);
        chassis.position.y = 0.57;
        chassis.castShadow = true;
        chassis.receiveShadow = true;
        chassis.userData.nodeId = def.id;
        group.add(chassis);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), softSlateMat);
        cap.position.y = 0.94;
        cap.castShadow = true;
        cap.userData.nodeId = def.id;
        group.add(cap);

        const ring = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.24), ringMat);
        ring.position.y = 0.58;
        ring.userData.nodeId = def.id;
        group.add(ring);

        this.clickableMeshes.push(base, chassis, cap, ring);

        // 3D Vertical Buffer Gauge above router (hidden when 0)
        bufferContainer = new THREE.Group();
        bufferContainer.position.set(0, 1.12, 0);
        bufferContainer.visible = false;

        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 1.1, 0.28),
          new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            transparent: true,
            opacity: 0.45,
            roughness: 0.2,
          })
        );
        frame.position.y = 0.55;
        bufferContainer.add(frame);

        const fillGeo = new THREE.BoxGeometry(0.22, 1.04, 0.22);
        fillGeo.translate(0, 0.52, 0);
        bufferFillMesh = new THREE.Mesh(
          fillGeo,
          new THREE.MeshStandardMaterial({
            color: 0xd97706,
            emissive: 0xd97706,
            emissiveIntensity: 0.25,
            roughness: 0.3,
          })
        );
        bufferFillMesh.position.y = 0.03;
        bufferFillMesh.scale.y = 0.001;
        bufferContainer.add(bufferFillMesh);

        group.add(bufferContainer);
      }

      this.scene.add(group);
      this.nodes.set(def.id, {
        def,
        group,
        ringMat,
        chassisMat,
        bufferContainer,
        bufferFillMesh,
        baseX: def.pos[0],
        baseZ: def.pos[2],
        targetY: 0,
        offline: false,
        shakeTimer: 0,
        bounceTimer: 0,
        anchorPos: new THREE.Vector3(def.pos[0], 0.58, def.pos[2]),
        labelPos: new THREE.Vector3(def.pos[0], def.type === 'host' ? 1.55 : 1.45, def.pos[2]),
        pulseTimer: 0,
      });
    });

    // Build Links
    LINK_DEFS.forEach(([a, b]) => {
      const pA = this.nodes.get(a).anchorPos;
      const pB = this.nodes.get(b).anchorPos;
      const dir = new THREE.Vector3().subVectors(pB, pA);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);

      const geo = new THREE.CylinderGeometry(0.055, 0.055, len, 14);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.4,
        metalness: 0.08,
        transparent: true,
        opacity: 0.72,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      this.scene.add(mesh);

      // Outer subtle glow tube for dedicated circuits / active virtual paths
      const glowGeo = new THREE.CylinderGeometry(0.13, 0.13, len, 14);
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.position.copy(mid);
      glowMesh.quaternion.copy(mesh.quaternion);
      this.scene.add(glowMesh);

      this.links.set(linkKey(a, b), { mesh, mat, glowMesh, glowMat, a, b });
    });
  }

  _initLabels() {
    this.labelEls = new Map();
    Object.values(NODE_DEFS).forEach((def) => {
      const el = document.createElement('div');
      el.className = 'node-label';
      const isSwitchable = def.type === 'router';
      el.innerHTML = `
        <span class="node-status-tag"></span>
        <div class="node-pill ${isSwitchable ? 'interactive' : ''}" ${isSwitchable ? 'title="Clic para apagar o encender este nodo"' : ''}>
          ${isSwitchable ? '<span class="power-dot"></span>' : ''}
          <span>${def.label}</span>
          <span class="node-role">${def.role}</span>
        </div>
      `;
      if (isSwitchable) {
        const pill = el.querySelector('.node-pill');
        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onNodeClick?.(def.id);
        });
      }
      this.labelsLayer.appendChild(el);
      this.labelEls.set(def.id, {
        root: el,
        pillEl: el.querySelector('.node-pill'),
        roleEl: el.querySelector('.node-role'),
        statusEl: el.querySelector('.node-status-tag'),
      });
    });
  }

  _initInteraction() {
    const dom = this.renderer.domElement;

    const getHitNode = (event) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
      return hits.length > 0 ? hits[0].object.userData.nodeId : null;
    };

    dom.addEventListener('pointerdown', (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointermove', (e) => {
      const hitId = getHitNode(e);
      dom.style.cursor = hitId ? 'pointer' : 'grab';
    });

    dom.addEventListener('pointerup', (e) => {
      const dx = e.clientX - this._pointerDownPos.x;
      const dy = e.clientY - this._pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // Was an orbit drag, not a click
      const hitId = getHitNode(e);
      if (hitId) {
        this.onNodeClick?.(hitId);
      }
    });
  }

  setNodeOffline(nodeId, offline, isCrash = false) {
    const node = this.nodes.get(nodeId);
    const labelEntry = this.labelEls.get(nodeId);
    if (!node) return;

    node.offline = offline;
    if (labelEntry?.pillEl) {
      labelEntry.pillEl.classList.toggle('offline', offline);
    }

    if (offline) {
      node.targetY = -0.11;
      this.setNodeBuffer(nodeId, 0);
      node.chassisMat.color.setHex(isCrash ? 0x94a3b8 : 0xcbd5e1);
      node.chassisMat.roughness = 0.78;
      this.setNodeAccent(nodeId, isCrash ? 0xdc2626 : 0x64748b, isCrash ? 0.35 : 0.05);
      this.setNodeStatus(nodeId, isCrash ? 'FALLO · OFF' : 'APAGADO', isCrash ? 'err' : 'off');

      if (isCrash) {
        node.shakeTimer = 0.42;
        this.spawnBurst(node.anchorPos, 0xdc2626);
        this.spawnShockwave(new THREE.Vector3(node.baseX, 0.06, node.baseZ), 0xdc2626);
      }
    } else {
      node.targetY = 0;
      node.bounceTimer = 0.28;
      node.chassisMat.color.setHex(0xffffff);
      node.chassisMat.roughness = 0.35;
      this.setNodeAccent(nodeId, 0x059669, 0.35);
      this.setNodeStatus(nodeId, 'ENCENDIDO', 'ok');
      setTimeout(() => {
        if (!node.offline && labelEntry?.statusEl.textContent === 'ENCENDIDO') {
          this.setNodeStatus(nodeId, '');
          this.setNodeAccent(nodeId, 0x94a3b8, 0.12);
        }
      }, 900);
    }

    this._refreshLinksForOfflineNodes();
  }

  _refreshLinksForOfflineNodes() {
    this.links.forEach((l) => {
      const aOff = this.nodes.get(l.a)?.offline;
      const bOff = this.nodes.get(l.b)?.offline;
      if (aOff || bOff) {
        l.mat.color.setHex(0xdbe3ee);
        l.mat.emissive.setHex(0x000000);
        l.mat.emissiveIntensity = 0;
        l.mat.opacity = 0.2;
        l.mesh.scale.set(0.7, 1, 0.7);
        l.glowMat.opacity = 0;
      } else if (l.mat.opacity < 0.5) {
        l.mat.color.setHex(0xcbd5e1);
        l.mat.opacity = 0.72;
        l.mesh.scale.set(1, 1, 1);
      }
    });
  }

  spawnShockwave(position, color = 0xdc2626) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 36),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(position);
    this.entitiesGroup.add(ring);
    this.shockwaves.push({ mesh: ring, life: 0.55, maxLife: 0.55 });
  }

  triggerNodeRing(nodeId, color = 0x0ea5e9) {
    const node = this.nodes.get(nodeId);
    if (!node) return;
    node.bounceTimer = 0.32;
    this.spawnShockwave(new THREE.Vector3(node.baseX, 0.08, node.baseZ), color);
  }

  setNodeRole(nodeId, roleText) {
    const entry = this.labelEls.get(nodeId);
    if (entry) entry.roleEl.textContent = roleText;
  }

  setNodeStatus(nodeId, text = '', styleClass = '') {
    const entry = this.labelEls.get(nodeId);
    if (!entry) return;
    entry.statusEl.className = 'node-status-tag';
    if (text) {
      entry.statusEl.textContent = text;
      entry.statusEl.classList.add('visible');
      if (styleClass) entry.statusEl.classList.add(styleClass);
    } else {
      entry.statusEl.textContent = '';
    }
  }

  setNodeAccent(nodeId, hexColor, intensity = 0.35) {
    const node = this.nodes.get(nodeId);
    if (!node) return;
    node.ringMat.color.setHex(hexColor);
    node.ringMat.emissive.setHex(hexColor);
    node.ringMat.emissiveIntensity = intensity;
  }

  setNodeBuffer(nodeId, ratio, hexColor = 0xd97706) {
    const node = this.nodes.get(nodeId);
    if (!node || !node.bufferContainer || !node.bufferFillMesh) return;
    if (ratio <= 0.005) {
      node.bufferContainer.visible = false;
      node.bufferFillMesh.scale.y = 0.001;
      return;
    }
    node.bufferContainer.visible = true;
    node.bufferFillMesh.scale.y = Math.max(0.02, Math.min(1, ratio));
    node.bufferFillMesh.material.color.setHex(hexColor);
    node.bufferFillMesh.material.emissive.setHex(hexColor);
  }

  setLinkState(a, b, { color = 0xcbd5e1, emissive = 0x000000, glow = 0, opacity = 0.72, scale = 1 } = {}) {
    const link = this.links.get(linkKey(a, b));
    if (!link) return;
    link.mat.color.setHex(color);
    link.mat.emissive.setHex(emissive);
    link.mat.emissiveIntensity = glow > 0 ? 0.45 : 0;
    link.mat.opacity = opacity;
    link.mesh.scale.set(scale, 1, scale);
    link.glowMat.color.setHex(color);
    link.glowMat.opacity = glow;
  }

  resetVisuals() {
    this.nodes.forEach((n, id) => {
      this.setNodeBuffer(id, 0);
      if (n.offline) {
        this.setNodeAccent(id, 0x64748b, 0.05);
        this.setNodeStatus(id, 'APAGADO', 'off');
      } else {
        this.setNodeAccent(id, 0x94a3b8, 0.12);
        this.setNodeStatus(id, '');
      }
    });
    this.links.forEach((l) => {
      l.mat.color.setHex(0xcbd5e1);
      l.mat.emissive.setHex(0x000000);
      l.mat.emissiveIntensity = 0;
      l.mat.opacity = 0.72;
      l.mesh.scale.set(1, 1, 1);
      l.glowMat.opacity = 0;
    });
    this._refreshLinksForOfflineNodes();
    this.clearEntities();
  }

  clearEntities() {
    while (this.entitiesGroup.children.length > 0) {
      const child = this.entitiesGroup.children[0];
      this.entitiesGroup.remove(child);
    }
    this.particles = [];
    this.shockwaves = [];
  }

  getNodePosition(id) {
    return this.nodes.get(id).anchorPos.clone();
  }

  createEntityMesh(kind, { color = 0x2563eb, headerColor = 0x1e293b } = {}) {
    const group = new THREE.Group();

    if (kind === 'signal') {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 24, 24),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.45,
          roughness: 0.2,
        })
      );
      group.add(orb);
    } else if (kind === 'stream') {
      const pill = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.48, 8, 16),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.4,
          roughness: 0.25,
        })
      );
      pill.rotation.z = Math.PI / 2;
      group.add(pill);
    } else if (kind === 'packet') {
      // Structured packet: payload + header cap (clearly shows framing/overhead)
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.34, 0.38),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.18,
          roughness: 0.3,
        })
      );
      body.castShadow = true;
      group.add(body);

      const header = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.36, 0.4),
        new THREE.MeshStandardMaterial({
          color: headerColor,
          roughness: 0.35,
        })
      );
      header.position.x = 0.34;
      header.castShadow = true;
      group.add(header);
    } else if (kind === 'frame') {
      // Lighter Frame Relay frame (slimmer header)
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.28, 0.34),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.2,
          roughness: 0.28,
        })
      );
      body.castShadow = true;
      group.add(body);

      const header = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.3, 0.36),
        new THREE.MeshStandardMaterial({
          color: headerColor,
          roughness: 0.35,
        })
      );
      header.position.x = 0.29;
      group.add(header);
    } else if (kind === 'ack') {
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.45,
          roughness: 0.2,
        })
      );
      group.add(diamond);
    } else if (kind === 'cell') {
      // Fixed 53-byte ATM cell: 5B header + 48B payload (compact uniform block)
      const payload = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.22, 0.24),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.25,
          roughness: 0.25,
        })
      );
      payload.castShadow = true;
      group.add(payload);

      const header5B = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.23, 0.25),
        new THREE.MeshStandardMaterial({
          color: headerColor,
          roughness: 0.3,
        })
      );
      header5B.position.x = 0.19;
      group.add(header5B);
    }

    this.entitiesGroup.add(group);
    return group;
  }

  removeEntityMesh(mesh) {
    if (mesh && mesh.parent === this.entitiesGroup) {
      this.entitiesGroup.remove(mesh);
    }
  }

  orientAlong(mesh, fromPos, toPos) {
    const dir = new THREE.Vector3().subVectors(toPos, fromPos);
    if (dir.lengthSq() < 0.0001) return;
    const angle = Math.atan2(-dir.z, dir.x);
    mesh.rotation.y = angle;
  }

  spawnBurst(position, color = 0xdc2626) {
    const count = 12;
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })
      );
      p.position.copy(position);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.2,
        Math.random() * 2.4 + 0.6,
        (Math.random() - 0.5) * 3.2
      );
      this.entitiesGroup.add(p);
      this.particles.push({ mesh: p, vel, life: 0.65, maxLife: 0.65 });
    }
  }

  resetCamera() {
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _updateLabels() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const proj = new THREE.Vector3();

    this.nodes.forEach((node, id) => {
      const el = this.labelEls.get(id)?.root;
      if (!el) return;
      proj.copy(node.labelPos);
      if (node.bufferContainer && node.bufferContainer.visible) {
        proj.y += 0.95;
      }
      proj.project(this.camera);

      if (proj.z > 1) {
        el.style.opacity = '0';
        return;
      }
      const x = (proj.x * 0.5 + 0.5) * w;
      const y = (-proj.y * 0.5 + 0.5) * h;
      el.style.opacity = '1';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    });
  }

  render(dt) {
    const safeDt = Math.min(dt, 0.05);

    // Animate node power sink / bounce / crash shake
    this.nodes.forEach((node) => {
      node.group.position.y += (node.targetY - node.group.position.y) * Math.min(1, safeDt * 12);

      if (node.shakeTimer > 0) {
        node.shakeTimer = Math.max(0, node.shakeTimer - safeDt);
        const amp = (node.shakeTimer / 0.42) * 0.16;
        node.group.position.x = node.baseX + (Math.random() - 0.5) * 2 * amp;
        node.group.position.z = node.baseZ + (Math.random() - 0.5) * 2 * amp;
      } else {
        node.group.position.x = node.baseX;
        node.group.position.z = node.baseZ;
      }

      if (node.bounceTimer > 0) {
        node.bounceTimer = Math.max(0, node.bounceTimer - safeDt);
        const t = 1 - node.bounceTimer / 0.28;
        const s = 1 + Math.sin(t * Math.PI) * 0.08;
        node.group.scale.set(s, s, s);
      } else {
        node.group.scale.set(1, 1, 1);
      }
    });

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= safeDt;
      if (sw.life <= 0) {
        this.removeEntityMesh(sw.mesh);
        this.shockwaves.splice(i, 1);
      } else {
        const p = 1 - sw.life / sw.maxLife;
        const scale = 1 + p * 3.8;
        sw.mesh.scale.set(scale, scale, 1);
        sw.mesh.material.opacity = (1 - p) * 0.8;
      }
    }

    // Update burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= safeDt;
      if (p.life <= 0) {
        this.removeEntityMesh(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 5.2 * safeDt;
        p.mesh.position.addScaledVector(p.vel, safeDt);
        p.mesh.material.opacity = p.life / p.maxLife;
        const s = 0.5 + 0.5 * (p.life / p.maxLife);
        p.mesh.scale.setScalar(s);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this._updateLabels();
  }
}
