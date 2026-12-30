import { getArchetype } from '../config/archetypes.js';

const KEY_MAPS = [
  {
    label: 'J1',
    move: 'A / D',
    jump: 'W',
    down: 'S',
    dash: 'Shift Izq / Doble Dir.',
    light: 'F',
    heavy: 'G',
    special: 'H',
    throw: 'E',
    super: 'R',
    specialState: 'T',
    finisherHint: '↓ ↓ → + R'
  },
  {
    label: 'J2',
    move: '← / →',
    jump: '↑',
    down: '↓',
    dash: 'Shift Der / Doble Dir.',
    light: 'J',
    heavy: 'K',
    special: 'L',
    throw: 'O',
    super: 'U',
    specialState: 'I',
    finisherHint: '↓ ↓ → + U'
  }
];

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function computeTotalDamage(atk) {
  if (!atk) return 0;
  const hits = atk.multiHit?.hits ? Number(atk.multiHit.hits) : 1;
  return Math.round((Number(atk.damage) || 0) * hits);
}

function buildAttackTags(atk) {
  if (!atk) return [];
  const tags = [];
  if (atk.superArmor) tags.push('Super Armor');
  if (atk.type === 'counter') tags.push('Counter');
  if (atk.type === 'throw') tags.push('Imbloqueable');
  if (atk.knockdown) tags.push('Derribo');
  if (atk.multiHit?.hits > 1) tags.push(`${atk.multiHit.hits} Golpes`);
  return tags;
}

function summarizeSpecialState(spec, stances) {
  if (!spec) return '';
  if (spec.type === 'stance' && stances) {
    const names = Object.values(stances)
      .map((s) => s.name)
      .filter(Boolean);
    return names.length > 0
      ? `Alterna posturas (${names.join(' / ')}), modificando velocidad y golpes.`
      : 'Cambia de postura de combate en plena pelea.';
  }

  const parts = [];
  const mods = spec.modifiers || {};
  if (mods.damageMultiplier && mods.damageMultiplier > 1.01) {
    parts.push(`+${Math.round((mods.damageMultiplier - 1) * 100)}% Daño`);
  }
  if (mods.speedMultiplier && mods.speedMultiplier > 1.01) {
    parts.push(`+${Math.round((mods.speedMultiplier - 1) * 100)}% Velocidad`);
  }
  if (mods.startupMultiplier && mods.startupMultiplier < 0.99) {
    parts.push('Golpes más rápidos');
  }
  if (spec.type === 'superArmor' || spec.armorHits > 0) {
    parts.push(`Super Armor (${spec.armorHits || 2} impactos)`);
  }
  if (mods.damageTakenMultiplier && mods.damageTakenMultiplier < 0.99) {
    parts.push(`-${Math.round((1 - mods.damageTakenMultiplier) * 100)}% Daño recibido`);
  }
  if (spec.hpDrainPerSec > 0) {
    parts.push('Consume vida gradualmente');
  }
  if (parts.length === 0) {
    parts.push('Potencia tus atributos y ataques durante la duración activa.');
  }
  return parts.join(' · ');
}

export class MoveListUI {
  constructor(containerEl) {
    this.containerEl = containerEl;
    this.fighters = [null, null];
    this.activeTab = 0;
  }

  setFighters(f1Config, f2Config, defaultTab = 0) {
    this.fighters = [f1Config || null, f2Config || null];
    this.activeTab = defaultTab === 1 && f2Config ? 1 : 0;
    this.render();
  }

  setActiveTab(tabIndex) {
    const idx = tabIndex === 1 ? 1 : 0;
    if (!this.fighters[idx]) return;
    this.activeTab = idx;
    this.render();
  }

  toggleTab() {
    this.setActiveTab(this.activeTab === 0 ? 1 : 0);
  }

  render() {
    if (!this.containerEl) return;
    const fighter = this.fighters[this.activeTab] || this.fighters[0];
    if (!fighter) {
      this.containerEl.innerHTML = '<p class="movelist-empty">Sin luchador activo.</p>';
      return;
    }

    const keys = KEY_MAPS[this.activeTab] || KEY_MAPS[0];
    const arch = getArchetype(fighter.archetype);
    const attacks = fighter.attacks || {};
    const stats = fighter.stats || {};

    const hpVal = Math.round(Number(stats.maxHp) || 1000);
    const speedVal = Number(stats.walkSpeed || 5.0).toFixed(1);
    const powerScore = Math.round(
      computeTotalDamage(attacks.heavy) * 0.55 + computeTotalDamage(attacks.super) * 0.3
    );

    const hpPct = Math.min(100, Math.round((hpVal / 1400) * 100));
    const speedPct = Math.min(100, Math.round(((Number(stats.walkSpeed) || 5) / 8.5) * 100));
    const powerPct = Math.min(100, Math.round((powerScore / 210) * 100));

    const fundamentals = [
      {
        name: attacks.light?.name || 'Golpe Ligero',
        cmd: keys.light,
        note: `${computeTotalDamage(attacks.light)} DMG · Rápido`
      },
      {
        name: attacks.heavy?.name || 'Golpe Pesado',
        cmd: keys.heavy,
        note: `${computeTotalDamage(attacks.heavy)} DMG${attacks.heavy?.superArmor ? ' · Armor' : ''}`
      },
      {
        name: attacks.crouch_heavy?.name || 'Barrida Baja',
        cmd: `${keys.down} + ${keys.heavy}`,
        note: attacks.crouch_heavy
          ? `${computeTotalDamage(attacks.crouch_heavy)} DMG · Derribo bajo`
          : 'Ataque bajo / derribo'
      },
      {
        name: attacks.heavy_air?.name || 'Ataque Aéreo',
        cmd: `${keys.jump} → ${keys.light} / ${keys.heavy}`,
        note: '1 ataque por salto · Cancelable al caer'
      },
      {
        name: attacks.throw?.name || 'Agarre',
        cmd: keys.throw,
        note: `${computeTotalDamage(attacks.throw)} DMG · Imbloqueable`
      },
      {
        name: 'Bloqueo Alto / Bajo',
        cmd: `Mantener Atrás / ${keys.down} + Atrás`,
        note: 'Cubre ataques altos, aéreos y barridas'
      },
      {
        name: 'Parry (Just Guard)',
        cmd: 'Pulsar Atrás al impacto',
        note: 'Ventana de 7f · +15 Energía · Cancelable en contraataque'
      },
      {
        name: 'Dash Adelante / Atrás',
        cmd: keys.dash,
        note: 'Cierra distancia o evade presión'
      }
    ];

    const specials = [];
    if (attacks.special) {
      const tags = buildAttackTags(attacks.special);
      specials.push({
        label: 'ESPECIAL',
        name: attacks.special.name || 'Técnica Especial',
        cmd: keys.special,
        dmg: computeTotalDamage(attacks.special),
        cost: Number(attacks.special.meterCost || 0),
        tags
      });
    }
    if (attacks.super) {
      const tags = buildAttackTags(attacks.super);
      specials.push({
        label: 'SÚPER',
        name: attacks.super.name || 'Técnica Definitiva',
        cmd: keys.super,
        dmg: computeTotalDamage(attacks.super),
        cost: Number(attacks.super.meterCost ?? 50),
        tags
      });
    }

    const specStates = Array.isArray(fighter.specialStates) ? fighter.specialStates : [];
    const finisher = fighter.finisher || null;
    const finisherSeq = this.activeTab === 0 ? (finisher?.commandLabel || keys.finisherHint) : keys.finisherHint;

    this.containerEl.innerHTML = `
      <div class="movelist-header">
        <div class="movelist-identity">
          <div class="movelist-title-row">
            <h4>${escapeHtml(fighter.name)}</h4>
            <span class="archetype-badge" style="color:${arch.color};background:${arch.badgeBg};border-color:${arch.color}">
              ${escapeHtml(arch.name)} · ${escapeHtml(arch.labelEs)}
            </span>
          </div>
          <p class="substyle">${escapeHtml(fighter.epithet ? `${fighter.epithet} · ` : '')}${escapeHtml(fighter.subStyle || arch.labelEs)}</p>
        </div>

        <div class="movelist-stats">
          <div class="stat-row">
            <span>Vida</span>
            <div class="stat-track"><div class="stat-fill" style="width:${hpPct}%"></div></div>
            <span>${hpVal}</span>
          </div>
          <div class="stat-row">
            <span>Velocidad</span>
            <div class="stat-track"><div class="stat-fill" style="width:${speedPct}%"></div></div>
            <span>${speedVal}</span>
          </div>
          <div class="stat-row">
            <span>Poder</span>
            <div class="stat-track"><div class="stat-fill" style="width:${powerPct}%"></div></div>
            <span>${powerScore}</span>
          </div>
        </div>
      </div>

      <div class="movelist-grid">
        <section class="movelist-section">
          <h5>Fundamentos y Defensa (${keys.label})</h5>
          <div class="movelist-rows">
            ${fundamentals
              .map(
                (item) => `
                <div class="move-row">
                  <div class="move-row-main">
                    <span class="move-row-name">${escapeHtml(item.name)}</span>
                    <span class="move-row-note">${escapeHtml(item.note)}</span>
                  </div>
                  <kbd class="move-key">${escapeHtml(item.cmd)}</kbd>
                </div>
              `
              )
              .join('')}
          </div>
        </section>

        <div class="movelist-right-col">
          <section class="movelist-section">
            <h5>Especiales y Súper</h5>
            <div class="movelist-rows">
              ${
                specials.length > 0
                  ? specials
                      .map(
                        (sp) => `
                      <div class="move-row is-special">
                        <div class="move-row-main">
                          <span class="move-row-name">
                            <span class="move-badge">${sp.label}</span>
                            ${escapeHtml(sp.name)}
                          </span>
                          <span class="move-row-note">
                            ${sp.dmg} DMG · Costo ${sp.cost} Energía${sp.tags.length ? ` · ${escapeHtml(sp.tags.join(' · '))}` : ''}
                          </span>
                        </div>
                        <kbd class="move-key">${escapeHtml(sp.cmd)}</kbd>
                      </div>
                    `
                      )
                      .join('')
                  : '<p class="movelist-empty">Sin técnicas especiales registradas.</p>'
              }
            </div>
          </section>

          <section class="movelist-section">
            <h5>Estados y Posturas</h5>
            <div class="movelist-rows">
              ${
                specStates.length > 0
                  ? specStates
                      .map(
                        (st) => `
                      <div class="move-row is-state">
                        <div class="move-row-main">
                          <span class="move-row-name">${escapeHtml(st.name)}</span>
                          <span class="move-row-note">
                            Costo ${Number(st.meterCost || 0)} Energía · ${Number(st.duration || 0)}s · ${escapeHtml(summarizeSpecialState(st, fighter.stances))}
                          </span>
                        </div>
                        <kbd class="move-key">${escapeHtml(keys.specialState)}</kbd>
                      </div>
                    `
                      )
                      .join('')
                  : '<p class="movelist-empty">Este luchador no usa transformaciones ni cambio de postura.</p>'
              }
            </div>
          </section>

          ${
            finisher
              ? `
              <section class="movelist-finisher-box">
                <div class="finisher-box-head">
                  <span class="finisher-kicker">★ FINISHER EXCLUSIVO</span>
                  <strong>${escapeHtml(finisher.name)}</strong>
                </div>
                ${
                  finisher.description
                    ? `<p class="finisher-box-cond" style="color:#fde68a">${escapeHtml(finisher.description)}</p>`
                    : ''
                }
                <div class="finisher-box-cmd">
                  <kbd class="move-key move-key-finisher">${escapeHtml(finisherSeq)}</kbd>
                  <span class="finisher-dir-note">(→ siempre apunta hacia el rival)</span>
                </div>
                <p class="finisher-box-cond">
                  Actívalo durante <strong>¡ACÁBALO!</strong> en la ronda decisiva, o en <strong>Entrenamiento</strong> con el rival ≤ 30% HP (atajo rápido: <kbd>F7</kbd>).
                </p>
              </section>
            `
              : ''
          }
        </div>
      </div>
    `;
  }
}
