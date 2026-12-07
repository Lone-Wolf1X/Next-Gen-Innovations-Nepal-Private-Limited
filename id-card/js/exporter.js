/**
 * High-Resolution PNG Canvas Exporter & Vector Lanyard Artwork Engine
 * Renders 300+ DPI print-ready CR80 ID cards (Front & Back), 900mm Lanyard Strips, and Hanging Combo Mockups.
 */
(function (global) {
  'use strict';

  const LANYARD_THEMES = {
    'navy-circuit': {
      bg: '#0F2744',
      bg2: '#133259',
      accent: '#38BDF8',
      trim: '#DC2626',
      text: '#FFFFFF',
      subText: '#7DD3FC',
      logoVariant: 'dark'
    },
    'sky-corp': {
      bg: '#0284C7',
      bg2: '#0EA5E9',
      accent: '#E0F2FE',
      trim: '#0F2744',
      text: '#FFFFFF',
      subText: '#E0F2FE',
      logoVariant: 'white'
    },
    'crimson-edge': {
      bg: '#0B1628',
      bg2: '#162844',
      accent: '#38BDF8',
      trim: '#DC2626',
      text: '#FFFFFF',
      subText: '#FCA5A5',
      logoVariant: 'dark'
    }
  };

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function drawInitialsMonogram(ctx, cx, cy, name, color, fontPx) {
    const parts = String(name || 'NG').trim().split(/\s+/).filter(Boolean);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : (parts[0] || 'NG').slice(0, 2).toUpperCase();
    ctx.fillStyle = color;
    ctx.font = `800 ${fontPx}px "Space Grotesk", Outfit, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 4);
    ctx.textBaseline = 'alphabetic';
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = typeof r === 'number' ? { tl: r, tr: r, br: r, bl: r } : r;
    ctx.beginPath();
    ctx.moveTo(x + rad.tl, y);
    ctx.lineTo(x + w - rad.tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad.tr);
    ctx.lineTo(x + w, y + h - rad.br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad.br, y + h);
    ctx.lineTo(x + rad.bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad.bl);
    ctx.lineTo(x, y + rad.tl);
    ctx.quadraticCurveTo(x, y, x + rad.tl, y);
    ctx.closePath();
  }

  function loadImageFromSrc(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, align = 'center') {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? current + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    ctx.textAlign = align;
    let curY = y;
    for (const line of lines) {
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  /**
   * Generates print-ready SVG ribbon strip (aspect matches 900mm x widthMm).
   */
  function buildLanyardFlatSvg(side, state, showCutGuides = true) {
    const pal = LANYARD_THEMES[state.lanyardTheme] || LANYARD_THEMES['navy-circuit'];
    const widthMm = Number(state.lanyardWidth) || 20;
    const h = Math.round((widthMm / 20) * 120); // 15mm->90, 20mm->120, 25mm->150
    const w = 1800;
    const strapLabel = (state.lanyardText || "NEXT GEN  •  BUILD WHAT'S NEXT.").trim().toUpperCase();

    const iconRaw = global.NextGenBrand.getLogoSvg(pal.logoVariant, true)
      .replace(/<\/?svg[^>]*>/g, '');

    // Divide usable strip (90..1710 = 1620px) into 4 equal cells of 400px (+20px center fold gap):
    // Left half upright: [90..490], [490..890]
    // Right half rotated 180 deg around cell center so neck drape reads upright: [910..1310], [1310..1710]
    const cellW = 400;
    const cy = h / 2;
    const iconSize = h * 0.42;
    const iconScale = iconSize / 198;
    const iconBoxW = iconSize * 1.34;
    const availTextW = cellW - iconBoxW - 46;
    const maxFont = Math.round(h * 0.19);

    const cellPositions = [
      { x: 90, flipped: false, id: 0, text: side === 'front' ? strapLabel : 'NEXTGENINNOVATIONS.COM.NP' },
      { x: 490, flipped: false, id: 1, text: side === 'front' ? strapLabel : "BUILD WHAT'S NEXT.  •  NEPAL" },
      { x: 910, flipped: true, id: 2, text: side === 'front' ? strapLabel : 'NEXTGENINNOVATIONS.COM.NP' },
      { x: 1310, flipped: true, id: 3, text: side === 'front' ? strapLabel : "BUILD WHAT'S NEXT.  •  NEPAL" }
    ];

    const clipDefs = cellPositions
      .map((c) => `<clipPath id="cellClip_${side}_${c.id}"><rect x="${c.x + 4}" y="0" width="${cellW - 8}" height="${h}"/></clipPath>`)
      .join('');

    const units = cellPositions.map((c) => {
      const innerX = c.x + 18;
      const letterSp = c.text.length > 32 ? 0.5 : 0.9;
      const estFont = Math.floor((availTextW - c.text.length * letterSp) / Math.max(8, c.text.length * 0.72));
      const fontSize = Math.max(8, Math.min(maxFont, estFont));
      const gInner = `
        <g transform="translate(${innerX}, ${cy - iconSize / 2}) scale(${iconScale.toFixed(4)}) translate(-345, -362)">
          ${iconRaw}
        </g>
        <text x="${innerX + iconBoxW + 8}" y="${cy + fontSize * 0.35}"
              fill="${side === 'front' ? pal.text : pal.subText}"
              font-family="Space Grotesk, Outfit, Inter, Arial, sans-serif"
              font-weight="700" font-size="${fontSize}" letter-spacing="${letterSp}">${escapeXml(c.text)}</text>
      `;
      const content = c.flipped
        ? `<g transform="rotate(180 ${c.x + cellW / 2} ${cy})">${gInner}</g>`
        : gInner;
      return `<g clip-path="url(#cellClip_${side}_${c.id})">${content}</g>`;
    }).join('');

    const stitchGuides = showCutGuides
      ? `<g opacity="0.6">
           <rect x="0" y="0" width="84" height="${h}" fill="rgba(0,0,0,0.28)"/>
           <line x1="84" y1="0" x2="84" y2="${h}" stroke="#FFFFFF" stroke-width="1.5" stroke-dasharray="5 4"/>
           <rect x="${w - 84}" y="0" width="84" height="${h}" fill="rgba(0,0,0,0.28)"/>
           <line x1="${w - 84}" y1="0" x2="${w - 84}" y2="${h}" stroke="#FFFFFF" stroke-width="1.5" stroke-dasharray="5 4"/>
           <line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" stroke="${pal.accent}" stroke-width="2" stroke-dasharray="6 4"/>
         </g>`
      : '';

    const trimH = Math.max(4, Math.round(h * 0.065));

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        ${clipDefs}
        <linearGradient id="strapGrad_${side}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${pal.bg}"/>
          <stop offset="50%" stop-color="${pal.bg2}"/>
          <stop offset="100%" stop-color="${pal.bg}"/>
        </linearGradient>
        <pattern id="ribPattern_${side}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(255,255,255,0.06)" stroke-width="2"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#strapGrad_${side})"/>
      <rect width="${w}" height="${h}" fill="url(#ribPattern_${side})"/>
      <rect x="0" y="0" width="${w}" height="${trimH}" fill="${pal.trim}"/>
      <rect x="0" y="${h - trimH}" width="${w}" height="${trimH}" fill="${pal.trim}"/>
      <line x1="0" y1="${trimH + 4}" x2="${w}" y2="${trimH + 4}" stroke="${pal.accent}" stroke-width="1.2" opacity="0.5"/>
      <line x1="0" y1="${h - trimH - 4}" x2="${w}" y2="${h - trimH - 4}" stroke="${pal.accent}" stroke-width="1.2" opacity="0.5"/>
      ${units}
      ${stitchGuides}
    </svg>`;
  }

  /**
   * Builds realistic V-neck hanging lanyard + metal clip SVG.
   */
  function buildHangingStrapSvg(state) {
    const pal = LANYARD_THEMES[state.lanyardTheme] || LANYARD_THEMES['navy-circuit'];
    const widthMm = Number(state.lanyardWidth) || 20;
    const strapW = widthMm === 25 ? 42 : widthMm === 15 ? 28 : 34;
    const isSteel = (state.hookFinish || 'silver') === 'silver';
    const metalA = isSteel ? '#E2E8F0' : '#475569';
    const metalB = isSteel ? '#94A3B8' : '#1E293B';
    const metalBorder = isSteel ? '#475569' : '#0F172A';
    const labelText = "BUILD WHAT'S NEXT.";
    const subBrandText = 'NEXT GEN INNOVATIONS';

    const iconRaw = global.NextGenBrand.getLogoSvg(pal.logoVariant, true)
      .replace(/<\/?svg[^>]*>/g, '');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="270" viewBox="0 0 360 270" class="lanyard-strap-svg" aria-label="Next Gen Lanyard Strap with Swivel Clip">
      <defs>
        <linearGradient id="leftStrapG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${pal.bg}"/>
          <stop offset="100%" stop-color="${pal.bg2}"/>
        </linearGradient>
        <linearGradient id="rightStrapG" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${pal.bg2}"/>
          <stop offset="100%" stop-color="${pal.bg}"/>
        </linearGradient>
        <linearGradient id="metalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${metalB}"/>
          <stop offset="45%" stop-color="${metalA}"/>
          <stop offset="100%" stop-color="${metalB}"/>
        </linearGradient>
        <pattern id="strapWeave" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.08)" stroke-width="1.4"/>
        </pattern>
      </defs>

      <!-- Left Strap descending to clasp -->
      <g>
        <polygon points="${110 - strapW / 2},0 ${110 + strapW / 2},0 ${180 + strapW / 2},198 ${180 - strapW / 2},198" fill="url(#leftStrapG)"/>
        <polygon points="${110 - strapW / 2},0 ${110 + strapW / 2},0 ${180 + strapW / 2},198 ${180 - strapW / 2},198" fill="url(#strapWeave)"/>
        <line x1="${110 - strapW / 2 + 2}" y1="0" x2="${180 - strapW / 2 + 2}" y2="198" stroke="${pal.trim}" stroke-width="3"/>
        <g transform="translate(139, 86) rotate(70.5)">
          <g transform="translate(-74, -8.5) scale(0.072) translate(-345, -362)">${iconRaw}</g>
          <text x="-49" y="3.2" fill="${pal.text}" font-family="Space Grotesk, Inter, Arial, sans-serif" font-weight="700" font-size="9" letter-spacing="1.1">${escapeXml(subBrandText)}</text>
        </g>
      </g>

      <!-- Right Strap descending over left overlap -->
      <g>
        <polygon points="${250 - strapW / 2},0 ${250 + strapW / 2},0 ${180 + strapW / 2},198 ${180 - strapW / 2},198" fill="url(#rightStrapG)" stroke="rgba(15,39,68,0.22)" stroke-width="0.8"/>
        <polygon points="${250 - strapW / 2},0 ${250 + strapW / 2},0 ${180 + strapW / 2},198 ${180 - strapW / 2},198" fill="url(#strapWeave)"/>
        <line x1="${250 + strapW / 2 - 2}" y1="0" x2="${180 + strapW / 2 - 2}" y2="198" stroke="${pal.trim}" stroke-width="3"/>
        <g transform="translate(221, 86) rotate(-70.5)">
          <g transform="translate(-74, -8.5) scale(0.072) translate(-345, -362)">${iconRaw}</g>
          <text x="-49" y="3.2" fill="${pal.text}" font-family="Space Grotesk, Inter, Arial, sans-serif" font-weight="700" font-size="9.5" letter-spacing="1.2">${escapeXml(labelText)}</text>
        </g>
      </g>

      <!-- Folded Crimp Collar & Metal Rivet -->
      <rect x="159" y="182" width="42" height="24" rx="5" fill="${pal.bg}" stroke="${pal.accent}" stroke-width="1.2"/>
      <rect x="156" y="198" width="48" height="10" rx="3" fill="url(#metalGrad)" stroke="${metalBorder}" stroke-width="1"/>
      <circle cx="180" cy="191" r="4.5" fill="url(#metalGrad)" stroke="${metalBorder}" stroke-width="1"/>

      <!-- Swivel Ring & Lobster J-Hook Clasp -->
      <rect x="172" y="208" width="16" height="12" rx="4" fill="url(#metalGrad)" stroke="${metalBorder}" stroke-width="1.1"/>
      <rect x="175" y="218" width="10" height="10" rx="3" fill="${metalB}" stroke="${metalBorder}" stroke-width="0.9"/>
      <path d="M174 228 C166 228 164 252 174 260 C180 265 186 265 189 258 C192 250 189 242 184 242 C180 242 179 251 180 256 C181 259 175 259 174 253 C172 246 175 234 180 234 L186 234 L186 228 Z"
            fill="url(#metalGrad)" stroke="${metalBorder}" stroke-width="1.2"/>
    </svg>`;
  }

  /**
   * Renders Front of ID Card onto a high-res HTML5 Canvas.
   */
  async function renderFrontCanvas(state, width = 1080, height = 1712) {
    const isLandscape = state.orientation === 'landscape';
    const w = isLandscape ? 1712 : width;
    const h = isLandscape ? 1080 : height;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const isNavy = state.cardTheme === 'navy';
    const isMinimal = state.cardTheme === 'minimal';

    // Clip card outer rounded rectangle
    roundedRectPath(ctx, 0, 0, w, h, 48);
    ctx.clip();

    // Base fill
    ctx.fillStyle = isNavy ? '#0F2744' : '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Subtle micro dot grid pattern
    ctx.fillStyle = isNavy ? 'rgba(56,189,248,0.12)' : 'rgba(2,132,199,0.08)';
    for (let gx = 40; gx < w; gx += 46) {
      for (let gy = 40; gy < h; gy += 46) {
        ctx.beginPath();
        ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const logoVariant = isMinimal ? 'light' : 'dark';
    const logoImg = await global.NextGenBrand.loadLogoImage(logoVariant, true);
    const photoImg = await loadImageFromSrc(state.photo);

    if (!isLandscape) {
      // ---------- PORTRAIT LAYOUT ----------
      if (isMinimal) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, 290);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(0, 286, w, 10);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(w * 0.65, 286, w * 0.35, 10);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, 340);
        if (isNavy) {
          grad.addColorStop(0, '#091A30');
          grad.addColorStop(0.55, '#0F2744');
          grad.addColorStop(1, '#0284C7');
        } else {
          grad.addColorStop(0, '#0F2744');
          grad.addColorStop(0.62, '#0284C7');
          grad.addColorStop(1, '#38BDF8');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, 305);
        ctx.lineTo(w / 2, 360);
        ctx.lineTo(0, 305);
        ctx.closePath();
        ctx.fill();

        // Crimson chevron stripe below header
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(w * 0.12, 326);
        ctx.lineTo(w / 2, 368);
        ctx.lineTo(w * 0.88, 326);
        ctx.stroke();
      }

      // Company lockup in header
      const topY = state.showPunchSlot ? 148 : 98;
      if (logoImg) {
        const lw = 115;
        const lh = lw * (198 / 265);
        ctx.drawImage(logoImg, 180, topY - lh / 2, lw, lh);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = isMinimal ? '#0F2744' : '#FFFFFF';
      ctx.font = '700 44px "Space Grotesk", Outfit, Arial, sans-serif';
      ctx.fillText('NEXT GEN INNOVATIONS', 320, topY - 4);
      ctx.font = '500 28px Inter, Arial, sans-serif';
      ctx.fillStyle = isMinimal ? '#0284C7' : 'rgba(255,255,255,0.88)';
      ctx.fillText('Nepal Private Limited', 320, topY + 34);

      // Staff Photo Avatar Ring
      const cx = w / 2;
      const cy = 578;
      const ringSize = 370;
      const isRounded = state.photoShape === 'rounded';
      const ringGrad = ctx.createLinearGradient(cx - 185, cy - 185, cx + 185, cy + 185);
      ringGrad.addColorStop(0, '#38BDF8');
      ringGrad.addColorStop(0.7, '#0284C7');
      ringGrad.addColorStop(1, '#0F2744');

      ctx.save();
      ctx.shadowColor = 'rgba(2,132,199,0.28)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = ringGrad;
      if (isRounded) {
        roundedRectPath(ctx, cx - ringSize / 2, cy - ringSize / 2, ringSize, ringSize, 62);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, ringSize / 2, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();

      // White inner frame
      const innerSize = ringSize - 24;
      ctx.save();
      if (isRounded) {
        roundedRectPath(ctx, cx - innerSize / 2, cy - innerSize / 2, innerSize, innerSize, 52);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, innerSize / 2, 0, Math.PI * 2);
      }
      ctx.clip();

      ctx.fillStyle = isNavy ? '#163650' : '#E0F2FE';
      ctx.fillRect(cx - innerSize / 2, cy - innerSize / 2, innerSize, innerSize);

      if (photoImg) {
        const baseScale = Math.max(innerSize / photoImg.naturalWidth, innerSize / photoImg.naturalHeight);
        const drawW = photoImg.naturalWidth * baseScale;
        const drawH = photoImg.naturalHeight * baseScale;
        const zoom = (Number(state.photoZoom) || 100) / 100;
        const tx = ((Number(state.photoPosX) || 0) / 100) * innerSize;
        const ty = ((Number(state.photoPosY) || 0) / 100) * innerSize;
        ctx.translate(cx + tx, cy + ty);
        ctx.scale(zoom, zoom);
        ctx.drawImage(photoImg, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        drawInitialsMonogram(ctx, cx, cy, state.staffName, isNavy ? '#7DD3FC' : '#0284C7', 116);
      }
      ctx.restore();

      // White border stroke inside avatar ring
      ctx.strokeStyle = isNavy ? '#0F2744' : '#FFFFFF';
      ctx.lineWidth = 10;
      if (isRounded) {
        roundedRectPath(ctx, cx - innerSize / 2, cy - innerSize / 2, innerSize, innerSize, 52);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, innerSize / 2, 0, Math.PI * 2);
      }
      ctx.stroke();

      // Department pill
      const dept = (state.department || 'ENGINEERING & IT').toUpperCase();
      ctx.font = '700 26px "JetBrains Mono", monospace';
      const pillW = Math.min(w - 140, ctx.measureText(dept).width + 64);
      const pillY = 810;
      ctx.fillStyle = isNavy ? 'rgba(56,189,248,0.18)' : '#E0F2FE';
      roundedRectPath(ctx, cx - pillW / 2, pillY, pillW, 54, 27);
      ctx.fill();
      ctx.strokeStyle = isNavy ? 'rgba(56,189,248,0.45)' : '#BAE6FD';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = isNavy ? '#7DD3FC' : '#0284C7';
      ctx.textAlign = 'center';
      ctx.fillText(dept, cx, pillY + 36);

      // Employee Name
      const empName = (state.staffName || 'Employee Name').trim();
      const nameFontSize = empName.length > 26 ? 48 : empName.length > 18 ? 56 : 68;
      const lineH = Math.round(nameFontSize * 1.14);
      ctx.fillStyle = isNavy ? '#FFFFFF' : '#0F2744';
      ctx.font = `700 ${nameFontSize}px "Space Grotesk", Outfit, Arial, sans-serif`;
      const afterNameY = drawWrappedText(ctx, empName, cx, 940, w - 120, lineH, 'center');

      // Designation
      const desigY = Math.max(afterNameY + 10, 1018);
      ctx.fillStyle = isNavy ? '#38BDF8' : '#0284C7';
      ctx.font = '600 34px Inter, Arial, sans-serif';
      const afterDesigY = drawWrappedText(ctx, state.designation || 'Software Engineer', cx, desigY, w - 120, 44, 'center');

      // Identity Details Box
      const boxX = 76;
      const boxY = Math.min(1210, Math.max(1130, afterDesigY + 40));
      const boxW = w - 152;
      const boxH = 315;
      ctx.fillStyle = isNavy ? 'rgba(255,255,255,0.06)' : '#F0F9FF';
      roundedRectPath(ctx, boxX, boxY, boxW, boxH, 32);
      ctx.fill();
      ctx.strokeStyle = isNavy ? 'rgba(56,189,248,0.28)' : '#BAE6FD';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Staff ID row inside box
      ctx.textAlign = 'left';
      ctx.fillStyle = isNavy ? '#94A3B8' : '#64748B';
      ctx.font = '700 24px Inter, Arial, sans-serif';
      ctx.fillText('STAFF ID', boxX + 42, boxY + 86);

      ctx.textAlign = 'right';
      ctx.fillStyle = isNavy ? '#38BDF8' : '#0369A1';
      ctx.font = '700 44px "JetBrains Mono", monospace';
      ctx.fillText((state.staffId || 'NGI-2026-001').toUpperCase(), boxX + boxW - 42, boxY + 90);

      // Dashed divider
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = isNavy ? 'rgba(56,189,248,0.3)' : '#BAE6FD';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(boxX + 38, boxY + 132);
      ctx.lineTo(boxX + boxW - 38, boxY + 132);
      ctx.stroke();
      ctx.restore();

      // Blood Group & Valid Thru columns
      ctx.textAlign = 'left';
      ctx.fillStyle = isNavy ? '#94A3B8' : '#64748B';
      ctx.font = '700 22px Inter, Arial, sans-serif';
      ctx.fillText('BLOOD GROUP', boxX + 42, boxY + 190);
      ctx.fillText('VALID THRU', boxX + boxW / 2 + 20, boxY + 190);

      ctx.fillStyle = '#DC2626';
      ctx.font = '700 38px "Space Grotesk", Arial, sans-serif';
      ctx.fillText(state.bloodGroup || 'O+', boxX + 42, boxY + 248);

      ctx.fillStyle = isNavy ? '#F8FAFC' : '#0F2744';
      ctx.font = '700 36px "Space Grotesk", Arial, sans-serif';
      ctx.fillText(state.validThru || 'DEC 2028', boxX + boxW / 2 + 20, boxY + 248);

      // Bottom Footer Strip
      ctx.fillStyle = isNavy ? '#091A30' : '#0F2744';
      ctx.fillRect(0, h - 122, w, 122);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(0, h - 126, w, 6);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 26px Inter, Arial, sans-serif';
      ctx.fillText('nextgeninnovations.com.np', 64, h - 50);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 26px Inter, Arial, sans-serif';
      ctx.fillText('LALITPUR, NEPAL', w - 64, h - 50);
    } else {
      // ---------- LANDSCAPE LAYOUT (1712 x 1080) ----------
      const sideGrad = ctx.createLinearGradient(0, 0, 580, h);
      sideGrad.addColorStop(0, '#0F2744');
      sideGrad.addColorStop(1, '#0284C7');
      ctx.fillStyle = sideGrad;
      ctx.fillRect(0, 0, 580, h);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(580, 0, 10, h);

      // Avatar in left pane
      const cx = 290;
      const cy = 430;
      const innerSize = 350;
      const isRounded = state.photoShape === 'rounded';
      ctx.save();
      ctx.fillStyle = '#38BDF8';
      if (isRounded) roundedRectPath(ctx, cx - 187, cy - 187, 374, 374, 58);
      else { ctx.beginPath(); ctx.arc(cx, cy, 187, 0, Math.PI * 2); }
      ctx.fill();

      if (isRounded) roundedRectPath(ctx, cx - 175, cy - 175, innerSize, innerSize, 48);
      else { ctx.beginPath(); ctx.arc(cx, cy, innerSize / 2, 0, Math.PI * 2); }
      ctx.clip();
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(cx - 175, cy - 175, innerSize, innerSize);
      if (photoImg) {
        const baseScale = Math.max(innerSize / photoImg.naturalWidth, innerSize / photoImg.naturalHeight);
        const drawW = photoImg.naturalWidth * baseScale;
        const drawH = photoImg.naturalHeight * baseScale;
        const zoom = (Number(state.photoZoom) || 100) / 100;
        const tx = ((Number(state.photoPosX) || 0) / 100) * innerSize;
        const ty = ((Number(state.photoPosY) || 0) / 100) * innerSize;
        ctx.translate(cx + tx, cy + ty);
        ctx.scale(zoom, zoom);
        ctx.drawImage(photoImg, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        drawInitialsMonogram(ctx, cx, cy, state.staffName, '#0284C7', 112);
      }
      ctx.restore();

      // Staff ID pill under left photo
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundedRectPath(ctx, 85, 670, 410, 96, 22);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#BAE6FD';
      ctx.font = '700 22px Inter, Arial, sans-serif';
      ctx.fillText('STAFF ID', cx, 706);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 38px "JetBrains Mono", monospace';
      ctx.fillText((state.staffId || 'NGI-2026-001').toUpperCase(), cx, 750);

      // Right pane company header (positioned below punch slot clearance)
      const rLogo = await global.NextGenBrand.loadLogoImage(isNavy ? 'dark' : 'light', true);
      if (rLogo) ctx.drawImage(rLogo, 650, 128, 92, 69);
      ctx.textAlign = 'left';
      ctx.fillStyle = isNavy ? '#FFFFFF' : '#0F2744';
      ctx.font = '700 38px "Space Grotesk", Outfit, Arial, sans-serif';
      ctx.fillText('NEXT GEN INNOVATIONS', 762, 156);
      ctx.fillStyle = isNavy ? '#38BDF8' : '#0284C7';
      ctx.font = '600 25px Inter, Arial, sans-serif';
      ctx.fillText('Nepal Private Limited', 762, 190);

      // Department badge
      const dept = (state.department || 'ENGINEERING & IT').toUpperCase();
      ctx.font = '700 24px "JetBrains Mono", monospace';
      const pW = ctx.measureText(dept).width + 52;
      ctx.fillStyle = isNavy ? 'rgba(56,189,248,0.18)' : '#E0F2FE';
      roundedRectPath(ctx, 650, 240, pW, 50, 25);
      ctx.fill();
      ctx.fillStyle = isNavy ? '#7DD3FC' : '#0284C7';
      ctx.fillText(dept, 676, 273);

      // Name & Role
      ctx.fillStyle = isNavy ? '#FFFFFF' : '#0F2744';
      ctx.font = '700 70px "Space Grotesk", Outfit, Arial, sans-serif';
      ctx.fillText((state.staffName || 'Employee Name').trim(), 650, 395);

      ctx.fillStyle = isNavy ? '#38BDF8' : '#0284C7';
      ctx.font = '600 40px Inter, Arial, sans-serif';
      ctx.fillText(state.designation || 'Software Engineer', 650, 458);

      // Bottom metadata grid on right
      ctx.fillStyle = isNavy ? 'rgba(255,255,255,0.06)' : '#F0F9FF';
      roundedRectPath(ctx, 650, 560, 990, 250, 28);
      ctx.fill();
      ctx.strokeStyle = isNavy ? 'rgba(56,189,248,0.28)' : '#BAE6FD';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = isNavy ? '#94A3B8' : '#64748B';
      ctx.font = '700 22px Inter, Arial, sans-serif';
      ctx.fillText('BLOOD GROUP', 700, 625);
      ctx.fillText('VALID THRU', 1000, 625);
      ctx.fillText('CONTACT', 1320, 625);

      ctx.fillStyle = '#DC2626';
      ctx.font = '700 38px "Space Grotesk", Arial, sans-serif';
      ctx.fillText(state.bloodGroup || 'O+', 700, 682);

      ctx.fillStyle = isNavy ? '#FFFFFF' : '#0F2744';
      ctx.fillText(state.validThru || 'DEC 2028', 1000, 682);

      ctx.font = '600 30px "JetBrains Mono", monospace';
      ctx.fillText(state.phone || '+977-9852860110', 1320, 680);

      // Footer
      ctx.fillStyle = '#091A30';
      ctx.fillRect(0, h - 105, w, 105);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(0, h - 109, w, 6);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 26px Inter, Arial, sans-serif';
      ctx.fillText('nextgeninnovations.com.np', 64, h - 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7DD3FC';
      ctx.fillText('Mahalaxmi-5, Lalitpur, Nepal', w - 64, h - 42);
    }

    // Punch Slot Die-cut Marker at Top Center
    if (state.showPunchSlot) {
      ctx.fillStyle = '#E2E8F0';
      roundedRectPath(ctx, w / 2 - 96, 40, 192, 38, 19);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,39,68,0.35)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    return canvas;
  }

  /**
   * Renders Back of ID Card onto a high-res HTML5 Canvas.
   */
  async function renderBackCanvas(state, width = 1080, height = 1712) {
    const isLandscape = state.orientation === 'landscape';
    const w = isLandscape ? 1712 : width;
    const h = isLandscape ? 1080 : height;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const isNavy = state.cardTheme === 'navy';

    roundedRectPath(ctx, 0, 0, w, h, 48);
    ctx.clip();

    ctx.fillStyle = isNavy ? '#0F2744' : '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Top Header Band
    ctx.fillStyle = isNavy ? '#091A30' : '#0F2744';
    ctx.fillRect(0, 0, w, isLandscape ? 200 : 250);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, isLandscape ? 196 : 246, w, 10);

    const headerCenterY = (state.showPunchSlot ? 145 : 108);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px "Space Grotesk", Outfit, Arial, sans-serif';
    ctx.fillText('NEXT GEN INNOVATIONS NEPAL PVT. LTD.', w / 2, headerCenterY);
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 26px Inter, Arial, sans-serif';
    ctx.fillText('नेक्स्ट जेन इनोभेसनस् नेपाल प्रा. लि.', w / 2, headerCenterY + 44);

    const qrPayload = buildQrPayload(state);

    if (!isLandscape) {
      // QR Container Box
      const qrBoxSize = 400;
      const qrX = w / 2 - qrBoxSize / 2;
      const qrY = 330;
      ctx.fillStyle = '#FFFFFF';
      roundedRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize + 64, 34);
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 4;
      ctx.stroke();

      global.NextGenCodes.drawQrToCanvas(ctx, qrPayload, qrX + 34, qrY + 26, qrBoxSize - 68, '#0F2744', '#FFFFFF');
      ctx.fillStyle = '#0284C7';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText('SCAN TO VERIFY STAFF ID', w / 2, qrY + qrBoxSize + 38);

      // Official Details
      ctx.fillStyle = isNavy ? '#CBD5E1' : '#334155';
      ctx.font = '700 28px Inter, Arial, sans-serif';
      ctx.fillText('Reg No: 389207/82/83   |   PAN: 623585229', w / 2, 875);
      ctx.font = '500 28px Inter, Arial, sans-serif';
      ctx.fillText('Mahalaxmi-5, Lalitpur, Nepal', w / 2, 922);
      ctx.fillText(`Tel: ${state.phone || '+977-9852860110'}`, w / 2, 968);
      ctx.fillText('info@nextgeninnovations.com.np', w / 2, 1014);

      // Disclaimer card
      ctx.fillStyle = isNavy ? 'rgba(255,255,255,0.06)' : '#F0F9FF';
      roundedRectPath(ctx, 84, 1070, w - 168, 175, 24);
      ctx.fill();
      ctx.strokeStyle = isNavy ? 'rgba(56,189,248,0.28)' : '#BAE6FD';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = isNavy ? '#CBD5E1' : '#475569';
      ctx.font = '500 24px Inter, Arial, sans-serif';
      drawWrappedText(
        ctx,
        'This card is official property of Next Gen Innovations Nepal Pvt. Ltd. If found, please return to our Lalitpur office or call HR.',
        w / 2,
        1120,
        w - 230,
        36,
        'center'
      );

      // Issuing Authority & Holder signature lines
      ctx.fillStyle = isNavy ? '#7DD3FC' : '#0284C7';
      ctx.font = 'italic 600 44px Georgia, serif';
      ctx.fillText('NextGen Auth.', w - 250, 1365);

      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(96, 1385);
      ctx.lineTo(410, 1385);
      ctx.moveTo(w - 410, 1385);
      ctx.lineTo(w - 96, 1385);
      ctx.stroke();

      ctx.fillStyle = isNavy ? '#94A3B8' : '#64748B';
      ctx.font = '600 22px Inter, Arial, sans-serif';
      ctx.fillText('Card Holder Signature', 253, 1418);
      ctx.fillText('Authorized Signatory', w - 253, 1418);

      // Barcode Strip
      if (state.showBarcode) {
        ctx.fillStyle = '#FFFFFF';
        roundedRectPath(ctx, 84, 1465, w - 168, 145, 20);
        ctx.fill();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 3;
        ctx.stroke();
        global.NextGenCodes.drawBarcodeToCanvas(ctx, state.staffId || 'NGI-2026-001', 150, 1488, w - 300, 68, '#0F2744');
        ctx.fillStyle = '#0F2744';
        ctx.font = '700 24px "JetBrains Mono", monospace';
        ctx.fillText((state.staffId || 'NGI-2026-001').toUpperCase(), w / 2, 1592);
      }

      // Bottom crimson+sky ribbon + slogan
      ctx.fillStyle = '#0F2744';
      ctx.fillRect(0, h - 72, w, 72);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, h - 78, w * 0.35, 8);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(w * 0.35, h - 78, w * 0.65, 8);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 22px "Space Grotesk", Arial, sans-serif';
      ctx.fillText("BUILD WHAT'S NEXT.   •   nextgeninnovations.com.np", w / 2, h - 28);
    } else {
      // LANDSCAPE BACK
      const qrBoxSize = 440;
      const qrX = w - qrBoxSize - 90;
      const qrY = 270;
      ctx.fillStyle = '#FFFFFF';
      roundedRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize + 64, 32);
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 4;
      ctx.stroke();
      global.NextGenCodes.drawQrToCanvas(ctx, qrPayload, qrX + 36, qrY + 26, qrBoxSize - 72, '#0F2744', '#FFFFFF');
      ctx.fillStyle = '#0284C7';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText('SCAN TO VERIFY', qrX + qrBoxSize / 2, qrY + qrBoxSize + 36);

      ctx.textAlign = 'left';
      ctx.fillStyle = isNavy ? '#CBD5E1' : '#334155';
      ctx.font = '700 28px Inter, Arial, sans-serif';
      ctx.fillText('Reg No: 389207/82/83  |  PAN: 623585229', 88, 305);
      ctx.font = '500 28px Inter, Arial, sans-serif';
      ctx.fillText('Mahalaxmi Nagarpalika-5, Lalitpur, Nepal', 88, 355);
      ctx.fillText(`Tel: ${state.phone || '+977-9852860110'}  •  info@nextgeninnovations.com.np`, 88, 405);

      ctx.fillStyle = isNavy ? 'rgba(255,255,255,0.06)' : '#F0F9FF';
      roundedRectPath(ctx, 88, 455, 1020, 155, 24);
      ctx.fill();
      ctx.fillStyle = isNavy ? '#CBD5E1' : '#475569';
      ctx.font = '500 24px Inter, Arial, sans-serif';
      drawWrappedText(
        ctx,
        'This identification card remains the property of Next Gen Innovations Nepal Pvt. Ltd. If found, please return to the office or contact HR immediately.',
        120,
        508,
        950,
        36,
        'left'
      );

      if (state.showBarcode) {
        ctx.fillStyle = '#FFFFFF';
        roundedRectPath(ctx, 88, 660, 620, 130, 18);
        ctx.fill();
        global.NextGenCodes.drawBarcodeToCanvas(ctx, state.staffId || 'NGI-2026-001', 120, 680, 556, 58, '#0F2744');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0F2744';
        ctx.font = '700 22px "JetBrains Mono", monospace';
        ctx.fillText((state.staffId || 'NGI-2026-001').toUpperCase(), 398, 774);
      }

      ctx.fillStyle = isNavy ? '#7DD3FC' : '#0284C7';
      ctx.textAlign = 'center';
      ctx.font = 'italic 600 40px Georgia, serif';
      ctx.fillText('NextGen Auth.', 920, 725);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(760, 745);
      ctx.lineTo(1080, 745);
      ctx.stroke();
      ctx.fillStyle = isNavy ? '#94A3B8' : '#64748B';
      ctx.font = '600 22px Inter, Arial, sans-serif';
      ctx.fillText('Authorized Signatory', 920, 778);

      ctx.fillStyle = '#0F2744';
      ctx.fillRect(0, h - 72, w, 72);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, h - 78, w * 0.35, 8);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(w * 0.35, h - 78, w * 0.65, 8);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 22px "Space Grotesk", Arial, sans-serif';
      ctx.fillText("BUILD WHAT'S NEXT.   •   nextgeninnovations.com.np", w / 2, h - 28);
    }

    if (state.showPunchSlot) {
      ctx.fillStyle = '#E2E8F0';
      roundedRectPath(ctx, w / 2 - 96, 40, 192, 38, 19);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,39,68,0.35)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    return canvas;
  }

  function buildQrPayload(state) {
    const id = (state.staffId || 'NGI-2026-001').trim().toUpperCase();
    const name = (state.staffName || 'Staff').trim();
    return `NGI|${id}|${name}|${state.designation || 'Staff'}|nextgeninnovations.com.np`;
  }

  function downloadCanvas(canvas, filename) {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async function exportIdFrontPng(state) {
    const canvas = await renderFrontCanvas(state);
    const idSlug = (state.staffId || 'STAFF').replace(/[^A-Za-z0-9_-]/g, '_');
    downloadCanvas(canvas, `NextGen_ID_Front_${idSlug}.png`);
  }

  async function exportIdBackPng(state) {
    const canvas = await renderBackCanvas(state);
    const idSlug = (state.staffId || 'STAFF').replace(/[^A-Za-z0-9_-]/g, '_');
    downloadCanvas(canvas, `NextGen_ID_Back_${idSlug}.png`);
  }

  async function renderFrontBackSheetCanvas(state) {
    const front = await renderFrontCanvas(state);
    const back = await renderBackCanvas(state);
    const gap = 80;
    const pad = 90;
    const headerH = 140;
    const sheet = document.createElement('canvas');
    sheet.width = front.width + back.width + gap + pad * 2;
    sheet.height = Math.max(front.height, back.height) + pad * 2 + headerH;
    const ctx = sheet.getContext('2d');

    ctx.fillStyle = '#F0F9FF';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.fillStyle = '#0F2744';
    ctx.font = '700 44px "Space Grotesk", Arial, sans-serif';
    ctx.fillText(`NEXT GEN INNOVATIONS — STAFF ID SHEET (${(state.staffId || '').toUpperCase()})`, pad, 95);

    ctx.drawImage(front, pad, pad + headerH);
    ctx.drawImage(back, pad + front.width + gap, pad + headerH);
    return sheet;
  }

  async function renderLanyardStripCanvas(state) {
    const frontSvg = buildLanyardFlatSvg('front', state, true);
    const backSvg = buildLanyardFlatSvg('back', state, true);
    const fImg = await loadImageFromSrc('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(frontSvg));
    const bImg = await loadImageFromSrc('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(backSvg));

    const widthMm = Number(state.lanyardWidth) || 20;
    const stripW = 3600;
    const stripH = Math.round((widthMm / 20) * 240);
    const sheet = document.createElement('canvas');
    sheet.width = 3840;
    sheet.height = stripH * 2 + 440;
    const ctx = sheet.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    ctx.fillStyle = '#0F2744';
    ctx.font = '700 46px "Space Grotesk", Arial, sans-serif';
    ctx.fillText(`NEXT GEN INNOVATIONS — PRINT-READY LANYARD STRIP (${widthMm}mm × 900mm SUBLIMATION)`, 120, 95);

    ctx.fillStyle = '#475569';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText('FRONT SIDE (OUTWARD) • 45mm stitch allowance at ends • Auto-flipped at center neck fold', 120, 165);
    if (fImg) ctx.drawImage(fImg, 120, 195, stripW, stripH);

    const backTop = 195 + stripH + 85;
    ctx.fillStyle = '#475569';
    ctx.fillText('BACK SIDE (REVERSIBLE INNER PRINT)', 120, backTop - 28);
    if (bImg) ctx.drawImage(bImg, 120, backTop, stripW, stripH);

    return sheet;
  }

  async function renderHangingComboCanvas(state) {
    const strapSvg = buildHangingStrapSvg(state);
    const strapImg = await loadImageFromSrc('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(strapSvg));
    const cardCanvas = await renderFrontCanvas(state);

    const isLand = state.orientation === 'landscape';
    const sheet = document.createElement('canvas');
    sheet.width = isLand ? 1600 : 1280;
    sheet.height = isLand ? 1680 : 2100;
    const ctx = sheet.getContext('2d');

    const bgGrad = ctx.createLinearGradient(0, 0, 0, sheet.height);
    bgGrad.addColorStop(0, '#F0F9FF');
    bgGrad.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const cardScale = isLand ? 0.72 : 0.78;
    const drawCardW = cardCanvas.width * cardScale;
    const drawCardH = cardCanvas.height * cardScale;
    const cardX = (sheet.width - drawCardW) / 2;
    const cardY = 660;

    ctx.save();
    ctx.shadowColor = 'rgba(15,39,68,0.22)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 22;
    ctx.drawImage(cardCanvas, cardX, cardY, drawCardW, drawCardH);
    ctx.restore();

    if (strapImg) {
      const strapDrawW = 920;
      const strapDrawH = 920 * (270 / 360);
      ctx.drawImage(strapImg, (sheet.width - strapDrawW) / 2, 20, strapDrawW, strapDrawH);
    }
    return sheet;
  }

  async function exportFrontBackSheetPng(state) {
    const sheet = await renderFrontBackSheetCanvas(state);
    const idSlug = (state.staffId || 'STAFF').replace(/[^A-Za-z0-9_-]/g, '_');
    downloadCanvas(sheet, `NextGen_ID_FrontBack_${idSlug}.png`);
  }

  async function exportLanyardStripPng(state) {
    const sheet = await renderLanyardStripCanvas(state);
    const widthMm = Number(state.lanyardWidth) || 20;
    downloadCanvas(sheet, `NextGen_Lanyard_PrintStrip_${widthMm}mm.png`);
  }

  async function exportHangingComboPng(state) {
    const sheet = await renderHangingComboCanvas(state);
    const idSlug = (state.staffId || 'STAFF').replace(/[^A-Za-z0-9_-]/g, '_');
    downloadCanvas(sheet, `NextGen_Lanyard_Combo_${idSlug}.png`);
  }

  global.NextGenExporter = {
    buildQrPayload,
    buildLanyardFlatSvg,
    buildHangingStrapSvg,
    renderFrontCanvas,
    renderBackCanvas,
    renderFrontBackSheetCanvas,
    renderLanyardStripCanvas,
    renderHangingComboCanvas,
    exportIdFrontPng,
    exportIdBackPng,
    exportFrontBackSheetPng,
    exportLanyardStripPng,
    exportHangingComboPng
  };
})(window);
