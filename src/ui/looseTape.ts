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
    if (visible < 1) return;
    const origin = path[0] as Point;
    // Pulling on the strip draws its loops in a little as it goes.
    const tighten = 1 - reeled * 0.35;
    const points: Point[] = [];
    for (let i = 0; i < visible + 1; i++) {
      const s = Math.min(i, visible);
      const [px, py] = along(path, s);
      const drift = (s / last) * 0.9;
      points.push([
        origin[0] + (px - origin[0]) * tighten + Math.sin(time * 0.8 + s * 0.03 + strip * 2) * drift,
        origin[1] + (py - origin[1]) * tighten + Math.cos(time * 0.6 + s * 0.03 + strip * 2) * drift,
      ]);
    }
    // How far the film itself has slid, so its frames travel in with it.
    const slid = last * reeled;

    const isBack = (i: number) => {
      const a = points[i - 1];
      const b = points[i];
      return a && b ? (b[0] - a[0]) * SWEEP_Y - (b[1] - a[1]) * SWEEP_X > 0 : false;
    };
    /** Adds a patch of the strip, from `s0` to `s1` along and `v0` to `v1` across. */
    const patch = (s0: number, s1: number, v0: number, v1: number) => {
      const steps = Math.max(1, Math.ceil(s1 - s0));
      for (let k = 0; k <= steps; k++) {
        const [px, py] = along(points, s0 + ((s1 - s0) * k) / steps);
        if (k === 0) ctx.moveTo(px + SWEEP_X * v0, py + SWEEP_Y * v0);
        else ctx.lineTo(px + SWEEP_X * v0, py + SWEEP_Y * v0);
      }
      for (let k = steps; k >= 0; k--) {
        const [px, py] = along(points, s0 + ((s1 - s0) * k) / steps);
        ctx.lineTo(px + SWEEP_X * v1, py + SWEEP_Y * v1);
      }
      ctx.closePath();
    };
    /** Fills a row of evenly spaced patches, cut off at the ends of this face. */
    const row = (
      from: number,
      to: number,
      every: number,
      length: number,
      [v0, v1]: readonly [number, number],
      color: string,
    ) => {
      ctx.beginPath();
      for (let m = Math.floor((from + slid) / every) * every; m < to + slid; m += every) {
        const s0 = Math.max(from, m - slid);
        const s1 = Math.min(to, m + length - slid);
        if (s1 > s0) patch(s0, s1, v0, v1);
      }
      ctx.fillStyle = color;
      ctx.fill();
    };

    /** Prints the photos into the frames, a thin slice at a time so they bend. */
    const print = (from: number, to: number) => {
      const leftward = STRIPS[strip]?.leftward;
      const tall = FRAME_ROW[1] - FRAME_ROW[0];
      for (let m = Math.floor((from + slid) / FRAME_EVERY); m * FRAME_EVERY < to + slid; m++) {
        const photo = photos[(m + strip * 5) % photos.length];
        if (!photo?.naturalWidth) continue;
        const start = m * FRAME_EVERY - slid;
        // Cover the frame, keeping the middle of the photo.
        const shape = FRAME_LENGTH / (tall * SWEEP_Y);
        const w = Math.min(photo.naturalWidth, photo.naturalHeight * shape);
        const h = w / shape;
        const left = (photo.naturalWidth - w) / 2;
        const top = (photo.naturalHeight - h) / 2;
        for (let s = Math.max(from, start); s < Math.min(to, start + FRAME_LENGTH); s++) {
          const end = Math.min(s + 1, to, start + FRAME_LENGTH);
          const [ax, ay] = along(points, s);
          const [bx, by] = along(points, end);
          const cut = w / FRAME_LENGTH;
          const sx = leftward ? left + w - (end - start) * cut : left + (s - start) * cut;
          const [ox, oy, dx, dy] = leftward ? [bx, by, ax - bx, ay - by] : [ax, ay, bx - ax, by - ay];
          ctx.save();
          ctx.transform(dx, dy, SWEEP_X * tall, SWEEP_Y * tall, ox + SWEEP_X * FRAME_ROW[0], oy + SWEEP_Y * FRAME_ROW[0]);
          // A hair wider than its slot, so no seams show between slices.
          ctx.drawImage(photo, sx, top, Math.max(0.5, (end - s) * cut), h, 0, 0, 1.06, 1);
          ctx.restore();
        }
      }
    };

    // Drawn a face at a time. A face ends where the strip turns over, which is
    // before it can cross itself, so later faces simply lie on earlier ones.
    let from = 0;
    for (let i = 1; i < points.length; i++) {
      if (i + 1 < points.length && isBack(i + 1) === isBack(i)) continue;
      const photoSide = isBack(i) !== Boolean(STRIPS[strip]?.leftward);
      const look = photoSide ? FRONT : BACK;
      ctx.beginPath();
      patch(from, i, -1, 1);
      ctx.fillStyle = look.film;
      ctx.fill();
      if (look.frame) {
        row(from, i, FRAME_EVERY, FRAME_LENGTH, FRAME_ROW, look.frame);
        print(from, i);
      }
      for (const holes of HOLE_ROWS) row(from, i, HOLE_EVERY, HOLE_LENGTH, holes, look.hole);
      ctx.beginPath();
      for (const v of [-1, 1]) {
        for (let k = from; k <= i; k++) {
          const [px, py] = points[k] as Point;
          if (k === from) ctx.moveTo(px + SWEEP_X * v, py + SWEEP_Y * v);
          else ctx.lineTo(px + SWEEP_X * v, py + SWEEP_Y * v);
        }
      }
      if (i === points.length - 1) {
        const [px, py] = points[i] as Point;
        ctx.moveTo(px - SWEEP_X, py - SWEEP_Y);
        ctx.lineTo(px + SWEEP_X, py + SWEEP_Y);
      }
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = 0.35;
      ctx.stroke();
      from = i;
    }
  });
  ctx.restore();
}
