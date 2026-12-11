import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, Video, Upload, Play, Pause, RotateCcw, Eye, FlipHorizontal, AlertCircle, Maximize2, Minimize2, PictureInPicture2 } from 'lucide-react';
import {
  RIGHT_EYE_LANDMARKS,
  LEFT_EYE_LANDMARKS,
  RIGHT_EYE_EAR_INDICES,
  LEFT_EYE_EAR_INDICES,
  calculateEAR,
} from '../lib/earMath';
import { haarRoiTracker } from '../lib/haarCascadeRoi';
import { haarFaceDetector } from '../engine/haarDetector';
import { ScreenDistanceMonitor } from '../engine/blinkCounter';

export default function VideoCanvasFeed({
  faceMesh,
  isReady,
  tracker,
  onFrameProcessed,
  onBlinkTrigger,
  threshold = 0.220,
  isCalibrating = false,
  calibrateCountdown = 0,
  initialVideo = '/videos/blinking_1.mp4',
  initialMode = 'sample',
  isSimpleView = false,
  // Coordinated Mobile & Studio Props
  propInputMode,
  onChangeInputMode,
  propSampleVideo,
  onChangeSampleVideo,
  propMirrorCamera,
  onToggleMirror,
  propShowLandmarks,
  onToggleLandmarks,
  propShowHaarRoi,
  onToggleHaarRoi,
  propIsPaused = false,
  onTogglePause,
  onOpenResults,
  onRegisterTogglePip,
  onRegisterFileUpload,
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const bgCanvasRef = useRef(null);
  const imageCaptureRef = useRef(null);
  const animFrameRef = useRef(null);
  const isProcessingRef = useRef(false);
  const processingStartRef = useRef(0);
  const latestDataRef = useRef(null);
  const currentEarRef = useRef(0.280);

  // Input Mode: 'webcam' | 'sample' | 'upload'
  const [localInputMode, setLocalInputMode] = useState(initialMode);
  const inputMode = propInputMode !== undefined ? propInputMode : localInputMode;
  const setInputMode = onChangeInputMode || setLocalInputMode;

  const [localSampleVideo, setLocalSampleVideo] = useState(initialVideo);
  const sampleVideo = propSampleVideo !== undefined ? propSampleVideo : localSampleVideo;
  const setSampleVideo = onChangeSampleVideo || setLocalSampleVideo;

  const [customVideoUrl, setCustomVideoUrl] = useState(null);

  useEffect(() => {
    if (initialVideo && propSampleVideo === undefined) {
      setLocalSampleVideo(initialVideo);
      latestDataRef.current = null;
    }
  }, [initialVideo, propSampleVideo]);

  useEffect(() => {
    if (initialMode && propInputMode === undefined) {
      setLocalInputMode(initialMode);
    }
  }, [initialMode, propInputMode]);

  // Display toggles
  const [isPlaying, setIsPlaying] = useState(false);

  const [localShowLandmarks, setLocalShowLandmarks] = useState(true);
  const showLandmarks = propShowLandmarks !== undefined ? propShowLandmarks : localShowLandmarks;
  const setShowLandmarks = onToggleLandmarks || setLocalShowLandmarks;

  const [localShowHaarRoi, setLocalShowHaarRoi] = useState(false);
  const showHaarRoi = propShowHaarRoi !== undefined ? propShowHaarRoi : localShowHaarRoi;
  const setShowHaarRoi = onToggleHaarRoi || setLocalShowHaarRoi;

  const [localMirrorCamera, setLocalMirrorCamera] = useState(true);
  const mirrorCamera = propMirrorCamera !== undefined ? propMirrorCamera : localMirrorCamera;
  const setMirrorCamera = onToggleMirror || setLocalMirrorCamera;

  // Refs for instant overlay toggling without restarting renderLoop or FaceMesh
  const showLandmarksRef = useRef(showLandmarks);
  const showHaarRoiRef = useRef(showHaarRoi);
  const thresholdRef = useRef(threshold);
  const mirrorCameraRef = useRef(mirrorCamera);
  const distanceMonitorRef = useRef(new ScreenDistanceMonitor());
  const lastHaarXmlRunRef = useRef(0);
  const haarXmlBoxRef = useRef(null);
  const [isTooClose, setIsTooClose] = useState(false);

  useEffect(() => {
    haarFaceDetector.init();
  }, []);

  useEffect(() => {
    showLandmarksRef.current = showLandmarks;
  }, [showLandmarks]);

  useEffect(() => {
    showHaarRoiRef.current = showHaarRoi;
  }, [showHaarRoi]);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  useEffect(() => {
    mirrorCameraRef.current = mirrorCamera;
  }, [mirrorCamera]);

  const handleToggleLandmarksClick = () => {
    if (onToggleLandmarks) {
      onToggleLandmarks();
    } else {
      setLocalShowLandmarks((prev) => !prev);
    }
  };

  const handleToggleHaarClick = () => {
    if (onToggleHaarRoi) {
      onToggleHaarRoi();
    } else {
      setLocalShowHaarRoi((prev) => !prev);
    }
  };

  const [errorMessage, setErrorMessage] = useState(null);
  const [faceStatus, setFaceStatus] = useState('standby'); // 'standby' | 'ready' | 'no_face' | 'low_light'
  const lastLightCheckRef = useRef(0);
  const lastFaceSeenRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const pipVideoRef = useRef(null);
  const bgWorkerRef = useRef(null);

  // Toggle fullscreen mode
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Toggle Picture-in-Picture floating window (Works on Desktop & Mobile)
  const togglePictureInPicture = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPipActive(false);
        return;
      }

      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      let stream = null;
      if (canvas.captureStream) {
        try {
          stream = canvas.captureStream(30);
        } catch (e) {
          console.warn('captureStream error:', e);
        }
      }

      if (!stream && video.srcObject) {
        stream = video.srcObject;
      }

      if (!stream) {
        alert('Fitur Picture-in-Picture tidak didukung pada browser ini.');
        return;
      }

      let pipVideo = pipVideoRef.current;
      if (!pipVideo) {
        pipVideo = document.createElement('video');
        pipVideo.muted = true;
        pipVideo.playsInline = true;
        pipVideo.style.position = 'fixed';
        pipVideo.style.top = '-9999px';
        pipVideo.style.left = '-9999px';
        pipVideo.style.pointerEvents = 'none';
        pipVideo.style.opacity = '0';
        pipVideo.style.width = 'auto';
        pipVideo.style.height = 'auto';
        pipVideo.style.objectFit = 'contain';
        document.body.appendChild(pipVideo);
        pipVideoRef.current = pipVideo;
      }

      if (canvas.width > 0 && canvas.height > 0) {
        pipVideo.width = canvas.width;
        pipVideo.height = canvas.height;
      }

      pipVideo.srcObject = stream;
      await pipVideo.play();
      if (pipVideo.readyState < 1 || pipVideo.videoWidth === 0) {
        await new Promise((resolve) => {
          const done = () => resolve();
          pipVideo.addEventListener('loadedmetadata', done, { once: true });
          setTimeout(done, 500);
        });
      }
      await pipVideo.requestPictureInPicture();
      setIsPipActive(true);

      pipVideo.onleavepictureinpicture = () => {
        setIsPipActive(false);
      };
    } catch (err) {
      console.warn('Canvas PiP fallback to direct video:', err);
      if (videoRef.current && videoRef.current.requestPictureInPicture) {
        try {
          await videoRef.current.requestPictureInPicture();
          setIsPipActive(true);
        } catch (e) {
          console.error('PiP failed:', e);
        }
      }
    }
  };

  useEffect(() => {
    return () => {
      if (pipVideoRef.current && pipVideoRef.current.parentNode) {
        pipVideoRef.current.parentNode.removeChild(pipVideoRef.current);
        pipVideoRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Clean up media streams
  const stopWebcamStream = useCallback(() => {
    imageCaptureRef.current = null;
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  }, []);

  // Initialize Camera
  const startCamera = useCallback(async () => {
    stopWebcamStream();
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof window !== 'undefined' && typeof window.ImageCapture === 'function') {
        try {
          imageCaptureRef.current = new window.ImageCapture(videoTrack);
        } catch {
          imageCaptureRef.current = null;
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsPlaying(true);
      }
    } catch (err) {
      console.error('Camera access failed:', err);
      setErrorMessage('Camera could not be accessed or permission was denied. Please switch to Sample Video mode.');
    }
  }, [stopWebcamStream]);

  // Handle Mode Switch & Video Source Changes
  useEffect(() => {
    isProcessingRef.current = false;
    latestDataRef.current = null;
    if (inputMode === 'webcam') {
      startCamera();
    } else {
      setErrorMessage(null);
      stopWebcamStream();
      const video = videoRef.current;
      if (video) {
        if (video.srcObject) {
          const tracks = video.srcObject.getTracks ? video.srcObject.getTracks() : [];
          tracks.forEach(track => track.stop());
          video.srcObject = null;
        }
        const targetSrc = inputMode === 'sample' ? sampleVideo : customVideoUrl;
        if (targetSrc) {
          video.srcObject = null;
          video.src = targetSrc;
          video.defaultMuted = true;
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.crossOrigin = 'anonymous';
          video.load();
          const p = video.play();
          if (p !== undefined) {
            p.then(() => {
              setIsPlaying(true);
            }).catch((err) => {
              console.warn('Video auto-play waiting for user interaction:', err);
              setIsPlaying(false);
            });
          }
        }
      }
    }

    return () => {
      stopWebcamStream();
    };
  }, [inputMode, sampleVideo, customVideoUrl, startCamera, stopWebcamStream]);

  // Handle File Upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setCustomVideoUrl(objectUrl);
      setInputMode('upload');
    }
  };

  useEffect(() => {
    onRegisterTogglePip?.(togglePictureInPicture);
    onRegisterFileUpload?.(handleFileUpload);
  }, [onRegisterTogglePip, onRegisterFileUpload]);

  // Draw Elegant Vector Eye Contours (Zero Slop)
  const drawEyeContourAndPoints = (ctx, landmarks, indices, strokeColor, fillColor, w, h, isMirrored) => {
    if (!indices || indices.length === 0) return;

    // 1. Draw smooth vector polygon contour
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    indices.forEach((idx, i) => {
      const lm = landmarks[idx];
      if (!lm) return;
      const x = isMirrored ? (1 - lm.x) * w : lm.x * w;
      const y = lm.y * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    // 2. Draw subtle node vertices
    ctx.fillStyle = fillColor;
    indices.forEach(idx => {
      const lm = landmarks[idx];
      if (!lm) return;
      const x = isMirrored ? (1 - lm.x) * w : lm.x * w;
      const y = lm.y * h;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, 2 * Math.PI);
      ctx.fill();
    });
  };

  // Draw Vertical and Horizontal EAR Measurement Chords
  const drawEarMeasurementLines = (ctx, landmarks, earIndices, w, h, isMirrored, isBlink) => {
    ctx.strokeStyle = isBlink ? 'rgba(244, 63, 94, 0.75)' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);

    const chords = [
      [earIndices[1], earIndices[5]], // p2 - p6 (vertical 1)
      [earIndices[2], earIndices[4]], // p3 - p5 (vertical 2)
      [earIndices[0], earIndices[3]], // p1 - p4 (horizontal)
    ];

    chords.forEach(([i1, i2]) => {
      const p1 = landmarks[i1];
      const p2 = landmarks[i2];
      if (!p1 || !p2) return;
      const x1 = isMirrored ? (1 - p1.x) * w : p1.x * w;
      const y1 = p1.y * h;
      const x2 = isMirrored ? (1 - p2.x) * w : p2.x * w;
      const y2 = p2.y * h;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  };

  // Frame Processing & Continuous Canvas Render Loop
  useEffect(() => {
    let isMounted = true;

    // Set callback for MediaPipe FaceMesh results
    if (faceMesh && isReady) {
      faceMesh.onResults((results) => {
        isProcessingRef.current = false;
        if (!isMounted) return;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!canvas || !video) return;

        const activeCanvas = document.hidden && bgCanvasRef.current ? bgCanvasRef.current : canvas;
        const w = activeCanvas.width || canvas.width || 640;
        const h = activeCanvas.height || canvas.height || 360;

        if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
          const landmarks = results.multiFaceLandmarks[0];

          // 1. Calculate EAR
          const rightEar = calculateEAR(landmarks, RIGHT_EYE_EAR_INDICES, w, h);
          const leftEar = calculateEAR(landmarks, LEFT_EYE_EAR_INDICES, w, h);
          const avgEar = (rightEar + leftEar) / 2.0;
          currentEarRef.current = avgEar;

          // 2. Update Tracker (wall-clock frame index works smoothly even when minimized)
          const frameIndex =
            inputMode === 'webcam' || !video.currentTime
              ? Math.floor(performance.now() / 33.33)
              : Math.floor(video.currentTime * 30);
          const res = tracker.processFrame(avgEar, leftEar, rightEar, frameIndex);

          if (res.blinkDetected) {
            onBlinkTrigger?.();
          }

          onFrameProcessed?.({
            ear: avgEar,
            leftEar,
            rightEar,
            isBlinking: res.isBlinking,
            blinkDetected: res.blinkDetected,
            totalBlinks: res.totalBlinks,
          });

          // 3. Extract Haar ROIs
          const rois = haarRoiTracker.extractRois(landmarks, w, h);

          lastFaceSeenRef.current = Date.now();
          latestDataRef.current = {
            landmarks,
            rois,
            avgEar,
            isBlink: avgEar < thresholdRef.current,
          };
        } else {
          latestDataRef.current = null;
        }
      });
    }

    // Continuous Canvas Render Loop (Guarantees video always renders smoothly, never black)
    const renderLoop = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        const maxDim = 1280;
        let vw = video.videoWidth || 1280;
        let vh = video.videoHeight || 720;
        if (vw > maxDim) {
          vh = Math.round((vh * maxDim) / vw);
          vw = maxDim;
        }

        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }

        const w = canvas.width;
        const h = canvas.height;
        const isMirrored = inputMode === 'webcam' && mirrorCameraRef.current;

        // Draw current video frame to canvas
        ctx.save();
        if (isMirrored) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, w, h);
        ctx.restore();

        // Periodic real Viola-Jones Haar Cascade XML Face ROI + Screen Distance check (~every 450ms)
        const nowMs = Date.now();
        if (!video.paused && !propIsPaused && nowMs - lastHaarXmlRunRef.current > 450) {
          lastHaarXmlRunRef.current = nowMs;
          const haarXmlRes = haarFaceDetector.detectFace(video, vw, vh);
          haarXmlBoxRef.current = haarXmlRes;
          const activeFaceWidth = haarXmlRes?.faceBox?.width || latestDataRef.current?.rois?.face?.width || 0;
          const distEval = distanceMonitorRef.current.evaluate(activeFaceWidth, vw, nowMs);
          setIsTooClose(distEval.isTooClose);
        }

        // Lightweight lighting & face presence check (~every 600ms)
        if (nowMs - lastLightCheckRef.current > 600) {
          lastLightCheckRef.current = nowMs;
          try {
            const sampleW = 48;
            const sampleH = 48;
            const sx = Math.max(0, Math.floor((w - sampleW) / 2));
            const sy = Math.max(0, Math.floor((h - sampleH) / 2));
            const pixels = ctx.getImageData(sx, sy, sampleW, sampleH).data;
            let lumaSum = 0;
            const step = 16; // sample every 4th pixel for near-zero CPU cost
            let count = 0;
            for (let i = 0; i < pixels.length; i += step) {
              lumaSum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
              count += 1;
            }
            const avgLuma = count > 0 ? lumaSum / count : 128;
            const hasRecentFace = latestDataRef.current !== null || (nowMs - lastFaceSeenRef.current < 1400);
            if (hasRecentFace) {
              setFaceStatus(avgLuma < 22 ? 'low_light' : 'ready');
            } else if (avgLuma < 36) {
              setFaceStatus('low_light');
            } else {
              setFaceStatus('no_face');
            }
          } catch {
            // ignore tainted canvas edge cases
          }
        }

        // Draw HUD Overlays if face detected (detection continues running even if both overlays are hidden)
        const data = latestDataRef.current;
        if (data && data.landmarks) {
          const { landmarks, rois, isBlink } = data;

          // Haar Cascade Face & Eye ROI Bounding Boxes (Dashed lines + labels)
          if (showHaarRoiRef.current && rois) {
            haarRoiTracker.drawHaarBoxes(ctx, rois, isMirrored, w, isBlink);
            // Draw real Haar Cascade XML Upper-Half Eye Search ROI when available
            const xmlEyeRoi = haarXmlBoxRef.current?.upperEyeSearchRoi;
            if (xmlEyeRoi) {
              const rx = isMirrored ? w - (xmlEyeRoi.x + xmlEyeRoi.width) : xmlEyeRoi.x;
              ctx.save();
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
              ctx.lineWidth = 1;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(rx, xmlEyeRoi.y, xmlEyeRoi.width, xmlEyeRoi.height);
              ctx.restore();
            }
          }

          // MediaPipe Eye Landmarks & EAR Chords
          if (showLandmarksRef.current) {
            const contourStroke = isBlink ? 'rgba(244, 63, 94, 0.9)' : 'rgba(56, 189, 248, 0.85)';
            const nodeFill = isBlink ? '#fb7185' : '#38bdf8';

            drawEyeContourAndPoints(ctx, landmarks, RIGHT_EYE_LANDMARKS, contourStroke, nodeFill, w, h, isMirrored);
            drawEyeContourAndPoints(ctx, landmarks, LEFT_EYE_LANDMARKS, contourStroke, nodeFill, w, h, isMirrored);

            drawEarMeasurementLines(ctx, landmarks, RIGHT_EYE_EAR_INDICES, w, h, isMirrored, isBlink);
            drawEarMeasurementLines(ctx, landmarks, LEFT_EYE_EAR_INDICES, w, h, isMirrored, isBlink);
          }
        }

        // Reset stuck processing lock if a previous frame timed out during tab/window switch
        if (isProcessingRef.current && Date.now() - processingStartRef.current > 1500) {
          isProcessingRef.current = false;
        }

        // Send frame to FaceMesh detector if ready, not paused, and video dimensions are valid
        if (
          faceMesh &&
          isReady &&
          !isProcessingRef.current &&
          !video.paused &&
          !propIsPaused &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          try {
            processingStartRef.current = Date.now();
            isProcessingRef.current = true;
            await faceMesh.send({ image: video });
          } catch {
            isProcessingRef.current = false;
          }
        }
      }

      if (isMounted) {
        animFrameRef.current = requestAnimationFrame(renderLoop);
      }
    };

    // Keep Screen Wake Lock active where supported
    let wakeLockSentinel = null;
    const acquireWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && !document.hidden && !wakeLockSentinel) {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
          wakeLockSentinel.addEventListener('release', () => {
            wakeLockSentinel = null;
          });
        }
      } catch {
        // Ignore unsupported / permission errors
      }
    };
    acquireWakeLock();

    // Background Web Worker (~20 FPS off-thread timer) + ImageCapture hardware grabFrame fallback
    // Keeps blink detection running even when window is minimized or in another app on desktop
    let workerUrl = null;
    try {
      const workerCode = `
        let timer = null;
        self.onmessage = function(e) {
          if (e.data === 'start') {
            if (!timer) {
              timer = setInterval(function() {
                self.postMessage('tick');
              }, 50);
            }
          } else if (e.data === 'stop') {
            if (timer) {
              clearInterval(timer);
              timer = null;
            }
          }
        };
      `;
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(workerUrl);
      bgWorkerRef.current = worker;

      worker.onmessage = async () => {
        if (!document.hidden || !isMounted) return;
        const video = videoRef.current;
        if (
          !video ||
          propIsPaused ||
          !faceMesh ||
          !isReady
        ) {
          return;
        }

        if (isProcessingRef.current) {
          if (Date.now() - processingStartRef.current < 1500) {
            return;
          }
          isProcessingRef.current = false;
        }

        if (!bgCanvasRef.current) {
          bgCanvasRef.current = document.createElement('canvas');
        }
        const bgCanvas = bgCanvasRef.current;
        const bgCtx = bgCanvas.getContext('2d');
        if (!bgCtx) return;

        let captured = false;
        // Prefer ImageCapture.grabFrame() in webcam mode because Chromium stops painting <video> when minimized
        if (inputMode === 'webcam' && imageCaptureRef.current) {
          try {
            const bitmap = await imageCaptureRef.current.grabFrame();
            const maxDim = 640;
            let bw = bitmap.width || 640;
            let bh = bitmap.height || 360;
            if (bw > maxDim) {
              bh = Math.round((bh * maxDim) / bw);
              bw = maxDim;
            }
            if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
              bgCanvas.width = bw;
              bgCanvas.height = bh;
            }
            bgCtx.drawImage(bitmap, 0, 0, bw, bh);
            bitmap.close?.();
            captured = true;
          } catch {
            // Fall through to video draw fallback
          }
        }

        if (!captured && !video.paused && video.readyState >= 2 && video.videoWidth > 0) {
          const maxDim = 640;
          let vw = video.videoWidth;
          let vh = video.videoHeight;
          if (vw > maxDim) {
            vh = Math.round((vh * maxDim) / vw);
            vw = maxDim;
          }
          if (bgCanvas.width !== vw || bgCanvas.height !== vh) {
            bgCanvas.width = vw;
            bgCanvas.height = vh;
          }
          bgCtx.drawImage(video, 0, 0, vw, vh);
          captured = true;
        }

        if (!captured) return;

        try {
          const nowMs = Date.now();
          if (nowMs - lastHaarXmlRunRef.current > 450) {
            lastHaarXmlRunRef.current = nowMs;
            const haarXmlRes = haarFaceDetector.detectFace(bgCanvas, bgCanvas.width, bgCanvas.height);
            haarXmlBoxRef.current = haarXmlRes;
            const activeFaceWidth = haarXmlRes?.faceBox?.width || latestDataRef.current?.rois?.face?.width || 0;
            const distEval = distanceMonitorRef.current.evaluate(activeFaceWidth, bgCanvas.width, nowMs);
            setIsTooClose(distEval.isTooClose);
          }

          processingStartRef.current = Date.now();
          isProcessingRef.current = true;
          await faceMesh.send({ image: bgCanvas });
        } catch {
          isProcessingRef.current = false;
        }
      };
    } catch (err) {
      console.warn('Background worker unavailable:', err);
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (bgWorkerRef.current) bgWorkerRef.current.postMessage('start');
      } else {
        if (bgWorkerRef.current) bgWorkerRef.current.postMessage('stop');
        acquireWakeLock();
        if (isMounted) {
          animFrameRef.current = requestAnimationFrame(renderLoop);
        }
      }
    };

    if (document.hidden && bgWorkerRef.current) {
      bgWorkerRef.current.postMessage('start');
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    animFrameRef.current = requestAnimationFrame(renderLoop);

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
      }
      if (bgWorkerRef.current) {
        bgWorkerRef.current.postMessage('stop');
        bgWorkerRef.current.terminate();
        bgWorkerRef.current = null;
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
      }
    };
  }, [faceMesh, isReady, tracker, inputMode, propIsPaused, onFrameProcessed, onBlinkTrigger]);

  // Sync video playback state with propIsPaused when using sample/upload video
  useEffect(() => {
    const video = videoRef.current;
    if (!video || inputMode === 'webcam') return;
    if (propIsPaused && !video.paused) {
      video.pause();
      setIsPlaying(false);
    } else if (!propIsPaused && video.paused && video.src) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [propIsPaused, inputMode]);

  const togglePlay = () => {
    if (onTogglePause) {
      onTogglePause();
      return;
    }
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const restartVideo = () => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = 0;
    videoRef.current.play();
    setIsPlaying(true);
    tracker.reset();
  };

  return (
    <div ref={containerRef} className={`glass-card ${isFullscreen ? 'is-fullscreen' : ''}`}>
      {/* Card Header & Input Mode Switcher */}
      <div className="feed-header">
        <div className="feed-title-group">
          <Eye size={16} />
          <span className="feed-title">Visual Input & Eye Contour Tracking</span>
        </div>

        {!isSimpleView && (
          <div className="mode-tabs">
            <button
              onClick={() => setInputMode('sample')}
              className={`tab-btn ${inputMode === 'sample' ? 'active' : ''}`}
            >
              <Video size={12} />
              <span>Sample Video</span>
            </button>
            <button
              onClick={() => setInputMode('webcam')}
              className={`tab-btn ${inputMode === 'webcam' ? 'active' : ''}`}
            >
              <Camera size={12} />
              <span>Live Webcam</span>
            </button>
            <label className={`tab-btn ${inputMode === 'upload' ? 'active' : ''}`} style={{ cursor: 'pointer' }}>
              <Upload size={12} />
              <span>Upload Video</span>
              <input
                type="file"
                accept="video/mp4,video/webm"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Status Toolbar (Visible on Desktop & Mobile) */}
      <div className="feed-overlay-toolbar">
        <div className="feed-status-pills">
          {isTooClose && !errorMessage && faceStatus === 'ready' && (
            <span
              className="overlay-detect-pill status-too_close"
              title="Lebar wajah melebihi ambang batas aman terhadap layar — mundurkan posisi duduk"
            >
              <span>Terlalu Dekat Layar</span>
            </span>
          )}
          <span
            className={`overlay-detect-pill status-${errorMessage ? 'standby' : faceStatus}`}
            title="Status deteksi wajah dan kondisi pencahayaan secara real-time"
          >
            <span>
              {errorMessage
                ? 'Kamera Nonaktif'
                : faceStatus === 'ready'
                  ? 'Wajah Terdeteksi'
                  : faceStatus === 'low_light'
                    ? 'Cahaya Terlalu Gelap'
                    : faceStatus === 'no_face'
                      ? 'Wajah Tidak Terlihat'
                      : isReady
                        ? 'Menyiapkan...'
                        : 'Memuat Model...'}
            </span>
          </span>
        </div>
      </div>

      {/* Video & Canvas Frame Area */}
      <div className="video-stage">
        <video
          ref={videoRef}
          playsInline
          muted
          crossOrigin="anonymous"
          className="video-element"
          onLoadedMetadata={() => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video && canvas) {
              const maxDim = 1280;
              let vw = video.videoWidth || 1280;
              let vh = video.videoHeight || 720;
              if (vw > maxDim) {
                vh = Math.round((vh * maxDim) / vw);
                vw = maxDim;
              }
              canvas.width = vw;
              canvas.height = vh;
            }
          }}
        />

        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="canvas-overlay"
        />

        {isCalibrating && (
          <div style={{
            position: 'absolute',
            padding: '12px 20px',
            background: 'rgba(9, 9, 11, 0.9)',
            border: '1px solid #f59e0b',
            borderRadius: 'var(--radius-md)',
            color: '#fbbf24',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.85rem',
            fontWeight: 600,
            zIndex: 30,
            boxShadow: '0 8px 30px rgba(0,0,0,0.7)',
          }}>
            <div className="pulse-dot" style={{ backgroundColor: '#f59e0b' }} />
            <span>Calibrating: Look straight at camera with eyes naturally open... ({calibrateCountdown}s)</span>
          </div>
        )}

        {errorMessage && (
          <div className="video-error-box">
            <div className="video-error-msg">
              <AlertCircle size={16} />
              <span>{errorMessage}</span>
            </div>
            {!isSimpleView && inputMode === 'webcam' && (
              <div className="video-error-actions">
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className="clinical-btn-ghost"
                >
                  Coba Kamera Lagi
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('sample')}
                  className="clinical-btn-primary"
                >
                  Gunakan Video Sampel
                </button>
              </div>
            )}
          </div>
        )}

        {/* Clean Minimal Bottom Video Corner Controls */}
        <div className={`studio-hud-bottom ${!(!isSimpleView && inputMode === 'sample') ? 'compact-right' : ''}`}>
          <div className="btn-group">
            {!isSimpleView && inputMode === 'sample' && (
              <>
                <select
                  value={sampleVideo}
                  onChange={(e) => {
                    const newSrc = e.target.value;
                    setSampleVideo(newSrc);
                    tracker.reset();
                    latestDataRef.current = null;
                  }}
                  className="sample-select"
                  style={{ padding: '4px 8px', fontSize: '0.73rem' }}
                >
                  <option value="/videos/blinking_0.mp4">Subject 0</option>
                  <option value="/videos/blinking_1.mp4">Subject 1</option>
                  <option value="/videos/blinking_2.mp4">Subject 2 (Male)</option>
                  <option value="/videos/blinking_3.mp4">Subject 3 (Female)</option>
                  <option value="/videos/blinking_4.mp4">Subject 4</option>
                  <option value="/videos/blinking_5.mp4">Subject 5</option>
                  <option value="/videos/blinking_6.mp4">Subject 6</option>
                  <option value="/videos/blinking_7.mp4">Subject 7</option>
                  <option value="/videos/blinking_8.mp4">Subject 8</option>
                  <option value="/videos/blinking_9.mp4">Subject 9</option>
                  <option value="/videos/blinking_10.mp4">Subject 10</option>
                  <option value="/videos/blinking_11.mp4">Subject 11</option>
                  <option value="/videos/blinking_12.mp4">Subject 12</option>
                  <option value="/videos/blinking_13.mp4">Subject 13 (Low Light)</option>
                  <option value="/videos/blinking_14.mp4">Subject 14 (Bright Glare)</option>
                </select>
                <button onClick={restartVideo} className="btn-secondary" style={{ padding: '4px 8px' }} title="Ulangi Video">
                  <RotateCcw size={12} />
                  <span>Ulang</span>
                </button>
              </>
            )}
          </div>

          <button
            onClick={toggleFullscreen}
            className={`btn-secondary ${isFullscreen ? 'active' : ''}`}
            style={{ padding: '4px 9px' }}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          >
            {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span>{isFullscreen ? 'Keluar' : 'Layar Penuh'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
