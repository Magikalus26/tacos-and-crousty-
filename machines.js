/**
 * machines.js — Équipements 3D diégétiques avec machine à états stricte
 * (OFF, HEATING, READY, COOKING, BURNT) pour chaque appareil du snack.
 */
import * as THREE from 'three';
import {
  COOK_STATE,
  MEATS,
  SAUCES,
  SAUCE_LIST,
  createBanknoteMesh,
  createCoinMesh,
  createFoodItem,
  createLabelTexture,
  createSauceBottleTexture,
  createSurfaceTexture,
  createTicketMesh,
  stampTicketServed,
  updateDishVisual,
  updateFoodCookVisual,
} from './cooking.js';

export const MACHINE_STATES = Object.freeze({
  OFF: 'OFF',
  HEATING: 'HEATING',
  READY: 'READY',
  COOKING: 'COOKING',
  BURNT: 'BURNT',
});

// Helper pour tagger tous les descendants raycastables d'un composant interactif
export function markInteractive(obj, meta) {
  obj.userData.interact = meta;
  obj.traverse((child) => {
    if (child.isMesh) {
      child.userData.interact = meta;
    }
  });
  return obj;
}

// ---------------------------------------------------------------------------
// Système de particules légères (vapeur blanche, bulles d'huile, fumée noire)
// ---------------------------------------------------------------------------

export class KitchenParticles {
  constructor(scene) {
    this.pool = [];
    const geo = new THREE.SphereGeometry(0.022, 6, 5);

    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vy: 0.3,
        vx: 0,
        vz: 0,
        startScale: 0.6,
        endScale: 2.2,
      });
    }
  }

  emit(worldPos, type = 'steam') {
    const p = this.pool.find((item) => !item.active);
    if (!p) return;

    p.active = true;
    p.life = 0;
    p.mesh.visible = true;
    p.mesh.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.14,
      worldPos.y + Math.random() * 0.03,
      worldPos.z + (Math.random() - 0.5) * 0.14
    );

    if (type === 'smoke') {
      p.mat.color.setHex(0x1f1d1c);
      p.maxLife = 1.25 + Math.random() * 0.45;
      p.vy = 0.34 + Math.random() * 0.15;
      p.startScale = 0.85;
      p.endScale = 2.8;
    } else if (type === 'bubble') {
      p.mat.color.setHex(0xfce694);
      p.maxLife = 0.32 + Math.random() * 0.18;
      p.vy = 0.14 + Math.random() * 0.08;
      p.startScale = 0.4;
      p.endScale = 0.85;
    } else {
      // steam
      p.mat.color.setHex(0xf5f7fa);
      p.maxLife = 0.85 + Math.random() * 0.4;
      p.vy = 0.25 + Math.random() * 0.14;
      p.startScale = 0.65;
      p.endScale = 2.1;
    }

    p.vx = (Math.random() - 0.5) * 0.06;
    p.vz = (Math.random() - 0.5) * 0.06;
    p.mesh.scale.setScalar(p.startScale);
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const s = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(s);
      p.mat.opacity = Math.sin(t * Math.PI) * 0.45;
    }
  }
}

// ---------------------------------------------------------------------------
// Base Machine à États stricte
// ---------------------------------------------------------------------------

class ApplianceBase {
  constructor(name) {
    this.name = name;
    this.state = MACHINE_STATES.OFF;
    this.powered = true;
    this.temperature = 20;
    this.group = new THREE.Group();
  }

  transitionState(nextState) {
    if (!Object.values(MACHINE_STATES).includes(nextState)) {
      throw new Error(`État invalide pour ${this.name}: ${nextState}`);
    }
    this.state = nextState;
  }

  getAmps() {
    return 0;
  }

  cutPower() {
    this.powered = false;
    this.transitionState(MACHINE_STATES.OFF);
  }

  restorePower() {
    this.powered = true;
  }
}

// ---------------------------------------------------------------------------
// 1. Interrupteur mural & Tableau électrique 32A
// ---------------------------------------------------------------------------

export class ElectricalSystem {
  constructor(scene, neonLights, neonTubeMaterials, sound) {
    this.sound = sound;
    this.neonLights = neonLights;
    this.neonTubeMaterials = neonTubeMaterials;
    this.lightsSwitchOn = true;
    this.breakerTripped = false;
    this.maxAmps = 32;
    this.currentAmps = 0;
    this.overloadTimer = 0;
    this.overloadWarning = false;
    this.flickerPhase = 0;

    this.switchGroup = new THREE.Group();
    this.panelGroup = new THREE.Group();
    this._buildWallSwitch();
    this._buildBreakerPanel();

    scene.add(this.switchGroup, this.panelGroup);
    this._syncNeons(1);
    this._redrawAmpCanvas();
  }

  _buildWallSwitch() {
    this.switchGroup.position.set(-2.22, 1.42, -0.84);
    this.switchGroup.rotation.y = Math.PI / 2;

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, 0.022),
      new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.5 })
    );
    this.switchGroup.add(plate);

    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.095, 0.03),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('NÉONS', '#1e2024', '#ffbe3b'),
        roughness: 0.6,
      })
    );
    lbl.position.set(0, 0.044, 0.013);
    this.switchGroup.add(lbl);

    this.rockerPivot = new THREE.Group();
    this.rockerPivot.position.set(0, -0.012, 0.014);
    const rocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.062, 0.018),
      new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.35 })
    );
    this.rockerPivot.add(rocker);
    this.switchGroup.add(this.rockerPivot);

    this.switchLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x3ee89e,
        emissive: 0x3ee89e,
        emissiveIntensity: 1.1,
      })
    );
    this.switchLed.position.set(0, -0.056, 0.015);
    this.switchGroup.add(this.switchLed);

    markInteractive(this.switchGroup, {
      kind: 'wall_light_switch',
      target: this,
    });
  }

  _buildBreakerPanel() {
    this.panelGroup.position.set(-2.21, 1.50, -0.24);
    this.panelGroup.rotation.y = Math.PI / 2;

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.42, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x5c636b, metalness: 0.45, roughness: 0.48 })
    );
    this.panelGroup.add(box);

    // Canvas cadran ampèremètre + état tableau
    this.ampCanvas = document.createElement('canvas');
    this.ampCanvas.width = 256;
    this.ampCanvas.height = 192;
    this.ampCtx = this.ampCanvas.getContext('2d');
    this.ampTex = new THREE.CanvasTexture(this.ampCanvas);
    this.ampTex.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.21),
      new THREE.MeshStandardMaterial({ map: this.ampTex, roughness: 0.4 })
    );
    screen.position.set(0, 0.07, 0.047);
    this.panelGroup.add(screen);

    // Levier disjoncteur principal
    const leverBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.095, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.6 })
    );
    leverBase.position.set(0, -0.105, 0.048);
    this.panelGroup.add(leverBase);

    this.breakerPivot = new THREE.Group();
    this.breakerPivot.position.set(0, -0.105, 0.064);
    const leverBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.026, 0.042),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.35 })
    );
    leverBar.position.z = 0.016;
    this.breakerPivot.add(leverBar);
    this.panelGroup.add(this.breakerPivot);

    markInteractive(this.panelGroup, {
      kind: 'breaker_panel',
      target: this,
    });
  }

  toggleLights() {
    this.lightsSwitchOn = !this.lightsSwitchOn;
    this.sound.playSwitchClick(this.lightsSwitchOn);
    this._syncNeons(1);
  }

  toggleBreaker(appliances) {
    if (this.breakerTripped) {
      this.breakerTripped = false;
      this.overloadTimer = 0;
      this.overloadWarning = false;
      this.sound.playBreakerReset();
      for (const a of appliances) a.restorePower();
      this._syncNeons(1);
      this._redrawAmpCanvas();
    } else {
      this.tripBreaker(appliances);
    }
  }

  tripBreaker(appliances) {
    if (this.breakerTripped) return;
    this.breakerTripped = true;
    this.overloadTimer = 0;
    this.overloadWarning = false;
    this.sound.playBreakerTrip();
    for (const a of appliances) a.cutPower();
    this._syncNeons(0);
    this._redrawAmpCanvas();
  }

  _syncNeons(flickerMult) {
    const active = this.lightsSwitchOn && !this.breakerTripped;
    this.rockerPivot.rotation.x = this.lightsSwitchOn ? -0.26 : 0.26;
    this.breakerPivot.rotation.x = this.breakerTripped ? 0.55 : -0.45;

    this.switchLed.material.color.setHex(active ? 0x3ee89e : 0x5c2020);
    this.switchLed.material.emissive.setHex(active ? 0x3ee89e : 0x000000);

    const intensity = active ? 2.45 * flickerMult : 0;
    for (const l of this.neonLights) {
      l.intensity = intensity;
    }
    for (const mat of this.neonTubeMaterials) {
      mat.emissiveIntensity = active ? 1.55 * flickerMult : 0.04;
      mat.color.setHex(active ? 0xffffff : 0x7c8085);
    }
  }

  _redrawAmpCanvas() {
    const ctx = this.ampCtx;
    ctx.fillStyle = '#181c20';
    ctx.fillRect(0, 0, 256, 192);

    ctx.fillStyle = this.breakerTripped ? '#d93829' : this.overloadWarning ? '#f59e0b' : '#22a06b';
    ctx.fillRect(0, 0, 256, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.breakerTripped ? 'DISJONCTÉ ! RÉARMER' : 'TABLEAU ÉLECTRIQUE 32A',
      128,
      24
    );

    // Arc cadran analogique (0A -> 40A)
    const cx = 128;
    const cy = 148;
    const r = 74;
    ctx.lineWidth = 14;

    // Zone verte (0..26A)
    ctx.strokeStyle = '#2ec486';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI + (26 / 40) * Math.PI);
    ctx.stroke();

    // Zone orange (26..32A)
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI + (26 / 40) * Math.PI, Math.PI + (32 / 40) * Math.PI);
    ctx.stroke();

    // Zone rouge surcharge (32..40A)
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI + (32 / 40) * Math.PI, Math.PI * 2);
    ctx.stroke();

    // Aiguille
    const clamped = Math.min(40, Math.max(0, this.currentAmps));
    const angle = Math.PI + (clamped / 40) * Math.PI;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * (r - 8), cy + Math.sin(angle) * (r - 8));
    ctx.stroke();

    ctx.fillStyle = '#f5f2eb';
    ctx.font = '900 26px monospace';
    ctx.fillText(`${Math.round(this.currentAmps)} A / 32 A`, cx, 178);

    this.ampTex.needsUpdate = true;
  }

  update(dt, appliances) {
    let total = 0;
    if (!this.breakerTripped) {
      if (this.lightsSwitchOn) total += 1;
      for (const a of appliances) total += a.getAmps();
    }

    const prevInt = Math.round(this.currentAmps);
    this.currentAmps += (total - this.currentAmps) * Math.min(1, dt * 8);

    if (!this.breakerTripped && total > this.maxAmps) {
      this.overloadWarning = true;
      this.overloadTimer += dt;
      this.flickerPhase += dt * 28;
      const flicker = 0.45 + Math.abs(Math.sin(this.flickerPhase)) * 0.55;
      this._syncNeons(flicker);
      if (this.overloadTimer >= 2.2) {
        this.tripBreaker(appliances);
      }
    } else {
      if (this.overloadWarning) {
        this.overloadWarning = false;
        this._syncNeons(1);
      }
      this.overloadTimer = Math.max(0, this.overloadTimer - dt * 1.5);
    }

    if (Math.round(this.currentAmps) !== prevInt || this.overloadWarning) {
      this._redrawAmpCanvas();
    }
  }

  isNeonsActive() {
    return this.lightsSwitchOn && !this.breakerTripped;
  }
}

// ---------------------------------------------------------------------------
// 2. Caisse enregistreuse tactile, Imprimante ticket, Tiroir-caisse, Clochette,
//    Plateau client & Barre métallique du passe-plat
// ---------------------------------------------------------------------------

export class CashRegisterStation {
  constructor(scene, sound) {
    this.sound = sound;
    this.totalMoney = 0;
    this.currentOrder = null;
    this.lastResult = null;
    this.lastResultTimer = 0;
    this.drawerOpenAmount = 0;
    this.drawerOpenTimer = 0;
    this.billCount = 0;
    this.coinCount = 0;

    // Ticket en cours de sortie imprimante
    this.printerTicket = null;
    this.printerProgress = 1;

    // Tickets accrochés sur la barre métallique du passe-plat (4 emplacements)
    this.railSlots = [null, null, null, null];
    this.railSlotPositions = [];

    // Plat actuellement posé sur le plateau client
    this.servedDishMesh = null;

    this.group = new THREE.Group();
    this._buildRegister();
    this._buildPrinter();
    this._buildBell();
    this._buildServingTray();
    this._buildTicketRail();

    scene.add(this.group);
    this.redrawPosScreen();
  }

  _buildRegister() {
    this.posGroup = new THREE.Group();
    this.posGroup.position.set(-1.14, 0.92, -1.36);
    this.posGroup.rotation.y = 0.22;
    this.group.add(this.posGroup);

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x202327, roughness: 0.45, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.4, metalness: 0.5 });

    // Caisson tiroir-caisse
    const drawerHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.38), darkMat);
    drawerHousing.position.set(0, 0.055, 0);
    this.posGroup.add(drawerHousing);

    // Tiroir-caisse coulissant (avec compartiments billets & pièces)
    this.drawerTray = new THREE.Group();
    this.drawerTray.position.set(0, 0.055, 0.01);
    const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.014, 0.34), trimMat);
    trayBottom.position.y = -0.036;
    const trayFront = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.085, 0.02), darkMat);
    trayFront.position.set(0, 0, 0.175);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.016, 0.018),
      new THREE.MeshStandardMaterial({ color: 0xc8cfd6, metalness: 0.8, roughness: 0.25 })
    );
    handle.position.set(0, 0.008, 0.19);
    this.drawerTray.add(trayBottom, trayFront, handle);

    // Séparateurs internes tiroir
    const divMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.7 });
    for (let i = -1; i <= 1; i++) {
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.28), divMat);
      div.position.set(i * 0.095, -0.008, 0.01);
      this.drawerTray.add(div);
    }

    this.moneyContainer = new THREE.Group();
    this.moneyContainer.position.set(0, -0.025, 0.02);
    this.drawerTray.add(this.moneyContainer);
    this.posGroup.add(this.drawerTray);

    // Pied et écran tactile incliné
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.10), darkMat);
    stand.position.set(0, 0.18, -0.05);
    this.posGroup.add(stand);

    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.27, 0.03), darkMat);
    screenBezel.position.set(0, 0.31, 0.0);
    screenBezel.rotation.x = -0.34;
    this.posGroup.add(screenBezel);

    this.posCanvas = document.createElement('canvas');
    this.posCanvas.width = 512;
    this.posCanvas.height = 360;
    this.posCtx = this.posCanvas.getContext('2d');
    this.posTex = new THREE.CanvasTexture(this.posCanvas);
    this.posTex.colorSpace = THREE.SRGBColorSpace;

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.35, 0.24),
      new THREE.MeshStandardMaterial({
        map: this.posTex,
        emissiveMap: this.posTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.42,
        roughness: 0.25,
      })
    );
    screenMesh.position.set(0, 0.313, 0.017);
    screenMesh.rotation.x = -0.34;
    this.posGroup.add(screenMesh);

    // Zone tactile cliquable "IMPRIMER TICKET" sur l'écran (et tout l'écran tactile)
    markInteractive(screenMesh, {
      kind: 'pos_print_button',
      target: this,
    });
  }

  _buildPrinter() {
    this.printerGroup = new THREE.Group();
    this.printerGroup.position.set(-0.66, 0.92, -1.36);
    this.printerGroup.rotation.y = 0.12;
    this.group.add(this.printerGroup);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.13, 0.19),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.45 })
    );
    body.position.y = 0.065;
    this.printerGroup.add(body);

    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.012, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0d })
    );
    slot.position.set(0, 0.131, 0.03);
    this.printerGroup.add(slot);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x3ee89e,
        emissive: 0x3ee89e,
        emissiveIntensity: 1.0,
      })
    );
    led.position.set(0.058, 0.105, 0.096);
    this.printerGroup.add(led);
  }

  _buildBell() {
    this.bellGroup = new THREE.Group();
    this.bellGroup.position.set(-0.28, 0.92, -1.46);
    this.group.add(this.bellGroup);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.06, 0.014, 16),
      new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6 })
    );
    base.position.y = 0.007;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0xe6be53, metalness: 0.85, roughness: 0.2 })
    );
    dome.position.y = 0.012;
    this.bellButton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.018, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.5, roughness: 0.3 })
    );
    this.bellButton.position.y = 0.062;
    this.bellGroup.add(base, dome, this.bellButton);

    markInteractive(this.bellGroup, {
      kind: 'service_bell',
      target: this,
    });
  }

  _buildServingTray() {
    this.trayGroup = new THREE.Group();
    this.trayGroup.position.set(0.24, 0.92, -1.44);
    this.group.add(this.trayGroup);

    const trayMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.55 });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.016, 0.32), trayMat);
    tray.position.y = 0.008;
    this.trayGroup.add(tray);

    // Napperon papier fast-food
    const liner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.26),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('PLATEAU SERVICE', '#f4ede0', '#b8421a', 'POSER LE PLAT ICI'),
        roughness: 0.9,
      })
    );
    liner.rotation.x = -Math.PI / 2;
    liner.position.y = 0.017;
    this.trayGroup.add(liner);

    // Hitbox généreuse au-dessus du plateau
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.14, 0.32),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.07;
    this.trayGroup.add(hit);

    markInteractive(this.trayGroup, {
      kind: 'serving_tray',
      target: this,
    });
  }

  _buildTicketRail() {
    this.railGroup = new THREE.Group();
    this.railGroup.position.set(-0.08, 1.82, -1.32);
    this.group.add(this.railGroup);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      metalness: 0.8,
      roughness: 0.25,
    });

    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.044, 0.022), steelMat);
    this.railGroup.add(bar);

    // Deux tiges de suspension vers le haut du passe-plat
    for (const sx of [-0.48, 0.48]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 8), steelMat);
      rod.position.set(sx, 0.14, 0);
      this.railGroup.add(rod);
    }

    // 4 pinces / emplacements de tickets
    const xs = [-0.39, -0.13, 0.13, 0.39];
    xs.forEach((x, idx) => {
      const clip = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.026, 0.032),
        new THREE.MeshStandardMaterial({ color: 0x32363c, metalness: 0.6, roughness: 0.35 })
      );
      clip.position.set(x, -0.012, 0.008);
      this.railGroup.add(clip);

      const zone = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.22, 0.08),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      zone.position.set(x, -0.095, 0.02);
      markInteractive(zone, {
        kind: 'ticket_rail_slot',
        slotIndex: idx,
        target: this,
      });
      this.railGroup.add(zone);
      this.railSlotPositions.push(new THREE.Vector3(x, -0.095, 0.018));
    });
  }

  setOrder(order) {
    this.currentOrder = order;
    this.redrawPosScreen();
  }

  ringBell() {
    this.sound.playServiceBell();
    this.bellButton.position.y = 0.054;
    setTimeout(() => {
      this.bellButton.position.y = 0.062;
    }, 120);
  }

  printCurrentOrder() {
    this.sound.playRegisterBeep();
    if (!this.currentOrder) return false;

    // Supprime l'ancien ticket non récupéré si besoin
    if (this.printerTicket) {
      this.printerGroup.remove(this.printerTicket);
      this.printerTicket = null;
    }

    this.currentOrder.printed = true;
    const ticket = createTicketMesh(this.currentOrder);
    ticket.position.set(0, 0.15, 0.035);
    ticket.rotation.x = -0.25;
    markInteractive(ticket, {
      kind: 'printed_ticket',
      source: 'printer',
      target: this,
      ticketMesh: ticket,
    });
    this.printerGroup.add(ticket);
    this.printerTicket = ticket;
    this.printerProgress = 0;

    this.sound.playPrinterFeed();
    this.redrawPosScreen();
    return true;
  }

  takePrinterTicket() {
    if (!this.printerTicket) return null;
    const t = this.printerTicket;
    this.printerGroup.remove(t);
    this.printerTicket = null;
    this.sound.playPickup();
    return t;
  }

  hangTicket(slotIndex, ticketMesh) {
    let idx = slotIndex;
    if (this.railSlots[idx]) {
      // Cherche un autre emplacement libre si occupé
      idx = this.railSlots.findIndex((s) => !s);
      if (idx === -1) {
        // Remplace le plus ancien
        this.railGroup.remove(this.railSlots[0]);
        this.railSlots[0] = null;
        idx = 0;
      }
    }
    const pos = this.railSlotPositions[idx];
    ticketMesh.position.copy(pos);
    ticketMesh.rotation.set(0, 0, (Math.random() - 0.5) * 0.06);
    ticketMesh.scale.setScalar(1);
    // Retirer l'ancienne interaction imprimante pour que le slot rail gère proprement
    ticketMesh.userData.interact = null;
    this.railGroup.add(ticketMesh);
    this.railSlots[idx] = ticketMesh;
    this.sound.playPlace();
    return true;
  }

  takeRailTicket(slotIndex) {
    const t = this.railSlots[slotIndex];
    if (!t) return null;
    this.railGroup.remove(t);
    this.railSlots[slotIndex] = null;
    this.sound.playPickup();
    return t;
  }

  stampOrderTicket(orderId) {
    for (const t of this.railSlots) {
      if (t && t.userData.ticketOrder && t.userData.ticketOrder.id === orderId) {
        stampTicketServed(t);
      }
    }
  }

  recordPayment(result, orderId) {
    this.lastResult = result;
    this.lastResultTimer = 5.5;
    this.stampOrderTicket(orderId);

    if (result.payout > 0) {
      this.totalMoney += result.payout;
      this.drawerOpenTimer = 4.2;
      this.sound.playCashChing();
      this._spawnPhysicalMoney(result.payout);
    } else {
      this.sound.playOrderFail();
    }

    this.currentOrder = null;
    this.redrawPosScreen();
  }

  _spawnPhysicalMoney(amount) {
    // Convertit le paiement en vrais billets 20€/10€/5€ et pièces 1€/2€ dans le tiroir
    let rem = amount;
    const bills = [];
    while (rem >= 20 && bills.length < 3) {
      bills.push(20);
      rem -= 20;
    }
    while (rem >= 10 && bills.length < 4) {
      bills.push(10);
      rem -= 10;
    }
    while (rem >= 5 && bills.length < 5) {
      bills.push(5);
      rem -= 5;
    }

    const colMap = { 5: -0.14, 10: -0.045, 20: 0.048 };
    for (const denom of bills) {
      if (this.billCount > 36) break;
      const bill = createBanknoteMesh(denom);
      const stackIdx = Math.floor(this.billCount / 3);
      bill.position.set(
        colMap[denom] + (Math.random() - 0.5) * 0.008,
        0.003 + stackIdx * 0.0028,
        0.04 + (Math.random() - 0.5) * 0.012
      );
      bill.rotation.y = (Math.random() - 0.5) * 0.08;
      this.moneyContainer.add(bill);
      this.billCount++;
    }

    const coinsToAdd = Math.min(4, Math.ceil(rem));
    for (let i = 0; i < coinsToAdd; i++) {
      if (this.coinCount > 40) break;
      const coin = createCoinMesh(i % 2 === 0);
      coin.position.set(
        0.135 + ((this.coinCount % 3) - 1) * 0.018,
        0.003 + Math.floor(this.coinCount / 6) * 0.0032,
        0.01 + ((Math.floor(this.coinCount / 3) % 3) - 1) * 0.025
      );
      this.moneyContainer.add(coin);
      this.coinCount++;
    }
  }

  placeDishOnTray(dishGroup) {
    if (this.servedDishMesh) {
      this.trayGroup.remove(this.servedDishMesh);
    }
    dishGroup.position.set(0, 0.018, 0);
    dishGroup.rotation.set(0, 0, 0);
    dishGroup.scale.setScalar(1);
    this.trayGroup.add(dishGroup);
    this.servedDishMesh = dishGroup;
  }

  clearServedDish() {
    if (this.servedDishMesh) {
      this.trayGroup.remove(this.servedDishMesh);
      this.servedDishMesh = null;
    }
  }

  redrawPosScreen() {
    const ctx = this.posCtx;
    ctx.fillStyle = '#121821';
    ctx.fillRect(0, 0, 512, 360);

    // Barre d'en-tête caisse + total argent diégétique
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillStyle = '#ffbe3b';
    ctx.textAlign = 'left';
    ctx.font = '900 22px -apple-system, sans-serif';
    ctx.fillText('TACOS & CROUSTY', 16, 35);

    ctx.fillStyle = '#3ee89e';
    ctx.textAlign = 'right';
    ctx.font = '900 24px monospace';
    ctx.fillText(`CAISSE : ${this.totalMoney.toFixed(2)} €`, 496, 35);

    if (this.currentOrder) {
      const o = this.currentOrder;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 17px monospace';
      ctx.fillText(`COMMANDE #${String(o.id).padStart(2, '0')} EN ATTENTE`, 18, 84);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 30px -apple-system, sans-serif';
      ctx.fillText(o.title, 18, 120);

      ctx.fillStyle = '#ffbe3b';
      ctx.textAlign = 'right';
      ctx.font = '900 28px monospace';
      ctx.fillText(`${o.price.toFixed(2)} €`, 492, 120);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 19px -apple-system, sans-serif';

      if (o.dishType === 'tacos') {
        const meatStr = o.meats.map((m) => MEATS[m].name).join(' + ');
        ctx.fillText(`Viande(s) : ${meatStr}`, 18, 156);
        ctx.fillText('Inclus : Frites + Sauce Fromagère', 18, 184);
      } else {
        ctx.fillText(`Base : Riz + ${o.meats.length}x Tenders tranchés`, 18, 156);
        ctx.fillText('Garniture : Oignons frits', 18, 184);
      }

      const sauceStr = o.sauces.map((s) => SAUCES[s].name).join(' + ');
      ctx.fillText(`Sauce(s) : ${sauceStr}`, 18, 212);
      if (o.dishType === 'tacos' && o.needsFriedOnions) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('+ Supplément : Oignons frits', 18, 240);
      }

      // Bouton tactile IMPRIMER TICKET
      ctx.fillStyle = o.printed ? '#1f7a53' : '#22c55e';
      ctx.fillRect(28, 266, 456, 72);
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 266, 456, 72);

      ctx.fillStyle = '#071a10';
      ctx.textAlign = 'center';
      ctx.font = '900 26px -apple-system, sans-serif';
      ctx.fillText(o.printed ? 'RÉIMPRIMER TICKET ✓' : 'IMPRIMER TICKET', 256, 311);
    } else if (this.lastResult && this.lastResultTimer > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = this.lastResult.isGood ? '#3ee89e' : '#ff595e';
      ctx.font = '900 36px -apple-system, sans-serif';
      ctx.fillText(this.lastResult.verdict, 256, 150);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 28px monospace';
      ctx.fillText(
        `FIDÉLITÉ : ${this.lastResult.accuracy}%  |  +${this.lastResult.payout.toFixed(2)} €`,
        256,
        204
      );

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 20px -apple-system, sans-serif';
      ctx.fillText(this.lastResult.note, 256, 252);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748b';
      ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('EN ATTENTE DU PROCHAIN CLIENT...', 256, 204);
    }

    this.posTex.needsUpdate = true;
  }

  update(dt) {
    // Animation sortie ticket papier
    if (this.printerTicket && this.printerProgress < 1) {
      this.printerProgress = Math.min(1, this.printerProgress + dt * 2.1);
      this.printerTicket.position.y = 0.13 + this.printerProgress * 0.088;
      this.printerTicket.position.z = 0.032 + this.printerProgress * 0.024;
    }

    // Animation tiroir-caisse ouvert / fermé
    if (this.drawerOpenTimer > 0) {
      this.drawerOpenTimer -= dt;
    }
    const targetOpen = this.drawerOpenTimer > 0 ? 0.22 : 0;
    this.drawerOpenAmount += (targetOpen - this.drawerOpenAmount) * Math.min(1, dt * 8);
    this.drawerTray.position.z = 0.01 + this.drawerOpenAmount;

    // Effacement message résultat précédent
    if (this.lastResultTimer > 0) {
      this.lastResultTimer -= dt;
      if (this.lastResultTimer <= 0 && !this.currentOrder) {
        this.redrawPosScreen();
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Friteuse double bac (Frites à gauche, Tenders à droite)
// ---------------------------------------------------------------------------

export class DoubleFryer extends ApplianceBase {
  constructor(scene, particles, sound) {
    super('Friteuse Double Bac');
    this.particles = particles;
    this.sound = sound;
    this.switchOn = false;
    this.targetTemp = 180;
    this._particleTimer = 0;

    // 2 paniers : 0 = gauche (Frites), 1 = droite (Tenders)
    this.baskets = [
      { id: 'left', accept: 'fries', lowered: false, food: null, mesh: null, yPos: 0.44 },
      { id: 'right', accept: 'tenders', lowered: false, food: null, mesh: null, yPos: 0.44 },
    ];

    this.group.position.set(-1.84, 0.92, 0.52);
    this.group.rotation.y = Math.PI / 2;
    this._buildMesh();
    scene.add(this.group);
    this._redrawGauge();
  }

  _buildMesh() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture('steel'),
      metalness: 0.65,
      roughness: 0.34,
    });
    const darkSteel = new THREE.MeshStandardMaterial({
      color: 0x2c3036,
      metalness: 0.55,
      roughness: 0.45,
    });

    // Corps principal
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.34, 0.52), steelMat);
    body.position.y = 0.17;
    this.group.add(body);

    // Dosseret porte-paniers
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.28, 0.05), steelMat);
    back.position.set(0, 0.46, -0.235);
    this.group.add(back);

    // Étiquettes des deux bacs sur le dosseret
    const leftLbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.075),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('BAC FRITES', '#1f2329', '#ffbe3b'),
        roughness: 0.6,
      })
    );
    leftLbl.position.set(-0.175, 0.54, -0.208);
    const rightLbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.075),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('BAC TENDERS', '#1f2329', '#ff8c42'),
        roughness: 0.6,
      })
    );
    rightLbl.position.set(0.175, 0.54, -0.208);
    this.group.add(leftLbl, rightLbl);

    // Deux cuves d'huile dorée
    this.oilMeshes = [];
    for (const x of [-0.175, 0.175]) {
      const vatWall = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.38), darkSteel);
      vatWall.position.set(x, 0.342, 0.0);
      this.group.add(vatWall);

      const oilMat = new THREE.MeshStandardMaterial({
        color: 0xc98b1e,
        roughness: 0.18,
        metalness: 0.08,
        transparent: true,
        opacity: 0.92,
      });
      const oil = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.34), oilMat);
      oil.rotation.x = -Math.PI / 2;
      oil.position.set(x, 0.358, 0.0);
      this.group.add(oil);
      this.oilMeshes.push(oil);
    }

    // Panneau de commande frontal (+Z)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.17, 0.03), darkSteel);
    panel.position.set(0, 0.18, 0.265);
    this.group.add(panel);

    // Interrupteur ON/OFF
    const swGroup = new THREE.Group();
    swGroup.position.set(-0.21, 0.18, 0.285);
    const swPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.5 })
    );
    this.switchBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.056, 0.022),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.35 })
    );
    this.switchBtn.position.z = 0.012;
    swGroup.add(swPlate, this.switchBtn);
    markInteractive(swGroup, { kind: 'fryer_switch', target: this });
    this.group.add(swGroup);

    // LED de chauffe
    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      emissive: 0x000000,
      emissiveIntensity: 1.4,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), this.ledMat);
    led.position.set(-0.08, 0.18, 0.285);
    this.group.add(led);

    // Cadran de température CanvasTexture (20°C -> 180°C)
    this.gaugeCanvas = document.createElement('canvas');
    this.gaugeCanvas.width = 192;
    this.gaugeCanvas.height = 128;
    this.gaugeCtx = this.gaugeCanvas.getContext('2d');
    this.gaugeTex = new THREE.CanvasTexture(this.gaugeCanvas);
    this.gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gaugeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.13),
      new THREE.MeshStandardMaterial({ map: this.gaugeTex, roughness: 0.35 })
    );
    gaugeMesh.position.set(0.14, 0.18, 0.282);
    this.group.add(gaugeMesh);

    // Deux paniers métalliques relevables / plongeables
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xc2c8ce,
      metalness: 0.75,
      roughness: 0.35,
      wireframe: true,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      metalness: 0.8,
      roughness: 0.25,
    });

    this.baskets.forEach((b, idx) => {
      const bx = idx === 0 ? -0.175 : 0.175;
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, b.yPos, 0.02);

      // Panier grillagé
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.26), wireMat);
      bGroup.add(cage);

      // Rebord solide du panier
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.012, 0.27), frameMat);
      rim.position.y = 0.06;
      bGroup.add(rim);

      // Conteneur aliment à l'intérieur du panier
      b.foodHolder = new THREE.Group();
      b.foodHolder.position.set(0, -0.042, 0);
      bGroup.add(b.foodHolder);

      // Zone cliquable contenu panier (déposer cru / saisir cuit)
      const contentHit = new THREE.Mesh(
        new THREE.BoxGeometry(0.23, 0.13, 0.27),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      markInteractive(contentHit, {
        kind: 'fryer_basket_content',
        basketIndex: idx,
        target: this,
      });
      bGroup.add(contentHit);

      // Poignée avant distincte (plonger / relever le panier)
      const handleGroup = new THREE.Group();
      handleGroup.position.set(0, 0.065, 0.21);
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.14), frameMat);
      rod.position.z = -0.04;
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.028, 0.13),
        new THREE.MeshStandardMaterial({
          color: idx === 0 ? 0x1e2228 : 0xb8341c,
          roughness: 0.65,
        })
      );
      grip.position.z = 0.05;
      handleGroup.add(rod, grip);
      markInteractive(handleGroup, {
        kind: 'fryer_basket_handle',
        basketIndex: idx,
        target: this,
      });
      bGroup.add(handleGroup);

      b.mesh = bGroup;
      this.group.add(bGroup);
    });
  }

  togglePower() {
    if (!this.powered) return false;
    this.switchOn = !this.switchOn;
    this.sound.playSwitchClick(this.switchOn);
    if (!this.switchOn) {
      this.transitionState(MACHINE_STATES.OFF);
    } else {
      this.transitionState(this.temperature >= 170 ? MACHINE_STATES.READY : MACHINE_STATES.HEATING);
    }
    this._syncVisuals();
    return true;
  }

  cutPower() {
    super.cutPower();
    this.switchOn = false;
    this._syncVisuals();
  }

  toggleBasket(idx) {
    const b = this.baskets[idx];
    b.lowered = !b.lowered;
    if (b.lowered && this.temperature > 120) {
      this.sound.playFryerSplash();
    } else {
      this.sound.playSwitchClick(b.lowered);
    }
  }

  putRawFood(idx, foodItem) {
    const b = this.baskets[idx];
    if (b.food) return false;
    if (foodItem.kind !== b.accept) return false;
    b.food = foodItem;
    foodItem.group.position.set(0, 0, 0);
    foodItem.group.rotation.set(0, 0, 0);
    foodItem.group.scale.setScalar(1.2);
    b.foodHolder.add(foodItem.group);
    this.sound.playPlace();
    return true;
  }

  takeFood(idx) {
    const b = this.baskets[idx];
    if (!b.food || b.lowered) return null;
    const f = b.food;
    b.foodHolder.remove(f.group);
    f.group.scale.setScalar(1);
    b.food = null;
    this.sound.playPickup();
    return f;
  }

  getAmps() {
    if (!this.powered || !this.switchOn) return 0;
    return 11;
  }

  isActivelyFrying() {
    return (
      this.powered &&
      this.switchOn &&
      this.temperature >= 150 &&
      this.baskets.some((b) => b.lowered && b.food)
    );
  }

  _syncVisuals() {
    this.switchBtn.rotation.x = this.switchOn ? -0.32 : 0.32;
    this.switchBtn.material.color.setHex(this.switchOn ? 0x22c55e : 0xd93829);

    if (this.state === MACHINE_STATES.OFF) {
      this.ledMat.color.setHex(0x333333);
      this.ledMat.emissive.setHex(0x000000);
    } else if (this.state === MACHINE_STATES.HEATING) {
      this.ledMat.color.setHex(0xff9f1c);
      this.ledMat.emissive.setHex(0xff9f1c);
    } else if (this.state === MACHINE_STATES.READY) {
      this.ledMat.color.setHex(0x2ec486);
      this.ledMat.emissive.setHex(0x2ec486);
    } else if (this.state === MACHINE_STATES.COOKING) {
      this.ledMat.color.setHex(0xffbe3b);
      this.ledMat.emissive.setHex(0xffbe3b);
    } else {
      this.ledMat.color.setHex(0xef4444);
      this.ledMat.emissive.setHex(0xef4444);
    }
  }

  _redrawGauge() {
    const ctx = this.gaugeCtx;
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, 192, 128);
    ctx.strokeStyle = '#3b424c';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 188, 124);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 15px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TEMPÉRATURE HUILE', 96, 26);

    const tempInt = Math.round(this.temperature);
    ctx.fillStyle =
      this.state === MACHINE_STATES.BURNT
        ? '#ff595e'
        : tempInt >= 170
          ? '#3ee89e'
          : this.switchOn
            ? '#ffbe3b'
            : '#64748b';
    ctx.font = '900 40px monospace';
    ctx.fillText(`${tempInt}°C`, 96, 74);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 15px monospace';
    ctx.fillText(`ÉTAT : ${this.state}`, 96, 110);

    this.gaugeTex.needsUpdate = true;
  }

  update(dt) {
    const prevTemp = Math.round(this.temperature);
    const prevState = this.state;

    if (this.powered && this.switchOn) {
      this.temperature = Math.min(this.targetTemp, this.temperature + dt * 28);
    } else {
      this.temperature = Math.max(20, this.temperature - dt * 14);
    }

    let anyCooking = false;
    let anyBurnt = false;
    this._particleTimer -= dt;

    this.baskets.forEach((b) => {
      const targetY = b.lowered ? 0.34 : 0.455;
      b.yPos += (targetY - b.yPos) * Math.min(1, dt * 10);
      b.mesh.position.y = b.yPos;

      if (b.food && b.lowered && this.temperature >= 145) {
        const rate = b.food.kind === 'fries' ? 0.145 : 0.125; // ~6.5-8s pour cuisson dorée
        b.food.cookProgress += dt * rate;
        updateFoodCookVisual(b.food, true);
        anyCooking = true;

        if (b.food.cookState === COOK_STATE.BURNT) {
          anyBurnt = true;
        }

        if (this._particleTimer <= 0) {
          const wp = new THREE.Vector3();
          b.foodHolder.getWorldPosition(wp);
          wp.y += 0.08;
          this.particles.emit(wp, b.food.cookState === COOK_STATE.BURNT ? 'smoke' : 'bubble');
          if (b.food.cookState !== COOK_STATE.BURNT) {
            this.particles.emit(wp, 'steam');
          }
        }
      } else if (b.food && b.food.cookState === COOK_STATE.BURNT && this._particleTimer <= 0) {
        const wp = new THREE.Vector3();
        b.foodHolder.getWorldPosition(wp);
        wp.y += 0.08;
        this.particles.emit(wp, 'smoke');
      }
    });

    if (this._particleTimer <= 0) {
      this._particleTimer = 0.15;
    }

    // Machine à états stricte
    if (!this.powered || !this.switchOn) {
      this.transitionState(MACHINE_STATES.OFF);
    } else if (this.temperature < 170) {
      this.transitionState(MACHINE_STATES.HEATING);
    } else if (anyBurnt) {
      this.transitionState(MACHINE_STATES.BURNT);
    } else if (anyCooking) {
      this.transitionState(MACHINE_STATES.COOKING);
    } else {
      this.transitionState(MACHINE_STATES.READY);
    }

    if (prevTemp !== Math.round(this.temperature) || prevState !== this.state) {
      this._syncVisuals();
      this._redrawGauge();
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Plancha avec molette rotative (0-1-2-3 MAX) & 4 zones de cuisson
// ---------------------------------------------------------------------------

export class PlanchaGrill extends ApplianceBase {
  constructor(scene, particles, sound) {
    super('Plancha');
    this.particles = particles;
    this.sound = sound;
    this.dialLevel = 0; // 0 = OFF, 1 = DOUX, 2 = MOYEN, 3 = MAX
    this.slots = [null, null, null, null];
    this.slotOffsets = [
      new THREE.Vector3(-0.21, 0.145, -0.08),
      new THREE.Vector3(0.07, 0.145, -0.08),
      new THREE.Vector3(-0.21, 0.145, 0.09),
      new THREE.Vector3(0.07, 0.145, 0.09),
    ];
    this._particleTimer = 0;

    this.group.position.set(-0.34, 0.92, 1.48);
    this.group.rotation.y = Math.PI;
    this._buildMesh();
    scene.add(this.group);
    this._syncVisuals();
  }

  _buildMesh() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture('steel'),
      metalness: 0.65,
      roughness: 0.34,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.50), steelMat);
    body.position.y = 0.065;
    this.group.add(body);

    // Rebords anti-projection
    const rimBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.025), steelMat);
    rimBack.position.set(0, 0.155, -0.238);
    const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.06, 0.48), steelMat);
    rimLeft.position.set(-0.368, 0.15, 0);
    const rimRight = rimLeft.clone();
    rimRight.position.x = 0.368;
    this.group.add(rimBack, rimLeft, rimRight);

    // Plaque de cuisson fonte / inox chauffante
    this.plateMat = new THREE.MeshStandardMaterial({
      color: 0x3b3f45,
      metalness: 0.5,
      roughness: 0.42,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.018, 0.42), this.plateMat);
    plate.position.set(0, 0.136, -0.01);
    markInteractive(plate, { kind: 'plancha_surface', target: this });
    this.group.add(plate);

    // Étiquette frontale
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.065),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('PLANCHA', '#1d2025', '#ffbe3b', '0 · 1 · 2 · MAX'),
        roughness: 0.55,
      })
    );
    lbl.position.set(-0.18, 0.068, 0.252);
    this.group.add(lbl);

    // Molette rotative (0 -> 1 -> 2 -> 3)
    const knobBase = new THREE.Group();
    knobBase.position.set(0.20, 0.068, 0.255);
    const dialPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.01, 16),
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.5 })
    );
    dialPlate.rotation.x = Math.PI / 2;
    knobBase.add(dialPlate);

    this.knobPivot = new THREE.Group();
    this.knobPivot.position.z = 0.016;
    const knobCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.035, 0.028, 16),
      new THREE.MeshStandardMaterial({ color: 0x25282e, roughness: 0.35 })
    );
    knobCyl.rotation.x = Math.PI / 2;
    const pointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.028, 0.032),
      new THREE.MeshStandardMaterial({ color: 0xff5722, emissive: 0xff5722, emissiveIntensity: 0.4 })
    );
    pointer.position.y = 0.014;
    this.knobPivot.add(knobCyl, pointer);
    knobBase.add(this.knobPivot);

    markInteractive(knobBase, { kind: 'plancha_knob', target: this });
    this.group.add(knobBase);

    // LED témoin
    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      emissive: 0x000000,
      emissiveIntensity: 1.4,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), this.ledMat);
    led.position.set(0.08, 0.068, 0.256);
    this.group.add(led);
  }

  cycleDial() {
    if (!this.powered) return false;
    this.dialLevel = (this.dialLevel + 1) % 4;
    this.sound.playKnobClick(this.dialLevel);
    this._syncVisuals();
    return true;
  }

  cutPower() {
    super.cutPower();
    this.dialLevel = 0;
    this._syncVisuals();
  }

  getAmps() {
    if (!this.powered || this.dialLevel === 0) return 0;
    return [0, 4, 7, 12][this.dialLevel];
  }

  placeMeat(foodItem) {
    if (!['poulet', 'cordon_bleu', 'viande_hachee'].includes(foodItem.kind)) return false;
    const idx = this.slots.findIndex((s) => !s);
    if (idx === -1) return false;
    this.slots[idx] = foodItem;
    foodItem.group.position.copy(this.slotOffsets[idx]);
    foodItem.group.rotation.set(0, (Math.random() - 0.5) * 0.4, 0);
    foodItem.group.scale.setScalar(1.05);
    markInteractive(foodItem.group, {
      kind: 'plancha_food',
      slotIndex: idx,
      target: this,
    });
    this.group.add(foodItem.group);
    this.sound.playPlace();
    return true;
  }

  takeMeat(slotIndex) {
    const f = this.slots[slotIndex];
    if (!f) return null;
    this.group.remove(f.group);
    f.group.scale.setScalar(1);
    this.slots[slotIndex] = null;
    this.sound.playPickup();
    return f;
  }

  getActiveCookingCount() {
    if (this.temperature < 110) return 0;
    return this.slots.filter((s) => s !== null).length;
  }

  _syncVisuals() {
    // 0 = haut (0 rad), 1 = -60°, 2 = -120°, 3 = -180°
    this.knobPivot.rotation.z = -this.dialLevel * 0.95;

    const heatRatio = Math.max(0, (this.temperature - 90) / 140);
    this.plateMat.emissive.setHex(0xd93814);
    this.plateMat.emissiveIntensity = heatRatio * (0.06 + this.dialLevel * 0.055);

    if (this.state === MACHINE_STATES.OFF) {
      this.ledMat.color.setHex(0x333333);
      this.ledMat.emissive.setHex(0x000000);
    } else if (this.state === MACHINE_STATES.HEATING) {
      this.ledMat.color.setHex(0xff9f1c);
      this.ledMat.emissive.setHex(0xff9f1c);
    } else if (this.state === MACHINE_STATES.READY) {
      this.ledMat.color.setHex(0x2ec486);
      this.ledMat.emissive.setHex(0x2ec486);
    } else if (this.state === MACHINE_STATES.COOKING) {
      this.ledMat.color.setHex(0xffbe3b);
      this.ledMat.emissive.setHex(0xffbe3b);
    } else {
      this.ledMat.color.setHex(0xef4444);
      this.ledMat.emissive.setHex(0xef4444);
    }
  }

  update(dt) {
    const targetTemp = this.powered ? [20, 145, 195, 240][this.dialLevel] : 20;
    if (this.temperature < targetTemp) {
      this.temperature = Math.min(targetTemp, this.temperature + dt * 36);
    } else {
      this.temperature = Math.max(targetTemp, this.temperature - dt * 18);
    }

    let anyCooking = false;
    let anyBurnt = false;
    this._particleTimer -= dt;

    this.slots.forEach((food) => {
      if (!food) return;
      if (this.temperature >= 120) {
        const mult = [0, 0.09, 0.135, 0.185][this.dialLevel] || 0.06;
        food.cookProgress += dt * mult;
        updateFoodCookVisual(food, true);
        anyCooking = true;
        if (food.cookState === COOK_STATE.BURNT) anyBurnt = true;

        if (this._particleTimer <= 0) {
          const wp = new THREE.Vector3();
          food.group.getWorldPosition(wp);
          wp.y += 0.04;
          this.particles.emit(wp, food.cookState === COOK_STATE.BURNT ? 'smoke' : 'steam');
        }
      }
    });

    if (this._particleTimer <= 0) this._particleTimer = 0.16;

    if (!this.powered || this.dialLevel === 0) {
      this.transitionState(MACHINE_STATES.OFF);
    } else if (this.temperature < targetTemp - 18) {
      this.transitionState(MACHINE_STATES.HEATING);
    } else if (anyBurnt) {
      this.transitionState(MACHINE_STATES.BURNT);
    } else if (anyCooking) {
      this.transitionState(MACHINE_STATES.COOKING);
    } else {
      this.transitionState(MACHINE_STATES.READY);
    }

    this._syncVisuals();
  }
}

// ---------------------------------------------------------------------------
// 5. Cuiseur à riz (Couvercle ouvrable + Louche à riz)
// ---------------------------------------------------------------------------

export class RiceCooker extends ApplianceBase {
  constructor(scene, particles, sound) {
    super('Cuiseur à Riz');
    this.particles = particles;
    this.sound = sound;
    this.switchOn = true; // Démarre en chauffe rapide pour maintenir le riz prêt
    this.lidOpen = false;
    this.lidAngle = 0;
    this.temperature = 65;
    this._steamTimer = 0;

    this.group.position.set(0.46, 0.92, 1.48);
    this.group.rotation.y = Math.PI;
    this._buildMesh();
    scene.add(this.group);
    this.transitionState(MACHINE_STATES.HEATING);
  }

  _buildMesh() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.38, metalness: 0.12 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, metalness: 0.72, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.25, 20), bodyMat);
    body.position.y = 0.125;
    this.group.add(body);

    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.02, 20), steelMat);
    potRim.position.y = 0.252;
    this.group.add(potRim);

    // Riz chaud à l'intérieur
    const riceMat = new THREE.MeshStandardMaterial({ color: 0xf8f6ee, roughness: 0.85 });
    this.riceSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 18), riceMat);
    this.riceSurface.position.y = 0.235;
    markInteractive(this.riceSurface, { kind: 'rice_cooker_pot', target: this });
    this.group.add(this.riceSurface);

    // Couvercle articulé sur charnière arrière (-Z)
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.26, -0.17);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.04, 20), steelMat);
    lid.position.set(0, 0.015, 0.17);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.024, 0.032),
      new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.55 })
    );
    handle.position.set(0, 0.048, 0.17);
    this.lidPivot.add(lid, handle);
    markInteractive(this.lidPivot, { kind: 'rice_cooker_lid', target: this });
    this.group.add(this.lidPivot);

    // Interrupteur + LED + étiquette
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.052),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('RIZ CHAUD', '#1e2024', '#f8f6ee'),
        roughness: 0.5,
      })
    );
    lbl.position.set(0, 0.145, 0.188);
    this.group.add(lbl);

    this.switchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.032, 0.022),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
    );
    this.switchMesh.position.set(-0.045, 0.075, 0.188);
    markInteractive(this.switchMesh, { kind: 'rice_cooker_switch', target: this });
    this.group.add(this.switchMesh);

    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0x3ee89e,
      emissive: 0x3ee89e,
      emissiveIntensity: 1.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), this.ledMat);
    led.position.set(0.045, 0.075, 0.192);
    this.group.add(led);

    // Louche à riz posée sur son support juste à gauche (local -X -> monde +X)
    this.ladleHome = new THREE.Group();
    this.ladleHome.position.set(-0.26, 0.02, 0.10);
    const rest = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.016, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.6, roughness: 0.35 })
    );
    this.ladleHome.add(rest);
    markInteractive(rest, { kind: 'rice_ladle_spot', target: this });
    this.group.add(this.ladleHome);

    this.ladleMesh = this._createLadleMesh(false);
    this.ladleMesh.position.set(-0.26, 0.04, 0.10);
    markInteractive(this.ladleMesh, { kind: 'rice_ladle', target: this });
    this.group.add(this.ladleMesh);
    this.ladleTaken = false;
  }

  _createLadleMesh(withRice) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.45 });
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.20), mat);
    handle.position.z = 0.04;
    const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.02, 12), mat);
    scoop.position.set(0, -0.002, -0.075);
    g.add(handle, scoop);
    if (withRice) {
      const rice = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xf9f7ef, roughness: 0.85 })
      );
      rice.scale.set(1, 0.65, 1);
      rice.position.set(0, 0.012, -0.075);
      g.add(rice);
    }
    return g;
  }

  toggleLid() {
    this.lidOpen = !this.lidOpen;
    this.sound.playSwitchClick(this.lidOpen);
  }

  togglePower() {
    if (!this.powered) return false;
    this.switchOn = !this.switchOn;
    this.sound.playSwitchClick(this.switchOn);
    return true;
  }

  cutPower() {
    super.cutPower();
    this.switchOn = false;
  }

  getAmps() {
    return this.powered && this.switchOn ? 1 : 0;
  }

  setLadleTaken(taken) {
    this.ladleTaken = taken;
    this.ladleMesh.visible = !taken;
  }

  update(dt) {
    const targetAngle = this.lidOpen ? -1.45 : 0;
    this.lidAngle += (targetAngle - this.lidAngle) * Math.min(1, dt * 10);
    this.lidPivot.rotation.x = this.lidAngle;

    if (this.powered && this.switchOn) {
      this.temperature = Math.min(92, this.temperature + dt * 14);
      if (this.temperature < 82) this.transitionState(MACHINE_STATES.HEATING);
      else this.transitionState(MACHINE_STATES.READY);
    } else {
      this.temperature = Math.max(20, this.temperature - dt * 8);
      this.transitionState(MACHINE_STATES.OFF);
    }

    this.switchMesh.material.color.setHex(this.switchOn && this.powered ? 0x22c55e : 0x7a2424);
    if (this.state === MACHINE_STATES.READY) {
      this.ledMat.color.setHex(0x3ee89e);
      this.ledMat.emissive.setHex(0x3ee89e);
    } else if (this.state === MACHINE_STATES.HEATING) {
      this.ledMat.color.setHex(0xffbe3b);
      this.ledMat.emissive.setHex(0xffbe3b);
    } else {
      this.ledMat.color.setHex(0x333333);
      this.ledMat.emissive.setHex(0x000000);
    }

    if (this.lidOpen && this.temperature > 70) {
      this._steamTimer -= dt;
      if (this._steamTimer <= 0) {
        this._steamTimer = 0.25;
        const wp = new THREE.Vector3();
        this.riceSurface.getWorldPosition(wp);
        wp.y += 0.04;
        this.particles.emit(wp, 'steam');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Bain-marie sauce fromagère liquide + Louche inox
// ---------------------------------------------------------------------------

export class CheeseBainMarie extends ApplianceBase {
  constructor(scene, particles, sound) {
    super('Bain-Marie Fromagère');
    this.particles = particles;
    this.sound = sound;
    this.switchOn = true;
    this.temperature = 62;
    this._steamTimer = 0;

    this.group.position.set(1.16, 0.92, 1.48);
    this.group.rotation.y = Math.PI;
    this._buildMesh();
    scene.add(this.group);
    this.transitionState(MACHINE_STATES.HEATING);
  }

  _buildMesh() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture('steel'),
      metalness: 0.7,
      roughness: 0.3,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.38), steelMat);
    body.position.y = 0.11;
    this.group.add(body);

    // Cuve sauce fromagère crémeuse
    const potRim = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.025, 0.30),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.65, roughness: 0.35 })
    );
    potRim.position.y = 0.222;
    this.group.add(potRim);

    this.cheeseSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(0.25, 0.27),
      new THREE.MeshStandardMaterial({
        color: 0xf7e19c,
        roughness: 0.22,
        metalness: 0.05,
      })
    );
    this.cheeseSurface.rotation.x = -Math.PI / 2;
    this.cheeseSurface.position.y = 0.236;
    markInteractive(this.cheeseSurface, { kind: 'cheese_pot', target: this });
    this.group.add(this.cheeseSurface);

    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.068),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('FROMAGÈRE', '#2b2416', '#fde68a', 'BAIN-MARIE'),
        roughness: 0.5,
      })
    );
    lbl.position.set(0, 0.135, 0.192);
    this.group.add(lbl);

    this.switchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.03, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
    );
    this.switchMesh.position.set(-0.06, 0.055, 0.192);
    markInteractive(this.switchMesh, { kind: 'cheese_switch', target: this });
    this.group.add(this.switchMesh);

    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0x3ee89e,
      emissive: 0x3ee89e,
      emissiveIntensity: 1.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), this.ledMat);
    led.position.set(0.05, 0.055, 0.196);
    this.group.add(led);

    // Louche sauce fromagère posée dans le bac
    this.ladleMesh = this._createCheeseLadleMesh(false);
    this.ladleMesh.position.set(0.08, 0.28, 0.06);
    this.ladleMesh.rotation.x = 0.55;
    markInteractive(this.ladleMesh, { kind: 'cheese_ladle', target: this });
    this.group.add(this.ladleMesh);
    this.ladleTaken = false;
  }

  _createCheeseLadleMesh(filled) {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xd8dee4, metalness: 0.85, roughness: 0.22 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 8), steel);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.04;
    const cup = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      steel
    );
    cup.position.set(0, -0.008, -0.085);
    g.add(handle, cup);
    if (filled) {
      const liquid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.025, 0.014, 12),
        new THREE.MeshStandardMaterial({ color: 0xf7e19c, roughness: 0.2 })
      );
      liquid.position.set(0, -0.004, -0.085);
      g.add(liquid);
    }
    return g;
  }

  togglePower() {
    if (!this.powered) return false;
    this.switchOn = !this.switchOn;
    this.sound.playSwitchClick(this.switchOn);
    return true;
  }

  cutPower() {
    super.cutPower();
    this.switchOn = false;
  }

  getAmps() {
    return this.powered && this.switchOn ? 1 : 0;
  }

  setLadleTaken(taken) {
    this.ladleTaken = taken;
    this.ladleMesh.visible = !taken;
  }

  update(dt) {
    if (this.powered && this.switchOn) {
      this.temperature = Math.min(78, this.temperature + dt * 12);
      if (this.temperature < 68) this.transitionState(MACHINE_STATES.HEATING);
      else this.transitionState(MACHINE_STATES.READY);
    } else {
      this.temperature = Math.max(20, this.temperature - dt * 8);
      this.transitionState(MACHINE_STATES.OFF);
    }

    this.switchMesh.material.color.setHex(this.switchOn && this.powered ? 0x22c55e : 0x7a2424);
    if (this.state === MACHINE_STATES.READY) {
      this.ledMat.color.setHex(0x3ee89e);
      this.ledMat.emissive.setHex(0x3ee89e);
    } else if (this.state === MACHINE_STATES.HEATING) {
      this.ledMat.color.setHex(0xffbe3b);
      this.ledMat.emissive.setHex(0xffbe3b);
    } else {
      this.ledMat.color.setHex(0x333333);
      this.ledMat.emissive.setHex(0x000000);
    }

    if (this.temperature > 64) {
      this._steamTimer -= dt;
      if (this._steamTimer <= 0) {
        this._steamTimer = 0.34;
        const wp = new THREE.Vector3();
        this.cheeseSurface.getWorldPosition(wp);
        wp.y += 0.03;
        this.particles.emit(wp, 'steam');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 7. Presse à Tacos (Grill Panini articulé avec minuterie DING)
// ---------------------------------------------------------------------------

export class PaniniPress extends ApplianceBase {
  constructor(scene, particles, sound) {
    super('Presse à Tacos');
    this.particles = particles;
    this.sound = sound;
    this.switchOn = false;
    this.lidClosed = false;
    this.lidAngle = -1.15; // Ouvert par défaut
    this.tacos = null;
    this.dingPlayed = false;
    this._particleTimer = 0;

    this.group.position.set(1.12, 0.92, -1.35);
    this.group.rotation.y = -0.22;
    this._buildMesh();
    scene.add(this.group);
    this._redrawTimerDial();
  }

  _buildMesh() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture('steel'),
      metalness: 0.72,
      roughness: 0.28,
    });
    const castIron = new THREE.MeshStandardMaterial({
      color: 0x222428,
      metalness: 0.55,
      roughness: 0.55,
    });

    // Base machine
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.38), steelMat);
    base.position.y = 0.06;
    this.group.add(base);

    // Plaque inférieure rainurée
    const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.026, 0.30), castIron);
    bottomPlate.position.set(0, 0.132, -0.01);
    this.group.add(bottomPlate);

    for (let i = -5; i <= 5; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.01), castIron);
      rib.position.set(0, 0.148, i * 0.024);
      this.group.add(rib);
    }

    // Zone cliquable plaque inférieure (poser / récupérer le tacos)
    this.plateHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.10, 0.30),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.plateHit.position.set(0, 0.18, -0.01);
    markInteractive(this.plateHit, { kind: 'panini_plate', target: this });
    this.group.add(this.plateHit);

    // Emplacement Tacos
    this.tacosHolder = new THREE.Group();
    this.tacosHolder.position.set(0, 0.15, -0.01);
    this.group.add(this.tacosHolder);

    // Capot supérieur articulé + poignée
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.175, -0.17);
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.065, 0.33), steelMat);
    upperBody.position.set(0, 0.032, 0.16);
    const upperPlate = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.29), castIron);
    upperPlate.position.set(0, -0.006, 0.16);

    // Poignée isolante avant
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.12), steelMat);
    armL.position.set(-0.14, 0.02, 0.36);
    const armR = armL.clone();
    armR.position.x = 0.14;
    const handleBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.65 })
    );
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.02, 0.42);
    this.lidPivot.add(upperBody, upperPlate, armL, armR, handleBar);

    markInteractive(this.lidPivot, { kind: 'panini_handle', target: this });
    this.group.add(this.lidPivot);

    // Panneau avant : interrupteur ON/OFF, LED, cadran minuterie
    this.switchBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.044, 0.022),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.35 })
    );
    this.switchBtn.position.set(-0.14, 0.06, 0.196);
    markInteractive(this.switchBtn, { kind: 'panini_switch', target: this });
    this.group.add(this.switchBtn);

    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      emissive: 0x000000,
      emissiveIntensity: 1.4,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), this.ledMat);
    led.position.set(-0.06, 0.06, 0.196);
    this.group.add(led);

    this.dialCanvas = document.createElement('canvas');
    this.dialCanvas.width = 192;
    this.dialCanvas.height = 96;
    this.dialCtx = this.dialCanvas.getContext('2d');
    this.dialTex = new THREE.CanvasTexture(this.dialCanvas);
    this.dialTex.colorSpace = THREE.SRGBColorSpace;
    const dialMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.088),
      new THREE.MeshStandardMaterial({ map: this.dialTex, roughness: 0.35 })
    );
    dialMesh.position.set(0.08, 0.06, 0.192);
    this.group.add(dialMesh);
  }

  togglePower() {
    if (!this.powered) return false;
    this.switchOn = !this.switchOn;
    this.sound.playSwitchClick(this.switchOn);
    if (!this.switchOn) this.transitionState(MACHINE_STATES.OFF);
    this._syncVisuals();
    this._redrawTimerDial();
    return true;
  }

  cutPower() {
    super.cutPower();
    this.switchOn = false;
    this._syncVisuals();
    this._redrawTimerDial();
  }

  toggleLid() {
    this.lidClosed = !this.lidClosed;
    this.plateHit.visible = !this.lidClosed;
    if (this.lidClosed && this.tacos && this.temperature >= 150) {
      this.sound.playPaniniHiss();
    } else {
      this.sound.playSwitchClick(this.lidClosed);
    }
  }

  placeTacos(tacosDish) {
    if (this.lidClosed || this.tacos) return false;
    if (tacosDish.dishType !== 'tacos' || !tacosDish.folded) return false;
    this.tacos = tacosDish;
    this.dingPlayed = tacosDish.toastProgress >= 1;
    tacosDish.group.position.set(0, 0, 0);
    tacosDish.group.rotation.set(0, 0, 0);
    tacosDish.group.scale.setScalar(1);
    this.tacosHolder.add(tacosDish.group);
    this.sound.playPlace();
    this._redrawTimerDial();
    return true;
  }

  takeTacos() {
    if (this.lidClosed || !this.tacos) return null;
    const t = this.tacos;
    this.tacosHolder.remove(t.group);
    this.tacos = null;
    this.dingPlayed = false;
    this.sound.playPickup();
    this._redrawTimerDial();
    return t;
  }

  getAmps() {
    if (!this.powered || !this.switchOn) return 0;
    return 11;
  }

  isSizzling() {
    return Boolean(this.powered && this.switchOn && this.lidClosed && this.tacos && this.temperature >= 150);
  }

  _syncVisuals() {
    this.switchBtn.material.color.setHex(this.switchOn && this.powered ? 0x22c55e : 0xd93829);

    if (this.state === MACHINE_STATES.OFF) {
      this.ledMat.color.setHex(0x333333);
      this.ledMat.emissive.setHex(0x000000);
    } else if (this.state === MACHINE_STATES.HEATING) {
      this.ledMat.color.setHex(0xff9f1c);
      this.ledMat.emissive.setHex(0xff9f1c);
    } else if (this.state === MACHINE_STATES.READY) {
      this.ledMat.color.setHex(0x2ec486);
      this.ledMat.emissive.setHex(0x2ec486);
    } else if (this.state === MACHINE_STATES.COOKING) {
      this.ledMat.color.setHex(0xffbe3b);
      this.ledMat.emissive.setHex(0xffbe3b);
    } else {
      this.ledMat.color.setHex(0xef4444);
      this.ledMat.emissive.setHex(0xef4444);
    }
  }

  _redrawTimerDial() {
    const ctx = this.dialCtx;
    ctx.fillStyle = '#15181e';
    ctx.fillRect(0, 0, 192, 96);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 14px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESSE TACOS', 96, 20);

    // Barre de progression toastage
    ctx.fillStyle = '#282e38';
    ctx.fillRect(14, 32, 164, 24);
    const p = this.tacos ? Math.min(1.6, this.tacos.toastProgress) : 0;
    const w = Math.min(164, (p / 1.0) * 164);
    ctx.fillStyle =
      p >= 1.55 ? '#ef4444' : p >= 1.0 ? '#22c55e' : '#f59e0b';
    ctx.fillRect(14, 32, w, 24);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 16px monospace';
    let label = this.state;
    if (this.tacos && this.tacos.toastState === COOK_STATE.COOKED) label = 'PRÊT ! DING';
    if (this.tacos && this.tacos.toastState === COOK_STATE.BURNT) label = 'BRÛLÉ !';
    ctx.fillText(`${Math.round(this.temperature)}°C · ${label}`, 96, 80);

    this.dialTex.needsUpdate = true;
  }

  update(dt) {
    const prevState = this.state;
    const prevPct = this.tacos ? Math.floor(this.tacos.toastProgress * 20) : -1;

    const targetAngle = this.lidClosed ? (this.tacos ? -0.14 : -0.02) : -1.15;
    this.lidAngle += (targetAngle - this.lidAngle) * Math.min(1, dt * 10);
    this.lidPivot.rotation.x = this.lidAngle;

    if (this.powered && this.switchOn) {
      this.temperature = Math.min(200, this.temperature + dt * 36);
    } else {
      this.temperature = Math.max(20, this.temperature - dt * 16);
    }

    this._particleTimer -= dt;

    if (this.tacos && this.lidClosed && this.temperature >= 165) {
      const prevStage = this.tacos.toastState;
      this.tacos.toastProgress += dt * 0.16; // ~6.2s pour marquer le grill + DING!

      if (this.tacos.toastProgress >= 1.65) {
        this.tacos.toastState = COOK_STATE.BURNT;
      } else if (this.tacos.toastProgress >= 1.0) {
        this.tacos.toastState = COOK_STATE.COOKED;
        if (!this.dingPlayed) {
          this.dingPlayed = true;
          this.sound.playPaniniDing();
        }
      } else {
        this.tacos.toastState = COOK_STATE.COOKING;
      }

      if (prevStage !== this.tacos.toastState) {
        updateDishVisual(this.tacos);
      }

      if (this._particleTimer <= 0) {
        this._particleTimer = 0.18;
        const wp = new THREE.Vector3();
        this.tacosHolder.getWorldPosition(wp);
        wp.y += 0.06;
        this.particles.emit(wp, this.tacos.toastState === COOK_STATE.BURNT ? 'smoke' : 'steam');
      }
    }

    if (!this.powered || !this.switchOn) {
      this.transitionState(MACHINE_STATES.OFF);
    } else if (this.temperature < 165) {
      this.transitionState(MACHINE_STATES.HEATING);
    } else if (this.tacos && this.tacos.toastState === COOK_STATE.BURNT) {
      this.transitionState(MACHINE_STATES.BURNT);
    } else if (this.tacos && this.lidClosed) {
      this.transitionState(MACHINE_STATES.COOKING);
    } else {
      this.transitionState(MACHINE_STATES.READY);
    }

    const currPct = this.tacos ? Math.floor(this.tacos.toastProgress * 20) : -1;
    if (prevState !== this.state || currPct !== prevPct || this.state === MACHINE_STATES.HEATING) {
      this._syncVisuals();
      this._redrawTimerDial();
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Plan de travail d'assemblage, Bacs gastro, Flacons sauces,
//    Planche à découper + Couteau, Bacs crus et Poubelle inox
// ---------------------------------------------------------------------------

export class PrepStation {
  constructor(scene, sound) {
    this.sound = sound;
    this.group = new THREE.Group();

    this.activeDish = null;
    this.boardFood = null;
    this.knifeTaken = false;
    this.sauceBottles = new Map();

    this._buildRawColdBins();
    this._buildAssemblyArea();
    this._buildCuttingBoard();
    this._buildSauceBottles();
    this._buildDryGastroBins();
    this._buildTrashBin();

    scene.add(this.group);
  }

  _createGastroBin({ pos, rotY = 0, label, sub = '', fillColor, decorFn, interactMeta }) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = rotY;

    const steel = new THREE.MeshStandardMaterial({ color: 0xc9cfd6, metalness: 0.72, roughness: 0.3 });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.24), steel);
    tray.position.y = 0.045;
    g.add(tray);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.06, 0.21),
      new THREE.MeshStandardMaterial({ color: fillColor, roughness: 0.8 })
    );
    inner.position.y = 0.068;
    g.add(inner);

    if (decorFn) decorFn(g);

    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.068),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture(label, '#1d2026', '#f8f5ef', sub),
        roughness: 0.5,
      })
    );
    plaque.position.set(0, 0.048, 0.122);
    g.add(plaque);

    markInteractive(g, interactMeta);
    this.group.add(g);
    return g;
  }

  _buildRawColdBins() {
    // 2 bacs surgelés sur le comptoir Ouest (près de la friteuse)
    this._createGastroBin({
      pos: new THREE.Vector3(-1.84, 0.92, -0.74),
      rotY: Math.PI / 2,
      label: 'TENDERS',
      sub: 'CRUS · FRITEUSE',
      fillColor: 0xe4c995,
      decorFn: (g) => {
        const m = createFoodItem('tenders');
        m.group.position.set(0, 0.095, 0);
        g.add(m.group);
      },
      interactMeta: { kind: 'raw_bin', foodKind: 'tenders', target: this },
    });

    this._createGastroBin({
      pos: new THREE.Vector3(-1.84, 0.92, -0.30),
      rotY: Math.PI / 2,
      label: 'FRITES',
      sub: 'SURGELÉES',
      fillColor: 0xf0e4b4,
      decorFn: (g) => {
        const m = createFoodItem('fries');
        m.group.position.set(0, 0.095, 0);
        g.add(m.group);
      },
      interactMeta: { kind: 'raw_bin', foodKind: 'fries', target: this },
    });

    // 3 bacs viandes crues sur le comptoir Sud (près de la plancha)
    const southMeats = [
      { x: -1.82, kind: 'poulet', label: 'POULET', sub: 'PLANCHA', col: MEATS.poulet.rawColor },
      { x: -1.46, kind: 'cordon_bleu', label: 'CORDON B.', sub: 'PLANCHA', col: MEATS.cordon_bleu.rawColor },
      { x: -1.10, kind: 'viande_hachee', label: 'V. HACHÉE', sub: 'PLANCHA', col: MEATS.viande_hachee.rawColor },
    ];
    for (const s of southMeats) {
      this._createGastroBin({
        pos: new THREE.Vector3(s.x, 0.92, 1.48),
        rotY: Math.PI,
        label: s.label,
        sub: s.sub,
        fillColor: s.col,
        decorFn: (g) => {
          const m = createFoodItem(s.kind);
          m.group.position.set(0, 0.095, 0);
          g.add(m.group);
        },
        interactMeta: { kind: 'raw_bin', foodKind: s.kind, target: this },
      });
    }
  }

  _buildAssemblyArea() {
    this.assemblyGroup = new THREE.Group();
    this.assemblyGroup.position.set(1.70, 0.92, 0.22);
    this.assemblyGroup.rotation.y = -Math.PI / 2;
    this.group.add(this.assemblyGroup);

    // Tapis inox / silicone d'assemblage
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.012, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.72 })
    );
    mat.position.y = 0.006;
    this.assemblyGroup.add(mat);

    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.052),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('ASSEMBLAGE', '#1a1e24', '#3ee89e'),
        roughness: 0.55,
      })
    );
    lbl.rotation.x = -Math.PI / 2;
    lbl.position.set(0, 0.013, 0.145);
    this.assemblyGroup.add(lbl);

    this.dishHolder = new THREE.Group();
    this.dishHolder.position.set(0, 0.014, -0.02);
    this.assemblyGroup.add(this.dishHolder);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.16, 0.36),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.08;
    markInteractive(hit, { kind: 'assembly_mat', target: this });
    this.assemblyGroup.add(hit);
  }

  _buildCuttingBoard() {
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(1.70, 0.92, -0.52);
    this.boardGroup.rotation.y = -Math.PI / 2;
    this.group.add(this.boardGroup);

    const woodMat = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture('wood'),
      roughness: 0.78,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.28), woodMat);
    board.position.y = 0.014;
    this.boardGroup.add(board);

    this.boardHolder = new THREE.Group();
    this.boardHolder.position.set(0, 0.03, 0);
    this.boardGroup.add(this.boardHolder);

    const boardHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.12, 0.28),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    boardHit.position.y = 0.06;
    markInteractive(boardHit, { kind: 'cutting_board', target: this });
    this.boardGroup.add(boardHit);

    // Couteau de chef posé à côté de la planche
    this.knifeHomeMesh = this.createChefKnifeMesh();
    this.knifeHomeMesh.position.set(1.70, 0.94, -0.84);
    this.knifeHomeMesh.rotation.set(0, -0.35, 0);
    markInteractive(this.knifeHomeMesh, { kind: 'chef_knife', target: this });
    this.group.add(this.knifeHomeMesh);

    // Zone de repose du couteau
    const knifeRest = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.01, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.6 })
    );
    knifeRest.position.set(1.70, 0.925, -0.84);
    markInteractive(knifeRest, { kind: 'knife_spot', target: this });
    this.group.add(knifeRest);
  }

  createChefKnifeMesh() {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.018, 0.11),
      new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.55 })
    );
    handle.position.z = 0.07;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.036, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xdce3ea, metalness: 0.9, roughness: 0.18 })
    );
    blade.position.set(0, 0.005, -0.06);
    g.add(handle, blade);
    return g;
  }

  _buildSauceBottles() {
    const zs = [-0.82, -0.64, -0.46, -0.28];
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.03, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.65, roughness: 0.35 })
    );
    rack.position.set(2.06, 0.935, -0.55);
    this.group.add(rack);

    SAUCE_LIST.forEach((sauce, idx) => {
      const pos = new THREE.Vector3(2.06, 0.95, zs[idx]);
      const bottle = this.createSauceBottleMesh(sauce);
      bottle.position.copy(pos);
      bottle.rotation.y = -Math.PI / 2;
      markInteractive(bottle, {
        kind: 'sauce_bottle',
        sauceId: sauce.id,
        target: this,
      });
      this.group.add(bottle);

      // Socle individuel pour reposer le flacon
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.01, 12),
        new THREE.MeshStandardMaterial({ color: sauce.color, roughness: 0.5 })
      );
      pad.position.set(pos.x, 0.951, pos.z);
      markInteractive(pad, { kind: 'sauce_spot', sauceId: sauce.id, target: this });
      this.group.add(pad);

      this.sauceBottles.set(sauce.id, { mesh: bottle, taken: false, sauce });
    });
  }

  createSauceBottleMesh(sauce) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: sauce.bottleColor,
      roughness: 0.42,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.17, 14), bodyMat);
    body.position.y = 0.085;
    g.add(body);

    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.09, 14, 1, true),
      new THREE.MeshStandardMaterial({
        map: createSauceBottleTexture(sauce),
        roughness: 0.55,
      })
    );
    label.position.y = 0.085;
    g.add(label);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.033, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.4 })
    );
    cap.position.y = 0.198;
    g.add(cap);
    return g;
  }

  _buildDryGastroBins() {
    // Oignons frits
    this._createGastroBin({
      pos: new THREE.Vector3(2.04, 0.92, -0.02),
      rotY: -Math.PI / 2,
      label: 'OIGNONS',
      sub: 'FRITS',
      fillColor: 0xa6601a,
      interactMeta: { kind: 'fried_onions_bin', target: this },
    });

    // Barquettes carton Crousty
    this._createGastroBin({
      pos: new THREE.Vector3(2.04, 0.92, 0.28),
      rotY: -Math.PI / 2,
      label: 'BARQUETTES',
      sub: 'CROUSTY',
      fillColor: 0xc89b68,
      decorFn: (g) => {
        const kraft = new THREE.MeshStandardMaterial({ color: 0xc89b68, roughness: 0.85 });
        for (let i = 0; i < 3; i++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.13), kraft);
          box.position.y = 0.105 + i * 0.022;
          g.add(box);
        }
      },
      interactMeta: { kind: 'crousty_box_stack', target: this },
    });

    // Galettes de blé (Tortillas)
    this._createGastroBin({
      pos: new THREE.Vector3(2.04, 0.92, 0.58),
      rotY: -Math.PI / 2,
      label: 'GALETTES',
      sub: 'TACOS',
      fillColor: 0xebd9b5,
      decorFn: (g) => {
        const tortMat = new THREE.MeshStandardMaterial({ color: 0xebd9b5, roughness: 0.85 });
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.045, 18), tortMat);
        stack.position.y = 0.11;
        g.add(stack);
      },
      interactMeta: { kind: 'tortilla_stack', target: this },
    });
  }

  _buildTrashBin() {
    const binGroup = new THREE.Group();
    binGroup.position.set(1.82, 0, 1.00);

    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, metalness: 0.7, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.72, 16), steel);
    body.position.y = 0.36;
    const hole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x16181c })
    );
    hole.position.y = 0.715;
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.07),
      new THREE.MeshStandardMaterial({
        map: createLabelTexture('POUBELLE', '#8a1c1c', '#ffffff'),
        roughness: 0.5,
      })
    );
    lbl.position.set(-0.165, 0.50, 0);
    lbl.rotation.y = -Math.PI / 2;

    binGroup.add(body, hole, lbl);
    markInteractive(binGroup, { kind: 'trash_bin', target: this });
    this.group.add(binGroup);
  }

  setSauceTaken(sauceId, taken) {
    const entry = this.sauceBottles.get(sauceId);
    if (!entry) return;
    entry.taken = taken;
    entry.mesh.visible = !taken;
  }

  setKnifeTaken(taken) {
    this.knifeTaken = taken;
    this.knifeHomeMesh.visible = !taken;
  }

  setActiveDish(dish) {
    if (this.activeDish) {
      this.dishHolder.remove(this.activeDish.group);
    }
    this.activeDish = dish;
    if (dish) {
      dish.group.position.set(0, 0, 0);
      dish.group.rotation.set(0, 0, 0);
      dish.group.scale.setScalar(1);
      this.dishHolder.add(dish.group);
    }
  }

  takeActiveDish() {
    if (!this.activeDish) return null;
    const d = this.activeDish;
    this.dishHolder.remove(d.group);
    this.activeDish = null;
    this.sound.playPickup();
    return d;
  }

  placeOnBoard(foodItem) {
    if (this.boardFood) return false;
    this.boardFood = foodItem;
    foodItem.group.position.set(0, 0, 0);
    foodItem.group.rotation.set(0, 0, 0);
    foodItem.group.scale.setScalar(1.05);
    this.boardHolder.add(foodItem.group);
    this.sound.playPlace();
    return true;
  }

  takeFromBoard() {
    if (!this.boardFood) return null;
    const f = this.boardFood;
    this.boardHolder.remove(f.group);
    f.group.scale.setScalar(1);
    this.boardFood = null;
    this.sound.playPickup();
    return f;
  }
}
