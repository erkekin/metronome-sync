import { MetronomeSimulation } from './physics.js';
import { MetronomeAudio } from './audio.js';
import { SimulationRenderer } from './renderer.js';

// DOM Elements
const stageCanvas = document.getElementById('stageCanvas');
const phaseCanvas = document.getElementById('phaseCanvas');
const chartCanvas = document.getElementById('chartCanvas');

const statusPill = document.getElementById('statusPill');
const statusText = document.getElementById('statusText');
const orderVal = document.getElementById('orderVal');
const boardVal = document.getElementById('boardVal');

const soundBtn = document.getElementById('soundBtn');
const soundIcon = document.getElementById('soundIcon');
const soundLabel = document.getElementById('soundLabel');
const pauseBtn = document.getElementById('pauseBtn');
const pauseLabel = document.getElementById('pauseLabel');
const randomBtn = document.getElementById('randomBtn');
const antiPhaseBtn = document.getElementById('antiPhaseBtn');
const nudgeBtn = document.getElementById('nudgeBtn');

const modeFreeBtn = document.getElementById('modeFreeBtn');
const modeLockedBtn = document.getElementById('modeLockedBtn');
const presetBtns = document.querySelectorAll('.preset-btn');

const countSlider = document.getElementById('countSlider');
const countVal = document.getElementById('countVal');
const bpmSlider = document.getElementById('bpmSlider');
const bpmVal = document.getElementById('bpmVal');
const couplingSlider = document.getElementById('couplingSlider');
const couplingVal = document.getElementById('couplingVal');
const detuneSlider = document.getElementById('detuneSlider');
const detuneVal = document.getElementById('detuneVal');

// Initialize engines
const audio = new MetronomeAudio();
const sim = new MetronomeSimulation({
  count: 5,
  bpm: 160,
  coupling: 0.35,
  detuning: 0.008,
  baseLocked: false,
  onTick: (index, dir, pan) => {
    audio.playTick(index, dir, pan, sim.metronomes.length);
  },
});
const renderer = new SimulationRenderer(stageCanvas, phaseCanvas, chartCanvas);

let paused = false;
let lastTime = performance.now();

// Resize handling (including mobile orientation & dynamic viewport changes)
function handleResize() {
  renderer.resize();
}
window.addEventListener('resize', handleResize);
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(handleResize);
  ro.observe(stageCanvas);
  ro.observe(chartCanvas);
}
handleResize();

// Sound toggle
function updateSoundUI() {
  soundBtn.classList.toggle('active', audio.enabled);
  soundIcon.textContent = audio.enabled ? '🔊' : '🔇';
  soundLabel.textContent = audio.enabled ? 'Sound On' : 'Sound Off';
}

soundBtn.addEventListener('click', () => {
  audio.setEnabled(!audio.enabled);
  updateSoundUI();
});

// Pause toggle
pauseBtn.addEventListener('click', () => {
  paused = !paused;
  pauseLabel.textContent = paused ? '▶ Resume' : '⏸ Pause';
});

// Reset modes
randomBtn.addEventListener('click', () => {
  sim.initMetronomes('random');
});

antiPhaseBtn.addEventListener('click', () => {
  sim.initMetronomes('antiphase');
});

nudgeBtn.addEventListener('click', () => {
  const dir = Math.random() < 0.5 ? -1 : 1;
  sim.nudgeBoard(dir * 0.9);
});

// Base lock toggle
function setBaseLocked(locked) {
  sim.setBaseLocked(locked);
  modeFreeBtn.classList.toggle('active', !locked);
  modeLockedBtn.classList.toggle('active', locked);
}

modeFreeBtn.addEventListener('click', () => setBaseLocked(false));
modeLockedBtn.addEventListener('click', () => setBaseLocked(true));

// Presets
function syncPresetHighlight(n) {
  presetBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.count) === n);
  });
}

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const n = Number(btn.dataset.count);
    countSlider.value = n;
    countVal.textContent = String(n);
    sim.setCount(n);
    syncPresetHighlight(n);
  });
});

// Sliders
countSlider.addEventListener('input', () => {
  const n = Number(countSlider.value);
  countVal.textContent = String(n);
  sim.setCount(n);
  syncPresetHighlight(n);
});

bpmSlider.addEventListener('input', () => {
  const bpm = Number(bpmSlider.value);
  bpmVal.textContent = `${bpm} BPM`;
  sim.setBpm(bpm);
});

couplingSlider.addEventListener('input', () => {
  const c = Number(couplingSlider.value);
  couplingVal.textContent = `${Math.round(c * 100)}%`;
  sim.setCoupling(c);
});

detuneSlider.addEventListener('input', () => {
  const d = Number(detuneSlider.value);
  detuneVal.textContent = `${(d * 100).toFixed(1)}%`;
  sim.setDetuning(d);
});

// Direct Canvas Interaction: click a metronome to perturb it, or drag the board
let draggingBoard = false;
let lastPointerX = 0;

function getCanvasCoords(e) {
  const rect = stageCanvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function hitTestMetronome(x, y) {
  for (const box of renderer.metronomeHitBoxes) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return box.index;
    }
  }
  return -1;
}

stageCanvas.addEventListener('pointerdown', (e) => {
  const { x, y } = getCanvasCoords(e);
  const hitIdx = hitTestMetronome(x, y);
  if (hitIdx !== -1) {
    sim.perturbMetronome(hitIdx);
    return;
  }

  // Otherwise allow dragging the board to push it
  if (!sim.baseLocked) {
    draggingBoard = true;
    lastPointerX = x;
    stageCanvas.classList.add('dragging');
    stageCanvas.setPointerCapture(e.pointerId);
  }
});

stageCanvas.addEventListener('pointermove', (e) => {
  const { x, y } = getCanvasCoords(e);
  if (draggingBoard && !sim.baseLocked) {
    const dx = x - lastPointerX;
    lastPointerX = x;
    sim.nudgeBoard(dx * 0.045);
    return;
  }
  const hitIdx = hitTestMetronome(x, y);
  stageCanvas.classList.toggle('hover-metronome', hitIdx !== -1);
});

stageCanvas.addEventListener('pointerup', () => {
  draggingBoard = false;
  stageCanvas.classList.remove('dragging');
});

stageCanvas.addEventListener('pointercancel', () => {
  draggingBoard = false;
  stageCanvas.classList.remove('dragging');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    paused = !paused;
    pauseLabel.textContent = paused ? '▶ Resume' : '⏸ Pause';
  } else if (e.key.toLowerCase() === 'r') {
    sim.initMetronomes('random');
  } else if (e.key.toLowerCase() === 'm') {
    audio.setEnabled(!audio.enabled);
    updateSoundUI();
  }
});

// Main Animation Loop
function animate(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!paused) {
    sim.step(dt);
  }

  renderer.render(sim);

  // Update status pill and readouts
  const { R } = sim.getOrderParameter();
  orderVal.textContent = `${(R * 100).toFixed(0)}%`;
  boardVal.textContent = `${sim.x >= 0 ? '+' : ''}${sim.x.toFixed(2)}`;

  if (sim.baseLocked) {
    statusPill.className = 'status-pill locked';
    statusText.textContent = 'FIXED BASE (UNCOUPLED)';
  } else if (R >= 0.96) {
    statusPill.className = 'status-pill synced';
    statusText.textContent = `SYNCED (${Math.round(R * 100)}%)`;
  } else {
    statusPill.className = 'status-pill';
    statusText.textContent = `SYNCHRONIZING (${Math.round(R * 100)}%)`;
  }

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
