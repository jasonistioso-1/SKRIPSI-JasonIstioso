import React from 'react';
import { Crosshair, ArrowRight, X, SlidersHorizontal, PictureInPicture2, Camera } from 'lucide-react';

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
          <div className="studio-guide-head-text">
            <span className="studio-guide-kicker">Panduan Penggunaan Studio</span>
            <h2 id="studio-guide-title" className="studio-guide-title">
              Selamat datang di Studio, {displayName}
            </h2>
            <p className="studio-guide-lead">
              Sistem memantau frekuensi kedipan mata secara lokal di peramban Anda untuk mendeteksi gejala awal Computer Vision Syndrome.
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

        <div className="studio-guide-ear-callout">
          <div className="studio-guide-ear-top">
            <div className="studio-guide-ear-title-wrap">
              <Crosshair size={16} className="studio-guide-accent-icon" />
              <strong>Kalibrasi Threshold EAR Pribadi</strong>
            </div>
            <span className="studio-guide-ear-chip">
              Threshold Saat Ini: {Number(threshold).toFixed(3)}
            </span>
          </div>
          <p className="studio-guide-ear-desc">
            Bentuk bukaan kelopak mata tiap orang berbeda (termasuk mata sipit atau pengguna kacamata). Anda dapat menekan tombol <strong>Kalibrasi</strong> lalu menatap kamera secara normal selama 3 detik agar ambang batas EAR disesuaikan otomatis (78% dari nilai mata terbuka), atau menyesuaikannya manual di menu <strong>Pengaturan</strong>.
          </p>
        </div>

        <div className="studio-guide-steps">
          <div className="studio-guide-step-item">
            <div className="studio-guide-step-num">1</div>
            <div className="studio-guide-step-body">
              <div className="studio-guide-step-head">
                <Camera size={14} />
                <span>Posisikan Wajah &amp; Pencahayaan</span>
              </div>
              <p>
                Pastikan wajah menghadap kamera dengan cahaya merata hingga label status berubah menjadi Wajah Terdeteksi.
              </p>
            </div>
          </div>

          <div className="studio-guide-step-item">
            <div className="studio-guide-step-num">2</div>
            <div className="studio-guide-step-body">
              <div className="studio-guide-step-head">
                <SlidersHorizontal size={14} />
                <span>Kalibrasi &amp; Pengaturan Sensitivitas</span>
              </div>
              <p>
                Gunakan Kalibrasi EAR untuk penyesuaian otomatis, atau atur nilai Threshold EAR serta Mode Kacamata / Mata Sipit di menu Pengaturan.
              </p>
            </div>
          </div>

          <div className="studio-guide-step-item">
            <div className="studio-guide-step-num">3</div>
            <div className="studio-guide-step-body">
              <div className="studio-guide-step-head">
                <PictureInPicture2 size={14} />
                <span>Pemantauan Latar Belakang &amp; Mini Counter</span>
              </div>
              <p>
                Klik Mini Counter pada bar atas agar hitungan kedipan dan sisa siklus 60 detik tetap terlihat mengambang saat membuka aplikasi lain.
              </p>
            </div>
          </div>
        </div>

        <div className="studio-guide-footer">
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartCalibration?.();
            }}
            className="studio-guide-btn-secondary"
          >
            <Crosshair size={14} />
            <span>Kalibrasi EAR (3 Detik)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="studio-guide-btn-primary"
          >
            <span>Mulai Pemantauan</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
