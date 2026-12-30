function parseHexColor(hex) {
  const clean = String(hex || '#00FF00').replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
  }
  const value = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(value)) {
    return { r: 0, g: 255, b: 0 };
  }
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255
  };
}

export class SpriteProcessor {
  constructor() {
    this.cache = new Map();
    this.demoCache = new Map();
  }

  async loadAndClean(url, options = {}) {
    if (!url) return null;

    const chromaKey = options.chromaKey || '#00FF00';
    const tolerance = Number(options.chromaTolerance ?? options.tolerance ?? 70);
    const feather = Number(options.chromaFeather ?? options.feather ?? 22);
    const despill = options.despill !== false;

    const cacheKey = `${url}|${chromaKey}|${tolerance}|${feather}|${despill}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    try {
      const img = await this.#loadImage(url);
      const offscreen = document.createElement('canvas');
      offscreen.width = img.naturalWidth || img.width;
      offscreen.height = img.naturalHeight || img.height;

      const ctx = offscreen.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);

      const processed = this.processChromaCanvas(offscreen, {
        chromaKey,
        tolerance,
        feather,
        despill
      });
      this.cache.set(cacheKey, processed);
      return processed;
    } catch (err) {
      console.warn(`[SpriteProcessor] No se pudo procesar la hoja de sprites "${url}":`, err);
      return null;
    }
  }

  processChromaCanvas(sourceCanvas, options = {}) {
    const chromaKey = options.chromaKey || '#00FF00';
    const tolerance = Number(options.chromaTolerance ?? options.tolerance ?? 70);
    const feather = Number(options.chromaFeather ?? options.feather ?? 22);
    const despill = options.despill !== false;

    const keyRgb = parseHexColor(chromaKey);
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;

    const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

    const imageData = srcCtx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // Si la hoja ya viene como PNG con canal alfa transparente en el fondo/esquinas,
    // respetarla intacta sin re-aplicar heurísticas de croma ni despill destructivo.
    const borderSamples = [
      0,
      Math.max(0, width - 1),
      Math.max(0, (height - 1) * width),
      Math.max(0, height * width - 1),
      Math.floor(width * 0.5),
      Math.max(0, (height - 1) * width + Math.floor(width * 0.5)),
      Math.floor(height * 0.5) * width,
      Math.floor(height * 0.5) * width + Math.max(0, width - 1)
    ];
    let transparentBorderHits = 0;
    for (const pxIdx of borderSamples) {
      if (data[pxIdx * 4 + 3] === 0) {
        transparentBorderHits += 1;
      }
    }
    if (transparentBorderHits >= 4) {
      outCtx.putImageData(imageData, 0, 0);
      return {
        canvas: outCanvas,
        width,
        height,
        removedPixels: 0
      };
    }

    let removedPixels = 0;
    const isGreenChroma = keyRgb.g > keyRgb.r + 60 && keyRgb.g > keyRgb.b + 60;
    const featherMax = tolerance + Math.max(1, feather);

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const dr = r - keyRgb.r;
      const dg = g - keyRgb.g;
      const db = b - keyRgb.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      // Evita borrar blancos/grises claros o rayos cian cuando la clave es verde puro
      const greenDominant = !isGreenChroma || (g > r + 24 && g > b + 24);
      // Limpia sombras verde oscuro y bordes negros comprimidos en .jpg sobre croma #00FF00
      const darkGreenShadow =
        isGreenChroma && g > 54 && r < 40 && b < 36 && g > r * 2.3 && g > b * 2.6;
      const jpegBlackGreenFringe =
        isGreenChroma && g > 24 && r < 30 && b < 28 && g > r * 2.0 && g > b * 2.2;

      if ((dist <= tolerance && greenDominant) || darkGreenShadow) {
        data[i + 3] = 0;
        removedPixels += 1;
      } else if (jpegBlackGreenFringe) {
        const maxRB = Math.max(r, b);
        const greenExcess = g - maxRB;
        data[i + 1] = maxRB;
        data[i + 3] = Math.round(a * Math.max(0, 1 - greenExcess / 42));
      } else if (dist <= featherMax && greenDominant) {
        const rawFactor = Math.max(0, Math.min(1, (dist - tolerance) / (featherMax - tolerance)));
        const factor = rawFactor * rawFactor;
        data[i + 3] = Math.round(a * factor);
        if (despill && isGreenChroma) {
          const avgRB = Math.round((r + b) * 0.5);
          const minRB = Math.min(r, b);
          const neutralMix = (1 - rawFactor) * 0.4;
          const rOut = Math.round(r + (avgRB - r) * neutralMix);
          const bOut = Math.round(b + (avgRB - b) * neutralMix);
          data[i] = rOut;
          data[i + 1] = Math.max(minRB, Math.min(g, avgRB));
          data[i + 2] = bOut;
        } else if (despill) {
          data[i + 1] = Math.min(g, Math.max(r, b));
        }
      } else if (despill && isGreenChroma) {
        const maxRB = Math.max(r, b);
        const greenExcess = g - maxRB;
        if (greenExcess > 0) {
          const avgRB = Math.round((r + b) * 0.5);
          const minRB = Math.min(r, b);
          // Neutralizar verde hacia el promedio R/B sin bajar de min(r, b) para evitar halos magenta
          data[i + 1] = Math.max(minRB, Math.min(g, avgRB));
          if (greenExcess > 14) {
            const spillAlpha = Math.max(0, Math.min(1, 1 - (greenExcess - 14) / 52));
            const neutralMix = (1 - spillAlpha) * 0.35;
            data[i] = Math.round(r + (avgRB - r) * neutralMix);
            data[i + 2] = Math.round(b + (avgRB - b) * neutralMix);
            data[i + 3] = Math.round(a * spillAlpha);
          }
        }
      }
    }

    outCtx.putImageData(imageData, 0, 0);
    return {
      canvas: outCanvas,
      width,
      height,
      removedPixels
    };
  }

  /**
   * Genera una hoja de sprites 384x384 (16 celdas de 96x96) sobre un fondo croma
   * verde puro (#00FF00) y la pasa por processChromaCanvas() para demostrar
   * la limpieza automática en un canvas temporal.
   */
  createDemoChromaSheet(colors = {}, options = {}) {
    const key = JSON.stringify(colors);
    if (this.demoCache.has(key)) {
      return this.demoCache.get(key);
    }

    const cell = 96;
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = cell * 4;
    rawCanvas.height = cell * 4;
    const ctx = rawCanvas.getContext('2d', { willReadFrequently: true });

    // Fondo croma verde puro #00FF00
    ctx.fillStyle = '#00FF00';
    ctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);

    const poses = [
      // Row 0
      { col: 0, row: 0, pose: 'idle0' },
      { col: 1, row: 0, pose: 'idle1' },
      { col: 2, row: 0, pose: 'walk0' },
      { col: 3, row: 0, pose: 'walk1' },
      // Row 1
      { col: 0, row: 1, pose: 'dash' },
      { col: 1, row: 1, pose: 'jump' },
      { col: 2, row: 1, pose: 'crouch' },
      { col: 3, row: 1, pose: 'block' },
      // Row 2
      { col: 0, row: 2, pose: 'hitstun' },
      { col: 1, row: 2, pose: 'knockdown' },
      { col: 2, row: 2, pose: 'victory' },
      { col: 3, row: 2, pose: 'super' },
      // Row 3
      { col: 0, row: 3, pose: 'light' },
      { col: 1, row: 3, pose: 'heavy' },
      { col: 2, row: 3, pose: 'special' },
      { col: 3, row: 3, pose: 'throw' }
    ];

    for (const item of poses) {
      this.#drawPoseCell(ctx, item.col * cell, item.row * cell, cell, item.pose, colors);
    }

    const cleaned = this.processChromaCanvas(rawCanvas, {
      chromaKey: options.chromaKey || '#00FF00',
      tolerance: options.chromaTolerance ?? 75,
      feather: options.chromaFeather ?? 20,
      despill: true
    });

    this.demoCache.set(key, cleaned);
    return cleaned;
  }

  #drawPoseCell(ctx, ox, oy, size, pose, colors) {
    const cx = ox + size * 0.5;
    const baseY = oy + size - 8;

    const primary = colors.primary || '#1f2937';
    const secondary = colors.secondary || '#dc2626';
    const skin = colors.skin || '#e5b899';
    const accent = colors.accent || '#f59e0b';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (pose === 'knockdown') {
      // Cuerpo derribado horizontal
      ctx.fillStyle = primary;
      ctx.fillRect(ox + 18, baseY - 16, 42, 14);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(ox + 16, baseY - 12, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.fillRect(ox + 54, baseY - 14, 18, 10);
      ctx.restore();
      return;
    }

    const crouchOffset = pose === 'crouch' ? 16 : 0;
    const bob = pose === 'idle1' || pose === 'walk1' ? -2 : 0;
    const jumpLift = pose === 'jump' ? -10 : 0;
    const lean =
      pose === 'dash' || pose === 'special'
        ? 8
        : pose === 'hitstun'
          ? -8
          : pose === 'heavy'
            ? 6
            : 0;

    const hipY = baseY - 26 + crouchOffset + bob + jumpLift;
    const shoulderY = hipY - 24 + (pose === 'crouch' ? 5 : 0);
    const headY = shoulderY - 12;

    // Piernas
    ctx.strokeStyle = primary;
    ctx.lineWidth = 7;
    ctx.beginPath();
    if (pose === 'walk0') {
      ctx.moveTo(cx - 4, hipY);
      ctx.lineTo(cx - 14, baseY);
      ctx.moveTo(cx + 4, hipY);
      ctx.lineTo(cx + 15, baseY);
    } else if (pose === 'walk1') {
      ctx.moveTo(cx - 4, hipY);
      ctx.lineTo(cx - 7, baseY);
      ctx.moveTo(cx + 4, hipY);
      ctx.lineTo(cx + 9, baseY - 3);
    } else if (pose === 'heavy') {
      ctx.moveTo(cx - 4, hipY);
      ctx.lineTo(cx - 12, baseY);
      ctx.moveTo(cx + 4, hipY);
      ctx.lineTo(cx + 28, hipY - 10);
    } else {
      ctx.moveTo(cx - 5, hipY);
      ctx.lineTo(cx - 11, baseY + jumpLift);
      ctx.moveTo(cx + 5, hipY);
      ctx.lineTo(cx + 11, baseY + jumpLift);
    }
    ctx.stroke();

    // Torso
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.roundRect(cx - 11 + lean * 0.4, shoulderY, 22, hipY - shoulderY + 4, 4);
    ctx.fill();

    // Cinturón / detalle secundario
    ctx.fillStyle = secondary;
    ctx.fillRect(cx - 11 + lean * 0.4, hipY - 4, 22, 6);

    // Cabeza
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(cx + lean * 0.7, headY, 9, 0, Math.PI * 2);
    ctx.fill();

    // Cinta / cabello
    ctx.fillStyle = accent;
    ctx.fillRect(cx - 9 + lean * 0.7, headY - 6, 18, 4);

    // Brazos
    ctx.strokeStyle = skin;
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (pose === 'light') {
      ctx.moveTo(cx + lean * 0.4, shoulderY + 4);
      ctx.lineTo(cx + 30, shoulderY + 3);
    } else if (pose === 'special' || pose === 'super') {
      ctx.moveTo(cx + lean * 0.5, shoulderY + 4);
      ctx.lineTo(cx + 34, shoulderY + 6);
      ctx.moveTo(cx - 4, shoulderY + 8);
      ctx.lineTo(cx + 18, shoulderY + 12);
    } else if (pose === 'block') {
      ctx.moveTo(cx + 4, shoulderY + 8);
      ctx.lineTo(cx + 12, shoulderY - 8);
    } else if (pose === 'victory') {
      ctx.moveTo(cx + 4, shoulderY + 4);
      ctx.lineTo(cx + 14, headY - 14);
    } else if (pose === 'throw') {
      ctx.moveTo(cx + 4, shoulderY + 4);
      ctx.lineTo(cx + 26, shoulderY - 4);
      ctx.moveTo(cx + 2, shoulderY + 10);
      ctx.lineTo(cx + 24, shoulderY + 12);
    } else {
      ctx.moveTo(cx + 4 + lean * 0.4, shoulderY + 5);
      ctx.lineTo(cx + 16 + lean * 0.5, shoulderY + 12);
      ctx.moveTo(cx - 6 + lean * 0.4, shoulderY + 6);
      ctx.lineTo(cx + 6 + lean * 0.4, shoulderY + 14);
    }
    ctx.stroke();

    // Destello de golpe para ataques
    if (pose === 'light' || pose === 'special' || pose === 'super') {
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(cx + 32, shoulderY + 5, pose === 'super' ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === 'heavy') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx + 29, hipY - 10, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  #loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Error cargando imagen: ${url}`));
      img.src = url;
    });
  }
}
