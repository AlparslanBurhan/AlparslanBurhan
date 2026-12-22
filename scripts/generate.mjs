#!/usr/bin/env node
/**
 * Profil şeritleri üreteci: sıfır bağımlılık, Node 20+.
 *
 * README'deki her görsel aynı tuvale çizilir: GitHub katkı grafiğinin ızgarası,
 * 53 hafta x 7 gün. 5 piksellik harflerle "ALPARSLAN" tam 53 sütun tuttuğu için
 * açılış şeridi gerçek yıllık grafiği isme dönüştürebiliyor.
 *
 * Bir sahne, karelerden oluşur; kare, 371 hücrenin 0-4 arası seviyesidir.
 * render() her hücrenin kare dizisini CSS keyframes'e çevirir.
 *
 * "Ya hep ya hiç": bütün SVG'ler bellekte üretilmeden diske dosya yazılmaz.
 * API patlarsa repodaki son çalışan görseller yerinde kalır.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const USER = process.env.PROFILE_USER || 'AlparslanBurhan';
/**
 * GH_TOKEN          : tercih edilen token (PROFILE_TOKEN secret'ı), private katkıları da görür.
 * GH_TOKEN_FALLBACK : Actions'ın GITHUB_TOKEN'ı, sadece public veri. Tercih edilen token
 *                     reddedilirse buna düşülür; üretim durmaz.
 */
const FALLBACK_TOKEN = process.env.GH_TOKEN_FALLBACK || '';
let TOKEN = process.env.GH_TOKEN || FALLBACK_TOKEN;

if (!TOKEN) {
  console.error('GH_TOKEN tanımlı değil.');
  process.exit(1);
}

/* ---------------------------------------------------------------- ızgara */

const W = 53;
const H = 7;
const PITCH = 16;
const CELL = 13;

/** Seviye 0 GitHub'ın kendi boş hücre rengi, vurgu avatar'ın turkuazı (#57d9c4). */
const THEMES = {
  dark: ['#161b22', '#12403b', '#1c7468', '#34a897', '#57d9c4'],
  light: ['#ebedf0', '#bcebe3', '#6fd3c3', '#23a08e', '#0b6b5e']
};

const blank = () => new Uint8Array(W * H);
const put = (f, x, y, v) => {
  if (x >= 0 && x < W && y >= 0 && y < H) f[y * W + x] = v;
};
const rect = (f, x, y, w, h, v) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(f, x + i, y + j, v);
};
/** '#' dolu hücre olan satırlardan oluşan küçük resim. */
const stamp = (f, x, y, rows, v) =>
  rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') put(f, x + i, y + j, v); }));

/** Sabit tohumlu üreteç: çıktı her çalıştırmada aynı kalsın, boş commit oluşmasın. */
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']
};

function word(text) {
  const f = blank();
  [...text].forEach((c, i) => stamp(f, i * 6, 0, GLYPHS[c], 4));
  return f;
}

/* ----------------------------------------------------------------- çizim */

/**
 * scene.frames : kareler
 * scene.ms     : kare süresi
 * scene.still  : hareketsiz kare (prefers-reduced-motion ve animasyonsuz ortamlar)
 * scene.delay  : isteğe bağlı, (x, y) hücresinin kaç kare geç değişeceği
 * scene.fade   : geçişin kaç kare sürdüğü (0 = anında)
 */
function render(scene, colors, label) {
  const { frames, ms, still, delay = () => 0, fade = 0 } = scene;
  const n = frames.length;
  const pct = (t) => +((t / n) * 100).toFixed(2) + '%';
  const classes = new Map();
  const groups = colors.map(() => '');
  let moving = '';

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const d = delay(x, y);
      const at = (k) => frames[k][i];
      let css = '0%{fill:' + colors[at(0)] + '}';
      let changes = 0;
      for (let k = 1; k < n; k++) {
        if (at(k) === at(k - 1)) continue;
        changes++;
        if (fade) css += pct(k + d) + '{fill:' + colors[at(k - 1)] + '}';
        css += pct(k + d + fade) + '{fill:' + colors[at(k)] + '}';
      }
      const box = `M${x * PITCH + 2} ${y * PITCH + 2}h9v9h-9z`;
      if (!changes) {
        groups[at(0)] += box;
        continue;
      }
      if (fade) css += '100%{fill:' + colors[at(0)] + '}';
      if (!classes.has(css)) classes.set(css, 'k' + classes.size.toString(36));
      moving += `<rect class="${classes.get(css)}" x="${x * PITCH}" y="${y * PITCH}" fill="${colors[still[i]]}"/>`;
    }
  }

  const w = W * PITCH - (PITCH - CELL);
  const h = H * PITCH - (PITCH - CELL);
  const keyframes = [...classes].map(([css, name]) =>
    `@keyframes ${name}{${css}}.${name}{animation-name:${name}}`).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
<style>
rect{width:${CELL}px;height:${CELL}px;rx:3px;animation:${+((n * ms) / 1000).toFixed(2)}s ${fade ? 'linear' : 'step-end'} infinite}
${keyframes}
@media (prefers-reduced-motion:reduce){rect{animation:none!important}}
</style>
${groups.map((p, v) => (p ? `<path d="${p}" fill="${colors[v]}" stroke="${colors[v]}" stroke-width="4" stroke-linejoin="round"/>` : '')).filter(Boolean).join('\n')}
${moving}
</svg>
`;
}

/* --------------------------------------------------------------- sahneler */

/** Gerçek katkı grafiği -> ALPARSLAN -> BURHAN -> grafik. */
function nameScene(year) {
  const first = word('ALPARSLAN');
  const last = word('BURHAN');
  const jitter = rng(7);
  const offsets = Array.from({ length: W * H }, () => jitter() * 1.5);
  return {
    frames: [
      ...Array(14).fill(year), ...Array(26).fill(first), ...Array(20).fill(last), ...Array(8).fill(year)
    ],
    ms: 200,
    still: first,
    delay: (x, y) => (x / W) * 4 + offsets[y * W + x],
    fade: 1.5
  };
}

/** Sürekli akan önbellek; tuşa basılınca geçmiş sondan başa yanar ve kayda katılır. */
function motionClutchScene() {
  const NOW = 33;
  const ROLL = 40;
  const REWIND = 11;
  const REC = W - NOW - 1;
  const HOLD = 16;
  const next = rng(41);
  const amp = Array.from({ length: ROLL + W + 1 }, (_, i) =>
    Math.round(Math.abs(Math.sin(i * 0.37) * 2 + (next() - 0.5) * 2.6)) % 4);
  const wave = (f, x, sample, v) => {
    const a = amp[sample];
    rect(f, x, 3 - a, 1, a * 2 + 1, v);
  };

  const frames = [];
  for (let k = 0; k < ROLL + REWIND + REC + HOLD; k++) {
    const f = blank();
    const shift = Math.min(k, ROLL);
    const lit = (k - ROLL) * 3;
    for (let x = 0; x < NOW; x++) wave(f, x, x + shift, NOW - x <= lit ? 4 : x < 3 ? 1 : 2);
    const grown = Math.max(0, Math.min(k - ROLL - REWIND + 1, REC));
    for (let i = 1; i <= grown; i++) wave(f, NOW + i, NOW + i + ROLL, 4);
    // Kayıt çizgisi: beklerken soluk, basıldıktan sonra kaydın ucunda.
    rect(f, NOW + grown, 0, 1, H, k < ROLL ? 3 : 4);
    if (k >= ROLL + REWIND + REC) wave(f, NOW + grown, 0, 4);
    frames.push(f);
  }
  return { frames, ms: 110, still: frames[ROLL + REWIND + 8] };
}

/** İki bilgisayar arasında dört paralel akış; sağdaki ekran geldikçe dolar. */
function lanBeamScene() {
  const DEVICE = ['#########', '#.......#', '#.......#', '#.......#', '#########', '....#....', '..#####..'];
  const L = 9;
  const R = W - 9;
  const SCREEN = 21;
  const STEPS = SCREEN * 3;
  const lanes = [[0, 9, 0], [2, 7, 3], [4, 9, 5], [6, 7, 1]]; // satır, periyot, faz
  const frames = [];
  for (let k = 0; k < STEPS + 12; k++) {
    const f = blank();
    stamp(f, 0, 0, DEVICE, 2);
    stamp(f, R, 0, DEVICE, 2);
    rect(f, 1, 1, 7, 3, 3);
    const got = Math.min(SCREEN, Math.floor(k / 3));
    for (let i = 0; i < got; i++) put(f, R + 1 + (i % 7), 1 + Math.floor(i / 7), k >= STEPS ? 4 : 3);
    for (const [y, period, phase] of lanes) {
      for (let x = L + 1; x < R - 1; x++) {
        const p = (((x - k + phase) % period) + period) % period;
        if (k < STEPS && p < 4) put(f, x, y, p === 3 ? 4 : p === 2 ? 3 : 1);
      }
    }
    frames.push(f);
  }
  return { frames, ms: 90, still: frames[34] };
}

/** Solda fan, sağda sıcaklık eğrisi. Sıcaklık yükseldikçe imleç sağa gider, fan hızlanır. */
function fanPulseScene() {
  // Dört kanatlı, merkeze doğru kıvrılan pervane; 90 derecelik simetriyle 4 kare tam tur sayılır.
  const blades = Array.from({ length: 4 }, (_, p) => Array.from({ length: 7 }, (_, y) =>
    Array.from({ length: 7 }, (_, x) => {
      const r = Math.hypot(x - 3, y - 3);
      const a = Math.atan2(y - 3, x - 3) / (Math.PI / 2) + r * 0.13 - p / 4 + 8.02;
      return r < 0.5 || (r < 3.7 && a % 1 < 0.5) ? '#' : '.';
    }).join('')));
  const X0 = 10;
  const N = W - X0;
  const POINTS = [[0, 2], [11, 2], [20, 3], [29, 5], [36, 7], [N - 1, 7]];
  const curve = Array.from({ length: N }, (_, x) => {
    const b = POINTS.findIndex((p) => p[0] >= x && p[0] > 0);
    const [x0, y0] = POINTS[b - 1];
    const [x1, y1] = POINTS[b];
    return Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
  });
  const T = 96;
  let turn = 0;
  const frames = [];
  for (let k = 0; k < T; k++) {
    const f = blank();
    const temp = Math.round(4 + (N - 9) * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / T)));
    turn += curve[temp] / 7;
    stamp(f, 0, 0, blades[Math.floor(turn) % 4], 4);
    for (let x = 0; x < N; x++) {
      rect(f, X0 + x, H - curve[x], 1, curve[x], x === temp ? 4 : 1);
      if (x !== temp) put(f, X0 + x, H - curve[x], 3);
    }
    frames.push(f);
  }
  return { frames, ms: 100, still: frames[34] };
}

/** Solda üç oyun; hangisi öndeyse sağdaki bantlar onun ön ayarına geçer. */
function sonarScene() {
  const PRESETS = [
    [2, 1, 1, 2, 3, 4, 6, 7, 7, 5, 4],
    [7, 7, 6, 4, 3, 2, 2, 3, 4, 5, 5],
    [3, 4, 5, 6, 7, 6, 5, 3, 2, 2, 1]
  ];
  const HOLD = 22;
  const MOVE = 6;
  const frames = [];
  PRESETS.forEach((target, g) => {
    const from = PRESETS[(g + 2) % 3];
    for (let k = 0; k < HOLD + MOVE; k++) {
      const f = blank();
      const t = Math.min(1, k / MOVE);
      const ease = 1 - (1 - t) ** 3;
      PRESETS.forEach((_, i) => rect(f, 0, i * 3, 6, 1, i === g ? 4 : 1));
      target.forEach((v, i) => {
        const h = Math.round(from[i] + (v - from[i]) * ease);
        rect(f, 10 + i * 4, H - h, 3, h, 2);
        rect(f, 10 + i * 4, H - h, 3, 1, 4);
      });
      frames.push(f);
    }
  });
  return { frames, ms: 100, still: frames[12] };
}

/** Envanter: eşyalar farklı boyutlarda; tarama geçtikçe gerekli olanlar yanar. */
function lootScene() {
  const next = rng(23);
  const items = [];
  // Üç şerit (satır 0-1, 3, 5-6); bazı eşyalar iki şeride yayılır.
  const free = [0, 0, 0];
  const Y = [0, 3, 5];
  const HEIGHT = [2, 1, 2];
  while (Math.min(...free) < W) {
    const lane = free.indexOf(Math.min(...free));
    const x = free[lane];
    const tall = lane < 2 && free[lane + 1] === x && next() < 0.6;
    let w = 1 + Math.floor(next() * (tall ? 3 : 5));
    if (W - x - w < 2) w = W - x;
    const h = tall ? Y[lane + 1] + HEIGHT[lane + 1] - Y[lane] : HEIGHT[lane];
    items.push({ x, y: Y[lane], w, h, needed: next() < 0.4 });
    free[lane] = x + w + 1;
    if (tall) free[lane + 1] = x + w + 1;
  }
  const SWEEP = W + 4;
  const HOLD = 30;
  const frames = [];
  for (let k = 0; k < 10 + SWEEP + HOLD; k++) {
    const f = blank();
    const scan = k - 10;
    for (const o of items) rect(f, o.x, o.y, o.w, o.h, o.needed && scan >= o.x + o.w ? 4 : 1);
    if (scan >= 0 && scan < W) rect(f, scan, 0, 1, H, 3);
    frames.push(f);
  }
  return { frames, ms: 80, still: frames[10 + SWEEP + 5] };
}

/** Altı raf; vinç kutuları raflar arasında taşır, tur sonunda düzen başa döner. */
function warehouseScene() {
  const RACKS = 6;
  const slotX = (r, s) => r * 9 + 1 + s * 3;
  const slotY = (l) => 2 + l * 2;
  const next = rng(5);
  const key = (r, l, s) => r + ',' + l + ',' + s;
  const boxes = new Map();
  for (let r = 0; r < RACKS; r++) for (let l = 0; l < 2; l++) for (let s = 0; s < 2; s++) {
    if (next() < 0.7) boxes.set(key(r, l, s), true);
  }
  // Üst raftaki bir kutu boş yere, sonra sıradaki onun yerine: kapalı döngü.
  boxes.delete(key(4, 0, 1));
  boxes.set(key(0, 0, 1), true);
  boxes.set(key(2, 0, 0), true);
  boxes.set(key(5, 0, 0), true);
  const moves = [
    [[0, 0, 1], [4, 0, 1]], [[2, 0, 0], [0, 0, 1]], [[5, 0, 0], [2, 0, 0]], [[4, 0, 1], [5, 0, 0]]
  ];

  const frames = [];
  let craneX = slotX(4, 1);
  const draw = (cx, cy, carrying) => {
    const f = blank();
    for (let r = 0; r < RACKS; r++) {
      for (const y of [3, 5]) rect(f, r * 9, y, 8, 1, 1);
      rect(f, r * 9, 2, 1, 5, 1);
      rect(f, r * 9 + 7, 2, 1, 5, 1);
    }
    for (const b of boxes.keys()) {
      const [r, l, s] = b.split(',').map(Number);
      rect(f, slotX(r, s), slotY(l), 2, 1, 3);
    }
    if (carrying) rect(f, cx, cy, 2, 1, 4);
    else rect(f, cx, 0, 2, 1, 2);
    frames.push(f);
  };
  for (const [from, to] of moves) {
    const x0 = slotX(from[0], from[2]);
    const x1 = slotX(to[0], to[2]);
    while (craneX !== x0) { craneX += Math.sign(x0 - craneX); draw(craneX, 0, false); }
    boxes.delete(key(...from));
    for (const y of [2, 1, 0]) draw(craneX, y, true);
    while (craneX !== x1) { craneX += Math.sign(x1 - craneX); draw(craneX, 0, true); }
    for (const y of [1, 2, 2]) draw(craneX, y, true);
    boxes.set(key(...to), true);
  }
  return { frames, ms: 70, still: frames[20] };
}

/* ------------------------------------------------------------- veri çekme */

async function gql(query, variables) {
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + TOKEN,
          'Content-Type': 'application/json',
          'User-Agent': USER + '-profile-generator'
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
      const json = await res.json();
      if (json.errors && json.errors.length) {
        throw new Error(json.errors.map((e) => e.message).join('; '));
      }
      return json.data;
    } catch (err) {
      lastErr = err;
      console.warn('  GraphQL denemesi ' + attempt + ' başarısız: ' + err.message);
      const authFailed = /HTTP 401|HTTP 403|Bad credentials|requires authentication/i.test(err.message);
      if (authFailed && FALLBACK_TOKEN && TOKEN !== FALLBACK_TOKEN) {
        console.warn('  ! Tercih edilen token reddedildi; GITHUB_TOKEN ile yalnız public katkılar sayılacak.');
        TOKEN = FALLBACK_TOKEN;
        continue;
      }
      if (attempt < 4) await new Promise((r) => setTimeout(r, attempt * 2500));
    }
  }
  throw lastErr;
}

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

/** Son 53 haftanın GitHub'ın kendi hesapladığı renk seviyeleri. */
async function contributionYear() {
  const data = await gql(`
query($login:String!){
  user(login:$login){
    contributionsCollection{
      contributionCalendar{ weeks{ contributionDays{ weekday contributionLevel } } }
    }
  }
}`, { login: USER });
  if (!data.user) throw new Error('kullanıcı bulunamadı: ' + USER);
  const weeks = data.user.contributionsCollection.contributionCalendar.weeks.slice(-W);
  const f = blank();
  weeks.forEach((w, x) => w.contributionDays.forEach((d) =>
    put(f, x, d.weekday, LEVELS[d.contributionLevel])));
  return f;
}

/* -------------------------------------------------------------------- ana */

async function main() {
  const year = await contributionYear();
  const scenes = {
    name: [nameScene(year), 'One year of contributions rearranging into the name Alparslan Burhan'],
    motionclutch: [motionClutchScene(), 'A rolling buffer that joins the recording when record is pressed'],
    lanbeam: [lanBeamScene(), 'Four parallel streams filling the second computer'],
    fanpulse: [fanPulseScene(), 'A fan speeding up along a temperature curve'],
    sonar: [sonarScene(), 'Equaliser bands changing with the active game'],
    loot: [lootScene(), 'A stash where the needed items light up'],
    warehouse: [warehouseScene(), 'Boxes moving between warehouse racks']
  };

  const files = new Map();
  for (const [name, [scene, label]] of Object.entries(scenes)) {
    for (const [theme, colors] of Object.entries(THEMES)) {
      files.set(`assets/${name}-${theme}.svg`, render(scene, colors, label));
    }
  }

  await mkdir('assets', { recursive: true });
  for (const [rel, content] of files) await writeFile(path.join(process.cwd(), rel), content, 'utf8');
  console.log('✓ ' + files.size + ' dosya yazıldı');
}

main().catch((err) => {
  console.error('\n✗ Üretim başarısız, hiçbir dosya değiştirilmedi.');
  console.error(err.message);
  process.exit(1);
});
