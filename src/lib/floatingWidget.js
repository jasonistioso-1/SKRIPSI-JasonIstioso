/**
 * Floating Always-On-Top Mini Blink Counter Widget
 * Primary: Document Picture-in-Picture API (Chrome/Edge 116+ Desktop) — crisp native mini DOM widget
 * Fallback: Canvas Video Picture-in-Picture HUD (Mobile / Safari / Firefox / Legacy Chrome)
 */

class FloatingBlinkWidget {
  constructor() {
    this.pipWindow = null;
    this.pipVideo = null;
    this.hudCanvas = null;
    this.onStateChange = null;
    this.latestTelemetry = {
      totalBlinks: 0,
      cycleBlinks: 0,
      cycleSeconds: 0,
      bpm: '0.0',
      ear: 0.28,
      isBlinking: false,
      severity: 'neutral',
    };
  }

  isOpen() {
    return Boolean(
      (this.pipWindow && !this.pipWindow.closed) ||
        (typeof document !== 'undefined' && document.pictureInPictureElement)
    );
  }

  notifyChange() {
    if (this.onStateChange) {
      this.onStateChange(this.isOpen());
    }
  }

  async toggle(telemetry, onFocusMain) {
    if (this.isOpen()) {
      await this.close();
      return false;
    }
    this.latestTelemetry = { ...this.latestTelemetry, ...telemetry };
    return this.open(onFocusMain);
  }

  async open(onFocusMain) {
    // 1. Try Document Picture-in-Picture (renders crisp DOM counter pill over desktop apps)
    if (typeof window !== 'undefined' && 'documentPictureInPicture' in window) {
      try {
        const pipWin = await window.documentPictureInPicture.requestWindow({
          width: 340,
          height: 176,
          disallowReturnToOpener: false,
        });
        this.pipWindow = pipWin;
        this.renderDomSkeleton(pipWin, onFocusMain);
        this.renderDomData();

        pipWin.addEventListener('pagehide', () => {
          this.pipWindow = null;
          this.notifyChange();
        });
        this.notifyChange();
        return true;
      } catch (err) {
        console.warn('Document PiP unavailable, falling back to Video HUD PiP:', err);
      }
    }

    // 2. Fallback: Canvas-backed Video PiP HUD (works across Desktop & Mobile)
    try {
      if (!this.hudCanvas) {
        this.hudCanvas = document.createElement('canvas');
        this.hudCanvas.width = 360;
        this.hudCanvas.height = 168;
      }
      this.drawCanvasHud();

      if (!this.pipVideo) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.style.position = 'fixed';
        v.style.top = '-9999px';
        v.style.left = '-9999px';
        v.style.opacity = '0';
        v.style.pointerEvents = 'none';
        document.body.appendChild(v);
        v.addEventListener('leavepictureinpicture', () => {
          this.notifyChange();
        });
        this.pipVideo = v;
      }

      if (this.hudCanvas.captureStream) {
        const stream = this.hudCanvas.captureStream(15);
        this.pipVideo.srcObject = stream;
        await this.pipVideo.play();
        await this.pipVideo.requestPictureInPicture();
        this.notifyChange();
        return true;
      }
    } catch (err) {
      console.warn('Fallback Video PiP failed:', err);
    }

    return false;
  }

  async close() {
    if (this.pipWindow && !this.pipWindow.closed) {
      this.pipWindow.close();
      this.pipWindow = null;
    }
    if (typeof document !== 'undefined' && document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // ignore exit error
      }
    }
    this.notifyChange();
  }

  update(telemetry) {
    this.latestTelemetry = { ...this.latestTelemetry, ...telemetry };
    if (this.pipWindow && !this.pipWindow.closed) {
      this.renderDomData();
    }
    if (typeof document !== 'undefined' && document.pictureInPictureElement && this.hudCanvas) {
      this.drawCanvasHud();
    }
  }

  renderDomSkeleton(pipWin, onFocusMain) {
    const doc = pipWin.document;
    doc.title = 'BlinkGuard Mini Counter';

    if (doc.head) {
      doc.head.innerHTML = `
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
      `;
    }

    doc.body.innerHTML = `
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        body {
          background: linear-gradient(165deg, #0b0f19 0%, #09090b 100%);
          color: #f8fafc;
          width: 100%;
          height: 100vh;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 12px;
          overflow: hidden;
          user-select: none;
          border-top: 2px solid #38bdf8;
          font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        body.tone-normal { border-top-color: #10b981; }
        body.tone-warning { border-top-color: #f59e0b; }
        body.tone-critical { border-top-color: #f43f5e; }
        .top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-width: 0;
        }
        .top-left {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .badge {
          display: inline-flex;
          align-items: center;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.04em;
          padding: 3px 8px;
          border-radius: 6px;
          white-space: nowrap;
          background: rgba(56, 189, 248, 0.14);
          color: #38bdf8;
          border: 1px solid rgba(56, 189, 248, 0.28);
        }
        .badge.normal { background: rgba(16, 185, 129, 0.14); color: #34d399; border-color: rgba(16, 185, 129, 0.32); }
        .badge.warning { background: rgba(245, 158, 11, 0.16); color: #fbbf24; border-color: rgba(245, 158, 11, 0.36); }
        .badge.critical { background: rgba(244, 63, 94, 0.18); color: #fb7185; border-color: rgba(244, 63, 94, 0.4); }
        .bpm-chip {
          font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace;
          font-size: 10.5px;
          font-weight: 600;
          color: #94a3b8;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .focus-btn {
          background: rgba(255, 255, 255, 0.07);
          color: #e2e8f0;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 6px;
          padding: 3px 9px;
          font-size: 10.5px;
          font-weight: 600;
          font-family: inherit;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .focus-btn:hover {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(148, 163, 184, 0.38);
        }
        .main-grid {
          display: grid;
          grid-template-columns: 46px minmax(0, 1fr) minmax(0, 1fr);
          gap: 8px;
          align-items: stretch;
          flex: 1;
          min-height: 0;
        }
        .eye-box {
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.035);
          border: 1px solid rgba(148, 163, 184, 0.14);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: border-color 0.12s ease, background 0.12s ease;
        }
        .eye-box.blink {
          background: rgba(244, 63, 94, 0.1);
          border-color: rgba(244, 63, 94, 0.42);
        }
        .eye-lid { transition: transform 0.06s ease; transform-origin: center; }
        .eye-box.blink .eye-lid { transform: scaleY(0.15); }
        .eye-box.blink .eye-stroke { stroke: #fb7185; }
        .eye-box.blink .eye-pupil { fill: #fb7185; }
        .stat-card {
          background: rgba(255, 255, 255, 0.035);
          border: 1px solid rgba(148, 163, 184, 0.14);
          border-radius: 10px;
          padding: 6px 10px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          min-width: 0;
        }
        .stat-lbl {
          font-size: 9.5px;
          font-weight: 700;
          text-transform: uppercase;
          color: #94a3b8;
          letter-spacing: 0.05em;
          margin-bottom: 2px;
        }
        .stat-val {
          font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace;
          font-size: 23px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          line-height: 1.05;
          color: #f8fafc;
          letter-spacing: -0.02em;
        }
        .stat-val small {
          font-size: 12px;
          font-weight: 600;
          color: #64748b;
          margin-left: 2px;
        }
        .footer-wrap {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .progress-track {
          width: 100%;
          height: 3px;
          border-radius: 99px;
          background: rgba(148, 163, 184, 0.14);
          overflow: hidden;
        }
        .progress-fill {
          height: 100%;
          width: 0%;
          border-radius: 99px;
          background: #38bdf8;
          transition: width 0.25s linear;
        }
        .meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace;
          font-size: 10.5px;
          color: #94a3b8;
          font-variant-numeric: tabular-nums;
        }
        .meta strong {
          font-weight: 600;
        }
      </style>
      <div class="top">
        <div class="top-left">
          <span id="fw-badge" class="badge"><span id="fw-status">MEMANTAU</span></span>
          <span id="fw-bpm" class="bpm-chip">0.0/mnt</span>
        </div>
        <button id="fw-focus" class="focus-btn" type="button">Buka Studio</button>
      </div>
      <div class="main-grid">
        <div id="fw-eye" class="eye-box">
          <svg width="24" height="16" viewBox="0 0 24 16">
            <g class="eye-lid">
              <path class="eye-stroke" d="M2 8 C6 2, 18 2, 22 8 C18 14, 6 14, 2 8 Z" fill="none" stroke="#38bdf8" stroke-width="2"/>
              <circle class="eye-pupil" cx="12" cy="8" r="3" fill="#38bdf8"/>
            </g>
          </svg>
        </div>
        <div class="stat-card">
          <span class="stat-lbl">Kedipan</span>
          <span class="stat-val" id="fw-total">0</span>
        </div>
        <div class="stat-card">
          <span class="stat-lbl">Menit Ini</span>
          <span class="stat-val"><span id="fw-cycle">0</span><small>/15</small></span>
        </div>
      </div>
      <div class="footer-wrap">
        <div class="progress-track"><div id="fw-progress" class="progress-fill"></div></div>
        <div class="meta">
          <span>Sisa Siklus: <strong id="fw-rem" style="color:#e2e8f0">60s</strong></span>
          <span>EAR: <strong id="fw-ear" style="color:#38bdf8">0.280</strong></span>
        </div>
      </div>
    `;
    const btn = doc.getElementById('fw-focus');
    if (btn) {
      btn.addEventListener('click', () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
        onFocusMain?.();
      });
    }
  }

  renderDomData() {
    if (!this.pipWindow || this.pipWindow.closed) return;
    const doc = this.pipWindow.document;
    const { totalBlinks, cycleBlinks, cycleSeconds, bpm, ear, isBlinking, severity } = this.latestTelemetry;

    const elTotal = doc.getElementById('fw-total');
    const elCycle = doc.getElementById('fw-cycle');
    const elBpm = doc.getElementById('fw-bpm');
    const elRem = doc.getElementById('fw-rem');
    const elEar = doc.getElementById('fw-ear');
    const elEye = doc.getElementById('fw-eye');
    const elBadge = doc.getElementById('fw-badge');
    const elStatus = doc.getElementById('fw-status');
    const elProgress = doc.getElementById('fw-progress');

    if (elTotal) elTotal.textContent = String(totalBlinks);
    if (elCycle) elCycle.textContent = String(cycleBlinks);
    if (elBpm) elBpm.textContent = `${Number(bpm || 0).toFixed(1)}/mnt`;
    if (elRem) elRem.textContent = `${Math.max(0, 60 - cycleSeconds)}s`;
    if (elEar) elEar.textContent = Number(ear || 0).toFixed(3);
    if (elEye) elEye.classList.toggle('blink', Boolean(isBlinking));
    if (elProgress) {
      const pct = Math.min(100, Math.max(0, Math.round((cycleSeconds / 60) * 100)));
      elProgress.style.width = `${pct}%`;
    }
    if (doc.body) {
      doc.body.className =
        severity === 'normal'
          ? 'tone-normal'
          : severity === 'warning'
            ? 'tone-warning'
            : severity === 'critical'
              ? 'tone-critical'
              : '';
    }
    if (elBadge && elStatus) {
      elBadge.className = `badge ${severity === 'normal' ? 'normal' : severity === 'warning' ? 'warning' : severity === 'critical' ? 'critical' : ''}`;
      elStatus.textContent =
        severity === 'critical'
          ? 'KRITIS (<10/MNT)'
          : severity === 'warning'
            ? 'PERINGATAN (<15)'
            : severity === 'normal'
              ? 'NORMAL'
              : 'MEMANTAU';
    }
  }

  drawCanvasHud() {
    if (!this.hudCanvas) return;
    const ctx = this.hudCanvas.getContext('2d');
    if (!ctx) return;
    const { totalBlinks, cycleBlinks, cycleSeconds, bpm, ear, isBlinking, severity } = this.latestTelemetry;
    const w = this.hudCanvas.width;
    const h = this.hudCanvas.height;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    const accent =
      severity === 'critical' ? '#fb7185' : severity === 'warning' ? '#fbbf24' : severity === 'normal' ? '#34d399' : '#38bdf8';

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 3);

    ctx.font = 'bold 12px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = accent;
    const stText =
      severity === 'critical' ? 'KRITIS (<10/MNT)' : severity === 'warning' ? 'PERINGATAN (<15)' : severity === 'normal' ? 'NORMAL' : 'MEMANTAU';
    ctx.fillText(stText, 16, 26);

    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${Number(bpm || 0).toFixed(1)}/mnt`, w - 82, 26);

    // Subtle hairline cards
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    const drawCard = (x, y, cw, ch) => {
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, cw, ch, 10);
      } else {
        ctx.rect(x, y, cw, ch);
      }
      ctx.fill();
      ctx.stroke();
    };
    drawCard(16, 40, 56, 74);
    drawCard(82, 40, 128, 74);
    drawCard(220, 40, 124, 74);

    // Eye status indicator
    ctx.strokeStyle = isBlinking ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const ry = isBlinking ? 2 : 10;
    ctx.ellipse(44, 77, 16, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!isBlinking) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(44, 77, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText('KEDIPAN', 94, 60);
    ctx.fillText('MENIT INI', 232, 60);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(String(totalBlinks), 94, 96);
    ctx.fillText(String(cycleBlinks), 232, 96);
    const cycleW = ctx.measureText(String(cycleBlinks)).width;
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 14px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('/15', 236 + cycleW, 96);

    // Cycle progress track
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(16, 126, w - 32, 4);
    ctx.fillStyle = accent;
    const pct = Math.min(1, Math.max(0, cycleSeconds / 60));
    ctx.fillRect(16, 126, Math.round((w - 32) * pct), 4);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`Sisa Siklus: ${Math.max(0, 60 - cycleSeconds)}s`, 16, 152);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`EAR: ${Number(ear || 0).toFixed(3)}`, 246, 152);
  }
}

export const floatingWidget = new FloatingBlinkWidget();
