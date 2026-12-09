/**
 * cooking.js — Recettes authentiques (Tacos & Crousty), génération de commandes,
 * évaluation diégétique, textures Canvas procédurales et géométries 3D culinaires.
 */
import * as THREE from 'three';

export const COOK_STATE = Object.freeze({
  RAW: 'RAW',
  COOKING: 'COOKING',
  COOKED: 'COOKED',
  BURNT: 'BURNT',
});

export const SAUCES = Object.freeze({
  algerienne: {
    id: 'algerienne',
    name: 'Algérienne',
    short: 'ALGÉRIENNE',
    color: 0xe66d32,
    hex: '#e66d32',
    bottleColor: 0xd95b22,
    labelBg: '#fff3e2',
    labelFg: '#7c2408',
  },
  samourai: {
    id: 'samourai',
    name: 'Samouraï',
    short: 'SAMOURAÏ',
    color: 0xd63227,
    hex: '#d63227',
    bottleColor: 0xc2271d,
    labelBg: '#ffe9e6',
    labelFg: '#820f0b',
  },
  blanche: {
    id: 'blanche',
    name: 'Blanche',
    short: 'BLANCHE',
    color: 0xf4f1e6,
    hex: '#f4f1e6',
    bottleColor: 0xe9e6db,
    labelBg: '#e8f5fa',
    labelFg: '#1d4d63',
  },
  spicy_mayo: {
    id: 'spicy_mayo',
    name: 'Spicy Mayo',
    short: 'SPICY MAYO',
    color: 0xf09c32,
    hex: '#f09c32',
    bottleColor: 0xe08619,
    labelBg: '#fff6d6',
    labelFg: '#7a4400',
  },
});

export const SAUCE_LIST = Object.values(SAUCES);

export const MEATS = Object.freeze({
  poulet: {
    id: 'poulet',
    name: 'Poulet mariné',
    short: 'POULET',
    cookMethod: 'plancha',
    rawColor: 0xe39c7d,
    cookedColor: 0xbf6826,
    burntColor: 0x241a15,
    sliceable: false,
  },
  cordon_bleu: {
    id: 'cordon_bleu',
    name: 'Cordon bleu',
    short: 'CORDON BLEU',
    cookMethod: 'plancha',
    rawColor: 0xdfbe89,
    cookedColor: 0xc47b24,
    burntColor: 0x221813,
    sliceable: true,
  },
  viande_hachee: {
    id: 'viande_hachee',
    name: 'Viande hachée',
    short: 'V. HACHÉE',
    cookMethod: 'plancha',
    rawColor: 0xb54444,
    cookedColor: 0x5c3420,
    burntColor: 0x1d1614,
    sliceable: false,
  },
  tenders: {
    id: 'tenders',
    name: 'Tenders panés',
    short: 'TENDERS',
    cookMethod: 'fryer',
    rawColor: 0xe4c995,
    cookedColor: 0xc97b1e,
    burntColor: 0x251913,
    sliceable: true,
  },
});

export const FRIES_COLORS = Object.freeze({
  raw: 0xf0e4b4,
  cooked: 0xdda126,
  burnt: 0x291e14,
});

// ---------------------------------------------------------------------------
// Génération des commandes authentiques
// ---------------------------------------------------------------------------

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateOrder(orderNumber) {
  // Commande #1 : Tacos M simple ; #2 : Crousty Classic ; ensuite aléatoire équilibré
  let dishType;
  let size;
  if (orderNumber === 1) {
    dishType = 'tacos';
    size = 'M';
    return {
      id: orderNumber,
      dishType,
      size,
      title: 'TACOS M',
      meats: ['poulet'],
      sauces: ['algerienne'],
      needsFries: true,
      needsCheeseSauce: true,
      needsRice: false,
      needsFriedOnions: false,
      price: 8.5,
      printed: false,
    };
  }
  if (orderNumber === 2) {
    dishType = 'crousty';
    size = 'CLASSIC';
    return {
      id: orderNumber,
      dishType,
      size,
      title: 'CROUSTY CLASSIC',
      meats: ['tenders'],
      sauces: ['spicy_mayo'],
      needsFries: false,
      needsCheeseSauce: false,
      needsRice: true,
      needsFriedOnions: true,
      price: 9.5,
      printed: false,
    };
  }

  dishType = Math.random() < 0.56 ? 'tacos' : 'crousty';

  if (dishType === 'tacos') {
    const isLarge = Math.random() < 0.45;
    size = isLarge ? 'L' : 'M';
    const meatPool = ['poulet', 'cordon_bleu', 'viande_hachee', 'tenders'];
    const m1 = pickRandom(meatPool);
    const meats = [m1];
    if (isLarge) {
      const others = meatPool.filter((m) => m !== m1);
      meats.push(pickRandom(others));
    }
    const saucePool = ['algerienne', 'samourai', 'blanche', 'spicy_mayo'];
    const s1 = pickRandom(saucePool);
    const sauces = [s1];
    if (Math.random() < 0.55) {
      const others = saucePool.filter((s) => s !== s1);
      sauces.push(pickRandom(others));
    }
    const extraOnions = Math.random() < 0.3;
    const price = (isLarge ? 10.5 : 8.5) + (extraOnions ? 1.0 : 0);

    return {
      id: orderNumber,
      dishType,
      size,
      title: `TACOS ${size}`,
      meats,
      sauces,
      needsFries: true,
      needsCheeseSauce: true,
      needsRice: false,
      needsFriedOnions: extraOnions,
      price,
      printed: false,
    };
  }

  const isXL = Math.random() < 0.38;
  size = isXL ? 'XL' : 'CLASSIC';
  const croustySauces = ['spicy_mayo', 'algerienne', 'blanche', 'samourai'];
  const s1 = pickRandom(croustySauces);
  const sauces = [s1];
  if (isXL && Math.random() < 0.5) {
    const others = croustySauces.filter((s) => s !== s1);
    sauces.push(pickRandom(others));
  }

  return {
    id: orderNumber,
    dishType: 'crousty',
    size,
    title: isXL ? 'CROUSTY XL' : 'CROUSTY CLASSIC',
    meats: isXL ? ['tenders', 'tenders'] : ['tenders'],
    sauces,
    needsFries: false,
    needsCheeseSauce: false,
    needsRice: true,
    needsFriedOnions: true,
    price: isXL ? 11.5 : 9.5,
    printed: false,
  };
}

// ---------------------------------------------------------------------------
// Évaluation de la fidélité & cuisson du plat servi
// ---------------------------------------------------------------------------

export function evaluateDish(dish, order) {
  if (!dish || !order) {
    return { accuracy: 0, payout: 0, verdict: 'INVALIDE', note: 'Plat vide', isGood: false };
  }

  if (dish.dishType !== order.dishType) {
    return {
      accuracy: 0,
      payout: 0,
      verdict: 'MAUVAIS PLAT !',
      note: `Attendu : ${order.title}`,
      isGood: false,
    };
  }

  let points = 0;
  let maxPoints = 0;
  const issues = [];

  if (order.dishType === 'tacos') {
    // 1. Plié + Grillé
    maxPoints += 15;
    if (dish.folded) points += 15;
    else issues.push('Non plié');

    maxPoints += 20;
    if (dish.toastState === COOK_STATE.COOKED) {
      points += 20;
    } else if (dish.toastState === COOK_STATE.BURNT) {
      points += 0;
      issues.push('Tacos brûlé !');
    } else {
      points += 3;
      issues.push('Non grillé');
    }

    // 2. Frites
    maxPoints += 15;
    if (dish.friesState) {
      if (dish.friesState === COOK_STATE.COOKED) points += 15;
      else if (dish.friesState === COOK_STATE.BURNT) {
        points += 2;
        issues.push('Frites brûlées');
      } else {
        points += 5;
        issues.push('Frites crues');
      }
    } else {
      issues.push('Sans frites');
    }

    // 3. Sauce fromagère
    maxPoints += 15;
    if (dish.hasCheeseSauce) points += 15;
    else issues.push('Sans fromagère');

    // 4. Viandes
    const perMeat = 20 / Math.max(1, order.meats.length);
    maxPoints += 20;
    const usedIndices = new Set();
    for (const reqMeat of order.meats) {
      const idx = dish.meats.findIndex(
        (m, i) => !usedIndices.has(i) && m.meatId === reqMeat
      );
      if (idx === -1) {
        issues.push(`Manque ${MEATS[reqMeat].short}`);
      } else {
        usedIndices.add(idx);
        const item = dish.meats[idx];
        if (item.cookState === COOK_STATE.COOKED) {
          points += perMeat;
        } else if (item.cookState === COOK_STATE.BURNT) {
          points += perMeat * 0.15;
          issues.push(`${MEATS[reqMeat].short} brûlé`);
        } else {
          points += perMeat * 0.25;
          issues.push(`${MEATS[reqMeat].short} cru`);
        }
      }
    }

    // 5. Sauces
    const perSauce = 15 / Math.max(1, order.sauces.length);
    maxPoints += 15;
    for (const reqSauce of order.sauces) {
      if (dish.sauces.includes(reqSauce)) points += perSauce;
      else issues.push(`Manque ${SAUCES[reqSauce].short}`);
    }

    // 6. Supplément oignons frits
    if (order.needsFriedOnions) {
      maxPoints += 8;
      if (dish.hasFriedOnions) points += 8;
      else issues.push('Sans oignons');
    }
  } else {
    // Recette CROUSTY
    // 1. Riz chaud
    maxPoints += 20;
    if (dish.hasRice) points += 20;
    else issues.push('Sans riz');

    // 2. Tenders frits & découpés
    const reqCount = order.meats.length;
    const perTender = 45 / reqCount;
    maxPoints += 45;
    const matchingTenders = dish.meats.filter((m) => m.meatId === 'tenders');
    for (let i = 0; i < reqCount; i++) {
      const t = matchingTenders[i];
      if (!t) {
        issues.push(i === 0 ? 'Sans tenders' : 'Manque 2e tender');
      } else {
        let sub = 0;
        if (t.cookState === COOK_STATE.COOKED) sub += 0.6;
        else if (t.cookState === COOK_STATE.BURNT) {
          sub += 0.1;
          issues.push('Tenders brûlés');
        } else {
          sub += 0.15;
          issues.push('Tenders crus');
        }
        if (t.sliced) sub += 0.4;
        else issues.push('Tenders non tranchés');
        points += perTender * sub;
      }
    }

    // 3. Sauces
    const perSauce = 20 / Math.max(1, order.sauces.length);
    maxPoints += 20;
    for (const reqSauce of order.sauces) {
      if (dish.sauces.includes(reqSauce)) points += perSauce;
      else issues.push(`Manque ${SAUCES[reqSauce].short}`);
    }

    // 4. Oignons frits
    maxPoints += 15;
    if (dish.hasFriedOnions) points += 15;
    else issues.push('Sans oignons frits');
  }

  const accuracy = Math.max(0, Math.min(100, Math.round((points / maxPoints) * 100)));
  let payout = 0;
  let verdict = 'REFUSÉ !';
  let isGood = false;

  if (accuracy >= 96) {
    payout = order.price + 1.0; // Pourboire chef parfait
    verdict = 'PARFAIT ! (+1€)';
    isGood = true;
  } else if (accuracy >= 80) {
    payout = order.price;
    verdict = 'TRÈS BIEN !';
    isGood = true;
  } else if (accuracy >= 55) {
    payout = Math.round(order.price * (accuracy / 100) * 2) / 2;
    verdict = 'MOYEN...';
    isGood = true;
  } else {
    payout = 0;
    verdict = 'RATÉ ! 0 €';
    isGood = false;
  }

  return {
    accuracy,
    payout,
    verdict,
    note: issues.length ? issues.slice(0, 2).join(' · ') : 'Cuisson & recette au top !',
    isGood,
  };
}

// ---------------------------------------------------------------------------
// Textures Canvas procédurales (légères, nettes, sans assets externes)
// ---------------------------------------------------------------------------

export function createSurfaceTexture(type) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (type === 'subway') {
    canvas.width = 256;
    canvas.height = 256;
    ctx.fillStyle = '#ddd7ce';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 4;
    const h = 256 / rows;
    const w = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * w + offset;
        const y = r * h;
        const shade = 242 + ((r * 7 + c * 13) % 9) - 4;
        ctx.fillStyle = `rgb(${shade}, ${shade - 3}, ${shade - 8})`;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + 2, y + 2, w - 4, 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  if (type === 'floor') {
    canvas.width = 256;
    canvas.height = 256;
    const size = 64;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const dark = (x + y) % 2 === 0;
        ctx.fillStyle = dark ? '#383a3f' : '#cfc9bc';
        ctx.fillRect(x * size, y * size, size, size);
        ctx.strokeStyle = '#26272b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * size, y * size, size, size);
        // Léger grain antidérapant
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        for (let d = 0; d < 10; d++) {
          ctx.fillRect(
            x * size + ((d * 19 + x * 7) % 54) + 5,
            y * size + ((d * 29 + y * 11) % 54) + 5,
            3,
            3
          );
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  if (type === 'steel') {
    canvas.width = 256;
    canvas.height = 128;
    const grad = ctx.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, '#c4cacf');
    grad.addColorStop(0.5, '#d8dde2');
    grad.addColorStop(1, '#aeb5bc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(40,48,56,0.07)';
      ctx.fillRect(0, (i * 17) % 128, 256, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // wood (planche à découper / comptoir chaud)
  canvas.width = 256;
  canvas.height = 128;
  ctx.fillStyle = '#b9834c';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 52, 22, 0.22)' : 'rgba(235, 194, 138, 0.16)';
    ctx.fillRect(0, i * 3, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLabelTexture(title, bg = '#1e2024', fg = '#f8f5ef', subtext = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(title, 128, subtext ? 36 : 48);

  if (subtext) {
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtext, 128, 69);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSauceBottleTexture(sauce) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = sauce.labelBg;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = sauce.hex;
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillRect(0, 106, 256, 22);

  ctx.fillStyle = sauce.labelFg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(sauce.short, 128, 56);
  ctx.font = '700 15px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('SAUCE SNACK', 128, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMenuBoardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Ardoise sombre premium fast-food français
  ctx.fillStyle = '#171514';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = '#f4a226';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 484);

  // En-tête
  ctx.fillStyle = '#ff5722';
  ctx.fillRect(28, 28, 968, 92);
  ctx.fillStyle = '#fff9ee';
  ctx.font = '900 56px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TACOS & CROUSTY', 512, 76);

  // Colonne gauche : FRENCH TACOS
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffbe3b';
  ctx.font = '900 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('FRENCH TACOS', 56, 168);

  ctx.fillStyle = '#f5efe6';
  ctx.font = '700 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('TACOS M (1 Viande) ............ 8,50 €', 56, 218);
  ctx.fillText('TACOS L (2 Viandes) .......... 10,50 €', 56, 260);
  ctx.fillStyle = '#c8bfb2';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('• Frites + Sauce Fromagère Maison', 56, 304);
  ctx.fillText('• Poulet, Cordon Bleu, Hachée, Tenders', 56, 336);
  ctx.fillText('• Supplément Oignons Frits .... +1,00 €', 56, 368);

  // Séparateur
  ctx.strokeStyle = 'rgba(244,162,38,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(520, 145);
  ctx.lineTo(520, 465);
  ctx.stroke();

  // Colonne droite : CROUSTY BOWL
  ctx.fillStyle = '#ffbe3b';
  ctx.font = '900 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('CROUSTY BOX', 556, 168);

  ctx.fillStyle = '#f5efe6';
  ctx.font = '700 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('CROUSTY CLASSIC .............. 9,50 €', 556, 218);
  ctx.fillText('CROUSTY XL (Double) ......... 11,50 €', 556, 260);
  ctx.fillStyle = '#c8bfb2';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('• Riz chaud parfumé', 556, 304);
  ctx.fillText('• Tenders croustillants tranchés', 556, 336);
  ctx.fillText('• Sauce au choix + Oignons frits', 556, 368);

  // Pied de carte : Sauces
  ctx.fillStyle = '#25211e';
  ctx.fillRect(48, 412, 928, 60);
  ctx.fillStyle = '#ffbe3b';
  ctx.textAlign = 'center';
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('SAUCES : ALGÉRIENNE  ·  SAMOURAÏ  ·  BLANCHE  ·  SPICY MAYO', 512, 444);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMemoPosterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f7f3e8';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#2b2d30';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 368);

  ctx.fillStyle = '#d9481e';
  ctx.fillRect(16, 16, 480, 56);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('MÉMO CUISINE — RECETTES', 256, 52);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1d1e20';
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('1. TACOS :', 30, 108);
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Galette -> Sauce(s) -> Frites -> Viande cuite', 30, 136);
  ctx.fillText('-> Sauce Fromagère -> Tap pour PLIER', 30, 160);
  ctx.fillText('-> Presse Panini (attendre DING !)', 30, 184);

  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('2. CROUSTY :', 30, 226);
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Barquette -> Louche Riz -> Tenders frits', 30, 254);
  ctx.fillText('TRANCHÉS (planche+couteau) -> Sauce + Oignons', 30, 278);

  ctx.fillStyle = '#a81c14';
  ctx.fillRect(24, 304, 464, 54);
  ctx.fillStyle = '#fff5d6';
  ctx.textAlign = 'center';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('⚠ TABLEAU 32A : Friteuse + Plancha MAX + Presse', 256, 326);
  ctx.fillText('en même temps = DISJONCTEUR SAUTE !', 256, 348);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTicketTexture(order, stamped = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // Papier thermique légèrement crème
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(0, 0, 256, 384);

  // Bord dentelé haut/bas
  ctx.fillStyle = '#e4dfd2';
  for (let x = 0; x < 256; x += 12) {
    ctx.fillRect(x, 0, 6, 4);
    ctx.fillRect(x, 380, 6, 4);
  }

  ctx.fillStyle = '#181818';
  ctx.textAlign = 'center';
  ctx.font = '900 20px monospace';
  ctx.fillText('TACOS & CROUSTY', 128, 32);
  ctx.font = '700 15px monospace';
  ctx.fillText(`COMMANDE #${String(order.id).padStart(2, '0')}`, 128, 56);
  ctx.fillText('----------------------', 128, 76);

  ctx.textAlign = 'left';
  ctx.font = '900 22px monospace';
  ctx.fillText(`1x ${order.title}`, 16, 108);

  let y = 142;
  ctx.font = '700 16px monospace';

  if (order.dishType === 'tacos') {
    ctx.fillText('VIANDES :', 16, y);
    y += 22;
    for (const m of order.meats) {
      ctx.fillText(` * ${MEATS[m].name}`, 16, y);
      y += 22;
    }
    ctx.fillText(' + Frites + Fromag.', 16, y);
    y += 28;
  } else {
    ctx.fillText('BASE :', 16, y);
    y += 22;
    ctx.fillText(' * Riz chaud', 16, y);
    y += 22;
    ctx.fillText(` * ${order.meats.length}x Tenders tranch.`, 16, y);
    y += 28;
  }

  ctx.fillText('SAUCES :', 16, y);
  y += 22;
  for (const s of order.sauces) {
    ctx.fillText(` * ${SAUCES[s].name}`, 16, y);
    y += 22;
  }

  if (order.needsFriedOnions) {
    y += 4;
    ctx.fillText(' + Oignons frits', 16, y);
    y += 24;
  }

  ctx.textAlign = 'center';
  ctx.fillText('----------------------', 128, 336);
  ctx.font = '900 22px monospace';
  ctx.fillText(`TOTAL : ${order.price.toFixed(2)} €`, 128, 364);

  if (stamped) {
    ctx.save();
    ctx.translate(128, 210);
    ctx.rotate(-0.24);
    ctx.strokeStyle = '#1b8a4b';
    ctx.lineWidth = 6;
    ctx.strokeRect(-78, -28, 156, 56);
    ctx.fillStyle = 'rgba(27, 138, 75, 0.15)';
    ctx.fillRect(-78, -28, 156, 56);
    ctx.fillStyle = '#1b8a4b';
    ctx.font = '900 30px -apple-system, sans-serif';
    ctx.fillText('SERVI ✓', 0, 10);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _grillTexCache = new Map();
export function getTacosWrapTexture(stage) {
  // stage: 'raw' | 'toasted' | 'burnt'
  if (_grillTexCache.has(stage)) return _grillTexCache.get(stage);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (stage === 'raw') {
    ctx.fillStyle = '#ebd9b5';
    ctx.fillRect(0, 0, 256, 256);
    // Légers petits points de cuisson de galette
    ctx.fillStyle = 'rgba(176, 132, 74, 0.28)';
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      ctx.arc((i * 53) % 240 + 8, (i * 89) % 240 + 8, 4 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stage === 'toasted') {
    ctx.fillStyle = '#d4a359';
    ctx.fillRect(0, 0, 256, 256);
    // Marques de grill panini bien nettes
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.35);
    ctx.fillStyle = 'rgba(78, 38, 14, 0.78)';
    for (let y = -160; y <= 160; y += 34) {
      ctx.fillRect(-190, y, 380, 11);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = '#291e17';
    ctx.fillRect(0, 0, 256, 256);
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.35);
    ctx.fillStyle = 'rgba(10, 8, 7, 0.9)';
    for (let y = -160; y <= 160; y += 34) {
      ctx.fillRect(-190, y, 380, 14);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  _grillTexCache.set(stage, tex);
  return tex;
}

const _billTexCache = new Map();
export function getBanknoteTexture(denom) {
  if (_billTexCache.has(denom)) return _billTexCache.get(denom);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const styles = {
    5: { bg: '#b8c4c8', accent: '#6d828a' },
    10: { bg: '#e3a59d', accent: '#b85046' },
    20: { bg: '#9dc2e6', accent: '#3d74b0' },
  };
  const st = styles[denom] || styles[10];
  ctx.fillStyle = st.bg;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = st.accent;
  ctx.fillRect(0, 0, 24, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 120, 56);

  ctx.fillStyle = '#1b1d20';
  ctx.font = '900 24px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${denom} €`, 76, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  _billTexCache.set(denom, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Constructeurs 3D d'aliments & plats
// ---------------------------------------------------------------------------

const _tmpColor = new THREE.Color();

export function createFoodItem(kind, opts = {}) {
  const group = new THREE.Group();
  const cookMaterials = [];
  const item = {
    itemType: 'food',
    kind, // 'fries' | 'tenders' | 'poulet' | 'cordon_bleu' | 'viande_hachee'
    cookProgress: opts.cookProgress ?? 0,
    cookState: opts.cookState ?? COOK_STATE.RAW,
    sliced: Boolean(opts.sliced),
    group,
    cookMaterials,
  };

  rebuildFoodGeometry(item);
  updateFoodCookVisual(item);
  return item;
}

export function rebuildFoodGeometry(item) {
  while (item.group.children.length > 0) {
    item.group.remove(item.group.children[0]);
  }
  item.cookMaterials.length = 0;

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });
  item.cookMaterials.push(baseMat);

  if (item.kind === 'fries') {
    const stickGeo = new THREE.BoxGeometry(0.013, 0.013, 0.082);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(stickGeo, baseMat);
      const a = (i / 14) * Math.PI * 2;
      const r = (i % 3) * 0.014;
      m.position.set(
        Math.cos(a) * r,
        0.012 + (i % 4) * 0.008,
        Math.sin(a) * r
      );
      m.rotation.set(
        ((i * 19) % 10 - 5) * 0.06,
        a + (i % 5) * 0.25,
        ((i * 13) % 10 - 5) * 0.06
      );
      item.group.add(m);
    }
  } else if (item.kind === 'tenders') {
    if (!item.sliced) {
      // 2 gros tenders panés croustillants
      const geo = new THREE.CapsuleGeometry(0.022, 0.075, 4, 7);
      for (let i = 0; i < 2; i++) {
        const piece = new THREE.Mesh(geo, baseMat);
        piece.rotation.set(Math.PI / 2, (i === 0 ? 0.22 : -0.18), 0.1);
        piece.position.set(i === 0 ? -0.026 : 0.026, 0.022, i === 0 ? -0.005 : 0.008);
        piece.scale.set(1.15, 1.0, 0.72);
        item.group.add(piece);
      }
    } else {
      // Tenders tranchés en 6 morceaux laissant voir le blanc de poulet juteux
      const meatMat = new THREE.MeshStandardMaterial({ color: 0xf7eee0, roughness: 0.65 });
      const crustGeo = new THREE.BoxGeometry(0.044, 0.024, 0.019);
      const innerGeo = new THREE.BoxGeometry(0.036, 0.018, 0.021);
      for (let i = 0; i < 6; i++) {
        const slice = new THREE.Group();
        slice.add(new THREE.Mesh(crustGeo, baseMat));
        slice.add(new THREE.Mesh(innerGeo, meatMat));
        slice.position.set(-0.055 + i * 0.022, 0.014, (i % 2 === 0 ? -0.008 : 0.008));
        slice.rotation.y = 0.28 + (i % 3) * 0.06;
        item.group.add(slice);
      }
    }
  } else if (item.kind === 'cordon_bleu') {
    if (!item.sliced) {
      const geo = new THREE.CylinderGeometry(0.062, 0.064, 0.026, 14);
      const mesh = new THREE.Mesh(geo, baseMat);
      mesh.scale.set(1.22, 1, 0.82);
      mesh.position.y = 0.014;
      item.group.add(mesh);
    } else {
      const hamMat = new THREE.MeshStandardMaterial({ color: 0xe68b96, roughness: 0.6 });
      const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xf7cf4c, roughness: 0.45 });
      const crustGeo = new THREE.BoxGeometry(0.095, 0.024, 0.021);
      const hamGeo = new THREE.BoxGeometry(0.08, 0.006, 0.023);
      const cheeseGeo = new THREE.BoxGeometry(0.075, 0.006, 0.023);
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Group();
        s.add(new THREE.Mesh(crustGeo, baseMat));
        const ham = new THREE.Mesh(hamGeo, hamMat);
        ham.position.y = -0.002;
        const cheese = new THREE.Mesh(cheeseGeo, cheeseMat);
        cheese.position.y = 0.004;
        s.add(ham, cheese);
        s.position.set(0, 0.014, -0.042 + i * 0.028);
        s.rotation.y = 0.14;
        item.group.add(s);
      }
    }
  } else if (item.kind === 'poulet') {
    const chunkGeo = new THREE.DodecahedronGeometry(0.022, 0);
    const offsets = [
      [-0.032, 0.018, -0.018],
      [0.012, 0.02, -0.022],
      [0.036, 0.017, 0.01],
      [-0.014, 0.021, 0.024],
      [0.002, 0.028, 0.002],
      [-0.036, 0.016, 0.016],
    ];
    offsets.forEach(([x, y, z], idx) => {
      const c = new THREE.Mesh(chunkGeo, baseMat);
      c.position.set(x, y, z);
      c.scale.set(1.15, 0.72, 0.95);
      c.rotation.set(idx * 0.6, idx * 1.1, idx * 0.4);
      item.group.add(c);
    });
  } else if (item.kind === 'viande_hachee') {
    const pattyGeo = new THREE.CylinderGeometry(0.056, 0.058, 0.02, 12);
    const patty = new THREE.Mesh(pattyGeo, baseMat);
    patty.position.y = 0.012;
    item.group.add(patty);
    // Miettes de viande texturées
    const crumbGeo = new THREE.DodecahedronGeometry(0.014, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const crumb = new THREE.Mesh(crumbGeo, baseMat);
      crumb.position.set(Math.cos(a) * 0.032, 0.022, Math.sin(a) * 0.032);
      item.group.add(crumb);
    }
  }
}

export function updateFoodCookVisual(item, isActivelyCooking = false) {
  let rawHex, cookedHex, burntHex;
  if (item.kind === 'fries') {
    rawHex = FRIES_COLORS.raw;
    cookedHex = FRIES_COLORS.cooked;
    burntHex = FRIES_COLORS.burnt;
  } else {
    const def = MEATS[item.kind];
    rawHex = def.rawColor;
    cookedHex = def.cookedColor;
    burntHex = def.burntColor;
  }

  const p = item.cookProgress;
  if (p >= 1.38) {
    item.cookState = COOK_STATE.BURNT;
  } else if (p >= 0.75) {
    item.cookState = COOK_STATE.COOKED;
  } else if (isActivelyCooking && p > 0.02) {
    item.cookState = COOK_STATE.COOKING;
  } else {
    item.cookState = COOK_STATE.RAW;
  }

  const cRaw = new THREE.Color(rawHex);
  const cCooked = new THREE.Color(cookedHex);
  const cBurnt = new THREE.Color(burntHex);

  if (p <= 1.0) {
    _tmpColor.copy(cRaw).lerp(cCooked, Math.min(1, Math.max(0, p)));
  } else {
    const t = Math.min(1, (p - 1.0) / 0.55);
    _tmpColor.copy(cCooked).lerp(cBurnt, t);
  }

  for (const mat of item.cookMaterials) {
    mat.color.copy(_tmpColor);
  }
}

// ---------------------------------------------------------------------------
// Assemblage 3D : TACOS & CROUSTY
// ---------------------------------------------------------------------------

export function createDishAssembly(dishType) {
  const group = new THREE.Group();
  const dish = {
    itemType: 'dish',
    dishType, // 'tacos' | 'crousty'
    folded: false,
    toastProgress: 0,
    toastState: COOK_STATE.RAW,
    friesState: null,
    hasCheeseSauce: false,
    hasRice: false,
    hasFriedOnions: false,
    sauces: [],
    meats: [], // [{ meatId, cookState, sliced }]
    group,
  };

  updateDishVisual(dish);
  return dish;
}

export function updateDishVisual(dish) {
  while (dish.group.children.length > 0) {
    dish.group.remove(dish.group.children[0]);
  }

  if (dish.dishType === 'tacos') {
    if (!dish.folded) {
      // Galette de blé plate ouverte
      const tortillaMat = new THREE.MeshStandardMaterial({
        map: getTacosWrapTexture('raw'),
        roughness: 0.85,
      });
      const tortilla = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.155, 0.005, 24),
        tortillaMat
      );
      tortilla.position.y = 0.003;
      dish.group.add(tortilla);

      // Rubans de sauces
      dish.sauces.forEach((sauceId, idx) => {
        const sDef = SAUCES[sauceId];
        if (!sDef) return;
        const sMat = new THREE.MeshStandardMaterial({ color: sDef.color, roughness: 0.35 });
        for (let k = 0; k < 4; k++) {
          const drop = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.055, 3, 6), sMat);
          drop.rotation.z = Math.PI / 2;
          drop.rotation.y = (k % 2 ? 0.35 : -0.35);
          drop.position.set(
            (idx === 0 ? -0.025 : 0.025),
            0.008,
            -0.045 + k * 0.03
          );
          dish.group.add(drop);
        }
      });

      // Frites ajoutées
      if (dish.friesState) {
        const friesColor =
          dish.friesState === COOK_STATE.COOKED
            ? FRIES_COLORS.cooked
            : dish.friesState === COOK_STATE.BURNT
              ? FRIES_COLORS.burnt
              : FRIES_COLORS.raw;
        const fMat = new THREE.MeshStandardMaterial({ color: friesColor, roughness: 0.72 });
        const stickGeo = new THREE.BoxGeometry(0.011, 0.011, 0.072);
        for (let i = 0; i < 10; i++) {
          const m = new THREE.Mesh(stickGeo, fMat);
          m.position.set(-0.04 + (i % 5) * 0.02, 0.016 + Math.floor(i / 5) * 0.01, -0.01 + (i % 3) * 0.012);
          m.rotation.y = ((i % 4) - 1.5) * 0.22;
          dish.group.add(m);
        }
      }

      // Viandes ajoutées
      dish.meats.forEach((mObj, idx) => {
        const def = MEATS[mObj.meatId];
        const col =
          mObj.cookState === COOK_STATE.COOKED
            ? def.cookedColor
            : mObj.cookState === COOK_STATE.BURNT
              ? def.burntColor
              : def.rawColor;
        const mMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
        const offsetX = dish.meats.length > 1 ? (idx === 0 ? -0.036 : 0.036) : 0;
        for (let c = 0; c < 4; c++) {
          const piece = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.028), mMat);
          piece.position.set(offsetX + (c % 2 ? 0.016 : -0.016), 0.032, -0.025 + Math.floor(c / 2) * 0.038);
          piece.rotation.y = c * 0.5;
          dish.group.add(piece);
        }
      });

      // Sauce fromagère onctueuse nappée dessus
      if (dish.hasCheeseSauce) {
        const cheeseMat = new THREE.MeshStandardMaterial({
          color: 0xf8e5a4,
          roughness: 0.25,
          metalness: 0.04,
        });
        const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.01, 14), cheeseMat);
        puddle.scale.set(1.1, 1, 0.85);
        puddle.position.set(0, 0.042, 0);
        dish.group.add(puddle);
      }

      // Oignons frits
      if (dish.hasFriedOnions) {
        const oMat = new THREE.MeshStandardMaterial({ color: 0xa6611c, roughness: 0.85 });
        const bitGeo = new THREE.BoxGeometry(0.01, 0.006, 0.014);
        for (let i = 0; i < 12; i++) {
          const bit = new THREE.Mesh(bitGeo, oMat);
          const a = (i / 12) * Math.PI * 2;
          bit.position.set(Math.cos(a) * 0.042, 0.049, Math.sin(a) * 0.035);
          bit.rotation.y = a;
          dish.group.add(bit);
        }
      }
    } else {
      // French Tacos plié rectangulaire authentique (avec ou sans marques de grill)
      const stage =
        dish.toastState === COOK_STATE.BURNT
          ? 'burnt'
          : dish.toastState === COOK_STATE.COOKED
            ? 'toasted'
            : 'raw';
      const wrapMat = new THREE.MeshStandardMaterial({
        map: getTacosWrapTexture(stage),
        roughness: stage === 'toasted' ? 0.68 : 0.84,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.046, 0.125), wrapMat);
      body.position.y = 0.024;
      dish.group.add(body);

      // Plis latéraux subtils
      const foldGeo = new THREE.BoxGeometry(0.184, 0.012, 0.052);
      const fold1 = new THREE.Mesh(foldGeo, wrapMat);
      fold1.position.set(0, 0.046, -0.022);
      fold1.rotation.x = 0.06;
      const fold2 = new THREE.Mesh(foldGeo, wrapMat);
      fold2.position.set(0, 0.045, 0.024);
      fold2.rotation.x = -0.06;
      dish.group.add(fold1, fold2);
    }
    return;
  }

  // CROUSTY — Barquette carton kraft ouverte
  const kraftMat = new THREE.MeshStandardMaterial({ color: 0xc89b68, roughness: 0.88 });
  const kraftInner = new THREE.MeshStandardMaterial({ color: 0xd9b384, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.01, 0.13), kraftMat);
  base.position.y = 0.005;
  dish.group.add(base);

  const wallFront = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.062, 0.008), kraftMat);
  wallFront.position.set(0, 0.034, 0.064);
  wallFront.rotation.x = 0.1;
  const wallBack = wallFront.clone();
  wallBack.position.set(0, 0.034, -0.064);
  wallBack.rotation.x = -0.1;
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.062, 0.132), kraftInner);
  wallLeft.position.set(-0.086, 0.034, 0);
  wallLeft.rotation.z = -0.1;
  const wallRight = wallLeft.clone();
  wallRight.position.set(0.086, 0.034, 0);
  wallRight.rotation.z = 0.1;
  dish.group.add(wallFront, wallBack, wallLeft, wallRight);

  // Petit bandeau "CROUSTY" sur l'avant de la barquette
  const badgeMat = new THREE.MeshStandardMaterial({
    map: createLabelTexture('CROUSTY', '#d9481e', '#fff6e3'),
    roughness: 0.7,
  });
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.034), badgeMat);
  badge.position.set(0, 0.035, 0.07);
  badge.rotation.x = 0.1;
  dish.group.add(badge);

  // Riz chaud
  if (dish.hasRice) {
    const riceMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ec, roughness: 0.82 });
    const riceBed = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.112), riceMat);
    riceBed.position.y = 0.025;
    dish.group.add(riceBed);
    // Relief grains de riz
    const puffGeo = new THREE.SphereGeometry(0.024, 8, 6);
    for (let i = 0; i < 7; i++) {
      const puff = new THREE.Mesh(puffGeo, riceMat);
      puff.scale.set(1.2, 0.55, 1.1);
      puff.position.set(-0.05 + (i % 4) * 0.033, 0.04, i < 4 ? -0.022 : 0.022);
      dish.group.add(puff);
    }
  }

  // Tenders (tranchés ou entiers)
  const meatTopY = dish.hasRice ? 0.052 : 0.024;
  dish.meats.forEach((mObj, mIdx) => {
    const def = MEATS[mObj.meatId] || MEATS.tenders;
    const col =
      mObj.cookState === COOK_STATE.COOKED
        ? def.cookedColor
        : mObj.cookState === COOK_STATE.BURNT
          ? def.burntColor
          : def.rawColor;
    const crustMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7eee0, roughness: 0.65 });
    const zRow = dish.meats.length > 1 ? (mIdx === 0 ? -0.022 : 0.024) : 0;

    if (mObj.sliced) {
      const cGeo = new THREE.BoxGeometry(0.024, 0.02, 0.036);
      const iGeo = new THREE.BoxGeometry(0.026, 0.014, 0.028);
      for (let i = 0; i < 5; i++) {
        const sl = new THREE.Group();
        sl.add(new THREE.Mesh(cGeo, crustMat));
        sl.add(new THREE.Mesh(iGeo, whiteMat));
        sl.position.set(-0.052 + i * 0.026, meatTopY, zRow);
        sl.rotation.y = 0.25;
        dish.group.add(sl);
      }
    } else {
      const whole = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.08, 4, 7), crustMat);
      whole.rotation.z = Math.PI / 2;
      whole.position.set(0, meatTopY + 0.005, zRow);
      dish.group.add(whole);
    }
  });

  // Sauces en zigzag
  dish.sauces.forEach((sauceId, idx) => {
    const sDef = SAUCES[sauceId];
    if (!sDef) return;
    const sMat = new THREE.MeshStandardMaterial({ color: sDef.color, roughness: 0.3 });
    for (let k = 0; k < 5; k++) {
      const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.05, 3, 5), sMat);
      strip.rotation.x = Math.PI / 2;
      strip.rotation.z = (k % 2 ? 0.45 : -0.45);
      strip.position.set(-0.052 + k * 0.026, meatTopY + 0.014 + idx * 0.004, (idx === 0 ? -0.006 : 0.01));
      dish.group.add(strip);
    }
  });

  // Oignons frits croustillants
  if (dish.hasFriedOnions) {
    const oMat = new THREE.MeshStandardMaterial({ color: 0xa15a18, roughness: 0.88 });
    const bitGeo = new THREE.BoxGeometry(0.011, 0.007, 0.016);
    for (let i = 0; i < 16; i++) {
      const bit = new THREE.Mesh(bitGeo, oMat);
      bit.position.set(
        -0.056 + (i % 5) * 0.028 + ((i * 7) % 5) * 0.002,
        meatTopY + 0.021,
        -0.032 + Math.floor(i / 5) * 0.022
      );
      bit.rotation.set(0.2, i * 0.9, 0.1);
      dish.group.add(bit);
    }
  }
}

export function createTicketMesh(order) {
  const tex = createTicketTexture(order, false);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.165), mat);
  mesh.userData.ticketOrder = order;
  mesh.userData.ticketMat = mat;
  return mesh;
}

export function stampTicketServed(ticketMesh) {
  if (!ticketMesh || !ticketMesh.userData.ticketOrder) return;
  const oldMap = ticketMesh.userData.ticketMat.map;
  ticketMesh.userData.ticketMat.map = createTicketTexture(ticketMesh.userData.ticketOrder, true);
  ticketMesh.userData.ticketMat.needsUpdate = true;
  if (oldMap) oldMap.dispose();
}

export function createBanknoteMesh(denom) {
  const mat = new THREE.MeshStandardMaterial({
    map: getBanknoteTexture(denom),
    roughness: 0.82,
  });
  return new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.0025, 0.046), mat);
}

export function createCoinMesh(isGold = true) {
  const mat = new THREE.MeshStandardMaterial({
    color: isGold ? 0xe5be4a : 0xcbd1d6,
    metalness: 0.72,
    roughness: 0.28,
  });
  return new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.003, 12), mat);
}
