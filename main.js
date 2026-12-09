/**
 * main.js — Boucle principale Three.js, construction du local fast-food
 * "Tacos & Crousty", client low-poly animé, raycasting précis,
 * main 3D diégétique et orchestration complète des machines et recettes.
 */
import * as THREE from 'three';
import { SoundEngine } from './audio.js';
import { FirstPersonControls } from './controls.js';
import {
  COOK_STATE,
  MEATS,
  SAUCES,
  createDishAssembly,
  createFoodItem,
  createLabelTexture,
  createMemoPosterTexture,
  createMenuBoardTexture,
  createSurfaceTexture,
  evaluateDish,
  generateOrder,
  rebuildFoodGeometry,
  updateDishVisual,
  updateFoodCookVisual,
} from './cooking.js';
import {
  CashRegisterStation,
  CheeseBainMarie,
  DoubleFryer,
  ElectricalSystem,
  KitchenParticles,
  MACHINE_STATES,
  PaniniPress,
  PlanchaGrill,
  PrepStation,
  RiceCooker,
} from './machines.js';

// ---------------------------------------------------------------------------
// Initialisation Renderer, Scène & Caméra (optimisée iPhone 16e Safari iOS)
// ---------------------------------------------------------------------------

const canvas = document.getElementById('game-canvas');
const reticleEl = document.getElementById('reticle');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x13100e);
scene.fog = new THREE.Fog(0x13100e, 7.5, 14.5);

const camera = new THREE.PerspectiveCamera(68, 1, 0.06, 25);
camera.position.set(0.0, 1.56, 0.12);
scene.add(camera);

function updateViewportSize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  // FOV adaptatif pour iPhone 16e portrait & paysage sans déformation
  if (aspect < 1) {
    const rad = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(32)) / aspect);
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(rad), 66, 86);
  } else {
    camera.fov = 65;
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
}
updateViewportSize();
window.addEventListener('resize', updateViewportSize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateViewportSize);
}

// ---------------------------------------------------------------------------
// Audio procédural & Particules
// ---------------------------------------------------------------------------

const sound = new SoundEngine();
const particles = new KitchenParticles(scene);

// ---------------------------------------------------------------------------
// Éclairage léger : AmbientLight + PointLights néons cuisine + ambiance salle
// ---------------------------------------------------------------------------

const ambientLight = new THREE.AmbientLight(0xfff4e4, 0.48);
scene.add(ambientLight);

const neonLightLeft = new THREE.PointLight(0xf2f7ff, 2.55, 8.2, 1.4);
neonLightLeft.position.set(-0.75, 2.52, 0.20);
const neonLightRight = new THREE.PointLight(0xf2f7ff, 2.55, 8.2, 1.4);
neonLightRight.position.set(0.75, 2.52, 0.20);
scene.add(neonLightLeft, neonLightRight);

// Lumière chaude côté comptoir client / rue (reste allumée même si néons cuisine OFF)
const clientWarmLight = new THREE.PointLight(0xffbe6b, 2.85, 9.5, 1.35);
clientWarmLight.position.set(0.15, 2.30, -2.55);
scene.add(clientWarmLight);

// ---------------------------------------------------------------------------
// Architecture du petit local fast-food français ("Tacos & Crousty")
// ---------------------------------------------------------------------------

const neonTubeMaterials = [];

function buildFastFoodEnvironment() {
  const env = new THREE.Group();

  const floorTex = createSurfaceTexture('floor');
  floorTex.repeat.set(6, 7);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -0.95);
  env.add(floor);

  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.2), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 2.75, -0.95);
  env.add(ceiling);

  // Murs faïence métro cuisine
  const tileTex = createSurfaceTexture('subway');
  tileTex.repeat.set(6, 3.5);
  const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42, metalness: 0.04 });

  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.75, 3.70), tileMat);
  westWall.position.set(-2.30, 1.375, 0.05);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.75, 3.70), tileMat);
  eastWall.position.set(2.30, 1.375, 0.05);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(4.70, 2.75, 0.10), tileMat);
  southWall.position.set(0, 1.375, 1.90);
  env.add(westWall, eastWall, southWall);

  // Cloison passe-plat Nord (Z = -1.75) avec large baie ouverte vers le client
  const darkPlaster = new THREE.MeshStandardMaterial({ color: 0x2c2623, roughness: 0.8 });
  const northLower = new THREE.Mesh(new THREE.BoxGeometry(4.60, 0.92, 0.12), darkPlaster);
  northLower.position.set(0, 0.46, -1.75);
  const northHeader = new THREE.Mesh(new THREE.BoxGeometry(4.60, 0.68, 0.16), darkPlaster);
  northHeader.position.set(0, 2.41, -1.75);
  const northPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.14), darkPlaster);
  northPillarL.position.set(-2.02, 1.49, -1.75);
  const northPillarR = northPillarL.clone();
  northPillarR.position.x = 2.02;
  env.add(northLower, northHeader, northPillarL, northPillarR);

  // Enseigne lumineuse "TACOS & CROUSTY" au-dessus du passe-plat
  const signMat = new THREE.MeshStandardMaterial({
    map: createLabelTexture('TACOS & CROUSTY', '#b82914', '#ffdf73', 'FAST-FOOD FRANÇAIS'),
    emissive: 0xff6b2b,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.36), signMat);
  sign.position.set(0, 2.25, -1.66);
  env.add(sign);

  // Salle client au-delà du comptoir (Z = -1.75 -> -3.85)
  const clientWallMat = new THREE.MeshStandardMaterial({ color: 0x4b3b32, roughness: 0.82 });
  const backClientWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.75, 0.12), clientWallMat);
  backClientWall.position.set(0, 1.375, -3.85);
  const sideClientL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 2.2), clientWallMat);
  sideClientL.position.set(-2.75, 1.375, -2.8);
  const sideClientR = sideClientL.clone();
  sideClientR.position.x = 2.75;
  env.add(backClientWall, sideClientL, sideClientR);

  // Grand panneau Menu lumineux côté salle client (bien dégagé au-dessus du client)
  const menuBoardTex = createMenuBoardTexture();
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.30, 1.08),
    new THREE.MeshStandardMaterial({
      map: menuBoardTex,
      emissiveMap: menuBoardTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    })
  );
  menuBoard.position.set(0.1, 2.06, -3.77);
  env.add(menuBoard);

  // Deux suspensions chaudes côté client
  const lampShadeMat = new THREE.MeshStandardMaterial({ color: 0x1c1a19, metalness: 0.5, roughness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffa63b,
    emissiveIntensity: 1.8,
  });
  for (const lx of [-0.65, 0.85]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), lampShadeMat);
    cord.position.set(lx, 2.54, -2.45);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 12, 1, true), lampShadeMat);
    shade.position.set(lx, 2.26, -2.45);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), bulbMat);
    bulb.position.set(lx, 2.20, -2.45);
    env.add(cord, shade, bulb);
  }

  // Plans de travail inox en U avec portes & poignées de placards pro
  const steelTex = createSurfaceTexture('steel');
  steelTex.repeat.set(3, 1);
  const counterTopMat = new THREE.MeshStandardMaterial({
    map: steelTex,
    metalness: 0.65,
    roughness: 0.32,
  });
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a0,
    metalness: 0.52,
    roughness: 0.44,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xa3acb6,
    metalness: 0.6,
    roughness: 0.38,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    metalness: 0.85,
    roughness: 0.22,
  });
  const woodTrimMat = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('wood'),
    roughness: 0.72,
  });

  function addCounter(x, z, w, d, topMat = counterTopMat, doorFace = null) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.88, d), cabinetMat);
    body.position.set(x, 0.44, z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.04, d + 0.02), topMat);
    top.position.set(x, 0.90, z);
    env.add(body, top);

    if (doorFace) {
      const span = doorFace === '+X' || doorFace === '-X' ? d : w;
      const count = Math.max(2, Math.floor(span / 0.65));
      const step = (span - 0.16) / count;
      for (let i = 0; i < count; i++) {
        const offset = -span / 2 + 0.08 + step * (i + 0.5);
        const doorW = step - 0.05;
        const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.72, 0.015), doorMat);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.025), handleMat);
        if (doorFace === '+Z') {
          door.position.set(x + offset, 0.45, z + d / 2 + 0.008);
          bar.position.set(x + offset, 0.73, z + d / 2 + 0.02);
        } else if (doorFace === '-Z') {
          door.position.set(x + offset, 0.45, z - d / 2 - 0.008);
          bar.position.set(x + offset, 0.73, z - d / 2 - 0.02);
        } else if (doorFace === '+X') {
          door.rotation.y = Math.PI / 2;
          bar.rotation.y = Math.PI / 2;
          door.position.set(x + w / 2 + 0.008, 0.45, z + offset);
          bar.position.set(x + w / 2 + 0.02, 0.73, z + offset);
        } else if (doorFace === '-X') {
          door.rotation.y = -Math.PI / 2;
          bar.rotation.y = -Math.PI / 2;
          door.position.set(x - w / 2 - 0.008, 0.45, z + offset);
          bar.position.set(x - w / 2 - 0.02, 0.73, z + offset);
        }
        env.add(door, bar);
      }
    }
  }

  // Comptoir Nord (passe-plat avec rebord bois chaud)
  addCounter(0.0, -1.42, 4.46, 0.66, woodTrimMat, '+Z');
  // Comptoir Ouest (Friteuse + bacs surgelés)
  addCounter(-1.90, 0.03, 0.70, 2.24, counterTopMat, '+X');
  // Comptoir Sud (Bacs crus + Plancha + Riz + Bain-marie)
  addCounter(-0.36, 1.50, 3.76, 0.70, counterTopMat, '-Z');
  // Comptoir Est (Planche à découper + Assemblage + Sauces), s'arrête à Z=+0.78 pour la poubelle
  addCounter(1.88, -0.15, 0.72, 1.86, counterTopMat, '-X');

  // Hotte aspirante inox au-dessus de la ligne chaude (Sud + Ouest)
  const hoodMat = new THREE.MeshStandardMaterial({
    color: 0xbac2ca,
    metalness: 0.75,
    roughness: 0.3,
  });
  const southHood = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 0.82), hoodMat);
  southHood.position.set(-0.35, 2.48, 1.44);
  const westHood = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 1.65), hoodMat);
  westHood.position.set(-1.84, 2.48, 0.52);
  env.add(southHood, westHood);

  // Mémo recettes plastifié au mur Sud (100% diégétique)
  const memo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.64),
    new THREE.MeshStandardMaterial({ map: createMemoPosterTexture(), roughness: 0.45 })
  );
  memo.position.set(0.28, 1.72, 1.84);
  memo.rotation.y = Math.PI;
  env.add(memo);

  // 2 Réglettes Néons au plafond cuisine (reliées au système électrique)
  const fixtureMat = new THREE.MeshStandardMaterial({ color: 0xcfd4da, metalness: 0.5, roughness: 0.4 });
  for (const nx of [-0.75, 0.75]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 1.48), fixtureMat);
    housing.position.set(nx, 2.72, 0.20);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeaf4ff,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    neonTubeMaterials.push(tubeMat);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.42, 8), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(nx, 2.68, 0.20);
    env.add(housing, tube);
  }

  scene.add(env);
}

buildFastFoodEnvironment();

// ---------------------------------------------------------------------------
// Instanciation des équipements diégétiques
// ---------------------------------------------------------------------------

const electrical = new ElectricalSystem(
  scene,
  [neonLightLeft, neonLightRight],
  neonTubeMaterials,
  sound
);
const cashRegister = new CashRegisterStation(scene, sound);
const fryer = new DoubleFryer(scene, particles, sound);
const plancha = new PlanchaGrill(scene, particles, sound);
const riceCooker = new RiceCooker(scene, particles, sound);
const cheeseBainMarie = new CheeseBainMarie(scene, particles, sound);
const paniniPress = new PaniniPress(scene, particles, sound);
const prepStation = new PrepStation(scene, sound);

const allAppliances = [fryer, plancha, riceCooker, cheeseBainMarie, paniniPress];

// ---------------------------------------------------------------------------
// Client Low-Poly animé arrivant au comptoir
// ---------------------------------------------------------------------------

class CustomerActor {
  constructor() {
    this.group = new THREE.Group();
    this.state = 'SPAWNING'; // SPAWNING | WALKING_IN | WAITING | REACTING | WALKING_OUT
    this.timer = 0.25;
    this.orderNumber = 0;
    this.walkPhase = 0;
    this.reactHappy = true;
    this.leftLeg = null;
    this.rightLeg = null;
    this.leftArm = null;
    this.rightArm = null;
    this.headGroup = null;

    this.group.visible = false;
    scene.add(this.group);
  }

  _rebuildAppearance() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }

    const jackets = [0x2a4d69, 0x8a2d2d, 0x2c6e49, 0x3b3d42, 0xb86b1b, 0x4f3a65];
    const skins = [0xf2c9a0, 0xd9a173, 0x9c6540, 0x6b4226];
    const hairs = [0x1c1714, 0x4a311e, 0x8f5b28, 0x26292e];
    const pantsCol = [0x222936, 0x303030, 0x473c32];

    const jacketMat = new THREE.MeshStandardMaterial({
      color: jackets[this.orderNumber % jackets.length],
      roughness: 0.78,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: skins[(this.orderNumber * 3) % skins.length],
      roughness: 0.75,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: hairs[(this.orderNumber * 5) % hairs.length],
      roughness: 0.85,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsCol[this.orderNumber % pantsCol.length],
      roughness: 0.85,
    });

    // Jambes
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), pantsMat);
    this.leftLeg.position.set(-0.10, 0.36, 0);
    this.rightLeg = this.leftLeg.clone();
    this.rightLeg.position.x = 0.10;
    this.group.add(this.leftLeg, this.rightLeg);

    // Torse (veste streetwear low-poly)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.56, 0.24), jacketMat);
    torso.position.set(0, 1.00, 0);
    this.group.add(torso);

    // Bras
    this.leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), jacketMat);
    this.leftArm.position.set(-0.27, 0.98, 0);
    this.rightArm = this.leftArm.clone();
    this.rightArm.position.x = 0.27;
    this.group.add(this.leftArm, this.rightArm);

    // Tête
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.44, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.28), hairMat);
    hair.position.y = 0.13;

    // Casquette sur un client sur deux
    if (this.orderNumber % 2 === 1) {
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.16), jacketMat);
      brim.position.set(0, 0.09, 0.14);
      this.headGroup.add(brim);
    }

    // Yeux expressifs
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), eyeMat);
    eyeL.position.set(-0.055, 0.02, 0.132);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.055;

    this.headGroup.add(head, hair, eyeL, eyeR);
    this.group.add(this.headGroup);
  }

  spawnNext() {
    this.orderNumber++;
    this._rebuildAppearance();
    this.group.visible = true;
    this.group.position.set(-2.35, 0, -2.28);
    this.group.rotation.y = Math.PI / 2;
    this.state = 'WALKING_IN';
    this.walkPhase = 0;
  }

  receiveOrderEvaluation(result) {
    this.reactHappy = result.isGood;
    this.state = 'REACTING';
    this.timer = 2.0;
  }

  update(dt) {
    if (this.state === 'SPAWNING') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.spawnNext();
      }
      return;
    }

    if (this.state === 'WALKING_IN') {
      this.walkPhase += dt * 8.5;
      this.group.position.x += dt * 1.45;
      this.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.45;
      this.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.45;
      this.leftArm.rotation.x = -Math.sin(this.walkPhase) * 0.35;
      this.rightArm.rotation.x = Math.sin(this.walkPhase) * 0.35;

      if (this.group.position.x >= 0.24) {
        this.group.position.x = 0.24;
        this.group.rotation.y = 0; // Face au chef (+Z)
        this.leftLeg.rotation.x = 0;
        this.rightLeg.rotation.x = 0;
        this.leftArm.rotation.x = 0;
        this.rightArm.rotation.x = -0.85; // Tend la main pour sonner la clochette
        setTimeout(() => {
          if (this.rightArm) this.rightArm.rotation.x = 0;
        }, 280);

        const order = generateOrder(this.orderNumber);
        cashRegister.setOrder(order);
        cashRegister.ringBell();
        this.state = 'WAITING';
      }
      return;
    }

    if (this.state === 'WAITING') {
      this.walkPhase += dt * 2.2;
      this.group.position.y = Math.sin(this.walkPhase) * 0.012;
      this.headGroup.rotation.y = Math.sin(this.walkPhase * 0.6) * 0.14;
      return;
    }

    if (this.state === 'REACTING') {
      this.timer -= dt;
      this.walkPhase += dt * 12;
      if (this.reactHappy) {
        this.group.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.08;
        this.leftArm.rotation.x = -0.9;
        this.rightArm.rotation.x = -0.9;
      } else {
        this.group.position.y = 0;
        this.headGroup.rotation.y = Math.sin(this.walkPhase * 1.3) * 0.38;
      }
      if (this.timer <= 0) {
        cashRegister.clearServedDish();
        this.group.position.y = 0;
        this.headGroup.rotation.y = 0;
        this.leftArm.rotation.x = 0;
        this.rightArm.rotation.x = 0;
        this.group.rotation.y = Math.PI / 2;
        this.state = 'WALKING_OUT';
      }
      return;
    }

    if (this.state === 'WALKING_OUT') {
      this.walkPhase += dt * 8.5;
      this.group.position.x += dt * 1.55;
      this.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.45;
      this.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.45;
      this.leftArm.rotation.x = -Math.sin(this.walkPhase) * 0.35;
      this.rightArm.rotation.x = Math.sin(this.walkPhase) * 0.35;

      if (this.group.position.x >= 2.55) {
        this.group.visible = false;
        this.state = 'SPAWNING';
        this.timer = 1.6;
      }
    }
  }
}

const customer = new CustomerActor();

// ---------------------------------------------------------------------------
// Main 3D du joueur (affichage diégétique de l'objet tenu en vue FPS)
// ---------------------------------------------------------------------------

const handAnchor = new THREE.Group();
handAnchor.position.set(0.24, -0.22, -0.44);
camera.add(handAnchor);

let heldItem = null;
let handActionTimer = 0;
let handActionType = 'bob'; // 'bob' | 'chop' | 'squeeze' | 'scoop'

function setHeldItem(nextItem) {
  while (handAnchor.children.length > 0) {
    handAnchor.remove(handAnchor.children[0]);
  }
  heldItem = nextItem;
  if (!heldItem) return;

  let mesh = null;
  if (heldItem.type === 'food') {
    mesh = heldItem.food.group;
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0.15, 0.3, 0);
    mesh.scale.setScalar(1.05);
  } else if (heldItem.type === 'dish') {
    mesh = heldItem.dish.group;
    mesh.position.set(0, -0.02, -0.04);
    mesh.rotation.set(0.18, 0.25, 0);
    mesh.scale.setScalar(0.95);
  } else if (heldItem.type === 'sauce') {
    mesh = prepStation.createSauceBottleMesh(SAUCES[heldItem.sauceId]);
    mesh.position.set(0.02, -0.06, 0.02);
    mesh.rotation.set(0.28, -0.6, 0.15);
  } else if (heldItem.type === 'knife') {
    mesh = prepStation.createChefKnifeMesh();
    mesh.position.set(0.02, -0.02, -0.02);
    mesh.rotation.set(-0.25, 0.1, 0.12);
  } else if (heldItem.type === 'rice_ladle') {
    mesh = riceCooker._createLadleMesh(heldItem.filled);
    mesh.position.set(0.02, -0.03, -0.04);
    mesh.rotation.set(0.18, 0.15, 0);
  } else if (heldItem.type === 'cheese_ladle') {
    mesh = cheeseBainMarie._createCheeseLadleMesh(heldItem.filled);
    mesh.position.set(0.02, -0.03, -0.04);
    mesh.rotation.set(0.18, 0.15, 0);
  } else if (heldItem.type === 'fried_onions') {
    const g = new THREE.Group();
    const oMat = new THREE.MeshStandardMaterial({ color: 0xa6601a, roughness: 0.85 });
    const bitGeo = new THREE.BoxGeometry(0.014, 0.008, 0.02);
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Mesh(bitGeo, oMat);
      b.position.set(((i % 4) - 1.5) * 0.015, (Math.floor(i / 4)) * 0.008, ((i * 7) % 3 - 1) * 0.015);
      b.rotation.set(0.2, i * 0.7, 0.1);
      g.add(b);
    }
    mesh = g;
    mesh.position.set(0, 0, 0);
  } else if (heldItem.type === 'ticket') {
    mesh = heldItem.ticketMesh;
    // Tenu lisible juste devant les yeux à droite
    mesh.position.set(-0.02, 0.05, 0.06);
    mesh.rotation.set(-0.08, -0.28, 0.03);
    mesh.scale.setScalar(1.15);
  }

  if (mesh) handAnchor.add(mesh);
  triggerHandAnim('bob');
}

function triggerHandAnim(type = 'bob') {
  handActionType = type;
  handActionTimer = 0.28;
}

// Retourne automatiquement les ustensiles réutilisables (sauce, couteau, louches, oignons) à leur place
function returnReusableTool() {
  if (!heldItem) return true;
  if (heldItem.type === 'sauce') {
    prepStation.setSauceTaken(heldItem.sauceId, false);
    setHeldItem(null);
    return true;
  }
  if (heldItem.type === 'knife') {
    prepStation.setKnifeTaken(false);
    setHeldItem(null);
    return true;
  }
  if (heldItem.type === 'rice_ladle') {
    riceCooker.setLadleTaken(false);
    setHeldItem(null);
    return true;
  }
  if (heldItem.type === 'cheese_ladle') {
    cheeseBainMarie.setLadleTaken(false);
    setHeldItem(null);
    return true;
  }
  if (heldItem.type === 'fried_onions') {
    setHeldItem(null);
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Raycasting précis depuis le centre écran & feedback diégétique du réticule
// ---------------------------------------------------------------------------

const raycaster = new THREE.Raycaster();
raycaster.far = 2.65;
const screenCenter = new THREE.Vector2(0, 0);

let currentTarget = null;
let highlightedMesh = null;
const savedEmissive = new THREE.Color();
let savedEmissiveIntensity = 0;

function clearMeshHighlight() {
  if (highlightedMesh && highlightedMesh.material && highlightedMesh.material.emissive) {
    highlightedMesh.material.emissive.copy(savedEmissive);
    highlightedMesh.material.emissiveIntensity = savedEmissiveIntensity;
  }
  highlightedMesh = null;
}

function classifyInteraction(meta) {
  if (!meta) return 'none';

  switch (meta.kind) {
    case 'wall_light_switch':
    case 'service_bell':
      return 'hover';

    case 'breaker_panel':
      return electrical.breakerTripped || electrical.overloadWarning ? 'warn' : 'hover';

    case 'pos_print_button':
      return cashRegister.currentOrder ? 'action' : 'hover';

    case 'printed_ticket':
      return !heldItem || returnableCheck() ? 'hover' : 'none';

    case 'ticket_rail_slot':
      if (heldItem && heldItem.type === 'ticket') return 'action';
      if ((!heldItem || returnableCheck()) && cashRegister.railSlots[meta.slotIndex]) return 'hover';
      return 'none';

    case 'fryer_switch':
    case 'plancha_knob':
    case 'panini_switch':
    case 'rice_cooker_switch':
    case 'cheese_switch':
      return electrical.breakerTripped ? 'warn' : 'hover';

    case 'fryer_basket_handle':
      return 'hover';

    case 'fryer_basket_content': {
      const b = fryer.baskets[meta.basketIndex];
      if (heldItem && heldItem.type === 'food') {
        return !b.food && heldItem.food.kind === b.accept ? 'action' : 'warn';
      }
      if ((!heldItem || returnableCheck()) && b.food && !b.lowered) return 'action';
      return b.food && b.lowered ? 'warn' : 'none';
    }

    case 'plancha_surface':
      if (heldItem && heldItem.type === 'food') {
        const ok = ['poulet', 'cordon_bleu', 'viande_hachee'].includes(heldItem.food.kind);
        return ok && plancha.slots.some((s) => !s) ? 'action' : 'warn';
      }
      return 'none';

    case 'plancha_food':
      if (!heldItem || returnableCheck()) return 'action';
      if (heldItem.type === 'food') {
        const ok = ['poulet', 'cordon_bleu', 'viande_hachee'].includes(heldItem.food.kind);
        return ok && plancha.slots.some((s) => !s) ? 'action' : 'warn';
      }
      return 'none';

    case 'rice_cooker_lid':
      return 'hover';

    case 'rice_cooker_pot':
      if (!riceCooker.lidOpen || riceCooker.state !== MACHINE_STATES.READY) return 'warn';
      if (!heldItem || (heldItem.type === 'rice_ladle' && !heldItem.filled)) return 'action';
      return 'hover';

    case 'rice_ladle':
      return !heldItem || returnableCheck() ? 'hover' : 'none';

    case 'rice_ladle_spot':
      return heldItem && heldItem.type === 'rice_ladle' ? 'action' : 'none';

    case 'cheese_pot':
      if (cheeseBainMarie.state !== MACHINE_STATES.READY) return 'warn';
      if (!heldItem || (heldItem.type === 'cheese_ladle' && !heldItem.filled)) return 'action';
      return 'hover';

    case 'cheese_ladle':
      if (heldItem && heldItem.type === 'cheese_ladle') return 'action';
      return !heldItem || returnableCheck() ? 'hover' : 'none';

    case 'panini_handle':
      return 'hover';

    case 'panini_plate':
      if (paniniPress.lidClosed) return 'warn';
      if (heldItem && heldItem.type === 'dish') {
        return heldItem.dish.dishType === 'tacos' && heldItem.dish.folded && !paniniPress.tacos
          ? 'action'
          : 'warn';
      }
      if (!heldItem && paniniPress.tacos) return 'action';
      return 'none';

    case 'raw_bin':
    case 'tortilla_stack':
    case 'crousty_box_stack':
    case 'fried_onions_bin':
    case 'sauce_bottle':
    case 'chef_knife':
      return !heldItem || returnableCheck() ? 'hover' : 'none';

    case 'sauce_spot':
      return heldItem && heldItem.type === 'sauce' && heldItem.sauceId === meta.sauceId
        ? 'action'
        : 'none';

    case 'knife_spot':
      return heldItem && heldItem.type === 'knife' ? 'action' : 'none';

    case 'cutting_board': {
      if (heldItem && heldItem.type === 'food') {
        const def = MEATS[heldItem.food.kind];
        return !prepStation.boardFood && def && def.sliceable ? 'action' : 'warn';
      }
      if (heldItem && heldItem.type === 'knife') {
        return prepStation.boardFood ? 'action' : 'none';
      }
      if (!heldItem && prepStation.boardFood) return 'action';
      return 'none';
    }

    case 'assembly_mat': {
      const d = prepStation.activeDish;
      if (!d) {
        return heldItem && heldItem.type === 'dish' ? 'action' : 'none';
      }
      const isEmptyLadle =
        heldItem &&
        (heldItem.type === 'cheese_ladle' || heldItem.type === 'rice_ladle') &&
        !heldItem.filled;
      if (!heldItem || isEmptyLadle) return 'action';
      if (d.dishType === 'tacos' && d.folded && returnableCheck()) return 'action';
      if (d.dishType === 'tacos' && !d.folded) {
        if (
          heldItem.type === 'sauce' ||
          heldItem.type === 'food' ||
          heldItem.type === 'fried_onions' ||
          (heldItem.type === 'cheese_ladle' && heldItem.filled)
        ) {
          return 'action';
        }
      }
      if (d.dishType === 'crousty') {
        if (
          heldItem.type === 'sauce' ||
          heldItem.type === 'fried_onions' ||
          (heldItem.type === 'rice_ladle' && heldItem.filled) ||
          (heldItem.type === 'food' && heldItem.food.kind === 'tenders')
        ) {
          return 'action';
        }
      }
      return 'warn';
    }

    case 'serving_tray':
      if (heldItem && heldItem.type === 'dish' && cashRegister.currentOrder) {
        return 'action';
      }
      return heldItem && heldItem.type === 'dish' ? 'warn' : 'none';

    case 'trash_bin':
      return heldItem ? 'warn' : 'none';

    default:
      return 'hover';
  }
}

function returnableCheck() {
  return (
    heldItem &&
    ['sauce', 'knife', 'rice_ladle', 'cheese_ladle', 'fried_onions'].includes(heldItem.type)
  );
}

function updateRaycastTarget() {
  raycaster.setFromCamera(screenCenter, camera);
  const hits = raycaster.intersectObjects(scene.children, true);

  let foundMeta = null;
  let foundMesh = null;
  for (const hit of hits) {
    if (hit.object.userData && hit.object.userData.interact) {
      // Ignore les objets masqués
      let visible = true;
      let cur = hit.object;
      while (cur) {
        if (!cur.visible) {
          visible = false;
          break;
        }
        cur = cur.parent;
      }
      if (!visible) continue;
      foundMeta = hit.object.userData.interact;
      foundMesh = hit.object;
      break;
    }
  }

  currentTarget = foundMeta;
  const mode = classifyInteraction(foundMeta);

  reticleEl.classList.remove('is-hover', 'is-action', 'is-warn');
  if (mode === 'hover') reticleEl.classList.add('is-hover');
  else if (mode === 'action') reticleEl.classList.add('is-action');
  else if (mode === 'warn') reticleEl.classList.add('is-warn');

  // Surbrillance diégétique subtile sur le mesh visé (hors textures écran lumineuses)
  if (foundMesh !== highlightedMesh) {
    clearMeshHighlight();
    if (
      foundMesh &&
      mode !== 'none' &&
      foundMesh.material &&
      foundMesh.material.emissive &&
      !foundMesh.material.emissiveMap &&
      foundMesh.visible
    ) {
      highlightedMesh = foundMesh;
      savedEmissive.copy(foundMesh.material.emissive);
      savedEmissiveIntensity = foundMesh.material.emissiveIntensity ?? 1;
      foundMesh.material.emissive.setHex(mode === 'action' ? 0x1d4d3a : 0x3b2c12);
      foundMesh.material.emissiveIntensity = Math.max(savedEmissiveIntensity, 0.35);
    }
  }
}

// ---------------------------------------------------------------------------
// Exécution de l'interaction au tap / clic
// ---------------------------------------------------------------------------

function handleInteract() {
  updateRaycastTarget();
  if (!currentTarget) return;
  const meta = currentTarget;

  switch (meta.kind) {
    // --- Électricité & Comptoir ---
    case 'wall_light_switch':
      electrical.toggleLights();
      return;

    case 'breaker_panel':
      electrical.toggleBreaker(allAppliances);
      return;

    case 'service_bell':
      cashRegister.ringBell();
      return;

    case 'pos_print_button':
      cashRegister.printCurrentOrder();
      return;

    case 'printed_ticket':
      if (!heldItem || returnReusableTool()) {
        const t = cashRegister.takePrinterTicket();
        if (t) setHeldItem({ type: 'ticket', ticketMesh: t });
      }
      return;

    case 'ticket_rail_slot':
      if (heldItem && heldItem.type === 'ticket') {
        cashRegister.hangTicket(meta.slotIndex, heldItem.ticketMesh);
        setHeldItem(null);
      } else if ((!heldItem || returnReusableTool()) && cashRegister.railSlots[meta.slotIndex]) {
        const t = cashRegister.takeRailTicket(meta.slotIndex);
        if (t) setHeldItem({ type: 'ticket', ticketMesh: t });
      }
      return;

    // --- Friteuse ---
    case 'fryer_switch':
      fryer.togglePower();
      return;

    case 'fryer_basket_handle':
      fryer.toggleBasket(meta.basketIndex);
      return;

    case 'fryer_basket_content': {
      const idx = meta.basketIndex;
      if (heldItem && heldItem.type === 'food') {
        if (fryer.putRawFood(idx, heldItem.food)) {
          setHeldItem(null);
        }
      } else if (!heldItem || returnReusableTool()) {
        const food = fryer.takeFood(idx);
        if (food) setHeldItem({ type: 'food', food });
      }
      return;
    }

    // --- Plancha ---
    case 'plancha_knob':
      plancha.cycleDial();
      return;

    case 'plancha_surface':
      if (heldItem && heldItem.type === 'food') {
        if (plancha.placeMeat(heldItem.food)) {
          setHeldItem(null);
        }
      }
      return;

    case 'plancha_food':
      if (heldItem && heldItem.type === 'food') {
        if (plancha.placeMeat(heldItem.food)) {
          setHeldItem(null);
        }
      } else if (!heldItem || returnReusableTool()) {
        const food = plancha.takeMeat(meta.slotIndex);
        if (food) setHeldItem({ type: 'food', food });
      }
      return;

    // --- Cuiseur à riz ---
    case 'rice_cooker_switch':
      riceCooker.togglePower();
      return;

    case 'rice_cooker_lid':
      riceCooker.toggleLid();
      return;

    case 'rice_ladle':
      if (heldItem && heldItem.type === 'rice_ladle') {
        returnReusableTool();
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        riceCooker.setLadleTaken(true);
        setHeldItem({ type: 'rice_ladle', filled: false });
        sound.playPickup();
      }
      return;

    case 'rice_ladle_spot':
      if (heldItem && heldItem.type === 'rice_ladle') {
        returnReusableTool();
        sound.playPlace();
      }
      return;

    case 'rice_cooker_pot':
      if (!riceCooker.lidOpen || riceCooker.state !== MACHINE_STATES.READY) return;
      if (heldItem && heldItem.type === 'rice_ladle') {
        if (heldItem.filled) {
          returnReusableTool();
          sound.playPlace();
        } else {
          heldItem.filled = true;
          setHeldItem(heldItem);
          sound.playScoop();
          triggerHandAnim('scoop');
        }
      } else if (!heldItem || returnReusableTool()) {
        riceCooker.setLadleTaken(true);
        setHeldItem({ type: 'rice_ladle', filled: true });
        sound.playScoop();
        triggerHandAnim('scoop');
      }
      return;

    // --- Bain-marie sauce fromagère ---
    case 'cheese_switch':
      cheeseBainMarie.togglePower();
      return;

    case 'cheese_ladle':
      if (heldItem && heldItem.type === 'cheese_ladle') {
        returnReusableTool();
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        const ready = cheeseBainMarie.state === MACHINE_STATES.READY;
        cheeseBainMarie.setLadleTaken(true);
        setHeldItem({ type: 'cheese_ladle', filled: ready });
        if (ready) sound.playScoop();
        else sound.playPickup();
      }
      return;

    case 'cheese_pot':
      if (cheeseBainMarie.state !== MACHINE_STATES.READY) return;
      if (heldItem && heldItem.type === 'cheese_ladle') {
        if (heldItem.filled) {
          returnReusableTool();
          sound.playPlace();
        } else {
          heldItem.filled = true;
          setHeldItem(heldItem);
          sound.playScoop();
          triggerHandAnim('scoop');
        }
      } else if (!heldItem || returnReusableTool()) {
        cheeseBainMarie.setLadleTaken(true);
        setHeldItem({ type: 'cheese_ladle', filled: true });
        sound.playScoop();
        triggerHandAnim('scoop');
      }
      return;

    // --- Presse à Tacos (Grill Panini) ---
    case 'panini_switch':
      paniniPress.togglePower();
      return;

    case 'panini_handle':
      paniniPress.toggleLid();
      return;

    case 'panini_plate':
      if (heldItem && heldItem.type === 'dish') {
        if (paniniPress.placeTacos(heldItem.dish)) {
          setHeldItem(null);
        }
      } else if (!heldItem || returnReusableTool()) {
        const t = paniniPress.takeTacos();
        if (t) setHeldItem({ type: 'dish', dish: t });
      }
      return;

    // --- Bacs d'ingrédients, Sauces & Couteau ---
    case 'raw_bin':
      if (
        heldItem &&
        heldItem.type === 'food' &&
        heldItem.food.kind === meta.foodKind &&
        heldItem.food.cookState === COOK_STATE.RAW &&
        !heldItem.food.sliced
      ) {
        setHeldItem(null);
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        const food = createFoodItem(meta.foodKind);
        setHeldItem({ type: 'food', food });
        sound.playPickup();
      }
      return;

    case 'tortilla_stack':
      if (!heldItem || returnReusableTool()) {
        const dish = createDishAssembly('tacos');
        setHeldItem({ type: 'dish', dish });
        sound.playPickup();
      }
      return;

    case 'crousty_box_stack':
      if (!heldItem || returnReusableTool()) {
        const dish = createDishAssembly('crousty');
        setHeldItem({ type: 'dish', dish });
        sound.playPickup();
      }
      return;

    case 'fried_onions_bin':
      if (heldItem && heldItem.type === 'fried_onions') {
        returnReusableTool();
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        setHeldItem({ type: 'fried_onions' });
        sound.playPickup();
      }
      return;

    case 'sauce_bottle':
      if (heldItem && heldItem.type === 'sauce' && heldItem.sauceId === meta.sauceId) {
        returnReusableTool();
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        prepStation.setSauceTaken(meta.sauceId, true);
        setHeldItem({ type: 'sauce', sauceId: meta.sauceId });
        sound.playPickup();
      }
      return;

    case 'sauce_spot':
      if (heldItem && heldItem.type === 'sauce' && heldItem.sauceId === meta.sauceId) {
        returnReusableTool();
        sound.playPlace();
      }
      return;

    case 'chef_knife':
      if (heldItem && heldItem.type === 'knife') {
        returnReusableTool();
        sound.playPlace();
        return;
      }
      if (!heldItem || returnReusableTool()) {
        prepStation.setKnifeTaken(true);
        setHeldItem({ type: 'knife' });
        sound.playPickup();
      }
      return;

    case 'knife_spot':
      if (heldItem && heldItem.type === 'knife') {
        returnReusableTool();
        sound.playPlace();
      }
      return;

    // --- Planche à découper ---
    case 'cutting_board': {
      if (heldItem && heldItem.type === 'food') {
        const def = MEATS[heldItem.food.kind];
        if (def && def.sliceable && prepStation.placeOnBoard(heldItem.food)) {
          setHeldItem(null);
        }
        return;
      }
      if (heldItem && heldItem.type === 'knife') {
        if (prepStation.boardFood) {
          if (!prepStation.boardFood.sliced) {
            prepStation.boardFood.sliced = true;
            rebuildFoodGeometry(prepStation.boardFood);
            updateFoodCookVisual(prepStation.boardFood);
            sound.playChop();
            triggerHandAnim('chop');
          } else {
            // Déjà tranché : repose le couteau et saisit directement la viande tranchée !
            returnReusableTool();
            const slicedFood = prepStation.takeFromBoard();
            if (slicedFood) setHeldItem({ type: 'food', food: slicedFood });
          }
        }
        return;
      }
      if (!heldItem || returnReusableTool()) {
        const food = prepStation.takeFromBoard();
        if (food) setHeldItem({ type: 'food', food });
      }
      return;
    }

    // --- Plan de travail d'assemblage (Tacos & Crousty) ---
    case 'assembly_mat': {
      const dish = prepStation.activeDish;

      // Poser une galette ou une barquette sur le tapis vide
      if (!dish) {
        if (heldItem && heldItem.type === 'dish') {
          prepStation.setActiveDish(heldItem.dish);
          setHeldItem(null);
          sound.playPlace();
        }
        return;
      }

      // Main vide (ou louche vide qui se range automatiquement) sur un plat assemblé :
      const isEmptyLadle =
        heldItem &&
        (heldItem.type === 'cheese_ladle' || heldItem.type === 'rice_ladle') &&
        !heldItem.filled;
      if (!heldItem || isEmptyLadle || (dish.dishType === 'tacos' && dish.folded && returnableCheck())) {
        if (heldItem) returnReusableTool();
        if (dish.dishType === 'tacos' && !dish.folded) {
          const hasAnyFilling =
            dish.sauces.length > 0 ||
            dish.meats.length > 0 ||
            dish.friesState !== null ||
            dish.hasCheeseSauce;
          if (hasAnyFilling) {
            // Interaction "Plier le tacos"
            dish.folded = true;
            updateDishVisual(dish);
            sound.playFold();
            return;
          }
        }
        // Sinon saisir le Tacos plié (ou galette vide / barquette Crousty)
        const taken = prepStation.takeActiveDish();
        if (taken) setHeldItem({ type: 'dish', dish: taken });
        return;
      }

      // Ajout d'ingrédients dans un Tacos ouvert
      if (dish.dishType === 'tacos' && !dish.folded) {
        if (heldItem.type === 'sauce') {
          if (!dish.sauces.includes(heldItem.sauceId) && dish.sauces.length < 3) {
            dish.sauces.push(heldItem.sauceId);
            updateDishVisual(dish);
          }
          sound.playSauceSquirt();
          triggerHandAnim('squeeze');
          return;
        }
        if (heldItem.type === 'food') {
          const f = heldItem.food;
          if (f.kind === 'fries') {
            dish.friesState = f.cookState;
          } else {
            dish.meats.push({ meatId: f.kind, cookState: f.cookState, sliced: f.sliced });
          }
          updateDishVisual(dish);
          setHeldItem(null);
          sound.playPlace();
          return;
        }
        if (heldItem.type === 'cheese_ladle' && heldItem.filled) {
          dish.hasCheeseSauce = true;
          updateDishVisual(dish);
          heldItem.filled = false;
          setHeldItem(heldItem);
          sound.playScoop();
          triggerHandAnim('scoop');
          return;
        }
        if (heldItem.type === 'fried_onions') {
          dish.hasFriedOnions = true;
          updateDishVisual(dish);
          setHeldItem(null);
          sound.playPlace();
          return;
        }
      }

      // Ajout d'ingrédients dans une Barquette Crousty
      if (dish.dishType === 'crousty') {
        if (heldItem.type === 'rice_ladle' && heldItem.filled) {
          dish.hasRice = true;
          updateDishVisual(dish);
          heldItem.filled = false;
          setHeldItem(heldItem);
          sound.playScoop();
          triggerHandAnim('scoop');
          return;
        }
        if (heldItem.type === 'food' && heldItem.food.kind === 'tenders') {
          dish.meats.push({
            meatId: 'tenders',
            cookState: heldItem.food.cookState,
            sliced: heldItem.food.sliced,
          });
          updateDishVisual(dish);
          setHeldItem(null);
          sound.playPlace();
          return;
        }
        if (heldItem.type === 'sauce') {
          if (!dish.sauces.includes(heldItem.sauceId) && dish.sauces.length < 3) {
            dish.sauces.push(heldItem.sauceId);
            updateDishVisual(dish);
          }
          sound.playSauceSquirt();
          triggerHandAnim('squeeze');
          return;
        }
        if (heldItem.type === 'fried_onions') {
          dish.hasFriedOnions = true;
          updateDishVisual(dish);
          setHeldItem(null);
          sound.playPlace();
          return;
        }
      }
      return;
    }

    // --- Plateau de service client & Validation ---
    case 'serving_tray': {
      if (heldItem && heldItem.type === 'dish' && cashRegister.currentOrder) {
        const servedDish = heldItem.dish;
        const order = cashRegister.currentOrder;
        setHeldItem(null);
        cashRegister.placeDishOnTray(servedDish.group);
        sound.playPlace();

        const result = evaluateDish(servedDish, order);
        cashRegister.recordPayment(result, order.id);
        customer.receiveOrderEvaluation(result);
      }
      return;
    }

    // --- Poubelle inox ---
    case 'trash_bin': {
      if (!heldItem) return;
      if (returnReusableTool()) {
        sound.playPlace();
      } else {
        setHeldItem(null);
        sound.playTrash();
      }
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Contrôleur FPS (Mobile iPhone 16e + ZQSD/Souris)
// ---------------------------------------------------------------------------

const controls = new FirstPersonControls(camera, canvas, {
  onInteract: handleInteract,
  onFirstGesture: () => sound.unlock(),
});

// ---------------------------------------------------------------------------
// Boucle de simulation & rendu 60 FPS
// ---------------------------------------------------------------------------

const clock = new THREE.Clock();

function animateHand(dt) {
  const basePosX = 0.24;
  const basePosY = -0.22;
  const basePosZ = -0.44;

  const swayX = Math.cos(controls.walkTime * 0.5) * 0.012 * controls.moveMagnitude;
  const swayY = Math.abs(Math.sin(controls.walkTime)) * 0.012 * controls.moveMagnitude;

  let animX = 0;
  let animY = 0;
  let animZ = 0;
  let animRotX = 0;

  if (handActionTimer > 0) {
    handActionTimer = Math.max(0, handActionTimer - dt);
    const t = Math.sin((handActionTimer / 0.28) * Math.PI);
    if (handActionType === 'chop') {
      animY = -t * 0.085;
      animRotX = -t * 0.65;
    } else if (handActionType === 'squeeze') {
      animZ = -t * 0.06;
      animRotX = -t * 0.55;
    } else if (handActionType === 'scoop') {
      animY = -t * 0.05;
      animRotX = t * 0.35;
    } else {
      animY = -t * 0.03;
    }
  }

  handAnchor.position.set(basePosX + swayX + animX, basePosY - swayY + animY, basePosZ + animZ);
  handAnchor.rotation.x = animRotX;
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());

  controls.update(dt);
  animateHand(dt);

  // Mise à jour des appareils (machines à états strictes) & tableau électrique
  fryer.update(dt);
  plancha.update(dt);
  riceCooker.update(dt);
  cheeseBainMarie.update(dt);
  paniniPress.update(dt);
  electrical.update(dt, allAppliances);
  cashRegister.update(dt);
  customer.update(dt);
  particles.update(dt);

  // Mise à jour des boucles audio procédurales
  sound.updateLoops(dt, {
    neonOn: electrical.isNeonsActive(),
    fryerActive: fryer.powered && fryer.switchOn && fryer.temperature > 130,
    fryerFrying: fryer.isActivelyFrying(),
    planchaSizzle: plancha.getActiveCookingCount(),
    paniniSizzle: paniniPress.isSizzling(),
    overloadWarning: electrical.overloadWarning,
  });

  updateRaycastTarget();
  renderer.render(scene, camera);
}

tick();
