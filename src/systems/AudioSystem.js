export class AudioSystem {
  constructor() {
    this.enabled = true;
    this.masterVolume = 0.85;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;

    this.rawBytesCache = new Map();
    this.decodedBufferCache = new Map();
    this.htmlAudioFallback = new Map();
    this.lastCueTimes = new Map();
    this.triggeredCount = 0;

    this.#bindAutoUnlock();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.enabled ? this.masterVolume : 0,
        this.ctx.currentTime
      );
    }
  }

  setVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol ?? 0.85)));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    }
  }

  hasFighterAudio(fighterConfig) {
    return Boolean(
      fighterConfig?.audio?.enabled &&
      fighterConfig?.audio?.cues &&
      Object.keys(fighterConfig.audio.cues).length > 0
    );
  }

  async preloadRoster(fighters = []) {
    const urls = new Set();
    for (const f of fighters) {
      if (!this.hasFighterAudio(f)) continue;
      for (const entry of Object.values(f.audio.cues)) {
        for (const layer of this.#normalizeLayers(entry)) {
          if (layer.src) urls.add(layer.src);
        }
      }
    }

    await Promise.all(
      [...urls].map(async (url) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const buf = await resp.arrayBuffer();
          this.rawBytesCache.set(url, buf);
          // Preparar también fallback HTMLAudio para el primer clic instantáneo
          const audioEl = new Audio(url);
          audioEl.preload = 'auto';
          this.htmlAudioFallback.set(url, audioEl);
        } catch {
          // Ignorar errores de red individuales sin romper el juego
        }
      })
    );
  }

  #normalizeLayers(cueEntry) {
    if (!cueEntry) return [];
    if (typeof cueEntry === 'string') {
      return [{ src: cueEntry, volume: 1, delay: 0, rate: 1, pitchJitter: 0.04 }];
    }
    if (Array.isArray(cueEntry)) {
      return cueEntry
        .map((item) =>
          typeof item === 'string'
            ? { src: item, volume: 1, delay: 0, rate: 1, pitchJitter: 0.04 }
            : {
                src: String(item.src || ''),
                volume: Number(item.volume ?? 1),
                delay: Math.max(0, Number(item.delay ?? 0)),
                rate: Math.max(0.5, Math.min(2, Number(item.rate ?? 1))),
                pitchJitter: Math.max(0, Math.min(0.2, Number(item.pitchJitter ?? 0.035)))
              }
        )
        .filter((x) => Boolean(x.src));
    }
    if (typeof cueEntry === 'object' && cueEntry.src) {
      return [
        {
          src: String(cueEntry.src),
          volume: Number(cueEntry.volume ?? 1),
          delay: Math.max(0, Number(cueEntry.delay ?? 0)),
          rate: Math.max(0.5, Math.min(2, Number(cueEntry.rate ?? 1))),
          pitchJitter: Math.max(0, Math.min(0.2, Number(cueEntry.pitchJitter ?? 0.035)))
        }
      ];
    }
    return [];
  }

  #bindAutoUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      const ctx = this.#ensureContext();
      if (ctx) {
        this.#decodePendingBuffers(ctx);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  #ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.masterVolume : 0;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async #decodeUrl(ctx, url) {
    if (this.decodedBufferCache.has(url)) {
      return this.decodedBufferCache.get(url);
    }
    let raw = this.rawBytesCache.get(url);
    if (!raw) {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      raw = await resp.arrayBuffer();
      this.rawBytesCache.set(url, raw);
    }
    // Clonar ArrayBuffer porque decodeAudioData transfiere/desacopla el buffer
    const copy = raw.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    this.decodedBufferCache.set(url, decoded);
    return decoded;
  }

  async #decodePendingBuffers(ctx) {
    for (const url of this.rawBytesCache.keys()) {
      if (!this.decodedBufferCache.has(url)) {
        this.#decodeUrl(ctx, url).catch(() => {});
      }
    }
  }

  #canTrigger(tag, minIntervalMs = 24) {
    const now = performance.now();
    const prev = this.lastCueTimes.get(tag) || 0;
    if (now - prev < minIntervalMs) return false;
    this.lastCueTimes.set(tag, now);
    return true;
  }

  playFighterCue(fighterConfig, cue) {
    if (!this.enabled || !this.hasFighterAudio(fighterConfig)) return false;

    const audioCfg = fighterConfig.audio;
    const entry = audioCfg.cues?.[cue];
    const layers = this.#normalizeLayers(entry);
    if (layers.length === 0) return false;

    const minGap = cue === 'dash' ? 65 : cue === 'hurt' ? 45 : 22;
    if (!this.#canTrigger(`${fighterConfig.id}:${cue}`, minGap)) return false;

    const fighterVol = Math.max(0.05, Math.min(1.5, Number(audioCfg.volume ?? 1)));
    const ctx = this.#ensureContext();

    for (const layer of layers) {
      this.#playLayer(ctx, layer, fighterVol);
    }

    this.triggeredCount += 1;
    return true;
  }

  async #playLayer(ctx, layer, fighterVol) {
    const jitter = layer.pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * layer.pitchJitter : 1;
    const finalRate = Math.max(0.5, Math.min(2.0, layer.rate * jitter));
    const finalGain = Math.max(0.02, Math.min(1.5, layer.volume * fighterVol));

    if (ctx && this.decodedBufferCache.has(layer.src)) {
      const buffer = this.decodedBufferCache.get(layer.src);
      this.#scheduleBuffer(ctx, buffer, layer.delay, finalGain, finalRate);
      return;
    }

    if (ctx) {
      try {
        const decoded = await this.#decodeUrl(ctx, layer.src);
        if (decoded) {
          this.#scheduleBuffer(ctx, decoded, layer.delay, finalGain, finalRate);
          return;
        }
      } catch {
        // Si falla decodeAudioData, caer al fallback HTMLAudio
      }
    }

    // Fallback inmediato con HTMLAudioElement
    const playFallback = () => {
      try {
        let base = this.htmlAudioFallback.get(layer.src);
        if (!base) {
          base = new Audio(layer.src);
          this.htmlAudioFallback.set(layer.src, base);
        }
        const clone = base.cloneNode();
        clone.volume = Math.max(0, Math.min(1, this.masterVolume * finalGain));
        clone.playbackRate = finalRate;
        clone.play().catch(() => {});
      } catch {
        // Ignorar bloqueo de autoplay si aún no hubo gesto del usuario
      }
    };

    if (layer.delay > 0) {
      setTimeout(playFallback, Math.round(layer.delay * 1000));
    } else {
      playFallback();
    }
  }

  #scheduleBuffer(ctx, buffer, delaySec, gainVal, playbackRate) {
    const startAt = ctx.currentTime + Math.max(0, delaySec);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, startAt);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(gainVal, startAt);

    src.connect(gainNode);
    gainNode.connect(this.compressor || this.masterGain);
    src.start(startAt);
  }

  playCombatEvent(ev) {
    if (!this.enabled || !ev) return;

    const attackerCfg = ev.attacker?.config || null;
    const defenderCfg = ev.defender?.config || null;
    const attackerHasAudio = this.hasFighterAudio(attackerCfg);
    const defenderHasAudio = this.hasFighterAudio(defenderCfg);

    if (!attackerHasAudio && !defenderHasAudio) return;

    if (ev.type === 'block') {
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, 'parry_block');
      } else if (attackerHasAudio) {
        this.playFighterCue(attackerCfg, 'blade_blocked');
      }
      return;
    }

    if (ev.type === 'throw') {
      if (attackerHasAudio) {
        this.playFighterCue(attackerCfg, 'hit_throw');
      }
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, 'hurt');
      }
      return;
    }

    if (ev.type === 'armor' || ev.type === 'counter') {
      if (attackerHasAudio) {
        this.playFighterCue(attackerCfg, 'parry_block');
      }
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, 'hurt');
      }
      return;
    }

    if (ev.type === 'hit' || ev.type === 'ko') {
      if (attackerHasAudio) {
        const hitCue =
          ev.attackKey === 'super'
            ? 'hit_super'
            : ev.attackKey === 'special'
              ? 'hit_special'
              : ev.attackKey === 'heavy'
                ? 'hit_heavy'
                : 'hit_light';
        this.playFighterCue(attackerCfg, hitCue);
      }
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, ev.type === 'ko' ? 'ko' : 'hurt');
      }
      if (ev.type === 'ko' && attackerHasAudio && !defenderHasAudio) {
        this.playFighterCue(attackerCfg, 'ko_finisher');
      }
    }
  }
}
