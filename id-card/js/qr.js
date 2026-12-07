/**
 * Offline ISO 18004 QR Code (Versions 1-6, ECC Level M) & Code-39 Barcode Engine
 * Zero external dependencies — Canvas & SVG safe (no CORS / tainted canvas issues).
 */
(function (global) {
  'use strict';

  // GF(256) tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEcc(data, eccLen) {
    const gen = rsGeneratorPoly(eccLen);
    const res = new Uint8Array(data.length + eccLen);
    res.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const factor = res[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version specs for ECC Level M: [totalDataBytes, eccPerBlock, numBlocks, alignmentCoords]
  // Note: all versions 1..6 for Level M have uniform block sizes except V5/V6 which split evenly or near-evenly.
  const VERSION_SPECS_M = {
    1: { dataBytes: 16, eccPerBlock: 10, blocks: [16], align: [] },
    2: { dataBytes: 28, eccPerBlock: 16, blocks: [28], align: [6, 18] },
    3: { dataBytes: 44, eccPerBlock: 26, blocks: [44], align: [6, 22] },
    4: { dataBytes: 64, eccPerBlock: 18, blocks: [32, 32], align: [6, 26] },
    5: { dataBytes: 86, eccPerBlock: 24, blocks: [43, 43], align: [6, 30] },
    6: { dataBytes: 108, eccPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
    7: { dataBytes: 124, eccPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38] }
  };

  function encodeQrBytes(text) {
    const utf8 = new TextEncoder().encode(text);
    // Pick smallest version M (1..7) that fits 4-bit mode + 8-bit count + payload
    let version = 1;
    while (version <= 7) {
      const capBits = VERSION_SPECS_M[version].dataBytes * 8;
      const neededBits = 4 + 8 + utf8.length * 8;
      if (neededBits <= capBits) break;
      version++;
    }
    if (version > 7) {
      // Truncate cleanly if unusually long
      return encodeQrBytes(text.slice(0, 115));
    }

    const spec = VERSION_SPECS_M[version];
    const totalBits = spec.dataBytes * 8;
    const bits = [];

    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };

    // Byte mode: 0100
    pushBits(0b0100, 4);
    pushBits(utf8.length, 8);
    for (const b of utf8) pushBits(b, 8);

    // Terminator (up to 4 zero bits)
    const termLen = Math.min(4, totalBits - bits.length);
    pushBits(0, termLen);

    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    // Pack into bytes
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }

    // Pad bytes 0xEC, 0x11 alternating
    const pads = [0xec, 0x11];
    let p = 0;
    while (data.length < spec.dataBytes) {
      data.push(pads[p++ % 2]);
    }

    // Split into blocks & compute ECC
    const dataBlocks = [];
    const eccBlocks = [];
    let offset = 0;
    for (const len of spec.blocks) {
      const blk = Uint8Array.from(data.slice(offset, offset + len));
      offset += len;
      dataBlocks.push(blk);
      eccBlocks.push(rsComputeEcc(blk, spec.eccPerBlock));
    }

    // Interleave data codewords + ecc codewords
    const codewords = [];
    const maxDataLen = Math.max(...spec.blocks);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) codewords.push(blk[i]);
      }
    }
    for (let i = 0; i < spec.eccPerBlock; i++) {
      for (const ecc of eccBlocks) {
        codewords.push(ecc[i]);
      }
    }

    return { version, codewords, spec };
  }

  function buildQrMatrix(text) {
    const { version, codewords, spec } = encodeQrBytes(text);
    const size = version * 4 + 17;
    // matrix: -1 unset, 0 light, 1 dark; isFunc: true for reserved modules
    const matrix = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      matrix[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (row, col) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = row + dr;
          const c = col + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          const dark = dist !== 2 && dist <= 3;
          setFunc(r, c, dark);
        }
      }
    };

    const drawAlignment = (row, col) => {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(row + dr, col + dc, dist !== 1);
        }
      }
    };

    // Finders
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const coords = spec.align;
    for (let i = 0; i < coords.length; i++) {
      for (let j = 0; j < coords.length; j++) {
        const r = coords[i], c = coords[j];
        if (isFunc[r][c]) continue;
        drawAlignment(r, c);
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const dark = i % 2 === 0;
      if (!isFunc[6][i]) setFunc(6, i, dark);
      if (!isFunc[i][6]) setFunc(i, 6, dark);
    }

    // Dark module
    setFunc(size - 8, 8, true);

    // Reserve format areas
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }

    // Version 7 version-info reservation (18 bits)
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, dark);
        setFunc(b, a, dark);
      }
    }

    // Place data bits in upward/downward zigzag
    const dataBits = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b--) dataBits.push((cw >>> b) & 1);
    }

    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!isFunc[r][c]) {
            const bit = bitIdx < dataBits.length ? dataBits[bitIdx++] : 0;
            matrix[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    // Apply mask & evaluate penalty (0..7)
    const applyMask = (maskId) => {
      const m = matrix.map((row) => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (isFunc[r][c]) continue;
          let inv = false;
          switch (maskId) {
            case 0: inv = (r + c) % 2 === 0; break;
            case 1: inv = r % 2 === 0; break;
            case 2: inv = c % 3 === 0; break;
            case 3: inv = (r + c) % 3 === 0; break;
            case 4: inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
            case 5: inv = ((r * c) % 2 + (r * c) % 3) === 0; break;
            case 6: inv = (((r * c) % 2 + (r * c) % 3) % 2) === 0; break;
            case 7: inv = (((r + c) % 2 + (r * c) % 3) % 2) === 0; break;
          }
          if (inv) m[r][c] ^= 1;
        }
      }
      drawFormat(m, size, maskId);
      return m;
    };

    const drawFormat = (m, n, maskId) => {
      // ECC M = 00 (bits 14..13), Mask (bits 12..10), BCH(15,5) (bits 9..0), XOR 0x5412
      const data5 = (0b00 << 3) | maskId;
      let rem = data5;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const format = ((data5 << 10) | rem) ^ 0x5412;

      // Primary copy (around top-left finder): Bit 0 at m[0][8], Bit 14 at m[8][0]
      for (let i = 0; i <= 5; i++) m[i][8] = (format >>> i) & 1;
      m[7][8] = (format >>> 6) & 1;
      m[8][8] = (format >>> 7) & 1;
      m[8][7] = (format >>> 8) & 1;
      for (let i = 9; i < 15; i++) m[8][14 - i] = (format >>> i) & 1;

      // Secondary copy: Bits 0..7 along row 8 (top-right), Bits 8..14 along col 8 (bottom-left)
      for (let i = 0; i < 8; i++) m[8][n - 1 - i] = (format >>> i) & 1;
      for (let i = 8; i < 15; i++) m[n - 15 + i][8] = (format >>> i) & 1;
      m[n - 8][8] = 1;
    };

    const scoreMatrix = (m) => {
      let penalty = 0;
      let darkCount = 0;
      for (let r = 0; r < size; r++) {
        let runColor = m[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
          if (m[r][c] === runColor) {
            runLen++;
          } else {
            if (runLen >= 5) penalty += 3 + (runLen - 5);
            runColor = m[r][c];
            runLen = 1;
          }
        }
        if (runLen >= 5) penalty += 3 + (runLen - 5);
      }
      for (let c = 0; c < size; c++) {
        let runColor = m[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
          if (m[r][c] === runColor) {
            runLen++;
          } else {
            if (runLen >= 5) penalty += 3 + (runLen - 5);
            runColor = m[r][c];
            runLen = 1;
          }
        }
        if (runLen >= 5) penalty += 3 + (runLen - 5);
      }
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (m[r][c]) darkCount++;
          if (r < size - 1 && c < size - 1) {
            const sum = m[r][c] + m[r][c + 1] + m[r + 1][c] + m[r + 1][c + 1];
            if (sum === 0 || sum === 4) penalty += 3;
          }
        }
      }
      const k = Math.floor(Math.abs(darkCount * 20 - size * size * 10) / (size * size));
      penalty += k * 10;
      return penalty;
    };

    let bestMatrix = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const candidate = applyMask(mask);
      const score = scoreMatrix(candidate);
      if (score < bestScore) {
        bestScore = score;
        bestMatrix = candidate;
      }
    }
    return bestMatrix;
  }

  /**
   * Draws a QR code onto a Canvas 2D context at (x, y, size).
   */
  function drawQrToCanvas(ctx, text, x, y, drawSize, fg = '#0F2744', bg = '#FFFFFF') {
    const matrix = buildQrMatrix(text);
    const n = matrix.length;
    const quiet = 2;
    const total = n + quiet * 2;
    const cell = drawSize / total;

    ctx.fillStyle = bg;
    ctx.fillRect(x, y, drawSize, drawSize);

    ctx.fillStyle = fg;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          const px = x + (c + quiet) * cell;
          const py = y + (r + quiet) * cell;
          ctx.fillRect(px, py, Math.ceil(cell * 100) / 100 + 0.08, Math.ceil(cell * 100) / 100 + 0.08);
        }
      }
    }
  }

  /**
   * Builds crisp SVG markup for a QR code.
   */
  function renderQrSvg(text, fg = '#0F2744', bg = '#FFFFFF') {
    const matrix = buildQrMatrix(text);
    const n = matrix.length;
    const q = 2;
    const total = n + q * 2;
    let pathD = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          pathD += `M${c + q} ${r + q}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${pathD}" fill="${fg}"/></svg>`;
  }

  /**
   * Real Code-39 Barcode Engine (bars encoded cleanly as SVG & Canvas)
   */
  const CODE39_MAP = {
    '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
    '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
    '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
    'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
    'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
    'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
    'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
    'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
    'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
    '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
    '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn'
  };

  function encodeCode39Bars(rawText) {
    const clean = ('*' + String(rawText || 'NGI-2026-001').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '-') + '*');
    const bars = [];
    let x = 0;
    const narrow = 1;
    const wide = 2.6;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const pattern = CODE39_MAP[ch] || CODE39_MAP['-'];
      for (let j = 0; j < 9; j++) {
        const w = pattern[j] === 'w' ? wide : narrow;
        if (j % 2 === 0) {
          bars.push({ x, w });
        }
        x += w;
      }
      x += narrow; // inter-character gap
    }
    return { bars, totalWidth: x };
  }

  function renderBarcodeSvg(rawText, fg = '#0F2744') {
    const { bars, totalWidth } = encodeCode39Bars(rawText);
    const rects = bars.map((b) => `<rect x="${b.x.toFixed(2)}" y="0" width="${b.w.toFixed(2)}" height="32"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(2)} 32" preserveAspectRatio="none"><g fill="${fg}">${rects}</g></svg>`;
  }

  function drawBarcodeToCanvas(ctx, rawText, x, y, width, height, fg = '#0F2744') {
    const { bars, totalWidth } = encodeCode39Bars(rawText);
    const scaleX = width / totalWidth;
    ctx.fillStyle = fg;
    for (const b of bars) {
      ctx.fillRect(x + b.x * scaleX, y, b.w * scaleX, height);
    }
  }

  global.NextGenCodes = {
    buildQrMatrix,
    drawQrToCanvas,
    renderQrSvg,
    encodeCode39Bars,
    renderBarcodeSvg,
    drawBarcodeToCanvas
  };
})(window);
