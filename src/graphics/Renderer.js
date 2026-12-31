import { GAME_CONFIG, FIGHTER_STATES } from '../config/constants.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cameraX = GAME_CONFIG.STAGE_WIDTH * 0.5;
    this.shakeFrames = 0;
    this.shakeMagnitude = 0;
    this.particles = [];
    this.bloodParticles = [];
    this.dustParticles = [];
    this.arenaCracks = [];
    this.bloodPools = [];
    this.callouts = [];
    this.hpTrails = [1, 1];
    this.finisherZoom = 1;
    this.uiTick = 0;

    // Pre-carga segura del escenario principal con fallback procedural
    this.stageBgImage = null;
    this.stageBgReady = false;
    if (typeof Image !== 'undefined') {
      const bgImg = new Image();
      bgImg.onload = () => {
        if (bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
          this.stageBgReady = true;
        }
      };
      bgImg.onerror = () => {
        this.stageBgReady = false;
      };
      bgImg.src = './assets/stages/kengan_arena.jpg';
      this.stageBgImage = bgImg;
    }

    // Canvas temporal reutilizable para siluetas manga de alto contraste (0 asignaciones por frame)
    this.silhouetteCanvas = null;
    this.silhouetteCtx = null;
    if (typeof document !== 'undefined') {
      this.silhouetteCanvas = document.createElement('canvas');
      this.silhouetteCanvas.width = GAME_CONFIG.CANVAS_WIDTH;
      this.silhouetteCanvas.height = GAME_CONFIG.CANVAS_HEIGHT;
      this.silhouetteCtx = this.silhouetteCanvas.getContext('2d');
    }

    // Geometría radial precalculada para manga speedlines gruesas (evita GC y Math.random por frame)
    this.speedlineRays = this.#buildSpeedlineTable(88);
  }

  #buildSpeedlineTable(count) {
    const rays = [];
    for (let i = 0; i < count; i += 1) {
      const h1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const frac1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 93.9898 + 19.137) * 24634.6345;
      const frac2 = h2 - Math.floor(h2);

      const step = (Math.PI * 2) / count;
      rays.push({
        angle: i * step + (frac1 - 0.5) * step * 0.62,
        halfSpread: 0.013 + frac2 * 0.035,
        innerFactor: 0.72 + frac1 * 0.68,
        isAccent: i % 4 === 0,
        isHeavyEdge: i % 3 === 0
      });
    }
    return rays;
  }

  reset() {
    this.cameraX = GAME_CONFIG.STAGE_WIDTH * 0.5;
    this.shakeFrames = 0;
    this.shakeMagnitude = 0;
    this.particles = [];
    this.bloodParticles = [];
    this.dustParticles = [];
    this.arenaCracks = [];
    this.bloodPools = [];
    this.callouts = [];
    this.hpTrails = [1, 1];
    this.finisherZoom = 1;
    this.uiTick = 0;

    // Pre-carga segura del escenario principal con fallback procedural
    this.stageBgImage = null;
    this.stageBgReady = false;
    if (typeof Image !== 'undefined') {
      const bgImg = new Image();
      bgImg.onload = () => {
        if (bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
          this.stageBgReady = true;
        }
      };
      bgImg.onerror = () => {
        this.stageBgReady = false;
      };
      bgImg.src = './assets/stages/kengan_arena.jpg';
      this.stageBgImage = bgImg;
    }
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

  spawnBloodSplatter(x, y, count = 28, spreadScale = 1) {
    const palette = ['#dc2626', '#991b1b', '#ef4444', '#7f1d1d', '#450a0a'];
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      const speed = (3.5 + Math.random() * 9.5) * spreadScale;
      const size = 3 + Math.floor(Math.random() * 6);
      this.bloodParticles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 22,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.4,
        life: 36 + Math.floor(Math.random() * 34),
        maxLife: 70,
        size,
        color: palette[i % palette.length],
        grounded: false
      });
    }
  }

  spawnBackBloodExplosion(x, y, dir = 1, count = 58) {
    const palette = ['#dc2626', '#b91c1c', '#ef4444', '#7f1d1d', '#991b1b'];
    const baseAngle = dir >= 0 ? -0.18 : Math.PI + 0.18;
    for (let i = 0; i < count; i += 1) {
      const spread = (Math.random() - 0.5) * 0.95;
      const angle = baseAngle + spread;
      const speed = 6.5 + Math.random() * 14.5;
      const size = 3 + Math.floor(Math.random() * 7);
      this.bloodParticles.push({
        x: x + dir * (4 + Math.random() * 16),
        y: y + (Math.random() - 0.5) * 26,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        life: 48 + Math.floor(Math.random() * 44),
        maxLife: 92,
        size,
        color: palette[i % palette.length],
        grounded: false
      });
    }
  }

  spawnBloodFountain(x, y, dir = -1, count = 44) {
    const palette = ['#dc2626', '#b91c1c', '#ef4444', '#7f1d1d', '#991b1b'];
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI * 0.5 + dir * (0.12 + Math.random() * 0.65) + (Math.random() - 0.5) * 0.35;
      const speed = 5.5 + Math.random() * 11.5;
      const size = 3 + Math.floor(Math.random() * 6);
      this.bloodParticles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.2,
        life: 44 + Math.floor(Math.random() * 40),
        maxLife: 84,
        size,
        color: palette[i % palette.length],
        grounded: false
      });
    }
  }

  spawnCrater(x, y = GAME_CONFIG.GROUND_Y) {
    this.arenaCracks.push({
      x,
      y,
      radiusX: 74,
      radiusY: 16
    });
  }

  spawnBloodPool(x, y = GAME_CONFIG.GROUND_Y, radius = 64) {
    this.bloodPools.push({
      x,
      y,
      radiusX: radius,
      radiusY: Math.max(10, radius * 0.24),
      growth: 0.25
    });
  }

  spawnDustBurst(x, y, count = 20, style = 'slam') {
    for (let i = 0; i < count; i += 1) {
      const isDarkInk = style === 'dark_ink';
      const isSteam = style === 'crimson_steam' || style === 'white_steam' || isDarkInk;
      const isRock = style === 'slam' && i % 3 === 0;
      const angle = isDarkInk
        ? Math.random() * Math.PI * 2
        : isSteam
          ? -Math.PI * 0.5 + (Math.random() - 0.5) * 1.3
          : -Math.PI * 0.95 + Math.random() * Math.PI * 0.9;
      const speed = isDarkInk ? 1.4 + Math.random() * 3.8 : isSteam ? 1.2 + Math.random() * 2.8 : 2.6 + Math.random() * 7.8;
      const color = isDarkInk
        ? i % 3 === 0
          ? 'rgba(30, 34, 46, 0.84)'
          : 'rgba(6, 7, 12, 0.88)'
        : style === 'crimson_steam'
          ? i % 2 === 0
            ? 'rgba(220, 38, 38, 0.72)'
            : 'rgba(248, 113, 113, 0.58)'
          : style === 'white_steam'
            ? 'rgba(241, 245, 249, 0.65)'
            : isRock
              ? '#785a3c'
              : '#d6b485';
      this.dustParticles.push({
        x: x + (Math.random() - 0.5) * (isDarkInk ? 56 : isSteam ? 42 : 34),
        y: y + (Math.random() - 0.5) * (isDarkInk ? 92 : isSteam ? 32 : 10),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isSteam ? 0.5 : 1.5),
        gravity: isSteam ? -0.02 : isRock ? 0.42 : 0.08,
        size: isRock ? 4 + Math.random() * 4 : isDarkInk ? 10 + Math.random() * 14 : isSteam ? 8 + Math.random() * 10 : 6 + Math.random() * 9,
        life: isDarkInk ? 16 + Math.floor(Math.random() * 12) : isSteam ? 24 + Math.floor(Math.random() * 16) : 22 + Math.floor(Math.random() * 18),
        maxLife: isDarkInk ? 28 : 40,
        color,
        isRock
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
    this.uiTick += 1;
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

    for (let i = this.bloodParticles.length - 1; i >= 0; i -= 1) {
      const bp = this.bloodParticles[i];
      if (!bp.grounded) {
        bp.x += bp.vx;
        bp.y += bp.vy;
        bp.vx *= 0.97;
        bp.vy += 0.46;
        if (bp.y >= GAME_CONFIG.GROUND_Y + 2) {
          bp.y = GAME_CONFIG.GROUND_Y + 2 + (i % 3);
          bp.vx = 0;
          bp.vy = 0;
          bp.grounded = true;
        }
      }
      bp.life -= 1;
      if (bp.life <= 0) this.bloodParticles.splice(i, 1);
    }

    for (let i = this.dustParticles.length - 1; i >= 0; i -= 1) {
      const dp = this.dustParticles[i];
      dp.x += dp.vx;
      dp.y += dp.vy;
      dp.vx *= 0.95;
      dp.vy += dp.gravity;
      if (dp.isRock && dp.y >= GAME_CONFIG.GROUND_Y + 2) {
        dp.y = GAME_CONFIG.GROUND_Y + 2;
        dp.vx *= 0.4;
        dp.vy = 0;
      }
      dp.life -= 1;
      if (dp.life <= 0) this.dustParticles.splice(i, 1);
    }

    for (const pool of this.bloodPools) {
      if (pool.growth < 1) {
        pool.growth = Math.min(1, pool.growth + 0.06);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i -= 1) {
      const c = this.callouts[i];
      c.y -= 0.9;
      c.life -= 1;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  render(matchState) {
    const {
      fighters,
      timerSeconds,
      roundNumber,
      bannerText,
      showHitboxes,
      useDemoChroma,
      impactFrame,
      finisherWindow,
      finisherCinematic,
      screenFadeAlpha = 0
    } = matchState;
    const ctx = this.ctx;
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;

    const [f1, f2] = fighters;

    // Cámara centrada entre ambos luchadores o enfocada en el ejecutor del Finisher
    const rawFocusX = finisherCinematic
      ? finisherCinematic.focusX
      : (f1.x + f2.x) * 0.5;
    const minCam = W * 0.5;
    const maxCam = GAME_CONFIG.STAGE_WIDTH - W * 0.5;
    const targetCam = Math.max(minCam, Math.min(maxCam, rawFocusX));
    this.cameraX += (targetCam - this.cameraX) * (finisherCinematic ? 0.22 : 0.16);

    const desiredZoom = finisherCinematic ? (finisherCinematic.targetZoom || 1.18) : 1;
    this.finisherZoom += (desiredZoom - this.finisherZoom) * 0.18;
    if (Math.abs(this.finisherZoom - 1) < 0.002 && !finisherCinematic) {
      this.finisherZoom = 1;
    }

    const shakeX = this.shakeFrames > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const shakeY = this.shakeFrames > 0 ? (Math.random() - 0.5) * 2 * this.shakeMagnitude : 0;
    const worldOffsetY = this.stageBgReady ? 46 : 0;
    const camOffsetX = W * 0.5 - this.cameraX + shakeX;
    const camOffsetY = shakeY + worldOffsetY;

    // Ordenar para que quien ataca o ejecuta el Finisher se dibuje encima
    const p1OnTop =
      f1.state === FIGHTER_STATES.FINISHER ||
      f1.holdFinisherEndPose ||
      (f1.state === FIGHTER_STATES.ATTACK &&
        f2.state !== FIGHTER_STATES.ATTACK &&
        f2.state !== FIGHTER_STATES.FINISHER &&
        !f2.holdFinisherEndPose);
    const ordered = p1OnTop ? [f2, f1] : [f1, f2];

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // 1. Mundo: Impact Frame estilo manga/anime o escenario (con cámara cinematográfica si hay Finisher)
    if (impactFrame && impactFrame.framesLeft > 0) {
      this.#renderImpactWorld(ctx, matchState, ordered, camOffsetX, camOffsetY);
    } else {
      const focusScreenX = Math.max(80, Math.min(W - 80, rawFocusX + camOffsetX));
      const focusScreenY =
        (finisherCinematic?.focusY ?? GAME_CONFIG.GROUND_Y - 104) + camOffsetY;

      ctx.save();
      if (this.finisherZoom > 1.002) {
        ctx.translate(focusScreenX, focusScreenY);
        ctx.scale(this.finisherZoom, this.finisherZoom);
        ctx.translate(-focusScreenX, -focusScreenY);
      }

      ctx.translate(camOffsetX, camOffsetY);
      this.#drawArena(ctx, worldOffsetY);

      if (finisherWindow) {
        const dizzyLoser = fighters[finisherWindow.loserIdx];
        this.#drawFinisherStageDim(ctx, dizzyLoser?.x ?? rawFocusX, 0.45, '#dc2626');
      } else if (finisherCinematic) {
        const execWinner = fighters[finisherCinematic.winnerIdx];
        const dimAlpha = finisherCinematic.shadowIntro
          ? 0.14 + 0.54 * (finisherCinematic.shadowMorphProgress || 0)
          : 0.68;
        this.#drawFinisherStageDim(ctx, execWinner?.x ?? rawFocusX, dimAlpha, '#e11d48');
      }

      this.#drawArenaCracksAndPools(ctx);
      this.#drawShadows(ctx, fighters);

      const shadowLoser =
        finisherCinematic && (finisherCinematic.loserShadowAlpha || 0) > 0.02
          ? fighters[finisherCinematic.loserIdx]
          : null;
      const shadowAlpha = finisherCinematic?.loserShadowAlpha || 0;

      for (const fighter of ordered) {
        if (fighter.hiddenByFinisher) continue;
        if (shadowLoser && fighter === shadowLoser) {
          if (shadowAlpha < 0.98) {
            fighter.render(ctx, { showHitboxes, useDemoChroma });
          }
          // Transición progresiva a silueta negra con ligero borde gris (Shadow Morph)
          ctx.save();
          ctx.globalAlpha = Math.min(1, shadowAlpha);
          ctx.filter = 'brightness(0) contrast(1.15)';
          ctx.shadowColor = 'rgba(180, 192, 208, 0.55)';
          ctx.shadowBlur = 4;
          fighter.render(ctx, { showHitboxes: false, useDemoChroma });
          ctx.restore();
        } else {
          fighter.render(ctx, { showHitboxes, useDemoChroma });
        }
      }

      if (finisherWindow) {
        const dizzyLoser = fighters[finisherWindow.loserIdx];
        if (dizzyLoser && !dizzyLoser.hiddenByFinisher) {
          this.#drawDizzyStars(ctx, dizzyLoser);
        }
      }

      this.#drawDustParticles(ctx);
      this.#drawBloodParticles(ctx);
      this.#drawParticles(ctx);
      this.#drawCallouts(ctx);
      ctx.restore();

      if (finisherCinematic) {
        this.#drawCinematicVignette(
          ctx,
          W,
          H,
          finisherCinematic.darkFlashFrames,
          finisherCinematic.hitFlashFrames,
          finisherCinematic.hitFlashColor
        );
      }
    }

    // 2. HUD fijo en pantalla (siempre legible encima)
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

    // 3. Banners retro de Finisher (¡ACÁBALO! / EJECUCIÓN DEL ASURA / KENGAN FINISH / FATALITY)
    if (finisherWindow) {
      this.#drawFinishHimBanner(ctx, finisherWindow);
    } else if (finisherCinematic?.showFinishBanner) {
      this.#drawKenganFinishBanner(ctx, finisherCinematic);
    } else if (finisherCinematic?.introBannerFrames > 0 && finisherCinematic.introBannerText) {
      this.#drawFinisherIntroBanner(ctx, finisherCinematic.introBannerText, finisherCinematic.introBannerFrames);
    } else if (bannerText) {
      this.#drawCenterBanner(ctx, bannerText);
    }

    // 4. Fundido a negro suave (usado en el reinicio post-Fatality de Modo Entrenamiento)
    if (screenFadeAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, screenFadeAlpha)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();
  }

  #renderImpactWorld(ctx, matchState, ordered, camOffsetX, camOffsetY) {
    const { impactFrame, showHitboxes, useDemoChroma } = matchState;
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;

    const total = Math.max(1, impactFrame.totalFrames || 5);
    const left = Math.max(1, impactFrame.framesLeft || 1);
    const elapsed = Math.max(0, total - left);
    const type = impactFrame.type || 'super';
    const accentColor = impactFrame.accentColor || '#ff1e38';

    // Bloques legibles en blanco puro (#ffffff) y negro tinta (#050505):
    // - ko (12f): blanco 3f -> negro 3f -> blanco 3f -> negro 3f
    // - super (8f): blanco 3f -> negro 5f
    // - special_t (6f): blanco 2f -> negro 4f
    // - parry (5f): blanco 2f -> negro 3f
    let isWhiteBg = false;
    const koBlockSize = total >= 16 ? 4 : 3;
    const superWhiteThreshold = total >= 8 ? 3 : 2;
    if (
      type === 'ohma_smash' ||
      type === 'wakatsuki_blast_core' ||
      type === 'rei_lightning_flash' ||
      type === 'kanoh_dragon_shot' ||
      type === 'gaolang_god_glow' ||
      type === 'meguro_crush'
    ) {
      isWhiteBg = elapsed % 2 === 0;
    } else if (type === 'ko') {
      isWhiteBg = Math.floor(elapsed / koBlockSize) % 2 === 0;
    } else if (type === 'super') {
      isWhiteBg = elapsed < superWhiteThreshold;
    } else {
      isWhiteBg = elapsed < 2;
    }

    // Punto de impacto en coordenadas de pantalla
    const sx = Math.max(56, Math.min(W - 56, impactFrame.x + camOffsetX));
    const sy = Math.max(56, Math.min(H - 56, impactFrame.y + camOffsetY));

    // Micro-zoom calibrado por nivel (respetando el zoom cinematográfico si estamos en un Finisher)
    const peakZoom =
      type === 'wakatsuki_blast_core' ||
      type === 'rei_lightning_flash' ||
      type === 'kanoh_dragon_shot' ||
      type === 'gaolang_god_glow' ||
      type === 'meguro_crush'
        ? 1.11
        : type === 'ko' || type === 'ohma_smash'
          ? 1.09
          : type === 'super'
            ? 1.07
            : type === 'special_t'
              ? 1.05
              : 1.035;
    const tierScale =
      type === 'wakatsuki_blast_core' ||
      type === 'rei_lightning_flash' ||
      type === 'kanoh_dragon_shot' ||
      type === 'gaolang_god_glow' ||
      type === 'meguro_crush'
        ? 1.46
        : type === 'ko' || type === 'ohma_smash'
          ? 1.38
          : type === 'super'
            ? 1.2
            : type === 'special_t'
              ? 1.06
              : 0.92;
    const progressRatio = left / total;
    const baseZoom = matchState.finisherCinematic ? Math.max(1, this.finisherZoom) : 1;
    const zoom = baseZoom * (1 + (peakZoom - 1) * (0.68 + 0.32 * progressRatio));
    const panelBlock =
      type === 'ko'
        ? Math.floor(elapsed / koBlockSize)
        : elapsed < (type === 'super' ? superWhiteThreshold : 2)
          ? 0
          : 1;

    // 1. Fondo manga sólido (blanco puro o negro tinta, ocultando al 100% el escenario)
    ctx.fillStyle = isWhiteBg ? '#ffffff' : '#050505';
    ctx.fillRect(0, 0, W, H);

    // Haz eléctrico horizontal cortante exclusivo para Lightning Flash de Rei
    if (type === 'rei_lightning_flash') {
      ctx.save();
      ctx.fillStyle = isWhiteBg ? '#38bdf8' : '#e0f2fe';
      ctx.fillRect(0, sy - 14, W, 28);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, sy - 5, W, 10);
      ctx.restore();
    } else if (type === 'kanoh_dragon_shot') {
      // Estallido vertical blanco-carmesí ascendente exclusivo del Dragon Shot de Kanoh
      ctx.save();
      ctx.fillStyle = isWhiteBg ? '#ef4444' : '#dc2626';
      ctx.fillRect(sx - 24, 0, 48, H);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 9, 0, 18, H);
      ctx.restore();
    } else if (type === 'gaolang_god_glow') {
      // Destello horizontal dorado-blanco exclusivo del God Glow de Gaolang
      ctx.save();
      ctx.fillStyle = isWhiteBg ? '#facc15' : '#fde047';
      ctx.fillRect(0, sy - 20, W, 40);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, sy - 7, W, 14);
      ctx.restore();
    } else if (type === 'meguro_crush') {
      // Destello radial carmesí-blanco brutal para el aplastamiento de cráneo de Meguro
      ctx.save();
      const crushGrad = ctx.createRadialGradient(sx, sy, 12, sx, sy, Math.max(W, H) * 0.55);
      crushGrad.addColorStop(0, '#ffffff');
      crushGrad.addColorStop(0.28, '#b91c1c');
      crushGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = crushGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-sx, -sy);

    // 2. Manga speedlines radiales gruesas en bordes convergiendo al punto (sx, sy)
    this.#drawMangaSpeedlines(ctx, sx, sy, isWhiteBg, accentColor, tierScale, panelBlock);

    // 3. Doble anillo de onda expansiva trasero con el color de acento
    this.#drawImpactShockRing(ctx, sx, sy, isWhiteBg, accentColor, tierScale, elapsed);

    // 4. Luchadores separados en doble contraste con contorno/resplandor exterior en accentColor
    this.#drawMangaFighters(
      ctx,
      ordered,
      camOffsetX,
      camOffsetY,
      isWhiteBg,
      accentColor,
      tierScale,
      useDemoChroma
    );

    // 5. Estrella y tajo de impacto grandes con contorno marcado en accentColor sobre (sx, sy)
    this.#drawImpactStarburst(ctx, sx, sy, isWhiteBg, accentColor, type, tierScale, elapsed, panelBlock);

    // 6. Callouts flotantes ("PARRY!", "COUNTER!", "K.O.!") y cajas debug opcionales
    ctx.save();
    ctx.translate(camOffsetX, camOffsetY);
    if (showHitboxes) {
      for (const fighter of ordered) {
        fighter.renderDebugBoxes(ctx);
      }
    }
    this.#drawCallouts(ctx);
    ctx.restore();

    ctx.restore();

    // 7. Marco de viñeta manga de alto impacto en los bordes de pantalla (sin tapar el HUD)
    this.#drawMangaPanelBorder(ctx, W, H, isWhiteBg, accentColor, tierScale);
  }

  #drawMangaPanelBorder(ctx, W, H, isWhiteBg, accentColor, tierScale) {
    ctx.save();
    ctx.strokeStyle = isWhiteBg ? '#050505' : accentColor;
    ctx.lineWidth = Math.round(8 * tierScale);
    ctx.strokeRect(0, 0, W, H);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.restore();
  }

  #drawMangaSpeedlines(ctx, cx, cy, isWhiteBg, accentColor, tierScale, panelBlock) {
    const outerR = 1750;
    const baseInnerR = 128 * tierScale;
    const phaseRot = panelBlock * 0.43;
    const inkColor = isWhiteBg ? '#050505' : '#ffffff';

    ctx.save();

    // Trazos principales de tinta gruesos en los bordes exteriores
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    for (let i = 0; i < this.speedlineRays.length; i += 1) {
      const ray = this.speedlineRays[i];
      if (ray.isAccent) continue;
      const a = ray.angle + phaseRot;
      const innerR = baseInnerR * ray.innerFactor;
      const edgeBoost = ray.isHeavyEdge ? 1.45 : 1.0;
      const spread = ray.halfSpread * edgeBoost * (0.95 + 0.25 * tierScale);

      ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
      ctx.lineTo(cx + Math.cos(a - spread) * outerR, cy + Math.sin(a - spread) * outerR);
      ctx.lineTo(cx + Math.cos(a + spread) * outerR, cy + Math.sin(a + spread) * outerR);
      ctx.closePath();
    }
    ctx.fill();

    // Cuñas perimetrales extra gruesas en los bordes de pantalla para efecto splash manga
    ctx.beginPath();
    for (let i = 0; i < this.speedlineRays.length; i += 2) {
      const ray = this.speedlineRays[i];
      const a = ray.angle + phaseRot + 0.035;
      const perimeterInner = Math.max(360, 430 * (0.82 + 0.25 * ray.innerFactor));
      const spread = ray.halfSpread * 1.75;

      ctx.moveTo(cx + Math.cos(a) * perimeterInner, cy + Math.sin(a) * perimeterInner);
      ctx.lineTo(cx + Math.cos(a - spread) * outerR, cy + Math.sin(a - spread) * outerR);
      ctx.lineTo(cx + Math.cos(a + spread) * outerR, cy + Math.sin(a + spread) * outerR);
      ctx.closePath();
    }
    ctx.fill();

    // Rayos de energía en accentColor penetrando hacia el punto exacto de impacto
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    for (let i = 0; i < this.speedlineRays.length; i += 1) {
      const ray = this.speedlineRays[i];
      if (!ray.isAccent) continue;
      const a = ray.angle + phaseRot;
      const innerR = baseInnerR * ray.innerFactor * 0.72;
      const spread = ray.halfSpread * 1.55 * tierScale;

      ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
      ctx.lineTo(cx + Math.cos(a - spread) * outerR, cy + Math.sin(a - spread) * outerR);
      ctx.lineTo(cx + Math.cos(a + spread) * outerR, cy + Math.sin(a + spread) * outerR);
      ctx.closePath();
    }
    ctx.fill();

    ctx.restore();
  }

  #drawImpactShockRing(ctx, cx, cy, isWhiteBg, accentColor, tierScale, elapsed) {
    const ringRadius = (88 + elapsed * 24) * tierScale;
    ctx.save();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(5, (13 - elapsed * 0.8) * tierScale);
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isWhiteBg ? '#050505' : '#ffffff';
    ctx.lineWidth = Math.max(2, 4 * tierScale);
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius * 0.84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  #drawMangaFighters(
    ctx,
    ordered,
    camOffsetX,
    camOffsetY,
    isWhiteBg,
    accentColor,
    tierScale,
    useDemoChroma
  ) {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;
    const silCanvas = this.silhouetteCanvas;
    const silCtx = this.silhouetteCtx;

    if (silCanvas && silCtx) {
      const rim = Math.max(4, Math.round(4.8 * tierScale));
      const diag = Math.max(3, Math.round(rim * 0.72));
      const innerSep = 2;
      const bodyInk = isWhiteBg ? '#050505' : '#ffffff';
      const contrastHalo = isWhiteBg ? '#ffffff' : '#050505';

      // Procesar cada luchador por separado para que al superponerse no se fundan en una sola mancha
      for (const fighter of ordered) {
        if (fighter.hiddenByFinisher) continue;
        silCtx.setTransform(1, 0, 0, 1, 0, 0);
        silCtx.globalCompositeOperation = 'source-over';
        silCtx.clearRect(0, 0, W, H);

        silCtx.save();
        silCtx.translate(camOffsetX, camOffsetY);
        fighter.render(silCtx, {
          showHitboxes: false,
          useDemoChroma,
          impactMode: true
        });
        silCtx.restore();

        // Pasada 1: Resplandor + contorno exterior grueso en accentColor (8 direcciones)
        silCtx.globalCompositeOperation = 'source-in';
        silCtx.fillStyle = accentColor;
        silCtx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = Math.round(16 * tierScale);
        ctx.drawImage(silCanvas, 0, 0);
        ctx.restore();

        ctx.drawImage(silCanvas, -rim, 0);
        ctx.drawImage(silCanvas, rim, 0);
        ctx.drawImage(silCanvas, 0, -rim);
        ctx.drawImage(silCanvas, 0, rim);
        ctx.drawImage(silCanvas, -diag, -diag);
        ctx.drawImage(silCanvas, diag, -diag);
        ctx.drawImage(silCanvas, -diag, diag);
        ctx.drawImage(silCanvas, diag, diag);

        // Pasada 2: Doble contraste intermedio para separar nítidamente silueta y contorno de acento
        silCtx.fillStyle = contrastHalo;
        silCtx.fillRect(0, 0, W, H);
        ctx.drawImage(silCanvas, -innerSep, 0);
        ctx.drawImage(silCanvas, innerSep, 0);
        ctx.drawImage(silCanvas, 0, -innerSep);
        ctx.drawImage(silCanvas, 0, innerSep);

        // Pasada 3: Silueta sólida principal (negro puro sobre blanco / blanco puro sobre negro)
        silCtx.fillStyle = bodyInk;
        silCtx.fillRect(0, 0, W, H);
        silCtx.globalCompositeOperation = 'source-over';

        // Doble estampado para endurecer bordes con feather de chroma key
        ctx.drawImage(silCanvas, 0, 0);
        ctx.drawImage(silCanvas, 0, 0);
      }
      return;
    }

    // Fallback seguro con ctx.filter si no existiera canvas temporal
    ctx.save();
    ctx.translate(camOffsetX, camOffsetY);
    try {
      ctx.filter = isWhiteBg
        ? 'brightness(0) contrast(300%)'
        : 'brightness(0) invert(1)';
    } catch {
      // Fallback sin filtro
    }
    for (const fighter of ordered) {
      fighter.render(ctx, {
        showHitboxes: false,
        useDemoChroma,
        impactMode: true
      });
    }
    ctx.restore();
  }

  #drawImpactStarburst(ctx, cx, cy, isWhiteBg, accentColor, type, tierScale, elapsed, panelBlock) {
    const spikes = type === 'ko' ? 16 : type === 'parry' ? 12 : 14;
    const outerBase = (122 + Math.min(4, elapsed) * 10) * tierScale;
    const innerBase = 28 * tierScale;
    const rot = panelBlock * 0.48 + (type === 'parry' ? Math.PI * 0.25 : 0.2);
    const contrastInk = isWhiteBg ? '#050505' : '#ffffff';
    const coreBgInk = isWhiteBg ? '#ffffff' : '#050505';

    ctx.save();

    // Tajo cruzado dramático de impacto centrado en (cx, cy) para los 4 niveles
    const mainSlashLen =
      (type === 'ko' ? 620 : type === 'super' ? 470 : type === 'special_t' ? 360 : 260) *
      (1 + Math.min(4, elapsed) * 0.05);
    const crossSlashLen = mainSlashLen * (type === 'parry' ? 0.82 : 0.52);
    const slashThick = (type === 'ko' ? 20 : type === 'super' ? 15 : 12) * tierScale;
    const slashAngle = type === 'parry' ? -Math.PI * 0.25 : panelBlock % 2 === 1 ? 0.34 : -0.36;

    const drawSlash = (len, thick, angle) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // Contorno exterior de contraste
      ctx.fillStyle = contrastInk;
      ctx.beginPath();
      ctx.moveTo(-len * 1.04, 0);
      ctx.lineTo(0, -thick * 1.28);
      ctx.lineTo(len * 1.04, 0);
      ctx.lineTo(0, thick * 1.28);
      ctx.closePath();
      ctx.fill();

      // Hoja principal en accentColor
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(0, -thick);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, thick);
      ctx.closePath();
      ctx.fill();

      // Filo interior incandescente
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-len * 0.84, 0);
      ctx.lineTo(0, -thick * 0.38);
      ctx.lineTo(len * 0.84, 0);
      ctx.lineTo(0, thick * 0.38);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    drawSlash(mainSlashLen, slashThick, slashAngle);
    drawSlash(crossSlashLen, slashThick * 0.68, slashAngle + Math.PI * 0.5);

    // 1. Contorno exterior marcado de la estrella de choque (contraste puro)
    const traceStar = (scaleOuter, scaleInner) => {
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i += 1) {
        const a = rot + (i * Math.PI) / spikes;
        const isTip = i % 2 === 0;
        const tipBoost = i % 4 === 0 ? 1.38 : 0.9;
        const r = isTip
          ? outerBase * scaleOuter * tipBoost
          : innerBase * scaleInner * (i % 4 === 1 ? 0.82 : 1.14);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    ctx.fillStyle = contrastInk;
    traceStar(1.13, 1.18);
    ctx.fill();

    // 2. Estrella principal grande en accentColor
    ctx.fillStyle = accentColor;
    traceStar(1.0, 1.0);
    ctx.fill();

    // 3. Núcleo interior de doble contraste
    ctx.fillStyle = coreBgInk;
    traceStar(0.56, 0.54);
    ctx.fill();

    // 4. Punto focal incandescente con anillo accentColor
    ctx.fillStyle = contrastInk;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(9, 14 * tierScale), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(5, 7.5 * tierScale), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  #drawArena(ctx, worldOffsetY = 0) {
    if (this.stageBgReady && this.stageBgImage) {
      this.#drawStageBackgroundImage(ctx, worldOffsetY);
      return;
    }
    this.#drawProceduralArena(ctx);
  }

  #drawStageBackgroundImage(ctx, worldOffsetY = 0) {
    const img = this.stageBgImage;
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;
    const SW = GAME_CONFIG.STAGE_WIDTH;

    // Escala cover con ~11% extra para profundidad de arena, parallax y screen shake sin bordes negros
    const extraScale = 1.11;
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * extraScale;
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;

    // Parallax horizontal sutil ligado a la cámara (0.35 de la traslación total)
    const camDelta = this.cameraX - SW * 0.5;
    const parallaxWorldCenterX = this.cameraX - camDelta * 0.35;
    const drawX = Math.round(parallaxWorldCenterX - drawW * 0.5);

    // Anclar cerca del borde inferior (+18px de margen para shake) para ganar profundidad de arena
    // manteniendo el kanji del jumbotron visible debajo del reloj superior
    const screenDrawY = H - drawH + 18;
    const drawY = Math.round(screenDrawY - worldOffsetY);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, drawX, drawY, Math.round(drawW), Math.round(drawH));

    // Degradado oscuro sutil en la franja superior para legibilidad del HUD contra las luces del domo
    const shadeTop = -worldOffsetY - 40;
    const hudShade = ctx.createLinearGradient(0, shadeTop, 0, -worldOffsetY + 114);
    hudShade.addColorStop(0, 'rgba(6, 7, 12, 0.72)');
    hudShade.addColorStop(0.65, 'rgba(6, 7, 12, 0.34)');
    hudShade.addColorStop(1, 'rgba(6, 7, 12, 0)');
    ctx.fillStyle = hudShade;
    ctx.fillRect(drawX - 40, shadeTop, drawW + 80, 158);
    ctx.restore();
  }

  #drawProceduralArena(ctx) {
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
      if (f.hiddenByFinisher) continue;
      const heightOff = Math.max(0, GAME_CONFIG.GROUND_Y - f.y);
      const isDown = f.state === FIGHTER_STATES.KNOCKDOWN || f.state === FIGHTER_STATES.KO;
      const scale = Math.max(0.35, 1 - heightOff / 240);
      const alphaScale = Math.max(0.18, 1 - heightOff / 220);
      const rx = (isDown ? 56 : 44) * scale;
      const ry = (isDown ? 7.5 : 7.0) * scale;
      const baseAlpha = 0.38 * alphaScale;

      ctx.save();
      ctx.translate(f.x, GAME_CONFIG.GROUND_Y);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, `rgba(32, 20, 10, ${baseAlpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(32, 20, 10, ${(baseAlpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(32, 20, 10, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  #drawArenaCracksAndPools(ctx) {
    if (this.arenaCracks.length > 0) {
      ctx.save();
      for (const cr of this.arenaCracks) {
        // Cráter oscuro en la arena
        const grad = ctx.createRadialGradient(cr.x, cr.y + 2, 4, cr.x, cr.y + 2, cr.radiusX);
        grad.addColorStop(0, 'rgba(18, 12, 8, 0.78)');
        grad.addColorStop(0.55, 'rgba(38, 25, 16, 0.45)');
        grad.addColorStop(1, 'rgba(38, 25, 16, 0)');
        ctx.save();
        ctx.translate(cr.x, cr.y + 2);
        ctx.scale(1, cr.radiusY / cr.radiusX);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, cr.radiusX, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Grietas radiales nítidas
        ctx.strokeStyle = 'rgba(20, 12, 8, 0.82)';
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 8; i += 1) {
          const ang = (Math.PI * 2 * i) / 8 + 0.2;
          const len = 32 + (i % 3) * 18;
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y + 2);
          ctx.lineTo(cr.x + Math.cos(ang) * len * 0.55, cr.y + 2 + Math.sin(ang) * len * 0.14);
          ctx.lineTo(cr.x + Math.cos(ang + 0.18) * len, cr.y + 2 + Math.sin(ang + 0.18) * len * 0.22);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (this.bloodPools.length > 0) {
      ctx.save();
      for (const pool of this.bloodPools) {
        const rx = pool.radiusX * pool.growth;
        const ry = pool.radiusY * pool.growth;
        ctx.save();
        ctx.translate(pool.x, pool.y + 4);
        ctx.scale(1, ry / Math.max(1, rx));
        const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        grad.addColorStop(0, 'rgba(127, 15, 22, 0.88)');
        grad.addColorStop(0.65, 'rgba(153, 27, 27, 0.72)');
        grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  #drawDustParticles(ctx) {
    if (this.dustParticles.length === 0) return;
    ctx.save();
    for (const dp of this.dustParticles) {
      const alpha = Math.max(0, dp.life / dp.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = dp.color;
      if (dp.isRock) {
        ctx.fillRect(Math.round(dp.x), Math.round(dp.y), Math.round(dp.size), Math.round(dp.size));
      } else {
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, dp.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  #drawBloodParticles(ctx) {
    if (this.bloodParticles.length === 0) return;
    ctx.save();
    for (const bp of this.bloodParticles) {
      const alpha = Math.min(1, (bp.life / bp.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = bp.color;
      // Pixel-art cuadrado nítido para salpicadura estilo arcade 16-bit
      const px = Math.round(bp.x - bp.size * 0.5);
      const py = Math.round(bp.y - bp.size * 0.5);
      const h = bp.grounded ? Math.max(2, Math.round(bp.size * 0.45)) : bp.size;
      const w = bp.grounded ? Math.round(bp.size * 1.55) : bp.size;
      ctx.fillRect(px, py, w, h);
    }
    ctx.restore();
  }

  #drawFinisherStageDim(ctx, spotWorldX, dimAlpha = 0.55, spotColor = '#e11d48') {
    const SW = GAME_CONFIG.STAGE_WIDTH;
    const H = GAME_CONFIG.CANVAS_HEIGHT;
    const GY = GAME_CONFIG.GROUND_Y;

    ctx.save();
    ctx.fillStyle = `rgba(4, 3, 10, ${dimAlpha})`;
    ctx.fillRect(-220, -140, SW + 440, H + 280);

    // Foco dramático cenital sobre la víctima / ejecutor
    const cone = ctx.createRadialGradient(spotWorldX, GY - 95, 24, spotWorldX, GY - 80, 290);
    cone.addColorStop(0, 'rgba(225, 29, 72, 0.22)');
    cone.addColorStop(0.5, 'rgba(147, 51, 234, 0.11)');
    cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(spotWorldX - 310, 0, 620, H);

    ctx.strokeStyle = spotColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(spotWorldX, GY + 3, 115, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  #drawCinematicVignette(ctx, W, H, darkFlashFrames = 0, hitFlashFrames = 0, hitFlashColor = '#ffffff') {
    ctx.save();
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.54, H * 0.22, W * 0.5, H * 0.54, W * 0.68);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.68, 'rgba(5, 3, 12, 0.28)');
    vig.addColorStop(1, 'rgba(2, 2, 7, 0.78)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Barras letterbox sutiles arriba y abajo sin tapar el HUD
    ctx.fillStyle = 'rgba(3, 3, 8, 0.42)';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 14, W, 14);

    // Micro-destello oscuro/carmesí en la transición F1 -> F2 al ocultar al rival real
    if (darkFlashFrames > 0) {
      const ratio = Math.min(1, darkFlashFrames / 4);
      ctx.fillStyle = `rgba(10, 3, 14, ${0.72 * ratio})`;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255, 30, 56, ${0.85 * ratio})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }

    // Micro-destello blanco/rojo al inicio de cada golpe del combo (F2–F6)
    if (hitFlashFrames > 0) {
      const ratio = Math.min(1, hitFlashFrames / 3);
      ctx.globalAlpha = 0.28 * ratio;
      ctx.fillStyle = hitFlashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.7 * ratio;
      ctx.strokeStyle = hitFlashColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }
    ctx.restore();
  }

  #drawDizzyStars(ctx, fighter) {
    const box = fighter.getWorldHurtbox();
    const cx = fighter.x;
    const cy = box.y - 16;
    const t = this.uiTick * 0.13;

    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const angle = t + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(angle) * 26;
      const sy = cy + Math.sin(angle) * 7;
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f87171';
      ctx.strokeStyle = '#050505';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawFinishHimBanner(ctx, finisherWindow) {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const centerY = 166;
    const pulse = 1 + 0.045 * Math.sin(this.uiTick * 0.28);
    const ratio = Math.max(0, Math.min(1, finisherWindow.framesLeft / Math.max(1, finisherWindow.totalFrames)));

    ctx.save();
    // Franja arcade oscura con bordes carmesí/dorado
    ctx.fillStyle = 'rgba(7, 4, 12, 0.82)';
    ctx.fillRect(W * 0.5 - 310, centerY - 46, 620, 114);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.strokeRect(W * 0.5 - 310, centerY - 46, 620, 114);

    // Barra de tiempo restante de la ventana ¡ACÁBALO!
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(W * 0.5 - 240, centerY + 52, 480, 5);
    ctx.fillStyle = ratio > 0.3 ? '#ef4444' : '#fbbf24';
    ctx.fillRect(W * 0.5 - 240, centerY + 52, 480 * ratio, 5);

    // Título retro ¡ACÁBALO!
    ctx.save();
    ctx.translate(W * 0.5, centerY - 12);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 52px Impact, "Arial Black", "Segoe UI", sans-serif';

    ctx.fillStyle = '#050505';
    ctx.fillText('¡ACÁBALO!', 5, 5);
    ctx.strokeStyle = '#050505';
    ctx.lineWidth = 8;
    ctx.strokeText('¡ACÁBALO!', 0, 0);

    const textGrad = ctx.createLinearGradient(0, -26, 0, 26);
    textGrad.addColorStop(0, '#fef08a');
    textGrad.addColorStop(0.45, '#f97316');
    textGrad.addColorStop(1, '#dc2626');
    ctx.fillStyle = textGrad;
    ctx.fillText('¡ACÁBALO!', 0, 0);
    ctx.restore();

    // Teclas visuales del comando con progreso en tiempo real del buffer
    const stepsCfg = finisherWindow.commandSteps;
    if (stepsCfg && Array.isArray(stepsCfg.directionalLabels) && stepsCfg.directionalLabels.length > 0) {
      const dirs = stepsCfg.directionalLabels;
      const finalKey = stepsCfg.finalKeyLabel || 'R';
      const completed = Math.max(0, Math.min(dirs.length, Number(finisherWindow.completedSteps) || 0));
      const allDirsReady = completed >= dirs.length;

      const boxW = 34;
      const boxH = 26;
      const gap = 8;
      const plusW = 18;
      const totalW = dirs.length * boxW + (dirs.length - 1) * gap + gap + plusW + gap + boxW + 6;
      let cursorX = W * 0.5 - totalW * 0.5;
      const rowY = centerY + 30;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 15px Consolas, "Courier New", monospace';

      for (let i = 0; i < dirs.length; i += 1) {
        const done = i < completed;
        ctx.save();
        if (done) {
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 10;
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#ffffff';
        } else {
          ctx.fillStyle = 'rgba(15, 18, 30, 0.92)';
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
        }
        ctx.lineWidth = done ? 2 : 1.5;
        ctx.beginPath();
        ctx.roundRect(cursorX, rowY - boxH * 0.5, boxW, boxH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = done ? '#111827' : '#fca5a5';
        ctx.fillText(dirs[i], cursorX + boxW * 0.5, rowY + 0.5);
        ctx.restore();
        cursorX += boxW + gap;
      }

      // Signo "+"
      ctx.fillStyle = allDirsReady ? '#fde047' : '#9ca3af';
      ctx.font = '900 15px Consolas, "Courier New", monospace';
      ctx.fillText('+', cursorX + plusW * 0.5, rowY + 0.5);
      cursorX += plusW + gap;

      // Botón final (R / U) — pulsa brillante cuando ya se completaron todas las direcciones
      const finalW = boxW + 6;
      const readyPulse = allDirsReady ? 0.65 + 0.35 * Math.sin(this.uiTick * 0.35) : 0;
      ctx.save();
      if (allDirsReady) {
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 14 * readyPulse;
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#fde047';
      } else {
        ctx.fillStyle = 'rgba(30, 12, 18, 0.92)';
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
      }
      ctx.lineWidth = allDirsReady ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.roundRect(cursorX, rowY - boxH * 0.5, finalW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = allDirsReady ? '#ffffff' : '#fde68a';
      ctx.fillText(finalKey, cursorX + finalW * 0.5, rowY + 0.5);
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.font = '800 14px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(finisherWindow.commandHint || '↓  ↓  →  +  R', W * 0.5, centerY + 30);
    }

    ctx.restore();
  }

  #drawFinisherIntroBanner(ctx, text, framesLeft) {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const alpha = Math.min(1, framesLeft / 12);
    const y = 132;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10, 3, 8, 0.82)';
    ctx.fillRect(W * 0.5 - 260, y - 24, 520, 48);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(W * 0.5 - 260, y - 26, 520, 3);
    ctx.fillRect(W * 0.5 - 260, y + 23, 520, 3);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px Impact, "Arial Black", "Segoe UI", sans-serif';
    ctx.strokeStyle = '#050505';
    ctx.lineWidth = 6;
    ctx.strokeText(text, W * 0.5, y);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(text, W * 0.5, y);
    ctx.restore();
  }

  #drawKenganFinishBanner(ctx, finisherCinematic) {
    const W = GAME_CONFIG.CANVAS_WIDTH;
    const age = Math.max(0, finisherCinematic.finishBannerAge || 0);
    const slamT = Math.min(1, age / 9);
    const scale = 1.48 - 0.48 * (1 - (1 - slamT) * (1 - slamT));
    const centerY = 172;
    const titleText = finisherCinematic.bannerTitle || 'KENGAN FINISH';

    ctx.save();
    ctx.fillStyle = 'rgba(5, 3, 10, 0.86)';
    ctx.fillRect(0, centerY - 56, W, 114);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, centerY - 58, W, 4);
    ctx.fillRect(0, centerY + 56, W, 4);

    ctx.save();
    ctx.translate(W * 0.5, centerY - 6);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 62px Impact, "Arial Black", "Segoe UI", sans-serif';

    // Sombra retro escalonada estilo arcade 90s
    ctx.fillStyle = '#450a0a';
    ctx.fillText(titleText, 6, 6);
    ctx.strokeStyle = '#050505';
    ctx.lineWidth = 9;
    ctx.strokeText(titleText, 0, 0);

    const grad = ctx.createLinearGradient(0, -30, 0, 30);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.35, '#f59e0b');
    grad.addColorStop(0.75, '#ef4444');
    grad.addColorStop(1, '#991b1b');
    ctx.fillStyle = grad;
    ctx.fillText(titleText, 0, 0);
    ctx.restore();

    if (finisherCinematic.finisherName) {
      ctx.textAlign = 'center';
      ctx.font = '800 14px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`★  ${finisherCinematic.finisherName.toUpperCase()}  ★`, W * 0.5, centerY + 38);
    }

    ctx.restore();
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

    // Degradado cálido/oscuro muy discreto en el borde inferior para nitidez de barras de energía
    const H = GAME_CONFIG.CANVAS_HEIGHT;
    ctx.save();
    const bottomShade = ctx.createLinearGradient(0, H - 74, 0, H);
    bottomShade.addColorStop(0, 'rgba(12, 8, 5, 0)');
    bottomShade.addColorStop(0.55, 'rgba(12, 8, 5, 0.36)');
    bottomShade.addColorStop(1, 'rgba(8, 6, 4, 0.64)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(0, H - 74, W, 74);
    ctx.restore();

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
      const trainingHint = f1?.finisher
        ? 'ENTRENAMIENTO · ESC: Pausa · R: Súper · T: Estado · F7: Probar Finisher'
        : 'ENTRENAMIENTO · ESC: Pausa · R: Súper · T: Estado · Saco Regen';
      const pillW = f1?.finisher ? 464 : 396;
      ctx.save();
      ctx.fillStyle = 'rgba(2, 132, 199, 0.18)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - pillW * 0.5, GAME_CONFIG.CANVAS_HEIGHT - 34, pillW, 22, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(trainingHint, W * 0.5, GAME_CONFIG.CANVAS_HEIGHT - 19);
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
    const isFull = ratio >= 0.999 && !fighter.activeSpecialState;
    const pulse = isFull ? 0.55 + 0.45 * Math.sin(this.uiTick * 0.18) : 0;

    ctx.save();
    ctx.fillStyle = '#0d1019';
    ctx.strokeStyle = fighter.activeSpecialState
      ? fighter.activeSpecialState.visuals.auraColor
      : isFull
        ? `rgba(251, 191, 36, ${0.65 + pulse * 0.35})`
        : '#334155';
    ctx.lineWidth = isFull ? 2.5 : 2;
    if (isFull) {
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8 + pulse * 8;
    }
    ctx.fillRect(x, y, w, h);

    const grad = ctx.createLinearGradient(x, y, x + w, y);
    if (isFull) {
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(0.55, '#fde047');
      grad.addColorStop(1, '#ef4444');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, '#38bdf8');
    }
    ctx.fillStyle = fighter.activeSpecialState
      ? fighter.activeSpecialState.visuals.auraColor
      : grad;

    if (isLeft) {
      ctx.fillRect(x, y, fillW, h);
    } else {
      ctx.fillRect(x + (w - fillW), y, fillW, h);
    }
    ctx.strokeRect(x, y, w, h);
    ctx.shadowBlur = 0;

    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillStyle = isFull ? '#fde68a' : '#e5e7eb';
    ctx.textAlign = isLeft ? 'left' : 'right';
    const labelX = isLeft ? x : x + w;
    const statusText = fighter.activeSpecialState
      ? `${fighter.activeSpecialState.name.toUpperCase()} (${fighter.activeSpecialState.remaining.toFixed(1)}s)`
      : isFull
        ? 'ENERGÍA 100% · SÚPER LISTO'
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
