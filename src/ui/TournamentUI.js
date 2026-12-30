import { getArchetype } from '../config/archetypes.js';
import { Fighter } from '../entities/Fighter.js';
import { loadTournamentTitles } from '../systems/TournamentManager.js';

function getInitials(name) {
  return String(name || '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export class TournamentUI {
  constructor(spriteProcessor, callbacks = {}, audioSystem = null) {
    this.spriteProcessor = spriteProcessor;
    this.onFightNext = callbacks.onFightNext || null;
    this.onAbandon = callbacks.onAbandon || null;
    this.onNewTournament = callbacks.onNewTournament || null;
    this.onMainMenu = callbacks.onMainMenu || null;
    this.audioSystem = audioSystem;
    this.useDemoChroma = false;

    this.screenEl = document.getElementById('screen-tournament');
    this.roundBadgeEl = document.getElementById('tournament-round-badge');
    this.titlesBadgeEl = document.getElementById('tournament-titles-badge');
    this.nextCardEl = document.getElementById('tournament-next-card');
    this.outcomeCardEl = document.getElementById('tournament-outcome-card');
    this.bracketEl = document.getElementById('tournament-bracket');

    this.nextRoundTagEl = document.getElementById('tournament-next-round-tag');
    this.playerNameEl = document.getElementById('tournament-player-name');
    this.playerEpithetEl = document.getElementById('tournament-player-epithet');
    this.playerCanvasEl = document.getElementById('tournament-player-canvas');
    this.rivalNameEl = document.getElementById('tournament-rival-name');
    this.rivalEpithetEl = document.getElementById('tournament-rival-epithet');
    this.rivalMetaEl = document.getElementById('tournament-rival-meta');
    this.rivalCanvasEl = document.getElementById('tournament-rival-canvas');

    this.fightBtn = document.getElementById('tournament-fight-btn');
    this.abandonBtn = document.getElementById('tournament-abandon-btn');

    this.#bindEvents();
  }

  setUseDemoChroma(enabled) {
    this.useDemoChroma = Boolean(enabled);
  }

  #bindEvents() {
    this.fightBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_confirm');
      this.onFightNext?.();
    });

    this.abandonBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.onAbandon?.();
    });
  }

  show() {
    this.screenEl?.classList.remove('hidden');
  }

  hide() {
    this.screenEl?.classList.add('hidden');
  }

  async render(tournament) {
    if (!tournament) return;

    const titlesData = tournament.titlesSnapshot || loadTournamentTitles();
    if (this.titlesBadgeEl) {
      this.titlesBadgeEl.textContent = `Títulos Kengan: ${titlesData.totalTitles}`;
    }

    const nextCfg = tournament.getNextMatchConfig();

    if (this.roundBadgeEl) {
      if (tournament.status === 'champion') {
        this.roundBadgeEl.textContent = 'CAMPEÓN DEL TORNEO';
      } else if (tournament.status === 'eliminated') {
        this.roundBadgeEl.textContent = `ELIMINADO · ${(tournament.eliminatedRoundName || 'Torneo').toUpperCase()}`;
      } else if (nextCfg) {
        this.roundBadgeEl.textContent = `${nextCfg.roundName.toUpperCase()} · ${nextCfg.difficultyLabel.toUpperCase()}`;
      }
    }

    if (tournament.status === 'in_progress' && nextCfg) {
      this.nextCardEl?.classList.remove('hidden');
      this.outcomeCardEl?.classList.add('hidden');
      await this.#renderNextMatchCard(nextCfg);
    } else {
      this.nextCardEl?.classList.add('hidden');
      this.outcomeCardEl?.classList.remove('hidden');
      await this.#renderOutcomeCard(tournament, titlesData);
    }

    this.#renderBracket(tournament);
  }

  async #renderFighterMiniCanvas(canvas, fighterData, slotIndex, facing) {
    if (!canvas || !fighterData) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = slotIndex === 0 ? 'rgba(239, 68, 68, 0.35)' : 'rgba(59, 130, 246, 0.35)';
    ctx.fillRect(20, canvas.height - 18, canvas.width - 40, 3);

    const previewFighter = new Fighter(
      fighterData,
      slotIndex,
      canvas.width * 0.5,
      facing,
      this.spriteProcessor
    );
    previewFighter.y = canvas.height - 18;
    await previewFighter.initSprites(this.useDemoChroma);
    previewFighter.render(ctx, { showHitboxes: false, useDemoChroma: this.useDemoChroma });
  }

  async #renderNextMatchCard(nextCfg) {
    const { p1, p2, roundName, difficulty, difficultyLabel } = nextCfg;
    const rivalArch = getArchetype(p2.archetype);

    if (this.nextRoundTagEl) {
      this.nextRoundTagEl.textContent = `${roundName.toUpperCase()} · DIFICULTAD ${difficultyLabel.toUpperCase()}`;
      this.nextRoundTagEl.dataset.difficulty = difficulty;
    }

    if (this.playerNameEl) this.playerNameEl.textContent = p1.name;
    if (this.playerEpithetEl) this.playerEpithetEl.textContent = p1.epithet || 'Gladiador Kengan';
    if (this.rivalNameEl) this.rivalNameEl.textContent = p2.name;
    if (this.rivalEpithetEl) this.rivalEpithetEl.textContent = p2.epithet || 'Gladiador Kengan';
    if (this.rivalMetaEl) {
      this.rivalMetaEl.textContent = `${rivalArch.name} · ${p2.subStyle}`;
    }

    await Promise.all([
      this.#renderFighterMiniCanvas(this.playerCanvasEl, p1, 0, 1),
      this.#renderFighterMiniCanvas(this.rivalCanvasEl, p2, 1, -1)
    ]);
  }

  async #renderOutcomeCard(tournament, titlesData) {
    if (!this.outcomeCardEl) return;

    const isChampion = tournament.status === 'champion';
    const player = tournament.playerFighter;
    const fighterTitles = titlesData.byFighter?.[player.id]?.titles || 0;

    this.outcomeCardEl.className = `tournament-outcome-card ${isChampion ? 'is-champion' : 'is-eliminated'}`;

    const pathHtml =
      tournament.stats.defeatedOpponents.length > 0
        ? tournament.stats.defeatedOpponents
            .map(
              (item) => `
                <div class="outcome-path-item">
                  <span class="outcome-round-pill">${item.roundName}</span>
                  <strong>${item.fighter.name}</strong>
                  <span class="outcome-reason">${item.finisherUsed ? 'KENGAN FINISH' : item.reason}</span>
                </div>
              `
            )
            .join('')
        : '<p class="outcome-empty-path">Caíste en tu primer enfrentamiento del torneo.</p>';

    if (isChampion) {
      this.outcomeCardEl.innerHTML = `
        <div class="outcome-layout">
          <div class="outcome-portrait-wrap">
            <canvas id="tournament-outcome-canvas" width="180" height="170"></canvas>
          </div>
          <div class="outcome-body">
            <p class="outcome-kicker">TORNEO DE ANIQUILACIÓN KENGAN · ${tournament.size} LUCHADORES</p>
            <h2>CAMPEÓN DEL TORNEO KENGAN</h2>
            <p class="outcome-winner-name">${player.name} <span class="epithet">· ${player.epithet || 'Campeón'}</span></p>
            <div class="outcome-stats-row">
              <span class="outcome-stat"><strong>${tournament.stats.matchesWon}</strong> Combates</span>
              <span class="outcome-stat"><strong>${tournament.stats.roundsWon}</strong> Rondas</span>
              <span class="outcome-stat"><strong>${tournament.stats.kos}</strong> K.O.s</span>
              <span class="outcome-stat"><strong>${tournament.stats.fatalities}</strong> Fatalities</span>
              <span class="outcome-stat highlight"><strong>${titlesData.totalTitles}</strong> Títulos totales (${fighterTitles} con ${player.name.split(' ')[0]})</span>
            </div>
            <div class="outcome-path">
              <div class="outcome-path-title">Recorrido de rivales vencidos</div>
              <div class="outcome-path-list">${pathHtml}</div>
            </div>
            <div class="outcome-actions">
              <button type="button" id="tournament-new-btn" class="start-btn">Nuevo Torneo</button>
              <button type="button" id="tournament-menu-btn" class="secondary-btn">Menú Principal</button>
            </div>
          </div>
        </div>
      `;
    } else {
      const killerName = tournament.eliminatedBy ? tournament.eliminatedBy.name : 'tu rival';
      this.outcomeCardEl.innerHTML = `
        <div class="outcome-layout">
          <div class="outcome-portrait-wrap">
            <canvas id="tournament-outcome-canvas" width="180" height="170"></canvas>
          </div>
          <div class="outcome-body">
            <p class="outcome-kicker">TORNEO DE ANIQUILACIÓN KENGAN · ${tournament.size} LUCHADORES</p>
            <h2>ELIMINADO EN ${(tournament.eliminatedRoundName || 'EL TORNEO').toUpperCase()}</h2>
            <p class="outcome-winner-name">${player.name} cayó ante <strong>${killerName}</strong></p>
            <div class="outcome-stats-row">
              <span class="outcome-stat"><strong>${tournament.stats.matchesWon}</strong> Victorias</span>
              <span class="outcome-stat"><strong>${tournament.stats.roundsWon}</strong> Rondas ganadas</span>
              <span class="outcome-stat"><strong>${tournament.stats.kos}</strong> K.O.s</span>
              <span class="outcome-stat"><strong>${tournament.stats.fatalities}</strong> Fatalities</span>
            </div>
            <div class="outcome-path">
              <div class="outcome-path-title">Rivales derrotados antes de caer</div>
              <div class="outcome-path-list">${pathHtml}</div>
            </div>
            <div class="outcome-actions">
              <button type="button" id="tournament-new-btn" class="start-btn">Nuevo Torneo</button>
              <button type="button" id="tournament-menu-btn" class="secondary-btn">Menú Principal</button>
            </div>
          </div>
        </div>
      `;
    }

    document.getElementById('tournament-new-btn')?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_confirm');
      this.onNewTournament?.();
    });
    document.getElementById('tournament-menu-btn')?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.onMainMenu?.();
    });

    const outcomeCanvas = document.getElementById('tournament-outcome-canvas');
    await this.#renderFighterMiniCanvas(outcomeCanvas, player, 0, 1);
  }

  #renderBracket(tournament) {
    if (!this.bracketEl) return;
    this.bracketEl.innerHTML = '';
    this.bracketEl.classList.toggle('bracket-16', tournament.size === 16);

    const playerId = tournament.playerFighter.id;

    for (const round of tournament.rounds) {
      const col = document.createElement('div');
      col.className = 'bracket-round';
      if (
        tournament.status === 'in_progress' &&
        round.roundIndex === tournament.currentRoundIndex
      ) {
        col.classList.add('is-current-round');
      }

      const header = document.createElement('div');
      header.className = 'bracket-round-header';
      header.innerHTML = `
        <span class="round-title">${round.name}</span>
        <span class="round-diff-pill diff-${round.difficulty}">${round.difficultyLabel}</span>
      `;
      col.appendChild(header);

      const matchesWrap = document.createElement('div');
      matchesWrap.className = 'bracket-matches';

      for (const match of round.matches) {
        const card = document.createElement('div');
        card.className = 'bracket-match';
        const isNextPlayerMatch =
          tournament.status === 'in_progress' &&
          round.roundIndex === tournament.currentRoundIndex &&
          match.isPlayerMatch &&
          !match.winner;

        if (match.isPlayerMatch) card.classList.add('is-player-match');
        if (isNextPlayerMatch) card.classList.add('is-next-match');
        if (match.winner) card.classList.add('is-resolved');

        card.appendChild(this.#buildSlotRow(match.p1, match, playerId));
        card.appendChild(this.#buildSlotRow(match.p2, match, playerId));

        const footer = document.createElement('div');
        footer.className = 'bracket-match-footer';
        if (isNextPlayerMatch) {
          footer.textContent = 'TU PRÓXIMO COMBATE';
          footer.classList.add('is-next');
        } else if (match.resultSummary) {
          footer.textContent = match.simulated
            ? `CPU · ${match.resultSummary}`
            : match.resultSummary;
        } else {
          footer.textContent = 'Pendiente';
        }
        card.appendChild(footer);
        matchesWrap.appendChild(card);
      }

      col.appendChild(matchesWrap);
      this.bracketEl.appendChild(col);
    }
  }

  #buildSlotRow(fighter, match, playerId) {
    const row = document.createElement('div');
    row.className = 'bracket-slot';

    if (!fighter) {
      row.classList.add('is-tbd');
      row.innerHTML = `<span class="slot-emblem tbd">?</span><span class="slot-name">Por definir</span>`;
      return row;
    }

    const isPlayer = fighter.id === playerId;
    const isWinner = match.winner && match.winner.id === fighter.id;
    const isEliminated = match.loser && match.loser.id === fighter.id;

    if (isPlayer) row.classList.add('is-player');
    if (isWinner) row.classList.add('is-winner');
    if (isEliminated) row.classList.add('is-eliminated');

    const emblem = document.createElement('span');
    emblem.className = 'slot-emblem';
    emblem.style.background = `linear-gradient(135deg, ${fighter.render.colors.primary}, ${fighter.render.colors.secondary})`;
    emblem.textContent = getInitials(fighter.name);

    const name = document.createElement('span');
    name.className = 'slot-name';
    name.textContent = fighter.name;

    row.append(emblem, name);

    if (isPlayer) {
      const tag = document.createElement('span');
      tag.className = 'slot-player-badge';
      tag.textContent = 'TÚ';
      row.appendChild(tag);
    } else if (isWinner) {
      const tag = document.createElement('span');
      tag.className = 'slot-win-mark';
      tag.textContent = '✓';
      row.appendChild(tag);
    }

    return row;
  }
}
