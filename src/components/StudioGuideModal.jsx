import React from 'react';
import { Crosshair, ArrowRight, X, Sun, PictureInPicture2 } from 'lucide-react';

export default function StudioGuideModal({
  isOpen,
  onClose,
  onStartCalibration,
  threshold = 0.22,
  username = '',
}) {
  if (!isOpen) return null;

  const displayName = username
    ? username.charAt(0).toUpperCase() + username.slice(1)
    : 'Pengguna';

  return (
    <div
      className="studio-guide-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-guide-title"
      onClick={onClose}
    >
      <div className="studio-guide-card" onClick={(e) => e.stopPropagation()}>
        <div className="studio-guide-header">
          <div>
            <span className="studio-guide-eyebrow">Ocular Monitoring Studio</span>
            <h2 id="studio-guide-title" className="studio-guide-title">
              Halo, {displayName}
            </h2>
          </div>
          <button
            type="button"
            className="studio-guide-close"
            onClick={onClose}
            aria-label="Tutup panduan"
          >
            <X size={15} />
          </button>
        </div>

        <div className="studio-guide-ear-row">
          <div className="studio-guide-ear-left">
            <span className="studio-guide-ear-name">Ambang Batas Kedip (EAR)</span>
            <span className="studio-guide-ear-hint">
              Bisa dikalibrasi 3 detik atau diubah di Pengaturan
            </span>
          </div>
          <div className="studio-guide-ear-pill">
            <span className="studio-guide-ear-val">{Number(threshold).toFixed(3)}</span>
          </div>
        </div>

        <div className="studio-guide-items">
          <div className="studio-guide-item">
            <div className="studio-guide-item-icon">
              <Sun size={14} />
            </div>
            <span>Hadapkan wajah ke kamera dengan pencahayaan merata.</span>
          </div>
          <div className="studio-guide-item">
            <div className="studio-guide-item-icon">
              <Crosshair size={14} />
            </div>
            <span>Tekan Kalibrasi 3 Detik jika memakai kacamata atau mata sipit.</span>
          </div>
          <div className="studio-guide-item">
            <div className="studio-guide-item-icon">
              <PictureInPicture2 size={14} />
            </div>
            <span>Gunakan Mini Counter di bar atas saat membuka aplikasi lain.</span>
          </div>
        </div>

        <div className="studio-guide-actions">
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartCalibration?.();
            }}
            className="studio-guide-btn-secondary"
          >
            <Crosshair size={14} />
            <span>Kalibrasi 3 Detik</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="studio-guide-btn-primary"
          >
            <span>Mulai Sesi</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
