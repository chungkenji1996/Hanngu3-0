export interface CharacterStrokeData {
  strokes: string[];
  medians: number[][][];
}

const charDataCache = new Map<string, CharacterStrokeData>();

export async function fetchHanziStrokeData(ch: string): Promise<CharacterStrokeData> {
  if (charDataCache.has(ch)) {
    return charDataCache.get(ch)!;
  }
  const encoded = encodeURIComponent(ch);
  const endpoints = [
    `/api/hanzi-data/${encoded}`,
    `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encoded}.json`,
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = (await res.json()) as CharacterStrokeData;
      if (data && Array.isArray(data.strokes) && Array.isArray(data.medians)) {
        charDataCache.set(ch, data);
        return data;
      }
    } catch {
      // try fallback endpoint
    }
  }
  throw new Error(`Chưa có dữ liệu nét viết cho "${ch}"`);
}

export const TRACE_PAD_RATIO = 0.07;

export interface NormPoint {
  x: number;
  y: number;
}

/**
 * Converts HanziWriter's raw 1024x1024 median coordinate ([x, y] with baseline at 900, Y-up)
 * into normalized canvas coordinates [0..1] matching `<g transform="translate(0, 900) scale(1, -1)">`
 * inside a padded 1024x1024 viewBox.
 */
export function hanziMedianPointToNorm(
  pt: number[],
  padRatio = TRACE_PAD_RATIO
): NormPoint {
  const rawX = Number(pt[0] ?? 512);
  const rawY = Number(pt[1] ?? 450);
  const svgX = rawX;
  const svgY = 900 - rawY;
  const inner = 1 - 2 * padRatio;
  return {
    x: padRatio + (svgX / 1024) * inner,
    y: padRatio + (svgY / 1024) * inner,
  };
}

/**
 * Converts normalized canvas coordinate [0..1] back to HanziWriter SVG space (0..1024, Y-down before flip)
 * or raw HanziWriter coordinate space if needed.
 */
export function buildMedianSvgPolylinePoints(
  median: number[][]
): string {
  if (!Array.isArray(median) || median.length === 0) return "";
  return median.map((pt) => `${pt[0]},${pt[1]}`).join(" ");
}

function pointDistance(a: NormPoint, b: NormPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Resamples a polyline to `count` evenly spaced points along arc length.
 */
export function resampleNormPoints(
  points: NormPoint[],
  count = 24
): NormPoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array.from({ length: count }, () => points[0]);

  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    const d = pointDistance(points[i - 1], points[i]);
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen < 1e-6) {
    return Array.from({ length: count }, () => points[0]);
  }

  const out: NormPoint[] = [points[0]];
  const step = totalLen / (count - 1);
  let accum = 0;
  let segIdx = 0;

  for (let k = 1; k < count - 1; k++) {
    const target = k * step;
    while (segIdx < segLens.length - 1 && accum + segLens[segIdx] < target) {
      accum += segLens[segIdx];
      segIdx++;
    }
    const segLen = segLens[segIdx] || 1e-6;
    const t = Math.min(1, Math.max(0, (target - accum) / segLen));
    const p0 = points[segIdx];
    const p1 = points[segIdx + 1] || p0;
    out.push({
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
    });
  }
  out.push(points[points.length - 1]);
  return out;
}

export interface StrokeMatchEvaluation {
  matched: boolean;
  score: number; // 0..100
  reason?: "too-short" | "wrong-direction" | "off-path";
}

/**
 * Evaluates a user's drawn stroke against a target character stroke median (in normalized 0..1 coords).
 * Forgiving enough for finger/touch input while still enforcing correct stroke order & direction.
 */
export function evaluateTracedStroke(
  userPoints: NormPoint[],
  targetMedianRaw: number[][]
): StrokeMatchEvaluation {
  if (userPoints.length < 2 || !targetMedianRaw || targetMedianRaw.length === 0) {
    return { matched: false, score: 0, reason: "too-short" };
  }

  const targetNorm = targetMedianRaw.map((p) => hanziMedianPointToNorm(p));
  const resampledUser = resampleNormPoints(userPoints, 20);
  const resampledTarget = resampleNormPoints(targetNorm, 20);

  // Measure path length to ignore accidental taps
  let userLen = 0;
  for (let i = 1; i < userPoints.length; i++) {
    userLen += pointDistance(userPoints[i - 1], userPoints[i]);
  }
  let targetLen = 0;
  for (let i = 1; i < targetNorm.length; i++) {
    targetLen += pointDistance(targetNorm[i - 1], targetNorm[i]);
  }

  // Short dot strokes (点) are valid even with small drag length
  const isDotStroke = targetLen < 0.14;
  if (!isDotStroke && userLen < Math.max(0.035, targetLen * 0.3)) {
    return { matched: false, score: 15, reason: "too-short" };
  }

  // Symmetric average nearest-point distance between user stroke & target median
  const avgDistUserToTarget =
    resampledUser.reduce((sum, up) => {
      let minD = Infinity;
      for (const tp of resampledTarget) {
        const d = pointDistance(up, tp);
        if (d < minD) minD = d;
      }
      return sum + minD;
    }, 0) / resampledUser.length;

  const avgDistTargetToUser =
    resampledTarget.reduce((sum, tp) => {
      let minD = Infinity;
      for (const up of resampledUser) {
        const d = pointDistance(up, tp);
        if (d < minD) minD = d;
      }
      return sum + minD;
    }, 0) / resampledTarget.length;

  const symDist = (avgDistUserToTarget + avgDistTargetToUser) / 2;

  // Direction check (for non-dot strokes with meaningful net displacement)
  const uStart = resampledUser[0];
  const uEnd = resampledUser[resampledUser.length - 1];
  const tStart = resampledTarget[0];
  const tEnd = resampledTarget[resampledTarget.length - 1];

  const uDx = uEnd.x - uStart.x;
  const uDy = uEnd.y - uStart.y;
  const tDx = tEnd.x - tStart.x;
  const tDy = tEnd.y - tStart.y;
  const uSpan = Math.hypot(uDx, uDy);
  const tSpan = Math.hypot(tDx, tDy);

  let dirAlignment = 1;
  if (!isDotStroke && uSpan > 0.05 && tSpan > 0.08) {
    dirAlignment = (uDx * tDx + uDy * tDy) / (uSpan * tSpan);
  }

  // Start point proximity check
  const startDist = pointDistance(uStart, tStart);

  if (dirAlignment < 0.15 && !isDotStroke && tSpan > 0.12) {
    return { matched: false, score: 25, reason: "wrong-direction" };
  }

  const maxAllowedDist = isDotStroke ? 0.17 : 0.155;
  const maxStartDist = isDotStroke ? 0.22 : 0.24;

  if (symDist > maxAllowedDist || startDist > maxStartDist) {
    const rawScore = Math.max(10, Math.round((1 - symDist / 0.28) * 100));
    return { matched: false, score: rawScore, reason: "off-path" };
  }

  const distQuality = Math.max(0, 1 - symDist / maxAllowedDist);
  const dirQuality = isDotStroke ? 1 : Math.max(0.4, (dirAlignment + 1) / 2);
  const score = Math.min(100, Math.max(68, Math.round((distQuality * 0.72 + dirQuality * 0.28) * 100)));
  return { matched: true, score };
}

/**
 * Evaluates freehand tracing coverage across ALL medians of a character.
 */
export function evaluateFreeTraceCoverage(
  userStrokes: NormPoint[][],
  allMediansRaw: number[][][]
): { score: number; coveredStrokes: number; totalStrokes: number } {
  const allUserPoints = userStrokes.flat();
  const totalStrokes = allMediansRaw.length;
  if (allUserPoints.length === 0 || totalStrokes === 0) {
    return { score: 0, coveredStrokes: 0, totalStrokes };
  }

  let coveredStrokes = 0;
  let totalProximityScore = 0;

  for (const medianRaw of allMediansRaw) {
    const targetNorm = resampleNormPoints(
      medianRaw.map((p) => hanziMedianPointToNorm(p)),
      12
    );
    if (targetNorm.length === 0) continue;

    let closeSamples = 0;
    let avgDist = 0;
    for (const tp of targetNorm) {
      let minD = Infinity;
      for (const up of allUserPoints) {
        const d = pointDistance(tp, up);
        if (d < minD) minD = d;
      }
      avgDist += minD;
      if (minD <= 0.13) {
        closeSamples += 1;
      }
    }
    avgDist /= targetNorm.length;
    const strokeCoverage = closeSamples / targetNorm.length;
    if (strokeCoverage >= 0.55) {
      coveredStrokes += 1;
    }
    totalProximityScore += Math.max(0, Math.min(1, 1 - avgDist / 0.18));
  }

  const coverageRatio = coveredStrokes / totalStrokes;
  const proximityRatio = totalProximityScore / totalStrokes;
  const score = Math.min(100, Math.round((coverageRatio * 0.6 + proximityRatio * 0.4) * 100));
  return { score, coveredStrokes, totalStrokes };
}
