import { propsAt, animFx, frameGeom, colorOf, cssFilter, needsPixels } from './effects.js';

// Position et découpe exprimées dans le repère du canvas, une fois par
// image à la préparation. Les titres au-dessus restent éditables en direct.
export function modelPose(c, t, W, H, w, h, exportBlur = false) {
  if (t < c.start || t >= c.start + (c.out - c.in) / c.speed) return [];
  const v = propsAt(c, t), f = animFx(c, t);
  const cx = W * (.5 + v.x), cy = H * (.5 + v.y);
  const k = (c.fit === 'cover' ? Math.max : Math.min)(W / w, H / h) * v.scale;
  const g = c.frame ? frameGeom(c, t, W, H, v, w, h) : {
    x: cx - w*k/2, y: cy - h*k/2, dw: w*k, dh: h*k,
    fx: cx - w*k/2, fy: cy - h*k/2, fw: w*k, fh: h*k, R: 0,
  };
  if (f.blur > 0 && !exportBlur) throw Error('Flou dynamique');
  return [v.opacity * f.alpha, cx + f.dx * W, cy + f.dy * H, (v.rot + f.rot) * Math.PI / 180,
    f.scale * f.sx * (c.flip ? -1 : 1), f.scale * f.sy, g.fx-cx, g.fy-cy, g.fw, g.fh, g.R,
    g.x-cx, g.y-cy, g.dw, g.dh].map(n => Math.round(n * 10000) / 10000);
}

export async function bitmap(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const cv = document.createElement('canvas');
  const k = Math.min(1, 960 / Math.max(img.naturalWidth, img.naturalHeight));
  cv.width = Math.max(1, Math.round(img.naturalWidth * k));
  cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const data = cv.toDataURL('image/png').split(',')[1];
  cv.width = 0;
  return { data, width: img.naturalWidth, height: img.naturalHeight };
}

export async function modelScene(plan, signal) {
  const fps = plan.request?.fps || 30;
  const { visual, tiles, start, end, size: [width, height], images } = plan;
  const layers = [];
  let title = false;
  for (const c of visual) {
    signal.throwIfAborted();
    if (c.text != null) { title = true; continue; }
    if (title || needsPixels(c) || cssFilter(colorOf(c), 0, 360) !== 'none' ||
        (c.mask && c.mask !== 'none') || c.bgFill === 'blur' || (c.blend && c.blend !== 'source-over')) return null;
    const tile = tiles.get(c.id);
    const source = tile || await bitmap(images.get(c.mediaId));
    const poses = [];
    for (let i = 0; i < Math.ceil((end-start)*fps); i++) {
      poses.push(modelPose(c, start + i/fps, width, height, source.width, source.height));
    }
    layers.push({ poses, ...(tile ? { crop: [tile.x, tile.y, tile.side] } : { data: source.data }),
      stroke: c.frame?.bc || '#ffffff', line: (c.frame?.bw || 0) * .36,
      shadow: c.frame?.sh || 0, glow: c.frame?.gc || '' });
  }
  return { width, height, layers };
}
