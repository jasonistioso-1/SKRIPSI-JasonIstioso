import React from 'react';
import { Crosshair, ArrowRight, X, Lock } from 'lucide-react';
import OcularVisionLogo from './ui/OcularVisionLogo';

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
        {/* Top Header */}
        <div className="studio-guide-header">
          <div className="studio-guide-brand-row">
            <div className="studio-guide-logo-box">
              <OcularVisionLogo size={20} color="#38bdf8" />
            </div>
            <div className="studio-guide-head-text">
              <span className="studio-guide-kicker">Panduan Studio</span>
              <h2 id="studio-guide-title" className="studio-guide-title">
                Selamat datang, {displayName}
              </h2>
            </div>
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

        <p className="studio-guide-lead">
          Sistem menghitung frekuensi kedipan mata secara real-time untuk membantu mengenali gejala dini Computer Vision Syndrome saat Anda bekerja di depan layar.
        </p>

        {/* Featured EAR Calibration Split Panel */}
        <div className="studio-guide-ear-callout">
          <div className="studio-guide-ear-info">
            <div className="studio-guide-ear-title-wrap">
              <Crosshair size={15} className="studio-guide-accent-icon" />
              <strong>Kalibrasi Ambang Batas EAR</strong>
            </div>
            <p className="studio-guide-ear-desc">
              Bukaan kelopak mata tiap pengguna berbeda. Tekan <strong>Kalibrasi</strong> lalu tatap kamera normal selama 3 detik agar ambang batas mengikuti 78% nilai mata terbuka Anda, atau atur manual lewat menu <strong>Pengaturan</strong>.
            </p>
            <div className="studio-guide-preset-row">
              <span className="studio-guide-preset-tag">Sipit 0.190</span>
              <span className="studio-guide-preset-tag">Kacamata 0.210</span>
              <span className="studio-guide-preset-tag">Standar 0.220</span>
            </div>
          </div>

          <div className="studio-guide-ear-readout">
            <span className="studio-guide-ear-lbl">Threshold Aktif</span>
            <strong className="studio-guide-ear-val">{Number(threshold).toFixed(3)}</strong>
            <span className="studio-guide-ear-sub">Otomatis 78% Baseline</span>
          </div>
        </div>

        {/* Clean 3-Column Horizontal Step Cards */}
        <div className="studio-guide-steps">
          <div className="studio-guide-step-item">
            <span className="studio-guide-step-idx">01</span>
            <h3 className="studio-guide-step-title">Posisi &amp; Cahaya</h3>
            <p className="studio-guide-step-desc">
              Hadapkan wajah lurus ke kamera dengan cahaya merata hingga label status menampilkan Wajah Terdeteksi.
            </p>
          </div>

          <div className="studio-guide-step-item">
            <span className="studio-guide-step-idx">02</span>
            <h3 className="studio-guide-step-title">Kalibrasi &amp; Preset</h3>
            <p className="studio-guide-step-desc">
              Jalankan Kalibrasi 3 detik atau sesuaikan nilai Threshold EAR dan profil mata melalui menu Pengaturan.
            </p>
          </div>

          <div className="studio-guide-step-item">
            <span className="studio-guide-step-idx">03</span>
            <h3 className="studio-guide-step-title">Mini Counter</h3>
            <p className="studio-guide-step-desc">
              Aktifkan Mini Counter di bar atas agar hitungan kedipan dan sisa siklus tetap terlihat saat diminimize.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="studio-guide-footer">
          <div className="studio-guide-privacy">
            <Lock size={12} />
            <span>Pemrosesan 100% lokal di perangkat Anda</span>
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
    </div>
  );
}
