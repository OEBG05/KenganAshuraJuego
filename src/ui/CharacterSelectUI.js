import { getArchetype } from '../config/archetypes.js';
import { Fighter } from '../entities/Fighter.js';
import { DEFAULT_AI_DIFFICULTY, normalizeAIDifficulty } from '../systems/AIController.js';
import { DEFAULT_TOURNAMENT_SIZE } from '../systems/TournamentManager.js';

const CPU_DIFFICULTY_STORAGE_KEY = 'kengan_cpu_difficulty';
const PORTRAITS_BASE_PATH = './assets/portraits/';
const PORTRAITS_MANIFEST_URL = './assets/portraits/manifest.json';

export class CharacterSelectUI {
  constructor(fighters, spriteProcessor, onStartMatch, audioSystem = null) {
    this.allFighters = fighters;
    this.spriteProcessor = spriteProcessor;
    this.onStartMatch = onStartMatch;
    this.audioSystem = audioSystem;

    this.activeSlot = 0; // 0 = J1, 1 = J2/CPU
    this.selected = [fighters[0] || null, fighters[1] || fighters[0] || null];
    this.mode = '1p-cpu';
    this.cpuDifficulty = this.#loadSavedDifficulty();
    this.tournamentSize = DEFAULT_TOURNAMENT_SIZE;
    this.archetypeFilter = 'ALL';
    this.searchQuery = '';
    this.useDemoChroma = false;
    this.portraitMap = new Map();
    this.failedPortraitIds = new Set();

    this.gridEl = document.getElementById('roster-grid');
    this.searchInput = document.getElementById('roster-search');
    this.startBtn = document.getElementById('start-match-btn');
    this.countBadge = document.getElementById('roster-count-badge');
    this.p2LabelEl = document.getElementById('p2-player-label');
    this.slotP1Btn = document.getElementById('slot-p1-btn');
    this.slotP2Btn = document.getElementById('slot-p2-btn');
    this.cpuDifficultyBar = document.getElementById('cpu-difficulty-bar');
    this.tournamentSizeBar = document.getElementById('tournament-size-bar');

    this.#bindEvents();
    this.#syncModeUI();
    this.render();
    this.#loadPortraitManifest();
  }

  async #loadPortraitManifest() {
    try {
      const res = await fetch(PORTRAITS_MANIFEST_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const map = new Map();

      if (data && typeof data.portraits === 'object' && !Array.isArray(data.portraits)) {
        for (const [id, file] of Object.entries(data.portraits)) {
          if (id && file) {
            map.set(String(id).toLowerCase(), String(file).toLowerCase());
          }
        }
      } else if (Array.isArray(data?.portraits)) {
        for (const file of data.portraits) {
          const clean = String(file || '').toLowerCase();
          const id = clean.replace(/\.(jpg|jpeg|png|webp)$/i, '');
          if (id && clean) map.set(id, clean);
        }
      }

      this.portraitMap = map;
      this.render();
    } catch {
      // Fallback silencioso a iniciales/sprites si no existe el manifiesto
    }
  }

  #getPortraitUrl(fighterId) {
    const key = String(fighterId || '').toLowerCase();
    if (!key || this.failedPortraitIds.has(key)) return null;
    const file = this.portraitMap.get(key);
    return file ? `${PORTRAITS_BASE_PATH}${file}` : null;
  }

  setUseDemoChroma(enabled) {
    this.useDemoChroma = Boolean(enabled);
    this.#renderPreview(0);
    this.#renderPreview(1);
  }

  #bindEvents() {
    this.searchInput?.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.#renderGrid();
    });

    document.querySelectorAll('#archetype-filters .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#archetype-filters .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.archetypeFilter = btn.dataset.archetype || 'ALL';
        this.audioSystem?.playUiCue('ui_nav');
        this.#renderGrid();
      });
    });

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.mode = btn.dataset.mode || '1p-cpu';
        this.audioSystem?.playUiCue('ui_nav');
        if (this.mode === 'tournament') {
          this.#setActiveSlot(0);
        }
        this.#syncModeUI();
        this.render();
      });
    });

    document.querySelectorAll('#cpu-difficulty-bar .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextDiff = normalizeAIDifficulty(btn.dataset.difficulty);
        this.cpuDifficulty = nextDiff;
        this.#saveDifficulty(nextDiff);
        this.audioSystem?.playUiCue('ui_nav');
        this.#syncModeUI();
      });
    });

    document.querySelectorAll('#tournament-size-bar .size-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tournamentSize = Number(btn.dataset.size) === 16 ? 16 : 8;
        this.audioSystem?.playUiCue('ui_nav');
        this.#syncModeUI();
      });
    });

    this.slotP1Btn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.#setActiveSlot(0);
    });
    this.slotP2Btn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.#setActiveSlot(1);
    });

    document.getElementById('random-pick-btn')?.addEventListener('click', () => {
      if (this.allFighters.length === 0) return;
      const pick = this.allFighters[Math.floor(Math.random() * this.allFighters.length)];
      this.selected[this.activeSlot] = pick;
      this.audioSystem?.playFighterCue(pick, 'select');
      this.render();
    });

    this.startBtn?.addEventListener('click', () => {
      if (!this.selected[0]) return;
      if (this.mode !== 'tournament' && !this.selected[1]) return;
      this.audioSystem?.playUiCue('ui_confirm');
      this.onStartMatch({
        p1: this.selected[0],
        p2: this.selected[1],
        mode: this.mode,
        cpuDifficulty: this.cpuDifficulty,
        tournamentSize: this.tournamentSize
      });
    });
  }

  #loadSavedDifficulty() {
    try {
      const saved = window.localStorage?.getItem(CPU_DIFFICULTY_STORAGE_KEY);
      return saved ? normalizeAIDifficulty(saved) : DEFAULT_AI_DIFFICULTY;
    } catch {
      return DEFAULT_AI_DIFFICULTY;
    }
  }

  #saveDifficulty(diff) {
    try {
      window.localStorage?.setItem(CPU_DIFFICULTY_STORAGE_KEY, diff);
    } catch {
      // Ignorar si localStorage no está disponible en el contexto actual
    }
  }

  #syncModeUI() {
    const isTournament = this.mode === 'tournament';
    const showCpuDifficulty = this.mode === '1p-cpu' || this.mode === 'cpu-cpu';

    this.cpuDifficultyBar?.classList.toggle('hidden', !showCpuDifficulty);
    this.tournamentSizeBar?.classList.toggle('hidden', !isTournament);
    this.slotP2Btn?.classList.toggle('hidden', isTournament);

    if (this.p2LabelEl) {
      this.p2LabelEl.textContent = this.#getP2RoleLabel();
    }

    if (this.startBtn) {
      if (isTournament) {
        this.startBtn.textContent = `INICIAR TORNEO (${this.tournamentSize})`;
      } else if (this.mode === 'training') {
        this.startBtn.textContent = 'INICIAR ENTRENAMIENTO';
      } else {
        this.startBtn.textContent = 'INICIAR COMBATE KENGAN';
      }
    }

    document.querySelectorAll('#cpu-difficulty-bar .diff-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.difficulty === this.cpuDifficulty);
    });
    document.querySelectorAll('#tournament-size-bar .size-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.size) === this.tournamentSize);
    });
  }

  #getP2RoleLabel() {
    if (this.mode === '2p-local') return 'J2';
    if (this.mode === 'training') return 'SACO';
    if (this.mode === 'tournament') return 'TORNEO';
    return 'CPU';
  }

  #setActiveSlot(slot) {
    this.activeSlot = slot;
    this.slotP1Btn?.classList.toggle('active', slot === 0);
    this.slotP2Btn?.classList.toggle('active', slot === 1);
  }

  render() {
    if (this.countBadge) {
      this.countBadge.textContent = `${this.allFighters.length} Luchadores`;
    }
    this.#renderGrid();
    this.#renderPreview(0);
    this.#renderPreview(1);
    if (this.startBtn) {
      this.startBtn.disabled = !(this.selected[0] && this.selected[1]);
    }
  }

  #getFilteredFighters() {
    return this.allFighters.filter((f) => {
      if (this.archetypeFilter !== 'ALL' && f.archetype !== this.archetypeFilter) {
        return false;
      }
      if (!this.searchQuery) return true;
      const haystack = `${f.name} ${f.epithet} ${f.subStyle} ${f.archetype}`.toLowerCase();
      return haystack.includes(this.searchQuery);
    });
  }

  #renderGrid() {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';

    const list = this.#getFilteredFighters();
    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'roster-empty';
      empty.textContent = 'No hay luchadores que coincidan con el filtro.';
      this.gridEl.appendChild(empty);
      return;
    }

    for (const fighter of list) {
      const arch = getArchetype(fighter.archetype);
      const isP1 = this.selected[0]?.id === fighter.id;
      const isP2 = this.mode !== 'tournament' && this.selected[1]?.id === fighter.id;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'roster-tile';
      if (isP1) tile.classList.add('selected-p1');
      if (isP2) tile.classList.add('selected-p2');

      const markers = document.createElement('div');
      markers.className = 'tile-markers';
      if (isP1) {
        const m1 = document.createElement('span');
        m1.className = 'marker-dot marker-p1';
        m1.textContent = 'J1';
        markers.appendChild(m1);
      }
      if (isP2) {
        const m2 = document.createElement('span');
        m2.className = 'marker-dot marker-p2';
        m2.textContent = this.#getP2RoleLabel();
        markers.appendChild(m2);
      }

      const avatar = document.createElement('div');
      avatar.className = 'tile-avatar';
      avatar.style.background = `linear-gradient(135deg, ${fighter.render.colors.primary}, ${fighter.render.colors.secondary})`;
      const initials = fighter.name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

      const portraitUrl = this.#getPortraitUrl(fighter.id);
      if (portraitUrl) {
        avatar.classList.add('has-portrait');
        const img = document.createElement('img');
        img.className = 'tile-avatar-img';
        img.src = portraitUrl;
        img.alt = fighter.name;
        img.loading = 'lazy';
        img.onerror = () => {
          this.failedPortraitIds.add(String(fighter.id).toLowerCase());
          avatar.classList.remove('has-portrait');
          img.remove();
          avatar.textContent = initials;
        };
        avatar.appendChild(img);
      } else {
        avatar.textContent = initials;
      }

      const name = document.createElement('div');
      name.className = 'tile-name';
      name.textContent = fighter.name;

      const badge = document.createElement('span');
      badge.className = 'tile-archetype';
      badge.style.backgroundColor = arch.badgeBg;
      badge.style.color = arch.color;
      badge.textContent = arch.name;

      tile.append(markers, avatar, name, badge);

      tile.addEventListener('click', () => {
        this.selected[this.activeSlot] = fighter;
        this.audioSystem?.playFighterCue(fighter, 'select');
        if (this.activeSlot === 0 && this.mode !== 'tournament') {
          this.#setActiveSlot(1);
        }
        this.render();
      });

      this.gridEl.appendChild(tile);
    }
  }

  async #renderPreview(slotIndex) {
    const prefix = slotIndex === 0 ? 'p1' : 'p2';
    const data = this.selected[slotIndex];
    const nameEl = document.getElementById(`${prefix}-name`);
    const epithetEl = document.getElementById(`${prefix}-epithet`);
    const subEl = document.getElementById(`${prefix}-substyle`);
    const badgeEl = document.getElementById(`${prefix}-archetype-badge`);
    const statsEl = document.getElementById(`${prefix}-stats`);
    const specialEl = document.getElementById(`${prefix}-special`);
    const movesEl = document.getElementById(`${prefix}-moves`);
    const canvas = document.getElementById(`${prefix}-preview-canvas`);

    if (slotIndex === 1 && this.mode === 'tournament') {
      if (nameEl) nameEl.textContent = 'Rivales del Torneo';
      if (epithetEl) epithetEl.textContent = `Llave de ${this.tournamentSize} luchadores`;
      if (subEl) subEl.textContent = 'Cuartos → Semifinal → Gran Final (escalado automático)';
      if (badgeEl) {
        badgeEl.textContent = 'Normal → Difícil → Kengan';
        badgeEl.style.color = '#fde68a';
        badgeEl.style.background = 'rgba(245, 158, 11, 0.16)';
        badgeEl.style.borderColor = '#f59e0b';
      }
      if (statsEl) {
        statsEl.innerHTML =
          '<p class="substyle" style="line-height:1.45">El bracket sortea rivales únicos del roster y coloca un cabeza de serie icónico en el lado opuesto de la llave.</p>';
      }
      if (specialEl) {
        specialEl.innerHTML =
          '<strong>Escalado IA:</strong> Ronda 1 Normal · Semifinal Difícil · Gran Final Kengan.';
      }
      if (movesEl) movesEl.innerHTML = '';
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
        ctx.beginPath();
        ctx.arc(canvas.width * 0.5, canvas.height * 0.48, 54, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.font = '900 44px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('拳', canvas.width * 0.5, canvas.height * 0.48);
      }
      return;
    }

    if (!data) return;
    const arch = getArchetype(data.archetype);

    if (nameEl) nameEl.textContent = data.name;
    if (epithetEl) epithetEl.textContent = data.epithet || 'Gladiador Kengan';
    if (subEl) subEl.textContent = data.subStyle;
    if (badgeEl) {
      badgeEl.textContent = `${arch.name} · ${arch.labelEs}`;
      badgeEl.style.color = arch.color;
      badgeEl.style.background = arch.badgeBg;
      badgeEl.style.borderColor = arch.color;
    }

    if (statsEl) {
      const statRows = [
        { label: 'Vitalidad', val: data.stats.maxHp, max: 1400 },
        { label: 'Velocidad', val: data.stats.walkSpeed, max: 9 },
        { label: 'Dash', val: data.stats.dashSpeed, max: 20 },
        { label: 'Peso', val: data.stats.weight, max: 1.6 }
      ];
      statsEl.innerHTML = '';
      for (const row of statRows) {
        const pct = Math.min(100, Math.round((row.val / row.max) * 100));
        const div = document.createElement('div');
        div.className = 'stat-row';
        div.innerHTML = `
          <span>${row.label}</span>
          <div class="stat-track"><div class="stat-fill" style="width:${pct}%"></div></div>
          <span>${row.val}</span>
        `;
        statsEl.appendChild(div);
      }
    }

    if (specialEl) {
      const spec = data.specialStates?.[0];
      specialEl.innerHTML = spec
        ? `<strong>Estado Especial [T / I]:</strong> ${spec.name} <br/><span style="color:#9ca3af">Costo ${spec.meterCost} energía · Tipo: ${spec.type}</span>`
        : '<strong>Estado Especial:</strong> Sin estado especial asignado';
    }

    if (movesEl) {
      movesEl.innerHTML = '';
      const order = ['light', 'heavy', 'special', 'throw', 'super'];
      for (const key of order) {
        const atk = data.attacks[key];
        if (!atk) continue;
        const pill = document.createElement('div');
        pill.className = 'move-pill';
        const tag = atk.superArmor ? ' · Armor' : atk.type === 'counter' ? ' · Counter' : atk.multiHit ? ` · ${atk.multiHit.hits}x` : '';
        pill.innerHTML = `<span>${atk.name}${tag}</span><strong>${atk.damage * (atk.multiHit?.hits || 1)} DMG</strong>`;
        movesEl.appendChild(pill);
      }
    }

    if (canvas) {
      await this.#renderPreviewCanvas(canvas, data, slotIndex);
    }
  }

  async #renderPreviewCanvas(canvas, data, slotIndex) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Piso de referencia en preview
    ctx.fillStyle = 'rgba(220, 38, 38, 0.35)';
    ctx.fillRect(28, 184, 164, 3);

    const previewFighter = new Fighter(data, slotIndex, 110, slotIndex === 0 ? 1 : -1, this.spriteProcessor);
    previewFighter.y = 184;
    await previewFighter.initSprites(this.useDemoChroma);
    previewFighter.render(ctx, { showHitboxes: false, useDemoChroma: this.useDemoChroma });
  }
}
