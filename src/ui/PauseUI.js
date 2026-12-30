import { MoveListUI } from './MoveListUI.js';

export class PauseUI {
  constructor(audioSystem, callbacks = {}) {
    this.audioSystem = audioSystem;
    this.onResume = callbacks.onResume || null;
    this.onRestart = callbacks.onRestart || null;
    this.onExit = callbacks.onExit || null;
    this.onAudioChanged = callbacks.onAudioChanged || null;

    this.isOpen = false;
    this.view = 'menu'; // 'menu' | 'movelist' | 'audio'
    this.isTournament = false;
    this.confirmingAbandon = false;
    this.focusedIndex = 0;

    this.overlayEl = document.getElementById('pause-overlay');
    this.titleEl = document.getElementById('pause-title');
    this.subtitleEl = document.getElementById('pause-subtitle');

    this.menuViewEl = document.getElementById('pause-view-menu');
    this.movelistViewEl = document.getElementById('pause-view-movelist');
    this.audioViewEl = document.getElementById('pause-view-audio');

    this.resumeBtn = document.getElementById('pause-resume-btn');
    this.movelistBtn = document.getElementById('pause-movelist-btn');
    this.audioBtn = document.getElementById('pause-audio-btn');
    this.restartBtn = document.getElementById('pause-restart-btn');
    this.exitBtn = document.getElementById('pause-exit-btn');

    this.confirmBoxEl = document.getElementById('pause-abandon-confirm');
    this.confirmYesBtn = document.getElementById('pause-confirm-abandon-yes');
    this.confirmNoBtn = document.getElementById('pause-confirm-abandon-no');

    this.movelistTabP1 = document.getElementById('movelist-tab-p1');
    this.movelistTabP2 = document.getElementById('movelist-tab-p2');
    this.movelistBackBtn = document.getElementById('movelist-back-btn');
    this.movelistBodyEl = document.getElementById('movelist-body');

    this.audioMuteBtn = document.getElementById('pause-mute-btn');
    this.audioVolumeSlider = document.getElementById('pause-volume-slider');
    this.audioVolumeValue = document.getElementById('pause-volume-value');
    this.audioBackBtn = document.getElementById('pause-audio-back-btn');

    this.moveListUI = new MoveListUI(this.movelistBodyEl);

    this.#bindEvents();
  }

  #bindEvents() {
    this.resumeBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_confirm');
      this.onResume?.();
    });

    this.movelistBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.setView('movelist');
    });

    this.audioBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.setView('audio');
    });

    this.restartBtn?.addEventListener('click', () => {
      if (this.isTournament) return;
      this.audioSystem?.playUiCue('ui_confirm');
      this.onRestart?.();
    });

    this.exitBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      if (this.isTournament) {
        this.confirmingAbandon = true;
        this.confirmBoxEl?.classList.remove('hidden');
        this.confirmNoBtn?.focus();
      } else {
        this.onExit?.();
      }
    });

    this.confirmYesBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_confirm');
      this.confirmingAbandon = false;
      this.confirmBoxEl?.classList.add('hidden');
      this.onExit?.();
    });

    this.confirmNoBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.confirmingAbandon = false;
      this.confirmBoxEl?.classList.add('hidden');
      this.#focusMenuButton(this.focusedIndex);
    });

    this.movelistTabP1?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.#selectMoveListTab(0);
    });

    this.movelistTabP2?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.#selectMoveListTab(1);
    });

    this.movelistBackBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.setView('menu');
    });

    this.audioBackBtn?.addEventListener('click', () => {
      this.audioSystem?.playUiCue('ui_nav');
      this.setView('menu');
    });

    this.audioMuteBtn?.addEventListener('click', () => {
      const next = !this.audioSystem.isEnabled();
      this.audioSystem.setEnabled(next);
      this.syncAudioControls();
      this.onAudioChanged?.();
      if (next) this.audioSystem.playUiCue('ui_nav');
    });

    this.audioVolumeSlider?.addEventListener('input', (e) => {
      const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      const vol = pct / 100;
      this.audioSystem.setVolume(vol);
      if (pct > 0 && !this.audioSystem.isEnabled()) {
        this.audioSystem.setEnabled(true);
      }
      this.syncAudioControls();
      this.onAudioChanged?.();
    });
  }

  #getVisibleMenuButtons() {
    return [this.resumeBtn, this.movelistBtn, this.audioBtn, this.restartBtn, this.exitBtn].filter(
      (btn) => btn && !btn.classList.contains('hidden') && !btn.disabled
    );
  }

  #focusMenuButton(index) {
    const buttons = this.#getVisibleMenuButtons();
    if (buttons.length === 0) return;
    this.focusedIndex = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((btn, idx) => btn.classList.toggle('is-focused', idx === this.focusedIndex));
    buttons[this.focusedIndex].focus();
  }

  #selectMoveListTab(tabIdx) {
    this.moveListUI.setActiveTab(tabIdx);
    this.movelistTabP1?.classList.toggle('active', tabIdx === 0);
    this.movelistTabP2?.classList.toggle('active', tabIdx === 1);
  }

  syncAudioControls() {
    const enabled = this.audioSystem ? this.audioSystem.isEnabled() : true;
    const pct = Math.round((this.audioSystem ? this.audioSystem.getVolume() : 0.88) * 100);
    if (this.audioVolumeSlider) {
      this.audioVolumeSlider.value = String(pct);
    }
    if (this.audioVolumeValue) {
      this.audioVolumeValue.textContent = `${pct}%`;
    }
    if (this.audioMuteBtn) {
      this.audioMuteBtn.textContent = enabled ? '🔊 Sonido: Activo' : '🔇 Sonido: Silenciado';
      this.audioMuteBtn.classList.toggle('is-muted', !enabled);
    }
  }

  open({ f1Config, f2Config, isTournament = false, modeLabel = '' } = {}) {
    this.isOpen = true;
    this.isTournament = Boolean(isTournament);
    this.confirmingAbandon = false;
    this.confirmBoxEl?.classList.add('hidden');

    if (this.subtitleEl) {
      this.subtitleEl.textContent = modeLabel || 'Combate en curso';
    }

    // Ocultar Reiniciar Combate en Torneo Kengan para no reiniciar llaves a mitad
    this.restartBtn?.classList.toggle('hidden', this.isTournament);
    if (this.exitBtn) {
      this.exitBtn.textContent = this.isTournament ? 'Abandonar Torneo' : 'Salir al Menú';
    }

    if (this.movelistTabP1) {
      this.movelistTabP1.textContent = f1Config ? `J1 · ${f1Config.name}` : 'J1';
    }
    if (this.movelistTabP2) {
      this.movelistTabP2.textContent = f2Config ? `J2 · ${f2Config.name}` : 'J2';
    }

    this.moveListUI.setFighters(f1Config, f2Config, 0);
    this.#selectMoveListTab(0);
    this.syncAudioControls();

    this.overlayEl?.classList.remove('hidden');
    this.setView('menu');
  }

  close() {
    this.isOpen = false;
    this.confirmingAbandon = false;
    this.confirmBoxEl?.classList.add('hidden');
    this.overlayEl?.classList.add('hidden');
  }

  setView(nextView) {
    this.view = nextView;
    this.confirmingAbandon = false;
    this.confirmBoxEl?.classList.add('hidden');

    this.menuViewEl?.classList.toggle('hidden', nextView !== 'menu');
    this.movelistViewEl?.classList.toggle('hidden', nextView !== 'movelist');
    this.audioViewEl?.classList.toggle('hidden', nextView !== 'audio');

    if (this.titleEl) {
      if (nextView === 'movelist') this.titleEl.textContent = 'LISTA DE MOVIMIENTOS';
      else if (nextView === 'audio') this.titleEl.textContent = 'AUDIO Y CONTROLES';
      else this.titleEl.textContent = 'COMBATE EN PAUSA';
    }

    if (nextView === 'menu') {
      this.#focusMenuButton(this.focusedIndex);
    }
  }

  /**
   * Maneja navegación por teclado cuando la pausa está abierta.
   * Devuelve true si consumió el evento.
   */
  handleKeyDown(e) {
    if (!this.isOpen) return false;

    if (e.code === 'Escape' || (e.code === 'KeyP' && this.view === 'menu')) {
      e.preventDefault();
      if (this.confirmingAbandon) {
        this.confirmingAbandon = false;
        this.confirmBoxEl?.classList.add('hidden');
        this.#focusMenuButton(this.focusedIndex);
        return true;
      }
      if (this.view !== 'menu') {
        this.audioSystem?.playUiCue('ui_nav');
        this.setView('menu');
      } else {
        this.audioSystem?.playUiCue('ui_confirm');
        this.onResume?.();
      }
      return true;
    }

    if (this.view === 'movelist') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.audioSystem?.playUiCue('ui_nav');
        this.#selectMoveListTab(0);
        return true;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.audioSystem?.playUiCue('ui_nav');
        this.#selectMoveListTab(1);
        return true;
      }
      return false;
    }

    if (this.view === 'menu' && !this.confirmingAbandon) {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.audioSystem?.playUiCue('ui_nav');
        this.#focusMenuButton(this.focusedIndex + 1);
        return true;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.audioSystem?.playUiCue('ui_nav');
        this.#focusMenuButton(this.focusedIndex - 1);
        return true;
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        const buttons = this.#getVisibleMenuButtons();
        buttons[this.focusedIndex]?.click();
        return true;
      }
    }

    return false;
  }
}
