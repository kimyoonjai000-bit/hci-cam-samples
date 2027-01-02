// Composition judgement shared by sample A and sample B.
// Pure functions only (no camera, no DOM) so the logic can be checked on its own.

// MediaPipe face landmark indices: top of forehead and bottom of chin.
export const FOREHEAD = 10;
export const CHIN = 152;

// Turn face landmarks (0..1 of the raw video frame) into numbers measured on the
// frame the user actually sees. The video is shown with "cover" cropping inside a
// box of cw x ch pixels, so the cropped-off edges have to be accounted for.
//   x, y : centre of the face (0..1 of the visible box, 0 = left / top)
//   h    : face height divided by the height of the visible box
export function measureFace(landmarks, vw, vh, cw, ch) {
  const s = Math.max(cw / vw, ch / vh);
  const dx = (cw - vw * s) / 2;
  const dy = (ch - vh * s) / 2;
  const top = landmarks[FOREHEAD];
  const bot = landmarks[CHIN];
  const tx = top.x * vw * s + dx, ty = top.y * vh * s + dy;
  const bx = bot.x * vw * s + dx, by = bot.y * vh * s + dy;
  return {
    x: (tx + bx) / 2 / cw,
    y: (ty + by) / 2 / ch,
    h: Math.hypot(bx - tx, by - ty) / ch,
  };
}

// How much the face is seen from above or below, in degrees, read from the head-pose
// matrix that the face finder gives (4x4, column-major). Same formula that was proven
// on real phones before.
//   positive : the camera is higher than the face and looks down on it
//   negative : the camera is lower than the face and looks up at it
export function pitchFromMatrix(data) {
  const r = (row, col) => data[col * 4 + row];
  return Math.atan2(r(2, 1), r(2, 2)) * 180 / Math.PI;
}

// How much the face is turned to the side, in degrees, from the same matrix.
//   positive : the face points toward the right side of the picture
//   negative : the face points toward the left side of the picture
export function yawFromMatrix(data) {
  const r = (row, col) => data[col * 4 + row];
  return Math.asin(Math.max(-1, Math.min(1, -r(2, 0)))) * 180 / Math.PI;
}

// Soften frame-to-frame jitter. a = weight of the newest measurement.
export function smooth(prev, next, a = 0.5) {
  if (!prev) return next;
  const out = {
    x: prev.x + (next.x - prev.x) * a,
    y: prev.y + (next.y - prev.y) * a,
    h: prev.h + (next.h - prev.h) * a,
  };
  for (const k of ["pitch", "yaw"]) {
    if (next[k] !== undefined) out[k] = prev[k] === undefined ? next[k] : prev[k] + (next[k] - prev[k]) * a;
  }
  return out;
}

// target = { x, y, h, tolX, tolY, tolH, hold, pitch?, tolP?, yaw?, tolW? }
//   x, y, h          : where the face centre should be and how tall the face should look
//   tolX, tolY, tolH : allowed error for each
//   pitch, tolP      : (optional) the angle to shoot from, in degrees, and its allowed error.
//                      Leave them out and the angle is not judged at all.
//   yaw, tolW        : (optional) how far the face should be turned to the side, in degrees
//                      (+ = toward the right of the picture), and its allowed error.
//   hold             : once a condition is met it stays met inside tol * hold
//                      (so a shaking hand does not flip it on and off)
//
// The returned function takes one measurement (or null when no face is seen) and
// answers which conditions are met and ONE hint to give next:
//   camLeft / camRight / camUp / camDown : move the CAMERA that way, as seen from behind it
//   closer / farther                     : move the camera toward / away from the face
//   camHigher / camLower                 : shoot from higher up / from lower down (angle)
//   faceRight / faceLeft                 : the face should point more to the right / left of the picture
//   ok                                   : everything is met
//   noface                               : no face in view
export function createJudge(target) {
  const useAngle = target.pitch !== undefined;
  const useTurn = target.yaw !== undefined;
  const st = { okX: false, okY: false, okH: false, okP: !useAngle, okW: !useTurn, hint: "noface" };
  return function judge(m) {
    if (!m) {
      st.okX = st.okY = st.okH = false;
      st.okP = !useAngle;
      st.okW = !useTurn;
      st.hint = "noface";
      return { okX: false, okY: false, okH: false, okP: st.okP, okW: st.okW, all: false, hint: "noface" };
    }
    const ex = m.x - target.x;
    const ey = m.y - target.y;
    const eh = m.h - target.h;
    st.okX = Math.abs(ex) <= target.tolX * (st.okX ? target.hold : 1);
    st.okY = Math.abs(ey) <= target.tolY * (st.okY ? target.hold : 1);
    st.okH = Math.abs(eh) <= target.tolH * (st.okH ? target.hold : 1);
    const ep = useAngle ? m.pitch - target.pitch : 0;
    if (useAngle) st.okP = Math.abs(ep) <= target.tolP * (st.okP ? target.hold : 1);
    const ew = useTurn ? m.yaw - target.yaw : 0;
    if (useTurn) st.okW = Math.abs(ew) <= target.tolW * (st.okW ? target.hold : 1);

    // How far off each unmet condition is, in units of its own tolerance.
    const off = {};
    // Face left of the target -> the camera has to move to its own left to centre it.
    if (!st.okX) off[ex < 0 ? "camLeft" : "camRight"] = Math.abs(ex) / target.tolX;
    // Face above the target -> the camera has to move up.
    if (!st.okY) off[ey < 0 ? "camUp" : "camDown"] = Math.abs(ey) / target.tolY;
    // Face looks too small -> the camera has to come closer.
    if (!st.okH) off[eh < 0 ? "closer" : "farther"] = Math.abs(eh) / target.tolH;
    // Face seen from too low an angle -> the camera has to go higher (and look down more).
    if (!st.okP) off[ep < 0 ? "camHigher" : "camLower"] = Math.abs(ep) / target.tolP;
    if (!st.okW) off[ew < 0 ? "faceRight" : "faceLeft"] = Math.abs(ew) / target.tolW;

    const keys = Object.keys(off);
    if (keys.length === 0) st.hint = "ok";
    // Keep giving the same hint until it is fixed, then pick the worst remaining one.
    else if (!(st.hint in off)) st.hint = keys.sort((a, b) => off[b] - off[a])[0];

    const all = st.okX && st.okY && st.okH && st.okP && st.okW;
    return { okX: st.okX, okY: st.okY, okH: st.okH, okP: st.okP, okW: st.okW, all, hint: st.hint };
  };
}

// =====================================================================================
// Matching a face against the facial features of an example photo (sample A).
// Instead of separate angle numbers, the eyes / nose / mouth / outline points themselves
// are compared, so "same angle" simply means "the features sit in the same places".
// =====================================================================================

// Where one landmark (0..1 of the raw video frame) lands on the picture the user sees
// (0..1 of the visible box, "cover" cropping accounted for).
export function mapPoint(p, vw, vh, cw, ch) {
  const s = Math.max(cw / vw, ch / vh);
  return [(p.x * vw * s + (cw - vw * s) / 2) / cw, (p.y * vh * s + (ch - vh * s) / 2) / ch];
}

// Describe a set of key points ([[x, y], ...], 0..1 of a picture that is `aspect` wide per 1 tall):
//   cx, cy : centre of the points
//   s      : size (distance between the first two points: forehead top and chin)
//   shape  : the points with position and size taken out, so only the "pose" is left
export function describe(points, aspect = 0.75) {
  const P = points.map(([x, y]) => [x * aspect, y]);       // same unit (picture heights) both ways
  let mx = 0, my = 0;
  for (const [x, y] of P) { mx += x; my += y; }
  mx /= P.length; my /= P.length;
  const s = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]);
  return { cx: mx / aspect, cy: my, s, shape: P.map(([x, y]) => [(x - mx) / s, (y - my) / s]) };
}

// Soften frame-to-frame jitter of a list of points.
export function smoothPoints(prev, next, a = 0.5) {
  if (!prev || prev.length !== next.length) return next;
  return next.map(([x, y], i) => [prev[i][0] + (x - prev[i][0]) * a, prev[i][1] + (y - prev[i][1]) * a]);
}

// tol = { tolX, tolY, tolSize, tolShape, hold }
//   tolX, tolY : allowed error of the face centre (parts of the picture width / height)
//   tolSize    : allowed error of the face size (0.15 = 15% bigger or smaller)
//   tolShape   : allowed average distance between matching feature points once position and
//                size are taken out, in face heights. This is what catches a different angle
//                (about 0.0026 per degree of turning, measured on the example photos).
// Give the returned function the key points of the face seen now (or null).
export function createShapeJudge(targetPoints, tol, aspect = 0.75) {
  const t = describe(targetPoints, aspect);
  const st = { okX: false, okY: false, okH: false, okP: false };
  return function judge(points) {
    if (!points) {
      st.okX = st.okY = st.okH = st.okP = false;
      return { okX: false, okY: false, okH: false, okP: false, all: false, noface: true };
    }
    const m = describe(points, aspect);
    let d = 0;
    for (let i = 0; i < m.shape.length; i++) d += Math.hypot(m.shape[i][0] - t.shape[i][0], m.shape[i][1] - t.shape[i][1]);
    d /= m.shape.length;
    const k = (ok) => (ok ? tol.hold : 1);
    st.okX = Math.abs(m.cx - t.cx) <= tol.tolX * k(st.okX);
    st.okY = Math.abs(m.cy - t.cy) <= tol.tolY * k(st.okY);
    st.okH = Math.abs(m.s / t.s - 1) <= tol.tolSize * k(st.okH);
    st.okP = d <= tol.tolShape * k(st.okP);
    return { okX: st.okX, okY: st.okY, okH: st.okH, okP: st.okP, all: st.okX && st.okY && st.okH && st.okP, noface: false, shapeError: d };
  };
}

// =====================================================================================
// Strict match (sample A, v14): position + size of the features, and the head's real 3D
// direction. The direction of the photo's head and of the face in the camera are measured by
// the same face finder and compared directly, so it does not depend on whose face it is.
// =====================================================================================

// 4x4 column-major pose matrix -> the three axis directions of the head (9 numbers, unit length).
export function headAxes(data) {
  const out = [];
  for (let c = 0; c < 3; c++) {
    const v = [data[c * 4], data[c * 4 + 1], data[c * 4 + 2]], n = Math.hypot(...v) || 1;
    out.push(v[0] / n, v[1] / n, v[2] / n);
  }
  return out;
}
export function smoothAxes(prev, next, a = 0.5) {
  if (!prev) return next;
  const m = next.map((v, i) => prev[i] + (v - prev[i]) * a);
  return headAxes([m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0]);
}
// Angle in degrees between two head directions (up/down, left/right and tilt together).
export function angleBetween(a, b) {
  let t = 0;
  for (let i = 0; i < 9; i++) t += a[i] * b[i];
  return Math.acos(Math.max(-1, Math.min(1, (t - 1) / 2))) * 180 / Math.PI;
}
// How the head direction `a` differs from `b`, split in two, in degrees:
//   pitch : seen from higher up (+) or from lower down (-) than in b. Moving the PHONE up or
//           down changes this.
//   turn  : how much the head is turned sideways or tilted compared with b (never negative).
//           The PERSON in the picture changes this.
// Together they make the whole angle: angleBetween(a, b) = hypot(pitch, turn).
export function angleParts(a, b) {
  const R = (i, j) => a[i] * b[j] + a[3 + i] * b[3 + j] + a[6 + i] * b[6 + j];   // a times b turned back
  const t = Math.acos(Math.max(-1, Math.min(1, (R(0, 0) + R(1, 1) + R(2, 2) - 1) / 2)));
  const k = (t < 1e-4 ? 0.5 : t / (2 * Math.sin(t))) * 180 / Math.PI;
  const vx = (R(2, 1) - R(1, 2)) * k, vy = (R(0, 2) - R(2, 0)) * k, vz = (R(1, 0) - R(0, 1)) * k;
  return { pitch: vx, turn: Math.hypot(vy, vz) };
}
// How much a head direction is seen from above (+) or below (-), in degrees (same as pitchFromMatrix).
export const pitchOfAxes = (a) => Math.atan2(a[5], a[8]) * 180 / Math.PI;

// tol = { tolX, tolY, tolSize, tolAngle, hold }  (tolAngle in degrees)
// The answer also says HOW FAR off each thing is:
//   off = { x, y, h, p }  error divided by its allowed error (1 = just at the limit)
//   pitch, turn           the angle split in two, see angleParts
export function createPoseJudge(targetPoints, targetAxes, tol, aspect = 0.75) {
  const t = describe(targetPoints, aspect);
  const st = { okX: false, okY: false, okH: false, okP: false };
  return function judge(points, axes) {
    if (!points || !axes) {
      st.okX = st.okY = st.okH = st.okP = false;
      return { ...st, all: false };
    }
    const m = describe(points, aspect), angle = angleBetween(axes, targetAxes);
    const k = (ok) => (ok ? tol.hold : 1);
    const ex = Math.abs(m.cx - t.cx), ey = Math.abs(m.cy - t.cy), eh = Math.abs(m.s / t.s - 1);
    st.okX = ex <= tol.tolX * k(st.okX);
    st.okY = ey <= tol.tolY * k(st.okY);
    st.okH = eh <= tol.tolSize * k(st.okH);
    st.okP = angle <= tol.tolAngle * k(st.okP);
    return { ...st, all: st.okX && st.okY && st.okH && st.okP, angle, ...angleParts(axes, targetAxes),
      off: { x: ex / tol.tolX, y: ey / tol.tolY, h: eh / tol.tolSize, p: angle / tol.tolAngle } };
  };
}
