// Kuaförüm Ali — bağımsız, çevrimdışı uyumlu QR kod üreticisi (Byte modu, ECC M, Versiyon 1–8)
// window.makeQR(text) -> boolean[][] (true = koyu modül)
(function (root) {
  // GF(256) poly 0x11d
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

  function rsGen(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const q = new Array(p.length + 1).fill(0);
      const r = EXP[i];
      for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= mul(p[j], r); }
      p = q;
    }
    return p;
  }
  function rsEncode(data, ecLen) {
    const gen = rsGen(ecLen), rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const f = data[i] ^ rem[0];
      rem.copyWithin(0, 1); rem[ecLen - 1] = 0;
      if (f) for (let j = 0; j < ecLen; j++) rem[j] ^= mul(gen[j + 1], f);
    }
    return rem;
  }

  // Versiyon 1..8, ECC M: [toplamVeriByte, ecHerBlok, grup1Blok, grup1Veri, grup2Blok, grup2Veri, alignPos[]]
  const VER = [
    null,
    [16,  10, 1, 16, 0, 0, []],
    [28,  16, 1, 28, 0, 0, [6, 18]],
    [44,  26, 1, 44, 0, 0, [6, 22]],
    [64,  18, 2, 32, 0, 0, [6, 26]],
    [86,  24, 2, 43, 0, 0, [6, 30]],
    [108, 16, 4, 27, 0, 0, [6, 34]],
    [124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [154, 22, 2, 38, 2, 39, [6, 24, 42]],
  ];

  // BCH(15,5) format bits for ECC M (00) + mask (0..7)
  const FMT_MASK = 0x5412;
  function formatBits(mask) {
    const d = (0b00 << 3) | mask;
    let r = d << 10;
    for (let i = 14; i >= 10; i--) if ((r >> i) & 1) r ^= 0x537 << (i - 10);
    return ((d << 10) | r) ^ FMT_MASK;
  }
  function versionBits(v) {
    let r = v << 12;
    for (let i = 17; i >= 12; i--) if ((r >> i) & 1) r ^= 0x1f25 << (i - 12);
    return (v << 12) | r;
  }

  function makeData(bytes, v) {
    const [cap, ecLen, g1n, g1d, g2n, g2d] = VER[v];
    const bits = [];
    const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    push(0b0100, 4); // Byte mode
    push(bytes.length, 8); // v1..9 uses 8-bit count
    for (const b of bytes) push(b, 8);
    const maxBits = cap * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length & 7) bits.push(0);
    const cw = new Uint8Array(cap);
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw[i >> 3] = b;
    }
    const pads = [0xec, 0x11];
    for (let i = bits.length >> 3, p = 0; i < cap; i++, p ^= 1) cw[i] = pads[p];

    const blocks = [], ecs = [];
    let pos = 0;
    for (let i = 0; i < g1n; i++) { const bl = cw.slice(pos, pos + g1d); blocks.push(bl); ecs.push(rsEncode(bl, ecLen)); pos += g1d; }
    for (let i = 0; i < g2n; i++) { const bl = cw.slice(pos, pos + g2d); blocks.push(bl); ecs.push(rsEncode(bl, ecLen)); pos += g2d; }

    const out = [];
    const maxD = Math.max(g1d, g2d);
    for (let i = 0; i < maxD; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
    for (let i = 0; i < ecLen; i++) for (const e of ecs) out.push(e[i]);
    return out;
  }

  function buildMatrix(v, codewords, mask) {
    const N = 17 + 4 * v;
    const m = Array.from({ length: N }, () => new Uint8Array(N));
    const fn = Array.from({ length: N }, () => new Uint8Array(N));
    const setFn = (r, c, val) => { m[r][c] = val ? 1 : 0; fn[r][c] = 1; };

    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
        const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(rr, cc, on);
      }
    };
    finder(0, 0); finder(0, N - 7); finder(N - 7, 0);

    for (let i = 8; i < N - 8; i++) { setFn(6, i, !(i & 1)); setFn(i, 6, !(i & 1)); }
    setFn(4 * v + 9, 8, 1); // dark module

    const ap = VER[v][6];
    for (const r0 of ap) for (const c0 of ap) {
      if (fn[r0][c0]) continue;
      for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
        const d = Math.max(Math.abs(r), Math.abs(c));
        setFn(r0 + r, c0 + c, d === 0 || d === 2);
      }
    }

    // reserve format info
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) setFn(8, i, 0); if (!fn[i][8]) setFn(i, 8, 0); }
    for (let i = 0; i < 8; i++) { if (!fn[8][N - 1 - i]) setFn(8, N - 1 - i, 0); if (!fn[N - 1 - i][8]) setFn(N - 1 - i, 8, 0); }

    if (v >= 7) {
      const vb = versionBits(v);
      for (let i = 0; i < 18; i++) {
        const bit = (vb >> i) & 1;
        const a = Math.floor(i / 3), b = i % 3;
        setFn(N - 11 + b, a, bit);
        setFn(a, N - 11 + b, bit);
      }
    }

    // place data bits
    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2 + (r * c) % 3) === 0,
      (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0,
      (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
    ][mask];

    let bitIdx = 0, up = true;
    const totalBits = codewords.length * 8;
    for (let c = N - 1; c > 0; c -= 2) {
      if (c === 6) c--;
      for (let i = 0; i < N; i++) {
        const r = up ? N - 1 - i : i;
        for (let dx = 0; dx < 2; dx++) {
          const cc = c - dx;
          if (fn[r][cc]) continue;
          let bit = 0;
          if (bitIdx < totalBits) bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
          m[r][cc] = maskFn(r, cc) ? (bit ^ 1) : bit;
        }
      }
      up = !up;
    }

    // write format bits
    const fb = formatBits(mask);
    for (let i = 0; i < 6; i++) m[8][i] = (fb >> (14 - i)) & 1;
    m[8][7] = (fb >> 8) & 1;
    m[8][8] = (fb >> 7) & 1;
    m[7][8] = (fb >> 6) & 1;
    for (let i = 0; i < 6; i++) m[5 - i][8] = (fb >> (5 - i)) & 1;
    for (let i = 0; i < 7; i++) m[N - 1 - i][8] = (fb >> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) m[8][N - 8 + i] = (fb >> (7 - i)) & 1;
    return m;
  }

  function penalty(m) {
    const N = m.length;
    let p = 0;
    for (let r = 0; r < N; r++) {
      let run = 1;
      for (let c = 1; c < N; c++) {
        if (m[r][c] === m[r][c - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      run = 1;
      for (let c = 1; c < N; c++) {
        if (m[c][r] === m[c - 1][r]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
    }
    for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {
      const s = m[r][c] + m[r][c + 1] + m[r + 1][c] + m[r + 1][c + 1];
      if (s === 0 || s === 4) p += 3;
    }
    return p;
  }

  root.makeQR = function (text) {
    const bytes = new TextEncoder().encode(String(text));
    let v = 0;
    for (let i = 1; i < VER.length; i++) if (bytes.length + 2 <= VER[i][0]) { v = i; break; }
    if (!v) throw new Error('QR kodu için bağlantı çok uzun.');
    const cw = makeData(bytes, v);
    let best = null, bestP = 1e9;
    for (let mask = 0; mask < 8; mask++) {
      const m = buildMatrix(v, cw, mask);
      const sc = penalty(m);
      if (sc < bestP) { bestP = sc; best = m; }
    }
    return best;
  };
})(typeof window !== 'undefined' ? window : globalThis);
