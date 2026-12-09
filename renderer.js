/**
 * Canvas Renderer for the Coupled Metronome Simulation
 * Draws:
 *  1. Main Stage: Studio tabletop, rolling aluminum cans, movable lightweight board,
 *     and colorful mechanical pyramidal metronomes (single row for N<=8, perspective grid for N>8).
 *  2. Phase Circle: Live Kuramoto unit circle with colored oscillator dots & mean-field vector R.
 *  3. Telemetry Graph: Scrolling synchronization order parameter R(t) and board displacement x(t).
 */

export class SimulationRenderer {
  constructor(stageCanvas, phaseCanvas, chartCanvas) {
    this.stageCanvas = stageCanvas;
    this.phaseCanvas = phaseCanvas;
    this.chartCanvas = chartCanvas;

    this.stageCtx = stageCanvas.getContext('2d');
    this.phaseCtx = phaseCanvas.getContext('2d');
    this.chartCtx = chartCanvas.getContext('2d');

    // Hit-test geometry updated each frame for clicking metronomes or dragging board
    this.metronomeHitBoxes = [];
    this.boardRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  resize() {
    this._fitCanvas(this.stageCanvas);
    this._fitCanvas(this.phaseCanvas);
    this._fitCanvas(this.chartCanvas);
  }

  _fitCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  render(sim) {
    const order = sim.getOrderParameter();
    this.renderStage(sim, order);
    this.renderPhaseCircle(sim, order);
    this.renderChart(sim, order);
  }

  renderStage(sim, order) {
    const canvas = this.stageCanvas;
    const ctx = this.stageCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Studio backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#131822');
    bgGrad.addColorStop(0.62, '#1b2331');
    bgGrad.addColorStop(1, '#111620');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle studio spotlight behind the board
    const spotGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.48, Math.max(W, H) * 0.55);
    spotGrad.addColorStop(0, 'rgba(96, 165, 250, 0.09)');
    spotGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.03)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(0, 0, W, H);

    // Layout geometry
    const tableY = H * 0.84;
    const canRadius = Math.min(26, Math.max(18, H * 0.058));
    const boardHeight = Math.min(18, Math.max(12, H * 0.035));
    const boardWidth = Math.min(W * 0.80, Math.max(320, W * 0.72));

    // Visual board horizontal displacement in pixels
    const pxPerUnit = Math.min(68, W * 0.085);
    const maxShift = (W - boardWidth) * 0.42;
    const boardShiftX = Math.max(-maxShift, Math.min(maxShift, sim.x * pxPerUnit));

    const boardCenterX = W * 0.5 + boardShiftX;
    const boardX = boardCenterX - boardWidth * 0.5;
    const boardY = sim.baseLocked
      ? tableY - boardHeight - 6
      : tableY - canRadius * 2 - boardHeight;

    this.boardRect = { x: boardX, y: boardY, w: boardWidth, h: boardHeight };

    // 2. Tabletop surface
    const tableGrad = ctx.createLinearGradient(0, tableY, 0, H);
    tableGrad.addColorStop(0, '#2a3342');
    tableGrad.addColorStop(0.12, '#1f2735');
    tableGrad.addColorStop(1, '#131822');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, tableY, W, H - tableY);

    // Table edge highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, tableY);
    ctx.lineTo(W, tableY);
    ctx.stroke();

    // Subtle reference scale ticks on the tabletop so board motion is unmistakable
    const rulerCenterX = W * 0.5;
    const rulerY = tableY + 22;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let k = -8; k <= 8; k++) {
      const tx = rulerCenterX + k * 24;
      const tickH = k === 0 ? 12 : k % 2 === 0 ? 8 : 5;
      ctx.beginPath();
      ctx.moveTo(tx, rulerY - tickH * 0.5);
      ctx.lineTo(tx, rulerY + tickH * 0.5);
      ctx.stroke();
    }
    // Live displacement marker on ruler
    const markerX = rulerCenterX + boardShiftX;
    ctx.fillStyle = sim.baseLocked ? '#64748b' : '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(markerX, rulerY - 9);
    ctx.lineTo(markerX - 5, rulerY - 15);
    ctx.lineTo(markerX + 5, rulerY - 15);
    ctx.closePath();
    ctx.fill();

    // 3. Rolling Aluminum Cans OR Fixed Rubber Feet
    const canOffset = boardWidth * 0.30;
    if (!sim.baseLocked) {
      // Rolling without slipping: can centers translate by half the board displacement
      const canShiftX = boardShiftX * 0.5;
      const leftCanX = W * 0.5 - canOffset + canShiftX;
      const rightCanX = W * 0.5 + canOffset + canShiftX;
      const canCenterY = tableY - canRadius;

      this._drawRollingCan(ctx, leftCanX, canCenterY, canRadius, sim.canAngle, tableY);
      this._drawRollingCan(ctx, rightCanX, canCenterY, canRadius, sim.canAngle, tableY);
    } else {
      // Rubber feet resting solidly on the table
      const footW = 34;
      const footH = 6;
      ctx.fillStyle = '#334155';
      this._roundRect(ctx, W * 0.5 - canOffset - footW / 2, tableY - footH, footW, footH, 2);
      ctx.fill();
      this._roundRect(ctx, W * 0.5 + canOffset - footW / 2, tableY - footH, footW, footH, 2);
      ctx.fill();
    }

    // 4. Lightweight Movable Board (light birch / foamcore aesthetic)
    // Soft shadow under board
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(boardX + 6, boardY + boardHeight, boardWidth - 12, 4);

    const boardGrad = ctx.createLinearGradient(0, boardY, 0, boardY + boardHeight);
    boardGrad.addColorStop(0, '#e8dcc8');
    boardGrad.addColorStop(0.45, '#d6c3a5');
    boardGrad.addColorStop(1, '#b59d79');
    ctx.fillStyle = boardGrad;
    this._roundRect(ctx, boardX, boardY, boardWidth, boardHeight, 4);
    ctx.fill();

    // Top bevel on board
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boardX + 4, boardY + 1);
    ctx.lineTo(boardX + boardWidth - 4, boardY + 1);
    ctx.stroke();

    // Center mark on board
    ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.fillRect(boardCenterX - 1.5, boardY + 3, 3, boardHeight - 6);

    // 5. Mechanical Metronomes on the Board
    this.metronomeHitBoxes = [];
    const N = sim.metronomes.length;
    const syncedGlow = Math.max(0, (order.R - 0.88) / 0.12);

    if (N <= 8) {
      // Classic single-row layout (Harvard / UCLA style)
      const usableW = boardWidth * 0.88;
      const spacing = N > 1 ? usableW / (N - 1) : 0;
      const maxMWidth = Math.min(72, N > 1 ? spacing * 0.72 : 76);
      const mHeight = Math.min(H * 0.42, maxMWidth * 2.15);
      const mWidth = mHeight / 2.15;

      for (let i = 0; i < N; i++) {
        const mx = N === 1 ? boardCenterX : boardCenterX - usableW * 0.5 + i * spacing;
        const my = boardY;
        this._drawMetronome(ctx, sim.metronomes[i], mx, my, mWidth, mHeight, sim.bpm, syncedGlow, 1.0);
        this.metronomeHitBoxes.push({
          index: i,
          x: mx - mWidth * 0.65,
          y: my - mHeight * 1.15,
          w: mWidth * 1.3,
          h: mHeight * 1.18,
        });
      }
    } else {
      // Multi-row staggered perspective grid (Ikeguchi Lab 32-metronome style!)
      const rows = N <= 16 ? 2 : N <= 24 ? 3 : 4;
      const cols = Math.ceil(N / rows);

      // Draw back rows first for proper painter's-algorithm depth overlap
      const rowHeightStep = Math.min(36, (H * 0.24) / Math.max(1, rows - 1));
      const baseHeight = Math.min(H * 0.30, (boardWidth * 0.88) / cols * 1.85);

      for (let r = rows - 1; r >= 0; r--) {
        const depthScale = 1 - r * 0.085;
        const mHeight = baseHeight * depthScale;
        const mWidth = mHeight / 2.05;
        const rowY = boardY - r * rowHeightStep;
        const rowSpan = boardWidth * (0.86 - r * 0.04);

        // Draw subtle depth deck strip for back rows so they look seated on a wide board
        if (r > 0) {
          ctx.fillStyle = `rgba(214, 195, 165, ${0.14 - r * 0.025})`;
          ctx.fillRect(boardCenterX - rowSpan * 0.54, rowY - 2, rowSpan * 1.08, 4);
        }

        const startIdx = r * cols;
        const endIdx = Math.min(N, startIdx + cols);
        const countInRow = endIdx - startIdx;

        for (let c = 0; c < countInRow; c++) {
          const idx = startIdx + c;
          const frac = countInRow > 1 ? c / (countInRow - 1) - 0.5 : 0;
          const mx = boardCenterX + frac * rowSpan;
          const my = rowY;
          this._drawMetronome(ctx, sim.metronomes[idx], mx, my, mWidth, mHeight, sim.bpm, syncedGlow, depthScale);
          this.metronomeHitBoxes.push({
            index: idx,
            x: mx - mWidth * 0.6,
            y: my - mHeight * 1.1,
            w: mWidth * 1.2,
            h: mHeight * 1.12,
          });
        }
      }
      // Reverse hitboxes so front rows are tested first on click
      this.metronomeHitBoxes.reverse();
    }

    // 6. Subtle in-canvas HUD hints
    ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.textAlign = 'left';
    const compact = W < 540;
    const hintText = sim.baseLocked
      ? (compact ? 'BASE LOCKED (uncoupled)' : 'BASE LOCKED — Metronomes are mechanically uncoupled')
      : (compact ? 'Tap metronome or drag board' : 'MOVABLE BASE ON ROLLING CANS — Click any metronome to perturb, or drag board');
    ctx.fillText(hintText, 14, H - 14);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.fillText(`t = ${sim.time.toFixed(1)}s`, W - 14, H - 14);

    ctx.restore();
  }

  _drawRollingCan(ctx, cx, cy, r, angle, tableY) {
    ctx.save();

    // Contact shadow on tabletop
    const shadowGrad = ctx.createRadialGradient(cx, tableY, 2, cx, tableY, r * 1.35);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(cx - r * 1.4, tableY - 4, r * 2.8, 10);

    // Metallic rim of aluminum can
    const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rimGrad.addColorStop(0, '#e2e8f0');
    rimGrad.addColorStop(0.35, '#94a3b8');
    rimGrad.addColorStop(0.7, '#475569');
    rimGrad.addColorStop(1, '#cbd5e1');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();

    // Inner recessed can end
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.80, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();

    // Rotating spokes / pull-tab markings so rolling rotation is clearly visible!
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74);
      ctx.stroke();
    }

    // Accent dot on rim to track exact angle
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(r * 0.52, 0, Math.max(2.2, r * 0.13), 0, Math.PI * 2);
    ctx.fill();

    // Center hub
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawMetronome(ctx, m, baseX, baseY, w, h, bpm, syncedGlow, depthScale) {
    ctx.save();

    const topW = w * 0.38;
    const botW = w;

    // Subtle shadow on board
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + 1, botW * 0.52, 3 * depthScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pyramidal metronome body
    ctx.beginPath();
    ctx.moveTo(baseX - botW * 0.5, baseY);
    ctx.lineTo(baseX - topW * 0.5, baseY - h);
    ctx.lineTo(baseX + topW * 0.5, baseY - h);
    ctx.lineTo(baseX + botW * 0.5, baseY);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(baseX - botW * 0.5, baseY, baseX + botW * 0.5, baseY);
    bodyGrad.addColorStop(0, this._shadeColor(m.color.body, -28));
    bodyGrad.addColorStop(0.28, m.color.body);
    bodyGrad.addColorStop(0.55, m.color.accent);
    bodyGrad.addColorStop(1, this._shadeColor(m.color.body, -34));
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(0.8, 1.1 * depthScale);
    ctx.stroke();

    // Recessed ivory/metallic face plate inside pyramid
    const faceTopW = topW * 0.58;
    const faceBotW = botW * 0.54;
    const faceTopY = baseY - h * 0.90;
    const faceBotY = baseY - h * 0.18;

    ctx.beginPath();
    ctx.moveTo(baseX - faceBotW * 0.5, faceBotY);
    ctx.lineTo(baseX - faceTopW * 0.5, faceTopY);
    ctx.lineTo(baseX + faceTopW * 0.5, faceTopY);
    ctx.lineTo(baseX + faceBotW * 0.5, faceBotY);
    ctx.closePath();
    ctx.fillStyle = '#141923';
    ctx.fill();

    // Tempo scale markings on face plate
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.lineWidth = 0.8;
    const steps = 6;
    for (let s = 1; s < steps; s++) {
      const sy = faceTopY + ((faceBotY - faceTopY) * s) / steps;
      ctx.beginPath();
      ctx.moveTo(baseX - faceTopW * 0.25, sy);
      ctx.lineTo(baseX + faceTopW * 0.25, sy);
      ctx.stroke();
    }

    // Bottom plinth / base trim
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(baseX - botW * 0.5, baseY - h * 0.12, botW, h * 0.12);

    // Tick flash glow on escapement zero-crossing
    if (m.tickFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 255, 255, ${m.tickFlash * 0.45})`;
      ctx.beginPath();
      ctx.arc(baseX, baseY - h * 0.18, w * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swinging Pendulum Rod & Trapezoid Weight
    const pivotX = baseX;
    const pivotY = baseY - h * 0.18;
    const rodLen = h * 0.95;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    // Rotate by θ (positive θ = right)
    ctx.rotate(m.theta);

    // Pendulum rod (steel/silver)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, 2.3 * depthScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -rodLen);
    ctx.stroke();

    // Sliding weight bob: higher BPM -> weight slides LOWER toward pivot (just like real metronomes!)
    const bpmNorm = (bpm - 80) / (220 - 80); // 0 = slow (top), 1 = fast (lower)
    const bobDist = rodLen * (0.82 - bpmNorm * 0.42);
    const bobW = Math.max(7, w * 0.24);
    const bobH = Math.max(8, h * 0.13);

    // Brass / gold trapezoid weight
    const bobGrad = ctx.createLinearGradient(-bobW * 0.5, 0, bobW * 0.5, 0);
    bobGrad.addColorStop(0, '#b48a2c');
    bobGrad.addColorStop(0.45, '#fde08d');
    bobGrad.addColorStop(1, '#926b1b');

    ctx.fillStyle = bobGrad;
    ctx.beginPath();
    ctx.moveTo(-bobW * 0.5, -bobDist - bobH * 0.5);
    ctx.lineTo(bobW * 0.5, -bobDist - bobH * 0.5);
    ctx.lineTo(bobW * 0.36, -bobDist + bobH * 0.5);
    ctx.lineTo(-bobW * 0.36, -bobDist + bobH * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Subtle sync halo on the tip when locked in unison
    if (syncedGlow > 0.05) {
      ctx.fillStyle = `rgba(52, 211, 153, ${syncedGlow * 0.75})`;
      ctx.beginPath();
      ctx.arc(0, -rodLen, Math.max(2, 2.8 * depthScale), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Pivot screw
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, Math.max(2, 3 * depthScale), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderPhaseCircle(sim, order) {
    const canvas = this.phaseCanvas;
    const ctx = this.phaseCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * 0.5;
    const R = Math.min(W, H) * 0.38;

    // Crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 8, cy);
    ctx.lineTo(cx + R + 8, cy);
    ctx.moveTo(cx, cy - R - 8);
    ctx.lineTo(cx, cy + R + 8);
    ctx.stroke();

    // Unit circle
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // Inner 0.5 reference ring
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mean-field order vector (length = R * order.R, angle = order.psi)
    const vx = cx + Math.cos(order.psi) * R * order.R;
    const vy = cy + Math.sin(order.psi) * R * order.R;

    const vecColor = order.R > 0.94 ? '#34d399' : order.R > 0.65 ? '#fbbf24' : '#38bdf8';
    ctx.strokeStyle = vecColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vx, vy);
    ctx.stroke();

    // Vector tip
    ctx.fillStyle = vecColor;
    ctx.beginPath();
    ctx.arc(vx, vy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Individual oscillator phase dots on unit circle
    const dotR = sim.metronomes.length > 16 ? 3.5 : 4.8;
    for (let i = 0; i < sim.metronomes.length; i++) {
      const phi = order.phases[i];
      const px = cx + Math.cos(phi) * R;
      const py = cy + Math.sin(phi) * R;

      ctx.fillStyle = sim.metronomes[i].color.accent;
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Center dot
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderChart(sim, order) {
    const canvas = this.chartCanvas;
    const ctx = this.chartCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const padL = 28;
    const padR = 10;
    const padT = 14;
    const padB = 18;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // Horizontal grid lines (0, 0.5, 1.0)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.font = '10px -apple-system, BlinkMacSystemFont, "SF Pro Mono", monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.textAlign = 'right';

    [0, 0.5, 1.0].forEach((val) => {
      const y = padT + plotH * (1 - val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(1), padL - 5, y + 3);
    });

    const histR = sim.orderHistory;
    const histX = sim.boardHistory;
    const len = histR.length;

    if (len > 1) {
      // 1. Board displacement x(t) subtle wave centered at 0.5
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const px = padL + (i / (sim.maxHistory - 1)) * plotW;
        const normX = Math.max(-1, Math.min(1, histX[i] * 1.4));
        const py = padT + plotH * (0.5 - normX * 0.42);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 2. Kuramoto Order Parameter R(t) curve with gradient fill
      const lineGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      lineGrad.addColorStop(0, '#34d399');
      lineGrad.addColorStop(0.5, '#fbbf24');
      lineGrad.addColorStop(1, '#f87171');

      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const px = padL + (i / (sim.maxHistory - 1)) * plotW;
        const py = padT + plotH * (1 - histR[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Subtle fill under R(t)
      const lastX = padL + ((len - 1) / (sim.maxHistory - 1)) * plotW;
      ctx.lineTo(lastX, padT + plotH);
      ctx.lineTo(padL, padT + plotH);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      fillGrad.addColorStop(0, 'rgba(52, 211, 153, 0.18)');
      fillGrad.addColorStop(1, 'rgba(52, 211, 153, 0.0)');
      ctx.fillStyle = fillGrad;
      ctx.fill();
    }

    // Legend
    ctx.textAlign = 'left';
    ctx.fillStyle = '#34d399';
    ctx.fillText('— Sync R(t)', padL + 4, H - 4);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.fillText('— Board x(t)', padL + 78, H - 4);

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _shadeColor(hex, percent) {
    const num = parseInt(hex.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.max(0, Math.min(255, (num >> 16) + amt));
    const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
    const B = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
    return `rgb(${R}, ${G}, ${B})`;
  }
}
