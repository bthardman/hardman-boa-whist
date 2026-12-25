// Draws a result as a picture to send to people: a title, whoever it's about, and a list underneath.
export type ShareCard = {
  title: string;
  subtitle: string;
  /** Heads to show big, with a crown each (nobody: the logo's enough). */
  heroes: string[];
  crown?: boolean;
  rows: { picture?: string; name: string; value: string; first?: boolean }[];
};

const WIDTH = 1080;
const SIDE = 70;
const ROW = 104;
const INK = '#0e2235';
const display = (size: number) => `800 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
const body = (size: number, weight = 600) => `${weight} ${size}px Figtree, system-ui, sans-serif`;

function load(url: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    // Some browsers won't draw a picture made of code unless it says how big it is.
    img.src = url.replace('data:image/svg+xml,%3Csvg%20', 'data:image/svg+xml,%3Csvg%20width%3D%22480%22%20height%3D%22480%22%20');
  });
}

/** The whole picture, as large as fits in the box. */
function contain(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.min(w / img.width, h / img.height);
  c.drawImage(img, x + (w - img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale);
}

/** Smaller if it's too long for the space. */
function text(c: CanvasRenderingContext2D, words: string, x: number, y: number, room: number, font: (size: number) => string, size: number) {
  c.font = font(size);
  const wide = c.measureText(words).width;
  if (wide > room) c.font = font(Math.max(size * 0.5, (size * room) / wide));
  c.fillText(words, x, y, room);
}

function crown(c: CanvasRenderingContext2D, x: number, y: number, width: number) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.09);
  c.scale(width / 60, width / 60);
  c.translate(-30, -20);
  c.fillStyle = '#ffd36b';
  c.strokeStyle = '#b97f0c';
  c.lineWidth = 2.5;
  c.lineJoin = 'round';
  const shape = new Path2D('M4 10l13 11L30 3l13 18 13-11-5 27H9z');
  c.fill(shape);
  c.stroke(shape);
  c.stroke(new Path2D('M10 32h40'));
  for (const [cx, cy, r, colour] of [[30, 25, 3.4, '#e2384d'], [18, 27, 2.4, '#4fc3ef'], [42, 27, 2.4, '#4fc3ef']] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(cx, cy, r, 0, 7);
    c.fill();
  }
  c.restore();
}

export async function drawCard({ title, subtitle, heroes, crown: crowned = true, rows }: ShareCard): Promise<Blob> {
  const [logo, heads, pictures] = await Promise.all([
    load('/logo/logo.webp'),
    Promise.all(heroes.slice(0, 4).map(load)),
    Promise.all(rows.map((r) => (r.picture ? load(r.picture) : null))),
    document.fonts?.load(display(80)).catch(() => []),
    document.fonts?.load(body(40)).catch(() => [])
  ]);
  const heroHeight = heroes.length ? 400 : 0;
  const listTop = 230 + heroHeight + 215;
  const height = listTop + rows.length * ROW + 40 + 90;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const glow = c.createRadialGradient(WIDTH / 2, 420, 40, WIDTH / 2, 420, Math.max(WIDTH, height) * 0.75);
  glow.addColorStop(0, '#24608b');
  glow.addColorStop(0.5, '#143a57');
  glow.addColorStop(1, '#0b2236');
  c.fillStyle = glow;
  c.fillRect(0, 0, WIDTH, height);
  if (logo) contain(c, logo, WIDTH / 2 - 190, 34, 380, 170);

  if (heroes.length) {
    const size = Math.min(340, (WIDTH - 2 * SIDE) / heads.length);
    heads.forEach((head, i) => {
      const x = WIDTH / 2 + (i - (heads.length - 1) / 2) * size;
      const y = 230 + heroHeight - size;
      if (head) contain(c, head, x - size * 0.47, y, size * 0.94, size);
      if (crowned) crown(c, x, y - size * 0.02, size * 0.48);
    });
  }

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#ffffff';
  text(c, title, WIDTH / 2, 230 + heroHeight + 105, WIDTH - 2 * SIDE, display, 116);
  c.fillStyle = '#b9d3e4';
  text(c, subtitle, WIDTH / 2, 230 + heroHeight + 168, WIDTH - 2 * SIDE, body, 40);

  c.fillStyle = '#f4f7fa';
  c.beginPath();
  c.roundRect(SIDE, listTop, WIDTH - 2 * SIDE, rows.length * ROW + 20, 36);
  c.fill();
  rows.forEach((row, i) => {
    const top = listTop + 10 + i * ROW;
    const middle = top + ROW / 2;
    if (row.first) {
      c.fillStyle = '#ffeeb5';
      c.beginPath();
      c.roundRect(SIDE + 10, top, WIDTH - 2 * SIDE - 20, ROW, 28);
      c.fill();
    }
    const picture = pictures[i];
    if (picture) {
      c.save();
      c.beginPath();
      c.arc(SIDE + 78, middle, 39, 0, 7);
      c.fillStyle = '#1d4d70';
      c.fill();
      c.clip();
      const scale = 78 / Math.min(picture.width, picture.height);
      c.drawImage(picture, SIDE + 78 - (picture.width * scale) / 2, middle - (picture.height * scale) / 2, picture.width * scale, picture.height * scale);
      c.restore();
    }
    c.textBaseline = 'middle';
    c.fillStyle = INK;
    c.textAlign = 'right';
    text(c, row.value, WIDTH - SIDE - 44, middle + 3, 420, display, 62);
    const valueWidth = Math.min(420, c.measureText(row.value).width);
    c.textAlign = 'left';
    const left = SIDE + (picture ? 142 : 44);
    text(c, row.name, left, middle + 3, WIDTH - SIDE - 44 - valueWidth - 30 - left, (size) => body(size, row.first ? 800 : 600), 44);
  });

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#8fb0c6';
  c.font = body(32);
  c.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), WIDTH / 2, height - 42);

  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No picture'))), 'image/png'));
}

/** Opens the phone's share menu with the picture (Messenger, WhatsApp, Photos…), or downloads it where there isn't one. */
export async function sharePicture(blob: Blob): Promise<'shared' | 'saved'> {
  const file = new File([blob], 'boa-whist.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return 'shared'; // they changed their mind
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return 'saved';
}
