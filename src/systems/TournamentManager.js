import { getAIDifficultyConfig } from './AIController.js';

export const TOURNAMENT_TITLES_STORAGE_KEY = 'kengan_tournament_titles';
export const DEFAULT_TOURNAMENT_SIZE = 8;
export const ICONIC_SEED_IDS = Object.freeze([
  'kuroki',
  'agito',
  'ohma',
  'raian',
  'wakatsuki',
  'julius'
]);

const ICONIC_SEED_SET = new Set(ICONIC_SEED_IDS);

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getRoundMeta(totalRounds, roundIndex) {
  const remaining = totalRounds - roundIndex;
  if (remaining === 1) {
    return { name: 'Gran Final', shortName: 'Final', difficulty: 'kengan' };
  }
  if (remaining === 2) {
    return { name: 'Semifinal', shortName: 'Semifinal', difficulty: 'hard' };
  }
  if (remaining === 3) {
    // Cuartos: en torneo de 8 es Ronda 1 (normal); en torneo de 16 es Ronda 2 (hard)
    const difficulty = totalRounds >= 4 ? 'hard' : 'normal';
    return { name: 'Cuartos', shortName: 'Cuartos', difficulty };
  }
  return { name: 'Octavos', shortName: 'Octavos', difficulty: 'normal' };
}

function computeFighterPower(fighter) {
  if (!fighter) return 0;
  const stats = fighter.stats || {};
  const attacks = fighter.attacks || {};
  const hpScore = (stats.maxHp || 1000) * 0.045;
  const speedScore = (stats.walkSpeed || 5) * 4.2 + (stats.dashSpeed || 12) * 1.1;
  const heavyDmg = (attacks.heavy?.damage || 100) * (attacks.heavy?.multiHit?.hits || 1);
  const specialDmg = (attacks.special?.damage || 120) * (attacks.special?.multiHit?.hits || 1);
  const superDmg = (attacks.super?.damage || 220) * (attacks.super?.multiHit?.hits || 1);
  const offenseScore = heavyDmg * 0.14 + specialDmg * 0.1 + superDmg * 0.05;
  const seedBonus = ICONIC_SEED_SET.has(fighter.id) ? 14 : 0;
  return hpScore + speedScore + offenseScore + seedBonus;
}

export function loadTournamentTitles() {
  const empty = { totalTitles: 0, byFighter: {}, history: [] };
  try {
    const raw = window.localStorage?.getItem(TOURNAMENT_TITLES_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      totalTitles: Math.max(0, Number(parsed.totalTitles) || 0),
      byFighter: parsed.byFighter && typeof parsed.byFighter === 'object' ? parsed.byFighter : {},
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch {
    return empty;
  }
}

function saveTournamentTitleRecord(fighter, stats, size) {
  const current = loadTournamentTitles();
  current.totalTitles += 1;

  const prevEntry = current.byFighter[fighter.id] || { name: fighter.name, titles: 0 };
  current.byFighter[fighter.id] = {
    name: fighter.name,
    titles: (Number(prevEntry.titles) || 0) + 1
  };

  current.history.unshift({
    fighterId: fighter.id,
    fighterName: fighter.name,
    size,
    roundsWon: stats.roundsWon,
    kos: stats.kos,
    fatalities: stats.fatalities,
    date: new Date().toISOString()
  });
  if (current.history.length > 25) {
    current.history.length = 25;
  }

  try {
    window.localStorage?.setItem(TOURNAMENT_TITLES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignorar si localStorage no está disponible
  }
  return current;
}

export class TournamentManager {
  constructor(roster, playerFighter, size = DEFAULT_TOURNAMENT_SIZE) {
    const requestedSize = Number(size) === 16 ? 16 : 8;
    const uniqueRoster = this.#dedupeRoster(roster);

    this.size = uniqueRoster.length >= requestedSize ? requestedSize : uniqueRoster.length >= 8 ? 8 : 4;
    this.totalRounds = Math.round(Math.log2(this.size));
    this.playerFighter = playerFighter;
    this.currentRoundIndex = 0;
    this.status = 'in_progress'; // 'in_progress' | 'eliminated' | 'champion'
    this.eliminatedRoundName = null;
    this.eliminatedBy = null;
    this.lastMatchResult = null;
    this.titlesSnapshot = loadTournamentTitles();

    this.stats = {
      matchesWon: 0,
      roundsWon: 0,
      kos: 0,
      fatalities: 0,
      defeatedOpponents: []
    };

    this.participants = this.#buildSeededParticipants(uniqueRoster, playerFighter, this.size);
    this.rounds = this.#buildEmptyBracket(this.participants, this.totalRounds);
  }

  #dedupeRoster(roster) {
    const seen = new Set();
    const out = [];
    for (const f of roster || []) {
      if (!f || !f.id || seen.has(f.id)) continue;
      seen.add(f.id);
      out.push(f);
    }
    return out;
  }

  #buildSeededParticipants(roster, playerFighter, size) {
    const others = roster.filter((f) => f.id !== playerFighter.id);
    const iconicCandidates = others.filter((f) => ICONIC_SEED_SET.has(f.id));

    // Cabeza de serie icónico en el extremo opuesto del bracket (lado contrario al jugador)
    const oppositeSeed =
      iconicCandidates.length > 0
        ? iconicCandidates[Math.floor(Math.random() * iconicCandidates.length)]
        : null;

    const pool = shuffleArray(
      oppositeSeed ? others.filter((f) => f.id !== oppositeSeed.id) : others
    );

    const slots = new Array(size).fill(null);
    slots[0] = playerFighter;

    if (oppositeSeed && size >= 2) {
      slots[size - 1] = oppositeSeed;
    }

    let poolIdx = 0;
    for (let i = 0; i < size; i += 1) {
      if (!slots[i] && poolIdx < pool.length) {
        slots[i] = pool[poolIdx];
        poolIdx += 1;
      }
    }

    return slots;
  }

  #buildEmptyBracket(participants, totalRounds) {
    const rounds = [];
    for (let r = 0; r < totalRounds; r += 1) {
      const meta = getRoundMeta(totalRounds, r);
      const diffCfg = getAIDifficultyConfig(meta.difficulty);
      const matchCount = participants.length / Math.pow(2, r + 1);
      const matches = [];

      for (let m = 0; m < matchCount; m += 1) {
        const p1 = r === 0 ? participants[m * 2] : null;
        const p2 = r === 0 ? participants[m * 2 + 1] : null;
        const isPlayerMatch = Boolean(
          (p1 && p1.id === this.playerFighter.id) || (p2 && p2.id === this.playerFighter.id)
        );
        matches.push({
          id: `r${r}_m${m}`,
          roundIndex: r,
          matchIndex: m,
          p1,
          p2,
          winner: null,
          loser: null,
          isPlayerMatch,
          simulated: false,
          resultSummary: null,
          finisherUsed: false
        });
      }

      rounds.push({
        roundIndex: r,
        name: meta.name,
        shortName: meta.shortName,
        difficulty: meta.difficulty,
        difficultyLabel: diffCfg.label,
        matches
      });
    }
    return rounds;
  }

  getCurrentRound() {
    return this.rounds[this.currentRoundIndex] || null;
  }

  getCurrentPlayerMatch() {
    if (this.status !== 'in_progress') return null;
    const round = this.getCurrentRound();
    if (!round) return null;
    return round.matches.find((m) => m.isPlayerMatch && !m.winner) || null;
  }

  getNextMatchConfig() {
    const round = this.getCurrentRound();
    const match = this.getCurrentPlayerMatch();
    if (!round || !match || !match.p1 || !match.p2) return null;

    const opponent = match.p1.id === this.playerFighter.id ? match.p2 : match.p1;
    return {
      roundIndex: round.roundIndex,
      roundName: round.name,
      difficulty: round.difficulty,
      difficultyLabel: round.difficultyLabel,
      p1: this.playerFighter,
      p2: opponent,
      match
    };
  }

  #advanceWinnerToNextRound(roundIndex, matchIndex, winner) {
    const nextRound = this.rounds[roundIndex + 1];
    if (!nextRound || !winner) return;
    const targetMatch = nextRound.matches[Math.floor(matchIndex / 2)];
    if (!targetMatch) return;

    if (matchIndex % 2 === 0) {
      targetMatch.p1 = winner;
    } else {
      targetMatch.p2 = winner;
    }

    if (winner.id === this.playerFighter.id) {
      targetMatch.isPlayerMatch = true;
    }
  }

  #simulateMatch(match) {
    if (!match || match.winner || !match.p1 || !match.p2) return;

    const score1 = computeFighterPower(match.p1) * (0.76 + Math.random() * 0.48);
    const score2 = computeFighterPower(match.p2) * (0.76 + Math.random() * 0.48);
    const winner = score1 >= score2 ? match.p1 : match.p2;
    const loser = winner === match.p1 ? match.p2 : match.p1;

    const closeMatch = Math.abs(score1 - score2) < 14;
    match.winner = winner;
    match.loser = loser;
    match.simulated = true;
    match.resultSummary = closeMatch ? '2 - 1' : '2 - 0';

    this.#advanceWinnerToNextRound(match.roundIndex, match.matchIndex, winner);
  }

  /**
   * Registra el resultado del combate real del jugador y simula las llaves paralelas
   * de la ronda actual.
   */
  recordPlayerMatchResult(matchResult) {
    const round = this.getCurrentRound();
    const match = this.getCurrentPlayerMatch();
    if (!round || !match) {
      return { status: this.status, isDraw: false };
    }

    const { winnerIndex, isDraw, reason, roundWins = [0, 0], finisherCompleted = false, outcomeType = null } =
      matchResult || {};

    if (isDraw) {
      this.lastMatchResult = {
        roundName: round.name,
        isDraw: true,
        playerWon: false,
        reason: reason || 'Empate técnico',
        roundWins
      };
      return { status: this.status, isDraw: true, playerWon: false };
    }

    const opponent = match.p1.id === this.playerFighter.id ? match.p2 : match.p1;
    const playerWon = winnerIndex === 0;
    const winner = playerWon ? this.playerFighter : opponent;
    const loser = playerWon ? opponent : this.playerFighter;

    match.winner = winner;
    match.loser = loser;
    match.simulated = false;
    match.finisherUsed = Boolean(playerWon && finisherCompleted);
    match.resultSummary = `${roundWins[0]} - ${roundWins[1]}${
      finisherCompleted ? ' · FINISH' : outcomeType === 'timeout' ? ' · TIEMPO' : ' · K.O.'
    }`;

    this.stats.roundsWon += Number(roundWins[0]) || 0;
    if (playerWon) {
      this.stats.matchesWon += 1;
      if (finisherCompleted) {
        this.stats.fatalities += 1;
        this.stats.kos += 1;
      } else if (outcomeType === 'ko') {
        this.stats.kos += 1;
      }
      this.stats.defeatedOpponents.push({
        fighter: opponent,
        roundName: round.name,
        difficultyLabel: round.difficultyLabel,
        reason: reason || 'Victoria',
        finisherUsed: Boolean(finisherCompleted)
      });
    }

    this.#advanceWinnerToNextRound(round.roundIndex, match.matchIndex, winner);

    // Simular las demás llaves de esta misma ronda
    for (const m of round.matches) {
      if (!m.winner) {
        this.#simulateMatch(m);
      }
    }

    this.lastMatchResult = {
      roundName: round.name,
      isDraw: false,
      playerWon,
      opponent,
      reason: reason || (playerWon ? 'Victoria' : 'Derrota'),
      roundWins,
      finisherCompleted: Boolean(finisherCompleted)
    };

    if (!playerWon) {
      this.status = 'eliminated';
      this.eliminatedRoundName = round.name;
      this.eliminatedBy = opponent;
      return {
        status: this.status,
        isDraw: false,
        playerWon: false,
        isFinal: round.roundIndex === this.totalRounds - 1
      };
    }

    const wasFinal = round.roundIndex === this.totalRounds - 1;
    if (wasFinal) {
      this.status = 'champion';
      this.titlesSnapshot = saveTournamentTitleRecord(this.playerFighter, this.stats, this.size);
      return {
        status: this.status,
        isDraw: false,
        playerWon: true,
        isFinal: true
      };
    }

    this.currentRoundIndex += 1;
    this.status = 'in_progress';
    return {
      status: this.status,
      isDraw: false,
      playerWon: true,
      isFinal: false
    };
  }
}
