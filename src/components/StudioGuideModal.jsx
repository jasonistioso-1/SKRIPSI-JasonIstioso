import React from 'react';
import { Crosshair, ArrowRight, X } from 'lucide-react';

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
            <h2 id="studio-guide-title" className="studio-guide-title">
              Halo, {displayName}
            </h2>
            <p className="studio-guide-lead">
              Persiapan singkat sebelum mulai memantau kedipan.
            </p>
          </div>
          <button
            type="button"
            className="studio-guide-close"
            onClick={onClose}
            aria-label="Tutup panduan"
          >
            <X size={16} />
          </button>
        </div>

        <div className="studio-guide-ear-row">
          <div className="studio-guide-ear-left">
            <span className="studio-guide-ear-name">Ambang Kedip (EAR)</span>
            <span className="studio-guide-ear-hint">
              Bisa dikalibrasi 3 detik atau ubah di Pengaturan
            </span>
          </div>
          <span className="studio-guide-ear-val">{Number(threshold).toFixed(3)}</span>
        </div>

        <ul className="studio-guide-list">
          <li>Hadapkan wajah ke kamera dengan pencahayaan merata.</li>
          <li>Tekan Kalibrasi 3 Detik jika memakai kacamata atau mata sipit.</li>
          <li>Gunakan Mini Counter di bar atas saat membuka aplikasi lain.</li>
        </ul>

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
            <span>Mulai</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
