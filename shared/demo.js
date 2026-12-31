// "How it is used" animations for the start screens. Drawn by code on a canvas:
// simple pictograms only, no photos, no real people.
//   playDemo(canvas, "a")  someone takes a picture of another person, guided by the screen
//   playDemo(canvas, "b")  someone takes a picture of themselves, guided by sound

import { drawFaceFilled, drawFaceFrame } from "./facedraw.js";

const W = 340, H = 236, LOOP = 8.0;                       // drawing size and loop length (seconds)
const YEL = "#ffd84d", GRN = "#3ddc84", INK = "#e9e9e9", DIM = "#8a8a8a", PANEL = "#1c1c1c";
const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const seg = (t, a, b) => ease((t - a) / (b - a));          // 0 before a, 1 after b, smooth between
const mix = (a, b, k) => a + (b - a) * k;

// The story both demos share: the phone starts low (face seen from below, too high in the
// picture) -> the phone goes up until the face is seen from the target angle;
// the face is too small -> the phone comes closer; it matches -> hold -> picture.
const PITCH_START = -24, PITCH_TARGET = 24;   // degrees: from below -> from a little above
function story(t) {
  const up = seg(t, 1.3, 2.5), near = seg(t, 3.5, 4.7);
  let step;
  if (t < 2.5) step = "up";
  else if (t < 2.9) step = "pause";
  else if (t < 4.7) step = "closer";
  else if (t < 6.0) step = "ok";
  else if (t < 6.35) step = "shot";
  else step = "done";
  return { up, near, step, hold: clamp01((t - 4.8) / 1.2), flash: t >= 6.0 && t < 6.35 ? 1 - (t - 6.0) / 0.35 : 0 };
}

function text(ctx, s, x, y, size, color, align = "center", weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// A standing pictogram person seen from the side. (x, feet y); head centre is returned.
function person(ctx, x, color) {
  const headY = 92;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, headY, 11, 0, Math.PI * 2); ctx.fill();
  rrect(ctx, x - 11, headY + 14, 22, 78, 9); ctx.fill();
  return { x, y: headY };
}
function arm(ctx, x0, y0, x1, y1, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}
// The phone seen from the side: a thin slab. lensSide = +1 lens on the right face, -1 on the left.
// It tilts so that the lens looks at the point (lookX, lookY).
function sidePhone(ctx, x, y, lensSide, lookX, lookY) {
  const dx = (lookX - x) * lensSide, dy = (lookY - y) * lensSide;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.fillStyle = "#fff";
  rrect(ctx, -3, -13, 6, 26, 2); ctx.fill();
  ctx.fillStyle = YEL;
  ctx.beginPath(); ctx.arc(lensSide * 4.5, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// What the camera sees: a phone-shaped frame with the target oval and the face.
function screenMock(ctx, x, y, w, h, s, opt) {
  ctx.save();
  rrect(ctx, x, y, w, h, 10); ctx.fillStyle = "#2b3440"; ctx.fill();
  rrect(ctx, x, y, w, h, 10); ctx.clip();
  const tx = x + w / 2, ty = y + h * 0.42, th = h * 0.36;
  const fy = mix(ty - h * 0.2, ty, s.up), fh = mix(th * 0.55, th, s.near);
  const ok = s.step === "ok" || s.step === "shot" || s.step === "done";
  // the person in view: shoulders + a drawn face, seen from wherever the phone is now
  ctx.fillStyle = "#93a4b8";
  ctx.beginPath(); ctx.ellipse(tx, fy + fh * 1.35, fh * 0.95, fh * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  drawFaceFilled(ctx, tx, fy, fh, mix(PITCH_START, PITCH_TARGET, s.up), 0);
  // the target frame: a face drawn in lines, at the angle the picture should be taken from
  drawFaceFrame(ctx, tx, ty, th, PITCH_TARGET, 0, ok ? GRN : "#fff", 2.4);
  if (s.step === "ok") {                                    // "hold still" ring filling up
    ctx.lineWidth = 4; ctx.strokeStyle = GRN; ctx.lineCap = "round";
    ctx.beginPath(); ctx.ellipse(tx, ty, th * 0.37 + 6, th / 2 + 6, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.hold); ctx.stroke();
  }
  if (s.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${0.9 * s.flash})`; ctx.fillRect(x, y, w, h); }
  if (opt.dim) { ctx.fillStyle = "rgba(17,17,17,.45)"; ctx.fillRect(x, y, w, h); }
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = opt.dim ? "#555" : "#ddd";
  rrect(ctx, x, y, w, h, 10); ctx.stroke();
}
function bubble(ctx, cx, cy, s, color) {
  ctx.font = `700 13px ${FONT}`;
  const w = ctx.measureText(s).width + 20;
  ctx.fillStyle = color;
  rrect(ctx, cx - w / 2, cy - 14, w, 28, 12); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - 6, cy + 13); ctx.lineTo(cx + 6, cy + 13); ctx.lineTo(cx, cy + 22); ctx.closePath(); ctx.fill();
  text(ctx, s, cx, cy + 0.5, 13, "#111", "center", 700);
}
function ground(ctx, x0, x1) {
  ctx.strokeStyle = "#444"; ctx.lineWidth = 2; ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(x0, 186); ctx.lineTo(x1, 186); ctx.stroke();
}
function caption(ctx, s) {
  const steps = { up: 0, pause: 0, closer: 0, ok: 1, shot: 2, done: 2 }[s.step];
  return steps;
}

// ---- Sample A: someone else is being photographed; the screen guides ----
function drawA(ctx, t) {
  const s = story(t);
  ground(ctx, 8, 178);
  const sx = mix(34, 50, s.near);                           // the one taking the picture steps closer
  person(ctx, sx, INK);
  const px = sx + 34, py = mix(128, 76, s.up);              // the phone goes up, above the head
  arm(ctx, sx + 4, 116, px - 3, py + 6, INK);
  const subj = person(ctx, 150, "#93a4b8");
  sidePhone(ctx, px, py, +1, subj.x, subj.y);
  ctx.strokeStyle = "rgba(255,216,77,.55)"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(px + 7, py + (subj.y - py) * 0.07); ctx.lineTo(subj.x - 12, subj.y); ctx.stroke(); ctx.setLineDash([]);
  if (s.step === "up" && t > 0.4 && s.up < 0.98) text(ctx, "▲", px, py - 24 - 3 * Math.sin(t * 6), 13, YEL);
  if (s.step === "closer" && s.near < 0.98) text(ctx, "▶", px + 16 + 3 * Math.sin(t * 6), py + 24, 13, YEL);
  text(ctx, "찍는 사람", sx, 200, 11.5, DIM);
  text(ctx, "찍히는 사람", 150, 200, 11.5, DIM);
  screenMock(ctx, 208, 8, 120, 160, s, {});
  text(ctx, "찍는 사람이 보는 화면", 268, 181, 11.5, DIM);
  const line = ["① 얼굴이 화면의 얼굴 틀에 겹치게 폰을 움직여요", "② 겹치면 그대로 잠깐 멈춰요", "③ 자동으로 찰칵! 찍혀요"][caption(ctx, s)];
  text(ctx, line, W / 2, 221, 13.5, s.step === "up" || s.step === "pause" || s.step === "closer" ? "#fff" : GRN, "center", 700);
}

// ---- Sample B: taking a picture of yourself; the sound guides ----
function drawB(ctx, t) {
  const s = story(t);
  ground(ctx, 8, 190);
  const me = person(ctx, 46, INK);
  const px = mix(128, 112, s.near), py = mix(124, 74, s.up); // phone up above the head, then closer
  arm(ctx, 50, 116, px - 4, py + 7, INK);
  sidePhone(ctx, px, py, -1, me.x, me.y);                    // lens faces the person
  ctx.strokeStyle = "rgba(255,216,77,.55)"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(px - 7, py + (me.y - py) * 0.07); ctx.lineTo(me.x + 12, me.y); ctx.stroke(); ctx.setLineDash([]);
  // the screen faces away from the person
  ctx.strokeStyle = DIM; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(px + 7, py + 4); ctx.lineTo(px + 20, py + 14); ctx.stroke();
  text(ctx, "화면은 반대쪽", px + 23, py + 20, 10.5, DIM, "left", 500);
  // sound coming out of the phone
  const ok = s.step === "ok" || s.step === "shot" || s.step === "done";
  ctx.strokeStyle = ok ? GRN : YEL; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.4 + i / 3) % 1;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath(); ctx.arc(px, py - 18, 6 + k * 14, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const said = { up: "“폰을 위로”", pause: "“폰을 위로”", closer: "“폰을 더 가까이”", ok: "“좋아요, 그대로”", shot: "찰칵!", done: "“찍었어요”" }[s.step];
  bubble(ctx, Math.max(px, 84), Math.max(py - 60, 18), said, ok ? GRN : YEL);
  text(ctx, "나 (화면을 못 봄)", 70, 200, 11.5, DIM);
  screenMock(ctx, 232, 22, 96, 128, s, { dim: true });
  text(ctx, "카메라가 보는 모습", 280, 163, 11.5, DIM);
  text(ctx, "(나는 볼 수 없어요)", 280, 178, 10.5, DIM, "center", 500);
  const line = ["① 들리는 말대로 폰을 움직여요", "② “좋아요”가 들리면 그대로 잠깐 멈춰요", "③ 자동으로 찰칵! 찍혀요"][caption(ctx, s)];
  text(ctx, line, W / 2, 221, 13.5, ok ? GRN : "#fff", "center", 700);
}

export function playDemo(canvas, kind) {
  const ctx = canvas.getContext("2d");
  const draw = kind === "b" ? drawB : drawA;
  const t0 = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const cw = canvas.clientWidth;
    if (!cw) return;                                         // hidden: nothing to draw
    const dpr = window.devicePixelRatio || 1, k = cw / W;
    const pw = Math.round(cw * dpr), ph = Math.round(cw * H / W * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    rrect(ctx, 0, 0, W, H, 14); ctx.fillStyle = PANEL; ctx.fill();
    draw(ctx, ((now - t0) / 1000) % LOOP);
  }
  requestAnimationFrame(frame);
}
