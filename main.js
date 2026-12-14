import { SoundEngine } from './audio.js';
import { NetworkScene3D } from './scene3d.js';
import { MODE_META, NetworkSimulator } from './simulator.js';

// DOM references
const canvasContainer = document.getElementById('canvas-container');
const labelsLayer = document.getElementById('labels-layer');

const modeTabs = document.querySelectorAll('.mode-tab');
const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const btnCamera = document.getElementById('btn-camera');

const infoPanel = document.getElementById('info-panel');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
const protocolBadge = document.getElementById('protocol-badge');
const protocolTitle = document.getElementById('protocol-title');
const protocolDesc = document.getElementById('protocol-desc');
const phaseIndicator = document.getElementById('phase-indicator');
const phaseStatus = document.getElementById('phase-status');
const metricUnit = document.getElementById('metric-unit');
const metricErrorCtrl = document.getElementById('metric-error-ctrl');
const metricTime = document.getElementById('metric-time');
const metricDelivered = document.getElementById('metric-delivered');
const protocolLegend = document.getElementById('protocol-legend');
const eventLog = document.getElementById('event-log');
const logCount = document.getElementById('log-count');

const btnSend = document.getElementById('btn-send');
const btnSendText = document.getElementById('btn-send-text');
const btnPause = document.getElementById('btn-pause');
const btnPauseText = document.getElementById('btn-pause-text');
const iconPause = document.getElementById('icon-pause');
const iconResume = document.getElementById('icon-resume');
const btnReset = document.getElementById('btn-reset');
const speedSlider = document.getElementById('speed-slider');
const speedVal = document.getElementById('speed-val');
const toggleError = document.getElementById('toggle-error');
const errorToggleWrap = document.getElementById('error-toggle-wrap');
const errorToggleLabel = document.getElementById('error-toggle-label');
const rtpcStagesEl = document.getElementById('rtpc-stages');
const rtpcChips = document.querySelectorAll('.rtpc-chip');

// Core systems
const sound = new SoundEngine();
const scene3d = new NetworkScene3D(canvasContainer, labelsLayer);

let logEntries = 0;

function clearLog() {
  logEntries = 0;
  logCount.textContent = '0';
  eventLog.innerHTML = '<li class="log-empty">Presiona "Enviar datos" para iniciar la animación.</li>';
}

function appendLog(text, timeMs, type = 'info') {
  if (logEntries === 0) eventLog.innerHTML = '';
  logEntries++;
  logCount.textContent = String(logEntries);

  const li = document.createElement('li');
  if (type === 'ok') li.className = 'log-ok';
  else if (type === 'err') li.className = 'log-err';
  else if (type === 'warn') li.className = 'log-warn';

  li.innerHTML = `<span class="event-time">${timeMs.toFixed(0)}ms</span>${text}`;
  eventLog.prepend(li);
}

function updatePauseButton(paused, running) {
  btnPause.disabled = !running;
  if (paused) {
    iconPause.classList.add('hidden');
    iconResume.classList.remove('hidden');
    btnPauseText.textContent = 'Reanudar';
  } else {
    iconPause.classList.remove('hidden');
    iconResume.classList.add('hidden');
    btnPauseText.textContent = 'Pausar';
  }
}

const simulator = new NetworkSimulator(scene3d, sound, {
  onPhase(text, state) {
    phaseStatus.textContent = text;
    phaseIndicator.className = 'phase-indicator';
    if (state === 'running') phaseIndicator.classList.add('running');
    else if (state === 'done') phaseIndicator.classList.add('done');
    else if (state === 'error') phaseIndicator.classList.add('error');
  },
  onMetrics({ timeMs, deliveredText }) {
    if (typeof timeMs === 'number') metricTime.textContent = `${timeMs.toFixed(1)} ms`;
    if (deliveredText !== undefined) metricDelivered.textContent = deliveredText;
  },
  onTimeTick(timeMs) {
    metricTime.textContent = `${timeMs.toFixed(1)} ms`;
  },
  onLog(text, timeMs, type) {
    appendLog(text, timeMs, type);
  },
  onClearLog() {
    clearLog();
  },
  onRtpcStage(stageIdx, isBlocked) {
    rtpcChips.forEach((chip) => {
      const idx = Number(chip.dataset.stage);
      chip.classList.remove('active', 'done', 'blocked');
      if (stageIdx < 0) return;
      if (isBlocked && idx === stageIdx) {
        chip.classList.add('blocked');
      } else if (idx === stageIdx) {
        chip.classList.add('active');
      } else if (idx < stageIdx) {
        chip.classList.add('done');
      }
    });
  },
  onComplete() {
    updatePauseButton(false, false);
    btnSendText.textContent = simulator.mode === 'circuit' ? 'Repetir llamada' : 'Repetir envío';
  },
});

function applyModeUI(modeKey) {
  const meta = MODE_META[modeKey];
  if (!meta) return;

  // Dynamic accent color across CSS
  document.documentElement.style.setProperty('--accent', meta.accent);
  document.documentElement.style.setProperty('--accent-soft', `${meta.accent}1A`);

  modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === modeKey;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  protocolBadge.textContent = meta.badge;
  protocolTitle.textContent = meta.title;
  protocolDesc.textContent = meta.desc;
  metricUnit.textContent = meta.unit;
  metricErrorCtrl.textContent = meta.errorCtrl;

  protocolLegend.innerHTML = meta.legend
    .map(
      (item) => `
      <span class="legend-item">
        <span class="legend-swatch" style="background:${item.color}"></span>
        ${item.label}
      </span>`
    )
    .join('');

  errorToggleWrap.classList.toggle('disabled', !meta.supportsError);
  if (errorToggleLabel && meta.errorToggleLabel) {
    errorToggleLabel.textContent = meta.errorToggleLabel;
  }
  if (!meta.supportsError) {
    toggleError.checked = false;
    simulator.setInjectError(false);
  }
  if (rtpcStagesEl) {
    rtpcStagesEl.classList.toggle('hidden', modeKey !== 'circuit');
  }

  btnSendText.textContent = modeKey === 'circuit' ? 'Iniciar llamada' : 'Enviar datos';
  updatePauseButton(false, false);
  simulator.setMode(modeKey);
}

// Event listeners
modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    sound.unlock();
    sound.playClick();
    applyModeUI(tab.dataset.mode);
  });
});

btnSend.addEventListener('click', () => {
  sound.unlock();
  simulator.start();
  btnSendText.textContent = simulator.mode === 'circuit' ? 'Reiniciar llamada' : 'Reiniciar envío';
  updatePauseButton(false, true);
});

btnPause.addEventListener('click', () => {
  sound.playClick();
  const nextPaused = !simulator.paused;
  simulator.setPaused(nextPaused);
  updatePauseButton(nextPaused, simulator.running);
});

btnReset.addEventListener('click', () => {
  sound.playClick();
  simulator.reset();
  btnSendText.textContent = simulator.mode === 'circuit' ? 'Iniciar llamada' : 'Enviar datos';
  updatePauseButton(false, false);
});

speedSlider.addEventListener('input', () => {
  const val = parseFloat(speedSlider.value);
  speedVal.textContent = `${val.toFixed(1)}×`;
  simulator.setSpeed(val);
});

toggleError.addEventListener('change', () => {
  sound.playClick();
  simulator.setInjectError(toggleError.checked);
});

btnSound.addEventListener('click', () => {
  const next = !sound.enabled;
  sound.setEnabled(next);
  btnSound.setAttribute('aria-pressed', String(next));
  btnSound.classList.toggle('muted', !next);
  iconSoundOn.classList.toggle('hidden', !next);
  iconSoundOff.classList.toggle('hidden', next);
  if (next) sound.playClick();
});

btnCamera.addEventListener('click', () => {
  sound.playClick();
  scene3d.resetCamera();
});

btnTogglePanel.addEventListener('click', () => {
  const collapsed = infoPanel.classList.toggle('collapsed');
  btnTogglePanel.setAttribute('aria-expanded', String(!collapsed));
});

// Initialize default mode
applyModeUI('circuit');

// Click any intermediate node (3D mesh or floating pill) to power ON/OFF
scene3d.onNodeClick = (nodeId) => {
  sound.unlock();
  simulator.toggleNode(nodeId);
};

// Animation Loop
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  simulator.update(dt);
  scene3d.render(dt);
}
requestAnimationFrame(animate);
