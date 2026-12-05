import React, { useState, useEffect } from 'react';
import OcularVisionLogo from './ui/OcularVisionLogo';

export default function WelcomeOpening({ username, isEngineReady = true, onFinish }) {
  const [progress, setProgress] = useState(0);

  const displayName = username
    ? username.charAt(0).toUpperCase() + username.slice(1)
    : 'Jason';

  useEffect(() => {
    const duration = 1800;
    const start = performance.now();
    let rafId;
    let finishTimer;

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        finishTimer = setTimeout(() => {
          onFinish();
        }, 320);
      }
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [onFinish]);

  const isComplete = progress >= 100 && isEngineReady;

  return (
    <div
      className="lux-welcome-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Memuat Eye Blink Detection System"
    >
      <div className="lux-welcome-card">
        <div className={`lux-eye-mark ${isComplete ? 'ready' : ''}`}>
          <OcularVisionLogo size={26} color={isComplete ? '#34d399' : '#f97316'} />
        </div>

        <h1 className="lux-welcome-name">Halo, {displayName}</h1>

        <div className={`lux-striped-rail ${isComplete ? 'ready' : ''}`} style={{ marginTop: 18 }}>
          <div
            className={`lux-striped-fill ${isComplete ? 'ready' : ''}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className={`lux-loading-script ${isComplete ? 'ready' : ''}`} style={{ marginBottom: 4 }}>
          {isComplete ? 'Ready!' : 'Loading...'}
        </div>
      </div>
    </div>
  );
}
