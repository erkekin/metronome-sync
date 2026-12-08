# Synchronizing Metronomes

An interactive browser simulation of **spontaneous metronome synchronization** on a lightweight movable board resting on rolling cans.

**Live Demo:** [https://metronome.erkekin.com](https://metronome.erkekin.com)

## What It Simulates

When multiple mechanical metronomes are placed on a shared, freely moving base (such as a light board resting on two aluminum cans), horizontal momentum transfer through the board couples their oscillations and pulls them from chaotic clattering into crisp, phase-locked unison.

The physics engine (`physics.js`) integrates the exact nonlinear coupled Lagrangian equations from James Pantaleone's 2002 *American Journal of Physics* paper (*"Synchronization of metronomes"*) using 4th-order Runge-Kutta (RK4):

- **Self-sustained mechanical escapement** (Van der Pol limit-cycle term)
- **Movable board + rolling cans** with visible can rotation and displacement gauge
- **Free on Cans vs. Locked on Table** toggle to compare coupled vs. uncoupled dynamics
- **2 to 32 Metronomes** — single-row view (`N ≤ 8`) and staggered perspective grid (`N > 8`, inspired by the famous 32-metronome Ikeguchi Lab demonstration)
- **Web Audio API Tick Synthesizer** (`audio.js`) — stereo-panned wooden/mechanical ticks with dynamic master compression
- **Live Telemetry** — Kuramoto phase unit circle and scrolling order parameter $R(t)$ & board sway $x(t)$ chart
- **Direct Interaction** — click any metronome to perturb its phase, or drag the board to push it

## Running Locally

Zero build steps or external dependencies required. Clone the repository and serve it with any static HTTP server:

```bash
git clone https://github.com/erkekin/metronome-sync.git
cd metronome-sync
python3 -m http.server 8765
```

Then open `http://localhost:8765` in your browser.

## Keyboard Shortcuts

- `Space` — Pause / Resume
- `R` — Randomize phases
- `M` — Toggle sound on / off

## Project Structure

- `index.html` — Application layout and controls
- `style.css` — Studio dark UI styling
- `physics.js` — Pantaleone coupled-oscillator RK4 physics engine & Kuramoto order parameter
- `audio.js` — Web Audio API mechanical tick synthesizer
- `renderer.js` — HTML5 Canvas stage, phase circle, and telemetry chart renderers
- `main.js` — UI bindings, direct canvas interaction, and animation loop

## Contributing

Pull requests, physics improvements, new presets, audio profiles, and visual enhancements are welcome! Feel free to open an issue or submit a PR.

## License

[MIT](LICENSE)
