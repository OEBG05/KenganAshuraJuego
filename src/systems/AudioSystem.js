const AUDIO_MUTED_STORAGE_KEY = 'kengan_audio_muted';
const AUDIO_VOLUME_STORAGE_KEY = 'kengan_audio_volume';

export class AudioSystem {
  constructor() {
    this.enabled = true;
    this.masterVolume = 0.88;
    this.#loadPreferences();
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
    this.unlocked = false;
    this._unlockHandler = null;
    this._noiseBuffer = null;

    this.#bindAutoUnlock();
  }

  #loadPreferences() {
    try {
      const savedMuted = window.localStorage?.getItem(AUDIO_MUTED_STORAGE_KEY);
      if (savedMuted === '1' || savedMuted === 'true') {
        this.enabled = false;
      } else if (savedMuted === '0' || savedMuted === 'false') {
        this.enabled = true;
      }
      const savedVol = window.localStorage?.getItem(AUDIO_VOLUME_STORAGE_KEY);
      if (savedVol !== null && savedVol !== '') {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) {
          this.masterVolume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  #savePreferences() {
    try {
      window.localStorage?.setItem(AUDIO_MUTED_STORAGE_KEY, this.enabled ? '0' : '1');
      window.localStorage?.setItem(AUDIO_VOLUME_STORAGE_KEY, String(Number(this.masterVolume.toFixed(2))));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  isEnabled() {
    return this.enabled;
  }

  getVolume() {
    return this.masterVolume;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.#savePreferences();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.enabled ? this.masterVolume : 0,
        this.ctx.currentTime
      );
    }
    if (this.enabled) {
      if (this.ctx?.state === 'suspended') {
        this.unlock();
      } else if (!this.unlocked && !this._unlockHandler) {
        this.#bindAutoUnlock();
      }
    }
  }

  setVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol ?? 0.88)));
    this.#savePreferences();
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

    if (this.ctx && this.ctx.state === 'running') {
      this.#decodePendingBuffers(this.ctx);
    }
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
    if (typeof window === 'undefined' || this._unlockHandler) return;
    this._unlockHandler = () => {
      this.unlock();
    };
    const events = ['pointerdown', 'click', 'keydown', 'touchstart'];
    for (const ev of events) {
      window.addEventListener(ev, this._unlockHandler, { capture: true, passive: true });
    }
  }

  #unbindAutoUnlock() {
    if (typeof window === 'undefined' || !this._unlockHandler) return;
    const events = ['pointerdown', 'click', 'keydown', 'touchstart'];
    for (const ev of events) {
      window.removeEventListener(ev, this._unlockHandler, { capture: true });
    }
    this._unlockHandler = null;
  }

  async unlock() {
    if (!this.enabled) return null;
    const ctx = this.#ensureContext(false);
    if (!ctx) return null;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return ctx;
      }
    }

    if (ctx.state === 'running') {
      if (!this.unlocked) {
        this.unlocked = true;
        try {
          // Pulso silencioso de 1 muestra para garantizar el desbloqueo de hardware
          const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // Ignorar si el navegador ya desbloqueó el contexto
        }
        this.#unbindAutoUnlock();
      }
      this.#decodePendingBuffers(ctx);
    }

    return ctx;
  }

  #ensureContext(autoResume = true) {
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
    if (autoResume && this.ctx.state === 'suspended') {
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

  playUiCue(cue = 'ui_nav') {
    if (!this.enabled || !cue) return false;
    if (!this.#canTrigger(`ui:${cue}`, 35)) return false;
    this.#playRetroSynthCue(cue);
    this.triggeredCount += 1;
    return true;
  }

  playSystemCue(cue) {
    if (!this.enabled || !cue) return false;
    if (!this.#canTrigger(`sys:${cue}`, 18)) return false;
    this.#playRetroSynthCue(cue);
    this.triggeredCount += 1;
    return true;
  }

  playFighterCue(fighterConfig, cue) {
    if (!this.enabled || !cue) return false;

    const minGap =
      cue === 'round_intro'
        ? 250
        : cue === 'victory'
          ? 300
          : cue === 'dash'
            ? 70
            : cue === 'hurt'
              ? 55
              : 22;

    if (this.hasFighterAudio(fighterConfig)) {
      const audioCfg = fighterConfig.audio;
      const entry = audioCfg.cues?.[cue];
      if (entry) {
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
    }

    // Respaldo retro 16-bit para luchadores sin bloque "audio" (o cues no definidos)
    const throttleKey =
      cue === 'round_intro' || cue === 'victory'
        ? `synth:${cue}`
        : `${fighterConfig?.id || 'synth'}:${cue}`;
    if (!this.#canTrigger(throttleKey, minGap)) return false;

    this.#playRetroSynthCue(cue);
    this.triggeredCount += 1;
    return true;
  }

  async #playLayer(ctx, layer, fighterVol) {
    const jitter = layer.pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * layer.pitchJitter : 1;
    const finalRate = Math.max(0.55, Math.min(1.85, layer.rate * jitter));
    const finalGain = Math.max(0.02, Math.min(1.6, layer.volume * fighterVol));

    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Si sigue suspendido (sin gesto del usuario), caerá al fallback HTMLAudio
      }
    }

    if (ctx && ctx.state === 'running' && this.decodedBufferCache.has(layer.src)) {
      const buffer = this.decodedBufferCache.get(layer.src);
      const trimOffset = this.trimOffsetCache.get(layer.src) || 0;
      this.#scheduleBuffer(ctx, buffer, trimOffset, layer.delay, finalGain, finalRate, layer.maxDuration);
      return;
    }

    if (ctx && ctx.state === 'running') {
      try {
        const decoded = await this.#decodeUrl(ctx, layer.src);
        if (decoded && ctx.state === 'running') {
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

  #getNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
    return buffer;
  }

  #synthTone(ctx, { type = 'triangle', freqStart, freqEnd = null, startAt, duration, gainPeak = 0.25, gainEnd = 0.0001 }) {
    const dest = this.compressor || this.masterGain;
    if (!dest) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;

    const safeStart = Math.max(20, freqStart);
    osc.frequency.setValueAtTime(safeStart, startAt);
    if (freqEnd !== null && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startAt + duration);
    }

    const attack = Math.min(0.006, duration * 0.2);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainEnd), startAt + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.02);
  }

  #synthNoise(ctx, { filterType = 'bandpass', freqStart = 1200, freqEnd = null, q = 1.2, startAt, duration, gainPeak = 0.22, gainEnd = 0.0001 }) {
    const dest = this.compressor || this.masterGain;
    if (!dest) return;

    const src = ctx.createBufferSource();
    src.buffer = this.#getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startAt);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startAt);
    if (freqEnd !== null && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
    }

    const gain = ctx.createGain();
    const attack = Math.min(0.005, duration * 0.2);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainEnd), startAt + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startAt);
    src.stop(startAt + duration + 0.02);
  }

  async #playRetroSynthCue(cue) {
    if (!this.enabled) return;
    const ctx = this.#ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const jitter = (pct = 0.06) => 1 + (Math.random() * 2 - 1) * pct;

    switch (cue) {
      case 'select': {
        this.#synthTone(ctx, { type: 'square', freqStart: 523.25, freqEnd: 523.25, startAt: now, duration: 0.045, gainPeak: 0.14 });
        this.#synthTone(ctx, { type: 'square', freqStart: 783.99, freqEnd: 783.99, startAt: now + 0.042, duration: 0.08, gainPeak: 0.16 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 1046.5, freqEnd: 1046.5, startAt: now + 0.042, duration: 0.09, gainPeak: 0.1 });
        return;
      }

      case 'ui_nav': {
        this.#synthTone(ctx, { type: 'square', freqStart: 440, freqEnd: 587.33, startAt: now, duration: 0.048, gainPeak: 0.1 });
        return;
      }

      case 'ui_confirm': {
        this.#synthTone(ctx, { type: 'square', freqStart: 523.25, freqEnd: 523.25, startAt: now, duration: 0.055, gainPeak: 0.14 });
        this.#synthTone(ctx, { type: 'square', freqStart: 659.25, freqEnd: 659.25, startAt: now + 0.05, duration: 0.06, gainPeak: 0.15 });
        this.#synthTone(ctx, { type: 'square', freqStart: 1046.5, freqEnd: 1046.5, startAt: now + 0.105, duration: 0.13, gainPeak: 0.17 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 523.25, freqEnd: 523.25, startAt: now + 0.105, duration: 0.14, gainPeak: 0.12 });
        return;
      }

      case 'round_intro': {
        // Campana / gong corto de arena marcial
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2400, freqEnd: 900, q: 2.0, startAt: now, duration: 0.07, gainPeak: 0.24 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 220, freqEnd: 214, startAt: now, duration: 0.56, gainPeak: 0.28 });
        this.#synthTone(ctx, { type: 'square', freqStart: 334, freqEnd: 326, startAt: now, duration: 0.38, gainPeak: 0.12 });
        this.#synthTone(ctx, { type: 'sine', freqStart: 556, freqEnd: 548, startAt: now, duration: 0.45, gainPeak: 0.15 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 882, freqEnd: 868, startAt: now, duration: 0.28, gainPeak: 0.09 });
        return;
      }

      case 'swing_light': {
        const j = jitter(0.06);
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1900 * j, freqEnd: 720 * j, q: 1.8, startAt: now, duration: 0.085, gainPeak: 0.2 });
        return;
      }

      case 'swing_heavy': {
        const j = jitter(0.06);
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1150 * j, freqEnd: 320 * j, q: 1.4, startAt: now, duration: 0.14, gainPeak: 0.26 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 210 * j, freqEnd: 82 * j, startAt: now, duration: 0.11, gainPeak: 0.12 });
        return;
      }

      case 'swing_special': {
        const j = jitter(0.06);
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1750 * j, freqEnd: 420 * j, q: 1.5, startAt: now, duration: 0.16, gainPeak: 0.27 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 340 * j, freqEnd: 130 * j, startAt: now, duration: 0.14, gainPeak: 0.12 });
        return;
      }

      case 'swing_throw': {
        const j = jitter(0.06);
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1400 * j, freqEnd: 620 * j, q: 1.6, startAt: now, duration: 0.085, gainPeak: 0.2 });
        this.#synthTone(ctx, { type: 'square', freqStart: 240 * j, freqEnd: 120 * j, startAt: now, duration: 0.065, gainPeak: 0.1 });
        return;
      }

      case 'swing_super': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 240 * j, freqEnd: 620 * j, startAt: now, duration: 0.11, gainPeak: 0.15 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2200 * j, freqEnd: 300 * j, q: 1.2, startAt: now + 0.04, duration: 0.2, gainPeak: 0.3 });
        return;
      }

      case 'hit_light': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 175 * j, freqEnd: 56 * j, startAt: now, duration: 0.085, gainPeak: 0.34 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 1500 * j, freqEnd: 700 * j, q: 1.0, startAt: now, duration: 0.05, gainPeak: 0.24 });
        return;
      }

      case 'hit_heavy': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 145 * j, freqEnd: 42 * j, startAt: now, duration: 0.14, gainPeak: 0.42 });
        this.#synthTone(ctx, { type: 'square', freqStart: 195 * j, freqEnd: 55 * j, startAt: now, duration: 0.09, gainPeak: 0.16 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1350 * j, freqEnd: 450 * j, q: 0.9, startAt: now, duration: 0.085, gainPeak: 0.32 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2200 * j, freqEnd: 1100 * j, q: 1.0, startAt: now, duration: 0.055, gainPeak: 0.22 });
        return;
      }

      case 'hit_throw': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 120 * j, freqEnd: 34 * j, startAt: now, duration: 0.19, gainPeak: 0.45 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 620 * j, freqEnd: 150 * j, q: 1.1, startAt: now, duration: 0.17, gainPeak: 0.34 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 1800 * j, freqEnd: 900 * j, q: 1.0, startAt: now, duration: 0.045, gainPeak: 0.18 });
        return;
      }

      case 'hit_special': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 155 * j, freqEnd: 38 * j, startAt: now, duration: 0.17, gainPeak: 0.44 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 460 * j, freqEnd: 95 * j, startAt: now, duration: 0.1, gainPeak: 0.2 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1850 * j, freqEnd: 520 * j, q: 0.85, startAt: now, duration: 0.11, gainPeak: 0.34 });
        return;
      }

      case 'hit_super': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 130 * j, freqEnd: 30 * j, startAt: now, duration: 0.26, gainPeak: 0.48 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 540 * j, freqEnd: 78 * j, startAt: now, duration: 0.16, gainPeak: 0.24 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2100 * j, freqEnd: 360 * j, q: 0.8, startAt: now, duration: 0.16, gainPeak: 0.38 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2500 * j, freqEnd: 900 * j, q: 1.0, startAt: now + 0.045, duration: 0.09, gainPeak: 0.26 });
        return;
      }

      case 'parry': {
        const j = jitter(0.03);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 580 * j, freqEnd: 1180 * j, startAt: now, duration: 0.11, gainPeak: 0.3 });
        this.#synthTone(ctx, { type: 'sine', freqStart: 1320 * j, freqEnd: 1760 * j, startAt: now + 0.015, duration: 0.16, gainPeak: 0.24 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2400 * j, freqEnd: 1100 * j, q: 2.2, startAt: now, duration: 0.08, gainPeak: 0.22 });
        return;
      }

      case 'parry_block':
      case 'blade_blocked': {
        const j = jitter(0.05);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 260 * j, freqEnd: 110 * j, startAt: now, duration: 0.065, gainPeak: 0.26 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 850 * j, freqEnd: 260 * j, q: 1.2, startAt: now, duration: 0.065, gainPeak: 0.22 });
        return;
      }

      case 'dash': {
        const j = jitter(0.05);
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 900 * j, freqEnd: 2300 * j, q: 1.5, startAt: now, duration: 0.055, gainPeak: 0.18 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2100 * j, freqEnd: 550 * j, q: 1.3, startAt: now + 0.035, duration: 0.08, gainPeak: 0.16 });
        return;
      }

      case 'jump': {
        this.#synthTone(ctx, { type: 'triangle', freqStart: 175, freqEnd: 420, startAt: now, duration: 0.09, gainPeak: 0.18 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1200, freqEnd: 2000, q: 1.4, startAt: now, duration: 0.055, gainPeak: 0.1 });
        return;
      }

      case 'special_state': {
        // Subida de poder / aura al presionar T
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 185, freqEnd: 740, startAt: now, duration: 0.34, gainPeak: 0.17 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 277.5, freqEnd: 1110, startAt: now + 0.03, duration: 0.32, gainPeak: 0.16 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 620, freqEnd: 2800, q: 1.6, startAt: now, duration: 0.32, gainPeak: 0.2 });
        return;
      }

      case 'hurt': {
        const j = jitter(0.06);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 215 * j, freqEnd: 105 * j, startAt: now, duration: 0.07, gainPeak: 0.14 });
        return;
      }

      case 'ko':
      case 'ko_finisher': {
        // Estruendo dramático de KO
        this.#synthTone(ctx, { type: 'triangle', freqStart: 135, freqEnd: 26, startAt: now, duration: 0.48, gainPeak: 0.5 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 220, freqEnd: 42, startAt: now, duration: 0.34, gainPeak: 0.22 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1100, freqEnd: 120, q: 0.9, startAt: now, duration: 0.52, gainPeak: 0.4 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 95, freqEnd: 28, startAt: now + 0.11, duration: 0.36, gainPeak: 0.28 });
        return;
      }

      case 'victory': {
        // Acorde corto triunfal estilo SNES (Do mayor arpegiado)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const t = now + idx * 0.075;
          const dur = idx === notes.length - 1 ? 0.34 : 0.16;
          this.#synthTone(ctx, { type: 'square', freqStart: freq, freqEnd: freq, startAt: t, duration: dur, gainPeak: 0.13 });
          this.#synthTone(ctx, { type: 'triangle', freqStart: freq * 0.5, freqEnd: freq * 0.5, startAt: t, duration: dur, gainPeak: 0.12 });
        });
        return;
      }

      case 'finish_him': {
        // Gong ominoso + golpe dramático arcade para ¡ACÁBALO!
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1900, freqEnd: 320, q: 1.5, startAt: now, duration: 0.22, gainPeak: 0.32 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 146.83, freqEnd: 73.42, startAt: now, duration: 0.52, gainPeak: 0.28 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 220, freqEnd: 110, startAt: now + 0.04, duration: 0.48, gainPeak: 0.32 });
        this.#synthTone(ctx, { type: 'square', freqStart: 440, freqEnd: 293.66, startAt: now + 0.09, duration: 0.36, gainPeak: 0.16 });
        return;
      }

      case 'finisher_hit': {
        // Impacto seco contundente del combo Kure (F2-F4)
        const j = jitter(0.05);
        this.#synthTone(ctx, { type: 'triangle', freqStart: 158 * j, freqEnd: 44 * j, startAt: now, duration: 0.13, gainPeak: 0.44 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 290 * j, freqEnd: 68 * j, startAt: now, duration: 0.09, gainPeak: 0.2 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1650 * j, freqEnd: 520 * j, q: 0.95, startAt: now, duration: 0.085, gainPeak: 0.34 });
        return;
      }

      case 'finisher_grab': {
        // Agarre pesado al cuello / mandíbula (F7)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 128, freqEnd: 52, startAt: now, duration: 0.14, gainPeak: 0.36 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 980, freqEnd: 260, q: 1.3, startAt: now, duration: 0.12, gainPeak: 0.28 });
        return;
      }

      case 'finisher_tension': {
        // Tensión muscular + crujido progresivo en F9 (42 frames ~0.70s)
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 62, freqEnd: 178, startAt: now, duration: 0.68, gainPeak: 0.24 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 94, freqEnd: 248, startAt: now, duration: 0.68, gainPeak: 0.22 });
        [0.02, 0.14, 0.26, 0.37, 0.47, 0.56].forEach((offset, idx) => {
          const f = 820 + idx * 210;
          this.#synthNoise(ctx, {
            filterType: 'bandpass',
            freqStart: f,
            freqEnd: f * 0.55,
            q: 2.5,
            startAt: now + offset,
            duration: 0.05,
            gainPeak: 0.2 + idx * 0.025
          });
        });
        return;
      }

      case 'finisher_tension_peak': {
        // Segundo tramo ascendente de crujido justo antes del desgarre F10
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 138, freqEnd: 265, startAt: now, duration: 0.32, gainPeak: 0.22 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1950, freqEnd: 780, q: 2.2, startAt: now, duration: 0.1, gainPeak: 0.26 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2400, freqEnd: 920, q: 2.4, startAt: now + 0.15, duration: 0.1, gainPeak: 0.3 });
        return;
      }

      case 'finisher_rip': {
        // Desgarre visceral + estruendo grave prolongado en F10 (45f + 16f impact)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 170, freqEnd: 22, startAt: now, duration: 0.72, gainPeak: 0.54 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 390, freqEnd: 34, startAt: now, duration: 0.48, gainPeak: 0.3 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2900, freqEnd: 240, q: 0.75, startAt: now, duration: 0.54, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2300, freqEnd: 760, q: 1.1, startAt: now + 0.04, duration: 0.32, gainPeak: 0.34 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1600, freqEnd: 340, q: 0.9, startAt: now + 0.22, duration: 0.26, gainPeak: 0.3 });
        return;
      }

      case 'finisher_splat': {
        // Salpicadura pesada al abrir ambas mitades en F11
        this.#synthTone(ctx, { type: 'triangle', freqStart: 112, freqEnd: 36, startAt: now, duration: 0.2, gainPeak: 0.36 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1450, freqEnd: 360, q: 1.1, startAt: now, duration: 0.22, gainPeak: 0.32 });
        return;
      }

      case 'ohma_advance_burst': {
        // Latido cardíaco acelerado + estallido carmesí del Espíritu Poseedor (Advance)
        this.#synthTone(ctx, { type: 'sine', freqStart: 95, freqEnd: 42, startAt: now, duration: 0.11, gainPeak: 0.44 });
        this.#synthTone(ctx, { type: 'sine', freqStart: 108, freqEnd: 46, startAt: now + 0.11, duration: 0.13, gainPeak: 0.48 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 150, freqEnd: 620, startAt: now + 0.08, duration: 0.28, gainPeak: 0.18 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 700, freqEnd: 2400, q: 1.5, startAt: now + 0.08, duration: 0.26, gainPeak: 0.24 });
        return;
      }

      case 'ohma_slam': {
        // Estruendo rocoso del azote de Change of Scenery contra la arena
        this.#synthTone(ctx, { type: 'triangle', freqStart: 140, freqEnd: 24, startAt: now, duration: 0.46, gainPeak: 0.56 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 185, freqEnd: 38, startAt: now, duration: 0.26, gainPeak: 0.24 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 980, freqEnd: 140, q: 0.9, startAt: now, duration: 0.42, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1900, freqEnd: 420, q: 1.1, startAt: now + 0.03, duration: 0.22, gainPeak: 0.3 });
        return;
      }

      case 'ohma_earth_scraper': {
        // Barrido seco al ras del suelo + impacto en tobillos (Earth Scraper)
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2200, freqEnd: 480, q: 1.8, startAt: now, duration: 0.14, gainPeak: 0.32 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 190, freqEnd: 54, startAt: now + 0.03, duration: 0.12, gainPeak: 0.38 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2400, freqEnd: 1100, q: 1.0, startAt: now + 0.03, duration: 0.06, gainPeak: 0.24 });
        return;
      }

      case 'ohma_flashing_steel': {
        // Explosión perforante grave atravesando el pecho (Flashing Steel: Smash)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 168, freqEnd: 20, startAt: now, duration: 0.68, gainPeak: 0.58 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 420, freqEnd: 32, startAt: now, duration: 0.44, gainPeak: 0.32 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 3000, freqEnd: 220, q: 0.75, startAt: now, duration: 0.5, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2600, freqEnd: 820, q: 1.0, startAt: now + 0.04, duration: 0.28, gainPeak: 0.34 });
        return;
      }

      case 'wakatsuki_tank': {
        // Golpe seco y sordo contra un muro de músculo indestructible
        this.#synthTone(ctx, { type: 'triangle', freqStart: 120, freqEnd: 38, startAt: now, duration: 0.14, gainPeak: 0.42 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 560, freqEnd: 160, q: 1.0, startAt: now, duration: 0.1, gainPeak: 0.28 });
        return;
      }

      case 'wakatsuki_charge': {
        // Tensión muscular sub-grave creciente (compresión Blast Core)
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 52, freqEnd: 145, startAt: now, duration: 0.48, gainPeak: 0.28 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 78, freqEnd: 210, startAt: now, duration: 0.48, gainPeak: 0.26 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 420, freqEnd: 1600, q: 2.0, startAt: now + 0.06, duration: 0.4, gainPeak: 0.22 });
        return;
      }

      case 'wakatsuki_blast_core': {
        // Cañonazo sub-grave explosivo + onda de choque masiva del Blast Core
        this.#synthTone(ctx, { type: 'triangle', freqStart: 155, freqEnd: 18, startAt: now, duration: 0.78, gainPeak: 0.62 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 360, freqEnd: 28, startAt: now, duration: 0.5, gainPeak: 0.34 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1400, freqEnd: 110, q: 0.8, startAt: now, duration: 0.62, gainPeak: 0.48 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2800, freqEnd: 320, q: 0.8, startAt: now, duration: 0.42, gainPeak: 0.38 });
        return;
      }

      case 'rei_sunfire': {
        // Ráfaga ultrarrápida de impactos secos en cascada (Sunfire)
        [0, 0.055, 0.11, 0.165].forEach((offset, idx) => {
          const f = 210 + idx * 35;
          this.#synthTone(ctx, { type: 'triangle', freqStart: f, freqEnd: 58, startAt: now + offset, duration: 0.055, gainPeak: 0.34 });
          this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 1900 + idx * 250, freqEnd: 850, q: 1.0, startAt: now + offset, duration: 0.04, gainPeak: 0.24 });
        });
        return;
      }

      case 'rei_charge': {
        // Estática eléctrica y silbido agudo creciente (postura sprinter)
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 320, freqEnd: 1480, startAt: now, duration: 0.36, gainPeak: 0.16 });
        this.#synthTone(ctx, { type: 'sine', freqStart: 640, freqEnd: 2200, startAt: now + 0.04, duration: 0.32, gainPeak: 0.14 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2400, freqEnd: 5200, q: 2.8, startAt: now, duration: 0.34, gainPeak: 0.2 });
        return;
      }

      case 'rei_lightning_flash': {
        // Estampido sónico + trueno eléctrico cortante
        this.#synthTone(ctx, { type: 'triangle', freqStart: 190, freqEnd: 22, startAt: now, duration: 0.56, gainPeak: 0.56 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 1850, freqEnd: 140, startAt: now, duration: 0.24, gainPeak: 0.26 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2800, freqEnd: 700, q: 0.9, startAt: now, duration: 0.38, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1100, freqEnd: 120, q: 0.8, startAt: now + 0.03, duration: 0.48, gainPeak: 0.42 });
        return;
      }

      case 'rei_delay_slash': {
        // Destello metálico agudo tipo katana al aparecer la línea roja en el cuello
        this.#synthTone(ctx, { type: 'sine', freqStart: 2480, freqEnd: 1760, startAt: now, duration: 0.28, gainPeak: 0.24 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 3720, freqEnd: 2640, startAt: now + 0.015, duration: 0.22, gainPeak: 0.16 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 4200, freqEnd: 1800, q: 3.0, startAt: now, duration: 0.12, gainPeak: 0.2 });
        return;
      }

      case 'rei_blood_burst': {
        // Chorro visceral a presión de la decapitación retardada
        this.#synthTone(ctx, { type: 'triangle', freqStart: 145, freqEnd: 32, startAt: now, duration: 0.34, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1850, freqEnd: 320, q: 0.9, startAt: now, duration: 0.38, gainPeak: 0.4 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2400, freqEnd: 900, q: 1.0, startAt: now + 0.06, duration: 0.22, gainPeak: 0.26 });
        return;
      }

      case 'finisher_shadow_morph': {
        // Apagón / golpe de tambor tenso al iniciar la transición Shadow Morph previa a cualquier Fatality
        this.#synthTone(ctx, { type: 'sine', freqStart: 112, freqEnd: 34, startAt: now, duration: 0.34, gainPeak: 0.42 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 78, freqEnd: 28, startAt: now + 0.02, duration: 0.32, gainPeak: 0.28 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 420, freqEnd: 95, q: 1.1, startAt: now, duration: 0.3, gainPeak: 0.24 });
        return;
      }

      case 'kanoh_formless_aura': {
        // Aura oscura fluida y siniestra de Formless
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 92, freqEnd: 148, startAt: now, duration: 0.34, gainPeak: 0.18 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 380, freqEnd: 1150, q: 1.6, startAt: now, duration: 0.34, gainPeak: 0.22 });
        return;
      }

      case 'kanoh_formless_whip': {
        // Latigazos rápidos e impactos múltiples de Formless
        [0, 0.065, 0.13].forEach((offset, idx) => {
          this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2200 + idx * 250, freqEnd: 520, q: 1.6, startAt: now + offset, duration: 0.075, gainPeak: 0.28 });
          this.#synthTone(ctx, { type: 'triangle', freqStart: 180 + idx * 20, freqEnd: 52, startAt: now + offset + 0.02, duration: 0.065, gainPeak: 0.34 });
        });
        return;
      }

      case 'kanoh_switch_cold': {
        // Corte seco grave y frío que marca el cambio a Artes Marciales / pausa de una pulgada
        this.#synthTone(ctx, { type: 'sine', freqStart: 138, freqEnd: 46, startAt: now, duration: 0.16, gainPeak: 0.38 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 540, freqEnd: 220, startAt: now, duration: 0.08, gainPeak: 0.16 });
        return;
      }

      case 'kanoh_dragon_shot_gut': {
        // Detonación seca a quemarropa en el abdomen (Primer Dragon Shot)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 155, freqEnd: 26, startAt: now, duration: 0.34, gainPeak: 0.52 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1200, freqEnd: 160, q: 0.9, startAt: now, duration: 0.26, gainPeak: 0.38 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2200, freqEnd: 900, q: 1.0, startAt: now, duration: 0.08, gainPeak: 0.26 });
        return;
      }

      case 'kanoh_dragon_shot_ascend': {
        // Cañonazo ascendente grave con crujido de suelo (Ascending Dragon Shot)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 175, freqEnd: 18, startAt: now, duration: 0.72, gainPeak: 0.6 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 390, freqEnd: 28, startAt: now, duration: 0.46, gainPeak: 0.34 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1500, freqEnd: 110, q: 0.85, startAt: now, duration: 0.58, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2900, freqEnd: 360, q: 0.8, startAt: now, duration: 0.36, gainPeak: 0.36 });
        return;
      }

      case 'kanoh_head_burst': {
        // Estallido visceral vertical
        this.#synthTone(ctx, { type: 'triangle', freqStart: 150, freqEnd: 30, startAt: now, duration: 0.38, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1950, freqEnd: 290, q: 0.85, startAt: now, duration: 0.42, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2500, freqEnd: 850, q: 1.0, startAt: now + 0.05, duration: 0.24, gainPeak: 0.28 });
        return;
      }

      case 'kanoh_steam_hiss': {
        // Siseo de vapor caliente saliendo del puño
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 3200, freqEnd: 1400, q: 1.2, startAt: now, duration: 0.48, gainPeak: 0.22 });
        return;
      }

      case 'gaolang_flash': {
        // Ráfaga rapidísima de jabs Flash (4 impactos secos)
        [0, 0.045, 0.09, 0.135].forEach((offset, idx) => {
          this.#synthTone(ctx, { type: 'triangle', freqStart: 220 + idx * 25, freqEnd: 62, startAt: now + offset, duration: 0.048, gainPeak: 0.34 });
          this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2100 + idx * 200, freqEnd: 900, q: 1.0, startAt: now + offset, duration: 0.035, gainPeak: 0.24 });
        });
        return;
      }

      case 'gaolang_muay_thai': {
        // Impacto seco de Muay Thai (patada / rodillazo explosivo)
        this.#synthTone(ctx, { type: 'triangle', freqStart: 165, freqEnd: 38, startAt: now, duration: 0.18, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1600, freqEnd: 420, q: 1.0, startAt: now, duration: 0.14, gainPeak: 0.34 });
        return;
      }

      case 'gaolang_god_charge': {
        // Resonancia dorada creciente cargando el puño derecho (God Glow)
        this.#synthTone(ctx, { type: 'sine', freqStart: 220, freqEnd: 880, startAt: now, duration: 0.46, gainPeak: 0.22 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 330, freqEnd: 1320, startAt: now + 0.05, duration: 0.42, gainPeak: 0.18 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1400, freqEnd: 3600, q: 2.2, startAt: now, duration: 0.44, gainPeak: 0.18 });
        return;
      }

      case 'gaolang_god_glow': {
        // Cañonazo directo dorado del God Glow
        this.#synthTone(ctx, { type: 'triangle', freqStart: 185, freqEnd: 20, startAt: now, duration: 0.68, gainPeak: 0.6 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 440, freqEnd: 36, startAt: now, duration: 0.44, gainPeak: 0.32 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1600, freqEnd: 120, q: 0.85, startAt: now, duration: 0.54, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2600, freqEnd: 780, q: 0.9, startAt: now, duration: 0.28, gainPeak: 0.34 });
        return;
      }

      case 'gaolang_head_burst': {
        // Estallido visceral de cabeza
        this.#synthTone(ctx, { type: 'triangle', freqStart: 150, freqEnd: 30, startAt: now, duration: 0.38, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1950, freqEnd: 290, q: 0.85, startAt: now, duration: 0.42, gainPeak: 0.44 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2500, freqEnd: 850, q: 1.0, startAt: now + 0.05, duration: 0.24, gainPeak: 0.28 });
        return;
      }

      case 'meguro_laugh': {
        // Risa demente con siseo respiratorio psicótico
        [0, 0.08, 0.16, 0.24].forEach((offset, idx) => {
          const base = 310 + (idx % 2) * 85;
          this.#synthTone(ctx, { type: 'sawtooth', freqStart: base, freqEnd: base * 0.72, startAt: now + offset, duration: 0.065, gainPeak: 0.16 });
          this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1900 + idx * 180, freqEnd: 950, q: 2.2, startAt: now + offset, duration: 0.06, gainPeak: 0.14 });
        });
        return;
      }

      case 'meguro_throw': {
        // Vuelo y ráfaga violenta de proyección de Judo
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1800, freqEnd: 360, q: 1.3, startAt: now, duration: 0.24, gainPeak: 0.34 });
        this.#synthTone(ctx, { type: 'triangle', freqStart: 240, freqEnd: 85, startAt: now, duration: 0.2, gainPeak: 0.22 });
        return;
      }

      case 'meguro_slam': {
        // Azote pesado de piedra agrietando la arena
        this.#synthTone(ctx, { type: 'triangle', freqStart: 145, freqEnd: 22, startAt: now, duration: 0.48, gainPeak: 0.58 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 1100, freqEnd: 130, q: 0.85, startAt: now, duration: 0.44, gainPeak: 0.46 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2100, freqEnd: 460, q: 1.1, startAt: now + 0.03, duration: 0.2, gainPeak: 0.3 });
        return;
      }

      case 'meguro_smash': {
        // Impacto sordo y pesado de ground-and-pound
        this.#synthTone(ctx, { type: 'triangle', freqStart: 135, freqEnd: 28, startAt: now, duration: 0.28, gainPeak: 0.52 });
        this.#synthNoise(ctx, { filterType: 'lowpass', freqStart: 880, freqEnd: 160, q: 0.9, startAt: now, duration: 0.22, gainPeak: 0.38 });
        return;
      }

      case 'meguro_crush': {
        // Estallido visceral y crujido definitivo del cráneo
        this.#synthTone(ctx, { type: 'triangle', freqStart: 160, freqEnd: 18, startAt: now, duration: 0.66, gainPeak: 0.62 });
        this.#synthTone(ctx, { type: 'sawtooth', freqStart: 320, freqEnd: 26, startAt: now, duration: 0.4, gainPeak: 0.32 });
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2400, freqEnd: 260, q: 0.8, startAt: now, duration: 0.5, gainPeak: 0.48 });
        this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 2800, freqEnd: 950, q: 1.2, startAt: now + 0.02, duration: 0.22, gainPeak: 0.36 });
        return;
      }

      case 'finisher_chord': {
        // Acorde oscuro retro arcade sostenido para KENGAN FINISH (F12: 95 frames ~1.58s)
        const chord = [
          { freq: 73.42, delay: 0, dur: 1.35, type: 'sawtooth', gain: 0.24 },
          { freq: 146.83, delay: 0, dur: 1.35, type: 'triangle', gain: 0.28 },
          { freq: 220.0, delay: 0.06, dur: 1.22, type: 'square', gain: 0.16 },
          { freq: 293.66, delay: 0.12, dur: 1.15, type: 'square', gain: 0.17 },
          { freq: 349.23, delay: 0.18, dur: 1.1, type: 'sawtooth', gain: 0.16 },
          { freq: 587.33, delay: 0.26, dur: 1.05, type: 'triangle', gain: 0.2 }
        ];
        this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 2100, freqEnd: 380, q: 1.4, startAt: now, duration: 0.22, gainPeak: 0.26 });
        for (const n of chord) {
          this.#synthTone(ctx, {
            type: n.type,
            freqStart: n.freq,
            freqEnd: n.freq * 0.992,
            startAt: now + n.delay,
            duration: n.dur,
            gainPeak: n.gain
          });
        }
        return;
      }

      default: {
        if (cue.startsWith('swing_')) {
          const j = jitter(0.06);
          this.#synthNoise(ctx, { filterType: 'bandpass', freqStart: 1500 * j, freqEnd: 550 * j, q: 1.5, startAt: now, duration: 0.1, gainPeak: 0.2 });
        } else if (cue.startsWith('hit_')) {
          const j = jitter(0.06);
          this.#synthTone(ctx, { type: 'triangle', freqStart: 160 * j, freqEnd: 50 * j, startAt: now, duration: 0.1, gainPeak: 0.34 });
          this.#synthNoise(ctx, { filterType: 'highpass', freqStart: 1600 * j, freqEnd: 700 * j, q: 1.0, startAt: now, duration: 0.055, gainPeak: 0.24 });
        }
      }
    }
  }

  playCombatEvent(ev) {
    if (!this.enabled || !ev) return;

    const attackerCfg = ev.attacker?.config || null;
    const defenderCfg = ev.defender?.config || null;
    const attackerHasAudio = this.hasFighterAudio(attackerCfg);
    const defenderHasAudio = this.hasFighterAudio(defenderCfg);

    if (ev.type === 'parry') {
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, 'parry_block');
      } else {
        this.playFighterCue(defenderCfg, 'parry');
      }
      return;
    }

    if (ev.type === 'block') {
      if (defenderHasAudio) {
        this.playFighterCue(defenderCfg, 'parry_block');
      } else if (attackerHasAudio) {
        this.playFighterCue(attackerCfg, 'blade_blocked');
      } else {
        this.playFighterCue(defenderCfg || attackerCfg, 'parry_block');
      }
      return;
    }

    if (ev.type === 'throw') {
      this.playFighterCue(attackerCfg, 'hit_throw');
      this.playFighterCue(defenderCfg, 'hurt');
      return;
    }

    if (ev.type === 'armor' || ev.type === 'counter') {
      this.playFighterCue(attackerCfg, 'parry_block');
      this.playFighterCue(defenderCfg, 'hurt');
      return;
    }

    if (ev.type === 'hit' || ev.type === 'ko') {
      const hitCue =
        ev.attackKey === 'super'
          ? 'hit_super'
          : ev.attackKey === 'special'
            ? 'hit_special'
            : ev.attackKey === 'heavy'
              ? 'hit_heavy'
              : 'hit_light';
      this.playFighterCue(attackerCfg, hitCue);

      if (ev.type === 'ko') {
        if (attackerHasAudio && !defenderHasAudio) {
          this.playFighterCue(attackerCfg, 'ko_finisher');
        } else {
          this.playFighterCue(defenderCfg, 'ko');
        }
      } else {
        this.playFighterCue(defenderCfg, 'hurt');
      }
    }
  }
}
