import React, { useState, useEffect, useRef, useMemo } from 'react';
import Navbar from './components/Navbar';
import VideoCanvasFeed from './components/VideoCanvasFeed';
import RealtimeEARPlot from './components/RealtimeEARPlot';
import LandingPage from './components/LandingPage';
import ResultsPage from './components/ResultsPage';
import UsernameModal from './components/UsernameModal';
import WelcomeOpening from './components/WelcomeOpening';
import StudioGuideModal from './components/StudioGuideModal';
import MobileBottomNav from './components/MobileBottomNav';
import { BlinkTracker } from './lib/earMath';
import { audioFeedback } from './lib/audioFeedback';
import { floatingWidget } from './lib/floatingWidget';
import { BLINK_STANDARD, evaluateMinuteBlinkRate, generateHospitalClinicalReport } from './lib/clinicalAnalysis';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  User,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Activity,
  Pause,
  Play,
  FileBarChart2,
  Download,
} from 'lucide-react';

function formatClockRange(minuteNumber) {
  const startMin = minuteNumber - 1;
  const endMin = minuteNumber;
  return `${String(startMin).padStart(2, '0')}:00 – ${String(endMin).padStart(2, '0')}:00`;
}

export default function App() {
  // Detector & Tracker States
  const [faceMeshInstance, setFaceMeshInstance] = useState(null);
  const [isReady, setIsReady] = useState(false);

  // Default threshold: 0.220 (Optimal for glasses & Asian eye anatomy)
  const [threshold, setThreshold] = useState(0.22);
  const consecFrames = 2;

  // Calibration State
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrateCountdown, setCalibrateCountdown] = useState(3);
  const [calibrationToast, setCalibrationToast] = useState(null);

  // Username & Local Storage Management
  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem('ocular_username') || '';
    } catch {
      return '';
    }
  });
  const [isUsernameModalOpen, setIsUsernameModalOpen] = useState(false);
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [isWelcomeOpeningOpen, setIsWelcomeOpeningOpen] = useState(false);
  const [isStudioGuideOpen, setIsStudioGuideOpen] = useState(false);

  // Real-time Telemetry
  const [fps, setFps] = useState(0);
  const [currentEar, setCurrentEar] = useState(0.28);
  const [leftEar, setLeftEar] = useState(0.28);
  const [rightEar, setRightEar] = useState(0.28);
  const [isBlinking, setIsBlinking] = useState(false);
  const [earHistory, setEarHistory] = useState([]);
  const [stats, setStats] = useState({
    totalBlinks: 0,
    bpm: 0,
    elapsedSeconds: 0,
    avgEar: 0.28,
    eventsCount: 0,
  });

  // 1-Minute Evaluation State
  const [minuteLogs, setMinuteLogs] = useState([]);
  const [minuteAlert, setMinuteAlert] = useState(null);
  const [currentCycleSeconds, setCurrentCycleSeconds] = useState(0);
  const [currentCycleBlinks, setCurrentCycleBlinks] = useState(0);

  // Refs for accurate 1-minute bucket tracking
  const minuteStartBlinkCountRef = useRef(0);
  const minuteEarSamplesRef = useRef([]);
  const minuteLogsRef = useRef([]);
  const lastTickRef = useRef(Date.now());

  // Navigation View State ('landing' | 'studio' | 'simple' | 'results')
  const [currentView, setCurrentView] = useState('landing');
  const [selectedVideo, setSelectedVideo] = useState('/videos/blinking_1.mp4');
  const [initialMode, setInitialMode] = useState('sample');

  // Coordinated Mobile & Studio Controls
  const [inputMode, setInputMode] = useState('webcam');
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [showHaarRoi, setShowHaarRoi] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('ocular_sound_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [alertIntervalMinutes, setAlertIntervalMinutes] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('ocular_alert_interval_min'));
      return [1, 2, 5].includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });
  const alertIntervalRef = useRef(alertIntervalMinutes);
  const [isPipActive, setIsPipActive] = useState(false);
  const togglePipRef = useRef(null);
  const fileUploadRef = useRef(null);

  // FPS calculation refs
  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(performance.now());

  // Instantiate Tracker
  const tracker = useMemo(
    () =>
      new BlinkTracker({
        earThreshold: threshold,
        consecFrames: consecFrames,
      }),
    []
  );

  // Sync threshold with tracker
  useEffect(() => {
    tracker.setThreshold(threshold);
  }, [threshold, tracker]);

  // Sync audio feedback mute state
  useEffect(() => {
    audioFeedback.setEnabled(soundEnabled);
    try {
      localStorage.setItem('ocular_sound_enabled', String(soundEnabled));
    } catch {
      // ignore storage errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    alertIntervalRef.current = alertIntervalMinutes;
    try {
      localStorage.setItem('ocular_alert_interval_min', String(alertIntervalMinutes));
    } catch {
      // ignore storage errors
    }
  }, [alertIntervalMinutes]);

  // Keep minuteLogsRef synced
  useEffect(() => {
    minuteLogsRef.current = minuteLogs;
  }, [minuteLogs]);

  // Reset helper (clears tracker + 1-minute logs + alerts)
  const resetSessionData = () => {
    tracker.reset();
    setEarHistory([]);
    setStats(tracker.getStatistics());
    setMinuteLogs([]);
    minuteLogsRef.current = [];
    minuteStartBlinkCountRef.current = 0;
    minuteEarSamplesRef.current = [];
    setMinuteAlert(null);
    setCurrentCycleSeconds(0);
    setCurrentCycleBlinks(0);
    lastTickRef.current = Date.now();
  };

  const handleLaunchStudio = (videoPath, mode = 'sample') => {
    if (videoPath) setSelectedVideo(videoPath);
    if (mode) {
      setInitialMode(mode);
      setInputMode(mode);
    }
    lastTickRef.current = Date.now();
    setCurrentView('studio');
    setIsStudioGuideOpen(true);
  };

  const handleSelectSampleVideo = (videoPath) => {
    resetSessionData();
    if (videoPath) setSelectedVideo(videoPath);
    setInitialMode('sample');
    lastTickRef.current = Date.now();
    setCurrentView('simple');
  };

  // Launch Live Camera Test: prompt for username first
  const handleStartLiveCamera = () => {
    setIsEditingUsername(false);
    setIsUsernameModalOpen(true);
  };

  // Handle Username Submission
  const handleUsernameSubmit = (newUsername) => {
    setUsername(newUsername);
    setIsUsernameModalOpen(false);

    if (isEditingUsername) {
      setCalibrationToast(`Profil pasien / operator diperbarui: ${newUsername}`);
      setTimeout(() => setCalibrationToast(null), 3000);
      return;
    }

    // Trigger welcome opening screen
    setIsWelcomeOpeningOpen(true);
  };

  // Handle Welcome Opening Completion
  const handleWelcomeFinish = () => {
    setIsWelcomeOpeningOpen(false);
    resetSessionData();
    handleLaunchStudio('/videos/blinking_1.mp4', 'webcam');
  };

  // Edit Username from Navbar / Results
  const handleOpenEditUsername = () => {
    setIsEditingUsername(true);
    setIsUsernameModalOpen(true);
  };

  // Sync latest live stats & navigate directly (no Pause gate)
  const handleNavigateView = (nextView) => {
    setStats(tracker.getStatistics());
    setCurrentView(nextView);
  };

  // Calibration Procedure (3-Second Sampling)
  const startCalibration = () => {
    if (isCalibrating) return;
    setIsCalibrating(true);
    setCalibrateCountdown(3);
    tracker.startCalibration();

    let count = 3;
    const interval = setInterval(() => {
      count -= 1;
      setCalibrateCountdown(count);
      if (count <= 0) {
        clearInterval(interval);
        const res = tracker.finishCalibration();
        setIsCalibrating(false);
        if (res.success) {
          setThreshold(res.newThreshold);
          setCalibrationToast(
            `Kalibrasi selesai. Baseline mata terbuka: ${res.baseline}, Threshold EAR disesuaikan ke ${res.newThreshold} (dapat diubah manual di Pengaturan).`
          );
          setTimeout(() => setCalibrationToast(null), 5500);
        } else {
          setCalibrationToast(
            'Wajah tidak terdeteksi saat kalibrasi. Hadapkan wajah langsung ke kamera.'
          );
          setTimeout(() => setCalibrationToast(null), 4000);
        }
      }
    }, 1000);
  };

  // Adjust threshold from Navbar micro-tuner, toggle, or preset target
  const handleAdjustThreshold = (delta, isToggle = false) => {
    if (isToggle === 'set') {
      setThreshold(Math.max(0.14, Math.min(0.4, Number(delta.toFixed(3)))));
    } else if (isToggle) {
      setThreshold((prev) => (prev <= 0.24 ? 0.28 : 0.21));
    } else {
      setThreshold((prev) =>
        Math.max(0.14, Math.min(0.4, Number((prev + delta).toFixed(3))))
      );
    }
  };

  // Load MediaPipe FaceMesh from local assets
  useEffect(() => {
    const initFaceMesh = () => {
      const FaceMeshClass = typeof window !== 'undefined' ? window.FaceMesh : null;
      if (!FaceMeshClass) {
        setTimeout(initFaceMesh, 150);
        return;
      }

      try {
        const fm = new FaceMeshClass({
          locateFile: (file) => `/mediapipe/${file}`,
        });

        fm.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.42,
          minTrackingConfidence: 0.45,
        });

        setFaceMeshInstance(fm);
        setIsReady(true);
      } catch (err) {
        console.error('Inisialisasi MediaPipe FaceMesh gagal:', err);
      }
    };

    initFaceMesh();
  }, []);

  // Request system notification permission gently & prevent accidental tab close while tracking
  useEffect(() => {
    const isTrackingView = currentView === 'studio' || currentView === 'simple';
    if (!isTrackingView) {
      audioFeedback.stopKeepAlive();
      return;
    }

    audioFeedback.startKeepAlive();
    const wakeAudio = () => audioFeedback.startKeepAlive();
    window.addEventListener('pointerdown', wakeAudio, { passive: true });
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('pointerdown', wakeAudio);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      audioFeedback.stopKeepAlive();
    };
  }, [currentView]);

  // Helper to show OS/Browser System Notification when window is minimized/hidden
  const sendBackgroundAlertNotification = (minuteNum, blinksInMinute, severity) => {
    if (typeof document === 'undefined' || !document.hidden) return;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }
    const title =
      severity === 'KRITIS'
        ? `KRITIS: Baru ${blinksInMinute} kedipan/menit!`
        : `Peringatan Kedipan Mata (${blinksInMinute}/menit)`;
    const options = {
      body: `Menit ke-${minuteNum}: baru tercatat ${blinksInMinute} kedipan (standar ${BLINK_STANDARD.MIN_NORMAL}-${BLINK_STANDARD.MAX_NORMAL}/menit). Istirahatkan mata sejenak.`,
      icon: '/icon.svg',
      tag: 'cvs-blink-alert',
      renotify: true,
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch(() => {
          try {
            new Notification(title, options);
          } catch {
            // ignore notification failure
          }
        });
    } else {
      try {
        new Notification(title, options);
      } catch {
        // ignore notification failure
      }
    }
  };

  // 1-Minute Active Session Timer & Automatic Insufficient-Blink Alert Engine (Web Worker driven)
  useEffect(() => {
    const isTrackingView = currentView === 'studio' || currentView === 'simple';
    if (!isTrackingView || isCalibrating) {
      lastTickRef.current = Date.now();
      return;
    }

    lastTickRef.current = Date.now();
    const runTick = () => {
      const now = Date.now();
      const delta = Math.min(60000, Math.max(0, now - lastTickRef.current));
      lastTickRef.current = now;

      tracker.addActiveTime(delta);
      const nextStats = tracker.getStatistics();
      setStats(nextStats);

      const activeSec = nextStats.elapsedSeconds;
      const cycleSec = activeSec % BLINK_STANDARD.INTERVAL_SECONDS;
      const completedMinutes = Math.floor(activeSec / BLINK_STANDARD.INTERVAL_SECONDS);

      setCurrentCycleSeconds(cycleSec);
      setCurrentCycleBlinks(Math.max(0, tracker.blinkCounter - minuteStartBlinkCountRef.current));

      // Check if a new 1-minute cycle just completed while session is active
      if (completedMinutes > minuteLogsRef.current.length) {
        const minuteNum = minuteLogsRef.current.length + 1;
        const blinksInMinute = Math.max(0, tracker.blinkCounter - minuteStartBlinkCountRef.current);

        const samples = minuteEarSamplesRef.current;
        const avgEarMin =
          samples.length > 0
            ? Number((samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(3))
            : nextStats.avgEar;
        const minEarMin =
          samples.length > 0 ? Number(Math.min(...samples).toFixed(3)) : nextStats.avgEar;

        // Average blink duration for events within the completed minute window
        const minWindowStartMs = (minuteNum - 1) * 60000;
        const minWindowEndMs = minuteNum * 60000;
        const eventsInMin = tracker.blinkEvents.filter(
          (ev) => ev.timestamp >= minWindowStartMs && ev.timestamp <= minWindowEndMs
        );
        const avgDurationMs =
          eventsInMin.length > 0
            ? Math.round(
                eventsInMin.reduce((s, e) => s + (e.durationMs || 160), 0) / eventsInMin.length
              )
            : 0;

        const evaluation = evaluateMinuteBlinkRate(
          blinksInMinute,
          avgEarMin,
          minEarMin,
          avgDurationMs
        );

        const logEntry = {
          minuteNumber: minuteNum,
          windowRange: formatClockRange(minuteNum),
          blinksInMinute,
          recordedAt: new Date().toLocaleTimeString('id-ID', { hour12: false }),
          ...evaluation,
        };

        const updatedLogs = [...minuteLogsRef.current, logEntry];
        minuteLogsRef.current = updatedLogs;
        setMinuteLogs(updatedLogs);

        // Reset counters for next 1-minute window
        minuteStartBlinkCountRef.current = tracker.blinkCounter;
        minuteEarSamplesRef.current = [];
        setCurrentCycleBlinks(0);

        // Trigger alert if blink count < clinical standard (15/min) and matches user interval
        const intervalMin = alertIntervalRef.current || 1;
        if (evaluation.alertTriggered && minuteNum % intervalMin === 0) {
          audioFeedback.playAlertTone();
          sendBackgroundAlertNotification(minuteNum, blinksInMinute, evaluation.severity);
          setMinuteAlert({
            minuteNumber: minuteNum,
            blinksInMinute,
            severity: evaluation.severity,
            message: `Menit ke-${minuteNum}: baru ${blinksInMinute} kedipan (standar ${BLINK_STANDARD.MIN_NORMAL}-${BLINK_STANDARD.MAX_NORMAL}/menit). Istirahatkan mata sejenak.`,
          });
        }
      }
    };

    let worker = null;
    let workerUrl = null;
    let fallbackInterval = null;
    try {
      const code = `setInterval(() => self.postMessage('tick'), 250);`;
      workerUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      worker = new Worker(workerUrl);
      worker.onmessage = runTick;
    } catch {
      fallbackInterval = setInterval(runTick, 250);
    }

    return () => {
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (fallbackInterval) clearInterval(fallbackInterval);
    };
  }, [currentView, isCalibrating, tracker]);

  // Frame processed handler
  const handleFrameProcessed = (data) => {
    setCurrentEar(data.ear);
    setLeftEar(data.leftEar);
    setRightEar(data.rightEar);
    setIsBlinking(data.isBlinking);
    setEarHistory([...tracker.earHistory]);
    minuteEarSamplesRef.current.push(data.ear);

    const updatedStats = tracker.getStatistics();
    setStats(updatedStats);
    setCurrentCycleBlinks(Math.max(0, tracker.blinkCounter - minuteStartBlinkCountRef.current));

    // FPS calculation
    frameCountRef.current += 1;
    const now = performance.now();
    if (now - lastTimeRef.current >= 1000) {
      setFps(Math.round((frameCountRef.current * 1000) / (now - lastTimeRef.current)));
      frameCountRef.current = 0;
      lastTimeRef.current = now;
    }
  };

  // Blink trigger handler (play chime)
  const handleBlinkTrigger = () => {
    audioFeedback.playBlinkChime();
  };

  // Reset handler
  const handleReset = () => {
    resetSessionData();
  };

  // Export CSV handler
  const handleExportCSV = () => {
    tracker.exportCSV(username);
  };

  // Dynamic Tab Title update when user switches to other tabs in background
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        document.title = "Eye Blink Detection System • Jason Istioso's Clinic";
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (document.hidden && currentView === 'studio') {
      document.title = `(${stats.totalBlinks} Kedipan • ${stats.bpm} BPM) EAR: ${currentEar.toFixed(3)}`;
    }
  }, [stats.totalBlinks, stats.bpm, currentEar, currentView]);

  const currentMinuteNumber = minuteLogs.length + 1;
  const liveCyclePct = Math.min(100, Math.round((currentCycleSeconds / 60) * 100));
  const targetRatioPct = Math.min(100, Math.round((currentCycleBlinks / BLINK_STANDARD.MIN_NORMAL) * 100));
  const liveReport = useMemo(
    () =>
      generateHospitalClinicalReport({
        username,
        stats,
        minuteLogs,
        blinkEvents: tracker.blinkEvents,
        threshold,
        baselineOpenEar: tracker.baselineOpenEar,
      }),
    [username, stats, minuteLogs, threshold, tracker]
  );

  // Wire Floating Always-On-Top Mini Blink Counter Widget
  useEffect(() => {
    floatingWidget.onStateChange = (open) => {
      setIsPipActive(open);
    };
    return () => {
      floatingWidget.onStateChange = null;
    };
  }, []);

  useEffect(() => {
    floatingWidget.update({
      totalBlinks: stats.totalBlinks,
      cycleBlinks: currentCycleBlinks,
      cycleSeconds: currentCycleSeconds,
      bpm: stats.bpm,
      ear: currentEar,
      isBlinking,
      severity: minuteLogs.length > 0 ? liveReport.severity : 'neutral',
    });
  }, [
    stats.totalBlinks,
    stats.bpm,
    currentCycleBlinks,
    currentCycleSeconds,
    currentEar,
    isBlinking,
    minuteLogs.length,
    liveReport.severity,
  ]);

  const handleToggleFloating = async () => {
    await audioFeedback.resumeIfNeeded?.();
    const wasOpen = floatingWidget.isOpen();
    const opened = await floatingWidget.toggle(
      {
        totalBlinks: stats.totalBlinks,
        cycleBlinks: currentCycleBlinks,
        cycleSeconds: currentCycleSeconds,
        bpm: stats.bpm,
        ear: currentEar,
        isBlinking,
        severity: minuteLogs.length > 0 ? liveReport.severity : 'neutral',
      },
      () => {
        window.focus?.();
        setCurrentView('studio');
      }
    );
    if (!wasOpen && !opened && !floatingWidget.isOpen()) {
      // Fallback to video-canvas PiP if widget PiP is completely blocked
      await togglePipRef.current?.();
    }
  };

  // Chromium Auto Picture-in-Picture support when switching tabs / minimizing during monitoring
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return undefined;
    const activeMonitoring = currentView === 'studio' || currentView === 'simple';
    if (!activeMonitoring) {
      try {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', null);
      } catch {
        // unsupported action
      }
      return undefined;
    }

    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Mini Blink Counter (${stats.totalBlinks} kedipan)`,
          artist: "Jason Istioso's Clinic",
          album: 'Eye Blink Detection System',
        });
      }
      navigator.mediaSession.setActionHandler('enterpictureinpicture', async () => {
        if (!floatingWidget.isOpen()) {
          await floatingWidget.open(() => {
            window.focus?.();
            setCurrentView('studio');
          });
        }
      });
    } catch {
      // enterpictureinpicture requires Chrome 120+
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', null);
      } catch {
        // ignore cleanup error
      }
    };
  }, [currentView, stats.totalBlinks]);

  return (
    <div
      className={`app-container ${
        currentView === 'landing' || currentView === 'results' ? 'landing-mode' : ''
      }`}
    >
      {/* Navigation Header in Studio and Results Views */}
      {(currentView === 'studio' || currentView === 'results') && (
        <Navbar
          fps={fps}
          isReady={isReady}
          totalBlinks={stats.totalBlinks}
          threshold={threshold}
          onAdjustThreshold={handleAdjustThreshold}
          isCalibrating={isCalibrating}
          calibrateCountdown={calibrateCountdown}
          onStartCalibration={startCalibration}
          onReset={handleReset}
          onExportCSV={handleExportCSV}
          currentView={currentView}
          onViewChange={handleNavigateView}
          username={username}
          onEditUsername={handleOpenEditUsername}
          completedMinutesCount={minuteLogs.length}
          hasMinuteAlert={Boolean(minuteAlert)}
          showLandmarks={showLandmarks}
          onToggleLandmarks={() => setShowLandmarks((p) => !p)}
          showHaarRoi={showHaarRoi}
          onToggleHaarRoi={() => setShowHaarRoi((p) => !p)}
          mirrorCamera={mirrorCamera}
          onToggleMirror={() => setMirrorCamera((p) => !p)}
          inputMode={inputMode}
          isPipActive={isPipActive}
          onTogglePip={handleToggleFloating}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((p) => !p)}
          onTestSound={() => audioFeedback.playTestSound()}
          alertIntervalMinutes={alertIntervalMinutes}
          onChangeAlertInterval={setAlertIntervalMinutes}
          onOpenGuide={() => setIsStudioGuideOpen(true)}
        />
      )}

      {/* Main Content Router */}
      {currentView === 'landing' ? (
        <LandingPage
          onLaunchStudio={handleLaunchStudio}
          onSelectVideo={handleSelectSampleVideo}
          onStartLiveCamera={handleStartLiveCamera}
          username={username}
        />
      ) : currentView === 'results' ? (
        <ResultsPage
          username={username}
          onEditUsername={handleOpenEditUsername}
          stats={stats}
          minuteLogs={minuteLogs}
          blinkEvents={tracker.blinkEvents}
          currentCycleSeconds={currentCycleSeconds}
          currentCycleBlinks={currentCycleBlinks}
          threshold={threshold}
          baselineOpenEar={tracker.baselineOpenEar}
          onBackToStudio={() => setCurrentView('studio')}
          onReset={handleReset}
          onExportCSV={handleExportCSV}
        />
      ) : currentView === 'simple' ? (
        <div className="simple-telemetry-container">
          <header className="simple-telemetry-topbar">
            <button
              onClick={() => setCurrentView('landing')}
              className="simple-back-btn"
              id="btn-back-to-landing"
              title="Back to Showcase"
            >
              <ArrowLeft size={16} />
              <span>Back to Showcase</span>
            </button>
            <div className="simple-telemetry-meta">
              <span className="simple-meta-title">Eye Blink Detection System</span>
              <span className="simple-meta-divider">/</span>
              <span className="simple-meta-sub">
                Menit #{currentMinuteNumber} ({currentCycleSeconds}s / 60s)
              </span>
              {username && (
                <>
                  <span className="simple-meta-divider">/</span>
                  <span className="simple-meta-operator" title="Profil Pengguna">
                    <User size={12} className="inline mr-1 text-crimson" />
                    <span>{username}</span>
                  </span>
                </>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => setCurrentView('results')}
                className="simple-studio-jump-btn"
                title="Lihat Hasil Analisis"
              >
                <FileBarChart2 size={14} />
                <span>Hasil</span>
              </button>
              <button
                onClick={() => setCurrentView('studio')}
                className="simple-studio-jump-btn"
                title="Open Full Calibration & Studio Controls"
              >
                <span>Full Studio</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </header>

          <main className="main-content simple-telemetry-main">
            {minuteAlert && (
              <div className="minute-alert-backdrop" onClick={() => setMinuteAlert(null)}>
                <div
                  className={`minute-alert-modal ${minuteAlert.severity}`}
                  onClick={(e) => e.stopPropagation()}
                  role="alertdialog"
                  aria-live="assertive"
                >
                  <div className="minute-alert-icon-pulse">
                    <AlertTriangle size={28} />
                  </div>
                  <div className="minute-alert-body">
                    <span className="minute-alert-kicker">
                      {minuteAlert.severity === 'critical' ? 'STATUS KRITIS (< 10 / MENIT)' : 'PERINGATAN DINI (< 15 / MENIT)'}
                    </span>
                    <strong>Peringatan Kedipan (Menit ke-{minuteAlert.minuteNumber})</strong>
                    <p>{minuteAlert.message}</p>
                  </div>
                  <div className="minute-alert-actions">
                    <button type="button" onClick={() => setMinuteAlert(null)} className="minute-alert-dismiss">
                      Lanjut Pantau
                    </button>
                    <button type="button" onClick={() => setCurrentView('results')} className="minute-alert-cta">
                      <span>Lihat Analisis Hasil</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="dashboard-grid simple-telemetry-grid">
              <VideoCanvasFeed
                key={`${selectedVideo}-simple`}
                faceMesh={faceMeshInstance}
                isReady={isReady}
                tracker={tracker}
                onFrameProcessed={handleFrameProcessed}
                onBlinkTrigger={handleBlinkTrigger}
                threshold={threshold}
                isCalibrating={false}
                calibrateCountdown={0}
                initialVideo={selectedVideo}
                initialMode="sample"
                isSimpleView={true}
              />

              <RealtimeEARPlot
                earHistory={earHistory}
                threshold={threshold}
                currentEar={currentEar}
                isBlinking={isBlinking}
                totalBlinks={stats.totalBlinks}
                bpm={stats.bpm}
                elapsedSeconds={stats.elapsedSeconds}
                currentCycleSeconds={currentCycleSeconds}
                currentCycleBlinks={currentCycleBlinks}
                currentMinuteNumber={currentMinuteNumber}
              />
            </div>
            <div className="mobile-scroll-spacer" />
          </main>
        </div>
      ) : (
        <main className="main-content">
          {/* Calibration Toast Banner */}
          {calibrationToast && (
            <div className="studio-toast-banner">
              <span>{calibrationToast}</span>
              <button onClick={() => setCalibrationToast(null)} className="studio-toast-close">
                ✕
              </button>
            </div>
          )}

          {/* 1-Minute Insufficient Blink Centered Alert Modal */}
          {minuteAlert && (
            <div className="minute-alert-backdrop" onClick={() => setMinuteAlert(null)}>
              <div
                className={`minute-alert-modal ${minuteAlert.severity}`}
                onClick={(e) => e.stopPropagation()}
                role="alertdialog"
                aria-live="assertive"
              >
                <div className="minute-alert-icon-pulse">
                  <AlertTriangle size={28} />
                </div>
                <div className="minute-alert-body">
                  <span className="minute-alert-kicker">
                    {minuteAlert.severity === 'critical' ? 'STATUS KRITIS (< 10 / MENIT)' : 'PERINGATAN DINI (< 15 / MENIT)'}
                  </span>
                  <strong>Peringatan Kedipan (Menit ke-{minuteAlert.minuteNumber})</strong>
                  <p>{minuteAlert.message}</p>
                </div>
                <div className="minute-alert-actions">
                  <button
                    type="button"
                    onClick={() => setMinuteAlert(null)}
                    className="minute-alert-dismiss"
                  >
                    Lanjut Pantau
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStats(tracker.getStatistics());
                      setCurrentView('results');
                    }}
                    className="minute-alert-cta"
                  >
                    <span>Lihat Analisis Hasil</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Dual Screen Display: Video on Left, Oscilloscope on Right */}
          <div className="dashboard-grid">
            <VideoCanvasFeed
              faceMesh={faceMeshInstance}
              isReady={isReady}
              tracker={tracker}
              onFrameProcessed={handleFrameProcessed}
              onBlinkTrigger={handleBlinkTrigger}
              threshold={threshold}
              isCalibrating={isCalibrating}
              calibrateCountdown={calibrateCountdown}
              initialVideo={selectedVideo}
              initialMode={initialMode}
              isSimpleView={false}
              propInputMode={inputMode}
              onChangeInputMode={setInputMode}
              propSampleVideo={selectedVideo}
              onChangeSampleVideo={setSelectedVideo}
              propMirrorCamera={mirrorCamera}
              onToggleMirror={() => setMirrorCamera((p) => !p)}
              propShowLandmarks={showLandmarks}
              onToggleLandmarks={() => setShowLandmarks((p) => !p)}
              propShowHaarRoi={showHaarRoi}
              onToggleHaarRoi={() => setShowHaarRoi((p) => !p)}
              onOpenResults={() => handleNavigateView('results')}
              onRegisterTogglePip={(fn) => {
                togglePipRef.current = fn;
              }}
              onRegisterFileUpload={(fn) => {
                fileUploadRef.current = fn;
              }}
            />

            <div className="studio-right-col">
              <RealtimeEARPlot
                earHistory={earHistory}
                threshold={threshold}
                currentEar={currentEar}
                isBlinking={isBlinking}
                totalBlinks={stats.totalBlinks}
                bpm={stats.bpm}
                elapsedSeconds={stats.elapsedSeconds}
                currentCycleSeconds={currentCycleSeconds}
                currentCycleBlinks={currentCycleBlinks}
                currentMinuteNumber={currentMinuteNumber}
              />

              {/* Live Clinical Analisis Hasil Panel filling right column flush with Video Card */}
              {(() => {
                const hasCompletedMinute = minuteLogs.length > 0;
                const latestLog = hasCompletedMinute ? minuteLogs[minuteLogs.length - 1] : null;
                const panelTone = hasCompletedMinute ? liveReport.severity : 'neutral';
                const panelBadge = hasCompletedMinute
                  ? liveReport.diagnosisBadge
                  : stats.totalBlinks > 0
                    ? 'Mengukur Siklus #1'
                    : 'Menunggu Siklus #1';
                const bpmVal = Number(liveReport.validatedAvgBpm) || 0;
                const markerPct = Math.min(98, Math.max(2, (bpmVal / 30) * 100));

                return (
                  <div className="glass-card clinical-panel">
                    <div className="clinical-panel-head">
                      <div className="feed-title-group">
                        <FileBarChart2 size={15} />
                        <span className="feed-title">Analisis Hasil</span>
                      </div>
                      <span className={`clinical-status-pill ${panelTone}`}>
                        {panelBadge}
                      </span>
                    </div>

                    <div className="clinical-metrics-row">
                      <div className="clinical-metric-cell">
                        <span className="cm-label">Rata-rata</span>
                        <strong className="cm-value">
                          {liveReport.validatedAvgBpm} <small>/ mnt</small>
                        </strong>
                        <span className="cm-sub">Normal 15–20</span>
                      </div>

                      <div className="clinical-metric-cell">
                        <span className="cm-label">Menit Normal</span>
                        <strong className="cm-value">
                          {hasCompletedMinute ? `${liveReport.complianceRate}%` : '—'}
                        </strong>
                        <span className="cm-sub">{minuteLogs.length} menit selesai</span>
                      </div>

                      <div className="clinical-metric-cell">
                        <span className="cm-label">{latestLog ? 'Menit Terakhir' : 'Siklus Berjalan'}</span>
                        <strong className="cm-value">
                          {latestLog ? `${latestLog.blinksInMinute} kedipan` : `${currentCycleSeconds}s / 60s`}
                        </strong>
                        <span className="cm-sub">
                          {latestLog ? `Menit #${latestLog.minuteNumber} (${latestLog.status})` : `${currentCycleBlinks}/15 kedipan`}
                        </span>
                      </div>
                    </div>

                    <div className="clinical-live-body">
                      {/* Spectrum Bar */}
                      <div className="clinical-spectrum-wrap">
                        <div className="clinical-spectrum-bar">
                          <div
                            className="clinical-spectrum-zone"
                            style={{ left: '50%', width: '16.67%' }}
                          >
                            <span>15–20</span>
                          </div>
                          {(stats.elapsedSeconds > 0 || stats.totalBlinks > 0) && (
                            <div
                              className={`clinical-spectrum-needle ${panelTone}`}
                              style={{ left: `${markerPct}%` }}
                            />
                          )}
                        </div>
                        <div className="clinical-spectrum-ticks">
                          <span>0</span>
                          <span>10</span>
                          <span>15–20 (Normal)</span>
                          <span>30+</span>
                        </div>
                      </div>

                      {/* Live Minute Log Table */}
                      <div className="clinical-logs-scroll">
                        <table className="clinical-mini-table">
                          <thead>
                            <tr>
                              <th>Menit</th>
                              <th>Waktu</th>
                              <th>Kedipan</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {minuteLogs.length > 0 ? (
                              [...minuteLogs].reverse().map((m) => (
                                <tr key={m.minuteNumber}>
                                  <td>#{m.minuteNumber}</td>
                                  <td>{m.windowRange}</td>
                                  <td><strong>{m.blinksInMinute}</strong> / mnt</td>
                                  <td>
                                    <span className={`clinical-mini-chip ${m.severity}`}>
                                      {m.status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={4} style={{ color: '#71717a', textAlign: 'center', padding: '14px 10px' }}>
                                  Menunggu menit pertama (60 detik)
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="clinical-panel-foot">
                      <button
                        type="button"
                        onClick={handleExportCSV}
                        className="clinical-btn-ghost"
                      >
                        <Download size={14} />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigateView('results')}
                        className="clinical-btn-primary"
                        id="btn-analisis-hasil"
                      >
                        <FileBarChart2 size={14} />
                        <span>Akhiri Sesi &amp; Lihat Hasil</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
          <div className="mobile-scroll-spacer" />
        </main>
      )}

      {/* Modern 5-Item Mobile Bottom Navigation Bar (Active in Studio on mobile) */}
      {currentView === 'studio' && (
        <MobileBottomNav
          onViewChange={handleNavigateView}
          isCalibrating={isCalibrating}
          calibrateCountdown={calibrateCountdown}
          onStartCalibration={startCalibration}
          threshold={threshold}
          onAdjustThreshold={handleAdjustThreshold}
          inputMode={inputMode}
          onChangeInputMode={setInputMode}
          sampleVideo={selectedVideo}
          onChangeSampleVideo={setSelectedVideo}
          mirrorCamera={mirrorCamera}
          onToggleMirror={() => setMirrorCamera((p) => !p)}
          showLandmarks={showLandmarks}
          onToggleLandmarks={() => setShowLandmarks((p) => !p)}
          showHaarRoi={showHaarRoi}
          onToggleHaarRoi={() => setShowHaarRoi((p) => !p)}
          isPipActive={isPipActive}
          onTogglePip={handleToggleFloating}
          onReset={handleReset}
          onExportCSV={handleExportCSV}
          onFileUpload={(e) => fileUploadRef.current?.(e)}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((p) => !p)}
          onTestSound={() => audioFeedback.playTestSound()}
          alertIntervalMinutes={alertIntervalMinutes}
          onChangeAlertInterval={setAlertIntervalMinutes}
          onOpenGuide={() => setIsStudioGuideOpen(true)}
        />
      )}

      {/* Studio Usage & EAR Calibration Guide Modal */}
      <StudioGuideModal
        isOpen={isStudioGuideOpen && currentView === 'studio' && !isWelcomeOpeningOpen && !isUsernameModalOpen}
        onClose={() => setIsStudioGuideOpen(false)}
        onStartCalibration={startCalibration}
        threshold={threshold}
        username={username}
      />

      {/* Username Registration & Editing Modal */}
      <UsernameModal
        isOpen={isUsernameModalOpen}
        onClose={() => setIsUsernameModalOpen(false)}
        onSubmit={handleUsernameSubmit}
        currentUsername={username}
        isEditing={isEditingUsername}
      />

      {/* Welcome Opening Transition Screen */}
      {isWelcomeOpeningOpen && (
        <WelcomeOpening
          username={username}
          isEngineReady={isReady}
          onFinish={handleWelcomeFinish}
        />
      )}
    </div>
  );
}
