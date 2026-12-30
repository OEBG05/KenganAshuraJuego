import { loadRoster } from './data/RosterLoader.js';
import { SpriteProcessor } from './graphics/SpriteProcessor.js';
import { GameEngine } from './engine/GameEngine.js';
import { CharacterSelectUI } from './ui/CharacterSelectUI.js';
import { TournamentUI } from './ui/TournamentUI.js';
import { PauseUI } from './ui/PauseUI.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { getAIDifficultyConfig } from './systems/AIController.js';
import { TournamentManager } from './systems/TournamentManager.js';

async function bootstrap() {
  const bannerEl = document.getElementById('system-banner');
  const selectScreen = document.getElementById('screen-select');
  const battleScreen = document.getElementById('screen-battle');
  const matchEndOverlay = document.getElementById('match-end-overlay');
  const winnerTitleEl = document.getElementById('match-winner-title');
  const winnerSubEl = document.getElementById('match-winner-sub');
  const battleModeLabel = document.getElementById('battle-mode-label');

  const backToSelectBtn = document.getElementById('back-to-select-btn');
  const battlePauseBtn = document.getElementById('battle-pause-btn');
  const rematchBtn = document.getElementById('rematch-btn');
  const overlayRematchBtn = document.getElementById('overlay-rematch-btn');
  const overlaySelectBtn = document.getElementById('overlay-select-btn');

  const toggleHitboxes = document.getElementById('toggle-hitboxes');
  const toggleDemoChroma = document.getElementById('toggle-demo-chroma');
  const headerAudioMuteBtn = document.getElementById('header-audio-mute-btn');
  const headerVolumeSlider = document.getElementById('header-volume-slider');
  const headerVolumeLabel = document.getElementById('header-volume-label');

  const showBanner = (html) => {
    if (!bannerEl) return;
    bannerEl.innerHTML = html;
    bannerEl.classList.remove('hidden');
  };

  if (window.location.protocol === 'file:') {
    showBanner(
      '<strong>Servidor local requerido:</strong> Los módulos ES6 y <code>fetch()</code> no funcionan abriendo el archivo directamente con <code>file://</code>. Ejecuta <code>python -m http.server 8000</code> en la carpeta del proyecto y abre <code>http://localhost:8000</code>.'
    );
    return;
  }

  let roster;
  try {
    roster = await loadRoster('./roster/index.json');
  } catch (err) {
    showBanner(`<strong>Error cargando el roster:</strong> ${err.message}`);
    return;
  }

  if (roster.errors.length > 0) {
    showBanner(
      `<strong>Advertencia en algunos JSON del roster:</strong><br/>${roster.errors.join('<br/>')}`
    );
  }

  if (roster.fighters.length === 0) {
    showBanner('<strong>Roster vacío:</strong> No se encontró ningún luchador válido en <code>/roster/</code>.');
    return;
  }

  const spriteProcessor = new SpriteProcessor();
  const audioSystem = new AudioSystem();
  audioSystem.preloadRoster(roster.fighters);
  const canvas = document.getElementById('game-canvas');

  let activeTournament = null;
  let tournamentMatchOutcome = null;

  const syncHeaderAudioUI = () => {
    const enabled = audioSystem.isEnabled();
    const pct = Math.round(audioSystem.getVolume() * 100);
    if (headerAudioMuteBtn) {
      headerAudioMuteBtn.textContent = enabled ? '🔊' : '🔇';
      headerAudioMuteBtn.classList.toggle('is-muted', !enabled);
    }
    if (headerVolumeSlider) {
      headerVolumeSlider.value = String(pct);
    }
    if (headerVolumeLabel) {
      headerVolumeLabel.textContent = enabled ? `${pct}%` : 'OFF';
    }
  };
  syncHeaderAudioUI();

  const closePauseOverlay = () => {
    pauseUI.close();
    engine.setPaused(false);
  };

  const openPauseOverlay = () => {
    if (battleScreen?.classList.contains('hidden')) return;
    if (!matchEndOverlay?.classList.contains('hidden')) return;
    if (!engine.canPause()) return;
    if (!engine.setPaused(true)) return;

    audioSystem.playUiCue('ui_nav');
    pauseUI.open({
      f1Config: engine.fighters[0]?.config || null,
      f2Config: engine.fighters[1]?.config || null,
      isTournament: Boolean(activeTournament),
      modeLabel: battleModeLabel?.textContent || ''
    });
  };

  const togglePause = () => {
    if (pauseUI.isOpen) {
      audioSystem.playUiCue('ui_confirm');
      closePauseOverlay();
    } else {
      openPauseOverlay();
    }
  };

  const showSelectScreen = () => {
    pauseUI.close();
    engine.stop();
    activeTournament = null;
    tournamentMatchOutcome = null;
    matchEndOverlay?.classList.add('hidden');
    battleScreen?.classList.add('hidden');
    tournamentUI.hide();
    selectScreen?.classList.remove('hidden');
  };

  const showTournamentBracket = async () => {
    pauseUI.close();
    if (!activeTournament) {
      showSelectScreen();
      return;
    }
    engine.stop();
    tournamentMatchOutcome = null;
    matchEndOverlay?.classList.add('hidden');
    battleScreen?.classList.add('hidden');
    selectScreen?.classList.add('hidden');
    tournamentUI.show();
    await tournamentUI.render(activeTournament);
  };

  const launchNextTournamentMatch = async () => {
    if (!activeTournament) return;
    const nextCfg = activeTournament.getNextMatchConfig();
    if (!nextCfg) return;

    pauseUI.close();
    tournamentMatchOutcome = null;
    tournamentUI.hide();
    selectScreen?.classList.add('hidden');
    battleScreen?.classList.remove('hidden');
    matchEndOverlay?.classList.add('hidden');

    if (backToSelectBtn) backToSelectBtn.textContent = '← Volver a Llaves';
    rematchBtn?.classList.add('hidden');

    if (battleModeLabel) {
      battleModeLabel.textContent = `Torneo · ${nextCfg.roundName} · ${nextCfg.difficultyLabel}`;
    }

    await engine.startMatch(nextCfg.p1, nextCfg.p2, '1p-cpu', {
      showHitboxes: Boolean(toggleHitboxes?.checked),
      useDemoChroma: Boolean(toggleDemoChroma?.checked),
      cpuDifficulty: nextCfg.difficulty
    });
  };

  const engine = new GameEngine(
    canvas,
    spriteProcessor,
    (result) => {
      pauseUI.close();
      const { winner, isDraw, reason, roundWins } = result;

      if (isDraw || !winner) {
        if (winnerTitleEl) winnerTitleEl.textContent = 'DOBLE EMPATE · DRAW';
        if (winnerSubEl) {
          winnerSubEl.textContent = `${reason || 'Igualdad total'} · Marcador ${roundWins[0]} - ${roundWins[1]}`;
        }
      } else {
        if (winnerTitleEl) winnerTitleEl.textContent = `${winner.name.toUpperCase()} GANA`;
        if (winnerSubEl) {
          const detail = reason ? `${winner.epithet} · ${reason}` : winner.epithet;
          winnerSubEl.textContent = `${detail} · Marcador ${roundWins[0]} - ${roundWins[1]}`;
        }
      }

      if (activeTournament) {
        tournamentMatchOutcome = activeTournament.recordPlayerMatchResult(result);
        if (tournamentMatchOutcome.isDraw) {
          if (overlayRematchBtn) overlayRematchBtn.textContent = 'Desempate (Revancha)';
          if (overlaySelectBtn) overlaySelectBtn.textContent = 'Abandonar Torneo';
        } else if (tournamentMatchOutcome.playerWon) {
          if (overlayRematchBtn) {
            overlayRematchBtn.textContent = tournamentMatchOutcome.isFinal
              ? 'RECLAMAR TÍTULO'
              : 'VER LLAVES / SIGUIENTE RONDA';
          }
          if (overlaySelectBtn) {
            overlaySelectBtn.textContent = tournamentMatchOutcome.isFinal
              ? 'Menú Principal'
              : 'Abandonar Torneo';
          }
        } else {
          if (overlayRematchBtn) overlayRematchBtn.textContent = 'VER RESULTADO DEL TORNEO';
          if (overlaySelectBtn) overlaySelectBtn.textContent = 'Menú Principal';
        }
      } else {
        if (overlayRematchBtn) overlayRematchBtn.textContent = 'Revancha';
        if (overlaySelectBtn) overlaySelectBtn.textContent = 'Cambiar Luchadores';
      }

      matchEndOverlay?.classList.remove('hidden');
    },
    audioSystem
  );

  const pauseUI = new PauseUI(audioSystem, {
    onResume: () => closePauseOverlay(),
    onRestart: async () => {
      if (activeTournament) return;
      closePauseOverlay();
      matchEndOverlay?.classList.add('hidden');
      await engine.rematch();
    },
    onExit: () => showSelectScreen(),
    onAudioChanged: () => syncHeaderAudioUI()
  });

  const tournamentUI = new TournamentUI(
    spriteProcessor,
    {
      onFightNext: () => launchNextTournamentMatch(),
      onAbandon: () => showSelectScreen(),
      onMainMenu: () => showSelectScreen(),
      onNewTournament: async () => {
        if (!activeTournament) {
          showSelectScreen();
          return;
        }
        activeTournament = new TournamentManager(
          roster.fighters,
          activeTournament.playerFighter,
          activeTournament.size
        );
        await showTournamentBracket();
      }
    },
    audioSystem
  );

  const selectUI = new CharacterSelectUI(
    roster.fighters,
    spriteProcessor,
    async ({ p1, p2, mode, cpuDifficulty, tournamentSize }) => {
      if (mode === 'tournament') {
        activeTournament = new TournamentManager(roster.fighters, p1, tournamentSize);
        await showTournamentBracket();
        return;
      }

      pauseUI.close();
      activeTournament = null;
      tournamentMatchOutcome = null;
      tournamentUI.hide();
      selectScreen?.classList.add('hidden');
      battleScreen?.classList.remove('hidden');
      matchEndOverlay?.classList.add('hidden');

      if (backToSelectBtn) backToSelectBtn.textContent = '← Selección de Luchadores';
      rematchBtn?.classList.remove('hidden');

      if (battleModeLabel) {
        const modeNames = {
          '1p-cpu': '1P vs CPU',
          '2p-local': '2P Local',
          'cpu-cpu': 'CPU vs CPU',
          'training': 'Entrenamiento'
        };
        const baseLabel = modeNames[mode] || mode;
        if (mode === '1p-cpu' || mode === 'cpu-cpu') {
          const diffLabel = getAIDifficultyConfig(cpuDifficulty).label;
          battleModeLabel.textContent = `${baseLabel} · ${diffLabel}`;
        } else {
          battleModeLabel.textContent = baseLabel;
        }
      }

      await engine.startMatch(p1, p2, mode, {
        showHitboxes: Boolean(toggleHitboxes?.checked),
        useDemoChroma: Boolean(toggleDemoChroma?.checked),
        cpuDifficulty
      });
    },
    audioSystem
  );

  headerAudioMuteBtn?.addEventListener('click', () => {
    const next = !audioSystem.isEnabled();
    audioSystem.setEnabled(next);
    syncHeaderAudioUI();
    pauseUI.syncAudioControls();
    if (next) audioSystem.playUiCue('ui_nav');
  });

  headerVolumeSlider?.addEventListener('input', (e) => {
    const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    audioSystem.setVolume(pct / 100);
    if (pct > 0 && !audioSystem.isEnabled()) {
      audioSystem.setEnabled(true);
    }
    syncHeaderAudioUI();
    pauseUI.syncAudioControls();
  });

  toggleHitboxes?.addEventListener('change', (e) => {
    engine.setShowHitboxes(e.target.checked);
  });

  toggleDemoChroma?.addEventListener('change', async (e) => {
    const enabled = Boolean(e.target.checked);
    selectUI.setUseDemoChroma(enabled);
    tournamentUI.setUseDemoChroma(enabled);
    await engine.setUseDemoChroma(enabled);
    if (activeTournament && !document.getElementById('screen-tournament')?.classList.contains('hidden')) {
      await tournamentUI.render(activeTournament);
    }
  });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' && document.activeElement?.type !== 'range') return;
    if (activeTag === 'TEXTAREA') return;

    if (pauseUI.isOpen) {
      pauseUI.handleKeyDown(e);
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!battleScreen?.classList.contains('hidden') && matchEndOverlay?.classList.contains('hidden')) {
        if (engine.canPause()) {
          e.preventDefault();
          openPauseOverlay();
        }
      }
    }
  });

  const handleBackFromBattle = async () => {
    pauseUI.close();
    if (activeTournament && !tournamentMatchOutcome) {
      await showTournamentBracket();
      return;
    }
    showSelectScreen();
  };

  const handleRematch = async () => {
    pauseUI.close();
    matchEndOverlay?.classList.add('hidden');
    await engine.rematch();
  };

  const handleOverlayPrimary = async () => {
    if (activeTournament) {
      if (tournamentMatchOutcome?.isDraw) {
        await handleRematch();
        return;
      }
      await showTournamentBracket();
      return;
    }
    await handleRematch();
  };

  battlePauseBtn?.addEventListener('click', togglePause);
  backToSelectBtn?.addEventListener('click', handleBackFromBattle);
  overlaySelectBtn?.addEventListener('click', showSelectScreen);
  rematchBtn?.addEventListener('click', handleRematch);
  overlayRematchBtn?.addEventListener('click', handleOverlayPrimary);
}

bootstrap();
