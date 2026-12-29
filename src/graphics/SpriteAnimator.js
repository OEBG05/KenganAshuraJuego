export class SpriteAnimator {
  constructor(spriteConfig, cleanedSheet, extraSheets = {}) {
    this.config = spriteConfig;
    this.sheet = cleanedSheet;
    this.extraSheets = extraSheets || {};
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.width = 512;
    this.fxCanvas.height = 512;
    this.fxCtx = this.fxCanvas.getContext('2d');
  }

  setSheet(cleanedSheet, extraSheets = {}) {
    this.sheet = cleanedSheet;
    this.extraSheets = extraSheets || {};
  }

  #resolveSheetForRect(rect) {
    const key = rect?.sheet;
    if (key && key !== 'main' && this.extraSheets?.[key]?.canvas) {
      return this.extraSheets[key];
    }
    return this.sheet;
  }

  resolveFrameRect(animKey, stateFrame, activeStateId = null, fighter = null) {
    const framesMap = this.config?.frames || {};
    const stateVariantKey = activeStateId ? `${animKey}_${activeStateId}` : null;
    const entry =
      (stateVariantKey && framesMap[stateVariantKey]) ||
      framesMap[animKey] ||
      framesMap.idle;
    if (!entry) return null;

    if (Array.isArray(entry.rects) && entry.rects.length > 0) {
      let idx = 0;

      // Control directo por índice de paso durante cinemática de Finisher (F1..F12) y pose final fija
      if (animKey === 'finisher' && fighter) {
        if (fighter.holdFinisherEndPose) {
          idx = entry.rects.length - 1;
        } else if (Number.isInteger(fighter.finisherFrameIndex)) {
          idx = Math.max(0, Math.min(entry.rects.length - 1, fighter.finisherFrameIndex));
        }
      } else if (entry.byVerticalVelocity && fighter && entry.rects.length >= 4) {
        const vy = Number(fighter.vy ?? 0);
        if (stateFrame < 4) {
          idx = 0; // Impulso inicial
        } else if (vy < -5.5) {
          idx = 1; // Ascenso
        } else if (vy <= 5.5) {
          idx = 2; // Cumbre / giro en el aire
        } else {
          idx = Math.min(entry.rects.length - 1, 3); // Descenso
        }
      } else {
        const fps = Number(entry.fps ?? 10);
        const step = Math.max(1, Math.round(60 / Math.max(1, fps)));
        const rawIdx = Math.floor(stateFrame / step);
        idx = entry.loop !== false
          ? rawIdx % entry.rects.length
          : Math.min(rawIdx, entry.rects.length - 1);
      }

      const chosen = entry.rects[idx];
      if (entry.sheet && !chosen.sheet) {
        return { ...chosen, sheet: entry.sheet };
      }
      return chosen;
    }

    const count = Math.max(1, Number(entry.count ?? 1));
    const fps = Number(entry.fps ?? 10);
    const step = Math.max(1, Math.round(60 / Math.max(1, fps)));
    const rawIdx = Math.floor(stateFrame / step);
    const idx = entry.loop !== false ? rawIdx % count : Math.min(rawIdx, count - 1);

    return {
      sheet: entry.sheet || 'main',
      x: Number(entry.x ?? 0) + idx * Number(entry.width ?? 96),
      y: Number(entry.y ?? 0),
      width: Number(entry.width ?? 96),
      height: Number(entry.height ?? 96),
      anchorX: entry.anchorX,
      anchorY: entry.anchorY,
      offsetX: Number(entry.offsetX ?? 0),
      offsetY: Number(entry.offsetY ?? 0)
    };
  }

  #prepareTintedSubCanvas(sourceSheet, rect, tintColor, tintOpacity) {
    if (this.fxCanvas.width < rect.width || this.fxCanvas.height < rect.height) {
      this.fxCanvas.width = Math.max(this.fxCanvas.width, rect.width);
      this.fxCanvas.height = Math.max(this.fxCanvas.height, rect.height);
    }

    const fxCtx = this.fxCtx;
    fxCtx.save();
    fxCtx.clearRect(0, 0, rect.width, rect.height);
    fxCtx.globalCompositeOperation = 'source-over';
    fxCtx.globalAlpha = 1;
    fxCtx.drawImage(
      sourceSheet.canvas,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      0,
      0,
      rect.width,
      rect.height
    );

    if (Array.isArray(rect.maskOut)) {
      for (const m of rect.maskOut) {
        fxCtx.clearRect(m.x, m.y, m.width, m.height);
      }
    }

    if (tintColor && tintOpacity > 0) {
      fxCtx.globalCompositeOperation = 'source-atop';
      fxCtx.globalAlpha = tintOpacity;
      fxCtx.fillStyle = tintColor;
      fxCtx.fillRect(0, 0, rect.width, rect.height);
    }
    fxCtx.restore();
    return this.fxCanvas;
  }

  drawAfterimage(ctx, ghost) {
    if (!this.sheet || !this.sheet.canvas) return false;
    const rect = this.resolveFrameRect(ghost.animKey || 'idle', ghost.stateFrame || 0, ghost.activeStateId || null);
    if (!rect) return false;
    const activeSheet = this.#resolveSheetForRect(rect);
    if (!activeSheet || !activeSheet.canvas) return false;

    const baseScale = Number(this.config?.scale ?? 1.75);
    const scale = Number(rect.scale ?? baseScale);
    const anchorX = Number(rect.anchorX ?? this.config?.anchor?.x ?? 0.5);
    const anchorY = Number(rect.anchorY ?? this.config?.anchor?.y ?? 1);
    const defaultFacing = this.config?.defaultFacing === -1 ? -1 : 1;

    const drawW = rect.width * scale;
    const drawH = rect.height * scale;
    const dx = Math.round(-drawW * anchorX + (rect.offsetX || 0) * scale);
    const dy = Math.round(-drawH * anchorY + (rect.offsetY || 0) * scale);

    const tinted = this.#prepareTintedSubCanvas(activeSheet, rect, ghost.color || '#ef4444', 0.72);
    const lifeRatio = Math.max(0, ghost.life / ghost.maxLife);

    ctx.save();
    ctx.translate(Math.round(ghost.x), Math.round(ghost.y));
    ctx.scale(ghost.facing * defaultFacing, 1);

    if (scale < 1) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }

    ctx.globalAlpha = lifeRatio * (ghost.maxAlpha ?? 0.45);
    ctx.shadowColor = ghost.color || '#ef4444';
    ctx.shadowBlur = 12;
    ctx.drawImage(tinted, 0, 0, rect.width, rect.height, dx, dy, drawW, drawH);
    ctx.restore();
    return true;
  }

  draw(ctx, fighter, animKey, stateFrame, options = {}) {
    if (!this.sheet || !this.sheet.canvas) return false;
    const { impactMode = false } = options;

    const activeState = fighter.activeSpecialState;
    const activeStateId = activeState?.id || null;
    const rect = this.resolveFrameRect(animKey, stateFrame, activeStateId, fighter);
    if (!rect) return false;

    const activeSheet = this.#resolveSheetForRect(rect);
    if (!activeSheet || !activeSheet.canvas) return false;

    const baseScale = Number(this.config?.scale ?? 1.75);
    const scale = Number(rect.scale ?? baseScale);
    const anchorX = Number(rect.anchorX ?? this.config?.anchor?.x ?? 0.5);
    const anchorY = Number(rect.anchorY ?? this.config?.anchor?.y ?? 1);
    const defaultFacing = this.config?.defaultFacing === -1 ? -1 : 1;

    const drawW = rect.width * scale;
    const drawH = rect.height * scale;
    const dx = Math.round(-drawW * anchorX + (rect.offsetX || 0) * scale);
    const dy = Math.round(-drawH * anchorY + (rect.offsetY || 0) * scale);

    const vfx = activeState?.visualEffects;
    const isFinisherPose = animKey === 'finisher';
    const useTint =
      !impactMode &&
      !isFinisherPose &&
      Boolean(vfx?.spriteTint?.enabled && vfx.spriteTint.opacity > 0);
    const useSubCanvas = useTint || Array.isArray(rect.maskOut);
    const sourceCanvas = useSubCanvas
      ? this.#prepareTintedSubCanvas(
          activeSheet,
          rect,
          useTint ? vfx.spriteTint.color : null,
          useTint ? vfx.spriteTint.opacity : 0
        )
      : activeSheet.canvas;
    const sx = useSubCanvas ? 0 : rect.x;
    const sy = useSubCanvas ? 0 : rect.y;

    ctx.save();
    ctx.translate(Math.round(fighter.x), Math.round(fighter.y));
    ctx.scale(fighter.facing * defaultFacing, 1);

    if (scale < 1) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }

    if (!impactMode) {
      if (vfx?.aura?.enabled && vfx.aura.glowBlur > 0) {
        const tick = fighter.effectTick || stateFrame;
        const pulse = 0.5 + 0.5 * Math.sin(tick * vfx.aura.pulseSpeed);
        const outerBlur = vfx.aura.glowBlur * (0.85 + 0.4 * pulse);

        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.82 * vfx.aura.intensity);
        ctx.shadowColor = vfx.aura.secondaryColor || vfx.aura.color;
        ctx.shadowBlur = outerBlur;
        ctx.drawImage(sourceCanvas, sx, sy, rect.width, rect.height, dx, dy, drawW, drawH);
        ctx.restore();

        ctx.shadowColor = vfx.aura.color;
        ctx.shadowBlur = Math.max(6, vfx.aura.glowBlur * 0.5);
      } else if (fighter.hasActiveSuperArmor()) {
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 14;
      }

      if (fighter.flashFrames > 0) {
        ctx.filter = 'brightness(1.75) saturate(1.25)';
      }
    }

    ctx.drawImage(sourceCanvas, sx, sy, rect.width, rect.height, dx, dy, drawW, drawH);

    ctx.restore();
    return true;
  }
}
