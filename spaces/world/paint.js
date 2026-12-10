// 붓과 연필. 생각마다 얹는 그림을 수채화처럼 그림 (2D 캔버스 → 3D 공간에 세움)
const INK = '#4a4358';

// 같은 씨앗이면 늘 같은 그림
export function random(seed) {
  let s = 2166136261;
  for (const c of String(seed)) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; let t = s ^ (s >>> 13); t = Math.imul(t, 3266489909); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// 색 섞기. k = 1이면 b
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };

function brush(g, rnd) {
  const jit = k => (rnd() - .5) * k;
  // 점들을 부드럽게 이은 길. wob = 손 떨림
  function path(pts, closed, wob) {
    const p = pts.map(([x, y]) => [x + jit(wob), y + jit(wob)]), n = p.length;
    g.beginPath();
    if (closed) {
      g.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
      for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2); }
      g.closePath();
    } else {
      g.moveTo(...p[0]);
      for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      g.lineTo(...p[n - 1]);
    }
  }
  // 곧은 모서리는 점을 겹쳐 둠
  const sharp = pts => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return [p, p, p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]]; });
  function pencil(pts, { closed = true, w = 2.2, a = .7 } = {}) {
    g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round';
    for (const [k, al] of [[1, a], [2.4, a * .4]]) { path(pts, closed, k); g.globalAlpha = al; g.lineWidth = w * (k === 1 ? 1 : .6); g.stroke(); }
    g.globalAlpha = 1;
  }
  // 물감 한 번: 얇게 여러 겹, 가장자리는 진하게, 안에는 번진 자국
  function wash(pts, color, { line = true, solid = 1, w } = {}) {
    g.fillStyle = mix(color, '#ffffff', .22); g.globalAlpha = solid;
    path(pts, true, 1); g.fill();
    for (let i = 0; i < 3; i++) { path(pts, true, 5); g.globalAlpha = .2; g.fillStyle = color; g.fill(); }
    g.save();
    path(pts, true, 1); g.clip();
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0, big = Math.max(bw, bh);
    for (let i = 0; i < 9; i++) {
      const x = x0 + rnd() * bw, y = y0 + rnd() * bh, r = big * (.12 + rnd() * .3), m = g.createRadialGradient(x, y, 0, x, y, r);
      const c = rgb(i % 3 ? mix(color, '#5a4f86', .3) : '#ffffff').join();
      m.addColorStop(0, `rgba(${c},0)`); m.addColorStop(.72, `rgba(${c},${i % 3 ? .13 : .34})`); m.addColorStop(1, `rgba(${c},0)`);
      g.globalAlpha = 1; g.fillStyle = m; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    path(pts, true, 1); g.globalAlpha = .34; g.strokeStyle = mix(color, '#4d4472', .45); g.lineWidth = 7; g.stroke();
    g.restore();
    g.globalAlpha = 1;
    if (line) pencil(pts, { w });
  }
  const circle = (x, y, r, n = 10, ry = r) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.283) * r * 1.06, y + Math.sin(i / n * 6.283) * ry * 1.06]);
  return { g, rnd, jit, sharp, pencil, wash, circle };
}

// ── 바탕. 256×256 안에 그리고, 그림이 올라갈 높이(y)를 돌려줌 ──
const BASES = {
  // 떠 있는 섬
  island(b, color) {
    const { wash, pencil, jit } = b;
    const rock = mix('#a39bb5', color, .25);
    wash([[42, 158], [214, 158], [196, 186], [170, 204], [150, 232], [130, 244], [112, 226], [88, 208], [60, 188]], rock);
    for (const [x, y, l] of [[86, 182, 18], [120, 190, 30], [152, 180, 24], [132, 214, 14]]) pencil([[x, y], [x + 3 + jit(4), y + l / 2], [x + 1, y + l]], { closed: false, w: 1.4, a: .45 });
    wash([[30, 154], [60, 138], [108, 131], [150, 131], [198, 138], [226, 154], [206, 168], [168, 170], [140, 178], [104, 171], [62, 170]], color);
    return 152;
  },
  // 물감이 번진 생각 구름
  cloud(b, color) {
    b.wash([[40, 132], [46, 92], [84, 74], [112, 46], [152, 52], [172, 76], [210, 88], [222, 128], [206, 164], [170, 178], [140, 200], [102, 192], [66, 184]], color);
    b.pencil([[78, 168], [104, 180], [128, 176]], { closed: false, w: 1.3, a: .35 });
    b.pencil([[176, 96], [196, 106], [204, 124]], { closed: false, w: 1.3, a: .35 });
    return 164;
  },
};

// ── 얹는 그림. (x, y) = 바닥 가운데 ──
const MARKS = {
  none() {},
  forest({ wash, pencil }, x, y, c) {
    for (const [dx, dy, s, k] of [[-38, -2, .86, .16], [36, 0, .94, .3], [0, 4, 1.16, 0]]) {
      const X = x + dx, Y = y + dy;
      wash([[X - 4, Y], [X - 3, Y - 22 * s], [X + 4, Y - 22 * s], [X + 5, Y]], '#a28a8a', { w: 1.6 });
      wash([[X - 24 * s, Y - 26 * s], [X - 22 * s, Y - 48 * s], [X - 8 * s, Y - 72 * s], [X + 9 * s, Y - 72 * s], [X + 24 * s, Y - 48 * s], [X + 24 * s, Y - 26 * s], [X, Y - 16 * s]], mix(mix('#7fa98a', c, .25), '#5a6fa0', k));
      pencil([[X - 8 * s, Y - 40 * s], [X, Y - 34 * s], [X + 9 * s, Y - 42 * s]], { closed: false, w: 1.2, a: .4 });
    }
  },
  mountain({ wash, sharp, pencil }, x, y, c) {
    const peak = (X, Y, w, t, col) => {
      wash(sharp([[X - w, Y], [X - w * .42, Y - t * .62], [X, Y - t], [X + w * .5, Y - t * .55], [X + w, Y]]), col);
      wash(sharp([[X - w * .24, Y - t * .76], [X, Y - t], [X + w * .28, Y - t * .74], [X + w * .1, Y - t * .68], [X, Y - t * .76], [X - w * .1, Y - t * .67]]), '#f4f3fa', { w: 1.5 });
      pencil([[X + w * .2, Y - t * .5], [X + w * .34, Y - t * .3], [X + w * .3, Y - t * .14]], { closed: false, w: 1.3, a: .4 });
    };
    peak(x + 30, y, 44, 72, mix('#a8a6c9', c, .2)); peak(x - 16, y + 6, 54, 106, mix('#8f95bd', c, .18));
  },
  house({ wash, sharp, pencil }, x, y, c) {
    const one = (X, Y, s, roof) => {
      wash(sharp([[X - 24 * s, Y], [X - 24 * s, Y - 34 * s], [X + 24 * s, Y - 34 * s], [X + 24 * s, Y]]), '#efe9ee');
      wash(sharp([[X - 32 * s, Y - 32 * s], [X, Y - 66 * s], [X + 32 * s, Y - 32 * s]]), roof);
      wash(sharp([[X - 6 * s, Y], [X - 6 * s, Y - 18 * s], [X + 6 * s, Y - 18 * s], [X + 6 * s, Y]]), '#9c86a0', { w: 1.5 });
      pencil([[X + 13 * s, Y - 20 * s], [X + 19 * s, Y - 20 * s]], { closed: false, w: 3, a: .5 });
    };
    one(x + 32, y - 4, .8, mix('#8f9fca', c, .2)); one(x - 16, y + 6, 1.15, mix('#d98f8f', c, .12));
  },
  castle({ wash, sharp, pencil }, x, y, c) {
    const stone = '#dcd8e6', roof = mix('#8d83bb', c, .2);
    const tower = (X, w, t) => {
      wash(sharp([[X - w, y + 2], [X - w, y - t], [X + w, y - t], [X + w, y + 2]]), stone);
      wash(sharp([[X - w - 5, y - t + 2], [X, y - t - w * 2.6], [X + w + 5, y - t + 2]]), roof);
      pencil([[X, y - t + 14], [X, y - t + 22]], { closed: false, w: 3.4, a: .55 });
    };
    tower(x, 14, 74);
    wash(sharp([[x - 40, y + 4], [x - 40, y - 34], [x + 40, y - 34], [x + 40, y + 4]]), stone);
    for (let i = -2; i <= 2; i++) pencil([[x + i * 15 - 4, y - 34], [x + i * 15 - 4, y - 40], [x + i * 15 + 4, y - 40], [x + i * 15 + 4, y - 34]], { closed: false, w: 1.8 });
    tower(x - 42, 11, 48); tower(x + 42, 11, 48);
    wash([[x - 9, y + 5], [x - 10, y - 12], [x, y - 22], [x + 10, y - 12], [x + 9, y + 5]], '#86789e', { w: 1.7 });
  },
  tower({ wash, sharp, pencil }, x, y, c) {
    wash(sharp([[x - 19, y + 4], [x - 12, y - 76], [x + 12, y - 76], [x + 19, y + 4]]), '#f0ecf2');
    for (const [a, w] of [[10, 18.5], [44, 15.5]]) wash(sharp([[x - w, y - a], [x - w + 1.5, y - a - 16], [x + w - 1.5, y - a - 16], [x + w, y - a]]), mix('#dc8f95', c, .12), { w: 1.5 });
    wash(sharp([[x - 10, y - 76], [x - 10, y - 94], [x + 10, y - 94], [x + 10, y - 76]]), '#bfe0ea');
    wash(sharp([[x - 16, y - 93], [x, y - 112], [x + 16, y - 93]]), '#8d83bb');
    for (const s of [-1, 1]) for (const d of [-9, 0, 9]) pencil([[x + s * 20, y - 85 + d * .5], [x + s * 42, y - 85 + d * 1.5]], { closed: false, w: 1.5, a: .4 });
  },
  sea({ wash, sharp, pencil }, x, y) {
    wash([[x - 66, y - 4], [x - 30, y - 18], [x + 24, y - 18], [x + 66, y - 4], [x + 34, y + 12], [x - 32, y + 12]], '#8cbcdc');
    for (const [a, b] of [[-40, -2], [14, 4], [30, -8]]) pencil([[x + a, y + b], [x + a + 8, y + b - 5], [x + a + 16, y + b], [x + a + 24, y + b - 5]], { closed: false, w: 1.5, a: .5 });
    wash(sharp([[x - 24, y - 22], [x + 24, y - 22], [x + 15, y - 8], [x - 15, y - 8]]), '#b08f95');
    pencil([[x, y - 22], [x, y - 82]], { closed: false, w: 2.6 });
    wash(sharp([[x + 3, y - 78], [x + 30, y - 32], [x + 3, y - 28]]), '#f6f3f7'); wash(sharp([[x - 3, y - 72], [x - 24, y - 32], [x - 3, y - 28]]), '#e3b1b9');
  },
  person({ wash, circle, pencil }, x, y, c) {
    wash([[x - 26, y + 4], [x - 20, y - 34], [x - 10, y - 54], [x + 10, y - 54], [x + 20, y - 34], [x + 26, y + 4]], mix('#8f95c4', c, .3));
    wash(circle(x, y - 70, 18), '#f1dcd8');
    wash([[x - 19, y - 68], [x - 18, y - 88], [x, y - 95], [x + 18, y - 88], [x + 19, y - 70], [x + 8, y - 80], [x - 8, y - 79]], '#6f6480');
    pencil([[x - 7, y - 68], [x - 6.5, y - 66]], { closed: false, w: 3 }); pencil([[x + 7, y - 68], [x + 6.5, y - 66]], { closed: false, w: 3 });
  },
  heart({ wash, pencil }, x, y) {
    wash([[x, y], [x - 34, y - 32], [x - 40, y - 62], [x - 20, y - 78], [x, y - 58], [x + 20, y - 78], [x + 40, y - 62], [x + 34, y - 32]], '#df8fa2');
    pencil([[x - 26, y - 54], [x - 22, y - 63], [x - 14, y - 66]], { closed: false, w: 2, a: .4 });
  },
  star({ wash, sharp }, x, y) {
    wash(sharp(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 19 : 44, a = i / 10 * 6.283 - 1.571; return [x + Math.cos(a) * r, y - 42 + Math.sin(a) * r]; })), '#a9b4e4');
  },
  moon({ wash }, x, y) {
    wash([[x + 12, y - 84], [x - 18, y - 82], [x - 38, y - 56], [x - 34, y - 22], [x - 6, y - 2], [x + 26, y - 10], [x + 36, y - 22], [x + 10, y - 24], [x - 8, y - 44], [x - 4, y - 70]], '#b9b3e0');
  },
  fire({ wash }, x, y) {
    wash([[x - 4, y + 2], [x - 34, y - 14], [x - 32, y - 44], [x - 14, y - 58], [x - 6, y - 92], [x + 16, y - 66], [x + 22, y - 48], [x + 34, y - 36], [x + 28, y - 8]], '#e2908a');
    wash([[x, y], [x - 15, y - 12], [x - 12, y - 30], [x, y - 48], [x + 12, y - 28], [x + 14, y - 10]], '#f3cfc6', { w: 1.5 });
  },
  key({ wash, circle, sharp }, x, y) {
    wash(sharp([[x - 5, y - 46], [x + 5, y - 46], [x + 5, y - 14], [x + 22, y - 14], [x + 22, y - 4], [x + 5, y - 4], [x + 5, y + 4], [x - 5, y + 4]]), '#a3a0c4');
    wash(circle(x, y - 64, 23), '#a3a0c4'); wash(circle(x, y - 64, 9), '#f4f2f8', { w: 1.7 });
  },
  question({ wash, circle }, x, y) {
    wash([[x - 26, y - 58], [x - 24, y - 84], [x, y - 98], [x + 26, y - 84], [x + 26, y - 58], [x + 8, y - 40], [x + 7, y - 24], [x - 7, y - 24], [x - 7, y - 46], [x + 8, y - 62], [x + 6, y - 76], [x - 6, y - 78], [x - 12, y - 58]], '#a894cf');
    wash(circle(x, y - 6, 9), '#a894cf');
  },
};

const made = new Map();
// 생각 하나의 그림(캔버스). kind는 조금씩 다른 손맛 3가지
export function picture(base, mark, color, kind = 0) {
  const key = [base, mark, color, kind].join();
  if (!made.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const g = c.getContext('2d');
    g.scale(1.25, 1.25);
    const b = brush(g, random(key));
    const y = BASES[base](b, color);
    (MARKS[mark] ?? MARKS.none)(b, 128, y, color);
    // 종이 결: 물감에 작은 빈틈
    const img = g.getImageData(0, 0, 320, 320), r = random('grain' + kind);
    for (let i = 3; i < img.data.length; i += 4) if (img.data[i]) img.data[i] *= .95 + r() * .05;
    g.putImageData(img, 0, 0);
    made.set(key, c);
  }
  return made.get(key);
}
