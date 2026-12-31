// A simple drawn head of a woman with long hair (hair, eyebrows, eyes, nose, mouth) that really turns:
// the features sit on a ball, the ball is rotated to the wanted angle, and the result
// is drawn flat. So the same head looks clearly different from above, level, or below.
// Used for the target frame, so the frame itself tells the user WHICH ANGLE to shoot from.
//   pitch (degrees) > 0 : the camera is above the face, looking down
//                         (lots of hair, eyes / nose / mouth slide down toward the chin)
//   pitch = 0           : the camera is level with the face
//   pitch < 0           : the camera is below the face, looking up
//                         (little hair, features slide up, a lot of chin)
//   yaw (degrees)       : the face turned to the side (+ = toward the right of the picture)
const RX = 0.37, RY = 0.5;          // half-width / half-height of the head, as parts of its height
const RAD = Math.PI / 180;

const unit = (x, y, z, r = 1) => { const n = Math.hypot(x, y, z); return [x / n * r, y / n * r, z / n * r]; };

// Returns a function that places a point of the ball (x right, y down, z toward the camera)
// on the canvas, after turning the head.
function projector(cx, cy, h, pitchDeg, yawDeg) {
  const cp = Math.cos(pitchDeg * RAD), sp = Math.sin(pitchDeg * RAD);
  const cw = Math.cos(yawDeg * RAD), sw = Math.sin(yawDeg * RAD);
  return ([x, y, z]) => {
    const x1 = x * cw + z * sw, z1 = -x * sw + z * cw;          // turn left / right
    const y2 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;        // seen from above / below
    return { x: cx + x1 * RX * h, y: cy + y2 * RY * h, z: z2 };  // z > 0 : facing the camera
  };
}

// Height of the hairline around the head: high on the forehead, down to the ears at the
// sides, down to the neck at the back. a = angle around the head (0 = front).
const PART = -0.38;                                            // where the hair is parted (a little to one side)
function hairDir(a, k = 1) {
  // highest at the parting, sweeping down over the forehead to both sides
  const yLine = Math.min(0.45, -0.64 + 0.30 * Math.pow(Math.abs(a - PART), 1.2));
  const y = -1 + (yLine + 1) * k;                               // k = 0 top of the head .. 1 hairline
  const c = Math.sqrt(Math.max(0, 1 - y * y));
  const T = 1.045;                                              // hair sits a little outside the skin
  return [Math.sin(a) * c * T, y * T, Math.cos(a) * c * T];
}
const AROUND = 28, DOWN = 6;

function hairFill(ctx, P) {
  for (let i = 0; i < AROUND; i++) {
    const a0 = -Math.PI + (i / AROUND) * 2 * Math.PI, a1 = -Math.PI + ((i + 1) / AROUND) * 2 * Math.PI;
    for (let j = 0; j < DOWN; j++) {
      const q = [P(hairDir(a0, j / DOWN)), P(hairDir(a1, j / DOWN)), P(hairDir(a1, (j + 1) / DOWN)), P(hairDir(a0, (j + 1) / DOWN))];
      if ((q[0].z + q[1].z + q[2].z + q[3].z) / 4 < -0.03) continue;   // on the far side of the head
      ctx.beginPath();
      ctx.moveTo(q[0].x, q[0].y);
      for (let n = 1; n < 4; n++) ctx.lineTo(q[n].x, q[n].y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}
function hairLine(ctx, P) {
  let drawing = false;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const p = P(hairDir(-Math.PI + (i / 64) * 2 * Math.PI));
    if (p.z > 0.02) { if (drawing) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); drawing = true; }
    else drawing = false;
  }
  ctx.stroke();
}
function features(ctx, P, h) {
  for (const s of [-1, 1]) {
    const e = P(unit(s * 0.40, -0.10, 0.91));                   // eye
    if (e.z > 0.12) {
      const turn = Math.max(0.45, Math.min(1, e.z * 1.15));         // narrower when turned away
      ctx.beginPath(); ctx.ellipse(e.x, e.y, h * 0.043 * turn, h * 0.034 * Math.max(0.4, e.z), 0, 0, Math.PI * 2); ctx.fill();
    }
    const b0 = P(unit(s * 0.58, -0.31, 0.76)), b1 = P(unit(s * 0.24, -0.33, 0.92));   // eyebrow
    if (b0.z > 0.12 && b1.z > 0.12) { ctx.beginPath(); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b1.x, b1.y); ctx.stroke(); }
  }
  const n0 = P(unit(0, -0.08, 1)), n1 = P(unit(0, 0.24, 1, 1.16)), n2 = P(unit(-0.10, 0.28, 1));   // nose
  if (n0.z > 0.1) { ctx.beginPath(); ctx.moveTo(n0.x, n0.y); ctx.lineTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.stroke(); }
  let started = false;                                           // mouth
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const t = -1 + i / 4;
    const m = P(unit(0.25 * t, 0.52 + 0.06 * (1 - t * t), 0.85));
    if (m.z < 0.1) continue;
    if (started) ctx.lineTo(m.x, m.y); else ctx.moveTo(m.x, m.y);
    started = true;
  }
  ctx.stroke();
}
// Long hair hanging down past the chin on both sides (drawn flat, behind the head).
// From above it looks a little shorter, from below a little longer.
function longHairPath(ctx, cx, cy, h, pitchDeg, yawDeg, side, closed) {
  // When the face turns right, the back of the head (and its hair) swings to the left.
  const f = Math.max(0.15, 1 - side * 1.5 * Math.sin(yawDeg * RAD));
  const ry = RY * h, rx0 = RX * h;
  const X = (k) => rx0 * (1 + (k - 1) * f);                     // k > 1 : how far outside the head, widened by f
  const bottom = cy + ry + h * 0.62 * (1 - 0.3 * Math.sin(pitchDeg * RAD));
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry * 1.09);                                               // top of the head
  ctx.bezierCurveTo(cx + side * rx0 * 0.9, cy - ry * 1.12, cx + side * X(1.28), cy - ry * 0.5, cx + side * X(1.26), cy + ry * 0.1);
  ctx.bezierCurveTo(cx + side * X(1.24), cy + ry * 0.9, cx + side * X(1.42), bottom - h * 0.25, cx + side * X(1.22), bottom);
  ctx.quadraticCurveTo(cx + side * rx0 * 0.85, bottom + h * 0.05, cx + side * rx0 * 0.58, bottom - h * 0.03);   // hair ends
  ctx.quadraticCurveTo(cx + side * rx0 * 0.74, cy + ry * 1.25, cx + side * rx0 * 0.72, cy + ry * 0.7);         // inner edge, up to the jaw
  if (closed) { ctx.lineTo(cx, cy); ctx.closePath(); }
}
function lashes(ctx, P, h, cx) {
  for (const s of [-1, 1]) {
    const e = P(unit(s * 0.40, -0.10, 0.91));
    if (e.z <= 0.12 || (e.x - cx) * s > RX * h * 0.72) continue;   // turned away: at the edge of the face
    ctx.beginPath();
    ctx.moveTo(e.x + s * h * 0.04, e.y - h * 0.008);
    ctx.lineTo(e.x + s * h * 0.075, e.y - h * 0.035);
    ctx.stroke();
  }
}

// A filled, drawn head (used in the animation and in the example pictures).
export function drawFaceFilled(ctx, cx, cy, h, pitchDeg, yawDeg = 0) {
  const P = projector(cx, cy, h, pitchDeg, yawDeg);
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.fillStyle = "#3f4856";
  for (const side of [-1, 1]) { longHairPath(ctx, cx, cy, h, pitchDeg, yawDeg, side, true); ctx.fill(); }
  ctx.fillStyle = "#dde3ea";
  ctx.beginPath(); ctx.ellipse(cx, cy, RX * h, RY * h, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ctx.strokeStyle = "#3f4856";
  ctx.lineWidth = 0.7;                                           // hides hairline gaps between hair patches
  hairFill(ctx, P);
  ctx.lineWidth = Math.max(1, h * 0.024);
  features(ctx, P, h);
  ctx.lineWidth = Math.max(0.8, h * 0.016);
  lashes(ctx, P, h, cx);
  ctx.restore();
}

// The target frame: the same head as lines only, to be laid over the real face.
export function drawFaceFrame(ctx, cx, cy, h, pitchDeg, yawDeg, color, lineWidth) {
  const P = projector(cx, cy, h, pitchDeg, yawDeg);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([lineWidth * 2.4, lineWidth * 2]);
  ctx.beginPath(); ctx.ellipse(cx, cy, RX * h, RY * h, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = lineWidth * 0.75;
  ctx.globalAlpha = 0.92;
  for (const side of [-1, 1]) { longHairPath(ctx, cx, cy, h, pitchDeg, yawDeg, side, false); ctx.stroke(); }
  hairLine(ctx, P);
  features(ctx, P, h);
  ctx.lineWidth = lineWidth * 0.5;
  lashes(ctx, P, h, cx);
  ctx.restore();
}

// The face finder measures a face from the top of the forehead to the chin, but a drawn
// head also has hair above the forehead. This turns "face centre + face height" into the
// centre and height of the whole drawn head (chin stays where it is).
const FACE_PART = 0.8;   // forehead-to-chin is about 80% of the drawn head
export function headFromFace(faceCy, faceH) {
  const h = faceH / FACE_PART;
  return { cy: faceCy + faceH / 2 - h / 2, h };
}

// A small drawn "example picture" of one composition (for the picker). No real photo is used.
//   comp = { x, y, h, pitch, yaw? }  face centre, face height (0..1 of the picture), angles in degrees
export function drawExample(canvas, comp) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 54, h = canvas.clientHeight || 72;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#6f8fa8"); g.addColorStop(1, "#a9bccb");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const head = headFromFace(comp.y * h, comp.h * h);
  const cx = comp.x * w;
  ctx.fillStyle = "#5d6b7c";                                        // shoulders
  ctx.beginPath(); ctx.ellipse(cx, head.cy + head.h * 1.25, head.h * 0.95, head.h * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  drawFaceFilled(ctx, cx, head.cy, head.h, comp.pitch, comp.yaw || 0);
}

// ---- Frame made from the real feature positions of an example photo ----
// pts      : { landmarkIndex: [x, y] } with x, y as 0..1 of the picture
// contours : { name: [[landmarkIndex, ...], ...] }  the lines to draw
// The outline is dashed, the eyes / eyebrows / nose / lips are solid.
export function drawFeatureFrame(ctx, pts, contours, cw, ch, color, lineWidth) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const name in contours) {
    const outline = name === "oval";
    ctx.lineWidth = outline ? lineWidth : lineWidth * 0.62;
    ctx.setLineDash(outline ? [lineWidth * 2.4, lineWidth * 2] : []);
    for (const path of contours[name]) {
      ctx.beginPath();
      path.forEach((k, i) => {
        const x = pts[k][0] * cw, y = pts[k][1] * ch;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.stroke();
    }
  }
  ctx.restore();
}

// A faint long-hair outline around a face (the frame's character has long hair).
export function drawLongHairOutline(ctx, cx, cy, h, yawDeg, color, lineWidth) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.setLineDash([]);
  for (const side of [-1, 1]) { longHairPath(ctx, cx, cy, h, 0, yawDeg, side, false); ctx.stroke(); }
  ctx.restore();
}
