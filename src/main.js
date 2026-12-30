import { loadRoster } from './data/RosterLoader.js';
import { SpriteProcessor } from './graphics/SpriteProcessor.js';
import { GameEngine } from './engine/GameEngine.js';
import { CharacterSelectUI } from './ui/CharacterSelectUI.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { getAIDifficultyConfig } from './systems/AIController.js';

async function bootstrap() {
  const bannerEl = document.getElementById('system-banner');
  const selectScreen = document.getElementById('screen-select');
  const battleScreen = document.getElementById('screen-battle');
  const matchEndOverlay = document.getElementById('match-end-overlay');
  const winnerTitleEl = document.getElementById('match-winner-title');
  const winnerSubEl = document.getElementById('match-winner-sub');
  const battleModeLabel = document.getElementById('battle-mode-label');

  const toggleHitboxes = document.getElementById('toggle-hitboxes');
  const toggleDemoChroma = document.getElementById('toggle-demo-chroma');
  const toggleAudio = document.getElementById('toggle-audio');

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
  if (toggleAudio) {
    audioSystem.setEnabled(toggleAudio.checked);
  }
  audioSystem.preloadRoster(roster.fighters);
  const canvas = document.getElementById('game-canvas');

  const engine = new GameEngine(canvas, spriteProcessor, ({ winner, isDraw, reason, roundWins }) => {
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
    matchEndOverlay?.classList.remove('hidden');
  }, audioSystem);

  const selectUI = new CharacterSelectUI(roster.fighters, spriteProcessor, async ({ p1, p2, mode, cpuDifficulty }) => {
    selectScreen?.classList.add('hidden');
    battleScreen?.classList.remove('hidden');
    matchEndOverlay?.classList.add('hidden');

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
  }, audioSystem);

  toggleAudio?.addEventListener('change', (e) => {
    audioSystem.setEnabled(e.target.checked);
  });

  toggleHitboxes?.addEventListener('change', (e) => {
    engine.setShowHitboxes(e.target.checked);
  });

  toggleDemoChroma?.addEventListener('change', async (e) => {
    const enabled = Boolean(e.target.checked);
    selectUI.setUseDemoChroma(enabled);
    await engine.setUseDemoChroma(enabled);
  });

  const backToSelect = () => {
    engine.stop();
    matchEndOverlay?.classList.add('hidden');
    battleScreen?.classList.add('hidden');
    selectScreen?.classList.remove('hidden');
  };

  const handleRematch = async () => {
    matchEndOverlay?.classList.add('hidden');
    await engine.rematch();
  };

  document.getElementById('back-to-select-btn')?.addEventListener('click', backToSelect);
  document.getElementById('overlay-select-btn')?.addEventListener('click', backToSelect);
  document.getElementById('rematch-btn')?.addEventListener('click', handleRematch);
  document.getElementById('overlay-rematch-btn')?.addEventListener('click', handleRematch);
}

bootstrap();
