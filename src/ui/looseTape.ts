/**
 * The film that has spilled out of the opening cassette. Each strip leaves the
 * bottom edge and has a loose far end, so reeling in is the strip being pulled
 * back along its own path.
 *
 * Coordinates are in hundredths of the cassette's width, from its centre.
 */
type Point = readonly [number, number];
type Strip = {
  x: number;
  y: number;
  /** Degrees; 90 is straight down. */
  heading: number;
  /** [length, degrees turned over it], clockwise positive. */
  bends: ReadonlyArray<readonly [number, number]>;
  /** Runs mostly leftwards, so its photos are placed the other way round. */
  leftward?: boolean;
};

const STRIPS: Strip[] = [
  { x: -22, y: 24, heading: 90, bends: [[14, 0], [32, 100], [20, 8], [38, 150]], leftward: true },
  {
    x: -10,
    y: 24,
    heading: 90,
    bends: [[15, 0], [30, -80], [76, -370], [26, 30], [38, -130], [18, -40]],
  },
];

/**
 * The strip is its path swept along this, like a paper streamer: full width
 * where it runs across, thin where it turns edge-on.
 */
const SWEEP_X = 1.7;
const SWEEP_Y = 5.6;

/** Lengths along the strip, and places across it from -1 to 1. */
const HOLE_EVERY = 3;
const HOLE_LENGTH = 1.5;
const HOLE_ROWS = [
  [-0.88, -0.66],
  [0.66, 0.88],
] as const;
const FRAME_EVERY = 10.5;
const FRAME_LENGTH = 9.4;
const FRAME_ROW = [-0.55, 0.55] as const;

/** The dark side with its photos, and the pale paper-like back. */
const FRONT = { film: '#17110d', hole: '#cbb894', frame: '#2c211a', edge: '#0c0705' };
const BACK = { film: '#e4d5b8', hole: '#7d6446', frame: null, edge: '#1a110b' };

/**
 * Walks the strip a unit at a time. Each bend eases in and out of its turn, so
 * the curve never kinks where two of them meet.
 */
function sample({ x, y, heading, bends }: Strip): Point[] {
  const out: Point[] = [[x, y]];
  let base = heading;
  for (const [length, turn] of bends) {
    for (let i = 1; i <= length; i++) {
      const t = (i - 0.5) / length;
      const eased = t - (Math.sin(t * Math.PI * 2) / (Math.PI * 2)) * 0.55;
      const a = ((base + turn * eased) * Math.PI) / 180;
      x += Math.cos(a);
      y += Math.sin(a);
      out.push([x, y]);
    }
    base += turn;
  }
  return out;
}

const PATHS = STRIPS.map(sample);

function along(points: Point[], s: number): Point {
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(s)));
  const a = points[i] as Point;
  const b = points[i + 1] as Point;
  const f = Math.min(1, s - i);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

export type LooseTapeFrame = {
  /** Centre of the cassette and its width, in CSS pixels. */
  x: number;
  y: number;
  width: number;
  /** 0 is fully spilled, 1 is all the way back in. */
  reeled: number;
  /** Seconds, for the idle drift. */
  time: number;
};

/** Pixels per unit on the printed film; enough for a retina screen. */
const PRINT = 12;

type Print = { front: HTMLCanvasElement; back: HTMLCanvasElement; loaded: number };
const prints: Print[] = [];

/**
 * Prints both sides of a strip flat, once. Each frame then only bends this
 * picture, so the photos and holes can't shimmer as they slide.
 */
function printStrip(strip: number, length: number, photos: HTMLImageElement[]): Print {
  const loaded = photos.filter((photo) => photo.naturalWidth > 0).length;
  const cached = prints[strip];
  if (cached && cached.loaded === loaded) return cached;
  const leftward = Boolean(STRIPS[strip]?.leftward);
  const tall = SWEEP_Y * 2;
  const side = (look: typeof FRONT | typeof BACK) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(length * PRINT);
    canvas.height = Math.ceil(tall * PRINT);
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.scale(PRINT, PRINT);
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = look.film;
    ctx.fillRect(0, 0, length, tall);
    const across = (v: number) => ((v + 1) / 2) * tall;
    if (look.frame) {
      const top = across(FRAME_ROW[0]);
      const height = across(FRAME_ROW[1]) - top;
      for (let m = 0; m * FRAME_EVERY < length; m++) {
        const x = m * FRAME_EVERY;
        ctx.fillStyle = look.frame;
        ctx.fillRect(x, top, FRAME_LENGTH, height);
        const photo = photos[(m + strip * 5) % photos.length];
        if (!photo?.naturalWidth) continue;
        // Cover the frame, keeping the middle of the photo.
        const w = Math.min(photo.naturalWidth, (photo.naturalHeight * FRAME_LENGTH) / height);
        const h = (w * height) / FRAME_LENGTH;
        ctx.save();
        ctx.translate(leftward ? x + FRAME_LENGTH : x, top);
        if (leftward) ctx.scale(-1, 1);
        ctx.drawImage(
          photo,
          (photo.naturalWidth - w) / 2,
          (photo.naturalHeight - h) / 2,
          w,
          h,
          0,
          0,
          FRAME_LENGTH,
          height,
        );
        ctx.restore();
      }
    }
    ctx.fillStyle = look.hole;
    for (const [v0, v1] of HOLE_ROWS) {
      for (let x = 0; x < length; x += HOLE_EVERY) {
        ctx.fillRect(x, across(v0), HOLE_LENGTH, across(v1) - across(v0));
      }
    }
    return canvas;
  };
  const made = { front: side(FRONT), back: side(BACK), loaded };
  prints[strip] = made;
  return made;
}

export function drawLooseTape(
  ctx: CanvasRenderingContext2D,
  photos: HTMLImageElement[],
  { x, y, width, reeled, time }: LooseTapeFrame,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 100, width / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  PATHS.forEach((path, strip) => {
    const last = path.length - 1;
    const visible = last * (1 - reeled);
    if (visible < 0.5) return;
    const print = printStrip(strip, last, photos);
    const leftward = Boolean(STRIPS[strip]?.leftward);
    const origin = path[0] as Point;
    // Pulling on the strip draws its loops in a little as it goes.
    const tighten = 1 - reeled * 0.35;
    /** Where the strip is, `s` along from the cassette. */
    const at = (s: number): Point => {
      const [px, py] = along(path, s);
      const drift = (s / last) * 0.9;
      return [
        origin[0] + (px - origin[0]) * tighten + Math.sin(time * 0.8 + s * 0.03 + strip * 2) * drift,
        origin[1] + (py - origin[1]) * tighten + Math.cos(time * 0.6 + s * 0.03 + strip * 2) * drift,
      ];
    };
    // How far the film itself has slid, so its frames travel in with it.
    const slid = last * reeled;
    /** Which side faces us at `s`: its sign is the side, and zero is a fold. */
    const facing = (s: number) => {
      const [ax, ay] = at(Math.max(0, s - 0.5));
      const [bx, by] = at(Math.min(visible, s + 0.5));
      return (bx - ax) * SWEEP_Y - (by - ay) * SWEEP_X;
    };

    // Split where the strip turns over, at the exact spot rather than the
    // nearest step, so folds glide instead of ticking along.
    const folds = [0];
    let previous = facing(0);
    for (let s = 1; s < visible; s++) {
      const next = facing(s);
      if (previous > 0 !== next > 0) folds.push(s - 1 + previous / (previous - next));
      previous = next;
    }
    folds.push(visible);

    // A face ends before the strip can cross itself, so later faces simply lie
    // on earlier ones.
    for (let f = 1; f < folds.length; f++) {
      const from = folds[f - 1] as number;
      const to = folds[f] as number;
      if (to - from < 0.01) continue;
      const photoSide = facing((from + to) / 2) > 0 !== leftward;
      const picture = photoSide ? print.front : print.back;
      const steps: number[] = [from];
      for (let s = Math.floor(from) + 1; s < to; s++) steps.push(s);
      steps.push(to);
      const spots = steps.map(at);

      // Plain film underneath, so slices meet over the same colour.
      ctx.beginPath();
      for (const [px, py] of spots) ctx.lineTo(px - SWEEP_X, py - SWEEP_Y);
      for (const [px, py] of [...spots].reverse()) ctx.lineTo(px + SWEEP_X, py + SWEEP_Y);
      ctx.closePath();
      ctx.fillStyle = photoSide ? FRONT.film : BACK.film;
      ctx.fill();

      for (let k = 1; k < steps.length; k++) {
        const s0 = steps[k - 1] as number;
        const s1 = steps[k] as number;
        const [ax, ay] = spots[k - 1] as Point;
        const [bx, by] = spots[k] as Point;
        // Each slice runs a hair under the next, so no seams show.
        const more = k < steps.length - 1 ? 0.35 : 0;
        const span = s1 - s0;
        const sx = (s0 + slid) * PRINT;
        const sw = Math.min(picture.width - sx, (span + more) * PRINT);
        if (sw <= 0) continue;
        ctx.save();
        ctx.transform(
          (bx - ax) / span,
          (by - ay) / span,
          SWEEP_X * 2,
          SWEEP_Y * 2,
          ax - SWEEP_X,
          ay - SWEEP_Y,
        );
        ctx.drawImage(picture, sx, 0, sw, picture.height, 0, 0, sw / PRINT, 1);
        ctx.restore();
      }

      ctx.beginPath();
      for (const v of [-1, 1]) {
        spots.forEach(([px, py], k) => {
          if (k === 0) ctx.moveTo(px + SWEEP_X * v, py + SWEEP_Y * v);
          else ctx.lineTo(px + SWEEP_X * v, py + SWEEP_Y * v);
        });
      }
      if (f === folds.length - 1) {
        const [px, py] = spots[spots.length - 1] as Point;
        ctx.moveTo(px - SWEEP_X, py - SWEEP_Y);
        ctx.lineTo(px + SWEEP_X, py + SWEEP_Y);
      }
      ctx.strokeStyle = photoSide ? FRONT.edge : BACK.edge;
      ctx.lineWidth = 0.35;
      ctx.stroke();
    }
  });
  ctx.restore();
}
