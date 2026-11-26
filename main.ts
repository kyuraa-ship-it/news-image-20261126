// The World in One Picture — Thursday 26 November 2026.
// A self-contained newspaper front page drawn pixel by pixel with a 5x7
// bitmap font and a minimal PNG encoder. Standard library only, no network,
// fully deterministic: the same input always produces the same bytes.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ---------------------------------------------------------------- font 5x7
// Each glyph is 7 rows of 5 cells; '#' is ink, '.' is empty.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".....", ".##..", "##..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "/": ["....#", "....#", "...#.", "...#.", "..#..", "..#..", ".#..."],
  "(": ["...##", "..#..", ".#...", ".#...", ".#...", "..#..", "...##"],
  ")": ["##...", "..#..", "...#.", "...#.", "...#.", "..#..", "##..."],
  "%": ["##..#", "##.#.", "..#..", ".#...", "#..##", "#..##", "....."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "&": [".###.", "#...#", "#...#", ".#.#.", "#.#..", "#.#.#", ".##.#"],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "•": [".....", ".###.", ".###.", ".###.", ".....", ".....", "....."],
  "—": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
};

// ---------------------------------------------------------------- canvas
type RGB = [number, number, number];

class Canvas {
  readonly w: number;
  readonly h: number;
  readonly buf: Buffer;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.buf = Buffer.alloc(w * h * 3);
    this.fill(bg);
  }
  fill(c: RGB): void {
    for (let i = 0; i < this.w * this.h; i++) {
      this.buf[i * 3] = c[0];
      this.buf[i * 3 + 1] = c[1];
      this.buf[i * 3 + 2] = c[2];
    }
  }
  px(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.px(xx, yy, c);
  }
  frame(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.px(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }
  disc(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.px(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: RGB): void {
    for (let a = 0; a < 360; a += 1) {
      const t = (a * Math.PI) / 180;
      this.px(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
    for (let a = 0; a < 360; a += 1) {
      const t = (a * Math.PI) / 180;
      this.px(Math.round(cx + rx * Math.cos(t)), Math.round(cy + ry * Math.sin(t)), c);
    }
  }
  tri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
    const minY = Math.min(y1, y2, y3);
    const maxY = Math.max(y1, y2, y3);
    const edge = (ax: number, ay: number, bx: number, by: number, y: number): number =>
      ay === by ? ax : ax + ((y - ay) * (bx - ax)) / (by - ay);
    for (let y = minY; y <= maxY; y++) {
      const xs = [edge(x1, y1, x2, y2, y), edge(x2, y2, x3, y3, y), edge(x3, y3, x1, y1, y)];
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      for (let x = Math.ceil(lo); x <= Math.floor(hi); x++) this.px(x, y, c);
    }
  }
  // Draw one glyph at scale s; returns the advance width.
  glyph(ch: string, x: number, y: number, s: number, c: RGB): number {
    // The font holds capitals only; fold everything to upper case.
    const g = FONT[ch.toUpperCase()] ?? FONT["?"];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r][col] === "#") this.rect(x + col * s, y + r * s, s, s, c);
    return 6 * s;
  }
  text(s: string, x: number, y: number, sc: number, c: RGB): number {
    let cx = x;
    for (const ch of s) cx += this.glyph(ch, cx, y, sc, c);
    return cx - x;
  }
  textWidth(s: string, sc: number): number {
    return s.length === 0 ? 0 : s.length * 6 * sc - sc;
  }
  centered(s: string, cx: number, y: number, sc: number, c: RGB): void {
    this.text(s, cx - Math.floor(this.textWidth(s, sc) / 2), y, sc, c);
  }
  // Word-wrap s to lines no wider than maxW at scale sc.
  wrap(s: string, sc: number, maxW: number): string[] {
    const words = s.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const trial = cur === "" ? w : cur + " " + w;
      if (this.textWidth(trial, sc) <= maxW) {
        cur = trial;
      } else {
        if (cur !== "") lines.push(cur);
        cur = w;
      }
    }
    if (cur !== "") lines.push(cur);
    return lines;
  }
}

// ---------------------------------------------------------------- PNG out
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePNG(cv: Canvas): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(cv.h * (1 + cv.w * 3));
  for (let y = 0; y < cv.h; y++) {
    raw[y * (1 + cv.w * 3)] = 0; // filter none
    cv.buf.copy(raw, y * (1 + cv.w * 3) + 1, y * cv.w * 3, (y + 1) * cv.w * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- page
const PAPER: RGB = [247, 242, 228];
const INK: RGB = [25, 25, 25];
const RED: RGB = [166, 25, 46];
const NAVY: RGB = [30, 58, 95];
const BLUE: RGB = [42, 92, 138];
const ORANGE: RGB = [214, 106, 24];
const GOLD: RGB = [198, 150, 44];
const GREY: RGB = [64, 64, 64];
const WHITE: RGB = [255, 255, 255];
const SKY: RGB = [214, 228, 240];
const CREAM: RGB = [253, 232, 214];
const PALE: RGB = [232, 240, 248];

function iconMissile(cv: Canvas, x: number, y: number): void {
  cv.rect(x, y, 84, 84, NAVY);
  cv.tri(x + 32, y + 16, x + 52, y + 16, x + 42, y + 4, WHITE);
  cv.rect(x + 32, y + 16, 20, 46, WHITE);
  cv.tri(x + 32, y + 56, x + 32, y + 72, x + 18, y + 72, WHITE);
  cv.tri(x + 52, y + 56, x + 52, y + 72, x + 66, y + 72, WHITE);
  cv.tri(x + 36, y + 62, x + 48, y + 62, x + 42, y + 80, ORANGE);
}

function iconPlane(cv: Canvas, x: number, y: number): void {
  cv.rect(x, y, 84, 84, SKY);
  cv.tri(x + 8, y + 38, x + 8, y + 22, x + 22, y + 38, NAVY);
  cv.rect(x + 8, y + 38, 66, 10, NAVY);
  cv.tri(x + 74, y + 38, x + 74, y + 48, x + 82, y + 43, NAVY);
  cv.tri(x + 34, y + 38, x + 52, y + 38, x + 44, y + 64, NAVY);
  cv.tri(x + 36, y + 38, x + 50, y + 38, x + 44, y + 20, NAVY);
  cv.rect(x + 56, y + 40, 12, 4, WHITE);
}

function iconFlame(cv: Canvas, x: number, y: number): void {
  cv.rect(x, y, 84, 84, CREAM);
  cv.tri(x + 42, y + 8, x + 20, y + 54, x + 64, y + 54, ORANGE);
  cv.disc(x + 42, y + 54, 22, ORANGE);
  cv.tri(x + 42, y + 26, x + 30, y + 58, x + 54, y + 58, GOLD);
  cv.disc(x + 42, y + 58, 12, GOLD);
  cv.disc(x + 42, y + 60, 6, WHITE);
}

function iconShirt(cv: Canvas, x: number, y: number): void {
  cv.rect(x, y, 84, 84, PALE);
  cv.rect(x + 12, y + 26, 16, 20, BLUE);
  cv.rect(x + 56, y + 26, 16, 20, BLUE);
  cv.rect(x + 28, y + 22, 28, 48, BLUE);
  cv.tri(x + 28, y + 22, x + 56, y + 22, x + 42, y + 32, WHITE);
  cv.disc(x + 42, y + 44, 2, WHITE);
  cv.disc(x + 42, y + 56, 2, WHITE);
}

function iconPlanet(cv: Canvas, x: number, y: number): void {
  cv.disc(x + 42, y + 42, 26, GOLD);
  cv.disc(x + 32, y + 32, 5, [180, 135, 40]);
  cv.disc(x + 52, y + 50, 4, [180, 135, 40]);
  cv.disc(x + 50, y + 30, 3, [180, 135, 40]);
  cv.ellipse(x + 42, y + 42, 40, 12, NAVY);
}

function panel(
  cv: Canvas,
  x: number,
  y: number,
  kicker: string,
  headline: string,
  caption: string,
  icon: (cv: Canvas, x: number, y: number) => void,
): void {
  cv.frame(x, y, 476, 208, 2, INK);
  icon(cv, x + 14, y + 14);
  cv.text(kicker, x + 112, y + 18, 2, RED);
  const lines = cv.wrap(headline, 3, 336);
  let ly = y + 46;
  for (const ln of lines) {
    cv.text(ln, x + 112, ly, 3, INK);
    ly += 27;
  }
  // Caption starts below the headline block, never on top of it.
  const cap = cv.wrap(caption, 2, 336);
  const maxCap = Math.max(0, Math.floor((y + 200 - (ly + 6)) / 20));
  let cy = ly + 6;
  for (const ln of cap.slice(0, maxCap)) {
    cv.text(ln, x + 112, cy, 2, GREY);
    cy += 20;
  }
}

function buildPage(): Canvas {
  const cv = new Canvas(1024, 1024, PAPER);
  // Masthead.
  cv.centered("THE WORLD IN ONE PICTURE", 512, 26, 5, INK);
  cv.rect(28, 76, 968, 4, RED);
  cv.centered("THURSDAY 26 NOVEMBER 2026", 512, 88, 4, RED);
  cv.rect(28, 128, 968, 2, INK);

  // Lead story: tariffs + markets.
  cv.frame(28, 142, 968, 238, 3, NAVY);
  cv.text("TRADE WAR • MARKETS", 48, 160, 2, RED);
  const head = cv.wrap("US PROPOSES NEW TARIFFS ON 14 TRADING PARTNERS", 4, 600);
  let hy = 188;
  for (const ln of head) {
    cv.text(ln, 48, hy, 4, INK);
    hy += 36;
  }
  const cap = cv.wrap(
    "Washington targets 'excess factory capacity'; China faces the highest rates. Nasdaq falls sharply as AI shares slide.",
    2,
    600,
  );
  let cy = 272;
  for (const ln of cap) {
    cv.text(ln, 48, cy, 2, GREY);
    cy += 20;
  }
  // Falling-market chart.
  cv.line(720, 340, 720, 180, INK);
  cv.line(720, 340, 950, 340, INK);
  const bars: Array<[number, number, RGB]> = [
    [740, 120, NAVY],
    [792, 95, BLUE],
    [844, 65, ORANGE],
    [896, 35, RED],
  ];
  for (const [bx, bh, bc] of bars) cv.rect(bx, 340 - bh, 40, bh, bc);
  cv.line(745, 196, 940, 300, RED);
  cv.line(745, 197, 940, 301, RED);
  cv.line(745, 195, 940, 299, RED);
  cv.tri(940, 300, 916, 292, 922, 314, RED);

  // Four story panels.
  panel(cv, 28, 396, "ASIA • SECURITY", "KIM ORDERS MORE TACTICAL NUCLEAR WEAPONS", "Pyongyang says output of nuclear material is expanding.", iconMissile);
  panel(cv, 520, 396, "EUROPE • WAR", "UKRAINE STRIKES A RUSSIAN AIR BASE", "Kyiv says five planes were damaged in the strike.", iconPlane);
  panel(cv, 28, 620, "MIDDLE EAST", "FUEL TANKER FIRE ON CAIRO HIGHWAY KILLS AT LEAST 30", "A tanker crash ignites a huge fire on the ring road.", iconFlame);
  panel(cv, 520, 620, "ASIA • WORK", "BANGLADESH LIFTS GARMENT WAGE BY 36%", "Minimum pay for entry-level garment workers rises to TK 17000 a month.", iconShirt);

  // Science band.
  cv.rect(28, 844, 968, 64, PALE);
  cv.frame(28, 844, 968, 64, 2, NAVY);
  iconPlanet(cv, 40, 850);
  cv.text("BEPICOLOMBO REACHES MERCURY ORBIT", 140, 858, 3, INK);
  cv.text("AFTER EIGHT YEARS", 140, 884, 3, INK);

  // Also-today strip.
  const strip = [
    "ALSO TODAY: GAZA STRIKE KILLS A SENIOR HAMAS OFFICIAL",
    "HOUTHIS STRIKE SAUDI PORTS OF JEDDAH AND JAZAN",
    "PAKISTAN'S FIRST ASTRONAUT JOINS CHINA'S SPACE STATION",
    "THANKSGIVING STORMS DELAY 4500 US FLIGHTS",
  ];
  let sy = 928;
  for (const ln of strip) {
    cv.text(ln, 28, sy, 2, INK);
    sy += 22;
  }
  return cv;
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const png = encodePNG(buildPage());
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}

main();
