// Copy what is on screen right now into a picture.
// The picture exists only inside this page: it is not saved to the gallery,
// not uploaded, and it disappears when the page is closed.
export function grabFrame(video, cw, ch) {
  const vw = video.videoWidth, vh = video.videoHeight;
  // Same "cover" cropping as the live view, so the picture matches what was shown.
  const s = Math.max(cw / vw, ch / vh);
  const sw = Math.round(cw / s), sh = Math.round(ch / s);
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  c.getContext("2d").drawImage(video, Math.round((vw - sw) / 2), Math.round((vh - sh) / 2), sw, sh, 0, 0, sw, sh);
  return c;
}
