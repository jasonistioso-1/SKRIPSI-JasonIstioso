/**
 * Real Client-Side Haar Cascade Face Detector (Viola-Jones + Integral Image + Histogram Equalization)
 * Parses OpenCV haarcascade_frontalface_default.xml and runs multi-scale detection on downscaled
 * grayscale + histogram-equalized frames, then derives the upper-half Eye Search ROI and screen-distance ratio.
 */

const DEFAULT_CASCADE_URL = '/cascades/haarcascade_frontalface_default.xml';

/**
 * Parse OpenCV <opencv_storage> Haar Cascade XML into flat typed structures for fast evaluation.
 */
function parseHaarCascadeXml(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const cascade = doc.querySelector('cascade');
  if (!cascade) {
    throw new Error('Invalid OpenCV Haar Cascade XML format');
  }

  const winWidth = Number(cascade.querySelector(':scope > width')?.textContent?.trim() || 24);
  const winHeight = Number(cascade.querySelector(':scope > height')?.textContent?.trim() || 24);

  const featureNodes = cascade.querySelectorAll(':scope > features > _');
  const features = [];
  featureNodes.forEach((fNode) => {
    const rects = [];
    fNode.querySelectorAll(':scope > rects > _').forEach((rNode) => {
      const parts = rNode.textContent.trim().split(/\s+/).map(Number);
      if (parts.length >= 5) {
        rects.push({ x: parts[0], y: parts[1], w: parts[2], h: parts[3], weight: parts[4] });
      }
    });
    features.push({ rects });
  });

  const stageNodes = cascade.querySelectorAll(':scope > stages > _');
  const stages = [];
  stageNodes.forEach((sNode) => {
    const stageThreshold = Number(sNode.querySelector(':scope > stageThreshold')?.textContent?.trim() || 0);
    const weakClassifiers = [];
    sNode.querySelectorAll(':scope > weakClassifiers > _').forEach((wNode) => {
      const internal = wNode.querySelector(':scope > internalNodes')?.textContent?.trim().split(/\s+/).map(Number) || [];
      const leaves = wNode.querySelector(':scope > leafValues')?.textContent?.trim().split(/\s+/).map(Number) || [];
      if (internal.length >= 4 && leaves.length >= 2) {
        weakClassifiers.push({
          featureIdx: internal[2],
          threshold: internal[3],
          leftVal: leaves[0],
          rightVal: leaves[1],
        });
      }
    });
    stages.push({ stageThreshold, weakClassifiers });
  });

  return { winWidth, winHeight, features, stages };
}

/**
 * Convert RGBA ImageData to Grayscale and apply Histogram Equalization (cv2.equalizeHist equivalent).
 */
function toEqualizedGrayscale(rgba, width, height) {
  const n = width * height;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const luma = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
    gray[i] = luma;
    hist[luma] += 1;
  }

  // Build normalized CDF lookup table
  let cdfMin = 0;
  for (let i = 0; i < 256; i++) {
    if (hist[i] > 0) {
      cdfMin = hist[i];
      break;
    }
  }

  const lut = new Uint8Array(256);
  const denom = Math.max(1, n - cdfMin);
  let cdf = 0;
  for (let i = 0; i < 256; i++) {
    cdf += hist[i];
    lut[i] = cdf <= cdfMin ? 0 : Math.min(255, Math.round(((cdf - cdfMin) / denom) * 255));
  }

  for (let i = 0; i < n; i++) {
    gray[i] = lut[gray[i]];
  }
  return gray;
}

/**
 * Compute Integral Image (sum & squared sum) with 1px zero-padded top/left border.
 */
function buildIntegralImages(gray, width, height) {
  const stride = width + 1;
  const size = stride * (height + 1);
  const sum = new Uint32Array(size);
  const sqsum = new Float64Array(size);

  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    let rowSqSum = 0;
    const srcRow = (y - 1) * width;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 1; x <= width; x++) {
      const v = gray[srcRow + x - 1];
      rowSum += v;
      rowSqSum += v * v;
      sum[dstRow + x] = sum[prevRow + x] + rowSum;
      sqsum[dstRow + x] = sqsum[prevRow + x] + rowSqSum;
    }
  }
  return { sum, sqsum, stride };
}

function rectSum(table, stride, x, y, w, h) {
  const x1 = x;
  const y1 = y;
  const x2 = x + w;
  const y2 = y + h;
  return table[y2 * stride + x2] - table[y1 * stride + x2] - table[y2 * stride + x1] + table[y1 * stride + x1];
}

/**
 * Merge overlapping candidate rectangles (simple IoU clustering similar to OpenCV groupRectangles).
 */
function clusterDetections(rects, minNeighbors = 2) {
  if (rects.length === 0) return [];
  const used = new Array(rects.length).fill(false);
  const clusters = [];

  for (let i = 0; i < rects.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const group = [rects[i]];

    for (let j = i + 1; j < rects.length; j++) {
      if (used[j]) continue;
      const a = rects[i];
      const b = rects[j];
      const ix = Math.max(a.x, b.x);
      const iy = Math.max(a.y, b.y);
      const ax2 = Math.min(a.x + a.width, b.x + b.width);
      const ay2 = Math.min(a.y + a.height, b.y + b.height);
      const inter = Math.max(0, ax2 - ix) * Math.max(0, ay2 - iy);
      const union = a.width * a.height + b.width * b.height - inter;
      if (union > 0 && inter / union >= 0.3) {
        used[j] = true;
        group.push(b);
      }
    }

    if (group.length >= minNeighbors) {
      const avg = group.reduce(
        (acc, r) => ({
          x: acc.x + r.x,
          y: acc.y + r.y,
          width: acc.width + r.width,
          height: acc.height + r.height,
        }),
        { x: 0, y: 0, width: 0, height: 0 }
      );
      const n = group.length;
      clusters.push({
        x: Math.round(avg.x / n),
        y: Math.round(avg.y / n),
        width: Math.round(avg.width / n),
        height: Math.round(avg.height / n),
        neighbors: n,
      });
    }
  }

  clusters.sort((a, b) => b.neighbors * b.width - a.neighbors * a.width);
  return clusters;
}

export class HaarCascadeFaceDetector {
  constructor(cascadeUrl = DEFAULT_CASCADE_URL) {
    this.cascadeUrl = cascadeUrl;
    this.model = null;
    this.isLoading = false;
    this.loadPromise = null;
    this.workCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this.workCtx = this.workCanvas ? this.workCanvas.getContext('2d', { willReadFrequently: true }) : null;
    this.lastFaceBox = null;
    this.lastRunMs = 0;
  }

  async init() {
    if (this.model) return true;
    if (this.loadPromise) return this.loadPromise;

    this.isLoading = true;
    this.loadPromise = fetch(this.cascadeUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch cascade XML (${res.status})`);
        return res.text();
      })
      .then((xmlText) => {
        this.model = parseHaarCascadeXml(xmlText);
        this.isLoading = false;
        return true;
      })
      .catch((err) => {
        this.isLoading = false;
        console.warn('[HaarCascadeFaceDetector] Cascade load skipped:', err.message);
        return false;
      });

    return this.loadPromise;
  }

  /**
   * Run Viola-Jones Haar Cascade detection on a video/canvas source.
   * Downscales to 160px width, applies Grayscale + Histogram Equalization, and evaluates integral stages.
   */
  detectFace(sourceEl, targetWidth, targetHeight) {
    if (!this.model || !this.workCanvas || !this.workCtx || !targetWidth || !targetHeight) {
      return null;
    }

    const workW = 160;
    const workH = Math.max(90, Math.round((targetHeight / targetWidth) * workW));
    if (this.workCanvas.width !== workW || this.workCanvas.height !== workH) {
      this.workCanvas.width = workW;
      this.workCanvas.height = workH;
    }

    const t0 = performance.now();
    this.workCtx.drawImage(sourceEl, 0, 0, workW, workH);
    const imgData = this.workCtx.getImageData(0, 0, workW, workH);
    const grayEq = toEqualizedGrayscale(imgData.data, workW, workH);
    const { sum, sqsum, stride } = buildIntegralImages(grayEq, workW, workH);

    const { winWidth, winHeight, features, stages } = this.model;
    const candidates = [];
    const scaleFactor = 1.22;
    const minDim = Math.min(workW, workH);

    for (let scale = 1.4; winWidth * scale <= minDim * 0.92; scale *= scaleFactor) {
      const w = Math.round(winWidth * scale);
      const h = Math.round(winHeight * scale);
      const step = Math.max(2, Math.round(scale * 2.1));
      const invArea = 1 / (w * h);

      for (let y = 0; y <= workH - h; y += step) {
        for (let x = 0; x <= workW - w; x += step) {
          const sWin = rectSum(sum, stride, x, y, w, h) * invArea;
          const sqWin = rectSum(sqsum, stride, x, y, w, h) * invArea;
          const variance = sqWin - sWin * sWin;
          if (variance <= 10) continue; // Flat/empty patch fast reject
          const std = Math.sqrt(variance);

          let passed = true;
          for (let s = 0; s < stages.length; s++) {
            const stage = stages[s];
            let stageSum = 0;
            const wcs = stage.weakClassifiers;
            for (let k = 0; k < wcs.length; k++) {
              const wc = wcs[k];
              const feat = features[wc.featureIdx];
              let featSum = 0;
              const rects = feat.rects;
              for (let r = 0; r < rects.length; r++) {
                const rc = rects[r];
                const rx = x + Math.round(rc.x * scale);
                const ry = y + Math.round(rc.y * scale);
                const rw = Math.max(1, Math.round(rc.w * scale));
                const rh = Math.max(1, Math.round(rc.h * scale));
                featSum += rectSum(sum, stride, rx, ry, rw, rh) * rc.weight;
              }
              stageSum += (featSum * invArea) < wc.threshold * std ? wc.leftVal : wc.rightVal;
            }
            if (stageSum < stage.stageThreshold) {
              passed = false;
              break;
            }
          }

          if (passed) {
            candidates.push({ x, y, width: w, height: h });
          }
        }
      }
    }

    const clustered = clusterDetections(candidates, 2);
    this.lastRunMs = Number((performance.now() - t0).toFixed(1));

    if (clustered.length === 0) {
      this.lastFaceBox = null;
      return null;
    }

    const best = clustered[0];
    const scaleX = targetWidth / workW;
    const scaleY = targetHeight / workH;

    const faceBox = {
      x: Math.round(best.x * scaleX),
      y: Math.round(best.y * scaleY),
      width: Math.round(best.width * scaleX),
      height: Math.round(best.height * scaleY),
      source: 'haar-cascade-xml',
    };

    // Hierarchical ROI: upper half of detected face box is the Eye Search Region
    const upperEyeSearchRoi = {
      x: faceBox.x + Math.round(faceBox.width * 0.12),
      y: faceBox.y + Math.round(faceBox.height * 0.16),
      width: Math.round(faceBox.width * 0.76),
      height: Math.round(faceBox.height * 0.36),
    };

    this.lastFaceBox = { faceBox, upperEyeSearchRoi, computeMs: this.lastRunMs };
    return this.lastFaceBox;
  }
}

export const haarFaceDetector = new HaarCascadeFaceDetector();
