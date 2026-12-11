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
          width: 300,
          height: 126,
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
        this.hudCanvas.width = 340;
        this.hudCanvas.height = 148;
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
    doc.body.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; }
        body {
          background: #09090b;
          color: #f4f4f5;
          width: 100%;
          height: 100vh;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 8px 10px;
          overflow: hidden;
          user-select: none;
          border-top: 2px solid #38bdf8;
        }
        .top { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
        .badge {
          display: inline-flex; align-items: center; gap: 5px;
          font-size: 10px; font-weight: 700; letter-spacing: 0.03em;
          padding: 2px 7px; border-radius: 999px; white-space: nowrap;
          background: rgba(56,189,248,0.14); color: #38bdf8;
          border: 1px solid rgba(56,189,248,0.3);
        }
        .badge.normal { background: rgba(16,185,129,0.15); color: #34d399; border-color: rgba(16,185,129,0.35); }
        .badge.warning { background: rgba(245,158,11,0.18); color: #fbbf24; border-color: rgba(245,158,11,0.4); }
        .badge.critical { background: rgba(244,63,94,0.2); color: #fb7185; border-color: rgba(244,63,94,0.45); }
        .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
        .focus-btn {
          background: rgba(255,255,255,0.08); color: #e4e4e7;
          border: 1px solid rgba(255,255,255,0.12);
          border-radius: 6px; padding: 2px 8px; font-size: 10px; font-weight: 600;
          cursor: pointer;
        }
        .focus-btn:hover { background: rgba(255,255,255,0.16); }
        .main { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; }
        .eye-box {
          width: 40px; height: 32px; border-radius: 9px;
          background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1);
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .eye-lid { transition: transform 0.06s ease; transform-origin: center; }
        .eye-box.blink .eye-lid { transform: scaleY(0.15); }
        .nums { display: flex; align-items: baseline; gap: 12px; flex: 1; }
        .stat { display: flex; flex-direction: column; }
        .stat-lbl { font-size: 9px; text-transform: uppercase; color: #a1a1aa; letter-spacing: 0.04em; }
        .stat-val { font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1.1; color: #ffffff; }
        .stat-val small { font-size: 10px; font-weight: 600; color: #a1a1aa; }
        .meta { display: flex; align-items: center; justify-content: space-between; font-size: 10px; color: #a1a1aa; border-top: 1px solid rgba(255,255,255,0.07); padding-top: 5px; font-variant-numeric: tabular-nums; }
      </style>
      <div class="top">
        <span id="fw-badge" class="badge"><span class="dot"></span><span id="fw-status">MEMANTAU</span></span>
        <button id="fw-focus" class="focus-btn" type="button">Buka Studio</button>
      </div>
      <div class="main">
        <div id="fw-eye" class="eye-box">
          <svg width="24" height="16" viewBox="0 0 24 16">
            <g class="eye-lid">
              <path d="M2 8 C6 2, 18 2, 22 8 C18 14, 6 14, 2 8 Z" fill="none" stroke="#38bdf8" stroke-width="2"/>
              <circle cx="12" cy="8" r="3" fill="#38bdf8"/>
            </g>
          </svg>
        </div>
        <div class="nums">
          <div class="stat">
            <span class="stat-lbl">Kedipan</span>
            <span class="stat-val" id="fw-total">0</span>
          </div>
          <div class="stat">
            <span class="stat-lbl">Menit Ini</span>
            <span class="stat-val"><span id="fw-cycle">0</span><small>/15</small></span>
          </div>
        </div>
      </div>
      <div class="meta">
        <span>Sisa Siklus: <strong id="fw-rem" style="color:#e4e4e7">60s</strong></span>
        <span>EAR: <strong id="fw-ear" style="color:#38bdf8">0.280</strong></span>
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
    const { totalBlinks, cycleBlinks, cycleSeconds, ear, isBlinking, severity } = this.latestTelemetry;

    const elTotal = doc.getElementById('fw-total');
    const elCycle = doc.getElementById('fw-cycle');
    const elRem = doc.getElementById('fw-rem');
    const elEar = doc.getElementById('fw-ear');
    const elEye = doc.getElementById('fw-eye');
    const elBadge = doc.getElementById('fw-badge');
    const elStatus = doc.getElementById('fw-status');

    if (elTotal) elTotal.textContent = String(totalBlinks);
    if (elCycle) elCycle.textContent = String(cycleBlinks);
    if (elRem) elRem.textContent = `${Math.max(0, 60 - cycleSeconds)}s`;
    if (elEar) elEar.textContent = Number(ear || 0).toFixed(3);
    if (elEye) elEye.classList.toggle('blink', Boolean(isBlinking));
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
    const { totalBlinks, cycleBlinks, cycleSeconds, ear, isBlinking, severity } = this.latestTelemetry;
    const w = this.hudCanvas.width;
    const h = this.hudCanvas.height;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    const accent =
      severity === 'critical' ? '#fb7185' : severity === 'warning' ? '#fbbf24' : severity === 'normal' ? '#34d399' : '#38bdf8';

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 4);

    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillStyle = accent;
    const stText =
      severity === 'critical' ? 'KRITIS (<10/MNT)' : severity === 'warning' ? 'PERINGATAN (<15)' : severity === 'normal' ? 'NORMAL' : 'MEMANTAU';
    ctx.fillText(`● ${stText}`, 16, 28);

    // Eye status indicator
    ctx.strokeStyle = isBlinking ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const ry = isBlinking ? 2 : 11;
    ctx.ellipse(42, 74, 20, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!isBlinking) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(42, 74, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#a1a1aa';
    ctx.font = 'bold 11px Inter, Arial, sans-serif';
    ctx.fillText('TOTAL KEDIPAN', 84, 54);
    ctx.fillText('MENIT INI', 214, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, Arial, sans-serif';
    ctx.fillText(String(totalBlinks), 84, 90);
    ctx.fillText(`${cycleBlinks}`, 214, 90);
    ctx.fillStyle = '#a1a1aa';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.fillText('/15', 252, 90);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '13px Inter, Arial, sans-serif';
    ctx.fillText(`Sisa Siklus: ${Math.max(0, 60 - cycleSeconds)}s`, 16, 130);
    ctx.fillText(`EAR: ${Number(ear || 0).toFixed(3)}`, 220, 130);
  }
}

export const floatingWidget = new FloatingBlinkWidget();
