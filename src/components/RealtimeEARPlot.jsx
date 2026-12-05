import React, { useRef, useState, useEffect } from 'react';
import { Activity } from 'lucide-react';

export default function RealtimeEARPlot({
  earHistory = [],
  threshold = 0.220,
  currentEar = 0.28,
  isBlinking = false,
  totalBlinks = 0,
  bpm = 0,
  elapsedSeconds = 0,
  currentCycleSeconds = 0,
  currentCycleBlinks = 0,
  currentMinuteNumber = 1,
  isSessionPaused = false,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  // Dynamically measure container dimensions for 100% full-screen fit
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 50 && height > 50) {
          setDimensions({
            width: Math.floor(width),
            height: Math.floor(height),
          });
        }
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = dimensions.width;
    const height = dimensions.height;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Translucent studio gradient background so frosted aurora depth shows through
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, 'rgba(9, 14, 26, 0.42)');
    bgGrad.addColorStop(1, 'rgba(6, 10, 19, 0.62)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Coordinate mapping
    const minEar = 0.12;
    const maxEar = 0.44;
    const paddingLeft = 42;
    const paddingRight = 16;
    const paddingTop = 16;
    const paddingBottom = 22;

    const plotW = width - paddingLeft - paddingRight;
    const plotH = height - paddingTop - paddingBottom;

    const earToY = (val) => {
      const clamped = Math.max(minEar, Math.min(maxEar, val));
      const norm = (clamped - minEar) / (maxEar - minEar);
      return height - paddingBottom - norm * plotH;
    };

    // Draw horizontal reference grid lines (adaptive tick density so labels never crowd)
    ctx.lineWidth = 1;
    const ticks = plotH < 140 ? [0.15, 0.25, 0.35] : [0.15, 0.20, 0.25, 0.30, 0.35, 0.40];
    ticks.forEach((level) => {
      const y = earToY(level);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(paddingLeft, y);
      ctx.lineTo(width - paddingRight, y);
      ctx.stroke();

      // Axis Tick Label
      ctx.fillStyle = '#71717a';
      ctx.font = '500 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(level.toFixed(2), paddingLeft - 8, y + 3);
    });

    // Draw Threshold Line (Clean Dashed Red)
    const thresholdY = earToY(threshold);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(paddingLeft, thresholdY);
    ctx.lineTo(width - paddingRight, thresholdY);
    ctx.stroke();

    // Threshold Badge anchored on left side so live right-edge samples never overlap it
    const thrLabel = `THR ${threshold.toFixed(3)}`;
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    const thrW = ctx.measureText(thrLabel).width + 10;
    const thrX = paddingLeft + 6;
    const thrY = Math.max(paddingTop + 2, thresholdY - 19);
    ctx.fillStyle = 'rgba(10, 12, 19, 0.88)';
    ctx.fillRect(thrX, thrY, thrW, 15);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeRect(thrX, thrY, thrW, 15);
    ctx.fillStyle = '#fb7185';
    ctx.textAlign = 'left';
    ctx.fillText(thrLabel, thrX + 5, thrY + 11);

    // Draw Smooth Waveform
    if (earHistory.length > 1) {
      const stepX = plotW / Math.max(earHistory.length - 1, 1);
      const points = earHistory.map((pt, i) => ({
        x: paddingLeft + i * stepX,
        y: earToY(pt.ear),
        isBlinking: pt.isBlinking,
        blinkDetected: pt.blinkDetected,
      }));

      // 1. Fill gradient under the curve
      const areaGrad = ctx.createLinearGradient(0, paddingTop, 0, height - paddingBottom);
      areaGrad.addColorStop(0, isBlinking ? 'rgba(244, 63, 94, 0.18)' : 'rgba(56, 189, 248, 0.12)');
      areaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.beginPath();
      ctx.moveTo(points[0].x, height - paddingBottom);
      ctx.lineTo(points[0].x, points[0].y);

      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const midX = (p0.x + p1.x) / 2;
        ctx.bezierCurveTo(midX, p0.y, midX, p1.y, p1.x, p1.y);
      }

      ctx.lineTo(points[points.length - 1].x, height - paddingBottom);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // 2. Stroke smoothed curve line
      ctx.setLineDash([]);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = isBlinking ? '#fb7185' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);

      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const midX = (p0.x + p1.x) / 2;
        ctx.bezierCurveTo(midX, p0.y, midX, p1.y, p1.x, p1.y);
      }
      ctx.stroke();

      // 3. Draw refined blink markers
      points.forEach((pt) => {
        if (pt.blinkDetected) {
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - 10);
          ctx.lineTo(pt.x, pt.y + 4);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3, 0, 2 * Math.PI);
          ctx.fill();
        }
      });

      // 4. Latest data point marker
      const lastPoint = points[points.length - 1];
      ctx.fillStyle = isBlinking ? '#fb7185' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(lastPoint.x, lastPoint.y, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      // Clear standby baseline indicator when waiting for camera/video stream
      const baseY = earToY(0.28);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(paddingLeft, baseY);
      ctx.lineTo(width - paddingRight, baseY);
      ctx.stroke();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Menunggu kamera / video', paddingLeft + plotW / 2, paddingTop + plotH / 2 - 4);
    }
  }, [earHistory, threshold, isBlinking, dimensions]);

  return (
    <div className="glass-card plot-card">
      <div className="feed-header">
        <div className="feed-title-group">
          <Activity size={16} />
          <span className="feed-title">Grafik EAR Real-Time</span>
        </div>
        <div className={`gauge-status-pill ${isSessionPaused ? 'paused' : isBlinking ? 'blink' : 'open'}`}>
          {isSessionPaused ? 'PAUSED' : isBlinking ? 'KEDIPAN' : 'NORMAL'}
        </div>
      </div>

      <div ref={containerRef} className="plot-canvas-container">
        <canvas
          ref={canvasRef}
          width={dimensions.width}
          height={dimensions.height}
          className="plot-canvas"
        />
      </div>

      {/* 3 Clean Essential Gauges */}
      <div className="plot-gauges">
        {/* 1. Total Blinks & BPM */}
        <div className={`gauge-box ${isBlinking ? 'blink-active' : ''}`}>
          <div className="gauge-header-row">
            <span className="gauge-label">Kedipan</span>
            <span className="gauge-tag-bpm">{bpm} / mnt</span>
          </div>
          <div className="gauge-value-row">
            <span className={`gauge-num ${isBlinking ? 'rose' : ''}`}>
              {totalBlinks}
            </span>
            <span className="gauge-unit-text">total</span>
          </div>
        </div>

        {/* 2. 1-Minute Cycle & Target */}
        <div className={`gauge-box ${currentCycleBlinks >= 15 ? 'cycle-ok' : ''}`}>
          <div className="gauge-header-row">
            <span className="gauge-label">Menit #{currentMinuteNumber}</span>
            <span className="gauge-tag-bpm" style={{
              background: currentCycleBlinks >= 15 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
              color: currentCycleBlinks >= 15 ? '#34d399' : '#fbbf24',
              borderColor: currentCycleBlinks >= 15 ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)',
            }}>
              {currentCycleBlinks}/15 std
            </span>
          </div>
          <div className="gauge-value-row">
            <span className="gauge-num">
              {String(currentCycleSeconds).padStart(2, '0')}s
            </span>
            <span className="gauge-unit-text">/ 60s ({timeFormatted})</span>
          </div>
        </div>

        {/* 3. Live EAR */}
        <div className={`gauge-box ${isBlinking ? 'blink-active' : ''}`}>
          <div className="gauge-header-row">
            <span className="gauge-label">Rasio EAR</span>
            <span className="gauge-tag-dim">THR {threshold.toFixed(2)}</span>
          </div>
          <div className="gauge-value-row">
            <span className={`gauge-num ${isBlinking ? 'rose' : ''}`}>
              {currentEar.toFixed(3)}
            </span>
            <span className="gauge-unit-text">live</span>
          </div>
        </div>
      </div>
    </div>
  );
}
