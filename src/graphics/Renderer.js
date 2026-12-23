import { GAME_CONFIG, FIGHTER_STATES } from '../config/constants.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cameraX = GAME_CONFIG.STAGE_WIDTH * 0.5;
    this.shakeFrames = 0;
    this.shakeMagnitude = 0;
    this.particles = [];
    this.callouts = [];
    this.hpTrails = [1, 1];
  }

  reset() {
    this.cameraX = GAME_CONFIG.STAGE_WIDTH * 0.5;
    this.shakeFrames = 0;
    this.shakeMagnitude = 0;
    this.particles = [];
    this.callouts = [];
    this.hpTrails = [1, 1];
  }

  triggerShake(magnitude = 8, frames = 10) {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeFrames = Math.max(this.shakeFrames, frames);
  }

  spawnSpark(x, y, color = '#fbbf24', count = 12) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 3 + Math.random() * 7;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        life: 14 + Math.floor(Math.random() * 10),
        maxLife: 24,
        size: 3 + Math.random() * 4,
        color
      });
    }
  }

  spawnCallout(x, y, text, color = '#fde68a') {
    this.callouts.push({
      x,
      y,
      text,
      color,
      life: 48,
      maxLife: 48
    });
  }

  updateEffects() {
    if (this.shakeFrames > 0) {
      this.shakeFrames -= 1;
      if (this.shakeFrames === 0) this.shakeMagnitude = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.life -= 1;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i -= 1) {
      const c = this.callouts[i];
      c.y -= 0.9;
      c.life -= 1;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  render(matchState) {
    const { fighters, timerSeconds, roundNumber, bannerText, showHitboxes, useDemoChroma } = matchState;
    const ctx = this.ctx;
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;

    const [f1, f2] = fighters;

    // Cámara centrada entre ambos luchadores
    const midpoint = (f1.x + f2.x) * 0.5;
    const minCam = W * 0.5;
    const maxCam = GAME_CONFIG.STAGE_WIDTH - W * 0.5;
    const targetCam = Math.max(minCam, Math.min(maxCam, midpoint));
    this.cameraX += (targetCam - this.cameraX) * 0.16;

    const shakeX = this.shakeFrames > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const shakeY = this.shakeFrames > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // 1. Escenario en coordenadas del mundo
    ctx.save();
    ctx.translate(W * 0.5 - this.cameraX + shakeX, shakeY);
    this.#drawArena(ctx);
    this.#drawShadows(ctx, fighters);

    // Ordenar para que quien ataca se dibuje encima
    const ordered = f1.state === FIGHTER_STATES.ATTACK && f2.state !== FIGHTER_STATES.ATTACK
      ? [f2, f1]
      : [f1, f2];

    for (const fighter of ordered) {
      fighter.render(ctx, { showHitboxes, useDemoChroma });
    }

    this.#drawParticles(ctx);
    this.#drawCallouts(ctx);
    ctx.restore();

    // 2. HUD fijo en pantalla
    this.#drawHud(
      ctx,
      f1,
      f2,
      timerSeconds,
      roundNumber,
      matchState.roundWins,
      useDemoChroma,
      matchState.mode
    );

    // 3. Banner central de ronda / K.O.
    if (bannerText) {
      this.#drawCenterBanner(ctx, bannerText);
    }

    ctx.restore();
  }

  #drawArena(ctx) {
    const SW = GAME_CONFIG.STAGE_WIDTH;
    const GY = GAME_CONFIG.GROUND_Y;

    // Fondo domo subterráneo Kengan
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GY);
    skyGrad.addColorStop(0, '#07080d');
    skyGrad.addColorStop(0.55, '#131624');
    skyGrad.addColorStop(1, '#22151b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, SW, GY);

    // Focos del domo
    const spots = [SW * 0.25, SW * 0.5, SW * 0.75];
    for (const sx of spots) {
      const cone = ctx.createRadialGradient(sx, 40, 12, sx, GY * 0.65, 340);
      cone.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
      cone.addColorStop(0.6, 'rgba(220, 38, 38, 0.06)');
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(sx - 350, 0, 700, GY);
    }

    // Gradas / siluetas de público
    ctx.fillStyle = '#0d0f17';
    ctx.fillRect(0, GY - 140, SW, 140);
    ctx.fillStyle = '#181c2b';
    for (let x = 20; x < SW; x += 26) {
      const h = 24 + ((x * 17) % 18);
      ctx.beginPath();
      ctx.arc(x, GY - 90 - (h % 10), 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 8, GY - 90, 16, 40);
    }

    // Muro perimetral del ring
    ctx.fillStyle = '#1d2233';
    ctx.fillRect(0, GY - 48, SW, 48);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, GY - 50, SW, 4);

    // Suelo de arena
    const floorGrad = ctx.createLinearGradient(0, GY, 0, GAME_CONFIG.CANVAS_HEIGHT);
    floorGrad.addColorStop(0, '#2a2d3d');
    floorGrad.addColorStop(0.35, '#1b1d28');
    floorGrad.addColorStop(1, '#0c0d13');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, GY, SW, GAME_CONFIG.CANVAS_HEIGHT - GY);

    // Líneas de perspectiva
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    const center = SW * 0.5;
    for (let i = -7; i <= 7; i += 1) {
      ctx.beginPath();
      ctx.moveTo(center + i * 95, GY);
      ctx.lineTo(center + i * 165, GAME_CONFIG.CANVAS_HEIGHT);
      ctx.stroke();
    }

    // Emblema central Kengan en el suelo
    ctx.save();
    ctx.translate(center, GY + 58);
    ctx.scale(1, 0.34);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Línea de piso
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(0, GY - 2, SW, 3);
  }

  #drawShadows(ctx, fighters) {
    for (const f of fighters) {
      const heightOff = Math.max(0, GAME_CONFIG.GROUND_Y - f.y);
      const scale = Math.max(0.45, 1 - heightOff / 260);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(f.x, GAME_CONFIG.GROUND_Y + 4, 38 * scale, 10 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  #drawParticles(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  #drawCallouts(ctx) {
    for (const c of this.callouts) {
      const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }

  #drawHud(ctx, f1, f2, timerSeconds, roundNumber, roundWins, useDemoChroma, mode = '1p-cpu') {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const barW = 470;
    const barH = 26;
    const topY = 26;
    const isTraining = mode === 'training' || !Number.isFinite(timerSeconds);

    // Suavizado de barra roja de daño reciente
    const r1 = Math.max(0, f1.hp / f1.maxHp);
    const r2 = Math.max(0, f2.hp / f2.maxHp);
    this.hpTrails[0] += (r1 - this.hpTrails[0]) * 0.08;
    this.hpTrails[1] += (r2 - this.hpTrails[1]) * 0.08;

    // Reloj central
    ctx.save();
    ctx.fillStyle = '#0f111a';
    ctx.strokeStyle = isTraining ? '#0284c7' : '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(W * 0.5 - 46, 16, 92, 62, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9ca3af';
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isTraining ? 'TRAINING' : `ROUND ${roundNumber}`, W * 0.5, 32);

    if (isTraining) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '900 34px "Segoe UI", sans-serif';
      ctx.fillText('∞', W * 0.5, 67);
    } else {
      ctx.fillStyle = timerSeconds <= 15 ? '#f87171' : '#f9fafb';
      ctx.font = '900 30px "Segoe UI", sans-serif';
      ctx.fillText(String(Math.max(0, Math.ceil(timerSeconds))).padStart(2, '0'), W * 0.5, 65);
    }
    ctx.restore();

    // Barras de vida J1 (izq -> centro) y J2 (der -> centro)
    this.#drawHealthBar(ctx, 44, topY, barW, barH, r1, this.hpTrails[0], true, f1, roundWins[0], !isTraining);
    this.#drawHealthBar(ctx, W - 44 - barW, topY, barW, barH, r2, this.hpTrails[1], false, f2, roundWins[1], !isTraining);

    // Barras de medidor inferior (Súper / Transformación)
    this.#drawMeterBar(ctx, 44, GAME_CONFIG.CANVAS_HEIGHT - 36, 360, 14, f1, true);
    this.#drawMeterBar(ctx, W - 44 - 360, GAME_CONFIG.CANVAS_HEIGHT - 36, 360, 14, f2, false);

    // Contadores de combo
    if (f2.comboCount >= 2) {
      this.#drawComboBadge(ctx, 64, 150, f2.comboCount, '#ef4444');
    }
    if (f1.comboCount >= 2) {
      this.#drawComboBadge(ctx, W - 64, 150, f1.comboCount, '#3b82f6', true);
    }

    if (useDemoChroma) {
      ctx.save();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 125, GAME_CONFIG.CANVAS_HEIGHT - 34, 250, 22, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CHROMA KEY #00FF00 ACTIVO', W * 0.5, GAME_CONFIG.CANVAS_HEIGHT - 19);
      ctx.restore();
    } else if (isTraining) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 132, 199, 0.18)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 170, GAME_CONFIG.CANVAS_HEIGHT - 34, 340, 22, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ENTRENAMIENTO · ENERGÍA J1 100% · SACO REGEN', W * 0.5, GAME_CONFIG.CANVAS_HEIGHT - 19);
      ctx.restore();
    }
  }

  #drawHealthBar(ctx, x, y, w, h, ratio, trailRatio, isLeft, fighter, wins, showRoundPips = true) {
    ctx.save();
    ctx.fillStyle = '#0f121d';
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);

    // Trail de daño
    ctx.fillStyle = '#991b1b';
    const trailW = w * Math.max(0, Math.min(1, trailRatio));
    if (isLeft) {
      ctx.fillRect(x + (w - trailW), y, trailW, h);
    } else {
      ctx.fillRect(x, y, trailW, h);
    }

    // Vida actual
    const fillW = w * Math.max(0, Math.min(1, ratio));
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    if (ratio < 0.28) {
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#f97316');
    } else {
      grad.addColorStop(0, '#22c55e');
      grad.addColorStop(1, '#eab308');
    }
    ctx.fillStyle = grad;
    if (isLeft) {
      ctx.fillRect(x + (w - fillW), y, fillW, h);
    } else {
      ctx.fillRect(x, y, fillW, h);
    }
    ctx.strokeRect(x, y, w, h);

    // Nombre y arquetipo
    ctx.textAlign = isLeft ? 'left' : 'right';
    const textX = isLeft ? x : x + w;
    ctx.fillStyle = '#f9fafb';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText(fighter.config.name.toUpperCase(), textX, y + h + 21);

    ctx.fillStyle = fighter.archetype.color;
    ctx.font = '700 12px "Segoe UI", sans-serif';
    const subLabel = fighter.activeStance
      ? `${fighter.archetype.name} · ${fighter.activeStance.name}`
      : fighter.archetype.name;
    ctx.fillText(subLabel, textX, y + h + 37);

    // Puntos de ronda ganada
    if (showRoundPips) {
      for (let i = 0; i < GAME_CONFIG.ROUNDS_TO_WIN; i += 1) {
        const pipX = isLeft ? x + w - 10 - i * 18 : x + 10 + i * 18;
        const pipY = y + h + 16;
        ctx.beginPath();
        ctx.arc(pipX, pipY, 6, 0, Math.PI * 2);
        ctx.fillStyle = i < wins ? '#f59e0b' : '#1f2937';
        ctx.fill();
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  #drawMeterBar(ctx, x, y, w, h, fighter, isLeft) {
    const ratio = Math.max(0, Math.min(1, fighter.meter / fighter.maxMeter));
    const fillW = w * ratio;

    ctx.save();
    ctx.fillStyle = '#0d1019';
    ctx.strokeStyle = fighter.activeSpecialState ? fighter.activeSpecialState.visuals.auraColor : '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);

    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = fighter.activeSpecialState
      ? fighter.activeSpecialState.visuals.auraColor
      : grad;

    if (isLeft) {
      ctx.fillRect(x, y, fillW, h);
    } else {
      ctx.fillRect(x + (w - fillW), y, fillW, h);
    }
    ctx.strokeRect(x, y, w, h);

    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillStyle = '#e5e7eb';
    ctx.textAlign = isLeft ? 'left' : 'right';
    const labelX = isLeft ? x : x + w;
    const statusText = fighter.activeSpecialState
      ? `${fighter.activeSpecialState.name.toUpperCase()} (${fighter.activeSpecialState.remaining.toFixed(1)}s)`
      : `ENERGÍA ${Math.floor(fighter.meter)}%`;
    ctx.fillText(statusText, labelX, y - 6);
    ctx.restore();
  }

  #drawComboBadge(ctx, x, y, count, color, alignRight = false) {
    ctx.save();
    ctx.textAlign = alignRight ? 'right' : 'left';
    ctx.font = '900 32px "Segoe UI", sans-serif';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 5;
    const label = `${count} HITS!`;
    ctx.strokeText(label, x, y);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  #drawCenterBanner(ctx, text) {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;
    const maxW = W - 120;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(0, H * 0.5 - 52, W, 104);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px "Segoe UI", sans-serif';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 7;
    ctx.strokeText(text, W * 0.5, H * 0.5, maxW);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(text, W * 0.5, H * 0.5, maxW);
    ctx.restore();
  }
}
