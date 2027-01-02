// Full-body frames (sample A): find the body, trace its silhouette, compare joints.
// Runs inside the phone only, like the face part. The addresses below are downloads.
import { PoseLandmarker, FilesetResolver }
  from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { mapPoint } from "./judge.js";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export async function createBodyFinder(runningMode = "VIDEO") {
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
    runningMode, numPoses: 1,
    outputSegmentationMasks: runningMode === "IMAGE",   // the silhouette is only needed for photos
  });
}

// Joints used for judging: nose, shoulders, hips, knees, ankles. Arms are left out on purpose:
// what the arms do is up to the person being photographed, not to where the phone is.
export const JOINTS = [0, 11, 12, 23, 24, 25, 26, 27, 28];
// Lines for the thin "where the body is now" marker.
export const BONES = [[11, 12], [23, 24], [11, 23], [12, 24], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];

// Is the whole body (down to the ankles) really in the picture?
export function isFullBody(lm) {
  return !!lm && [11, 12, 23, 24, 25, 26, 27, 28].every((k) =>
    lm[k].visibility > 0.5 && lm[k].x > 0 && lm[k].x < 1 && lm[k].y > 0 && lm[k].y < 1);
}

// Outline of the person in a segmentation mask -> [[x, y], ...] as 0..1 of the 3:4 picture.
export function traceSilhouette(mask, w, h) {
  const GW = 108, GH = Math.round(GW * h / w), g = new Uint8Array((GW + 2) * (GH + 2)), W = GW + 2;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const px = Math.min(w - 1, Math.floor((x + 0.5) * w / GW)), py = Math.min(h - 1, Math.floor((y + 0.5) * h / GH));
    if (mask[py * w + px] > 0.5) g[(y + 1) * W + x + 1] = 1;
  }
  // keep the biggest connected blob
  const label = new Int32Array(g.length); let best = 0, bestN = 0, n = 0;
  for (let i = 0; i < g.length; i++) if (g[i] && !label[i]) {
    n++; let count = 0; const stack = [i]; label[i] = n;
    while (stack.length) { const q = stack.pop(); count++; for (const d of [1, -1, W, -W]) if (g[q + d] && !label[q + d]) { label[q + d] = n; stack.push(q + d); } }
    if (count > bestN) { bestN = count; best = n; }
  }
  if (!best) return null;
  const on = (i) => label[i] === best;
  // walk around the blob (Moore neighbours, clockwise)
  const N = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  const start = label.indexOf(best); let cur = start, dir = 6; const path = [];
  for (let step = 0; step < 8000; step++) {
    path.push(cur); let moved = false;
    for (let k = 1; k <= 8; k++) { const d = (dir + k) % 8; if (on(cur + N[d])) { cur += N[d]; dir = (d + 4) % 8; moved = true; break; } }
    if (!moved || (cur === start && step > 2)) break;
  }
  const L = path.length, R = 2, out = [];
  for (let i = 0; i < L; i += 2) {                       // soften the stair steps, keep every 2nd point
    let sx = 0, sy = 0;
    for (let k = -R; k <= R; k++) { const q = path[(i + k + L) % L]; sx += q % W - 0.5; sy += Math.floor(q / W) - 0.5; }
    out.push(mapPoint({ x: sx / (2 * R + 1) / GW, y: sy / (2 * R + 1) / GH }, w, h, 3, 4).map((v) => +v.toFixed(4)));
  }
  return out;
}

// Position / size / posture of a set of joints. size = how spread out they are.
function describeBody(P, aspect = 0.75) {
  const q = P.map(([x, y]) => [x * aspect, y]);
  const mx = q.reduce((a, p) => a + p[0], 0) / q.length, my = q.reduce((a, p) => a + p[1], 0) / q.length;
  const s = Math.sqrt(q.reduce((a, p) => a + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / q.length);
  return { cx: mx / aspect, cy: my, s, shape: q.map(([x, y]) => [(x - mx) / s, (y - my) / s]) };
}
// tol = { tolX, tolY, tolSize, tolShape, hold }
//   tolShape : average distance between matching joints once position and size are taken out.
//              Standing / sitting and shooting from high / low all change it.
export function createBodyJudge(targetJoints, tol) {
  const t = describeBody(targetJoints);
  const st = { okX: false, okY: false, okH: false, okP: false };
  return function judge(P) {
    if (!P) { st.okX = st.okY = st.okH = st.okP = false; return { ...st, all: false }; }
    const m = describeBody(P), k = (ok) => (ok ? tol.hold : 1);
    const shape = m.shape.reduce((a, p, i) => a + Math.hypot(p[0] - t.shape[i][0], p[1] - t.shape[i][1]), 0) / P.length;
    const ex = Math.abs(m.cx - t.cx), ey = Math.abs(m.cy - t.cy), eh = Math.abs(m.s / t.s - 1);
    st.okX = ex <= tol.tolX * k(st.okX);
    st.okY = ey <= tol.tolY * k(st.okY);
    st.okH = eh <= tol.tolSize * k(st.okH);
    st.okP = shape <= tol.tolShape * k(st.okP);
    // off: each error divided by its allowed error (1 = just at the limit)
    return { ...st, all: st.okX && st.okY && st.okH && st.okP, shape,
      off: { x: ex / tol.tolX, y: ey / tol.tolY, h: eh / tol.tolSize, p: shape / tol.tolShape } };
  };
}

// One photo (canvas or image) -> body frame data, or null when no whole body is in it.
export function bodyFrameFrom(res, w, h) {
  const lm = res.landmarks && res.landmarks[0];
  if (!isFullBody(lm)) return null;
  const m = res.segmentationMasks && res.segmentationMasks[0];
  const outline = m ? traceSilhouette(m.getAsFloat32Array(), m.width, m.height) : null;
  if (!outline) return null;
  return { joints: JOINTS.map((k) => mapPoint(lm[k], w, h, 3, 4).map((v) => +v.toFixed(4))), outline };
}

// Upper-body part of a photo that is framed by the face: silhouette + the two shoulders.
// Returns null when the shoulders are not in the picture.
export function upperFrameFrom(res, w, h) {
  const lm = res.landmarks && res.landmarks[0];
  if (!lm || ![11, 12].every((k) => lm[k].visibility > 0.5)) return null;
  const m = res.segmentationMasks && res.segmentationMasks[0];
  const outline = m ? traceSilhouette(m.getAsFloat32Array(), m.width, m.height) : null;
  if (!outline) return null;
  return { shoulders: [11, 12].map((k) => mapPoint(lm[k], w, h, 3, 4).map((v) => +v.toFixed(4))), outline };
}

// Are both shoulders where the photo has them? The biggest of the two distances counts, so a
// turned or leaning body is caught too. Distances are in picture heights.
// judge.off says how far off they were at the last call: distance divided by the allowed
// distance (1 = just at the limit; 0 when no shoulders were seen).
export function createShoulderJudge(target, tol, hold, aspect = 0.75) {
  let ok = false;
  function judge(now) {
    judge.off = 0;
    if (!now) return (ok = false);
    const d = Math.max(...target.map(([x, y], i) => Math.hypot((now[i][0] - x) * aspect, now[i][1] - y)));
    judge.off = d / tol;
    return (ok = d <= tol * (ok ? hold : 1));
  }
  judge.off = 0;
  return judge;
}
