export class AudioSystem {
  constructor() {
    this.enabled = true;
    this.masterVolume = 0.88;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;

    this.rawBytesCache = new Map();
    this.decodedBufferCache = new Map();
    this.trimOffsetCache = new Map();
    this.htmlAudioFallback = new Map();
    this.lastCueTimes = new Map();
    this.lastPoolChoice = new Map();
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
    this.masterVolume = Math.max(0, Math.min(1, Number(vol ?? 0.88)));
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
        this.#collectUrls(entry, urls);
      }
    }

    await Promise.all(
      [...urls].map(async (url) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const buf = await resp.arrayBuffer();
          this.rawBytesCache.set(url, buf);
          const audioEl = new Audio(url);
          audioEl.preload = 'auto';
          this.htmlAudioFallback.set(url, audioEl);
        } catch {
          // Ignorar fallos individuales de red
        }
      })
    );
  }

  #collectUrls(node, outSet) {
    if (!node) return;
    if (typeof node === 'string') {
      outSet.add(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) this.#collectUrls(item, outSet);
      return;
    }
    if (typeof node === 'object') {
      if (node.src) outSet.add(String(node.src));
      if (Array.isArray(node.pool)) {
        for (const p of node.pool) this.#collectUrls(p, outSet);
      }
      if (Array.isArray(node.layers)) {
        for (const l of node.layers) this.#collectUrls(l, outSet);
      }
    }
  }

  #pickFromPool(poolKey, pool) {
    if (!Array.isArray(pool) || pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    const prevIdx = this.lastPoolChoice.get(poolKey) ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === prevIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.lastPoolChoice.set(poolKey, idx);
    return pool[idx];
  }

  #resolveLayers(cueEntry, poolNamespace) {
    if (!cueEntry) return [];
    if (typeof cueEntry === 'string') {
      return [this.#normalizeSingleLayer({ src: cueEntry })];
    }
    if (Array.isArray(cueEntry)) {
      const out = [];
      cueEntry.forEach((item, idx) => {
        out.push(...this.#resolveLayers(item, `${poolNamespace}:${idx}`));
      });
      return out;
    }
    if (typeof cueEntry === 'object') {
      if (cueEntry.chance !== undefined && Math.random() > Number(cueEntry.chance)) {
        return [];
      }
      if (Array.isArray(cueEntry.pool)) {
        const picked = this.#pickFromPool(poolNamespace, cueEntry.pool);
        if (!picked) return [];
        const baseOverrides = {
          volume: cueEntry.volume,
          delay: cueEntry.delay,
          rate: cueEntry.rate,
          pitchJitter: cueEntry.pitchJitter,
          maxDuration: cueEntry.maxDuration
        };
        const resolved = this.#resolveLayers(picked, `${poolNamespace}:p`);
        return resolved.map((layer) => ({
          ...layer,
          volume: baseOverrides.volume !== undefined ? layer.volume * Number(baseOverrides.volume) : layer.volume,
          delay: baseOverrides.delay !== undefined ? layer.delay + Math.max(0, Number(baseOverrides.delay)) : layer.delay,
          rate: baseOverrides.rate !== undefined ? layer.rate * Number(baseOverrides.rate) : layer.rate,
          pitchJitter: baseOverrides.pitchJitter !== undefined ? Number(baseOverrides.pitchJitter) : layer.pitchJitter,
          maxDuration: baseOverrides.maxDuration !== undefined ? Number(baseOverrides.maxDuration) : layer.maxDuration
        }));
      }
      if (Array.isArray(cueEntry.layers)) {
        return this.#resolveLayers(cueEntry.layers, `${poolNamespace}:L`);
      }
      if (cueEntry.src) {
        return [this.#normalizeSingleLayer(cueEntry)];
      }
    }
    return [];
  }

  #normalizeSingleLayer(obj) {
    return {
      src: String(obj.src || ''),
      volume: Number(obj.volume ?? 1),
      delay: Math.max(0, Number(obj.delay ?? 0)),
      rate: Math.max(0.55, Math.min(1.85, Number(obj.rate ?? 1))),
      pitchJitter: Math.max(0, Math.min(0.18, Number(obj.pitchJitter ?? 0.035))),
      maxDuration: obj.maxDuration ? Math.max(0.06, Number(obj.maxDuration)) : null
    };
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

      // Compresor/limitador estilo arcade para que los golpes suenen con mucha pegada sin saturar
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.0015;
      this.compressor.release.value = 0.12;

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

  #computeLeadingSilenceOffset(audioBuffer) {
    if (!audioBuffer || audioBuffer.numberOfChannels === 0) return 0;
    const data = audioBuffer.getChannelData(0);
    const sr = audioBuffer.sampleRate || 44100;
    const maxScan = Math.min(data.length, Math.floor(sr * 0.35));
    const threshold = 0.022;

    for (let i = 0; i < maxScan; i += 1) {
      if (Math.abs(data[i]) >= threshold) {
        // Retroceder 2ms antes del transiente para conservar todo el ataque del golpe
        return Math.max(0, i / sr - 0.002);
      }
    }
    return 0;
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
    const copy = raw.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    this.decodedBufferCache.set(url, decoded);
    this.trimOffsetCache.set(url, this.#computeLeadingSilenceOffset(decoded));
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
    if (!entry) return false;

    const minGap = cue === 'dash' ? 70 : cue === 'hurt' ? 55 : 22;
    const cueTag = `${fighterConfig.id}:${cue}`;
    if (!this.#canTrigger(cueTag, minGap)) return false;

    const layers = this.#resolveLayers(entry, cueTag);
    if (layers.length === 0) return false;

    const fighterVol = Math.max(0.05, Math.min(1.5, Number(audioCfg.volume ?? 1)));
    const ctx = this.#ensureContext();

    for (const layer of layers) {
      if (layer.src) {
        this.#playLayer(ctx, layer, fighterVol);
      }
    }

    this.triggeredCount += 1;
    return true;
  }

  async #playLayer(ctx, layer, fighterVol) {
    const jitter = layer.pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * layer.pitchJitter : 1;
    const finalRate = Math.max(0.55, Math.min(1.85, layer.rate * jitter));
    const finalGain = Math.max(0.02, Math.min(1.6, layer.volume * fighterVol));

    if (ctx && this.decodedBufferCache.has(layer.src)) {
      const buffer = this.decodedBufferCache.get(layer.src);
      const trimOffset = this.trimOffsetCache.get(layer.src) || 0;
      this.#scheduleBuffer(ctx, buffer, trimOffset, layer.delay, finalGain, finalRate, layer.maxDuration);
      return;
    }

    if (ctx) {
      try {
        const decoded = await this.#decodeUrl(ctx, layer.src);
        if (decoded) {
          const trimOffset = this.trimOffsetCache.get(layer.src) || 0;
          this.#scheduleBuffer(ctx, decoded, trimOffset, layer.delay, finalGain, finalRate, layer.maxDuration);
          return;
        }
      } catch {
        // Caer a HTMLAudioElement si decodeAudioData falla
      }
    }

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
        // Ignorar bloqueo antes del primer gesto
      }
    };

    if (layer.delay > 0) {
      setTimeout(playFallback, Math.round(layer.delay * 1000));
    } else {
      playFallback();
    }
  }

  #scheduleBuffer(ctx, buffer, trimOffset, delaySec, gainVal, playbackRate, maxDuration = null) {
    const startAt = ctx.currentTime + Math.max(0, delaySec);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, startAt);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(gainVal, startAt);

    src.connect(gainNode);
    gainNode.connect(this.compressor || this.masterGain);

    const remainingBufferSec = Math.max(0.05, (buffer.duration - trimOffset) / playbackRate);
    if (maxDuration && maxDuration < remainingBufferSec) {
      const fadeStart = startAt + Math.max(0.03, maxDuration - 0.08);
      const stopAt = startAt + maxDuration;
      gainNode.gain.setValueAtTime(gainVal, fadeStart);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      src.start(startAt, trimOffset);
      src.stop(stopAt + 0.01);
    } else {
      src.start(startAt, trimOffset);
    }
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
