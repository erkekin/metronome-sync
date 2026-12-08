/**
 * Coupled Metronome Synchronization Physics Engine
 * Based on Pantaleone (2002), "Synchronization of metronomes",
 * American Journal of Physics, 70(10), 992–1000.
 *
 * Exact nonlinear Lagrangian equations integrated with 4th-order Runge-Kutta (RK4):
 *   θ̈_i + (ẍ / l) cos(θ_i) + ω_i² sin(θ_i) + μ ((θ_i / θ_0)² - 1) θ̇_i = 0
 *   M_tot ẍ + Σ m l (θ̈_i cos(θ_i) - θ̇_i² sin(θ_i)) + γ_x ẋ + k_x x = 0
 */

export class MetronomeSimulation {
  constructor(options = {}) {
    this.count = options.count ?? 5;
    this.bpm = options.bpm ?? 160;
    this.coupling = options.coupling ?? 0.35; // 0.05 (heavy board) to 0.65 (ultra-light board)
    this.detuning = options.detuning ?? 0.008; // fractional std/spread in natural frequency
    this.baseLocked = options.baseLocked ?? false;

    // Physical constants (dimensionless / normalized with l = 1)
    this.theta0 = 0.52; // target limit-cycle amplitude (~30 deg)
    this.mu = 0.45; // Van der Pol escapement strength
    this.canRadius = 0.28; // visual & rotational can radius in simulation units

    // Board state
    this.x = 0;
    this.vx = 0;
    this.canAngle = 0; // cumulative roll angle of cans
    this.time = 0;

    // Metronome state arrays
    this.metronomes = [];

    // Telemetry history
    this.orderHistory = [];
    this.boardHistory = [];
    this.maxHistory = 240;
    this.historyAccum = 0;

    // Callback for tick sound: (index, direction, xNorm)
    this.onTick = options.onTick ?? null;

    this.initMetronomes('random');
  }

  /**
   * Natural angular frequency ω_0 from BPM.
   * A mechanical metronome ticks twice per full oscillation cycle (left & right),
   * so one full cycle period T = 2 * (60 / BPM) = 120 / BPM seconds.
   * Therefore ω_0 = 2π / T = π * BPM / 60 rad/s.
   */
  get baseOmega() {
    return (Math.PI * this.bpm) / 60;
  }

  /**
   * Initialize N metronomes with chosen phase distribution.
   * mode: 'random' | 'antiphase' | 'synced'
   */
  initMetronomes(mode = 'random') {
    const N = this.count;
    const w0 = this.baseOmega;
    this.metronomes = [];
    this.x = 0;
    this.vx = 0;
    this.canAngle = 0;
    this.time = 0;
    this.orderHistory = [];
    this.boardHistory = [];
    this.historyAccum = 0;

    // Palette inspired by the colorful mechanical metronomes in the Ikeguchi Lab video
    const palette = [
      { body: '#d9483b', accent: '#f2786d', name: 'crimson' },
      { body: '#e08a2e', accent: '#f5b362', name: 'amber' },
      { body: '#2c9c7d', accent: '#56c7a7', name: 'emerald' },
      { body: '#3574b8', accent: '#68a4e3', name: 'cobalt' },
      { body: '#8c52b3', accent: '#b782db', name: 'violet' },
      { body: '#c94c7a', accent: '#eb7fa6', name: 'rose' },
      { body: '#2f8f9d', accent: '#5dbcc9', name: 'teal' },
      { body: '#c7a228', accent: '#ebd065', name: 'ochre' },
    ];

    for (let i = 0; i < N; i++) {
      let phase;
      if (mode === 'synced') {
        phase = 0;
      } else if (mode === 'antiphase') {
        phase = i % 2 === 0 ? 0 : Math.PI;
      } else {
        // Spread well-distributed random phases so initial state is genuinely unsynced
        phase = Math.random() * Math.PI * 2;
      }

      // Deterministic-ish small random detuning factor centered at 0
      const detuneFactor = (Math.random() * 2 - 1);
      const omega = w0 * (1 + detuneFactor * this.detuning);

      const theta = this.theta0 * Math.cos(phase);
      const omegaDot = -this.theta0 * omega * Math.sin(phase);
      const color = palette[i % palette.length];

      this.metronomes.push({
        id: i,
        theta,
        vtheta: omegaDot,
        detuneFactor,
        omega,
        color,
        tickFlash: 0, // decays from 1 -> 0 for visual flash on tick
        lastSign: theta >= 0 ? 1 : -1,
      });
    }
  }

  setCount(newCount) {
    this.count = Math.max(2, Math.min(32, Math.round(newCount)));
    this.initMetronomes('random');
  }

  setBpm(newBpm) {
    const oldW0 = this.baseOmega;
    this.bpm = Math.max(80, Math.min(220, newBpm));
    const newW0 = this.baseOmega;
    const ratio = newW0 / oldW0;
    for (const m of this.metronomes) {
      m.omega = newW0 * (1 + m.detuneFactor * this.detuning);
      m.vtheta *= ratio;
    }
  }

  setDetuning(newDetuning) {
    this.detuning = Math.max(0, Math.min(0.08, newDetuning));
    const w0 = this.baseOmega;
    for (const m of this.metronomes) {
      m.omega = w0 * (1 + m.detuneFactor * this.detuning);
    }
  }

  setCoupling(newCoupling) {
    this.coupling = Math.max(0.02, Math.min(0.75, newCoupling));
  }

  setBaseLocked(locked) {
    this.baseLocked = Boolean(locked);
    if (this.baseLocked) {
      this.vx = 0;
    }
  }

  nudgeBoard(impulse = 0.6) {
    if (this.baseLocked) return;
    this.vx += impulse;
  }

  perturbMetronome(index) {
    const m = this.metronomes[index];
    if (!m) return;
    // Flip or randomize its phase dramatically
    const newPhase = Math.atan2(-m.vtheta / m.omega, m.theta) + Math.PI * (0.7 + Math.random() * 0.6);
    m.theta = this.theta0 * Math.cos(newPhase);
    m.vtheta = -this.theta0 * m.omega * Math.sin(newPhase);
    m.tickFlash = 1.0;
  }

  /**
   * Compute derivatives [dtheta_0, dvtheta_0, ..., dx, dvx] for RK4.
   */
  computeDerivatives(thetas, vthetas, x, vx) {
    const N = thetas.length;
    const w0 = this.baseOmega;
    const invTheta0Sq = 1 / (this.theta0 * this.theta0);

    // Effective mass ratio:
    // Total pendulum bob mass / total system mass = coupling (beta_total in (0, 0.75))
    // Set m = 1 per bob, so total bob mass = N.
    // Then M_tot = N / coupling  =>  M_base = M_tot - N > 0.
    // This keeps coupling strength consistent across N = 2..32!
    const m = 1.0;
    const Mtot = N / this.coupling;

    // Gentle board damping (rolling friction of cans) and very weak centering spring
    // Scale damping & spring with Mtot so board dynamics stay well-behaved for any N
    const gammaX = Mtot * 0.18 * (w0 / 8.0);
    const kX = Mtot * 0.12;

    const f = new Float64Array(N);
    const cosT = new Float64Array(N);
    const sinT = new Float64Array(N);

    for (let i = 0; i < N; i++) {
      const th = thetas[i];
      const vth = vthetas[i];
      const wi = this.metronomes[i].omega;
      const c = Math.cos(th);
      const s = Math.sin(th);
      cosT[i] = c;
      sinT[i] = s;

      // Van der Pol escapement + gravity restoring torque
      const vdp = this.mu * wi * ((th * th) * invTheta0Sq - 1.0) * vth;
      f[i] = -(wi * wi) * s - vdp;
    }

    let ax = 0;
    if (!this.baseLocked) {
      let sumCosSq = 0;
      let rhs = -gammaX * vx - kX * x;
      for (let i = 0; i < N; i++) {
        const c = cosT[i];
        const s = sinT[i];
        const vth = vthetas[i];
        sumCosSq += c * c;
        rhs -= m * (f[i] * c - vth * vth * s);
      }
      const denom = Mtot - m * sumCosSq;
      ax = rhs / Math.max(denom, 0.05 * Mtot);
    }

    const athetas = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      athetas[i] = f[i] - ax * cosT[i];
    }

    return { athetas, ax };
  }

  /**
   * Advance simulation by dt seconds using fixed-substep RK4.
   */
  step(dt) {
    // Clamp dt to avoid explosion after tab backgrounding
    const clampedDt = Math.min(dt, 0.05);
    const maxSubstep = 1 / 240;
    const steps = Math.max(1, Math.ceil(clampedDt / maxSubstep));
    const h = clampedDt / steps;

    const N = this.metronomes.length;
    const th = new Float64Array(N);
    const vth = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      th[i] = this.metronomes[i].theta;
      vth[i] = this.metronomes[i].vtheta;
    }

    let x = this.x;
    let vx = this.vx;

    const thTmp = new Float64Array(N);
    const vthTmp = new Float64Array(N);

    for (let s = 0; s < steps; s++) {
      // k1
      const d1 = this.computeDerivatives(th, vth, x, vx);
      const k1_th = vth;
      const k1_vth = d1.athetas;
      const k1_x = this.baseLocked ? 0 : vx;
      const k1_vx = d1.ax;

      // k2
      for (let i = 0; i < N; i++) {
        thTmp[i] = th[i] + 0.5 * h * k1_th[i];
        vthTmp[i] = vth[i] + 0.5 * h * k1_vth[i];
      }
      const d2 = this.computeDerivatives(
        thTmp,
        vthTmp,
        x + 0.5 * h * k1_x,
        vx + 0.5 * h * k1_vx
      );
      const k2_th = vthTmp.slice();
      const k2_vth = d2.athetas;
      const k2_x = this.baseLocked ? 0 : vx + 0.5 * h * k1_vx;
      const k2_vx = d2.ax;

      // k3
      for (let i = 0; i < N; i++) {
        thTmp[i] = th[i] + 0.5 * h * k2_th[i];
        vthTmp[i] = vth[i] + 0.5 * h * k2_vth[i];
      }
      const d3 = this.computeDerivatives(
        thTmp,
        vthTmp,
        x + 0.5 * h * k2_x,
        vx + 0.5 * h * k2_vx
      );
      const k3_th = vthTmp.slice();
      const k3_vth = d3.athetas;
      const k3_x = this.baseLocked ? 0 : vx + 0.5 * h * k2_vx;
      const k3_vx = d3.ax;

      // k4
      for (let i = 0; i < N; i++) {
        thTmp[i] = th[i] + h * k3_th[i];
        vthTmp[i] = vth[i] + h * k3_vth[i];
      }
      const d4 = this.computeDerivatives(
        thTmp,
        vthTmp,
        x + h * k3_x,
        vx + h * k3_vx
      );
      const k4_th = vthTmp;
      const k4_vth = d4.athetas;
      const k4_x = this.baseLocked ? 0 : vx + h * k3_vx;
      const k4_vx = d4.ax;

      // Combine
      const h6 = h / 6;
      const prevX = x;
      for (let i = 0; i < N; i++) {
        const prevTh = th[i];
        th[i] += h6 * (k1_th[i] + 2 * k2_th[i] + 2 * k3_th[i] + k4_th[i]);
        vth[i] += h6 * (k1_vth[i] + 2 * k2_vth[i] + 2 * k3_vth[i] + k4_vth[i]);

        // Detect zero-crossing for mechanical escapement tick!
        if ((prevTh < 0 && th[i] >= 0) || (prevTh > 0 && th[i] <= 0)) {
          const dir = th[i] >= 0 ? 1 : -1;
          this.metronomes[i].tickFlash = 1.0;
          if (this.onTick) {
            const pan = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
            this.onTick(i, dir, pan);
          }
        }
      }

      if (!this.baseLocked) {
        x += h6 * (k1_x + 2 * k2_x + 2 * k3_x + k4_x);
        vx += h6 * (k1_vx + 2 * k2_vx + 2 * k3_vx + k4_vx);
        // Rolling without slipping on top of cans:
        // Board moves at velocity vx, can center moves at vx/2, can rotates by Δx / (2 R)
        this.canAngle += (x - prevX) / (2 * this.canRadius);
      } else {
        // Gently ease x back to 0 visually when locked
        x *= Math.pow(0.05, h);
        vx = 0;
      }

      this.time += h;
    }

    // Write back state and decay visual flash
    for (let i = 0; i < N; i++) {
      this.metronomes[i].theta = th[i];
      this.metronomes[i].vtheta = vth[i];
      this.metronomes[i].tickFlash = Math.max(0, this.metronomes[i].tickFlash - clampedDt * 5.5);
    }
    this.x = x;
    this.vx = vx;

    // Sample telemetry ~20 times per second
    this.historyAccum += clampedDt;
    if (this.historyAccum >= 0.05) {
      this.historyAccum = 0;
      const { R } = this.getOrderParameter();
      this.orderHistory.push(R);
      this.boardHistory.push(this.x);
      if (this.orderHistory.length > this.maxHistory) {
        this.orderHistory.shift();
        this.boardHistory.shift();
      }
    }
  }

  /**
   * Compute Kuramoto order parameter R ∈ [0, 1] and mean phase ψ.
   */
  getOrderParameter() {
    const N = this.metronomes.length;
    if (N === 0) return { R: 0, psi: 0, phases: [] };

    let sumCos = 0;
    let sumSin = 0;
    const phases = new Array(N);

    for (let i = 0; i < N; i++) {
      const m = this.metronomes[i];
      // Phase in oscillator plane: θ = A cos(φ), θ̇ = -A ω sin(φ)
      const phi = Math.atan2(-m.vtheta / m.omega, m.theta);
      phases[i] = phi;
      sumCos += Math.cos(phi);
      sumSin += Math.sin(phi);
    }

    const avgCos = sumCos / N;
    const avgSin = sumSin / N;
    const R = Math.sqrt(avgCos * avgCos + avgSin * avgSin);
    const psi = Math.atan2(avgSin, avgCos);
    return { R, psi, phases };
  }
}
