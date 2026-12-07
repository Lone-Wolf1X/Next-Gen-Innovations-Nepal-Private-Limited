/**
 * Next Gen Innovations Nepal Pvt. Ltd. — Staff ID Card & Lanyard Generator
 * Manages interactive form state, accessible validation, live DOM previews, localStorage queue, & print sheets.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'nextgen_id_cards_v2';

  const BASE_STYLE = {
    bloodGroup: 'O+',
    validThru: 'DEC 2028',
    phone: '+977-9852860110',
    photo: null,
    photoZoom: 100,
    photoPosX: 0,
    photoPosY: 0,
    photoShape: 'circle',
    orientation: 'portrait',
    cardTheme: 'sky',
    showPunchSlot: true,
    showBarcode: true,
    lanyardTheme: 'navy-circuit',
    lanyardWidth: '20',
    hookFinish: 'silver',
    lanyardText: "NEXT GEN  •  BUILD WHAT'S NEXT."
  };

  // Official team & founders seeded from scripts/seed-founders.js & PostgreSQL next_gen_db.founders
  const DEFAULT_TEAM_CARDS = [
    {
      ...BASE_STYLE,
      staffName: 'Yubraj Paswan',
      staffId: 'NGI-2026-001',
      designation: 'Founder',
      department: 'MANAGEMENT',
      email: 'yubraj@nextgeninnovations.com.np'
    },
    {
      ...BASE_STYLE,
      staffName: 'Abhishek Kumar Paswan',
      staffId: 'NGI-2026-002',
      designation: 'Senior Developer & Business Lead',
      department: 'ENGINEERING & IT',
      email: 'abhishek@nextgeninnovations.com.np'
    },
    {
      ...BASE_STYLE,
      staffName: 'Payal Paswan',
      staffId: 'NGI-2026-003',
      designation: 'Business Development Head',
      department: 'OPERATIONS & HR',
      email: 'payal@nextgeninnovations.com.np'
    },
    {
      ...BASE_STYLE,
      staffName: 'Bidur Paswan',
      staffId: 'NGI-2026-004',
      designation: 'Developer',
      department: 'ENGINEERING & IT',
      email: 'bidur@nextgeninnovations.com.np'
    },
    {
      ...BASE_STYLE,
      staffName: 'Basu Paswan',
      staffId: 'NGI-2026-005',
      designation: 'Developer',
      department: 'ENGINEERING & IT',
      email: 'basu@nextgeninnovations.com.np'
    },
    {
      ...BASE_STYLE,
      staffName: 'Barsha Paswan',
      staffId: 'NGI-2026-006',
      designation: 'Business Analyst',
      department: 'FINTECH SOLUTIONS',
      email: 'barsha@nextgeninnovations.com.np'
    }
  ];

  const state = {
    ...DEFAULT_TEAM_CARDS[1]
  };

  let savedCards = [];
  let editingIndex = -1;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, isError = false) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast is-visible${isError ? ' is-error' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 3200);
  }

  /* ═════════════ ACCESSIBLE VALIDATION & ARIA SYNC (MODERN WEB GUIDANCE) ═════════════ */
  function initAccessibleValidation(form) {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let announceTimer;
    let announcedField;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const dirtyState = new WeakMap();
    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('selector(:user-invalid)');

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const err = document.getElementById(el.dataset.error);
      if (!err) return;
      const labelEl = el.labels && el.labels[0];
      const label = labelEl ? `${spokenText(labelEl)}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(err);
      }, 500);
    };

    const syncField = (el, announce = false) => {
      if (!el || !el.matches?.('input, select, textarea') || el.type === 'file') return;
      const invalid = supportsUserInvalid
        ? el.matches(':user-invalid')
        : Boolean(dirtyState.get(el)?.hasBlurred && !el.validity.valid);

      if (!supportsUserInvalid && dirtyState.get(el)?.hasBlurred) {
        el.classList.toggle('user-invalid-fallback', !el.validity.valid);
        el.classList.toggle('user-valid-fallback', el.validity.valid);
      }

      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.type !== 'file') el.setAttribute('aria-invalid', 'false');
    });

    form.addEventListener('blur', (e) => {
      const st = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
      st.hasBlurred = true;
      dirtyState.set(e.target, st);
      syncField(e.target, true);
    }, true);

    form.addEventListener('input', (e) => {
      const st = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
      st.hasInteracted = true;
      dirtyState.set(e.target, st);
      if (e.target.hasAttribute('aria-invalid')) syncField(e.target, false);
    });

    form.addEventListener('change', (e) => syncField(e.target, true), true);

    form.addEventListener('invalid', (e) => {
      const st = dirtyState.get(e.target) || { hasInteracted: true, hasBlurred: true };
      st.hasInteracted = true;
      st.hasBlurred = true;
      dirtyState.set(e.target, st);
      announced.add(e.target);
      syncField(e.target, false);
    }, true);

    return {
      validateAll() {
        const controls = [...form.querySelectorAll('input, select, textarea')].filter((el) => el.willValidate);
        let firstInvalid = null;
        for (const el of controls) {
          const st = dirtyState.get(el) || { hasInteracted: true, hasBlurred: true };
          st.hasInteracted = true;
          st.hasBlurred = true;
          dirtyState.set(el, st);
          if (!el.checkValidity()) {
            if (!firstInvalid) firstInvalid = el;
            syncField(el, false);
          }
        }
        if (firstInvalid) {
          firstInvalid.focus();
          return false;
        }
        return true;
      },
      resetAll() {
        form.querySelectorAll('input, select, textarea').forEach((el) => {
          dirtyState.delete(el);
          el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          if (el.type !== 'file') el.setAttribute('aria-invalid', 'false');
          linkError(el, false);
        });
      }
    };
  }

  /* ═════════════ HTML CARD BUILDERS ═════════════ */
  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'NG';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function buildPhotoHtml(card, extraClass = '') {
    const ringCls = `card-avatar-ring ${card.photoShape === 'rounded' ? 'shape-rounded' : ''} ${extraClass}`.trim();
    if (card.photo) {
      const zoom = (Number(card.photoZoom) || 100) / 100;
      const px = Number(card.photoPosX) || 0;
      const py = Number(card.photoPosY) || 0;
      return `
        <div class="${ringCls}">
          <div class="card-avatar-inner">
            <img src="${card.photo}" alt="${escapeHtml(card.staffName || 'Staff')} Photo"
                 style="transform: translate(${px}%, ${py}%) scale(${zoom});">
          </div>
        </div>`;
    }
    const initials = getInitials(card.staffName);
    return `
      <div class="${ringCls}">
        <div class="card-avatar-inner">
          <div class="card-photo-placeholder" style="gap:0;">
            <span style="font-family:var(--font-display);font-size:1.7rem;font-weight:800;letter-spacing:0.04em;line-height:1;">${escapeHtml(initials)}</span>
          </div>
        </div>
      </div>`;
  }

  function buildCardFrontMarkup(card) {
    const isLandscape = card.orientation === 'landscape';
    const isMinimal = card.cardTheme === 'minimal';
    const themeCls = `theme-${card.cardTheme || 'sky'}`;
    const orientCls = isLandscape ? 'is-landscape' : '';
    const slotCls = card.showPunchSlot ? '' : 'has-no-slot';

    const displayName = (card.staffName || '').trim() || 'Employee Name';
    const nameLenCls = displayName.length > 20 ? 'is-long' : '';
    const displayId = ((card.staffId || 'NGI-2026-001').trim()).toUpperCase();
    const dept = (card.department || 'ENGINEERING & IT').toUpperCase();
    const role = (card.designation || 'Software Engineer').trim();
    const blood = card.bloodGroup || 'O+';
    const valid = card.validThru || 'DEC 2028';

    const topLogo = window.NextGenBrand.getLogoSvg(isMinimal ? 'light' : 'dark', true);
    const leftLogo = window.NextGenBrand.getLogoSvg(card.cardTheme === 'navy' ? 'dark' : 'light', true);

    return `
      <article class="id-card ${themeCls} ${orientCls} ${slotCls}">
        <div class="card-punch-slot ${card.showPunchSlot ? '' : 'is-hidden'}" aria-hidden="true"></div>
        <div class="card-front-face">
          <div class="card-bg-pattern" aria-hidden="true"></div>

          <!-- Portrait Top Header -->
          <header class="card-top-banner">
            <div class="card-company-lockup">
              <span class="card-logo-mark">${topLogo}</span>
              <span class="card-company-titles">
                <span class="c-main">NEXT GEN INNOVATIONS</span>
                <span class="c-sub">Nepal Private Limited</span>
              </span>
            </div>
          </header>
          <div class="card-crimson-wave" aria-hidden="true"></div>

          <!-- Landscape Left Column -->
          <div class="ls-left-pane">
            ${buildPhotoHtml(card)}
            <div style="text-align:center; background:rgba(255,255,255,0.14); padding:6px 12px; border-radius:10px; inline-size:100%;">
              <span class="meta-k" style="color:#BAE6FD;">STAFF ID</span>
              <span class="meta-v is-id" style="color:#FFFFFF; font-size:0.86rem;">${escapeHtml(displayId)}</span>
            </div>
          </div>

          <!-- Main Details / Landscape Right Column -->
          <div class="ls-right-pane">
            ${isLandscape ? `
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="card-logo-mark">${leftLogo}</span>
                <div class="card-company-titles">
                  <span class="c-main" style="color:${card.cardTheme === 'navy' ? '#FFF' : '#0F2744'};">NEXT GEN INNOVATIONS</span>
                  <span class="c-sub" style="color:${card.cardTheme === 'navy' ? '#38BDF8' : '#0284C7'};">Nepal Private Limited</span>
                </div>
              </div>
            ` : `
              <div class="card-photo-stage">
                ${buildPhotoHtml(card)}
              </div>
            `}

            <div class="card-person-block" style="${isLandscape ? 'text-align:left; padding:4px 0;' : ''}">
              <span class="card-dept-pill">${escapeHtml(dept)}</span>
              <div class="card-emp-name ${nameLenCls}">${escapeHtml(displayName)}</div>
              <div class="card-emp-role">${escapeHtml(role)}</div>
            </div>

            <div class="card-meta-box" style="${isLandscape ? 'margin:0; padding:8px 10px;' : ''}">
              ${isLandscape ? '' : `
                <div class="meta-cell-full">
                  <span class="meta-k">Staff ID</span>
                  <span class="meta-v is-id">${escapeHtml(displayId)}</span>
                </div>
              `}
              <div>
                <span class="meta-k">Blood Group</span>
                <span class="meta-v is-blood">${escapeHtml(blood)}</span>
              </div>
              <div>
                <span class="meta-k">Valid Thru</span>
                <span class="meta-v">${escapeHtml(valid)}</span>
              </div>
            </div>
          </div>

          <footer class="card-front-footer">
            <span>nextgeninnovations.com.np</span>
            <span class="auth-badge">LALITPUR, NEPAL</span>
          </footer>
        </div>
      </article>`;
  }

  function buildCardBackMarkup(card) {
    const isLandscape = card.orientation === 'landscape';
    const themeCls = `theme-${card.cardTheme || 'sky'}`;
    const orientCls = isLandscape ? 'is-landscape' : '';
    const slotCls = card.showPunchSlot ? '' : 'has-no-slot';
    const displayId = ((card.staffId || 'NGI-2026-001').trim()).toUpperCase();

    const qrPayload = window.NextGenExporter.buildQrPayload(card);
    const qrSvg = window.NextGenCodes.renderQrSvg(qrPayload, '#0F2744', '#FFFFFF');
    const barcodeSvg = card.showBarcode
      ? window.NextGenCodes.renderBarcodeSvg(displayId, '#0F2744')
      : '';

    return `
      <article class="id-card ${themeCls} ${orientCls} ${slotCls}">
        <div class="card-punch-slot ${card.showPunchSlot ? '' : 'is-hidden'}" aria-hidden="true"></div>
        <div class="card-back-face">
          <div class="card-bg-pattern" aria-hidden="true"></div>

          <header class="card-back-header">
            <strong>NEXT GEN INNOVATIONS NEPAL PVT. LTD.</strong>
            <span>नेक्स्ट जेन इनोभेसनस् नेपाल प्रा. लि.</span>
          </header>

          <div class="card-back-body">
            ${isLandscape ? `
              <div style="display:flex; flex-direction:column; gap:8px; justify-content:space-between; height:100%;">
                <div class="back-company-details">
                  <strong>Reg No: 389207/82/83 &nbsp;|&nbsp; PAN: 623585229</strong><br>
                  Mahalaxmi-5, Lalitpur, Nepal<br>
                  Tel: ${escapeHtml(card.phone || '+977-9852860110')} &bull; info@nextgeninnovations.com.np
                </div>
                <p class="back-disclaimer">
                  This ID card is official property of Next Gen Innovations Nepal Pvt. Ltd. If found, please return to our Lalitpur office or contact HR.
                </p>
                <div class="back-sign-barcode">
                  <div class="sign-row">
                    <div class="sign-block">
                      <div class="sign-scribble">NextGen Auth.</div>
                      <div class="sign-line">Authorized Signatory</div>
                    </div>
                  </div>
                  ${card.showBarcode ? `
                    <div class="barcode-wrap">
                      ${barcodeSvg}
                      <span>${escapeHtml(displayId)}</span>
                    </div>
                  ` : ''}
                </div>
              </div>
              <div class="qr-verify-card">
                ${qrSvg}
                <span class="qr-caption">Verify Staff</span>
              </div>
            ` : `
              <div class="qr-verify-card">
                ${qrSvg}
                <span class="qr-caption">Scan to Verify ID</span>
              </div>

              <div class="back-company-details">
                <strong>Reg No: 389207/82/83 &nbsp;|&nbsp; PAN: 623585229</strong><br>
                Mahalaxmi-5, Lalitpur, Nepal<br>
                Tel: ${escapeHtml(card.phone || '+977-9852860110')}<br>
                info@nextgeninnovations.com.np
              </div>

              <p class="back-disclaimer">
                This card is official property of Next Gen Innovations Nepal Pvt. Ltd. If found, please return to the address above.
              </p>

              <div class="back-sign-barcode">
                <div class="sign-row">
                  <div class="sign-block">
                    <div style="height:18px;"></div>
                    <div class="sign-line">Holder Signature</div>
                  </div>
                  <div class="sign-block">
                    <div class="sign-scribble">NextGen Auth.</div>
                    <div class="sign-line">Authorized Signatory</div>
                  </div>
                </div>
                ${card.showBarcode ? `
                  <div class="barcode-wrap">
                    ${barcodeSvg}
                    <span>${escapeHtml(displayId)}</span>
                  </div>
                ` : ''}
              </div>
            `}
          </div>

          <footer class="card-front-footer" style="border-top:2px solid #DC2626; justify-content:center; padding:6px 12px; gap:8px;">
            <span style="color:#7DD3FC; font-weight:700; letter-spacing:0.06em;">BUILD WHAT'S NEXT.</span>
            <span aria-hidden="true" style="opacity:0.45;">•</span>
            <span>nextgeninnovations.com.np</span>
          </footer>
        </div>
      </article>`;
  }

  /* ═════════════ LIVE RENDERING ═════════════ */
  function renderAllPreviews() {
    const frontHtml = buildCardFrontMarkup(state);
    const backHtml = buildCardBackMarkup(state);

    $('previewFront').innerHTML = frontHtml;
    $('previewBack').innerHTML = backHtml;

    const showcase = $('cardsShowcase');
    showcase.classList.toggle('is-landscape', state.orientation === 'landscape');
    $('frontDimLabel').textContent = state.orientation === 'landscape' ? '85.6 × 54 mm' : '54 × 85.6 mm';

    // Render Hanging Lanyard + Attached ID Card Mockup
    const strapSvg = window.NextGenExporter.buildHangingStrapSvg(state);
    const comboCardState = { ...state, showPunchSlot: true };
    $('hangingMockupHost').innerHTML = `
      <div class="hanging-assembly">
        ${strapSvg}
        <div class="hanging-card-holder">
          ${buildCardFrontMarkup(comboCardState)}
        </div>
      </div>
    `;

    // Render Print-Ready Flat Lanyard Strips (Front & Back)
    $('lanyardFrontStrip').innerHTML = window.NextGenExporter.buildLanyardFlatSvg('front', state, true);
    $('lanyardBackStrip').innerHTML = window.NextGenExporter.buildLanyardFlatSvg('back', state, true);
    $('lanyardSpecTag').textContent = `900 × ${state.lanyardWidth} mm • SATIN SUBLIMATION`;
  }

  /* ═════════════ FORM SYNC & PHOTO UPLOAD ═════════════ */
  function syncFormFromState() {
    $('staffName').value = state.staffName;
    $('staffId').value = state.staffId;
    $('designation').value = state.designation;
    $('department').value = state.department;
    $('bloodGroup').value = state.bloodGroup;
    $('validThru').value = state.validThru;
    $('phone').value = state.phone;
    $('email').value = state.email;
    $('photoZoom').value = state.photoZoom;
    $('photoPosX').value = state.photoPosX;
    $('photoPosY').value = state.photoPosY;
    $('photoZoomOut').textContent = `${state.photoZoom}%`;
    $('photoPosXOut').textContent = state.photoPosX;
    $('photoPosYOut').textContent = state.photoPosY;
    $('showPunchSlot').checked = state.showPunchSlot;
    $('showBarcode').checked = state.showBarcode;
    $('lanyardWidth').value = state.lanyardWidth;
    $('hookFinish').value = state.hookFinish;
    $('lanyardText').value = state.lanyardText;

    ['photoShape', 'orientation', 'cardTheme', 'lanyardTheme'].forEach((name) => {
      const radio = document.querySelector(`input[name="${name}"][value="${state[name]}"]`);
      if (radio) radio.checked = true;
    });

    updateThumbPreview();
  }

  function updateThumbPreview() {
    const thumb = $('formPhotoThumb');
    const removeBtn = $('btnRemovePhoto');
    const hint = $('photoStatusHint');
    if (state.photo) {
      thumb.innerHTML = `<img src="${state.photo}" alt="Uploaded staff photo preview"
        style="transform: translate(${state.photoPosX}%, ${state.photoPosY}%) scale(${state.photoZoom / 100});">`;
      removeBtn.hidden = false;
      hint.textContent = 'Photo ready • Adjust framing sliders below';
    } else {
      thumb.innerHTML = `
        <svg class="placeholder-silhouette" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="23" r="12" fill="currentColor" opacity="0.35"/>
          <path d="M12 56c0-11 9-18 20-18s20 7 20 18" fill="currentColor" opacity="0.25"/>
        </svg>`;
      removeBtn.hidden = true;
      hint.textContent = 'JPG or PNG portrait • Drag & drop here';
    }
  }

  function processUploadedPhoto(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please select a valid image file (JPG, PNG, WebP).', true);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // Resize cleanly up to max 900px so high-DPI PNG stays crisp while localStorage stays compact
        const maxDim = 900;
        let tw = img.naturalWidth;
        let th = img.naturalHeight;
        if (tw > maxDim || th > maxDim) {
          const ratio = Math.min(maxDim / tw, maxDim / th);
          tw = Math.round(tw * ratio);
          th = Math.round(th * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, tw, th);
        state.photo = canvas.toDataURL('image/jpeg', 0.9);
        state.photoZoom = 100;
        state.photoPosX = 0;
        state.photoPosY = 0;
        $('photoZoom').value = 100;
        $('photoPosX').value = 0;
        $('photoPosY').value = 0;
        $('photoZoomOut').textContent = '100%';
        $('photoPosXOut').textContent = '0';
        $('photoPosYOut').textContent = '0';
        updateThumbPreview();
        renderAllPreviews();
        showToast('📷 Photo loaded! Use framing sliders to center the face.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function incrementStaffId(current) {
    const val = (current || 'NGI-2026-001').trim().toUpperCase();
    const match = val.match(/^(.*?)(\d+)$/);
    if (!match) return 'NGI-2026-001';
    const prefix = match[1];
    const numStr = match[2];
    const nextNum = String(Number(numStr) + 1).padStart(numStr.length, '0');
    return prefix + nextNum;
  }

  /* ═════════════ SAVED QUEUE & BATCH PERSISTENCE ═════════════ */
  function loadQueue() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) savedCards = parsed;
      } else {
        // First load: automatically seed all 6 Next Gen team/founders cards
        savedCards = DEFAULT_TEAM_CARDS.map((c) => ({ ...c }));
        persistQueue();
      }
    } catch (_) {
      savedCards = DEFAULT_TEAM_CARDS.map((c) => ({ ...c }));
    }
    renderQueueAndBatch();
  }

  function persistQueue() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCards));
    } catch (_) {
      showToast('Storage almost full — keeping cards in memory for this session.', true);
    }
  }

  function renderQueueAndBatch() {
    $('queueCount').textContent = savedCards.length;
    $('batchTabCount').textContent = savedCards.length;
    $('btnClearQueue').hidden = savedCards.length === 0;

    const listEl = $('queueList');
    const batchGrid = $('batchPreviewGrid');

    if (savedCards.length === 0) {
      listEl.innerHTML = '<p class="queue-empty">Fill Name, Staff ID &amp; Photo above and click <strong>Generate &amp; Save ID Card</strong> to build a printable batch.</p>';
      batchGrid.innerHTML = '<div class="batch-empty"><p>No cards saved to batch yet. Click <strong>Generate &amp; Save ID Card</strong> on the left to add staff cards here.</p></div>';
      return;
    }

    listEl.innerHTML = savedCards.map((c, idx) => {
      const initials = (c.staffName || 'NG').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const avatar = c.photo
        ? `<img src="${c.photo}" alt="">`
        : escapeHtml(initials);
      return `
        <div class="queue-item ${editingIndex === idx ? 'active' : ''}" data-index="${idx}">
          <div class="queue-avatar">${avatar}</div>
          <div class="queue-meta">
            <strong>${escapeHtml(c.staffName)}</strong>
            <span>${escapeHtml(c.staffId)} • ${escapeHtml(c.designation)}</span>
          </div>
          <div class="queue-btns">
            <button type="button" class="icon-btn" data-action="edit" data-index="${idx}" title="Load into editor" aria-label="Edit ${escapeHtml(c.staffName)}">✏️</button>
            <button type="button" class="icon-btn" data-action="delete" data-index="${idx}" title="Delete card" aria-label="Delete ${escapeHtml(c.staffName)}">🗑️</button>
          </div>
        </div>`;
    }).join('');

    batchGrid.innerHTML = savedCards.map((c, idx) => `
      <div class="batch-item-card">
        <div class="batch-item-header">
          <strong>${escapeHtml(c.staffName)}</strong>
          <span class="cr80-pill">${escapeHtml(c.staffId)}</span>
        </div>
        <div class="batch-mini-preview ${c.orientation === 'landscape' ? 'is-landscape' : ''}">
          ${buildCardFrontMarkup(c)}
        </div>
        <div class="batch-item-actions">
          <button type="button" class="btn btn-soft btn-sm" data-batch-action="front" data-index="${idx}">⬇ Front</button>
          <button type="button" class="btn btn-soft btn-sm" data-batch-action="back" data-index="${idx}">⬇ Back</button>
          <button type="button" class="btn btn-outline btn-sm" data-batch-action="edit" data-index="${idx}">✏️ Edit</button>
        </div>
      </div>
    `).join('');
  }

  /* ═════════════ PRINT SHEET RENDERER ═════════════ */
  function printCardsList(cardsToPrint, includeLanyard = false) {
    const host = $('printSheetArea');
    const items = cardsToPrint.length ? cardsToPrint : [{ ...state, staffName: state.staffName || 'Employee Name' }];

    let html = `<h2 class="print-sheet-title">Next Gen Innovations Nepal Pvt. Ltd. — Employee ID Card Print Sheet (Exact ISO CR80)</h2>`;
    html += `<div class="print-pair-grid">`;
    for (const c of items) {
      html += `<div class="print-pair-row">
        ${buildCardFrontMarkup(c)}
        ${buildCardBackMarkup(c)}
      </div>`;
    }
    html += `</div>`;

    if (includeLanyard) {
      html += `
        <div class="print-lanyard-block">
          <h2 class="print-sheet-title" style="margin-top:8mm;">Company Lanyard ("Patta") Artwork — ${state.lanyardWidth}mm × 900mm Sublimation Strip</h2>
          <p style="font-size:8pt; color:#475569; margin-bottom:2mm;">Front Side (Outward)</p>
          ${window.NextGenExporter.buildLanyardFlatSvg('front', state, true)}
          <p style="font-size:8pt; color:#475569; margin:3mm 0 2mm;">Back Side (Reversible Inner)</p>
          ${window.NextGenExporter.buildLanyardFlatSvg('back', state, true)}
        </div>
      `;
    }

    host.innerHTML = html;
    window.print();
  }

  /* ═════════════ INITIALIZATION ═════════════ */
  document.addEventListener('DOMContentLoaded', () => {
    // Inject Crisp Header Logo
    $('headerLogoSlot').innerHTML = window.NextGenBrand.getLogoSvg('light', false);

    const form = $('idForm');
    const validator = initAccessibleValidation(form);

    // Live binding for text / select inputs
    const textIds = ['staffName', 'staffId', 'designation', 'department', 'bloodGroup', 'validThru', 'phone', 'email', 'lanyardWidth', 'hookFinish', 'lanyardText'];
    textIds.forEach((id) => {
      const el = $(id);
      if (!el) return;
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        state[id] = el.value;
        renderAllPreviews();
      });
    });

    // Checkboxes
    ['showPunchSlot', 'showBarcode'].forEach((id) => {
      $(id).addEventListener('change', (e) => {
        state[id] = e.target.checked;
        renderAllPreviews();
      });
    });

    // Radio groups
    ['photoShape', 'orientation', 'cardTheme', 'lanyardTheme'].forEach((groupName) => {
      form.querySelectorAll(`input[name="${groupName}"]`).forEach((radio) => {
        radio.addEventListener('change', () => {
          state[groupName] = radio.value;
          renderAllPreviews();
        });
      });
    });

    // Framing range sliders
    ['photoZoom', 'photoPosX', 'photoPosY'].forEach((id) => {
      const el = $(id);
      el.addEventListener('input', () => {
        state[id] = Number(el.value);
        $(`${id}Out`).textContent = id === 'photoZoom' ? `${el.value}%` : el.value;
        updateThumbPreview();
        renderAllPreviews();
      });
    });

    // Photo input + drag & drop
    $('photoInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) processUploadedPhoto(e.target.files[0]);
    });

    const dz = $('photoDropzone');
    ['dragenter', 'dragover'].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.remove('is-dragover');
      });
    });
    dz.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) processUploadedPhoto(file);
    });

    $('btnRemovePhoto').addEventListener('click', () => {
      state.photo = null;
      $('photoInput').value = '';
      updateThumbPreview();
      renderAllPreviews();
      showToast('Photo removed.');
    });

    // Auto-increment Staff ID helper
    $('btnNextId').addEventListener('click', () => {
      const next = incrementStaffId($('staffId').value);
      $('staffId').value = next;
      state.staffId = next;
      $('staffId').dispatchEvent(new Event('input', { bubbles: true }));
      renderAllPreviews();
    });

    // Demo Fill
    $('btnLoadSample').addEventListener('click', () => {
      state.staffName = 'Abhisek Paswan';
      state.staffId = 'NGI-2026-001';
      state.designation = 'Founder & Managing Director';
      state.department = 'MANAGEMENT';
      state.bloodGroup = 'O+';
      state.validThru = 'DEC 2028';
      state.phone = '+977-9852860110';
      state.email = 'abhisek@nextgeninnovations.com.np';
      syncFormFromState();
      renderAllPreviews();
      showToast('✨ Sample details filled! Now upload a photo or customize.');
    });

    // Form Submit: Generate & Save ID Card
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validator.validateAll()) {
        showToast('⚠️ Please fill Staff Name and valid Staff ID.', true);
        return;
      }

      const cardCopy = { ...state, staffName: state.staffName.trim(), staffId: state.staffId.trim().toUpperCase() };
      if (editingIndex >= 0) {
        savedCards[editingIndex] = cardCopy;
        showToast(`✅ Updated ID card for ${cardCopy.staffName}!`);
        editingIndex = -1;
        $('btnGenerate').innerHTML = '<span aria-hidden="true">🪪</span> Generate &amp; Save ID Card';
        $('btnCancelEdit').hidden = true;
      } else {
        savedCards.push(cardCopy);
        showToast(`🎉 ID Card generated for ${cardCopy.staffName} (${cardCopy.staffId})!`);
      }

      const pill = $('liveReadyPill');
      if (pill) {
        pill.innerHTML = `<span class="dot-live" aria-hidden="true"></span> Generated: ${escapeHtml(cardCopy.staffId)}`;
      }

      persistQueue();
      renderQueueAndBatch();
      renderAllPreviews();
    });

    $('btnCancelEdit').addEventListener('click', () => {
      editingIndex = -1;
      $('btnGenerate').innerHTML = '<span aria-hidden="true">🪪</span> Generate &amp; Save ID Card';
      $('btnCancelEdit').hidden = true;
      validator.resetAll();
      renderQueueAndBatch();
    });

    // Queue list event delegation
    $('queueList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      const row = e.target.closest('.queue-item[data-index]');
      if (!row) return;
      const idx = Number((btn || row).dataset.index);
      const card = savedCards[idx];
      if (!card) return;

      if (btn?.dataset.action === 'delete') {
        savedCards.splice(idx, 1);
        if (editingIndex === idx) editingIndex = -1;
        persistQueue();
        renderQueueAndBatch();
        showToast(`Removed ${card.staffName}.`);
        return;
      }

      // Preview or Edit
      Object.assign(state, card);
      editingIndex = idx;
      $('btnGenerate').innerHTML = '<span aria-hidden="true">💾</span> Update Saved ID Card';
      $('btnCancelEdit').hidden = false;
      syncFormFromState();
      renderQueueAndBatch();
      renderAllPreviews();
      showToast(`Loaded ${card.staffName} (${card.staffId}) into editor.`);
    });

    // Batch actions delegation
    $('batchPreviewGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-batch-action]');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      const card = savedCards[idx];
      if (!card) return;
      const act = btn.dataset.batchAction;
      if (act === 'front') window.NextGenExporter.exportIdFrontPng(card);
      else if (act === 'back') window.NextGenExporter.exportIdBackPng(card);
      else if (act === 'edit') {
        Object.assign(state, card);
        editingIndex = idx;
        $('btnGenerate').innerHTML = '<span aria-hidden="true">💾</span> Update Saved ID Card';
        $('btnCancelEdit').hidden = false;
        syncFormFromState();
        renderQueueAndBatch();
        renderAllPreviews();
        $('tab-cards').click();
      }
    });

    $('btnClearQueue').addEventListener('click', () => {
      savedCards = [];
      editingIndex = -1;
      persistQueue();
      renderQueueAndBatch();
      showToast('Cleared generated cards list.');
    });

    $('btnRestoreTeam').addEventListener('click', () => {
      savedCards = DEFAULT_TEAM_CARDS.map((c) => ({ ...c }));
      editingIndex = -1;
      persistQueue();
      renderQueueAndBatch();
      showToast('👥 Loaded all 6 Next Gen team & founder ID cards!');
    });

    // View Tabs
    const tabs = document.querySelectorAll('.view-tab');
    const panels = document.querySelectorAll('.stage-panel');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const view = tab.dataset.view;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        panels.forEach((p) => {
          const active = p.id === `panel-${view}`;
          p.classList.toggle('active', active);
          p.hidden = !active;
        });
      });
    });

    // Export & Print handlers
    const runExport = async (fn, startMsg) => {
      try {
        showToast(startMsg);
        await fn();
      } catch (err) {
        console.error(err);
        showToast('❌ Could not export PNG: ' + (err?.message || 'Unknown error'), true);
      }
    };

    $('btnDlFront').addEventListener('click', () => runExport(() => window.NextGenExporter.exportIdFrontPng(state), '⬇️ Generating Front ID Card PNG (300+ DPI)...'));
    $('btnDlBack').addEventListener('click', () => runExport(() => window.NextGenExporter.exportIdBackPng(state), '⬇️ Generating Back ID Card PNG (300+ DPI)...'));
    $('btnDlBoth').addEventListener('click', () => runExport(() => window.NextGenExporter.exportFrontBackSheetPng(state), '⬇️ Generating Front + Back Sheet PNG...'));
    $('btnDlCombo').addEventListener('click', () => runExport(() => window.NextGenExporter.exportHangingComboPng(state), '⬇️ Generating Hanging Lanyard + ID Card Mockup PNG...'));
    $('btnDlLanyardStrip').addEventListener('click', () => runExport(() => window.NextGenExporter.exportLanyardStripPng(state), '⬇️ Generating Print-Ready Lanyard Strip (3600px PNG)...'));

    $('btnPrintActive').addEventListener('click', () => printCardsList([state], false));
    $('btnHeaderPrint').addEventListener('click', () => printCardsList(savedCards.length ? savedCards : [state], true));
    $('btnPrintLanyard').addEventListener('click', () => printCardsList([state], true));
    $('btnBatchPrintAll').addEventListener('click', () => {
      if (!savedCards.length) {
        showToast('Add at least one card to batch first (printing active preview).');
      }
      printCardsList(savedCards.length ? savedCards : [state], false);
    });

    // Initial render
    loadQueue();
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      state.staffName = 'Abhisek Paswan';
      state.designation = 'Founder & Managing Director';
      state.department = 'MANAGEMENT';
    }
    if (params.get('orientation') === 'landscape') state.orientation = 'landscape';
    if (params.get('theme') === 'navy') state.cardTheme = 'navy';
    syncFormFromState();
    renderAllPreviews();
    const initialTab = params.get('tab');
    if (initialTab && $(`tab-${initialTab}`)) {
      $(`tab-${initialTab}`).click();
    }
  });
})();
