import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// ============================================================================
// 0. MODERN WEB GUIDANCE POLYFILLS & FALLBACKS (DIALOG CLOSEDBY & VALIDATION)
// ============================================================================

const approveDialog = document.getElementById('approve-dialog');
const relayoutDialog = document.getElementById('relayout-dialog');
const bookingDialog = document.getElementById('booking-dialog');
const newRequestDialog = document.getElementById('new-request-dialog');

// Modern Web Guidance: closedby="any" Safari fallback (requires both pointerdown & pointerup outside)
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutsideDialog = (e, dlg) => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutsideDialog(e, dlg);
    });
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutsideDialog(e, dlg)) dlg.close();
    });
  }
}

// Modern Web Guidance: always reset dialog.returnValue on close so stale values never leak
for (const dlg of [approveDialog, relayoutDialog, bookingDialog, newRequestDialog]) {
  if (dlg) {
    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
    });
  }
}

// HTTP-safe clipboard copy helper (works on http://sapi:8083, localhost, and HTTPS)
function safeClipboardCopy(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => fallbackClipboardCopy(text));
  }
  return Promise.resolve(fallbackClipboardCopy(text));
}

function fallbackClipboardCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return true;
  } catch (_) {
    return false;
  }
}

// Modern Web Guidance: validate-input-after-interaction fallback & ARIA sync
const UserInvalidFallback = (() => {
  const dirtyState = new WeakMap();
  const updateState = (input) => {
    const isValid = input.checkValidity();
    input.classList.toggle('user-invalid-fallback', !isValid);
    input.classList.toggle('user-valid-fallback', isValid);
    if (!isValid) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  };
  const handleEvent = (event) => {
    const input = event.target;
    if (!input || !input.checkValidity) return;
    if (event.type === 'input' || event.type === 'change') {
      const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(input, state);
      if (state.hasBlurred) updateState(input);
    } else if (event.type === 'blur') {
      const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(input, state);
      if (state.hasInteracted) updateState(input);
    }
  };
  const init = (root = document) => {
    if (!CSS.supports('selector(:user-invalid)')) {
      root.addEventListener('blur', handleEvent, true);
      root.addEventListener('input', handleEvent);
      root.addEventListener('change', handleEvent);
    }
    const syncAria = (el) => {
      if (el && el.matches && el.setAttribute) {
        try {
          el.setAttribute('aria-invalid', el.matches(':user-invalid') ? 'true' : 'false');
        } catch (_) {}
      }
    };
    root.addEventListener('blur', (e) => syncAria(e.target), true);
    root.addEventListener('input', (e) => {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute('aria-invalid')) {
        syncAria(e.target);
      }
    });
  };
  return { init };
})();

UserInvalidFallback.init(document);

// ============================================================================
// 1. DRS 4-BLOCK TABLE CATALOG (45 TABLES / 220 SEATS — ALL 45 NODE KEYS EXACT)
// ============================================================================
const TABLE_CATALOG = [
  // --- BLOCK 1: PORTSIDE FORWARD (10 TABLES · 52 SEATS) ---
  {
    num: '301',
    block: 'B1',
    nodeKey: '301_Window_Booth',
    pax: 4,
    zone: 'Block 1 Port · Window Booth',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '303',
    block: 'B1',
    nodeKey: '303_Window_Bay1',
    pax: 6,
    zone: 'Block 1 Port · Ocean Window (Bay 1)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '305',
    block: 'B1',
    nodeKey: '305_Window_Bay2',
    pax: 6,
    zone: 'Block 1 Port · Ocean Window (Bay 2)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '307',
    block: 'B1',
    nodeKey: '307_Window_Bay3',
    pax: 6,
    zone: 'Block 1 Port · Ocean Window (Bay 3)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '399',
    block: 'B1',
    nodeKey: '399_Center_Fwd',
    pax: 6,
    zone: 'Block 1 Port · Center Row (Forward)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '397',
    block: 'B1',
    nodeKey: '397_Center_Mid',
    pax: 6,
    zone: 'Block 1 Port · Center Row (Mid)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '393',
    block: 'B1',
    nodeKey: '393_Center_Aft',
    pax: 6,
    zone: 'Block 1 Port · Center Row (Aft)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '403',
    block: 'B1',
    nodeKey: '403_Railing_FwdBay',
    pax: 4,
    zone: 'Block 1 Port · Railing Row (Bay 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Corridor Side',
  },
  {
    num: '405',
    block: 'B1',
    nodeKey: '405_Railing_MidBay',
    pax: 4,
    zone: 'Block 1 Port · Railing Row (Bay 2)',
    chairDesc: '4 Ivory Leatherette Chairs · Corridor Side',
  },
  {
    num: '407',
    block: 'B1',
    nodeKey: '407_Railing_AftBay',
    pax: 4,
    zone: 'Block 1 Port · Railing Row (Entrance 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Entrance 1',
  },

  // --- BLOCK 2: STARBOARDSIDE FORWARD (14 TABLES · 60 SEATS) ---
  {
    num: '468',
    block: 'B2',
    nodeKey: '468_B2_Railing_Fwd',
    pax: 4,
    zone: 'Block 2 Stbd · Railing Row (Bay 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Corridor Side',
  },
  {
    num: '470',
    block: 'B2',
    nodeKey: '470_B2_Railing_Mid',
    pax: 4,
    zone: 'Block 2 Stbd · Railing Row (Bay 2)',
    chairDesc: '4 Ivory Leatherette Chairs · Corridor Side',
  },
  {
    num: '472',
    block: 'B2',
    nodeKey: '472_B2_Railing_Aft',
    pax: 4,
    zone: 'Block 2 Stbd · Railing Row (Entrance 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Entrance 1',
  },
  {
    num: '462',
    block: 'B2',
    nodeKey: '462_B2_Center_Fwd',
    pax: 6,
    zone: 'Block 2 Stbd · Center Row (Forward)',
    chairDesc: '6 Burgundy Velvet Chairs · 1.15m Aisle',
  },
  {
    num: '460',
    block: 'B2',
    nodeKey: '460_B2_Center_Mid',
    pax: 6,
    zone: 'Block 2 Stbd · Center Row (Mid)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '458',
    block: 'B2',
    nodeKey: '458_B2_Center_Aft',
    pax: 6,
    zone: 'Block 2 Stbd · Center Row (Aft)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '466',
    block: 'B2',
    nodeKey: '466_B2_Entrance2_Sofa1',
    pax: 4,
    zone: 'Block 2 Stbd · Entrance 2 Booth (#1)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '464',
    block: 'B2',
    nodeKey: '464_B2_Entrance2_Sofa2',
    pax: 4,
    zone: 'Block 2 Stbd · Entrance 2 Booth (#2)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '384',
    block: 'B2',
    nodeKey: '384_B2_Sofa_4Pax_1',
    pax: 4,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (4P #1)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '382',
    block: 'B2',
    nodeKey: '382_B2_Sofa_2Pax_1',
    pax: 2,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (2P #1)',
    chairDesc: 'Red Banquette Sofa + 1 Ivory Chair',
  },
  {
    num: '380',
    block: 'B2',
    nodeKey: '380_B2_Sofa_4Pax_2',
    pax: 4,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (4P #2)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '378',
    block: 'B2',
    nodeKey: '378_B2_Sofa_2Pax_2',
    pax: 2,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (2P #2)',
    chairDesc: 'Red Banquette Sofa + 1 Ivory Chair',
  },
  {
    num: '376',
    block: 'B2',
    nodeKey: '376_B2_Sofa_2Pax_3',
    pax: 2,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (2P #3)',
    chairDesc: 'Red Banquette Sofa + 1 Ivory Chair',
  },
  {
    num: '374',
    block: 'B2',
    nodeKey: '374_B2_Sofa_4Pax_3',
    pax: 4,
    zone: 'Block 2 Stbd · Inboard Sofa Wall (4P #3)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },

  // --- BLOCK 3: PORTSIDE AFT (9 TABLES · 54 SEATS — FIXED BAY NODE KEYS) ---
  {
    num: '309',
    block: 'B3',
    nodeKey: '309_B3_Window_Bay1',
    pax: 6,
    zone: 'Block 3 Port · Ocean Window (Bay 1)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '311',
    block: 'B3',
    nodeKey: '311_B3_Window_Bay2',
    pax: 6,
    zone: 'Block 3 Port · Ocean Window (Bay 2)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '313',
    block: 'B3',
    nodeKey: '313_B3_Window_Bay3',
    pax: 6,
    zone: 'Block 3 Port · Ocean Window (Bay 3)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '315',
    block: 'B3',
    nodeKey: '315_B3_Window_Bay4',
    pax: 6,
    zone: 'Block 3 Port · Ocean Window (Bay 4)',
    chairDesc: '6 Ivory Leatherette Chairs · Sea View',
  },
  {
    num: '391',
    block: 'B3',
    nodeKey: '391_B3_Center_8Pax',
    pax: 8,
    zone: 'Block 3 Port · Center Row (8-Pax Table)',
    chairDesc: '8 Burgundy Velvet Chairs',
  },
  {
    num: '389',
    block: 'B3',
    nodeKey: '389_B3_Center_10Pax',
    pax: 10,
    zone: 'Block 3 Port · Center Row (10-Pax Table)',
    chairDesc: '10 Burgundy Velvet Chairs',
  },
  {
    num: '409',
    block: 'B3',
    nodeKey: '409_B3_Railing_FwdBay',
    pax: 4,
    zone: 'Block 3 Port · Railing Row (Entrance 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },
  {
    num: '411',
    block: 'B3',
    nodeKey: '411_B3_Railing_MidBay',
    pax: 4,
    zone: 'Block 3 Port · Railing Row (Mid Bay)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },
  {
    num: '413',
    block: 'B3',
    nodeKey: '413_B3_Railing_AftBay',
    pax: 4,
    zone: 'Block 3 Port · Railing Row (Aft Bay)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },

  // --- BLOCK 4: STARBOARDSIDE AFT (12 TABLES · 54 SEATS) ---
  {
    num: '474',
    block: 'B4',
    nodeKey: '474_B4_Railing_Fwd',
    pax: 4,
    zone: 'Block 4 Stbd · Railing Row (Entrance 1)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },
  {
    num: '476',
    block: 'B4',
    nodeKey: '476_B4_Railing_Mid',
    pax: 4,
    zone: 'Block 4 Stbd · Railing Row (Mid Bay)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },
  {
    num: '478',
    block: 'B4',
    nodeKey: '478_B4_Railing_Aft',
    pax: 4,
    zone: 'Block 4 Stbd · Railing Row (Aft Bay)',
    chairDesc: '4 Ivory Leatherette Chairs · Centered on Pillar',
  },
  {
    num: '456',
    block: 'B4',
    nodeKey: '456_B4_Center_Fwd',
    pax: 6,
    zone: 'Block 4 Stbd · Center Row (+50cm Aft #1)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '454',
    block: 'B4',
    nodeKey: '454_B4_Center_Mid',
    pax: 6,
    zone: 'Block 4 Stbd · Center Row (+50cm Aft #2)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '452',
    block: 'B4',
    nodeKey: '452_B4_Center_Aft',
    pax: 6,
    zone: 'Block 4 Stbd · Center Row (+50cm Aft #3)',
    chairDesc: '6 Burgundy Velvet Chairs',
  },
  {
    num: '386',
    block: 'B4',
    nodeKey: '386_B4_Sofa_4Pax_1',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #1)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '388',
    block: 'B4',
    nodeKey: '388_B4_Sofa_4Pax_2',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #2)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '390',
    block: 'B4',
    nodeKey: '390_B4_Sofa_4Pax_3',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #3)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '392',
    block: 'B4',
    nodeKey: '392_B4_Sofa_4Pax_4',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #4)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '394',
    block: 'B4',
    nodeKey: '394_B4_Sofa_4Pax_5',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #5)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },
  {
    num: '396',
    block: 'B4',
    nodeKey: '396_B4_Sofa_4Pax_6',
    pax: 4,
    zone: 'Block 4 Stbd · Inboard Sofa Wall (4P #6)',
    chairDesc: 'Red Banquette Sofa + 2 Ivory Chairs',
  },

  // --- BLOCK 5: GREEN ZONE AFT (32 TABLES · 116 SEATS) ---
  {
    num: '319',
    block: 'B5',
    nodeKey: '319_B5_SofaPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Forward Sofa Row (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '317',
    block: 'B5',
    nodeKey: '317_B5_SofaPort_4Pax',
    pax: 4,
    zone: 'Block 5 Port · Forward Sofa Row (4P)',
    chairDesc: 'Sage Banquette Sofa + 2 Teal/Ivory Chairs',
  },
  {
    num: '385',
    block: 'B5',
    nodeKey: '385_B5_SofaPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Forward Sofa Niche (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '387',
    block: 'B5',
    nodeKey: '387_B5_SofaPort_4Pax',
    pax: 4,
    zone: 'Block 5 Port · Forward Sofa Niche (4P)',
    chairDesc: 'Sage Banquette Sofa + 2 Teal/Ivory Chairs',
  },
  {
    num: '415',
    block: 'B5',
    nodeKey: '415_B5_SofaPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Forward Sofa Corridor (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '480',
    block: 'B5',
    nodeKey: '480_B5_SofaStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Forward Sofa Corridor (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '450',
    block: 'B5',
    nodeKey: '450_B5_SofaStbd_4Pax',
    pax: 4,
    zone: 'Block 5 Stbd · Forward Sofa Niche (4P)',
    chairDesc: 'Sage Banquette Sofa + 2 Teal/Ivory Chairs',
  },
  {
    num: '448',
    block: 'B5',
    nodeKey: '448_B5_SofaStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Forward Sofa Niche (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '400',
    block: 'B5',
    nodeKey: '400_B5_SofaStbd_4Pax',
    pax: 4,
    zone: 'Block 5 Stbd · Forward Sofa Row (4P)',
    chairDesc: 'Sage Banquette Sofa + 2 Teal/Ivory Chairs',
  },
  {
    num: '398',
    block: 'B5',
    nodeKey: '398_B5_SofaStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Forward Sofa Row (2P)',
    chairDesc: 'Sage Banquette Sofa + 1 Teal/Ivory Chair',
  },
  {
    num: '321',
    block: 'B5',
    nodeKey: '321_B5_WinPort_4Pax',
    pax: 4,
    zone: 'Block 5 Port · Ocean Window Pair 1 (4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '323',
    block: 'B5',
    nodeKey: '323_B5_WinPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Ocean Window Pair 1 (2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '327',
    block: 'B5',
    nodeKey: '327_B5_WinPort_4Pax',
    pax: 4,
    zone: 'Block 5 Port · Ocean Window Pair 2 (4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '325',
    block: 'B5',
    nodeKey: '325_B5_WinPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Ocean Window Pair 2 (2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '329',
    block: 'B5',
    nodeKey: '329_B5_WinPort_4Pax',
    pax: 4,
    zone: 'Block 5 Port · Ocean Window Pair 3 (4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '331',
    block: 'B5',
    nodeKey: '331_B5_WinPort_2Pax',
    pax: 2,
    zone: 'Block 5 Port · Ocean Window Pair 3 (2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs · Sea View',
  },
  {
    num: '404',
    block: 'B5',
    nodeKey: '404_B5_WallStbd_4Pax',
    pax: 4,
    zone: 'Block 5 Stbd · Wall Pair 1 (+1m Aft · 4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '402',
    block: 'B5',
    nodeKey: '402_B5_WallStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Wall Pair 1 (+1m Aft · 2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '406',
    block: 'B5',
    nodeKey: '406_B5_WallStbd_4Pax',
    pax: 4,
    zone: 'Block 5 Stbd · Wall Pair 2 (4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '408',
    block: 'B5',
    nodeKey: '408_B5_WallStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Wall Pair 2 (2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '412',
    block: 'B5',
    nodeKey: '412_B5_WallStbd_4Pax',
    pax: 4,
    zone: 'Block 5 Stbd · Wall Pair 3 (4P)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '410',
    block: 'B5',
    nodeKey: '410_B5_WallStbd_2Pax',
    pax: 2,
    zone: 'Block 5 Stbd · Wall Pair 3 (2P)',
    chairDesc: '2 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '383',
    block: 'B5',
    nodeKey: '383_B5_CenterFwd_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Forward Row (Port)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '417',
    block: 'B5',
    nodeKey: '417_B5_CenterFwd_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Forward Row (Mid-Port)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '482',
    block: 'B5',
    nodeKey: '482_B5_CenterFwd_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Forward Row (Mid-Stbd)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '446',
    block: 'B5',
    nodeKey: '446_B5_CenterFwd_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Forward Row (Stbd)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '381',
    block: 'B5',
    nodeKey: '381_B5_CenterSide_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Port Side (Aligned w/ 419)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '379',
    block: 'B5',
    nodeKey: '379_B5_CenterSide_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Port Side Aft',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '444',
    block: 'B5',
    nodeKey: '444_B5_CenterSide_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Stbd Side (Aligned w/ 484)',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '442',
    block: 'B5',
    nodeKey: '442_B5_CenterSide_4Pax',
    pax: 4,
    zone: 'Block 5 Green Carpet · Stbd Side Aft',
    chairDesc: '4 Teal & Ivory Curved Tub Chairs',
  },
  {
    num: '419',
    block: 'B5',
    nodeKey: '419_B5_CenterWood_10Pax',
    pax: 10,
    zone: 'Block 5 Green Carpet · Grand Oak Table (Port)',
    chairDesc: '10 Light Oak Armchairs · 3 Murano Chandeliers',
  },
  {
    num: '484',
    block: 'B5',
    nodeKey: '484_B5_CenterWood_10Pax',
    pax: 10,
    zone: 'Block 5 Green Carpet · Grand Oak Table (Stbd)',
    chairDesc: '10 Light Oak Armchairs · 3 Murano Chandeliers',
  },
];

const TABLE_IDS = TABLE_CATALOG.map((t) => t.num);
const TABLE_BY_NUM = new Map(TABLE_CATALOG.map((t) => [t.num, t]));
const LEGACY_CODEC_IDS = TABLE_IDS.slice(0, 45);

const STAFF_CREDENTIALS = {
  DRSCOSMA: {
    role: 'drs',
    code: 'DRSCOSMA',
    displayName: 'Shipboard DRS Team',
    badge: 'SHIP DRS',
    desc: 'Full 77-table 3D/2D assignment control, Group Queue & S2 Token Issuer',
  },
  GENOVADRS: {
    role: 'genova',
    code: 'GENOVADRS',
    displayName: 'Genova Shoreside Hub',
    badge: 'GENOVA',
    desc: 'Dispatch group requests, monitor status pipeline & export SAPI TtgTab CSV',
  },
};

const DEFAULT_GROUP_REQUESTS = [
  {
    id: 'GRP-2026-044',
    code: 'A98XKJ90',
    groupName: 'Milano Corporate Incentive',
    cruiseDate: '18/10/2026 – 25/10/2026',
    seating: 'L',
    roomCode: 'T',
    targetPax: 44,
    genovaNotes: 'Corporate incentive group; prefers ocean window & adjacent Block 1–2 tables.',
    status: 'proposed',
    assignedTables: ['303', '305', '307', '399', '397', '403', '405', '468'],
    occupiedTables: ['301', '407', '374', '376', '409', '474'],
    relayoutRequest: null,
    approvalMode: null,
    ttgTabAssignments: [],
    outlookRef: 'COS-ARL-044',
    updatedAt: '2026-11-27T14:20:00Z',
  },
  {
    id: 'GRP-2026-086',
    code: 'ALPINE86',
    groupName: 'Swiss Alpine Club 86',
    cruiseDate: '25/10/2026 – 01/11/2026',
    seating: 'M',
    roomCode: 'T',
    targetPax: 86,
    genovaNotes: '86 pax agency group; sub-groups of 8–10 colleagues requesting larger tables together.',
    status: 'relayout_requested',
    assignedTables: [
      '309', '311', '313', '315', '391', '389', '409', '411', '413',
      '474', '476', '478', '456', '454', '452',
    ],
    occupiedTables: ['301', '303', '386', '388'],
    relayoutRequest: {
      mix: { 2: 0, 4: 4, 6: 7, 8: 1, 10: 2 },
      totalPax: 86,
      notes: 'Sub-groups want both 10-pax Grand Oak tables (419, 484) in Block 5 plus 8-pax & 6-pax tables nearby.',
      at: '2026-11-27T15:05:00Z',
    },
    approvalMode: null,
    ttgTabAssignments: [],
    outlookRef: 'COS-ARL-086',
    updatedAt: '2026-11-27T15:05:00Z',
  },
  {
    id: 'GRP-2026-028',
    code: 'DIAMOND28',
    groupName: 'Costa Club Diamond Family',
    cruiseDate: '18/10/2026 – 25/10/2026',
    seating: 'L',
    roomCode: 'T',
    targetPax: 28,
    genovaNotes: 'VIP Diamond family celebration in Block 5 Green Zone under Murano chandeliers.',
    status: 'approved_ttgtab',
    assignedTables: ['419', '383', '417', '381', '321', '323'],
    occupiedTables: ['301', '407', '472', '458'],
    relayoutRequest: null,
    approvalMode: 'ttgtab',
    ttgTabAssignments: [
      { tableNum: '419', cap: 10, bkgNo: '34592826', cabins: '10004, 10006, 10008', pax: 10 },
      { tableNum: '383', cap: 4, bkgNo: '34592831', cabins: '10012, 10014', pax: 4 },
      { tableNum: '417', cap: 4, bkgNo: '34592840', cabins: '10018', pax: 4 },
      { tableNum: '381', cap: 4, bkgNo: '34592845', cabins: '10022, 10024', pax: 4 },
      { tableNum: '321', cap: 4, bkgNo: '34592852', cabins: '10030', pax: 4 },
      { tableNum: '323', cap: 2, bkgNo: '34592859', cabins: '10032', pax: 2 },
    ],
    outlookRef: 'COS-ARL-028',
    updatedAt: '2026-11-27T13:45:00Z',
  },
];

// Shared Persistent Local Store (live real-time sync across Genova, Ship DRS & Agency during demo!)
const DRS_STORE = (() => {
  const KEY = 'costa_drs_requests_v2';
  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_GROUP_REQUESTS));
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return cloneDefaults();
      return parsed;
    } catch (_) {
      return cloneDefaults();
    }
  }
  let requests = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(requests));
    } catch (_) {}
  }

  function getAll() {
    return requests;
  }

  function getById(id) {
    return requests.find((r) => r.id === id) || null;
  }

  function findByCode(rawCode) {
    const norm = String(rawCode || '').toUpperCase().replace(/[\s\-_]+/g, '');
    return (
      requests.find((r) => String(r.code || '').toUpperCase().replace(/[\s\-_]+/g, '') === norm) ||
      null
    );
  }

  function upsert(reqObj) {
    const idx = requests.findIndex((r) => r.id === reqObj.id);
    reqObj.updatedAt = new Date().toISOString();
    if (idx >= 0) requests[idx] = reqObj;
    else requests.unshift(reqObj);
    save();
    return reqObj;
  }

  function reset() {
    requests = cloneDefaults();
    save();
    return requests;
  }

  return { getAll, getById, findByCode, upsert, reset };
})();

function computeTableMix(tableNumList) {
  const counts = {};
  let totalPax = 0;
  for (const num of tableNumList) {
    const meta = TABLE_BY_NUM.get(num);
    if (!meta) continue;
    counts[meta.pax] = (counts[meta.pax] || 0) + 1;
    totalPax += meta.pax;
  }
  const parts = Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
    .map((p) => `${counts[p]}×${p}P`);
  return {
    counts,
    totalPax,
    label: parts.length ? parts.join(' · ') : 'No tables assigned',
  };
}

function formatMixObj(mixObj) {
  if (!mixObj) return '--';
  const parts = [2, 4, 6, 8, 10]
    .filter((k) => Number(mixObj[k]) > 0)
    .map((k) => `${mixObj[k]}×${k}P`);
  return parts.length ? parts.join(' · ') : '--';
}

function getStatusBadgeInfo(status) {
  switch (status) {
    case 'pending_drs':
      return { text: 'New · Needs DRS', cls: 'st-pending' };
    case 'proposed':
      return { text: 'DRS Proposed', cls: 'st-proposed' };
    case 'relayout_requested':
      return { text: 'Re-Layout Req', cls: 'st-relayout' };
    case 'approved_free':
      return { text: 'Approved · Free', cls: 'st-approved' };
    case 'approved_ttgtab':
      return { text: 'Approved · TtgTab', cls: 'st-approved' };
    default:
      return { text: 'Active', cls: 'st-proposed' };
  }
}

// ============================================================================
// 1B. SELF-CONTAINED STATELESS DRS TOKEN CODEC V2 (77 TABLES · S2-...) + V1 LEGACY
//     100% Bit-for-Bit Synced with BOOKMARKLET_COSTA_DRS.txt!
// ============================================================================
const DRS_CODEC = (() => {
  const SLOT_MS = 30 * 60 * 1000;
  const SLOT_MOD = 1024;
  const TTL_SLOTS = [1, 4, 12, 24, 48, 96, 144, 336];
  const TTL_NAMES = ['30m', '2h', '6h', '12h', '24h', '48h', '72h', '7d'];
  const LABEL_ALPHABET = '_ ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-&./';

  // V2 Constants (100-bit header: 77-bit assigned tables + 9-bit pax + 10-bit slot + 3-bit ttl + 1-bit seating)
  const MASK50 = (1n << 50n) - 1n;
  const MASK100 = (1n << 100n) - 1n;

  // V1 Legacy Constants (66-bit header: 45-bit locked tables)
  const MASK33 = (1n << 33n) - 1n;
  const MASK66 = (1n << 66n) - 1n;

  function feistelF50(half50, roundKey) {
    let h = (half50 ^ roundKey) & MASK50;
    h = ((h * 0x15A4E3579D1Bn) ^ (h >> 17n)) & MASK50;
    h = ((h * 0x0D93B713C5A3n) ^ (h >> 23n)) & MASK50;
    return h & MASK50;
  }

  function scramble100(raw100) {
    let l = raw100 & MASK50;
    let r = (raw100 >> 50n) & MASK50;
    let r1 = l ^ feistelF50(r, 0x0C057A112345n);
    let l1 = r;
    let r2 = l1 ^ feistelF50(r1, 0x15E4A1D98765n);
    let l2 = r1;
    let r3 = l2 ^ feistelF50(r2, 0x0A98BA07F123n);
    let l3 = r2;
    return ((r3 << 50n) | l3) & MASK100;
  }

  function unscramble100(scr100) {
    let l3 = scr100 & MASK50;
    let r3 = (scr100 >> 50n) & MASK50;
    let r2 = l3;
    let l2 = r3 ^ feistelF50(r2, 0x0A98BA07F123n);
    let r1 = l2;
    let l1 = r2 ^ feistelF50(r1, 0x15E4A1D98765n);
    let r0 = l1;
    let l0 = r1 ^ feistelF50(r0, 0x0C057A112345n);
    return ((r0 << 50n) | l0) & MASK100;
  }

  function computeChecksum4V2(header100, labelInt) {
    let x = header100 ^ (labelInt * 0x9E3779B97F4A7C15n) ^ 0x2C057A5E4A1DA9n;
    x ^= x >> 50n;
    x = (x * 0x1A85EC539n) ^ (x >> 21n);
    x ^= x >> 11n;
    x ^= x >> 5n;
    return (x & 0xFn) ^ 0x5n;
  }

  function obfuscateLabelV2(labelInt, scrambled100, chk4) {
    if (labelInt <= 1n) return labelInt;
    const bLen = BigInt(labelInt.toString(2).length);
    const lowBits = bLen - 1n;
    if (lowBits <= 0n) return labelInt;
    let mask = 0n;
    let seed = (scrambled100 ^ (chk4 << 71n) ^ 0x5A3C96E1F4B2D7n) & MASK100;
    while (mask.toString(2).length < Number(lowBits) + 16) {
      seed = ((seed * 0x2545F4914F6CDD1Dn) ^ (seed >> 19n) ^ 0x1337C057A55n) & MASK100;
      mask = (mask << 32n) | (seed & 0xFFFFFFFFn);
    }
    return labelInt ^ (mask & ((1n << lowBits) - 1n));
  }

  function feistelF33(half33, roundKey) {
    let h = (half33 ^ roundKey) & MASK33;
    h = ((h * 0x15A4E357n) ^ (h >> 13n)) & MASK33;
    h = ((h * 0x0D93B713n) ^ (h >> 17n)) & MASK33;
    return h & MASK33;
  }

  function unscramble66(scr66) {
    let l3 = scr66 & MASK33;
    let r3 = (scr66 >> 33n) & MASK33;
    let r2 = l3;
    let l2 = r3 ^ feistelF33(r2, 0x0A98BA07n);
    let r1 = l2;
    let l1 = r2 ^ feistelF33(r1, 0x15E4A1D9n);
    let r0 = l1;
    let l0 = r1 ^ feistelF33(r0, 0x0C057A11n);
    return ((r0 << 33n) | l0) & MASK66;
  }

  function computeChecksum4V1(header66, labelInt) {
    let x = header66 ^ (labelInt * 0x9E3779B97F4A7C15n) ^ 0x2C057A5E4A1DA9n;
    x ^= x >> 33n;
    x = (x * 0x1A85EC539n) ^ (x >> 19n);
    x ^= x >> 9n;
    x ^= x >> 4n;
    return (x & 0xFn) ^ 0xAn;
  }

  function obfuscateLabelV1(labelInt, scrambledHeader66, chk4) {
    if (labelInt <= 1n) return labelInt;
    const bLen = BigInt(labelInt.toString(2).length);
    const lowBits = bLen - 1n;
    if (lowBits <= 0n) return labelInt;
    let mask = 0n;
    let seed = (scrambledHeader66 ^ (chk4 << 51n) ^ 0x5A3C96E1F4B2n) & MASK66;
    while (mask.toString(2).length < Number(lowBits) + 16) {
      seed = ((seed * 0x2545F4914F6CDD1Dn) ^ (seed >> 17n) ^ 0x1337C057An) & MASK66;
      mask = (mask << 32n) | (seed & 0xFFFFFFFFn);
    }
    return labelInt ^ (mask & ((1n << lowBits) - 1n));
  }

  function normalizeLabel(str) {
    const cleaned = String(str || '').toUpperCase().replace(/\s+/g, ' ').trim().slice(0, 18);
    let out = '';
    for (let i = 0; i < cleaned.length; i++) {
      out += LABEL_ALPHABET.indexOf(cleaned[i]) > 0 ? cleaned[i] : '-';
    }
    return out;
  }

  function encodeLabelToInt(str) {
    const norm = normalizeLabel(str);
    let val = 0n;
    for (let i = norm.length - 1; i >= 0; i--) {
      const idx = LABEL_ALPHABET.indexOf(norm[i]);
      if (idx > 0) val = val * 42n + BigInt(idx);
    }
    return val;
  }

  function decodeIntToLabel(val) {
    if (val === 0n) return 'VIP Group Guest';
    const chars = [];
    let temp = val;
    let safety = 0;
    while (temp > 0n && safety < 24) {
      const rem = Number(temp % 42n);
      if (rem <= 0 || rem >= LABEL_ALPHABET.length) return null;
      chars.push(LABEL_ALPHABET[rem]);
      temp = temp / 42n;
      safety++;
    }
    if (temp > 0n) return null;
    return chars.join('');
  }

  function formatDurationRemaining(remainingMs) {
    if (remainingMs <= 0) return 'Expired';
    const totalMins = Math.ceil(remainingMs / 60000);
    if (totalMins < 60) return `${totalMins}m left`;
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs < 48) return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return `${days}d ${remHrs}h left`;
  }

  // Encode V2 77-table token (S2-XXXXX-...)
  function encodeToken({
    assignedTables = [],
    targetPax = 44,
    groupName = 'VIP GROUP',
    ttlIdx = 4,
    seating = 'L',
    nowMs = Date.now(),
  }) {
    const assignedSet = new Set(assignedTables.map(String));
    let mask77 = 0n;
    for (let i = 0; i < TABLE_IDS.length; i++) {
      if (assignedSet.has(TABLE_IDS[i])) mask77 |= 1n << BigInt(i);
    }
    const clampedPax = Math.max(1, Math.min(336, Math.round(Number(targetPax) || 44)));
    const issuedSlot = Math.floor(nowMs / SLOT_MS) & (SLOT_MOD - 1);
    const validTtlIdx = Math.max(0, Math.min(7, Number(ttlIdx) || 4));
    const seatBit = seating === 'L' ? 1n : 0n;

    const header100 =
      mask77 |
      (BigInt(clampedPax) << 77n) |
      (BigInt(issuedSlot) << 86n) |
      (BigInt(validTtlIdx) << 96n) |
      (seatBit << 99n);

    const labelInt = encodeLabelToInt(groupName);
    const chk4 = computeChecksum4V2(header100, labelInt);
    const scr100 = scramble100(header100);
    const obfLabel = obfuscateLabelV2(labelInt, scr100, chk4);
    const finalBig = (obfLabel << 104n) | (chk4 << 100n) | scr100;
    const rawB36 = finalBig.toString(36).toUpperCase().padStart(21, '0');
    return 'S2-' + rawB36.match(/.{1,5}/g).join('-');
  }

  function decodeToken(rawInput, nowMs = Date.now()) {
    const trimmed = String(rawInput || '').trim().toUpperCase();
    const cleaned = trimmed.replace(/[\s\-_]+/g, '');
    if (!cleaned) return { valid: false, reason: 'Empty access code.' };

    // 1) Staff Credentials (Ship DRS or Genova Shoreside)
    if (STAFF_CREDENTIALS[cleaned]) {
      const s = STAFF_CREDENTIALS[cleaned];
      return {
        valid: true,
        isExpired: false,
        role: s.role,
        code: s.code,
        groupName: s.displayName,
        badge: s.badge,
        desc: s.desc,
        expiryLabel: 'Staff Workspace · Active',
      };
    }

    // 2) Live Local Store Request Match (Demo presets & DRS-published live S2 codes!)
    const storedReq = DRS_STORE.findByCode(trimmed);
    if (storedReq) {
      return {
        valid: true,
        isExpired: false,
        role: 'agency',
        requestId: storedReq.id,
        code: storedReq.code,
        groupName: storedReq.groupName,
        targetPax: storedReq.targetPax,
        seating: storedReq.seating || 'L',
        assignedTables: [...storedReq.assignedTables],
        lockedTables: TABLE_IDS.filter((id) => !storedReq.assignedTables.includes(id)),
        status: storedReq.status,
        expiryLabel: `${storedReq.seating === 'M' ? 'Main' : 'Late'} Seating · Active`,
      };
    }

    // 3) Stateless V2 77-Table Token (S2-...)
    if (cleaned.startsWith('S2') && cleaned.length >= 22 && cleaned.length <= 48) {
      const body = cleaned.slice(2);
      if (!/^[0-9A-Z]+$/.test(body)) {
        return { valid: false, reason: 'Invalid character in V2 DRS token.' };
      }
      let finalBig = 0n;
      for (let i = 0; i < body.length; i++) {
        const d = parseInt(body[i], 36);
        if (Number.isNaN(d)) return { valid: false, reason: 'Invalid character in code.' };
        finalBig = finalBig * 36n + BigInt(d);
      }
      const scr100 = finalBig & MASK100;
      const chk4 = (finalBig >> 100n) & 0xFn;
      const obfLabel = finalBig >> 104n;
      const header100 = unscramble100(scr100);
      const labelInt = obfuscateLabelV2(obfLabel, scr100, chk4);
      if (computeChecksum4V2(header100, labelInt) !== chk4) {
        return { valid: false, reason: 'V2 access code checksum failed. Please verify the code.' };
      }
      const groupName = decodeIntToLabel(labelInt);
      if (!groupName) return { valid: false, reason: 'Corrupted group label in token.' };

      const mask77 = header100 & ((1n << 77n) - 1n);
      const targetPax = Number((header100 >> 77n) & 0x1FFn);
      const issuedSlot = Number((header100 >> 86n) & 0x3FFn);
      const ttlIdx = Number((header100 >> 96n) & 0x7n);
      const seating = ((header100 >> 99n) & 1n) === 1n ? 'L' : 'M';

      if (targetPax < 1 || targetPax > 336) {
        return { valid: false, reason: 'Invalid group capacity in V2 token.' };
      }

      const assignedTables = [];
      for (let i = 0; i < TABLE_IDS.length; i++) {
        if ((mask77 & (1n << BigInt(i))) !== 0n) assignedTables.push(TABLE_IDS[i]);
      }

      const nowSlot = Math.floor(nowMs / SLOT_MS) & (SLOT_MOD - 1);
      let elapsedSlots = (nowSlot - issuedSlot + SLOT_MOD) & (SLOT_MOD - 1);
      if (elapsedSlots === SLOT_MOD - 1) elapsedSlots = 0;
      const allowedSlots = TTL_SLOTS[ttlIdx] || 48;
      const isExpired = elapsedSlots > allowedSlots;
      const remainingSlots = Math.max(0, allowedSlots - elapsedSlots);
      const remainingMs = isExpired ? 0 : Math.max(0, (remainingSlots - 1) * SLOT_MS + (SLOT_MS - (nowMs % SLOT_MS)));
      const formattedCode = 'S2-' + body.match(/.{1,5}/g).join('-');

      return {
        valid: true,
        isExpired,
        role: 'agency',
        requestId: null,
        code: formattedCode,
        groupName,
        targetPax,
        seating,
        assignedTables,
        lockedTables: TABLE_IDS.filter((id) => !assignedTables.includes(id)),
        status: 'proposed',
        ttlName: TTL_NAMES[ttlIdx],
        issuedSlot,
        expiryLabel: isExpired
          ? `Expired (${TTL_NAMES[ttlIdx]} window ended)`
          : `${formatDurationRemaining(remainingMs)} · ${seating === 'M' ? 'Main' : 'Late'}`,
      };
    }

    // 4) Legacy V1 45-Table Token Backward Compatibility
    if (cleaned.length >= 14 && cleaned.length <= 42 && /^[0-9A-Z]+$/.test(cleaned)) {
      let finalBig = 0n;
      for (let i = 0; i < cleaned.length; i++) {
        const d = parseInt(cleaned[i], 36);
        if (Number.isNaN(d)) return { valid: false, reason: 'Invalid character in code.' };
        finalBig = finalBig * 36n + BigInt(d);
      }
      const scr66 = finalBig & MASK66;
      const chk4 = (finalBig >> 66n) & 0xFn;
      const obfLabel = finalBig >> 70n;
      const header66 = unscramble66(scr66);
      const labelInt = obfuscateLabelV1(obfLabel, scr66, chk4);
      if (computeChecksum4V1(header66, labelInt) !== chk4) {
        return { valid: false, reason: 'Access code not recognized. Use a valid Group Code or Staff Code.' };
      }
      const groupName = decodeIntToLabel(labelInt);
      if (!groupName) return { valid: false, reason: 'Corrupted group label in token.' };
      const mask45 = header66 & ((1n << 45n) - 1n);
      const targetPax = Number((header66 >> 45n) & 0xFFn);
      const issuedSlot = Number((header66 >> 53n) & 0x3FFn);
      const ttlIdx = Number((header66 >> 63n) & 0x7n);
      const lockedSet = new Set();
      for (let i = 0; i < LEGACY_CODEC_IDS.length; i++) {
        if ((mask45 & (1n << BigInt(i))) !== 0n) lockedSet.add(LEGACY_CODEC_IDS[i]);
      }
      const assignedTables = LEGACY_CODEC_IDS.filter((id) => !lockedSet.has(id));
      const nowSlot = Math.floor(nowMs / SLOT_MS) & (SLOT_MOD - 1);
      let elapsedSlots = (nowSlot - issuedSlot + SLOT_MOD) & (SLOT_MOD - 1);
      if (elapsedSlots === SLOT_MOD - 1) elapsedSlots = 0;
      const allowedSlots = TTL_SLOTS[ttlIdx] || 48;
      const isExpired = elapsedSlots > allowedSlots;
      return {
        valid: true,
        isExpired,
        role: 'agency',
        requestId: null,
        code: cleaned.match(/.{1,5}/g).join('-'),
        groupName,
        targetPax: Math.max(1, Math.min(220, targetPax || 44)),
        seating: 'L',
        assignedTables,
        lockedTables: TABLE_IDS.filter((id) => !assignedTables.includes(id)),
        status: 'proposed',
        expiryLabel: isExpired ? 'Expired (Legacy V1)' : 'Legacy V1 Token · Active',
      };
    }

    return {
      valid: false,
      reason: 'Unrecognized code. Enter a Group Code (e.g. A98XKJ90, S2-...) or Staff Code (DRSCOSMA / GENOVADRS).',
    };
  }

  return { encodeToken, decodeToken, formatDurationRemaining };
})();

const WALK_SPOTS = {
  crossroads: {
    pos: new THREE.Vector3(14.85, 1.52, -8.73),
    yaw: Math.PI * 0.5,
    pitch: -0.02,
  },
  corridor_b12: {
    pos: new THREE.Vector3(5.2, 1.62, -8.73),
    yaw: Math.PI * 0.5,
    pitch: -0.05,
  },
  corridor_b34: {
    pos: new THREE.Vector3(20.6, 1.62, -8.73),
    yaw: -Math.PI * 0.5,
    pitch: -0.05,
  },
  b1_center: {
    pos: new THREE.Vector3(7.6, 1.62, -4.5),
    yaw: Math.PI * 0.35,
    pitch: -0.05,
  },
  b2_center: {
    pos: new THREE.Vector3(5.2, 1.62, -13.2),
    yaw: -Math.PI * 0.25,
    pitch: -0.05,
  },
  b3_center: {
    pos: new THREE.Vector3(18.2, 1.62, -4.5),
    yaw: -Math.PI * 0.35,
    pitch: -0.05,
  },
  b4_center: {
    pos: new THREE.Vector3(20.6, 1.62, -13.2),
    yaw: -Math.PI * 0.65,
    pitch: -0.05,
  },
  b5_center: {
    pos: new THREE.Vector3(29.8, 1.62, -8.73),
    yaw: -Math.PI * 0.5,
    pitch: -0.04,
  },
};

// ============================================================================
// 2. HIGH-PERFORMANCE SCENE, RENDERERS, STATIC GEOMETRY BATCHER & CAMERAS
// ============================================================================
const canvas = document.getElementById('webgl-canvas');
const css2dContainer = document.getElementById('css2d-layer');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
// Cap pixelRatio at 1.5x for locked 60+ FPS on Retina/4K presentation displays with full MSAA sharpness
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight - 57);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

function requestShadowUpdate() {
  renderer.shadowMap.needsUpdate = true;
}

// High-FPS Geometry Batcher: Merges hundreds of static meshes sharing the same material into 1 draw call
function batchStaticMeshesInGroup(rootContainer, meshList, parentTarget) {
  const buckets = new Map();
  rootContainer.updateWorldMatrix(true, true);
  const invParentMat = parentTarget.matrixWorld.clone().invert();

  for (const mesh of meshList) {
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry || Array.isArray(mesh.material)) continue;
    const geom = mesh.geometry;
    if (!geom.attributes.position || !geom.attributes.normal) continue;

    const hasUV = Boolean(geom.attributes.uv);
    const isIndexed = Boolean(geom.index);
    const key = `${mesh.material.uuid}_${hasUV ? 1 : 0}_${isIndexed ? 1 : 0}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}`;

    if (!buckets.has(key)) {
      buckets.set(key, {
        material: mesh.material,
        hasUV,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        geoms: [],
        sourceMeshes: [],
      });
    }
    const b = buckets.get(key);

    const cloned = new THREE.BufferGeometry();
    cloned.setAttribute('position', geom.attributes.position.clone());
    cloned.setAttribute('normal', geom.attributes.normal.clone());
    if (hasUV) {
      cloned.setAttribute('uv', geom.attributes.uv.clone());
    }
    if (isIndexed) {
      cloned.setIndex(geom.index.clone());
    }

    const relMatrix = new THREE.Matrix4().multiplyMatrices(invParentMat, mesh.matrixWorld);
    cloned.applyMatrix4(relMatrix);

    b.geoms.push(cloned);
    b.sourceMeshes.push(mesh);
  }

  const createdMeshes = [];
  for (const [, b] of buckets) {
    if (b.geoms.length < 2) {
      b.geoms.forEach((g) => g.dispose());
      continue;
    }
    try {
      const mergedGeo = mergeGeometries(b.geoms, false);
      if (mergedGeo) {
        const batchedMesh = new THREE.Mesh(mergedGeo, b.material);
        batchedMesh.castShadow = b.castShadow;
        batchedMesh.receiveShadow = b.receiveShadow;
        batchedMesh.matrixAutoUpdate = false;
        batchedMesh.updateMatrix();
        parentTarget.add(batchedMesh);
        createdMeshes.push(batchedMesh);

        for (const src of b.sourceMeshes) {
          if (src.parent) src.parent.remove(src);
        }
      }
    } catch (_) {
      // Fallback: leave original meshes if merge fails
    }
    b.geoms.forEach((g) => g.dispose());
  }
  return createdMeshes;
}

// Deduplicated Material Optimizer: replaces heavy MeshPhysicalMaterial (clearcoat/sheen/specular)
// and double-pass KHR_materials_transmission with ultra-fast MeshStandardMaterial at 100% visual fidelity!
const optimizedMaterialCache = new Map();
const DOUBLE_SIDED_NAME_KEYS = [
  'Glass',
  'Blind',
  'Decal',
  'AO',
  'Shadow',
  'Plate',
  'Art',
  'Leaf',
  'Vase',
  'Pendant',
  'Chandelier',
  'Grille',
  'ExitSign',
  'Daylight',
  'Rim',
  'Frame',
];

function isMeshThinDoubleSided(meshName, matName) {
  const combined = `${meshName || ''}_${matName || ''}`;
  for (let i = 0; i < DOUBLE_SIDED_NAME_KEYS.length; i++) {
    if (combined.includes(DOUBLE_SIDED_NAME_KEYS[i])) return true;
  }
  return false;
}

function optimizeToStandardMaterial(srcMat, meshName, forceDoubleSide = false) {
  if (!srcMat) return srcMat;
  const wantDouble = forceDoubleSide || isMeshThinDoubleSided(meshName, srcMat.name);
  const cacheKey = `${srcMat.uuid}_${wantDouble ? 1 : 0}`;
  if (optimizedMaterialCache.has(cacheKey)) {
    return optimizedMaterialCache.get(cacheKey);
  }

  let mat = srcMat;
  const hasTransmission = Boolean(srcMat.transmission && srcMat.transmission > 0.01);
  if (srcMat.isMeshPhysicalMaterial || hasTransmission) {
    const std = new THREE.MeshStandardMaterial({
      name: srcMat.name,
      color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
      map: srcMat.map || null,
      normalMap: srcMat.normalMap || null,
      normalScale: srcMat.normalScale ? srcMat.normalScale.clone() : new THREE.Vector2(1, 1),
      bumpMap: srcMat.bumpMap || null,
      bumpScale: srcMat.bumpScale ?? 1,
      roughnessMap: srcMat.roughnessMap || null,
      roughness: srcMat.roughness ?? 0.7,
      metalnessMap: srcMat.metalnessMap || null,
      metalness: srcMat.metalness ?? 0.0,
      emissive: srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: srcMat.emissiveMap || null,
      emissiveIntensity: srcMat.emissiveIntensity ?? 1.0,
      alphaMap: srcMat.alphaMap || null,
      alphaTest: srcMat.alphaTest ?? 0,
      transparent: srcMat.transparent || hasTransmission,
      opacity: srcMat.opacity ?? 1.0,
      depthWrite: srcMat.depthWrite,
      depthTest: srcMat.depthTest,
      vertexColors: srcMat.vertexColors,
      polygonOffset: srcMat.polygonOffset,
      polygonOffsetFactor: srcMat.polygonOffsetFactor,
      polygonOffsetUnits: srcMat.polygonOffsetUnits,
      envMapIntensity: srcMat.envMapIntensity ?? 1.0,
      side: wantDouble ? THREE.DoubleSide : THREE.FrontSide,
    });

    // Replace expensive double-pass KHR_materials_transmission with crisp reflective transparent glass!
    if (hasTransmission) {
      const mLower = (srcMat.name || '').toLowerCase();
      std.transparent = true;
      std.depthWrite = false;
      std.roughness = 0.08;
      std.metalness = 0.10;
      std.envMapIntensity = 1.40;
      std.opacity = mLower.includes('window') ? 0.22 : 0.62;
    }
    mat = std;
  } else {
    mat.side = wantDouble ? THREE.DoubleSide : THREE.FrontSide;
  }

  optimizedMaterialCache.set(cacheKey, mat);
  return mat;
}

function fixFloorAndCarpetMesh(child) {
  const n = child.name || '';
  if (n.includes('Floor_Dining_Carpet_Alcove')) {
    child.visible = false;
    return;
  }
  if (child.material) {
    if (Array.isArray(child.material)) {
      child.material = child.material.map((m) => optimizeToStandardMaterial(m, n, false));
    } else {
      child.material = optimizeToStandardMaterial(child.material, n, false);
    }
  }
  if (
    n.includes('Floor_Block2_Carpet_Alcove') ||
    n.includes('Floor_Rotunda_Aft_Tile')
  ) {
    child.position.y -= 0.006;
    if (child.material) {
      child.material = child.material.clone();
      child.material.polygonOffset = true;
      child.material.polygonOffsetFactor = 4;
      child.material.polygonOffsetUnits = 4;
    }
  }

  const mats = Array.isArray(child.material) ? child.material : [child.material];
  for (const mat of mats) {
    if (!mat) continue;
    if (mat.map && mat.map.anisotropy < maxAnisotropy) {
      mat.map.anisotropy = maxAnisotropy;
      mat.map.needsUpdate = true;
    }
    if (mat.bumpMap && mat.bumpMap.anisotropy < maxAnisotropy) {
      mat.bumpMap.anisotropy = maxAnisotropy;
      mat.bumpMap.needsUpdate = true;
    }
    if (
      (mat.name && mat.name.includes('Mat_Arlecchino_Carpet')) ||
      n.includes('Carpet')
    ) {
      mat.roughness = 0.92;
      mat.metalness = 0.0;
      mat.needsUpdate = true;
    }
    if (n.startsWith('B5_Pendant_')) {
      mat.transparent = false;
      mat.depthWrite = true;
      mat.depthTest = true;
      mat.needsUpdate = true;
    }
  }
}

const labelRenderer = new CSS2DRenderer({ element: css2dContainer });
labelRenderer.setSize(window.innerWidth, window.innerHeight - 57);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b2842);
scene.fog = new THREE.FogExp2(0x164466, 0.00095);

const viewAspect = window.innerWidth / Math.max(1, window.innerHeight - 57);
const perspCamera = new THREE.PerspectiveCamera(42, viewAspect, 0.1, 2600);

const orthoFrustumH = 21.8;
const orthoCamera = new THREE.OrthographicCamera(
  (-orthoFrustumH * viewAspect) / 2,
  (orthoFrustumH * viewAspect) / 2,
  orthoFrustumH / 2,
  -orthoFrustumH / 2,
  0.1,
  120
);

let activeCamera = perspCamera;
let css2dDirty = true;

const controls = new OrbitControls(perspCamera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxDistance = 135;
controls.minDistance = 1.2;

let isOrbitDragging = false;
controls.addEventListener('start', () => {
  isOrbitDragging = true;
});
controls.addEventListener('change', () => {
  css2dDirty = true;
});
controls.addEventListener('end', () => {
  isOrbitDragging = false;
  css2dDirty = true;
});

// Global Lighting & Lightweight Procedural Mediterranean IBL Environment (Zero network bytes, 0ms/frame!)
const shipEnvMap = (() => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  // Procedural Mediterranean daylight sky-to-sea reflection dome for crisp glass, emerald balconies & hull lacquer
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vec3 d = normalize(vPos);
        vec3 sunDir = normalize(vec3(0.62, 0.50, 0.60));
        vec3 skyZenith = vec3(0.14, 0.44, 0.78);
        vec3 skyHorizon = vec3(0.76, 0.90, 0.98);
        vec3 seaDeep = vec3(0.05, 0.28, 0.42);
        vec3 col = d.y >= 0.0
          ? mix(skyHorizon, skyZenith, pow(d.y, 0.55))
          : mix(skyHorizon * 0.72, seaDeep, pow(clamp(-d.y, 0.0, 1.0), 0.45));
        float sunSpec = pow(max(dot(d, sunDir), 0.0), 28.0);
        col += vec3(1.8, 1.65, 1.35) * sunSpec;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const envRT = pmrem.fromScene(envScene, 0.03);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return envRT.texture;
})();

scene.environment = shipEnvMap;

const ambientLight = new THREE.AmbientLight(0xfff7eb, 0.26);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xd4eeff, 0x164a66, 0.74);
hemiLight.position.set(0, 32, 0);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4e2, 3.25);
sunLight.position.set(42, 34, 40);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.bias = -0.0003;
sunLight.shadow.normalBias = 0.035;
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 125;
sunLight.shadow.camera.left = -38;
sunLight.shadow.camera.right = 38;
sunLight.shadow.camera.top = 22;
sunLight.shadow.camera.bottom = -22;
sunLight.shadow.camera.updateProjectionMatrix();
scene.add(sunLight);

// Subtle cool Mediterranean sky rim fill (shadowless, active only on exterior ship stage for crisp 3D depth)
const shipRimLight = new THREE.DirectionalLight(0x88ccff, 0.58);
shipRimLight.position.set(-40, 22, -34);
shipRimLight.castShadow = false;
scene.add(shipRimLight);

// Optimized Interior Fill Lighting (3 wide-radius lights -> fast PBR fragment shader)
const interiorLightGroup = new THREE.Group();
scene.add(interiorLightGroup);
[
  [5.2, 3.4, -8.73, 0xffeacc, 2.1, 32.0],  // Forward Blocks 1 & 2 + Crossroads fill
  [20.6, 3.4, -8.73, 0xffeacc, 2.1, 32.0], // Aft Blocks 3 & 4 + Crossroads fill
  [34.2, 3.4, -8.73, 0xffeacc, 2.1, 32.0], // Block 5 (Green Zone) fill
].forEach(([lx, ly, lz, col, intensity, dist]) => {
  const pt = new THREE.PointLight(col, intensity, dist, 0.75);
  pt.castShadow = false;
  pt.position.set(lx, ly, lz);
  interiorLightGroup.add(pt);
});
interiorLightGroup.visible = false;

// ============================================================================
// 3. BOUNDLESS MEDITERRANEAN SEASCAPE, SKY DOME, MOUNTAINS & MARINE LIFE
// ============================================================================
const shipStageGroup = new THREE.Group();
scene.add(shipStageGroup);

const sunDirNorm = new THREE.Vector3(42, 34, 40).normalize();

// 3A. Seamless Sunlit Mediterranean Daylight Sky Dome
const skyDomeGeo = new THREE.SphereGeometry(1420, 40, 20);
const skyDomeMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uSunDir: { value: sunDirNorm },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vWorldPos;
    uniform vec3 uSunDir;
    void main() {
      vec3 dir = normalize(vWorldPos);
      float elev = clamp(dir.y, 0.0, 1.0);
      vec3 zenithCol = vec3(0.055, 0.215, 0.405);
      vec3 midSkyCol = vec3(0.145, 0.395, 0.615);
      vec3 horizonCol = vec3(0.365, 0.585, 0.725);

      vec3 col = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.24, elev));
      col = mix(col, zenithCol, smoothstep(0.18, 0.78, elev));

      float sunAmt = max(dot(dir, uSunDir), 0.0);
      col += vec3(0.36, 0.28, 0.16) * pow(sunAmt, 7.0) * (1.0 - elev * 0.65);
      col += vec3(0.95, 0.86, 0.65) * pow(sunAmt, 96.0) * 0.55;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
skyDomeMesh.matrixAutoUpdate = false;
shipStageGroup.add(skyDomeMesh);

// 3B. Boundless Circular Animated Mediterranean Ocean Shader
const oceanGeo = new THREE.CircleGeometry(1380, 96);
oceanGeo.rotateX(-Math.PI / 2);

const oceanUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: sunDirNorm },
};

const oceanMat = new THREE.ShaderMaterial({
  uniforms: oceanUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    uniform float uTime;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float r = length(wp.xz);
      float hullMask = smoothstep(26.0, 55.0, r);
      float swell =
        sin(wp.x * 0.08 + uTime * 1.1) * 0.12 +
        cos(wp.z * 0.09 - uTime * 0.9) * 0.10;
      wp.y += swell * hullMask * (1.0 - smoothstep(450.0, 1100.0, r));
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform vec3 uSunDir;

    vec2 waveGrad(vec2 p, float t) {
      vec2 g = vec2(0.0);
      float p1 = dot(p, vec2(0.24, 0.17)) + t * 1.35;
      g += vec2(0.24, 0.17) * cos(p1) * 0.42;
      float p2 = dot(p, vec2(-0.19, 0.28)) - t * 1.15;
      g += vec2(-0.19, 0.28) * cos(p2) * 0.34;
      float p3 = dot(p, vec2(0.62, -0.48)) + t * 2.15;
      g += vec2(0.62, -0.48) * cos(p3) * 0.22;
      float p4 = dot(p, vec2(-0.88, -0.74)) - t * 2.85;
      g += vec2(-0.88, -0.74) * cos(p4) * 0.14;
      return g;
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      float dist = length(xz);

      float detailFade = 1.0 - smoothstep(140.0, 750.0, dist);
      vec2 grad = waveGrad(xz, uTime) * (0.25 + 0.75 * detailFade);
      vec3 N = normalize(vec3(-grad.x * 0.28, 1.0, -grad.y * 0.28));

      vec3 V = normalize(cameraPosition - vWorldPos);
      float NoV = max(dot(N, V), 0.001);

      float fresnel = pow(1.0 - NoV, 4.2);
      fresnel = clamp(0.06 + 0.88 * fresnel, 0.0, 1.0);

      vec3 deepWater = vec3(0.020, 0.165, 0.305);
      vec3 shallowTurquoise = vec3(0.045, 0.425, 0.555);
      vec3 skyReflect = vec3(0.285, 0.535, 0.695);

      float hullProx = 1.0 - smoothstep(8.0, 62.0, dist);
      vec3 baseWater = mix(deepWater, shallowTurquoise, hullProx * 0.68 + 0.18 * (1.0 - NoV));
      vec3 waterCol = mix(baseWater, skyReflect, fresnel * 0.78);

      vec3 H = normalize(uSunDir + V);
      float specBroad = pow(max(dot(N, H), 0.0), 42.0);
      float specSparkle = pow(max(dot(N, H), 0.0), 240.0);
      waterCol += vec3(0.95, 0.86, 0.65) * (specBroad * 0.28 + specSparkle * 1.3) * detailFade;

      vec2 shipUV = vec2(xz.x / 35.5, xz.y / 6.2);
      float shipEllip = length(shipUV);
      float wakeHalo = smoothstep(1.65, 0.98, shipEllip) * smoothstep(0.75, 1.02, shipEllip);
      float foamNoise =
        0.5 + 0.5 * sin(xz.x * 2.4 + uTime * 3.2 + sin(xz.y * 2.8 - uTime * 2.1));
      float hullFoamRing =
        smoothstep(1.18, 0.99, shipEllip) *
        smoothstep(0.86, 1.0, shipEllip) *
        (0.55 + 0.45 * foamNoise);

      float sternMask = smoothstep(-28.0, -36.0, xz.x) * (1.0 - smoothstep(-36.0, -135.0, xz.x));
      float wakeWidth = 3.2 + max(0.0, (-30.0 - xz.x) * 0.14);
      float sternTrail =
        sternMask *
        exp(-(xz.y * xz.y) / (wakeWidth * wakeWidth)) *
        (0.45 + 0.55 * sin(xz.x * 1.5 - uTime * 4.5) * cos(xz.y * 1.9));

      waterCol = mix(waterCol, vec3(0.16, 0.62, 0.72), clamp(wakeHalo * 0.55 + sternTrail * 0.45, 0.0, 0.65));
      waterCol = mix(waterCol, vec3(0.92, 0.97, 1.0), clamp(hullFoamRing * 0.75 + sternTrail * 0.38, 0.0, 0.85));

      vec3 horizonMist = vec3(0.365, 0.585, 0.725);
      float horizonFactor = smoothstep(380.0, 1220.0, dist);
      waterCol = mix(waterCol, horizonMist, horizonFactor);

      gl_FragColor = vec4(waterCol, 1.0);
    }
  `,
});

const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
oceanMesh.position.y = -0.05;
oceanMesh.matrixAutoUpdate = false;
oceanMesh.updateMatrix();
shipStageGroup.add(oceanMesh);

// 3C. 360° Surrounding Mediterranean Coastal Mountains & Islands Ring
function buildMediterraneanMountainRing() {
  const segsTheta = 144;
  const segsRad = 22;
  const innerR = 480;
  const outerR = 1120;

  const geo = new THREE.PlaneGeometry(1, 1, segsTheta, segsRad);
  const posAttr = geo.attributes.position;

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function ridgeHeight(theta, rNorm) {
    const env = Math.sin(Math.pow(rNorm, 0.78) * Math.PI);
    const w1 = Math.sin(theta * 3.0 + 0.4) * 0.5 + 0.5;
    const w2 = Math.cos(theta * 5.0 - 1.2) * 0.5 + 0.5;
    const w3 = Math.sin(theta * 11.0 + 2.1) * 0.5 + 0.5;
    const w4 = Math.cos(theta * 19.0 - 0.7) * 0.5 + 0.5;
    const w5 = Math.sin(theta * 31.0 + 1.5) * 0.5 + 0.5;

    const straitMask = smoothstep(0.18, 0.52, w1 * 0.7 + w2 * 0.3);
    const ridge1 = 1.0 - Math.abs(Math.sin(theta * 7.0 + rNorm * 2.6));
    const ridge2 = 1.0 - Math.abs(Math.cos(theta * 13.0 - rNorm * 3.4));
    const peaks =
      Math.pow(ridge1, 1.7) * 54.0 +
      Math.pow(ridge2, 2.1) * 34.0 +
      w3 * 18.0 +
      w4 * 9.0 +
      w5 * 4.5;

    return Math.max(-1.5, peaks * env * straitMask - 0.8);
  }

  for (let i = 0; i < posAttr.count; i++) {
    const u = posAttr.getX(i) + 0.5;
    const v = posAttr.getY(i) + 0.5;
    const theta = u * Math.PI * 2.0;

    const coastMeander =
      Math.sin(theta * 6.0) * 28.0 +
      Math.cos(theta * 14.0 + 1.1) * 16.0;
    const r = innerR + coastMeander * (1.0 - v) + v * (outerR - innerR);

    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const y = ridgeHeight(theta, v);

    posAttr.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();

  const mtnMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDirNorm },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      uniform vec3 uSunDir;
      void main() {
        if (vWorldPos.y < -0.06) discard;

        vec3 N = normalize(vNormal);
        float diff = max(dot(N, uSunDir), 0.0);

        vec3 baseCoast = vec3(0.045, 0.145, 0.235);
        vec3 rockSlope = vec3(0.095, 0.245, 0.365);
        vec3 warmPeak = vec3(0.245, 0.395, 0.505);

        float hNorm = clamp(vWorldPos.y / 78.0, 0.0, 1.0);
        vec3 terrainCol = mix(baseCoast, rockSlope, smoothstep(0.05, 0.55, hNorm));
        terrainCol = mix(terrainCol, warmPeak, smoothstep(0.45, 0.95, hNorm) * (0.4 + 0.6 * diff));
        terrainCol *= (0.62 + 0.58 * diff);

        float shoreLine = 1.0 - smoothstep(0.0, 1.8, vWorldPos.y);
        terrainCol = mix(terrainCol, vec3(0.28, 0.56, 0.68), shoreLine * 0.38);

        float dist = length(vWorldPos.xz);
        vec3 horizonMist = vec3(0.365, 0.585, 0.725);
        float haze = smoothstep(380.0, 1020.0, dist);
        haze = clamp(haze + (1.0 - hNorm) * 0.22, 0.0, 0.92);

        vec3 finalCol = mix(terrainCol, horizonMist, haze);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const mtnMesh = new THREE.Mesh(geo, mtnMat);
  mtnMesh.matrixAutoUpdate = false;
  mtnMesh.updateMatrix();
  shipStageGroup.add(mtnMesh);
}

buildMediterraneanMountainRing();

// ============================================================================
// 3D. ANIMATED MEDITERRANEAN MARINE LIFE (WHALE, DOLPHIN/TUNA POD & FISH SCHOOL)
//     Passes naturally alongside the ship in alternating lanes (Never circles!)
// ============================================================================
const marineLifeSystem = (() => {
  const group = new THREE.Group();
  shipStageGroup.add(group);

  // 1. Build Sculpted Fin Whale Mesh (With Horizontal Cetacean Tail Flukes & Blowhole Spray)
  function createWhaleGeometry() {
    const geoms = [];
    // Fusiform whale body along Z (-6.5m tail to +5.5m snout)
    const bodyGeo = new THREE.SphereGeometry(1, 24, 16);
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Stretch along Z: length ~13m
      const zNorm = z; // -1..+1
      const zLen = zNorm * 6.4;
      // Taper gently toward tail (zNorm < 0) and sleek rostrum snout (zNorm > 0)
      const tailTaper = zNorm < 0 ? Math.pow(1.0 + zNorm * 0.82, 1.35) : 1.0 - Math.pow(zNorm, 1.8) * 0.55;
      const widthScale = 1.25 * tailTaper;
      const heightScale = (zNorm > 0.2 ? 0.85 : 1.05) * tailTaper;
      x *= widthScale;
      y *= heightScale;
      // Flatten belly slightly and arch the dorsal back
      if (y > 0) y *= 1.15;
      else y *= 0.82;
      pos.setXYZ(i, x, y, zLen);
    }
    bodyGeo.computeVertexNormals();
    geoms.push(bodyGeo);

    // Horizontal Cetacean Tail Flukes (Unmistakably a Whale, NOT a vertical shark fin!)
    const flukeGeo = new THREE.BoxGeometry(3.6, 0.14, 1.35, 8, 1, 4);
    const fPos = flukeGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fy = fPos.getY(i);
      const fz = fPos.getZ(i);
      const ax = Math.abs(fx) / 1.8;
      // Sweep fluke tips backward
      const sweepZ = -ax * ax * 0.85;
      const chordScale = 1.0 - ax * 0.65;
      fPos.setXYZ(i, fx, fy * (1.0 - ax * 0.5), fz * chordScale + sweepZ - 6.35);
    }
    flukeGeo.computeVertexNormals();
    geoms.push(flukeGeo);

    // Pectoral Flippers (Left & Right)
    [-1, 1].forEach((side) => {
      const flipGeo = new THREE.BoxGeometry(2.1, 0.12, 0.75, 4, 1, 2);
      flipGeo.rotateZ(side * -0.28);
      flipGeo.rotateY(side * -0.35);
      flipGeo.translate(side * 1.55, -0.35, 1.4);
      flipGeo.computeVertexNormals();
      geoms.push(flipGeo);
    });

    // Small curved backwards cetacean dorsal fin on aft back (z = -2.4m)
    const dorsalGeo = new THREE.ConeGeometry(0.32, 0.68, 8);
    dorsalGeo.scale(0.32, 1.0, 1.35);
    dorsalGeo.rotateX(-0.48);
    dorsalGeo.translate(0, 0.78, -2.5);
    dorsalGeo.computeVertexNormals();
    geoms.push(dorsalGeo);

    return mergeGeometries(geoms, false);
  }

  const whaleGeo = createWhaleGeometry();
  const whaleUniforms = {
    uTime: { value: 0 },
  };
  const whaleMat = new THREE.MeshStandardMaterial({
    color: 0x162d3e,
    roughness: 0.25,
    metalness: 0.18,
  });
  whaleMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimTime = whaleUniforms.uTime;
    shader.vertexShader =
      `uniform float uSwimTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec3 transformed = vec3(position);
        // Cetacean vertical tail-stroke undulation (increases toward tail z < 0)
        float tailFactor = clamp((2.0 - transformed.z) / 8.5, 0.0, 1.0);
        float wave = sin(uSwimTime * 3.4 + transformed.z * 0.45) * 0.42 * tailFactor * tailFactor;
        transformed.y += wave;
        `
      );
  };

  const whaleMesh = new THREE.Mesh(whaleGeo, whaleMat);
  group.add(whaleMesh);

  // Whale Blowhole Water Spout (Misty fountain spray when whale surfaces)
  const SPOUT_COUNT = 22;
  const spoutGeo = new THREE.SphereGeometry(0.28, 8, 6);
  const spoutMat = new THREE.MeshBasicMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const spoutInst = new THREE.InstancedMesh(spoutGeo, spoutMat, SPOUT_COUNT);
  spoutInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(spoutInst);

  // Expanding White Surface Ripple Rings (for Whale & Leaping Dolphins)
  const RING_COUNT = 6;
  const ringGeo = new THREE.RingGeometry(0.65, 1.0, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringInst = new THREE.InstancedMesh(ringGeo, ringMat, RING_COUNT);
  ringInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(ringInst);

  // 2. Pod of 4 Mediterranean Dolphins / Bluefin Surface Swimmers
  const POD_COUNT = 4;
  function createDolphinGeometry() {
    const g = new THREE.SphereGeometry(0.38, 16, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 0.82;
      const y = p.getY(i) * 0.95;
      const z = p.getZ(i) * 3.4;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }
  const podGeo = createDolphinGeometry();
  const podMat = new THREE.MeshStandardMaterial({
    color: 0x2b5672,
    roughness: 0.22,
    metalness: 0.25,
  });
  const podInst = new THREE.InstancedMesh(podGeo, podMat, POD_COUNT);
  podInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(podInst);

  // 3. Shimmering School of 48 Small Silver-Turquoise Surface Fish
  const SCHOOL_COUNT = 48;
  const fishGeo = new THREE.ConeGeometry(0.11, 0.52, 6);
  fishGeo.rotateX(Math.PI / 2);
  fishGeo.scale(0.55, 1.0, 1.0);
  const fishMat = new THREE.MeshStandardMaterial({
    color: 0x7fd4ea,
    emissive: 0x1a5e78,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.65,
  });
  const schoolInst = new THREE.InstancedMesh(fishGeo, fishMat, SCHOOL_COUNT);
  schoolInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(schoolInst);

  // Precomputed offsets for the 48 small fish in the school
  const fishOffsets = Array.from({ length: SCHOOL_COUNT }, (_, i) => ({
    dx: ((i % 8) - 3.5) * 0.85 + Math.sin(i * 1.7) * 0.35,
    dz: (Math.floor(i / 8) - 2.5) * 0.95 + Math.cos(i * 2.3) * 0.35,
    dy: -0.12 - (i % 4) * 0.08,
    phase: i * 0.65,
  }));

  // 4 Straight / Gently Curved Passing Lanes Near the Ship (NEVER circling!)
  const PASS_LANES = [
    // Lane 0: Portside (+Z) passing from Bow (+X) toward Stern (-X)
    {
      start: new THREE.Vector3(88, 0, 17.5),
      end: new THREE.Vector3(-88, 0, 21.0),
      swayZ: 2.8,
      mode: 'whale_and_school',
    },
    // Lane 1: Starboardside (-Z) passing from Stern (-X) toward Bow (+X)
    {
      start: new THREE.Vector3(-82, 0, -18.5),
      end: new THREE.Vector3(86, 0, -16.0),
      swayZ: -2.4,
      mode: 'pod_and_school',
    },
    // Lane 2: Portside Closer Pass from Stern (-X) toward Bow (+X)
    {
      start: new THREE.Vector3(-86, 0, 15.0),
      end: new THREE.Vector3(88, 0, 18.5),
      swayZ: 2.2,
      mode: 'pod_and_school',
    },
    // Lane 3: Starboardside Pass from Bow (+X) toward Stern (-X)
    {
      start: new THREE.Vector3(86, 0, -20.0),
      end: new THREE.Vector3(-86, 0, -16.5),
      swayZ: -2.6,
      mode: 'whale_and_school',
    },
  ];

  const PASS_DURATION = 22.0; // seconds per linear pass
  const dummy = new THREE.Object3D();
  const posVec = new THREE.Vector3();
  const nextVec = new THREE.Vector3();

  function sampleLanePos(lane, u, outVec) {
    outVec.lerpVectors(lane.start, lane.end, u);
    outVec.z += Math.sin(u * Math.PI) * lane.swayZ;
  }

  function update(timeSec) {
    whaleUniforms.uTime.value = timeSec;

    const cycleIdx = Math.floor(timeSec / PASS_DURATION) % PASS_LANES.length;
    const lane = PASS_LANES[cycleIdx];
    const u = (timeSec % PASS_DURATION) / PASS_DURATION; // 0..1 linear progress along pass

    sampleLanePos(lane, u, posVec);
    sampleLanePos(lane, Math.min(1.0, u + 0.01), nextVec);
    const headingYaw = Math.atan2(nextVec.x - posVec.x, nextVec.z - posVec.z);

    // Smooth entry/exit depth fade at ends of the pass (u < 0.12 or u > 0.88)
    const endSubmerge =
      u < 0.12
        ? -2.8 * (1.0 - u / 0.12)
        : u > 0.88
        ? -2.8 * ((u - 0.88) / 0.12)
        : 0.0;

    // --- A. WHALE PASS & BLOWHOLE WATER SPOUT ---
    if (lane.mode === 'whale_and_school') {
      whaleMesh.visible = true;
      spoutInst.visible = true;

      // Whale surfaces smoothly twice during its pass (around u=0.32 and u=0.66)
      const crestWave = Math.sin(u * Math.PI * 3.0 - 0.4);
      const whaleY = -0.72 + Math.max(-0.6, crestWave * 0.68) + endSubmerge;
      const whalePitch = -Math.cos(u * Math.PI * 3.0 - 0.4) * 0.14;

      whaleMesh.position.set(posVec.x, whaleY, posVec.z);
      whaleMesh.rotation.set(whalePitch, headingYaw, 0);

      // Blowhole spout activates when whale back crests at the surface (crestWave > 0.25)
      const spoutActive = crestWave > 0.15 && endSubmerge > -0.3;
      const blowX = posVec.x + Math.sin(headingYaw) * 2.4;
      const blowZ = posVec.z + Math.cos(headingYaw) * 2.4;

      for (let i = 0; i < SPOUT_COUNT; i++) {
        if (!spoutActive) {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0.001);
        } else {
          const pAge = (timeSec * 2.4 + i / SPOUT_COUNT) % 1.0;
          const spread = pAge * 0.95;
          const angle = i * 2.399;
          dummy.position.set(
            blowX + Math.cos(angle) * spread,
            0.15 + Math.sin(pAge * Math.PI) * 2.85,
            blowZ + Math.sin(angle) * spread
          );
          const sc = (0.35 + pAge * 1.45) * (1.0 - pAge * 0.65);
          dummy.scale.setScalar(sc);
        }
        dummy.updateMatrix();
        spoutInst.setMatrixAt(i, dummy.matrix);
      }
      spoutInst.instanceMatrix.needsUpdate = true;

      // Expanding surface ripple rings around surfacing whale
      for (let r = 0; r < RING_COUNT; r++) {
        const rAge = (timeSec * 0.55 + r / RING_COUNT) % 1.0;
        if (whaleY > -0.95) {
          dummy.position.set(
            posVec.x - Math.sin(headingYaw) * rAge * 4.0,
            -0.02,
            posVec.z - Math.cos(headingYaw) * rAge * 4.0
          );
          const rad = 1.6 + rAge * 5.2;
          dummy.scale.set(rad, 1, rad * (1.0 - rAge * 0.3));
        } else {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        ringInst.setMatrixAt(r, dummy.matrix);
      }
      ringInst.instanceMatrix.needsUpdate = true;
      podInst.visible = false;
    } else {
      // --- B. DOLPHIN / BLUEFIN POD SURFACE LEAPS ---
      whaleMesh.visible = false;
      spoutInst.visible = false;
      podInst.visible = true;

      const rightX = Math.cos(headingYaw);
      const rightZ = -Math.sin(headingYaw);
      const fwdX = Math.sin(headingYaw);
      const fwdZ = Math.cos(headingYaw);

      for (let i = 0; i < POD_COUNT; i++) {
        const latOff = (i - 1.5) * 2.2;
        const lonOff = (i % 2 === 0 ? 1 : -1) * 2.4 - i * 1.8;
        const leapCycle = (timeSec * 1.55 + i * 0.38) % (Math.PI * 2.0);
        const leapSin = Math.sin(leapCycle);
        // Parabolic leap above surface when leapSin > 0, shallow glide beneath when < 0
        const py = (leapSin > 0 ? leapSin * 1.45 : leapSin * 0.35) - 0.15 + endSubmerge;
        const pitch = -Math.cos(leapCycle) * (leapSin > 0 ? 0.52 : 0.15);

        const dx = posVec.x + rightX * latOff + fwdX * lonOff;
        const dz = posVec.z + rightZ * latOff + fwdZ * lonOff;

        dummy.position.set(dx, py, dz);
        dummy.rotation.set(pitch, headingYaw, 0);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        podInst.setMatrixAt(i, dummy.matrix);

        // Splash ring where dolphin breaches/enters water
        if (i < RING_COUNT) {
          const splashAge = (leapCycle / (Math.PI * 2.0)) % 1.0;
          dummy.position.set(dx, -0.02, dz);
          dummy.rotation.set(0, 0, 0);
          const sRad = 0.4 + splashAge * 2.2;
          dummy.scale.setScalar(endSubmerge > -0.5 ? sRad : 0.001);
          dummy.updateMatrix();
          ringInst.setMatrixAt(i, dummy.matrix);
        }
      }
      for (let r = POD_COUNT; r < RING_COUNT; r++) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        ringInst.setMatrixAt(r, dummy.matrix);
      }
      podInst.instanceMatrix.needsUpdate = true;
      ringInst.instanceMatrix.needsUpdate = true;
    }

    // --- C. SHIMMERING SCHOOL OF SMALL FISH (Accompanies passes near the hull) ---
    // School swims slightly closer to the ship hull on the opposite or adjacent beat
    const schoolU = (u + 0.18) % 1.0;
    sampleLanePos(lane, schoolU, nextVec);
    const inwardSign = nextVec.z > 0 ? -1 : 1;
    const schoolCenterX = nextVec.x;
    const schoolCenterZ = nextVec.z + inwardSign * 3.8;

    const rightX = Math.cos(headingYaw);
    const rightZ = -Math.sin(headingYaw);
    const fwdX = Math.sin(headingYaw);
    const fwdZ = Math.cos(headingYaw);

    for (let i = 0; i < SCHOOL_COUNT; i++) {
      const fo = fishOffsets[i];
      const wiggle = Math.sin(timeSec * 7.5 + fo.phase) * 0.14;
      const fx = schoolCenterX + fwdX * fo.dz + rightX * (fo.dx + wiggle);
      const fz = schoolCenterZ + fwdZ * fo.dz + rightZ * (fo.dx + wiggle);
      const fy = fo.dy + Math.sin(timeSec * 3.2 + fo.phase) * 0.05;

      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, headingYaw + Math.cos(timeSec * 7.5 + fo.phase) * 0.18, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      schoolInst.setMatrixAt(i, dummy.matrix);
    }
    schoolInst.instanceMatrix.needsUpdate = true;
  }

  return { update };
})();

// ============================================================================
// 3E. COSTA SMERALDA 3D MODEL & 4-LAYER CUTAWAY SYSTEM (BATCHED FOR 60+ FPS)
// ============================================================================
const shipLayerNodes = {
  L0: null,
  L1: null,
  L2: null,
  L3: null,
  L4: null,
};

let shipEmbeddedArlecchinoNode = null;
const shipLayerTargetY = { L1: 0, L2: 0, L3: 0, L4: 0 };
let currentCutawayMode = 'full';
let arlecchinoHitboxMesh = null;

const deckCutawayLabels = {
  colombina: null,
  meneghino: null,
  arlecchinoMain: null,
  rugantino: null,
};

function makeDeckLabel(text, cssClass, posVec3, parentNode, onClick = null) {
  const el = document.createElement(onClick ? 'button' : 'div');
  if (onClick) el.type = 'button';
  el.className = `${cssClass} is-hidden`;
  el.textContent = text;
  if (onClick) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
  }
  const obj = new CSS2DObject(el);
  obj.position.copy(posVec3);
  obj.visible = false;
  parentNode.add(obj);
  return { obj, el };
}

const loaderOverlay = document.getElementById('loading-overlay');
const loaderTitleEl = document.getElementById('loader-title');
const gltfLoader = new GLTFLoader();

let shipGlbLoaded = false;
let interiorGlbLoaded = false;
let pendingEnterInterior = false;

// Safety fallback so #loading-overlay can NEVER get permanently stuck on slow networks
setTimeout(() => {
  loaderOverlay.classList.add('is-hidden');
}, 4500);

function checkAllLoaded() {
  if (shipGlbLoaded) {
    requestShadowUpdate();
    css2dDirty = true;
    if (!pendingEnterInterior || interiorGlbLoaded) {
      loaderOverlay.classList.add('is-hidden');
    }
  }
  if (pendingEnterInterior && interiorGlbLoaded) {
    pendingEnterInterior = false;
    loaderOverlay.classList.add('is-hidden');
    enterInterior2Blocks();
  }
}

gltfLoader.load(
  './costa_smeralda_ship.glb?v=20261127b',
  (gltf) => {
    const shipModel = gltf.scene;
    shipStageGroup.add(shipModel);

    const embeddedArlMeshes = [];
    const layerMeshBuckets = { L0: [], L1: [], L2: [], L3: [], L4: [] };

    shipModel.traverse((child) => {
      if (child.name === 'Ship_Layer0_Base_Deck4Down') shipLayerNodes.L0 = child;
      if (child.name === 'Ship_Layer1_Deck5') shipLayerNodes.L1 = child;
      if (child.name === 'Ship_Layer2_Deck6') shipLayerNodes.L2 = child;
      if (child.name === 'Ship_Layer3_Deck7') shipLayerNodes.L3 = child;
      if (child.name === 'Ship_Layer4_Top_Deck8ToMuffler') shipLayerNodes.L4 = child;
      if (child.name === 'L2_Arlecchino_2Block_RealModel') {
        shipEmbeddedArlecchinoNode = child;
      }

      if (child.isMesh) {
        fixFloorAndCarpetMesh(child);
        if (child.name === 'L2_Arlecchino_2Block_Active_Hitbox') {
          arlecchinoHitboxMesh = child;
          return;
        }

        // Tune PBR environment reflections & shadow transparency for crisp photorealistic daylight contrast
        const mat = child.material;
        const matName = (mat && mat.name) || '';
        const isTransparentGlass = Boolean(
          mat && (mat.transparent || matName.includes('Glass_Emerald') || matName.includes('Magrodome') || matName.includes('Canopy'))
        );
        if (mat && 'envMapIntensity' in mat) {
          if (matName.includes('Glass') || matName.includes('Pool')) {
            mat.envMapIntensity = 1.38;
          } else if (matName.includes('Steel')) {
            mat.envMapIntensity = 1.18;
          } else if (matName.includes('Teak') || matName.includes('Balcony_Recess')) {
            mat.envMapIntensity = 0.28;
          } else {
            mat.envMapIntensity = 0.56;
          }
          mat.needsUpdate = true;
        }

        let p = child.parent;
        let inEmbeddedArl = false;
        let layerKey = null;
        while (p) {
          if (p.name === 'L2_Arlecchino_2Block_RealModel') inEmbeddedArl = true;
          if (p.name === 'Ship_Layer0_Base_Deck4Down') layerKey = 'L0';
          if (p.name === 'Ship_Layer1_Deck5') layerKey = 'L1';
          if (p.name === 'Ship_Layer2_Deck6') layerKey = 'L2';
          if (p.name === 'Ship_Layer3_Deck7') layerKey = 'L3';
          if (p.name === 'Ship_Layer4_Top_Deck8ToMuffler') layerKey = 'L4';
          p = p.parent;
        }

        child.castShadow = !inEmbeddedArl && !isTransparentGlass;
        child.receiveShadow = !isTransparentGlass;

        if (inEmbeddedArl) {
          embeddedArlMeshes.push(child);
        } else if (layerKey && layerMeshBuckets[layerKey]) {
          layerMeshBuckets[layerKey].push(child);
        }
      }
    });

    // Batch the 1,694 embedded Deck 6 meshes into ~18 draw calls AND hide when ship is closed!
    if (shipEmbeddedArlecchinoNode && embeddedArlMeshes.length > 0) {
      batchStaticMeshesInGroup(shipModel, embeddedArlMeshes, shipEmbeddedArlecchinoNode);
      shipEmbeddedArlecchinoNode.visible =
        currentStage === 'ship' && (currentCutawayMode === 'deck6' || currentCutawayMode === 'deck5');
    }

    // Batch each exterior ship deck layer for minimal draw calls during 360° orbit
    for (const key of ['L0', 'L1', 'L2', 'L3', 'L4']) {
      if (shipLayerNodes[key] && layerMeshBuckets[key].length > 1) {
        batchStaticMeshesInGroup(shipModel, layerMeshBuckets[key], shipLayerNodes[key]);
      }
    }

    if (shipLayerNodes.L1) {
      deckCutawayLabels.colombina = makeDeckLabel(
        'Deck 5 Aft · La Colombina (Placeholder)',
        'ship-deck-label',
        new THREE.Vector3(-25.5, 2.8, 0.0),
        shipLayerNodes.L1
      );
    }

    if (shipLayerNodes.L2) {
      deckCutawayLabels.meneghino = makeDeckLabel(
        'Deck 6 Aft · Il Meneghino (Placeholder)',
        'ship-deck-label',
        new THREE.Vector3(-25.8, 3.7, 0.0),
        shipLayerNodes.L2
      );
    }

    if (shipLayerNodes.L3) {
      deckCutawayLabels.rugantino = makeDeckLabel(
        'Deck 7 Aft · Il Rugantino (Placeholder)',
        'ship-deck-label',
        new THREE.Vector3(-25.6, 4.5, 0.0),
        shipLayerNodes.L3
      );
    }

    shipGlbLoaded = true;
    checkAllLoaded();
  },
  (xhr) => {
    if (xhr && xhr.total > 0 && loaderTitleEl && !shipGlbLoaded) {
      const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
      loaderTitleEl.textContent = `Loading Costa Smeralda 3D (${pct}%)`;
    }
  },
  (err) => {
    console.error('Error loading costa_smeralda_ship.glb:', err);
    shipGlbLoaded = true;
    checkAllLoaded();
  }
);

const CUTAWAY_META = {
  full: {
    eyebrow: 'DECK 6 · ROMA (MID-SHIP)',
    title: 'Ristorante Arlecchino',
    desc: 'Use the top bar to inspect deck cutaways or open Deck 6 to allocate your group tables.',
    subtitle: 'GROUP DINING RESERVATION SYSTEM',
  },
  deck7: {
    eyebrow: 'DECK 7 · POSITANO (AFT)',
    title: 'Ristorante Il Rugantino',
    desc: 'Deck 8 to funnel lifted. Aft zone shows Il Rugantino (546 seats) architectural placeholder.',
    subtitle: 'DECK 7 CUTAWAY · IL RUGANTINO',
  },
  deck6: {
    eyebrow: 'DECK 6 · ROMA (MID-SHIP)',
    title: 'Ristorante Arlecchino',
    desc: 'Mid-ship displays all 5 blocks of Arlecchino (77 tables · 336 seats). Click below to allocate tables.',
    subtitle: 'DECK 6 CUTAWAY · RISTORANTE ARLECCHINO',
  },
  deck5: {
    eyebrow: 'DECK 5 · TAORMINA (AFT)',
    title: 'Ristorante La Colombina',
    desc: 'Decks 6, 7, and 8 lifted in stepped tiers. Aft shows La Colombina (978 seats) placeholder.',
    subtitle: 'DECK 5 CUTAWAY · LA COLOMBINA',
  },
};

function setDeckLabelVis(labelRecord, vis) {
  if (!labelRecord) return;
  labelRecord.obj.visible = vis;
  labelRecord.el.classList.toggle('is-hidden', !vis);
}

function setShipCutawayLayer(layerMode, animateCam = true) {
  if (currentStage === 'gate') {
    layerMode = 'full';
  }
  currentCutawayMode = layerMode;

  document.querySelectorAll('[data-cutaway-layer]').forEach((btn) => {
    const isAct = btn.dataset.cutawayLayer === layerMode;
    btn.classList.toggle('active', isAct);
    if (btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', String(isAct));
    }
  });

  const info = CUTAWAY_META[layerMode] || CUTAWAY_META.full;
  document.getElementById('ship-card-eyebrow').textContent = info.eyebrow;
  document.getElementById('ship-card-title').innerHTML = `${info.title}<span class="title-dot">.</span>`;
  document.getElementById('ship-card-desc').textContent = info.desc;
  if (layerMode === 'full') {
    updateShipStageSummaryCard();
  }
  if (currentStage === 'ship') {
    document.getElementById('stage-subtitle').textContent = info.subtitle;
  }

  // Only render the embedded 1,694-mesh Deck 6 interior when Deck 6 or Deck 5 cutaway is open!
  if (shipEmbeddedArlecchinoNode) {
    shipEmbeddedArlecchinoNode.visible =
      currentStage === 'ship' && (layerMode === 'deck6' || layerMode === 'deck5');
  }

  setDeckLabelVis(deckCutawayLabels.colombina, currentStage === 'ship' && layerMode === 'deck5');
  setDeckLabelVis(deckCutawayLabels.meneghino, currentStage === 'ship' && layerMode === 'deck6');
  setDeckLabelVis(deckCutawayLabels.rugantino, currentStage === 'ship' && layerMode === 'deck7');
  setDeckLabelVis(
    deckCutawayLabels.arlecchinoMain,
    currentStage === 'ship' && (layerMode === 'full' || layerMode === 'deck6')
  );
  css2dDirty = true;

  if (layerMode === 'full') {
    shipLayerTargetY.L1 = 0;
    shipLayerTargetY.L2 = 0;
    shipLayerTargetY.L3 = 0;
    shipLayerTargetY.L4 = 0;
    if (animateCam) {
      animateCameraTo(new THREE.Vector3(36, 16.5, 48), new THREE.Vector3(0, 5.2, 0), 850);
    }
  } else if (layerMode === 'deck7') {
    shipLayerTargetY.L1 = 0;
    shipLayerTargetY.L2 = 0;
    shipLayerTargetY.L3 = 0;
    shipLayerTargetY.L4 = 8.5;
    if (animateCam) {
      animateCameraTo(new THREE.Vector3(-18, 15.5, 32), new THREE.Vector3(-12, 4.2, 0), 850);
    }
  } else if (layerMode === 'deck6') {
    shipLayerTargetY.L1 = 0;
    shipLayerTargetY.L2 = 0;
    shipLayerTargetY.L3 = 6.5;
    shipLayerTargetY.L4 = 13.5;
    if (animateCam) {
      animateCameraTo(new THREE.Vector3(5, 13.5, 24), new THREE.Vector3(-3.5, 3.2, 0), 850);
    }
  } else if (layerMode === 'deck5') {
    shipLayerTargetY.L1 = 0;
    shipLayerTargetY.L2 = 5.5;
    shipLayerTargetY.L3 = 11.0;
    shipLayerTargetY.L4 = 17.5;
    if (animateCam) {
      animateCameraTo(new THREE.Vector3(-18, 14.0, 32), new THREE.Vector3(-14, 2.5, 0), 850);
    }
  }
}

// ============================================================================
// 4. STAGE 2: LOAD 4-BLOCK ARLECCHINO GLB, MATCH ALL 45 TABLES & BATCH MESHES
// ============================================================================
const restaurantGroup = new THREE.Group();
restaurantGroup.visible = false;
scene.add(restaurantGroup);

const ceilingBatchGroup = new THREE.Group();
const chandelierBatchGroup = new THREE.Group();
const mainInteriorBatchGroup = new THREE.Group();
const chairInstancedGroup = new THREE.Group();
chairInstancedGroup.name = 'Arlecchino_Instanced_Chairs';
restaurantGroup.add(mainInteriorBatchGroup, chairInstancedGroup, ceilingBatchGroup, chandelierBatchGroup);

// Convert all 291 movable Chair_* objects (684 draw calls) into ~10 THREE.InstancedMesh draw calls!
// 100% identical geometry/materials + 0.001ms per-chair pull/push matrix updates!
function buildInstancedChairs(allChairSlots) {
  const buckets = new Map();
  const slotMeshRecords = [];

  for (let i = 0; i < allChairSlots.length; i++) {
    const slot = allChairSlots[i];
    const obj = slot.chairObj;
    if (!obj) continue;
    obj.updateMatrixWorld(true);
    const baseMatrix = obj.matrixWorld.clone();
    slot.baseMatrix = baseMatrix;
    slot.restWorldX = baseMatrix.elements[12];
    slot.restWorldZ = baseMatrix.elements[14];
    slot.instBindings = [];

    const meshes = [];
    if (obj.isMesh) {
      meshes.push(obj);
    } else {
      obj.traverse((ch) => {
        if (ch.isMesh) meshes.push(ch);
      });
    }

    for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
      const m = meshes[mIdx];
      if (!m.geometry || Array.isArray(m.material)) continue;
      const g = m.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      const posCnt = g.attributes.position ? g.attributes.position.count : 0;
      const idxCnt = g.index ? g.index.count : 0;
      const key = `${posCnt}_${idxCnt}_${m.material.uuid}_${bb.min.x.toFixed(2)}_${bb.min.y.toFixed(2)}_${bb.min.z.toFixed(2)}_${bb.max.x.toFixed(2)}_${bb.max.y.toFixed(2)}_${bb.max.z.toFixed(2)}`;
      if (!buckets.has(key)) {
        buckets.set(key, {
          geometry: g,
          material: m.material,
          entries: [],
        });
      }
      buckets.get(key).entries.push({ slot, mesh: m });
    }
    slotMeshRecords.push(obj);
  }

  for (const [, bucket] of buckets) {
    if (bucket.entries.length < 2) continue;
    const count = bucket.entries.length;
    const inst = new THREE.InstancedMesh(bucket.geometry, bucket.material, count);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;

    for (let k = 0; k < count; k++) {
      const { slot, mesh } = bucket.entries[k];
      inst.setMatrixAt(k, slot.baseMatrix);
      slot.instBindings.push({ instMesh: inst, instanceId: k });
      mesh.visible = false;
    }
    inst.instanceMatrix.needsUpdate = true;
    chairInstancedGroup.add(inst);
  }

  // Hide original chair containers only if all their child meshes were instanced cleanly
  for (let i = 0; i < slotMeshRecords.length; i++) {
    const obj = slotMeshRecords[i];
    let anyVisible = false;
    obj.traverse((ch) => {
      if (ch.isMesh && ch.visible) anyVisible = true;
    });
    if (!anyVisible) obj.visible = false;
  }
}

const ceilingMeshes = [];
const chandelierMeshes = [];
const tableRegistry = new Map();
const interactiveHitProxies = [];

const hitProxyMat = new THREE.MeshBasicMaterial({
  visible: false,
});

// ============================================================================
// 4A. 3D-DERIVED NAVIGATION GRID, OBSTACLE CLEARANCE & A* PATHFINDER
//     Rasterizes every solid obstacle in arlecchino_block1.glb at 10cm precision
// ============================================================================
const interiorNav = (() => {
  const CELL = 0.10;
  const X_MIN = -2.60;
  const X_MAX = 41.40;
  const Z_MIN = -17.80;
  const Z_MAX = 0.40;
  const W = Math.round((X_MAX - X_MIN) / CELL); // 440
  const H = Math.round((Z_MAX - Z_MIN) / CELL); // 182
  const TOTAL = W * H;

  const staticGrid = new Uint8Array(TOTAL); // 1 = wall/table/pillar/railing/clover/sofa/glass/etc
  const chairBaseGrid = new Uint8Array(TOTAL); // 1 = rest footprint of any Chair_*
  const clearanceGrid = new Uint8Array(TOTAL); // Manhattan cells to nearest static OR chair obstacle
  const staticClearanceGrid = new Uint8Array(TOTAL); // cells to nearest static obstacle only
  const reachable2 = new Uint8Array(TOTAL); // reachable from corridor with clearance >= 2 (0.20m)
  const reachable1 = new Uint8Array(TOTAL); // reachable from corridor with clearance >= 1 (0.10m)

  const staticAABBs = []; // [x0, x1, z0, z1]
  const nonSofaStaticAABBs = []; // static AABBs excluding sofa seat/base/toekick (for sofa gap exit clearance)
  const allChairSlots = []; // registered movable chair slots
  let ready = false;

  const SKIP_OBSTACLE_KEYS = [
    'Floor',
    'Ceiling',
    'CeilBeam',
    'RedSpot',
    'Downlight',
    'ExitSign',
    'Pendant',
    'Chandelier',
    'Plate',
    'Art',
    'Sconce',
    'RomanBlind',
    'Win_Daylight',
    'Header_Beam',
    'ContactAO',
    'Shadow',
    'Decal',
    'PedBase',
    'ACSlot',
    'Lamp',
    'GlassShelf',
    'Vase',
    'AlcoveCeil',
    'CeilingSoffit',
    'Block6Portal',
  ];

  function worldToCellX(x) {
    return Math.floor((x - X_MIN) / CELL);
  }
  function worldToCellZ(z) {
    return Math.floor((z - Z_MIN) / CELL);
  }
  function cellToWorldX(ix) {
    return X_MIN + (ix + 0.5) * CELL;
  }
  function cellToWorldZ(iz) {
    return Z_MIN + (iz + 0.5) * CELL;
  }
  function idxOf(ix, iz) {
    return iz * W + ix;
  }
  function inBounds(ix, iz) {
    return ix >= 0 && ix < W && iz >= 0 && iz < H;
  }

  function markRect(arr, x0, x1, z0, z1, val = 1) {
    const ix0 = Math.max(0, Math.floor((x0 - X_MIN) / CELL));
    const ix1 = Math.min(W - 1, Math.floor((x1 - X_MIN) / CELL));
    const iz0 = Math.max(0, Math.floor((z0 - Z_MIN) / CELL));
    const iz1 = Math.min(H - 1, Math.floor((z1 - Z_MIN) / CELL));
    if (ix0 > ix1 || iz0 > iz1) return;
    for (let iz = iz0; iz <= iz1; iz++) {
      const row = iz * W;
      for (let ix = ix0; ix <= ix1; ix++) {
        if (val > arr[row + ix]) arr[row + ix] = val;
      }
    }
  }

  function runDistanceBFS(sourcePredicate, outGrid) {
    outGrid.fill(25);
    const qx = new Int16Array(TOTAL);
    const qz = new Int16Array(TOTAL);
    let head = 0;
    let tail = 0;
    for (let iz = 0; iz < H; iz++) {
      const row = iz * W;
      for (let ix = 0; ix < W; ix++) {
        if (sourcePredicate(row + ix)) {
          outGrid[row + ix] = 0;
          qx[tail] = ix;
          qz[tail] = iz;
          tail++;
        }
      }
    }
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (head < tail) {
      const cx = qx[head];
      const cz = qz[head];
      head++;
      const nd = outGrid[cz * W + cx] + 1;
      if (nd >= 25) continue;
      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0];
        const nz = cz + dirs[d][1];
        if (nx >= 0 && nx < W && nz >= 0 && nz < H) {
          const nIdx = nz * W + nx;
          if (outGrid[nIdx] > nd) {
            outGrid[nIdx] = nd;
            qx[tail] = nx;
            qz[tail] = nz;
            tail++;
          }
        }
      }
    }
  }

  function runReachableFlood(minClearance, outMask) {
    outMask.fill(0);
    const sx = worldToCellX(-1.0);
    const sz = worldToCellZ(-8.73);
    if (!inBounds(sx, sz)) return;
    const qx = new Int16Array(TOTAL);
    const qz = new Int16Array(TOTAL);
    let head = 0;
    let tail = 0;
    const sIdx = idxOf(sx, sz);
    outMask[sIdx] = 1;
    qx[tail] = sx;
    qz[tail] = sz;
    tail++;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    while (head < tail) {
      const cx = qx[head];
      const cz = qz[head];
      head++;
      for (let d = 0; d < 8; d++) {
        const dx = dirs[d][0];
        const dz = dirs[d][1];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
        const nIdx = nz * W + nx;
        if (outMask[nIdx]) continue;
        if (clearanceGrid[nIdx] < minClearance) continue;
        if (dx !== 0 && dz !== 0) {
          if (
            clearanceGrid[cz * W + (cx + dx)] < minClearance ||
            clearanceGrid[(cz + dz) * W + cx] < minClearance
          ) {
            continue;
          }
        }
        outMask[nIdx] = 1;
        qx[tail] = nx;
        qz[tail] = nz;
        tail++;
      }
    }
  }

  function buildFromModel(model) {
    staticGrid.fill(0);
    chairBaseGrid.fill(0);
    staticAABBs.length = 0;
    nonSofaStaticAABBs.length = 0;
    allChairSlots.length = 0;

    const tmpBox = new THREE.Box3();
    model.traverse((child) => {
      if (!child.isMesh) return;
      const n = child.name || '';
      const pName = child.parent && child.parent.name ? child.parent.name : '';
      const full = pName ? `${pName}_${n}` : n;
      const isChair = n.startsWith('Chair_') || pName.startsWith('Chair_');

      tmpBox.setFromObject(child);
      if (tmpBox.isEmpty()) return;
      if (tmpBox.max.y <= 0.08 || tmpBox.min.y >= 1.80) return;

      for (let k = 0; k < SKIP_OBSTACLE_KEYS.length; k++) {
        if (full.includes(SKIP_OBSTACLE_KEYS[k])) return;
      }

      const x0 = tmpBox.min.x;
      const x1 = tmpBox.max.x;
      const z0 = tmpBox.min.z;
      const z1 = tmpBox.max.z;

      // Skip any stray exterior geometry outside the restaurant grid
      if (x1 < X_MIN || x0 > X_MAX || z1 < Z_MIN || z0 > Z_MAX) return;

      if (isChair) {
        markRect(chairBaseGrid, x0, x1, z0, z1, 1);
      } else {
        markRect(staticGrid, x0, x1, z0, z1, 1);
        staticAABBs.push(x0, x1, z0, z1);
        const isSofaSeatMesh =
          full.includes('Sofa_Seat') ||
          full.includes('Sofa_Base') ||
          full.includes('Banquette_Seat') ||
          full.includes('Banquette_Base') ||
          full.includes('ToeKick');
        if (!isSofaSeatMesh) {
          nonSofaStaticAABBs.push(x0, x1, z0, z1);
        }
      }
    });

    // Enforce hard restaurant perimeter walls so no NPC can ever leak outside hull/inboard walls
    markRect(staticGrid, X_MIN, X_MAX, -0.06, Z_MAX, 1); // Portside exterior hull
    markRect(staticGrid, X_MIN, X_MAX, Z_MIN, -17.42, 1); // Starboardside exterior wall
    markRect(staticGrid, 41.05, X_MAX, Z_MIN, Z_MAX, 1); // Block 5 Aft exterior wall
    // Forward exterior boundary (keep Central Corridor Z in [-9.75, -7.70] open for Forward walk-out!)
    markRect(staticGrid, X_MIN, -2.02, -7.65, Z_MAX, 1);
    markRect(staticGrid, X_MIN, -2.02, Z_MIN, -9.80, 1);

    // Distance fields
    runDistanceBFS((i) => staticGrid[i] > 0 || chairBaseGrid[i] > 0, clearanceGrid);
    runDistanceBFS((i) => staticGrid[i] > 0, staticClearanceGrid);
    runReachableFlood(2, reachable2);
    runReachableFlood(1, reachable1);
    ready = true;
  }

  function registerChairSlot(slot) {
    if (slot && !slot.isSofa) {
      allChairSlots.push(slot);
    }
  }

  function getChairLiveBox(slot, outBox) {
    const ox = slot.outDir.x * (slot.currentPull || 0);
    const oz = slot.outDir.z * (slot.currentPull || 0);
    outBox.x0 = slot.restBox2D.x0 + ox;
    outBox.x1 = slot.restBox2D.x1 + ox;
    outBox.z0 = slot.restBox2D.z0 + oz;
    outBox.z1 = slot.restBox2D.z1 + oz;
    return outBox;
  }

  // Exact continuous box-sweep clearance against all static AABBs and optionally all other chairs
  function raycastClearance(ox, oz, dx, dz, halfW, ignoreChairName = null, includeChairs = true, maxDist = 3.0) {
    let minD = maxDist;
    // Check perimeter bounds first
    if (dx > 0.5) minD = Math.min(minD, 41.05 - ox);
    else if (dx < -0.5) minD = Math.min(minD, ox - (oz >= -9.75 && oz <= -7.70 ? -2.50 : -2.02));
    if (dz > 0.5) minD = Math.min(minD, -0.06 - oz);
    else if (dz < -0.5) minD = Math.min(minD, oz - -17.42);

    const len = staticAABBs.length;
    for (let i = 0; i < len; i += 4) {
      const x0 = staticAABBs[i];
      const x1 = staticAABBs[i + 1];
      const z0 = staticAABBs[i + 2];
      const z1 = staticAABBs[i + 3];
      if (Math.abs(dx) > 0.5) {
        if (z1 < oz - halfW || z0 > oz + halfW) continue;
        const d = dx > 0 ? x0 - ox : ox - x1;
        if (d >= -0.04 && d < minD) minD = d;
      } else {
        if (x1 < ox - halfW || x0 > ox + halfW) continue;
        const d = dz > 0 ? z0 - oz : oz - z1;
        if (d >= -0.04 && d < minD) minD = d;
      }
    }

    if (includeChairs) {
      for (let i = 0; i < allChairSlots.length; i++) {
        const cs = allChairSlots[i];
        if (ignoreChairName && cs.chairName === ignoreChairName) continue;
        const b = cs.restBox2D;
        if (Math.abs(dx) > 0.5) {
          if (b.z1 < oz - halfW || b.z0 > oz + halfW) continue;
          const d = dx > 0 ? b.x0 - ox : ox - b.x1;
          if (d >= -0.04 && d < minD) minD = d;
        } else {
          if (b.x1 < ox - halfW || b.x0 > ox + halfW) continue;
          const d = dz > 0 ? b.z0 - oz : oz - b.z1;
          if (d >= -0.04 && d < minD) minD = d;
        }
      }
    }
    return Math.max(0, minD);
  }

  function isPointBlockedByStatic(x, z, radius = 0.16) {
    if (z >= -0.06 - radius || z <= -17.42 + radius || x >= 41.05 - radius) return true;
    if (x <= -2.02 + radius && (z < -9.75 + radius || z > -7.70 - radius)) return true;
    const len = staticAABBs.length;
    for (let i = 0; i < len; i += 4) {
      const x0 = staticAABBs[i];
      const x1 = staticAABBs[i + 1];
      const z0 = staticAABBs[i + 2];
      const z1 = staticAABBs[i + 3];
      const cx = x < x0 ? x0 : x > x1 ? x1 : x;
      const cz = z < z0 ? z0 : z > z1 ? z1 : z;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  function isPointBlockedByOtherChairs(x, z, radius = 0.16, ignoreChairName = null) {
    const r2 = radius * radius;
    for (let i = 0; i < allChairSlots.length; i++) {
      const cs = allChairSlots[i];
      if (ignoreChairName && cs.chairName === ignoreChairName) continue;
      const pull = cs.currentPull || 0;
      const x0 = cs.restBox2D.x0 + cs.outDir.x * pull;
      const x1 = cs.restBox2D.x1 + cs.outDir.x * pull;
      const z0 = cs.restBox2D.z0 + cs.outDir.z * pull;
      const z1 = cs.restBox2D.z1 + cs.outDir.z * pull;
      const cx = x < x0 ? x0 : x > x1 ? x1 : x;
      const cz = z < z0 ? z0 : z > z1 ? z1 : z;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }

  function isCellInPulledChair(ix, iz, ignoreChairName, activePulled) {
    if (!activePulled || activePulled.length === 0) return false;
    const wx = cellToWorldX(ix);
    const wz = cellToWorldZ(iz);
    const pad = 0.14;
    for (let i = 0; i < activePulled.length; i++) {
      const cs = activePulled[i];
      if (ignoreChairName && cs.chairName === ignoreChairName) continue;
      const pull = cs.currentPull || 0;
      const x0 = cs.restBox2D.x0 + cs.outDir.x * pull - pad;
      const x1 = cs.restBox2D.x1 + cs.outDir.x * pull + pad;
      const z0 = cs.restBox2D.z0 + cs.outDir.z * pull - pad;
      const z1 = cs.restBox2D.z1 + cs.outDir.z * pull + pad;
      if (wx >= x0 && wx <= x1 && wz >= z0 && wz <= z1) return true;
    }
    return false;
  }

  function getClearanceAt(x, z) {
    const ix = worldToCellX(x);
    const iz = worldToCellZ(z);
    if (!inBounds(ix, iz)) return 0;
    return clearanceGrid[idxOf(ix, iz)];
  }

  function getAllChairSlots() {
    return allChairSlots;
  }

  // Continuous post-move anti-penetration projection so steering NEVER shoves an NPC into an obstacle!
  // Supports separate staticRadius (walls/pillars/tables) and chairRadius (chairs) for slim sideways pillar squeezes!
  function projectOutOfObstacles(pos, staticRadius = 0.17, ignoreChairName = null, chairRadius = null) {
    const sr = staticRadius;
    const cr = chairRadius !== null ? chairRadius : staticRadius;
    let x = pos.x;
    let z = pos.z;
    // Clamp inside restaurant perimeter (allowing Central Corridor exit tunnel)
    z = Math.max(-17.42 + sr, Math.min(-0.06 - sr, z));
    x = Math.min(41.05 - sr, x);
    if (z < -9.75 + sr || z > -7.70 - sr) {
      x = Math.max(-2.02 + sr, x);
    } else {
      x = Math.max(-2.55, x);
    }

    const sr2 = sr * sr;
    const cr2 = cr * cr;
    // 2 relaxation passes for corners
    for (let pass = 0; pass < 2; pass++) {
      const len = staticAABBs.length;
      for (let i = 0; i < len; i += 4) {
        const x0 = staticAABBs[i];
        const x1 = staticAABBs[i + 1];
        const z0 = staticAABBs[i + 2];
        const z1 = staticAABBs[i + 3];
        if (x < x0 - sr || x > x1 + sr || z < z0 - sr || z > z1 + sr) continue;
        const cx = x < x0 ? x0 : x > x1 ? x1 : x;
        const cz = z < z0 ? z0 : z > z1 ? z1 : z;
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < sr2) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const push = sr - d + 0.004;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            // Inside box: push out along nearest edge
            const dl = Math.abs(x - x0);
            const dr = Math.abs(x1 - x);
            const db = Math.abs(z - z0);
            const dt = Math.abs(z1 - z);
            const m = Math.min(dl, dr, db, dt);
            if (m === dl) x = x0 - sr - 0.005;
            else if (m === dr) x = x1 + sr + 0.005;
            else if (m === db) z = z0 - sr - 0.005;
            else z = z1 + sr + 0.005;
          }
        }
      }

      for (let i = 0; i < allChairSlots.length; i++) {
        const cs = allChairSlots[i];
        if (ignoreChairName && cs.chairName === ignoreChairName) continue;
        const pull = cs.currentPull || 0;
        const x0 = cs.restBox2D.x0 + cs.outDir.x * pull;
        const x1 = cs.restBox2D.x1 + cs.outDir.x * pull;
        const z0 = cs.restBox2D.z0 + cs.outDir.z * pull;
        const z1 = cs.restBox2D.z1 + cs.outDir.z * pull;
        if (x < x0 - cr || x > x1 + cr || z < z0 - cr || z > z1 + cr) continue;
        const cx = x < x0 ? x0 : x > x1 ? x1 : x;
        const cz = z < z0 ? z0 : z > z1 ? z1 : z;
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < cr2) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const push = cr - d + 0.004;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            const dl = Math.abs(x - x0);
            const dr = Math.abs(x1 - x);
            const db = Math.abs(z - z0);
            const dt = Math.abs(z1 - z);
            const m = Math.min(dl, dr, db, dt);
            if (m === dl) x = x0 - cr - 0.005;
            else if (m === dr) x = x1 + cr + 0.005;
            else if (m === db) z = z0 - cr - 0.005;
            else z = z1 + cr + 0.005;
          }
        }
      }
    }
    pos.x = x;
    pos.z = z;
  }

  function snapToWalkable(x, z, minClearance = 2, maxRadiusCells = 28) {
    const cx = Math.max(0, Math.min(W - 1, worldToCellX(x)));
    const cz = Math.max(0, Math.min(H - 1, worldToCellZ(z)));
    const mask = minClearance >= 2 ? reachable2 : reachable1;

    const isGood = (ix, iz, reqClr, useMask) => {
      if (!inBounds(ix, iz)) return false;
      const id = idxOf(ix, iz);
      if (clearanceGrid[id] < reqClr) return false;
      if (useMask && !mask[id]) return false;
      return true;
    };

    if (isGood(cx, cz, minClearance, true)) {
      return new THREE.Vector3(cellToWorldX(cx), 0, cellToWorldZ(cz));
    }

    for (let r = 1; r <= maxRadiusCells; r++) {
      let bestDist2 = Infinity;
      let bestX = -1;
      let bestZ = -1;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const ix = cx + dx;
          const iz = cz + dz;
          if (!isGood(ix, iz, minClearance, true)) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDist2) {
            bestDist2 = d2;
            bestX = ix;
            bestZ = iz;
          }
        }
      }
      if (bestX >= 0) {
        return new THREE.Vector3(cellToWorldX(bestX), 0, cellToWorldZ(bestZ));
      }
    }

    // Fallback to clearance >= 1 if area is a tight squeeze
    if (minClearance > 1) {
      return snapToWalkable(x, z, 1, maxRadiusCells);
    }
    return new THREE.Vector3(x, 0, z);
  }

  // Reusable A* scratch buffers (zero GC allocations per path query!)
  const gScore = new Float32Array(TOTAL);
  const cameFrom = new Int32Array(TOTAL);
  const closedSet = new Uint32Array(TOTAL);
  const openStamp = new Uint32Array(TOTAL);
  let searchEpoch = 1;

  // Binary Min-Heap for ultra-fast A* (<0.4ms across whole 44m restaurant!)
  const heapNodes = new Int32Array(TOTAL);
  const heapF = new Float32Array(TOTAL);
  let heapSize = 0;

  function heapPush(node, f) {
    let i = heapSize++;
    heapNodes[i] = node;
    heapF[i] = f;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapNodes[i] = heapNodes[p];
      heapF[i] = heapF[p];
      i = p;
    }
    heapNodes[i] = node;
    heapF[i] = f;
  }

  function heapPop() {
    const top = heapNodes[0];
    const lastN = heapNodes[--heapSize];
    const lastF = heapF[heapSize];
    if (heapSize > 0) {
      let i = 0;
      const half = heapSize >> 1;
      while (i < half) {
        let c = (i << 1) + 1;
        const r = c + 1;
        if (r < heapSize && heapF[r] < heapF[c]) c = r;
        if (lastF <= heapF[c]) break;
        heapNodes[i] = heapNodes[c];
        heapF[i] = heapF[c];
        i = c;
      }
      heapNodes[i] = lastN;
      heapF[i] = lastF;
    }
    return top;
  }

  function hasClearLineOfSight(ax, az, bx, bz, minClr, ignoreChairName, activePulled) {
    const dx = bx - ax;
    const dz = bz - az;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(dist / 0.08));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const ix = worldToCellX(px);
      const iz = worldToCellZ(pz);
      if (!inBounds(ix, iz)) return false;
      if (clearanceGrid[idxOf(ix, iz)] < minClr) return false;
      if (isCellInPulledChair(ix, iz, ignoreChairName, activePulled)) return false;
    }
    return true;
  }

  function smoothPath(rawPts, ignoreChairName, activePulled) {
    if (rawPts.length <= 2) return rawPts;
    const out = [rawPts[0]];
    let anchor = 0;
    while (anchor < rawPts.length - 1) {
      let furthest = anchor + 1;
      // Check from far end backward for maximal clean straight line
      const maxLook = Math.min(rawPts.length - 1, anchor + 38);
      for (let j = maxLook; j > anchor + 1; j--) {
        const a = rawPts[anchor];
        const b = rawPts[j];
        const aClr = clearanceGrid[idxOf(worldToCellX(a.x), worldToCellZ(a.z))];
        const bClr = clearanceGrid[idxOf(worldToCellX(b.x), worldToCellZ(b.z))];
        const reqClr = Math.min(2, aClr, bClr);
        if (hasClearLineOfSight(a.x, a.z, b.x, b.z, Math.max(1, reqClr), ignoreChairName, activePulled)) {
          furthest = j;
          break;
        }
      }
      out.push(rawPts[furthest]);
      anchor = furthest;
    }
    return out;
  }

  function findPath(sx, sz, gx, gz, opts = {}) {
    if (!ready) {
      return [new THREE.Vector3(gx, 0, gz)];
    }
    const ignoreChairName = opts.ignoreChairName || null;
    const activePulled = allChairSlots.filter((cs) => (cs.currentPull || 0) > 0.04);

    // Snap start and goal to valid walkable grid cells
    let sCellX = Math.max(0, Math.min(W - 1, worldToCellX(sx)));
    let sCellZ = Math.max(0, Math.min(H - 1, worldToCellZ(sz)));
    if (clearanceGrid[idxOf(sCellX, sCellZ)] < 1) {
      const snappedS = snapToWalkable(sx, sz, 1, 18);
      sCellX = worldToCellX(snappedS.x);
      sCellZ = worldToCellZ(snappedS.z);
    }

    let gCellX = Math.max(0, Math.min(W - 1, worldToCellX(gx)));
    let gCellZ = Math.max(0, Math.min(H - 1, worldToCellZ(gz)));
    if (clearanceGrid[idxOf(gCellX, gCellZ)] < 1 || !reachable1[idxOf(gCellX, gCellZ)]) {
      const snappedG = snapToWalkable(gx, gz, 1, 20);
      gCellX = worldToCellX(snappedG.x);
      gCellZ = worldToCellZ(snappedG.z);
    }

    const startIdx = idxOf(sCellX, sCellZ);
    const goalIdx = idxOf(gCellX, gCellZ);
    if (startIdx === goalIdx) {
      return [new THREE.Vector3(gx, 0, gz)];
    }

    searchEpoch++;
    if (searchEpoch >= 0xfffffffe) {
      closedSet.fill(0);
      openStamp.fill(0);
      searchEpoch = 1;
    }
    const epoch = searchEpoch;
    heapSize = 0;

    gScore[startIdx] = 0;
    cameFrom[startIdx] = -1;
    openStamp[startIdx] = epoch;
    const h0 = Math.hypot(gCellX - sCellX, gCellZ - sCellZ);
    heapPush(startIdx, h0);

    const neighbors = [
      [1, 0, 1.0],
      [-1, 0, 1.0],
      [0, 1, 1.0],
      [0, -1, 1.0],
      [1, 1, 1.4142],
      [1, -1, 1.4142],
      [-1, 1, 1.4142],
      [-1, -1, 1.4142],
    ];

    let found = false;
    let bestFallbackIdx = startIdx;
    let bestFallbackH = h0;
    let iterations = 0;
    const MAX_ITERS = 32000;

    while (heapSize > 0 && iterations++ < MAX_ITERS) {
      const cur = heapPop();
      if (closedSet[cur] === epoch) continue;
      closedSet[cur] = epoch;

      if (cur === goalIdx) {
        found = true;
        break;
      }

      const cx = cur % W;
      const cz = (cur - cx) / W;
      const curG = gScore[cur];

      const remH = Math.hypot(gCellX - cx, gCellZ - cz);
      if (remH < bestFallbackH) {
        bestFallbackH = remH;
        bestFallbackIdx = cur;
      }

      for (let d = 0; d < 8; d++) {
        const dx = neighbors[d][0];
        const dz = neighbors[d][1];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
        const nIdx = nz * W + nx;
        if (closedSet[nIdx] === epoch) continue;

        const clr = clearanceGrid[nIdx];
        if (clr < 1) continue;

        // Prevent diagonal corner clipping past any solid cell
        if (dx !== 0 && dz !== 0) {
          if (clearanceGrid[cz * W + (cx + dx)] < 1 || clearanceGrid[(cz + dz) * W + cx] < 1) {
            continue;
          }
        }

        // Strongly prefer wide centers of corridors & aisles; avoid hugging tables/walls/pulled chairs!
        let stepCost = neighbors[d][2];
        if (clr === 1) stepCost += 6.5;
        else if (clr === 2) stepCost += 1.6;
        else if (clr === 3) stepCost += 0.4;

        if (activePulled.length > 0 && isCellInPulledChair(nx, nz, ignoreChairName, activePulled)) {
          // Heavily penalize pulled-out chairs so walking NPCs detour cleanly around them!
          if (nIdx !== goalIdx) stepCost += 14.0;
        }

        const candG = curG + stepCost;
        if (openStamp[nIdx] !== epoch || candG < gScore[nIdx]) {
          openStamp[nIdx] = epoch;
          gScore[nIdx] = candG;
          cameFrom[nIdx] = cur;
          // Octile distance heuristic
          const adx = Math.abs(gCellX - nx);
          const adz = Math.abs(gCellZ - nz);
          const h = (adx + adz) + (1.4142 - 2.0) * Math.min(adx, adz);
          heapPush(nIdx, candG + h * 1.04);
        }
      }
    }

    const endIdx = found ? goalIdx : bestFallbackIdx;
    const rev = [];
    let trace = endIdx;
    while (trace !== -1 && trace !== startIdx) {
      const tx = trace % W;
      const tz = (trace - tx) / W;
      rev.push(new THREE.Vector3(cellToWorldX(tx), 0, cellToWorldZ(tz)));
      trace = cameFrom[trace];
    }
    rev.push(new THREE.Vector3(sx, 0, sz));
    rev.reverse();

    const smoothed = smoothPath(rev, ignoreChairName, activePulled);
    // Drop the starting point so waypoint[0] is the first forward step
    if (smoothed.length > 1) smoothed.shift();
    // Append exact world target if final cell is close and unobstructed
    const last = smoothed[smoothed.length - 1];
    if (last && Math.hypot(last.x - gx, last.z - gz) < 0.35 && !isPointBlockedByStatic(gx, gz, 0.14)) {
      last.set(gx, 0, gz);
    }
    return smoothed;
  }

  // Precompute exact obstacle-aware pull distance, side-entry/exit geometry, & banquette sofa entry gaps
  function analyzeTableSeats(entry) {
    if (!ready || !entry || !entry.topBox || !entry.seatSlots) return;
    const topBox = entry.topBox;

    // Group freestanding chairs by side (outDir) so multi-chair rows know neighbor order
    const chairsBySide = new Map();
    for (const slot of entry.seatSlots) {
      if (slot.isSofa) continue;
      const key = `${Math.round(slot.outDir.x)},${Math.round(slot.outDir.z)}`;
      if (!chairsBySide.has(key)) chairsBySide.set(key, []);
      chairsBySide.get(key).push(slot);
    }

    // 1. Analyze every freestanding chair
    for (const [, rowSlots] of chairsBySide) {
      const refTan = rowSlots[0].tangent;
      // Sort chairs along the row's tangent axis
      rowSlots.sort((a, b) => {
        const ta = a.chairCenter.x * refTan.x + a.chairCenter.z * refTan.z;
        const tb = b.chairCenter.x * refTan.x + b.chairCenter.z * refTan.z;
        return ta - tb;
      });

      const nRow = rowSlots.length;
      for (let ri = 0; ri < nRow; ri++) {
        const slot = rowSlots[ri];
        const od = slot.outDir;
        const tn = slot.tangent;
        const rb = slot.restBox2D;

        const chairBackCoord =
          od.x !== 0
            ? od.x > 0
              ? rb.x1
              : rb.x0
            : od.z > 0
            ? rb.z1
            : rb.z0;
        const outerX = od.x !== 0 ? chairBackCoord : slot.chairCenter.x;
        const outerZ = od.z !== 0 ? chairBackCoord : slot.chairCenter.z;

        const rearClearance = raycastClearance(outerX, outerZ, od.x, od.z, 0.22, slot.chairName, true, 3.0);
        slot.rearClearance = rearClearance;

        // Safe chair pull distance: 0.40m on open aisles, clamped cleanly to rearClearance - 0.05m!
        const maxPull = Math.max(0.17, Math.min(0.40, rearClearance - 0.05));
        slot.maxSafePull = maxPull;
        slot.isTightRear = rearClearance < 0.56;
        // Keep pillar/wall-backed chairs tucked tight (2cm) so adjacent 28-29cm pillar gaps stay wide open!
        slot.seatedChairOffset = slot.isTightRear ? 0.02 : 0.05;
        slot.sidePullMode = rearClearance < 0.84; // pull from beside backrest if room behind pulled chair < 0.44m

        // Evaluate BOTH entry/exit sides (+1 and -1 along tangent)
        const evalSide = (sgn) => {
          const sx = tn.x * sgn;
          const sz = tn.z * sgn;
          const restSideClr = raycastClearance(
            slot.chairCenter.x + sx * slot.chairHalfWidth,
            slot.chairCenter.z + sz * slot.chairHalfWidth,
            sx,
            sz,
            0.20,
            slot.chairName,
            true,
            2.5
          );
          const staticSideClr = raycastClearance(
            slot.chairCenter.x + sx * slot.chairHalfWidth,
            slot.chairCenter.z + sz * slot.chairHalfWidth,
            sx,
            sz,
            0.20,
            slot.chairName,
            false,
            2.5
          );
          // Test corner point beside the pulled-out chair
          const cornerOut = maxPull + (slot.isTightRear ? -0.02 : 0.14);
          const cornerLat = sgn * (slot.chairHalfWidth + 0.28);
          const cx = slot.chairCenter.x + od.x * cornerOut + tn.x * cornerLat;
          const cz = slot.chairCenter.z + od.z * cornerOut + tn.z * cornerLat;
          const cix = worldToCellX(cx);
          const ciz = worldToCellZ(cz);
          const cornerStaticClr = inBounds(cix, ciz) ? staticClearanceGrid[idxOf(cix, ciz)] : 0;
          const cornerReach = inBounds(cix, ciz) && reachable1[idxOf(cix, ciz)] ? 1 : 0;
          const cornerBlockedStatic = isPointBlockedByStatic(cx, cz, 0.16) ? 1 : 0;

          let score =
            restSideClr * 2.2 +
            staticSideClr * 1.4 +
            cornerStaticClr * 0.45 +
            cornerReach * 2.5 -
            cornerBlockedStatic * 6.0;
          // Prefer outer open end for end-of-row chairs so tablemates fan out naturally
          if (nRow >= 2 && ri === 0 && sgn < 0) score += 0.9;
          if (nRow >= 2 && ri === nRow - 1 && sgn > 0) score += 0.9;
          return { score, cx, cz, restSideClr, staticSideClr };
        };

        const plusInfo = evalSide(1);
        const minusInfo = evalSide(-1);
        const entrySide = plusInfo.score >= minusInfo.score ? 1 : -1;
        slot.entrySide = entrySide;
        slot.rowIndex = ri;
        slot.rowCount = nRow;

        // Exact key positions for chair choreography:
        // 1) Seated dining pos (chair at seatedChairOffset = 0.05m)
        slot.seatedDiningPos = new THREE.Vector3(
          slot.seatPos.x + od.x * slot.seatedChairOffset,
          0,
          slot.seatPos.z + od.z * slot.seatedChairOffset
        );
        // 2) Seated on FULLY PULLED-OUT chair (pull = maxSafePull)
        slot.seatedPulledPos = new THREE.Vector3(
          slot.seatPos.x + od.x * maxPull,
          0,
          slot.seatPos.z + od.z * maxPull
        );
        // 3) Standing upright cleanly in the gap in front of pulled-out chair cushion!
        //    Guaranteed >= 23cm outside tabletop edge (so knees/shins NEVER touch table!)
        const minClearFromTable = 0.23;
        const seatPullAlongOut =
          od.x !== 0 ? slot.seatedPulledPos.x * od.x : slot.seatedPulledPos.z * od.z;
        const tableEdgeSigned = slot.tableEdgeCoord * (od.x !== 0 ? od.x : od.z);
        const standOutSigned = Math.max(
          tableEdgeSigned + minClearFromTable,
          seatPullAlongOut - 0.24
        );
        slot.standInGapPos =
          od.x !== 0
            ? new THREE.Vector3(standOutSigned * od.x, 0, slot.chairCenter.z)
            : new THREE.Vector3(slot.chairCenter.x, 0, standOutSigned * od.z);

        // 4) Side corner position beside the pulled-out chair (open side clear of backrest & table!)
        const latDist = slot.chairHalfWidth + 0.28;
        const cornerOutOffset = slot.isTightRear ? maxPull - 0.08 : maxPull + 0.14;
        const rawSideCorner = new THREE.Vector3(
          slot.chairCenter.x + od.x * cornerOutOffset + tn.x * entrySide * latDist,
          0,
          slot.chairCenter.z + od.z * cornerOutOffset + tn.z * entrySide * latDist
        );
        slot.sideCornerPos = rawSideCorner;

        // 5) Pull-start / pull-end & push-start / push-end standing positions!
        const chairBackSigned = chairBackCoord * (od.x !== 0 ? od.x : od.z);
        if (!slot.isTightRear && !slot.sidePullMode) {
          // Plenty of open aisle behind chair (>= 0.84m): stand neatly behind backrest & step back WITH pull!
          const startSigned = chairBackSigned + 0.27;
          const endSigned = chairBackSigned + maxPull + 0.27;
          const slightLat = entrySide * 0.12;
          slot.pullStartPos =
            od.x !== 0
              ? new THREE.Vector3(startSigned * od.x, 0, slot.chairCenter.z + tn.z * slightLat)
              : new THREE.Vector3(slot.chairCenter.x + tn.x * slightLat, 0, startSigned * od.z);
          slot.pullEndPos =
            od.x !== 0
              ? new THREE.Vector3(endSigned * od.x, 0, slot.chairCenter.z + tn.z * slightLat)
              : new THREE.Vector3(slot.chairCenter.x + tn.x * slightLat, 0, endSigned * od.z);
          slot.pullFaceYaw = slot.faceYaw;
        } else if (!slot.isTightRear) {
          // Moderate rear space (0.56..0.84m): stand slightly beside backrest so pulled chair glides cleanly past!
          const sideBackSigned = chairBackSigned + maxPull * 0.65 + 0.10;
          const latBeside = entrySide * (slot.chairHalfWidth + 0.24);
          const besidePos =
            od.x !== 0
              ? new THREE.Vector3(sideBackSigned * od.x, 0, slot.chairCenter.z + tn.z * latBeside)
              : new THREE.Vector3(slot.chairCenter.x + tn.x * latBeside, 0, sideBackSigned * od.z);
          slot.pullStartPos = snapToWalkable(besidePos.x, besidePos.z, 1, 8);
          slot.pullEndPos = slot.pullStartPos.clone();
          slot.pullFaceYaw = Math.atan2(
            slot.chairCenter.x - slot.pullStartPos.x,
            slot.chairCenter.z - slot.pullStartPos.z
          );
        } else {
          // Tight-rear chair (wall / pillar / grille within 0.23..0.55m behind backrest):
          // Approach from the open aisle end along the table row, then slip beside own chair — NEVER step inside the wall!
          const rowEndIdx = entrySide > 0 ? nRow - 1 : 0;
          const endChair = rowSlots[rowEndIdx];
          const aisleOutSigned = chairBackSigned - 0.10;
          const endTan = endChair.chairCenter.x * tn.x + endChair.chairCenter.z * tn.z;
          const selfTan = slot.chairCenter.x * tn.x + slot.chairCenter.z * tn.z;
          const aisleTan = endTan + entrySide * (endChair.chairHalfWidth + 0.38);
          const besideTan = selfTan + entrySide * (slot.chairHalfWidth + 0.28);

          const rawRowAisle =
            od.x !== 0
              ? new THREE.Vector3(aisleOutSigned * od.x, 0, aisleTan * tn.z)
              : new THREE.Vector3(aisleTan * tn.x, 0, aisleOutSigned * od.z);
          slot.tightRowAislePos = snapToWalkable(rawRowAisle.x, rawRowAisle.z, 2, 16);

          // Position right beside this chair (within arm's reach of its backrest, never telekinetic!)
          const rawBeside =
            od.x !== 0
              ? new THREE.Vector3((standOutSigned + 0.10) * od.x, 0, besideTan * tn.z)
              : new THREE.Vector3(besideTan * tn.x, 0, (standOutSigned + 0.10) * od.z);
          slot.pullStartPos = rawBeside;
          slot.pullEndPos = rawBeside.clone();
          slot.sideCornerPos =
            od.x !== 0
              ? new THREE.Vector3(standOutSigned * od.x, 0, besideTan * tn.z)
              : new THREE.Vector3(besideTan * tn.x, 0, standOutSigned * od.z);
          slot.pullFaceYaw = Math.atan2(
            slot.chairCenter.x - rawBeside.x,
            slot.chairCenter.z - rawBeside.z
          );
          // Order tight-rear row: inner-most enters FIRST, outer-most exits FIRST!
          slot.tightOrderEnter = entrySide > 0 ? ri : nRow - 1 - ri;
          slot.tightOrderExit = nRow - 1 - slot.tightOrderEnter;
        }

        // Verify non-tight pullStartPos / pullEndPos are always on reachable unobstructed floor points
        if (!slot.isTightRear) {
          if (isPointBlockedByStatic(slot.pullStartPos.x, slot.pullStartPos.z, 0.16)) {
            slot.pullStartPos = snapToWalkable(slot.pullStartPos.x, slot.pullStartPos.z, 1, 14);
            slot.pullEndPos = slot.pullStartPos.clone();
          }
          if (isPointBlockedByStatic(slot.pullEndPos.x, slot.pullEndPos.z, 0.16)) {
            slot.pullEndPos = snapToWalkable(slot.pullEndPos.x, slot.pullEndPos.z, 1, 10);
          }
        }
      }

      // Detect pillar-gated 2-chair railing rows (e.g., 403/405, 468/470, 411/413, 476/478):
      // One chair is pillar-backed (isTightRear = true) guarding the 29cm gap into the inner bay chair (open rear)!
      // Inner bay chair enters FIRST (while pillar chair is empty/tucked!) and exits SECOND (after pillar chair clears)!
      if (nRow === 2) {
        const tightCount = (rowSlots[0].isTightRear ? 1 : 0) + (rowSlots[1].isTightRear ? 1 : 0);
        if (tightCount === 1) {
          const gateKey = `${entry.meta.num}_${Math.round(rowSlots[0].outDir.x)}_${Math.round(rowSlots[0].outDir.z)}`;
          for (let ri = 0; ri < 2; ri++) {
            const sl = rowSlots[ri];
            sl.bayGateKey = gateKey;
            if (sl.isTightRear) {
              // Outer pillar-side chair: enters SECOND, exits FIRST!
              sl.bayOrderEnter = 1;
              sl.bayOrderExit = 0;
              sl.tightOrderEnter = 0;
              sl.tightOrderExit = 0;
            } else {
              // Inner railing-bay chair: enters FIRST through empty pillar gap, exits SECOND!
              sl.bayOrderEnter = 0;
              sl.bayOrderExit = 1;
            }
          }
        }
      }
    }

    // 2. Analyze every banquette sofa seat (if table has a sofa side)
    const sofaSlots = entry.seatSlots.filter((s) => s.isSofa);
    if (sofaSlots.length > 0) {
      const refTan = sofaSlots[0].tangent;
      const toSofa = sofaSlots[0].outDir; // table -> sofa wall
      const toAisle = sofaSlots[0].sofaFaceDir; // sofa -> table -> open aisle

      sofaSlots.sort((a, b) => {
        const ta = a.seatPos.x * refTan.x + a.seatPos.z * refTan.z;
        const tb = b.seatPos.x * refTan.x + b.seatPos.z * refTan.z;
        return ta - tb;
      });

      // Measure both table ends (+1 and -1 along tangent) to find open side gaps!
      const tanAxisX = Math.abs(refTan.x) > 0.5;
      const tableTanMin = tanAxisX ? topBox.min.x : topBox.min.z;
      const tableTanMax = tanAxisX ? topBox.max.x : topBox.max.z;
      const tableMidOut = tanAxisX ? entry.center.z : entry.center.x;
      const sofaEdgeSigned = sofaSlots[0].tableEdgeCoord * (toSofa.x !== 0 ? toSofa.x : toSofa.z);
      const aisleEdgeCoord =
        toAisle.x !== 0
          ? toAisle.x > 0
            ? topBox.max.x
            : topBox.min.x
          : toAisle.z > 0
          ? topBox.max.z
          : topBox.min.z;

      const isSegmentClearOfNonSofaStatic = (ax, az, bx, bz, rad = 0.11) => {
        const dist = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(2, Math.ceil(dist / 0.05));
        const r2 = rad * rad;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = ax + (bx - ax) * t;
          const pz = az + (bz - az) * t;
          if (pz >= -0.06 - rad || pz <= -17.42 + rad || px >= 41.05 - rad) return false;
          if (px <= -2.02 + rad && (pz < -9.75 + rad || pz > -7.70 - rad)) return false;
          const len = nonSofaStaticAABBs.length;
          for (let i = 0; i < len; i += 4) {
            const x0 = nonSofaStaticAABBs[i];
            const x1 = nonSofaStaticAABBs[i + 1];
            const z0 = nonSofaStaticAABBs[i + 2];
            const z1 = nonSofaStaticAABBs[i + 3];
            const cx = px < x0 ? x0 : px > x1 ? x1 : px;
            const cz = pz < z0 ? z0 : pz > z1 ? z1 : pz;
            const ddx = px - cx;
            const ddz = pz - cz;
            if (ddx * ddx + ddz * ddz < r2) return false;
          }
        }
        return true;
      };

      const evalSofaEnd = (sgn) => {
        // World direction of this end
        const dx = refTan.x * sgn;
        const dz = refTan.z * sgn;
        const endCoord = dx + dz > 0 ? tableTanMax : tableTanMin;
        const rayX = tanAxisX ? endCoord + Math.sign(dx) * 0.02 : tableMidOut;
        const rayZ = tanAxisX ? tableMidOut : endCoord + Math.sign(dz) * 0.02;
        const gapWidth = raycastClearance(rayX, rayZ, dx, dz, 0.22, null, false, 2.0);
        // Also check clearance slightly toward sofa legroom band
        const legRayX = tanAxisX
          ? endCoord + Math.sign(dx) * 0.02
          : (sofaEdgeSigned + 0.14) * toSofa.x;
        const legRayZ = tanAxisX
          ? (sofaEdgeSigned + 0.14) * toSofa.z
          : endCoord + Math.sign(dz) * 0.02;
        const legGapWidth = raycastClearance(legRayX, legRayZ, dx, dz, 0.12, null, false, 2.0);
        // Check aisle-side ray (0.28m past table corner toward aisle) to detect enclosing return walls/hulls/partitions!
        const aisleEdgeSigned = aisleEdgeCoord * (toAisle.x !== 0 ? toAisle.x : toAisle.z);
        const aisleRayX = tanAxisX
          ? endCoord + Math.sign(dx) * 0.02
          : (aisleEdgeSigned + 0.28) * toAisle.x;
        const aisleRayZ = tanAxisX
          ? (aisleEdgeSigned + 0.28) * toAisle.z
          : endCoord + Math.sign(dz) * 0.02;
        const aisleWallDist = raycastClearance(aisleRayX, aisleRayZ, dx, dz, 0.18, null, false, 2.0);
        const wallTrapped = aisleWallDist < 0.44;

        const effGap = Math.min(gapWidth, legGapWidth);
        const halfShift = Math.min(0.36, Math.max(0.13, effGap * 0.5));
        const gapTanCoord = endCoord + (dx + dz) * halfShift;

        // Verify straight outward path from sofa legroom gap to open aisle has ZERO wall/partition intersection!
        const midX = tanAxisX ? gapTanCoord : (sofaEdgeSigned + 0.14) * toSofa.x;
        const midZ = tanAxisX ? (sofaEdgeSigned + 0.14) * toSofa.z : gapTanCoord;
        const outX = tanAxisX ? gapTanCoord : (aisleEdgeSigned + 0.78) * toAisle.x;
        const outZ = tanAxisX ? (aisleEdgeSigned + 0.78) * toAisle.z : gapTanCoord;
        const outClear = isSegmentClearOfNonSofaStatic(midX, midZ, outX, outZ, 0.11);

        const isOpen = effGap >= 0.24 && outClear && !wallTrapped;
        return { sgn, effGap, isOpen, gapTanCoord };
      };

      const negEnd = evalSofaEnd(-1);
      const posEnd = evalSofaEnd(1);

      const nSofa = sofaSlots.length;
      for (let si = 0; si < nSofa; si++) {
        const slot = sofaSlots[si];
        let chosenEnd;
        if (negEnd.isOpen && posEnd.isOpen) {
          if (nSofa === 1) {
            chosenEnd = posEnd.effGap >= negEnd.effGap ? posEnd : negEnd;
          } else {
            // Two seats on a sofa with BOTH ends open: each guest uses their own nearest side!
            chosenEnd = si === 0 ? negEnd : posEnd;
          }
          slot.sofaSharedGap = false;
          slot.sofaEnterOrder = 0;
          slot.sofaExitOrder = 0;
        } else if (posEnd.isOpen) {
          chosenEnd = posEnd;
          slot.sofaSharedGap = nSofa > 1;
          // Inner seat (si = 0, farther from +1 end) enters FIRST, exits SECOND!
          slot.sofaEnterOrder = si;
          slot.sofaExitOrder = nSofa - 1 - si;
        } else if (negEnd.isOpen) {
          chosenEnd = negEnd;
          slot.sofaSharedGap = nSofa > 1;
          // Inner seat (si = nSofa-1, farther from -1 end) enters FIRST, exits SECOND!
          slot.sofaEnterOrder = nSofa - 1 - si;
          slot.sofaExitOrder = si;
        } else {
          // Extreme fallback: pick wider side
          chosenEnd = posEnd.effGap >= negEnd.effGap ? posEnd : negEnd;
          slot.sofaSharedGap = nSofa > 1;
          slot.sofaEnterOrder = si;
          slot.sofaExitOrder = nSofa - 1 - si;
        }

        slot.sofaEntryEndSign = chosenEnd.sgn;
        slot.sofaGapWidth = chosenEnd.effGap;

        const legLaneSigned = sofaEdgeSigned + 0.16;
        const aisleOutSigned =
          aisleEdgeCoord * (toAisle.x !== 0 ? toAisle.x : toAisle.z) + 0.78;
        const seatTanCoord = tanAxisX ? slot.seatPos.x : slot.seatPos.z;

        const makeVec = (outSigned, outDirVec, tanCoord) =>
          tanAxisX
            ? new THREE.Vector3(tanCoord, 0, outSigned * outDirVec.z)
            : new THREE.Vector3(outSigned * outDirVec.x, 0, tanCoord);

        const rawAisle = makeVec(aisleOutSigned, toAisle, chosenEnd.gapTanCoord);
        slot.sofaAislePos = snapToWalkable(rawAisle.x, rawAisle.z, 2, 16);
        slot.sofaGapOuterPos = makeVec(
          aisleEdgeCoord * (toAisle.x !== 0 ? toAisle.x : toAisle.z) + 0.10,
          toAisle,
          chosenEnd.gapTanCoord
        );
        slot.sofaGapMidPos = makeVec(legLaneSigned, toSofa, chosenEnd.gapTanCoord);
        slot.sofaStandPos = makeVec(legLaneSigned, toSofa, seatTanCoord);
        // Leg 1 (passing through side gap between tables): face tangent so slim chest-to-back depth (~22cm) clears gap!
        slot.sofaGapSlipYaw = Math.atan2(refTan.x, refTan.z);
        // Leg 2 (sidestepping along front of sofa cushion): face table (back to sofa backrest) so slim depth clears table edge!
        slot.sofaBenchSlipYaw = slot.faceYaw;
      }
    }
  }

  // Pick a verified obstacle-free spawn point on the walkable floor near the camera or corridor!
  function findSafeSpawnPoint(entry, idx, total, usedSpawns) {
    const tCenter = entry.center;
    const camPos = activeCamera.position;
    let dir = new THREE.Vector3(camPos.x - tCenter.x, 0, camPos.z - tCenter.z);
    if (dir.lengthSq() < 0.25 || currentCamMode === 'top2d') {
      dir.set(-0.6, 0, Math.sign(-8.73 - tCenter.z) || 1);
    }
    dir.normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const latOffset = (idx - (total - 1) * 0.5) * 0.58;
    const depthOffset = 2.6 + (idx % 3) * 0.55;

    let hx = tCenter.x + dir.x * depthOffset + right.x * latOffset;
    let hz = tCenter.z + dir.z * depthOffset + right.z * latOffset;

    if (currentCamMode === 'walk') {
      const camDist = Math.hypot(camPos.x - tCenter.x, camPos.z - tCenter.z);
      if (camDist < 7.0) {
        const fwd = new THREE.Vector3(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
        const rgt = new THREE.Vector3(Math.cos(walkYaw), 0, -Math.sin(walkYaw));
        const sideSign = idx % 2 === 0 ? 1 : -1;
        hx = camPos.x - fwd.x * (2.0 + (idx % 2) * 0.5) + rgt.x * sideSign * (0.9 + idx * 0.22);
        hz = camPos.z - fwd.z * (2.0 + (idx % 2) * 0.5) + rgt.z * sideSign * (0.9 + idx * 0.22);
      }
    }

    // Keep Block 5 interior spawns forward of the Aft Glass Wall (x < 37.5) so guests don't spawn behind the glass partition
    if (tCenter.x > 28.0 && tCenter.x < 37.8 && hx > 37.3) {
      hx = Math.min(hx, 30.8);
    }

    const cx0 = Math.max(0, Math.min(W - 1, worldToCellX(hx)));
    const cz0 = Math.max(0, Math.min(H - 1, worldToCellZ(hz)));

    // Search expanding rings for a clean reachable cell (clearance >= 3 preferred, >= 2 fallback)
    // that isn't stacked on top of another guest's spawn!
    for (const reqClr of [3, 2]) {
      for (let r = 0; r <= 48; r += 2) {
        let bestScore = Infinity;
        let bestX = -1;
        let bestZ = -1;
        for (let dz = -r; dz <= r; dz += 2) {
          for (let dx = -r; dx <= r; dx += 2) {
            if (r > 0 && Math.abs(dx) < r && Math.abs(dz) < r) continue;
            const ix = cx0 + dx;
            const iz = cz0 + dz;
            if (!inBounds(ix, iz)) continue;
            const id = idxOf(ix, iz);
            if (!reachable2[id] || clearanceGrid[id] < reqClr) continue;
            const wx = cellToWorldX(ix);
            const wz = cellToWorldZ(iz);
            // Must not spawn on top of target table or too far behind Aft Glass Wall
            if (tCenter.x < 37.8 && wx > 37.4) continue;
            const distToTable = Math.hypot(wx - tCenter.x, wz - tCenter.z);
            if (distToTable < 1.55) continue;
            let tooClose = false;
            for (let u = 0; u < usedSpawns.length; u++) {
              if (Math.hypot(wx - usedSpawns[u].x, wz - usedSpawns[u].z) < 0.62) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;
            const score = Math.hypot(dx, dz) + Math.abs(distToTable - 3.2) * 1.4;
            if (score < bestScore) {
              bestScore = score;
              bestX = wx;
              bestZ = wz;
            }
          }
        }
        if (bestX > -999 && bestScore < Infinity) {
          const pt = new THREE.Vector3(bestX, 0, bestZ);
          usedSpawns.push(pt);
          return pt;
        }
      }
    }

    // Ultimate guaranteed fallback: Central Corridor near table's X
    const corrX = Math.max(-1.0, Math.min(30.4, tCenter.x));
    const fb = snapToWalkable(corrX + (idx % 3 - 1) * 0.55, -8.73 + ((idx % 2) * 2 - 1) * 0.35, 2, 30);
    usedSpawns.push(fb);
    return fb;
  }

  return {
    buildFromModel,
    registerChairSlot,
    analyzeTableSeats,
    raycastClearance,
    isPointBlockedByStatic,
    isPointBlockedByOtherChairs,
    projectOutOfObstacles,
    getClearanceAt,
    getAllChairSlots,
    snapToWalkable,
    findPath,
    findSafeSpawnPoint,
    getChairLiveBox,
    get isReady() {
      return ready;
    },
  };
})();

gltfLoader.load(
  './arlecchino_block1.glb?v=20261028b',
  (gltf) => {
    const model = gltf.scene;
    restaurantGroup.add(model);

    const mainStaticMeshes = [];

    model.traverse((child) => {
      if (!child.isMesh) return;
      fixFloorAndCarpetMesh(child);
      const n = child.name || '';
      const pName = child.parent && child.parent.name ? child.parent.name : '';
      const fullName = pName ? `${pName}_${n}` : n;
      const chairRoot = n.startsWith('Chair_')
        ? child
        : pName.startsWith('Chair_')
        ? child.parent
        : null;

      const isSmallDetail =
        fullName.includes('Plate') ||
        fullName.includes('Phone') ||
        fullName.includes('Spot') ||
        fullName.includes('Downlight') ||
        fullName.includes('Art') ||
        fullName.includes('Chandelier') ||
        fullName.includes('Pendant');
      child.castShadow = !isSmallDetail;
      child.receiveShadow = true;

      if (n.startsWith('Ceiling_Chandelier_') || n.startsWith('B5_Pendant_')) {
        chandelierMeshes.push(child);
      } else if (
        n.startsWith('Ceiling_') ||
        n.startsWith('CeilBeam_') ||
        n.startsWith('B2_CeilBeam_') ||
        n.startsWith('B3_CeilBeam_') ||
        n.startsWith('B4_CeilBeam_') ||
        n.startsWith('B3B4_Ceiling_') ||
        n.startsWith('RedSpot_') ||
        n.startsWith('B2_RedSpot_') ||
        n.startsWith('B3_RedSpot_') ||
        n.startsWith('B4_RedSpot_') ||
        n.startsWith('Corr_Downlight_') ||
        n.startsWith('B3B4_Corr_Downlight_') ||
        n.startsWith('Crossroads_Header_Beam_') ||
        n.startsWith('Crossroads_ExitSign_') ||
        n.startsWith('B5_CorrExitSign_') ||
        n.startsWith('B5_Doorway_ExitSign_')
      ) {
        ceilingMeshes.push(child);
      } else if (!chairRoot) {
        // Keep Chair_ nodes unbatched so NPCs can physically pull and push 3D chairs when sitting/standing!
        mainStaticMeshes.push(child);
      }

      for (const meta of TABLE_CATALOG) {
        if (
          fullName.includes(meta.nodeKey) ||
          fullName.includes(`_${meta.num}_`) ||
          (meta.num === '301' && n.startsWith('Banquette_'))
        ) {
          if (!tableRegistry.has(meta.num)) {
            tableRegistry.set(meta.num, {
              meta,
              meshes: [],
              chairNodes: new Set(),
              seatSlots: [],
              topMesh: null,
              glassPad: null,
              glassBorder: null,
              labelObj: null,
              labelEl: null,
              rowEl: null,
              rowBadgeEl: null,
              center: new THREE.Vector3(),
              size: new THREE.Vector3(),
            });
          }
          const entry = tableRegistry.get(meta.num);
          entry.meshes.push(child);
          if (chairRoot && (chairRoot.name.includes(meta.nodeKey) || chairRoot.name.includes(`_${meta.num}_`))) {
            entry.chairNodes.add(chairRoot);
          }
          if (n.startsWith('TableTop_')) {
            entry.topMesh = child;
          }
        }
      }
    });

    model.updateMatrixWorld(true);

    // Build exact 3D-geometry-derived 2D Navigation Grid & Obstacle Map BEFORE static mesh batching!
    interiorNav.buildFromModel(model);

    for (const meta of TABLE_CATALOG) {
      const entry = tableRegistry.get(meta.num);
      if (!entry || !entry.topMesh) continue;

      const topBox = new THREE.Box3().setFromObject(entry.topMesh);
      topBox.getCenter(entry.center);
      topBox.getSize(entry.size);
      entry.topBox = topBox.clone();

      // Build exact 3D seat slots (freestanding movable chairs + opposite banquette sofa seats if any)
      const cBox = new THREE.Box3();
      const cCenter = new THREE.Vector3();
      const cSize = new THREE.Vector3();
      const sortedChairs = Array.from(entry.chairNodes).sort((a, b) => a.name.localeCompare(b.name));
      for (const chairObj of sortedChairs) {
        cBox.setFromObject(chairObj);
        cBox.getCenter(cCenter);
        cBox.getSize(cSize);
        const dx = cCenter.x - entry.center.x;
        const dz = cCenter.z - entry.center.z;
        const normDx = Math.abs(dx) / Math.max(0.45, entry.size.x);
        const normDz = Math.abs(dz) / Math.max(0.45, entry.size.z);
        const outDir =
          normDx > normDz
            ? new THREE.Vector3(Math.sign(dx) || 1, 0, 0)
            : new THREE.Vector3(0, 0, Math.sign(dz) || 1);
        const tangent = new THREE.Vector3(-outDir.z, 0, outDir.x);
        const tableEdgeCoord =
          outDir.x !== 0
            ? outDir.x > 0
              ? topBox.max.x
              : topBox.min.x
            : outDir.z > 0
            ? topBox.max.z
            : topBox.min.z;
        const chairDepth = outDir.x !== 0 ? cSize.x : cSize.z;
        const chairHalfWidth = (outDir.x !== 0 ? cSize.z : cSize.x) * 0.5;
        const restBox2D = { x0: cBox.min.x, x1: cBox.max.x, z0: cBox.min.z, z1: cBox.max.z };

        const slot = {
          isSofa: false,
          tableNum: meta.num,
          chairName: chairObj.name,
          chairObj,
          restPos: chairObj.position.clone(),
          restBox2D,
          chairCenter: cCenter.clone(),
          chairDepth,
          chairHalfWidth,
          tableEdgeCoord,
          outDir,
          tangent,
          // Exact hips position on chair cushion when chair is at restPos (pullOffset = 0)
          seatPos: new THREE.Vector3(
            cCenter.x + outDir.x * 0.05,
            0,
            cCenter.z + outDir.z * 0.05
          ),
          faceYaw: Math.atan2(-outDir.x, -outDir.z),
          currentPull: 0,
          ownerNpc: null,
        };
        entry.seatSlots.push(slot);
        interiorNav.registerChairSlot(slot);
      }

      // If table has banquette sofa seats (seatSlots < meta.pax), build exact sofa seat slots facing table
      const freeCount = entry.seatSlots.length;
      for (let i = 0; entry.seatSlots.length < entry.meta.pax && i < freeCount; i++) {
        const src = entry.seatSlots[i];
        const tableToSofaDir = src.outDir.clone().negate(); // points from table toward sofa wall
        const sofaFaceDir = src.outDir.clone(); // seated sofa guest faces toward table
        const tangent = new THREE.Vector3(-sofaFaceDir.z, 0, sofaFaceDir.x);
        const sofaTableEdgeCoord =
          tableToSofaDir.x !== 0
            ? tableToSofaDir.x > 0
              ? topBox.max.x
              : topBox.min.x
            : tableToSofaDir.z > 0
            ? topBox.max.z
            : topBox.min.z;

        // Place hips cleanly on the banquette sofa cushion (~0.28m past tabletop edge toward backrest)
        const sofaSeatPos =
          tableToSofaDir.x !== 0
            ? new THREE.Vector3(
                sofaTableEdgeCoord + tableToSofaDir.x * 0.28,
                0,
                src.chairCenter.z
              )
            : new THREE.Vector3(
                src.chairCenter.x,
                0,
                sofaTableEdgeCoord + tableToSofaDir.z * 0.28
              );

        entry.seatSlots.push({
          isSofa: true,
          tableNum: meta.num,
          chairName: `Sofa_${meta.num}_${i}`,
          chairObj: null,
          restPos: null,
          restBox2D: null,
          chairCenter: sofaSeatPos.clone(),
          tableEdgeCoord: sofaTableEdgeCoord,
          outDir: tableToSofaDir, // direction from table toward sofa wall
          sofaFaceDir,
          tangent,
          seatPos: sofaSeatPos,
          faceYaw: Math.atan2(sofaFaceDir.x, sofaFaceDir.z),
          currentPull: 0,
          ownerNpc: null,
        });
      }

      const fullBox = new THREE.Box3();
      for (const m of entry.meshes) {
        fullBox.expandByObject(m);
      }
      const fullCenter = new THREE.Vector3();
      const fullSize = new THREE.Vector3();
      fullBox.getCenter(fullCenter);
      fullBox.getSize(fullSize);

      const proxyGeo = new THREE.BoxGeometry(
        Math.max(fullSize.x, 0.8),
        Math.max(fullSize.y, 0.8),
        Math.max(fullSize.z, 0.8)
      );
      const proxyMesh = new THREE.Mesh(proxyGeo, hitProxyMat);
      proxyMesh.position.copy(fullCenter);
      proxyMesh.matrixAutoUpdate = false;
      proxyMesh.updateMatrix();
      proxyMesh.userData.tableNum = meta.num;
      restaurantGroup.add(proxyMesh);
      interactiveHitProxies.push(proxyMesh);

      const padW = Math.max(entry.size.x - 0.03, 0.45);
      const padD = Math.max(entry.size.z - 0.03, 0.45);
      const padGeo = new THREE.BoxGeometry(padW, 0.016, padD);

      const padMat = new THREE.MeshStandardMaterial({
        color: 0x0071a3,
        emissive: 0x0071a3,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });

      const glassPad = new THREE.Mesh(padGeo, padMat);
      glassPad.position.set(entry.center.x, topBox.max.y + 0.012, entry.center.z);
      glassPad.matrixAutoUpdate = false;
      glassPad.updateMatrix();
      restaurantGroup.add(glassPad);
      entry.glassPad = glassPad;

      const edgeGeo = new THREE.EdgesGeometry(padGeo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0x0071a3,
        transparent: true,
        opacity: 0.0,
      });
      const glassBorder = new THREE.LineSegments(edgeGeo, edgeMat);
      glassPad.add(glassBorder);
      entry.glassBorder = glassBorder;

      const markerEl = document.createElement('div');
      markerEl.className = 'table-num-marker is-hidden';
      markerEl.innerHTML = `
        <div class="tnm-pill">
          <span class="tnm-number">${meta.num}</span>
          <span class="tnm-pax">${meta.pax}P</span>
        </div>
      `;
      markerEl.addEventListener('mouseenter', () => setHoveredTable(meta.num));
      markerEl.addEventListener('mouseleave', () => setHoveredTable(null));
      markerEl.addEventListener('click', (e) => {
        e.stopPropagation();
        handleTableClick(meta.num);
      });

      const labelObj = new CSS2DObject(markerEl);
      labelObj.position.set(entry.center.x, topBox.max.y + 0.07, entry.center.z);
      labelObj.visible = false;
      restaurantGroup.add(labelObj);
      entry.labelObj = labelObj;
      entry.labelEl = markerEl;
    }

    // Second pass: analyze all 77 tables' seats AFTER all 291 chairs are registered!
    for (const meta of TABLE_CATALOG) {
      const entry = tableRegistry.get(meta.num);
      if (entry) {
        interiorNav.analyzeTableSeats(entry);
      }
    }

    // Batch 1,810 static interior meshes into ~24 material draw calls!
    batchStaticMeshesInGroup(model, mainStaticMeshes, mainInteriorBatchGroup);
    // Instance all 291 movable Chair_* nodes (684 draw calls -> ~10 InstancedMesh draw calls!)
    buildInstancedChairs(interiorNav.getAllChairSlots());
    const batchedCeil = batchStaticMeshesInGroup(model, ceilingMeshes, ceilingBatchGroup);
    const batchedChand = batchStaticMeshesInGroup(model, chandelierMeshes, chandelierBatchGroup);
    ceilingMeshes.push(...batchedCeil);
    chandelierMeshes.push(...batchedChand);

    buildSidebarTableRowsOnce();
    if (currentRole === 'drs' || currentRole === 'genova') {
      renderStaffQueue();
    }
    syncSelectionUI();
    updateTableMarkersVisibility();
    interiorGlbLoaded = true;
    checkAllLoaded();
    npcCrowdSystem.syncWithSelectedTables(selectedTables);
  },
  (xhr) => {
    if (xhr && xhr.total > 0 && pendingEnterInterior && loaderTitleEl) {
      const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
      loaderTitleEl.textContent = `Loading Ristorante Arlecchino 3D (${pct}%)`;
    }
  },
  (err) => {
    console.error('Error loading arlecchino_block1.glb:', err);
    interiorGlbLoaded = true;
    checkAllLoaded();
  }
);

// ============================================================================
// 4B. REALISTIC EUROPEAN 3D NPC CROWD, OBSTACLE-AVOIDING A* NAVIGATION &
//     PHYSICAL CHAIR / BANQUETTE SOFA CHOREOGRAPHY SYSTEM (15 HUMANS)
//     Loaded from separate ./arlecchino_npcs_european.glb
// ============================================================================
const npcCrowdSystem = (() => {
  const npcGroup = new THREE.Group();
  npcGroup.name = 'Arlecchino_Interactive_NPCs';
  restaurantGroup.add(npcGroup);

  const NPC_DEFS = [
    { id: 'NPC_Man_01', arch: 'Man', isChild: false },
    { id: 'NPC_Man_02', arch: 'Man', isChild: false },
    { id: 'NPC_Man_03', arch: 'Man', isChild: false },
    { id: 'NPC_Man_04', arch: 'Man', isChild: false },
    { id: 'NPC_Man_05', arch: 'Man', isChild: false },
    { id: 'NPC_Woman_01', arch: 'Woman', isChild: false },
    { id: 'NPC_Woman_02', arch: 'Woman', isChild: false },
    { id: 'NPC_Woman_03', arch: 'Woman', isChild: false },
    { id: 'NPC_Woman_04', arch: 'Woman', isChild: false },
    { id: 'NPC_Woman_05', arch: 'Woman', isChild: false },
    { id: 'NPC_Kid_01', arch: 'Kid3', isChild: true },
    { id: 'NPC_Kid_02', arch: 'Kid3', isChild: true },
    { id: 'NPC_Kid_03', arch: 'Kid45', isChild: true },
    { id: 'NPC_Kid_04', arch: 'Kid45', isChild: true },
    { id: 'NPC_Kid_05', arch: 'Kid45', isChild: true },
  ];

  const templates = new Map();
  const clipMap = new Map();
  const activeTableGroups = new Map(); // tableNum -> Array<NpcAgent>
  const exitingNpcs = new Set();
  let npcsLoaded = false;
  let spawnCounter = 0;

  gltfLoader.load(
    './arlecchino_npcs_european.glb?v=20261130d',
    (gltf) => {
      for (const clip of gltf.animations || []) {
        clipMap.set(clip.name, clip);
      }
      const npcAniso = Math.min(4, maxAnisotropy);
      for (const def of NPC_DEFS) {
        const node = gltf.scene.getObjectByName(def.id);
        if (node) {
          node.position.set(0, 0, 0);
          node.rotation.set(0, 0, 0);
          node.traverse((ch) => {
            if (!ch.isMesh) return;
            // Generous bounding sphere around animated human so Three.js safely frustum-culls off-screen NPCs!
            if (ch.geometry) {
              ch.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.92, 0), 1.75);
            }
            const hasVertColor = Boolean(ch.geometry && ch.geometry.attributes && ch.geometry.attributes.color);
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
            const nextMats = mats.map((m) => {
              if (!m) return m;
              const mName = m.name || '';
              const keepDouble = mName.startsWith('Mat_Hair_') || mName.startsWith('Mat_Top_') || mName.startsWith('Mat_Bot_') || mName.startsWith('Mat_Suit_');
              const opt = optimizeToStandardMaterial(m, mName, keepDouble);
              if (hasVertColor && !mName.startsWith('Mat_Eye_')) {
                opt.vertexColors = true;
              }
              if (opt.map) {
                opt.map.anisotropy = npcAniso;
                opt.map.needsUpdate = true;
              }
              if (opt.normalMap) {
                opt.normalMap.anisotropy = npcAniso;
                opt.normalScale.set(
                  mName.startsWith('Mat_Hair_') ? 0.58 : 0.48,
                  mName.startsWith('Mat_Hair_') ? 0.58 : 0.48
                );
                opt.normalMap.needsUpdate = true;
              }
              opt.envMapIntensity = mName.startsWith('Mat_Hair_')
                ? 0.95
                : mName.startsWith('Mat_Eye_')
                ? 1.25
                : mName.startsWith('Mat_Shoe_')
                ? 0.85
                : 0.55;
              opt.needsUpdate = true;
              return opt;
            });
            ch.material = Array.isArray(ch.material) ? nextMats : nextMats[0];
          });
          node.updateMatrixWorld(true);
          templates.set(def.id, { ...def, templateNode: node });
        }
      }
      npcsLoaded = true;
      syncWithSelectedTables(selectedTables);
    },
    undefined,
    (err) => {
      console.error('Error loading arlecchino_npcs_european.glb:', err);
    }
  );

  function smoothstep(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function rotateYawToward(npc, targetYaw, dt, rate = 9.5) {
    const diff = wrapAngle(targetYaw - npc.root.rotation.y);
    npc.root.rotation.y += diff * Math.min(1.0, dt * rate);
    return Math.abs(diff);
  }

  function pickGuestCast(slots) {
    const men = NPC_DEFS.filter((d) => d.arch === 'Man');
    const women = NPC_DEFS.filter((d) => d.arch === 'Woman');
    const kids3 = NPC_DEFS.filter((d) => d.arch === 'Kid3');
    const kids45 = NPC_DEFS.filter((d) => d.arch === 'Kid45');
    const allKids = [...kids3, ...kids45];

    const count = slots.length;
    const chosen = new Array(count);

    // Include 1-2 kids for 4+ pax tables, occasional kid for 2-pax
    let kidTarget = 0;
    if (count >= 6) kidTarget = 2;
    else if (count >= 4) kidTarget = spawnCounter % 2 === 0 ? 2 : 1;
    else if (count >= 2 && spawnCounter % 3 === 1) kidTarget = 1;

    // Assign kids preferentially to open freestanding chairs so climb/hop animations shine
    let kidsPlaced = 0;
    for (let i = 0; i < count && kidsPlaced < kidTarget; i++) {
      if (slots[i].chairObj && !slots[i].isTightRear) {
        const kDef =
          kidsPlaced === 0
            ? allKids[(spawnCounter + i) % allKids.length]
            : kidsPlaced % 2 === 1
            ? kids3[(spawnCounter + i) % kids3.length]
            : kids45[(spawnCounter + i) % kids45.length];
        chosen[i] = kDef;
        kidsPlaced++;
      }
    }

    // Fill remaining seats alternating Men and Women
    for (let i = 0; i < count; i++) {
      if (!chosen[i]) {
        const useWoman = (i + spawnCounter) % 2 === 1;
        const pool = useWoman ? women : men;
        chosen[i] = pool[(spawnCounter + i) % pool.length];
      }
    }
    spawnCounter++;
    return chosen;
  }

  function playClip(npc, clipName, loopMode = THREE.LoopRepeat, fadeSec = 0.20, timeScale = 1.0, startOffset = 0.0) {
    const clip = clipMap.get(clipName);
    if (!clip) return null;
    if (npc.currentClipName === clipName && loopMode === THREE.LoopRepeat && npc.currentAction) {
      npc.currentAction.timeScale = timeScale;
      return clip.duration;
    }
    const nextAction = npc.mixer.clipAction(clip);
    nextAction.reset();
    nextAction.setLoop(loopMode, loopMode === THREE.LoopOnce ? 1 : Infinity);
    nextAction.clampWhenFinished = loopMode === THREE.LoopOnce;
    nextAction.timeScale = timeScale;
    if (startOffset > 0) {
      nextAction.time = startOffset % Math.max(0.1, clip.duration);
    }
    nextAction.play();
    if (npc.currentAction && npc.currentAction !== nextAction) {
      npc.currentAction.crossFadeTo(nextAction, fadeSec, false);
    }
    npc.currentAction = nextAction;
    npc.currentClipName = clipName;
    return clip.duration;
  }

  const _chairInstMat = new THREE.Matrix4();

  function setChairPullOffset(slot, offsetMeters) {
    if (!slot || !slot.chairObj || !slot.restPos) return;
    const clamped = Math.max(0, offsetMeters);
    slot.currentPull = clamped;
    if (slot.instBindings && slot.instBindings.length > 0 && slot.baseMatrix) {
      _chairInstMat.copy(slot.baseMatrix);
      _chairInstMat.elements[12] = slot.restWorldX + slot.outDir.x * clamped;
      _chairInstMat.elements[14] = slot.restWorldZ + slot.outDir.z * clamped;
      for (let i = 0; i < slot.instBindings.length; i++) {
        const b = slot.instBindings[i];
        b.instMesh.setMatrixAt(b.instanceId, _chairInstMat);
        b.instMesh.instanceMatrix.needsUpdate = true;
      }
    } else {
      slot.chairObj.position.set(
        slot.restPos.x + slot.outDir.x * clamped,
        slot.restPos.y,
        slot.restPos.z + slot.outDir.z * clamped
      );
    }
  }

  function computeNpcChairPositions(slot, arch) {
    const od = slot.outDir;
    const tn = slot.tangent;
    const maxPull = slot.maxSafePull || 0.36;
    const pullDist =
      arch === 'Kid3'
        ? Math.min(maxPull, 0.24)
        : arch === 'Kid45'
        ? Math.min(maxPull, 0.30)
        : maxPull;

    const seatedPulledPos = new THREE.Vector3(
      slot.seatPos.x + od.x * pullDist,
      0,
      slot.seatPos.z + od.z * pullDist
    );

    const minClearFromTable = arch === 'Kid3' || arch === 'Kid45' ? 0.19 : 0.24;
    const seatPullSigned = od.x !== 0 ? seatedPulledPos.x * od.x : seatedPulledPos.z * od.z;
    const tableEdgeSigned = slot.tableEdgeCoord * (od.x !== 0 ? od.x : od.z);
    const standOutSigned = Math.max(tableEdgeSigned + minClearFromTable, seatPullSigned - 0.24);
    const standInGapPos =
      od.x !== 0
        ? new THREE.Vector3(standOutSigned * od.x, 0, slot.chairCenter.z)
        : new THREE.Vector3(slot.chairCenter.x, 0, standOutSigned * od.z);

    // Side corner point beside the PULLED-OUT chair (100% clear of backrest & neighboring tucked chairs)
    let sideCornerPos;
    if (slot.isTightRear) {
      sideCornerPos = slot.sideCornerPos.clone();
    } else {
      const latDist = slot.chairHalfWidth + 0.28;
      const cornerOutOffset = pullDist + 0.14;
      sideCornerPos = new THREE.Vector3(
        slot.chairCenter.x + od.x * cornerOutOffset + tn.x * slot.entrySide * latDist,
        0,
        slot.chairCenter.z + od.z * cornerOutOffset + tn.z * slot.entrySide * latDist
      );
      if (interiorNav.isPointBlockedByStatic(sideCornerPos.x, sideCornerPos.z, 0.15)) {
        // Flip slightly tighter if a wall is close to the chosen side corner
        const tightLat = slot.chairHalfWidth + 0.18;
        sideCornerPos.set(
          slot.chairCenter.x + od.x * (pullDist + 0.08) + tn.x * slot.entrySide * tightLat,
          0,
          slot.chairCenter.z + od.z * (pullDist + 0.08) + tn.z * slot.entrySide * tightLat
        );
      }
    }

    // Pull-end standing position scales cleanly with this NPC's actual pullDist
    const pullStartPos = slot.pullStartPos.clone();
    let pullEndPos;
    if (!slot.isTightRear && !slot.sidePullMode) {
      pullEndPos = new THREE.Vector3(
        pullStartPos.x + od.x * pullDist,
        0,
        pullStartPos.z + od.z * pullDist
      );
      if (interiorNav.isPointBlockedByStatic(pullEndPos.x, pullEndPos.z, 0.15)) {
        pullEndPos = interiorNav.snapToWalkable(pullEndPos.x, pullEndPos.z, 1, 8);
      }
    } else {
      pullEndPos = slot.pullEndPos.clone();
    }

    return {
      pullDist,
      seatedPulledPos,
      standInGapPos,
      sideCornerPos,
      pullStartPos,
      pullEndPos,
    };
  }

  function spawnForTable(tableNum) {
    if (!npcsLoaded || !interiorGlbLoaded) return;
    if (activeTableGroups.has(tableNum)) return;
    const entry = tableRegistry.get(tableNum);
    if (!entry || !entry.seatSlots || entry.seatSlots.length === 0) return;

    const slots = entry.seatSlots;
    const castDefs = pickGuestCast(slots);
    const groupAgents = [];
    const usedSpawns = [];

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const def = castDefs[i];
      const tpl = templates.get(def.id);
      if (!tpl) continue;

      const clonedRoot = SkeletonUtils.clone(tpl.templateNode);
      clonedRoot.traverse((ch) => {
        if (ch.isMesh) {
          // Shadows are static-baked (autoUpdate = false); skip per-NPC shadow cast & enable frustum culling!
          ch.castShadow = false;
          ch.receiveShadow = true;
          ch.frustumCulled = true;
          if (ch.geometry && !ch.geometry.boundingSphere) {
            ch.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.92, 0), 1.75);
          }
        }
      });

      const spawnPos = interiorNav.findSafeSpawnPoint(entry, i, slots.length, usedSpawns);
      const chairGeom = slot.isSofa ? null : computeNpcChairPositions(slot, def.arch);

      // Walk-in A* target: open aisle beside sofa gap, tight-row aisle end, or behind/beside chair backrest!
      const walkGoal = slot.isSofa
        ? slot.sofaAislePos
        : slot.isTightRear
        ? slot.tightRowAislePos
        : chairGeom.pullStartPos;

      const pathWaypoints = interiorNav.findPath(
        spawnPos.x,
        spawnPos.z,
        walkGoal.x,
        walkGoal.z,
        { ignoreChairName: slot.chairName }
      );

      clonedRoot.position.copy(spawnPos);
      const firstWp = pathWaypoints[0] || walkGoal;
      const initDx = firstWp.x - spawnPos.x;
      const initDz = firstWp.z - spawnPos.z;
      clonedRoot.rotation.set(0, Math.atan2(initDx, initDz), 0);
      npcGroup.add(clonedRoot);

      const mixer = new THREE.AnimationMixer(clonedRoot);
      const npc = {
        tableNum,
        arch: def.arch,
        isChild: def.isChild,
        root: clonedRoot,
        mixer,
        currentAction: null,
        currentClipName: null,
        slot,
        chairGeom,
        state: 'WALK_IN',
        stateTimer: 0,
        stateDuration: 1.0,
        waitTimer: 0,
        walkSpeed: (def.isChild ? 1.32 : 1.48) + (i % 3) * 0.07,
        idleSwitchTimer: 4.5 + Math.random() * 4.0,
        idleVariant: i % 2 === 0 ? 'A' : 'B',
        exitStagger: 0.06 + (i % 4) * 0.09,
        waypoints: pathWaypoints,
        waypointIdx: 0,
        microSteps: [],
        microIdx: 0,
        startPos: spawnPos.clone(),
        targetPos: walkGoal.clone(),
        startPull: 0,
        replanCooldown: 0,
        stuckTimer: 0,
        totalStuckCount: 0,
        squeezeBypassTimer: 0,
        inSqueezeAnim: false,
        idleDtAcc: 0,
        idleFrameParity: i % 2,
        lastCheckPos: spawnPos.clone(),
        fadingMaterials: null,
        exitLaneZ: -8.73 + ((i % 3) - 1) * 0.42,
      };

      playClip(
        npc,
        `Walk_Cycle_${npc.arch}`,
        THREE.LoopRepeat,
        0.05,
        1.05 + (i % 3) * 0.06,
        i * 0.22
      );
      groupAgents.push(npc);
    }

    activeTableGroups.set(tableNum, groupAgents);
  }

  function startWalkOutPath(npc) {
    const pos = npc.root.position;
    // Release chair ownership if still held
    if (npc.slot && npc.slot.ownerNpc === npc) {
      npc.slot.ownerNpc = null;
    }
    const exitGoalX = -2.35;
    const exitGoalZ = npc.exitLaneZ !== undefined ? npc.exitLaneZ : -8.73;
    const wps = interiorNav.findPath(pos.x, pos.z, exitGoalX, exitGoalZ, {
      ignoreChairName: npc.slot ? npc.slot.chairName : null,
    });
    // Guarantee final fade-out walk point through the Forward corridor wall
    const last = wps[wps.length - 1];
    if (!last || last.x > -2.18) {
      wps.push(new THREE.Vector3(exitGoalX, 0, exitGoalZ));
    }
    npc.waypoints = wps;
    npc.waypointIdx = 0;
    npc.stuckTimer = 0;
    npc.lastCheckPos.copy(pos);
    npc.state = 'WALK_OUT';
    npc.stateTimer = 0;
    playClip(npc, `Walk_Cycle_${npc.arch}`, THREE.LoopRepeat, 0.2, 1.12);
  }

  function dismissTable(tableNum) {
    const groupAgents = activeTableGroups.get(tableNum);
    if (!groupAgents) return;
    activeTableGroups.delete(tableNum);

    groupAgents.forEach((npc, idx) => {
      npc.exitIdx = idx;
      npc.exitLaneZ = -8.73 + ((idx % 3) - 1) * 0.42;
      const st = npc.state;

      if (st === 'WALK_IN' || st === 'CHAIR_WAIT_TURN' || st === 'SOFA_WAIT_ENTER') {
        // Has not moved the chair or entered the sofa yet: immediately walk out via A*!
        if (npc.slot && npc.slot.ownerNpc === npc) {
          npc.slot.ownerNpc = null;
        }
        startWalkOutPath(npc);
      } else if (st === 'TIGHT_SLIP_IN') {
        // Slip cleanly back out to aisle end, then A* walk out
        npc.microSteps = [npc.slot.tightRowAislePos.clone()];
        npc.microIdx = 0;
        npc.state = 'TIGHT_SLIP_OUT';
        npc.stateTimer = 0;
        playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.05);
      } else if (st === 'PULL_CHAIR_OUT') {
        // Chair was partially/fully pulled: push it neatly back to restPos, then walk out!
        npc.startPull = npc.slot.currentPull || 0;
        npc.startPos.copy(npc.root.position);
        npc.state = 'PUSH_CHAIR_IN';
        npc.stateTimer = 0;
        const dur = playClip(npc, `Chair_Push_${npc.arch}`, THREE.LoopOnce, 0.16, 1.05) || 1.12;
        npc.stateDuration = dur / 1.05;
      } else if (st === 'STEP_INTO_SEAT') {
        // Already stepping into open gap while chair is pulled out: step back out to side, push chair in, walk out!
        beginChairSideExit(npc);
      } else if (st === 'SOFA_SLIDE_IN') {
        // Reverse cleanly out the sofa side gap into the aisle!
        beginSofaSlideOut(npc);
      } else {
        // LOWER_TO_SEAT, SCOOT_CHAIR_IN, SOFA_TURN_SIT, or SEATED_IDLE -> full realistic exit choreography!
        npc.state = 'EXIT_DELAY';
        npc.stateTimer = 0;
        npc.waitTimer = 0;
      }
      exitingNpcs.add(npc);
    });
  }

  function syncWithSelectedTables(currentSelectedSet) {
    if (!npcsLoaded || !interiorGlbLoaded) return;
    for (const activeNum of Array.from(activeTableGroups.keys())) {
      if (!currentSelectedSet.has(activeNum)) {
        dismissTable(activeNum);
      }
    }
    for (const selNum of currentSelectedSet) {
      if (!activeTableGroups.has(selNum)) {
        spawnForTable(selNum);
      }
    }
  }

  function ensureFadeMaterials(npc) {
    if (npc.fadingMaterials) return;
    npc.fadingMaterials = [];
    npc.root.traverse((ch) => {
      if (ch.isMesh && ch.material) {
        if (Array.isArray(ch.material)) {
          ch.material = ch.material.map((m) => {
            const cm = m.clone();
            cm.transparent = true;
            npc.fadingMaterials.push(cm);
            return cm;
          });
        } else {
          const cm = ch.material.clone();
          cm.transparent = true;
          ch.material = cm;
          npc.fadingMaterials.push(cm);
        }
      }
    });
  }

  function disposeNpc(npc) {
    if (npc.slot && npc.slot.ownerNpc === npc) {
      npc.slot.ownerNpc = null;
    }
    npc.mixer.stopAllAction();
    if (npc.root.parent) {
      npc.root.parent.remove(npc.root);
    }
    if (npc.fadingMaterials) {
      for (const m of npc.fadingMaterials) {
        m.dispose();
      }
      npc.fadingMaterials = null;
    }
  }

  function beginChairSideExit(npc) {
    const cg = npc.chairGeom;
    npc.microSteps = [cg.sideCornerPos.clone(), cg.pullEndPos.clone()];
    npc.microIdx = 0;
    npc.state = 'STEP_OUT_SIDE';
    npc.stateTimer = 0;
    playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.12);
  }

  function beginSofaSlideOut(npc) {
    const s = npc.slot;
    npc.microSteps = [
      s.sofaGapMidPos.clone(),
      s.sofaGapOuterPos.clone(),
      s.sofaAislePos.clone(),
    ];
    npc.microIdx = 0;
    npc.state = 'SOFA_SLIDE_OUT';
    npc.stateTimer = 0;
    playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.05);
  }

  // Helper: check if another NPC at the same table blocks shared sofa gap or tight-rear row
  function isSofaGapBusyForEnter(npc) {
    const s = npc.slot;
    if (!s.sofaSharedGap || s.sofaEnterOrder === 0) return false;
    const peers = activeTableGroups.get(npc.tableNum);
    if (!peers) return false;
    for (const p of peers) {
      if (p === npc || !p.slot.isSofa) continue;
      if (p.slot.sofaEnterOrder < s.sofaEnterOrder) {
        // Wait until inner sofa mate has reached sofaStandPos (finished sliding through gap)
        if (p.state === 'WALK_IN' || p.state === 'SOFA_WAIT_ENTER' || p.state === 'SOFA_SLIDE_IN') {
          return true;
        }
      }
    }
    return false;
  }

  function isSofaGapBusyForExit(npc) {
    const s = npc.slot;
    if (!s.sofaSharedGap || s.sofaExitOrder === 0) return false;
    for (const p of exitingNpcs) {
      if (p === npc || p.tableNum !== npc.tableNum || !p.slot.isSofa) continue;
      if (p.slot.sofaExitOrder < s.sofaExitOrder) {
        if (p.state === 'EXIT_DELAY' || p.state === 'SOFA_WAIT_EXIT' || p.state === 'SOFA_STAND_UP' || p.state === 'SOFA_SLIDE_OUT') {
          return true;
        }
      }
    }
    return false;
  }

  function isTightRowBusyForEnter(npc) {
    const s = npc.slot;
    if (!s.isTightRear || s.tightOrderEnter === 0) return false;
    const peers = activeTableGroups.get(npc.tableNum);
    if (!peers) return false;
    for (const p of peers) {
      if (p === npc || p.slot.isSofa || !p.slot.isTightRear) continue;
      if (p.slot.outDir.dot(s.outDir) > 0.9 && p.slot.tightOrderEnter < s.tightOrderEnter) {
        if (p.state !== 'SEATED_IDLE' && p.state !== 'SCOOT_CHAIR_IN') {
          return true;
        }
      }
    }
    return false;
  }

  function isTightRowBusyForExit(npc) {
    const s = npc.slot;
    if (!s.isTightRear || s.tightOrderExit === 0) return false;
    for (const p of exitingNpcs) {
      if (p === npc || p.tableNum !== npc.tableNum || p.slot.isSofa || !p.slot.isTightRear) continue;
      if (p.slot.outDir.dot(s.outDir) > 0.9 && p.slot.tightOrderExit < s.tightOrderExit) {
        if (p.state !== 'WALK_OUT') {
          return true;
        }
      }
    }
    return false;
  }

  function isBayGateBusyForEnter(npc) {
    const s = npc.slot;
    if (!s.bayGateKey || s.bayOrderEnter === 0) return false;
    const peers = activeTableGroups.get(npc.tableNum);
    if (!peers) return false;
    for (const p of peers) {
      if (p === npc || p.slot.isSofa || p.slot.bayGateKey !== s.bayGateKey) continue;
      if (p.slot.bayOrderEnter < s.bayOrderEnter) {
        // Wait in open carpet aisle until inner bay guest has passed through the 29cm pillar gap!
        if (p.state === 'WALK_IN' || p.state === 'CHAIR_WAIT_TURN') {
          return true;
        }
      }
    }
    return false;
  }

  function isBayGateBusyForExit(npc) {
    const s = npc.slot;
    if (!s.bayGateKey || s.bayOrderExit === 0) return false;
    for (const p of exitingNpcs) {
      if (p === npc || p.tableNum !== npc.tableNum || p.slot.isSofa || p.slot.bayGateKey !== s.bayGateKey) continue;
      if (p.slot.bayOrderExit < s.bayOrderExit) {
        // Wait until pillar-side chair guest has pushed chair back to 0.0m and walked out!
        if (p.state !== 'WALK_OUT') {
          return true;
        }
      }
    }
    return false;
  }

  // Gather all live NPCs once per frame for O(N^2) (N <= ~60) personal-space separation & right-hand passing
  const frameAllNpcs = [];
  let npcFrameTick = 0;

  function stepAlongWaypointsWithAvoidance(npc, dt, speed, goalPoint, isExiting) {
    const pos = npc.root.position;
    const wp = npc.waypoints[npc.waypointIdx];
    if (!wp) return true; // arrived!

    const dx = wp.x - pos.x;
    const dz = wp.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const arrivalRad = npc.waypointIdx === npc.waypoints.length - 1 ? 0.16 : 0.24;

    if (dist <= arrivalRad) {
      npc.waypointIdx++;
      npc.stuckTimer = 0;
      npc.totalStuckCount = 0;
      npc.lastCheckPos.copy(pos);
      if (npc.waypointIdx >= npc.waypoints.length) {
        return true;
      }
      return false;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;
    // Right-hand perpendicular vector for courteous European aisle passing
    const rightX = -dirZ;
    const rightZ = dirX;

    // Detect narrow 1-cell architectural squeezes (e.g., 28-29cm pillar-to-chair gap in Blocks 1-4!)
    npc.squeezeBypassTimer = Math.max(0, (npc.squeezeBypassTimer || 0) - dt);
    const curClr = interiorNav.getClearanceAt(pos.x, pos.z);
    const lookClr = interiorNav.getClearanceAt(pos.x + dirX * 0.24, pos.z + dirZ * 0.24);
    const inNarrowGap = curClr <= 1 || lookClr <= 1 || npc.squeezeBypassTimer > 0;

    // Smoothly tuck arms (Sidestep_Slip) while squeezing through tight pillar gaps, resume Walk_Cycle in open aisles!
    if (inNarrowGap && !npc.inSqueezeAnim) {
      npc.inSqueezeAnim = true;
      playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.08);
    } else if (!inNarrowGap && npc.inSqueezeAnim) {
      npc.inSqueezeAnim = false;
      playClip(npc, `Walk_Cycle_${npc.arch}`, THREE.LoopRepeat, 0.18, isExiting ? 1.12 : 1.06);
    }

    let steerX = dirX;
    let steerZ = dirZ;
    let speedMul = inNarrowGap ? 0.78 : 1.0;

    // 1. Live NPC-to-NPC personal space & head-on right-hand passing
    //    Inside a 1-cell pillar gap, avoid lateral shoving into the pillar — slow down politely single-file!
    const myRad = npc.isChild ? 0.22 : 0.28;
    const lateralScale = inNarrowGap ? 0.18 : 1.0;
    for (let i = 0; i < frameAllNpcs.length; i++) {
      const other = frameAllNpcs[i];
      if (other === npc) continue;
      if (other.state === 'SEATED_IDLE') continue;
      const op = other.root.position;
      const rx = pos.x - op.x;
      const rz = pos.z - op.z;
      const d2 = rx * rx + rz * rz;
      const oRad = other.isChild ? 0.22 : 0.28;
      const minSep = myRad + oRad + (inNarrowGap ? 0.02 : 0.08);
      const senseDist = minSep * (inNarrowGap ? 1.35 : 1.65);
      if (d2 >= senseDist * senseDist || d2 < 1e-6) continue;

      const d = Math.sqrt(d2);
      const nx = rx / d;
      const nz = rz / d;

      const aheadDot = (-rx * dirX + -rz * dirZ) / d;
      if (aheadDot > 0.25) {
        const urgency = (senseDist - d) / senseDist;
        steerX += rightX * urgency * 1.15 * lateralScale;
        steerZ += rightZ * urgency * 1.15 * lateralScale;
        if (d < minSep * 1.15) {
          speedMul = Math.min(speedMul, inNarrowGap ? 0.42 : 0.58);
        }
      }
      if (d < minSep && npc.squeezeBypassTimer <= 0) {
        const push = ((minSep - d) / minSep) * (inNarrowGap ? 0.55 : 1.85);
        steerX += nx * push;
        steerZ += nz * push;
      }
    }

    const sLen = Math.hypot(steerX, steerZ);
    if (sLen > 1e-4) {
      steerX /= sLen;
      steerZ /= sLen;
    }

    const step = Math.min(dist, speed * speedMul * dt);
    pos.x += steerX * step;
    pos.z += steerZ * step;

    // 2. Hard anti-penetration clamp against EVERY static obstacle & live chair!
    //    In narrow 28-29cm pillar-to-chair gaps, body turns sideways (21cm chest-back depth) ->
    //    use slim squeeze radii (static=0.125m, chair=0.095m => 22cm < 28cm) so NPCs glide cleanly through!
    const nearOwnApproach =
      !isExiting &&
      goalPoint &&
      Math.hypot(goalPoint.x - pos.x, goalPoint.z - pos.z) < 0.45;
    const ownChair = nearOwnApproach && npc.slot ? npc.slot.chairName : null;
    const baseStaticRad = npc.isChild ? 0.13 : 0.165;
    const staticRad = inNarrowGap ? (npc.isChild ? 0.105 : 0.122) : baseStaticRad;
    const chairRad =
      npc.squeezeBypassTimer > 0
        ? 0.065
        : inNarrowGap
        ? npc.isChild
          ? 0.08
          : 0.092
        : npc.isChild
        ? 0.125
        : 0.155;
    interiorNav.projectOutOfObstacles(pos, staticRad, ownChair, chairRad);

    // 3. Smooth visual facing rotation: angle torso ~58 deg sideways in narrow gaps for slim profile!
    const moveYaw = Math.atan2(steerX, steerZ);
    const targetYaw = inNarrowGap ? moveYaw + 0.92 : moveYaw;
    rotateYawToward(npc, targetYaw, dt, 10.5);

    // 4. Anti-stuck replan & slim-squeeze rescue watchdog (guarantees ZERO permanently stuck NPCs!)
    npc.replanCooldown = Math.max(0, npc.replanCooldown - dt);
    npc.stuckTimer += dt;
    if (npc.stuckTimer >= 0.65) {
      const moved = Math.hypot(pos.x - npc.lastCheckPos.x, pos.z - npc.lastCheckPos.z);
      npc.lastCheckPos.copy(pos);
      npc.stuckTimer = 0;
      if (moved < 0.08 && goalPoint) {
        npc.totalStuckCount = (npc.totalStuckCount || 0) + 1;
        if (Math.hypot(goalPoint.x - pos.x, goalPoint.z - pos.z) < 0.48) {
          return true;
        }
        // Trigger slim sideways squeeze bypass if congested in a narrow bay gap
        if (npc.totalStuckCount >= 2) {
          npc.squeezeBypassTimer = 1.6;
        }
        if (npc.replanCooldown <= 0) {
          npc.waypoints = interiorNav.findPath(pos.x, pos.z, goalPoint.x, goalPoint.z, {
            ignoreChairName: npc.slot ? npc.slot.chairName : null,
          });
          npc.waypointIdx = 0;
          npc.replanCooldown = 0.95;
        }
      } else {
        npc.totalStuckCount = 0;
      }
    }

    return false;
  }

  function stepAlongMicroSteps(npc, dt, speed, customYaw = null) {
    const pos = npc.root.position;
    const target = npc.microSteps[npc.microIdx];
    if (!target) return true;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const step = speed * dt;
    if (dist <= step + 0.015) {
      pos.copy(target);
      npc.microIdx++;
      return npc.microIdx >= npc.microSteps.length;
    }
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    const yaw = customYaw !== null ? customYaw : Math.atan2(dx, dz);
    rotateYawToward(npc, yaw, dt, 11.0);
    return false;
  }

  function updateSingleNpc(npc, dt) {
    // Adaptive skeletal update rate: 60Hz for all active/walking/close-up NPCs, 30Hz for distant SEATED_IDLE!
    if (npc.state === 'SEATED_IDLE') {
      const dxC = npc.root.position.x - activeCamera.position.x;
      const dzC = npc.root.position.z - activeCamera.position.z;
      const isFar = dxC * dxC + dzC * dzC > 72.25; // > 8.5m from camera
      if (isFar) {
        npc.idleDtAcc += dt;
        if ((npcFrameTick & 1) === npc.idleFrameParity) {
          npc.mixer.update(npc.idleDtAcc);
          npc.idleDtAcc = 0;
        }
      } else {
        npc.mixer.update(dt + npc.idleDtAcc);
        npc.idleDtAcc = 0;
      }
    } else {
      npc.mixer.update(dt + (npc.idleDtAcc || 0));
      npc.idleDtAcc = 0;
    }
    const slot = npc.slot;
    const cg = npc.chairGeom;

    // =========================================================================
    // 1. WALK_IN (A* obstacle-free walk to chair pull position or sofa aisle gap)
    // =========================================================================
    if (npc.state === 'WALK_IN') {
      const walkGoal = slot.isSofa
        ? slot.sofaAislePos
        : slot.isTightRear
        ? slot.tightRowAislePos
        : cg.pullStartPos;
      const arrived = stepAlongWaypointsWithAvoidance(npc, dt, npc.walkSpeed, walkGoal, false);
      if (arrived) {
        if (slot.isSofa) {
          npc.state = 'SOFA_WAIT_ENTER';
          npc.stateTimer = 0;
          npc.waitTimer = 0;
          playClip(npc, `Stand_Idle_${npc.arch}`, THREE.LoopRepeat, 0.2, 1.0);
        } else {
          npc.state = 'CHAIR_WAIT_TURN';
          npc.stateTimer = 0;
          npc.waitTimer = 0;
          playClip(npc, `Stand_Idle_${npc.arch}`, THREE.LoopRepeat, 0.2, 1.0);
        }
      }
      return;
    }

    // =========================================================================
    // 2A. SOFA ENTRY FLOW: SOFA_WAIT_ENTER -> SOFA_SLIDE_IN -> SOFA_TURN_SIT
    // =========================================================================
    if (npc.state === 'SOFA_WAIT_ENTER') {
      npc.waitTimer += dt;
      rotateYawToward(npc, slot.sofaGapSlipYaw, dt, 7.0);
      if (!isSofaGapBusyForEnter(npc) || npc.waitTimer > 4.5) {
        npc.microSteps = [
          slot.sofaGapOuterPos.clone(),
          slot.sofaGapMidPos.clone(),
          slot.sofaStandPos.clone(),
        ];
        npc.microIdx = 0;
        npc.state = 'SOFA_SLIDE_IN';
        npc.stateTimer = 0;
        playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.18, 1.05);
      }
      return;
    }

    if (npc.state === 'SOFA_SLIDE_IN') {
      // Steps 0..1 (through side gap between tables): face tangent (slim chest-back depth clears narrow gap!)
      // Step 2 (along sofa bench to seat spot): face table / back to sofa cushion (already aligned to sit!)
      const slipYaw = npc.microIdx < 2 ? slot.sofaGapSlipYaw : slot.sofaBenchSlipYaw;
      const done = stepAlongMicroSteps(npc, dt, 0.90, slipYaw);
      if (done) {
        npc.startPos.copy(npc.root.position);
        npc.state = 'SOFA_TURN_SIT';
        npc.stateTimer = 0;
        const rate = npc.isChild ? 0.95 : 1.05;
        const dur = playClip(npc, `Sit_Down_${npc.arch}`, THREE.LoopOnce, 0.18, rate) || 1.33;
        npc.stateDuration = dur / rate;
      }
      return;
    }

    if (npc.state === 'SOFA_TURN_SIT') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      rotateYawToward(npc, slot.faceYaw, dt, 10.5);
      // Lower smoothly back onto sofa cushion without clipping tabletop
      const t = smoothstep(Math.max(0, (u - 0.10) / 0.78));
      npc.root.position.lerpVectors(npc.startPos, slot.seatPos, t);
      if (u >= 1.0) {
        npc.root.position.copy(slot.seatPos);
        npc.root.rotation.set(0, slot.faceYaw, 0);
        npc.state = 'SEATED_IDLE';
        npc.stateTimer = 0;
        playClip(
          npc,
          `Idle_${npc.idleVariant}_${npc.arch}`,
          THREE.LoopRepeat,
          0.35,
          0.9 + Math.random() * 0.22,
          Math.random() * 2.5
        );
      }
      return;
    }

    // =========================================================================
    // 2B. CHAIR ENTRY FLOW:
    //     CHAIR_WAIT_TURN -> [TIGHT_SLIP_IN] -> PULL_CHAIR_OUT (wait until 100% out!)
    //     -> STEP_INTO_SEAT (around open side!) -> LOWER_TO_SEAT -> SCOOT_CHAIR_IN
    // =========================================================================
    if (npc.state === 'CHAIR_WAIT_TURN') {
      npc.waitTimer += dt;
      rotateYawToward(npc, slot.pullFaceYaw, dt, 8.0);
      const chairOccupied = slot.ownerNpc && slot.ownerNpc !== npc;
      const tightBlocked = isTightRowBusyForEnter(npc) || isBayGateBusyForEnter(npc);
      if ((!chairOccupied && !tightBlocked) || npc.waitTimer > 5.0) {
        slot.ownerNpc = npc;
        if (slot.isTightRear) {
          npc.microSteps = [cg.pullStartPos.clone()];
          npc.microIdx = 0;
          npc.state = 'TIGHT_SLIP_IN';
          npc.stateTimer = 0;
          playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.02);
        } else {
          npc.startPos.copy(npc.root.position);
          npc.state = 'PULL_CHAIR_OUT';
          npc.stateTimer = 0;
          const dur = playClip(npc, `Chair_Pull_${npc.arch}`, THREE.LoopOnce, 0.16, 1.0) || 1.25;
          npc.stateDuration = dur;
        }
      }
      return;
    }

    if (npc.state === 'TIGHT_SLIP_IN') {
      const done = stepAlongMicroSteps(npc, dt, 0.90, slot.faceYaw);
      if (done) {
        npc.startPos.copy(npc.root.position);
        npc.state = 'PULL_CHAIR_OUT';
        npc.stateTimer = 0;
        const dur = playClip(npc, `Chair_Pull_${npc.arch}`, THREE.LoopOnce, 0.16, 1.0) || 1.25;
        npc.stateDuration = dur;
      }
      return;
    }

    if (npc.state === 'PULL_CHAIR_OUT') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      rotateYawToward(npc, slot.pullFaceYaw, dt, 10.5);

      // Phase 1 (u 0..0.24): reach hands onto backrest
      // Phase 2 (u 0.24..0.78): pull chair ALL the way out while stepping smoothly back with it
      // Phase 3 (u 0.78..1.00): chair is 100% FULLY OUT & STATIONARY; release hands before stepping in!
      let pullFrac = 0;
      if (u < 0.24) {
        pullFrac = 0;
      } else if (u < 0.78) {
        pullFrac = smoothstep((u - 0.24) / 0.54);
      } else {
        pullFrac = 1.0;
      }
      setChairPullOffset(slot, cg.pullDist * pullFrac);
      npc.root.position.lerpVectors(npc.startPos, cg.pullEndPos, pullFrac);

      if (u >= 1.0) {
        // Chair is guaranteed 100% pulled out BEFORE NPC begins walking around the open side!
        setChairPullOffset(slot, cg.pullDist);
        npc.microSteps = [cg.sideCornerPos.clone(), cg.standInGapPos.clone()];
        npc.microIdx = 0;
        npc.state = 'STEP_INTO_SEAT';
        npc.stateTimer = 0;
        playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.14, 1.12);
      }
      return;
    }

    if (npc.state === 'STEP_INTO_SEAT') {
      // Chair stays stationary at cg.pullDist while NPC steps cleanly around the open side into the gap!
      const isFinalLeg = npc.microIdx === npc.microSteps.length - 1;
      const done = stepAlongMicroSteps(npc, dt, 1.02, isFinalLeg ? null : null);
      if (done) {
        npc.startPos.copy(npc.root.position);
        npc.state = 'TURN_BEFORE_SIT';
        npc.stateTimer = 0;
      }
      return;
    }

    if (npc.state === 'TURN_BEFORE_SIT') {
      // Smoothly pivot to face table (back cleanly to pulled-out chair cushion) before lowering hips
      npc.stateTimer += dt;
      const remYaw = rotateYawToward(npc, slot.faceYaw, dt, 13.0);
      if (remYaw < 0.14 || npc.stateTimer > 0.30) {
        npc.root.rotation.set(0, slot.faceYaw, 0);
        npc.startPos.copy(npc.root.position);
        npc.state = 'LOWER_TO_SEAT';
        npc.stateTimer = 0;
        const rate = npc.isChild ? 0.96 : 1.08;
        const dur = playClip(npc, `Sit_Down_${npc.arch}`, THREE.LoopOnce, 0.16, rate) || 1.33;
        npc.stateDuration = dur / rate;
      }
      return;
    }

    if (npc.state === 'LOWER_TO_SEAT') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      rotateYawToward(npc, slot.faceYaw, dt, 10.0);
      // Hips lower smoothly back from standInGapPos onto pulled-out chair cushion (knees clear of table!)
      const t = smoothstep(Math.max(0, (u - 0.10) / 0.78));
      npc.root.position.lerpVectors(npc.startPos, cg.seatedPulledPos, t);

      if (u >= 1.0) {
        npc.root.position.copy(cg.seatedPulledPos);
        npc.startPos.copy(cg.seatedPulledPos);
        npc.state = 'SCOOT_CHAIR_IN';
        npc.stateTimer = 0;
        const dur = playClip(npc, `Chair_Scoot_In_${npc.arch}`, THREE.LoopOnce, 0.14, 1.05) || 0.92;
        npc.stateDuration = dur / 1.05;
      }
      return;
    }

    if (npc.state === 'SCOOT_CHAIR_IN') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      // Slide chair + seated NPC forward TOGETHER into comfortable dining position under tabletop!
      const t = u < 0.12 ? 0 : u > 0.88 ? 1 : smoothstep((u - 0.12) / 0.76);
      const curPull = cg.pullDist + (slot.seatedChairOffset - cg.pullDist) * t;
      setChairPullOffset(slot, curPull);
      npc.root.position.lerpVectors(npc.startPos, slot.seatedDiningPos, t);

      if (u >= 1.0) {
        setChairPullOffset(slot, slot.seatedChairOffset);
        npc.root.position.copy(slot.seatedDiningPos);
        npc.root.rotation.set(0, slot.faceYaw, 0);
        npc.state = 'SEATED_IDLE';
        npc.stateTimer = 0;
        playClip(
          npc,
          `Idle_${npc.idleVariant}_${npc.arch}`,
          THREE.LoopRepeat,
          0.35,
          0.9 + Math.random() * 0.22,
          Math.random() * 2.5
        );
      }
      return;
    }

    // =========================================================================
    // 3. SEATED_IDLE (Natural dining conversation + playful kid leg swings)
    // =========================================================================
    if (npc.state === 'SEATED_IDLE') {
      npc.stateTimer += dt;
      if (npc.stateTimer >= npc.idleSwitchTimer) {
        npc.stateTimer = 0;
        npc.idleSwitchTimer = 5.0 + Math.random() * 4.5;
        npc.idleVariant = npc.idleVariant === 'A' ? 'B' : 'A';
        playClip(
          npc,
          `Idle_${npc.idleVariant}_${npc.arch}`,
          THREE.LoopRepeat,
          0.65,
          0.9 + Math.random() * 0.22
        );
      }
      return;
    }

    // =========================================================================
    // 4. REALISTIC EXIT CHOREOGRAPHY:
    //    Chair: EXIT_DELAY -> SCOOT_CHAIR_OUT (legs clear table FIRST!)
    //           -> STAND_UP_CLEAR (zero leg-table clipping!)
    //           -> STEP_OUT_SIDE (NPC exits to side FIRST while chair stays out!)
    //           -> PUSH_CHAIR_IN (push chair cleanly back under table!) -> WALK_OUT
    //    Sofa:  EXIT_DELAY -> SOFA_WAIT_EXIT -> SOFA_STAND_UP -> SOFA_SLIDE_OUT -> WALK_OUT
    // =========================================================================
    if (npc.state === 'EXIT_DELAY') {
      npc.stateTimer += dt;
      npc.waitTimer += dt;
      if (npc.stateTimer < npc.exitStagger) return;

      if (slot.isSofa) {
        if (isSofaGapBusyForExit(npc) && npc.waitTimer < 4.5) return;
        npc.startPos.copy(npc.root.position);
        npc.state = 'SOFA_STAND_UP';
        npc.stateTimer = 0;
        const rate = npc.isChild ? 0.96 : 1.08;
        const dur = playClip(npc, `Stand_Up_${npc.arch}`, THREE.LoopOnce, 0.16, rate) || 1.25;
        npc.stateDuration = dur / rate;
      } else {
        if ((isTightRowBusyForExit(npc) || isBayGateBusyForExit(npc)) && npc.waitTimer < 5.5) return;
        npc.startPos.copy(npc.root.position);
        npc.startPull = slot.currentPull || slot.seatedChairOffset;
        npc.state = 'SCOOT_CHAIR_OUT';
        npc.stateTimer = 0;
        const dur = playClip(npc, `Chair_Scoot_Out_${npc.arch}`, THREE.LoopOnce, 0.16, 1.06) || 0.92;
        npc.stateDuration = dur / 1.06;
      }
      return;
    }

    if (npc.state === 'SCOOT_CHAIR_OUT') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      // Push chair + seated NPC BACKWARD TOGETHER FIRST so legs & knees exit completely from under table!
      const t = u < 0.10 ? 0 : u > 0.88 ? 1 : smoothstep((u - 0.10) / 0.78);
      const curPull = npc.startPull + (cg.pullDist - npc.startPull) * t;
      setChairPullOffset(slot, curPull);
      npc.root.position.lerpVectors(npc.startPos, cg.seatedPulledPos, t);

      if (u >= 1.0) {
        setChairPullOffset(slot, cg.pullDist);
        npc.root.position.copy(cg.seatedPulledPos);
        npc.startPos.copy(cg.seatedPulledPos);
        npc.state = 'STAND_UP_CLEAR';
        npc.stateTimer = 0;
        const rate = npc.isChild ? 0.96 : 1.08;
        const dur = playClip(npc, `Stand_Up_${npc.arch}`, THREE.LoopOnce, 0.14, rate) || 1.25;
        npc.stateDuration = dur / rate;
      }
      return;
    }

    if (npc.state === 'STAND_UP_CLEAR') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      // Chair STAYS PULLED OUT; hips rise straight up onto planted feet cleanly outside tabletop edge!
      const t = smoothstep(Math.max(0, (u - 0.14) / 0.72));
      npc.root.position.lerpVectors(npc.startPos, cg.standInGapPos, t);

      if (u >= 1.0) {
        npc.root.position.copy(cg.standInGapPos);
        // Step OUT to the open side FIRST while chair remains pulled out!
        beginChairSideExit(npc);
      }
      return;
    }

    if (npc.state === 'STEP_OUT_SIDE') {
      // Chair remains pulled out until NPC finishes stepping out to the side & around backrest!
      const done = stepAlongMicroSteps(npc, dt, 1.04, null);
      if (done) {
        npc.startPos.copy(npc.root.position);
        npc.startPull = slot.currentPull || cg.pullDist;
        npc.state = 'TURN_BEFORE_PUSH';
        npc.stateTimer = 0;
      }
      return;
    }

    if (npc.state === 'TURN_BEFORE_PUSH') {
      npc.stateTimer += dt;
      const remYaw = rotateYawToward(npc, slot.pullFaceYaw, dt, 13.0);
      if (remYaw < 0.16 || npc.stateTimer > 0.28) {
        npc.root.rotation.set(0, slot.pullFaceYaw, 0);
        npc.startPos.copy(npc.root.position);
        npc.startPull = slot.currentPull || cg.pullDist;
        npc.state = 'PUSH_CHAIR_IN';
        npc.stateTimer = 0;
        const dur = playClip(npc, `Chair_Push_${npc.arch}`, THREE.LoopOnce, 0.16, 1.05) || 1.17;
        npc.stateDuration = dur / 1.05;
      }
      return;
    }

    if (npc.state === 'PUSH_CHAIR_IN') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      rotateYawToward(npc, slot.pullFaceYaw, dt, 10.0);

      // Phase 1 (0..0.24): hands place on pulled-out backrest
      // Phase 2 (0.24..0.78): push chair cleanly back to exact restPos (0.0m) while stepping forward slightly
      // Phase 3 (0.78..1.00): release hands cleanly
      let pushFrac = 0;
      if (u < 0.24) {
        pushFrac = 0;
      } else if (u < 0.78) {
        pushFrac = smoothstep((u - 0.24) / 0.54);
      } else {
        pushFrac = 1.0;
      }
      setChairPullOffset(slot, npc.startPull * (1.0 - pushFrac));
      npc.root.position.lerpVectors(npc.startPos, cg.pullStartPos, pushFrac);

      if (u >= 1.0) {
        setChairPullOffset(slot, 0.0);
        if (slot.ownerNpc === npc) slot.ownerNpc = null;
        if (slot.isTightRear) {
          npc.microSteps = [slot.tightRowAislePos.clone()];
          npc.microIdx = 0;
          npc.state = 'TIGHT_SLIP_OUT';
          npc.stateTimer = 0;
          playClip(npc, `Sidestep_Slip_${npc.arch}`, THREE.LoopRepeat, 0.16, 1.05);
        } else {
          startWalkOutPath(npc);
        }
      }
      return;
    }

    if (npc.state === 'TIGHT_SLIP_OUT') {
      const done = stepAlongMicroSteps(npc, dt, 0.95, slot.faceYaw);
      if (done) {
        startWalkOutPath(npc);
      }
      return;
    }

    if (npc.state === 'SOFA_STAND_UP') {
      npc.stateTimer += dt;
      const u = Math.min(1.0, npc.stateTimer / Math.max(0.1, npc.stateDuration));
      // Stand cleanly in banquette legroom lane while angling slightly toward exit gap (zero knee/table clip!)
      const t = smoothstep(Math.max(0, (u - 0.12) / 0.76));
      npc.root.position.lerpVectors(npc.startPos, slot.sofaStandPos, t);
      if (u >= 1.0) {
        npc.root.position.copy(slot.sofaStandPos);
        beginSofaSlideOut(npc);
      }
      return;
    }

    if (npc.state === 'SOFA_SLIDE_OUT') {
      // Step 0 (sliding along sofa front to gap): face table / back to sofa cushion
      // Steps 1..2 (slipping out through side gap between tables): face tangent (slim profile!)
      const slipYaw = npc.microIdx === 0 ? slot.sofaBenchSlipYaw : slot.sofaGapSlipYaw;
      const done = stepAlongMicroSteps(npc, dt, 0.92, slipYaw);
      if (done) {
        startWalkOutPath(npc);
      }
      return;
    }

    // =========================================================================
    // 5. WALK_OUT (A* obstacle-free exit along corridor, avoiding ALL 3D objects)
    // =========================================================================
    if (npc.state === 'WALK_OUT') {
      const exitGoal = npc.waypoints[npc.waypoints.length - 1];
      const arrived = stepAlongWaypointsWithAvoidance(npc, dt, npc.walkSpeed * 1.10, exitGoal, true);
      const pos = npc.root.position;

      // Smooth fade-out ONLY as NPC walks through the Forward entrance corridor (x < -0.35m)
      if (pos.x < -0.35) {
        ensureFadeMaterials(npc);
        const alpha = Math.max(0.0, Math.min(1.0, (pos.x - -2.18) / 1.83));
        for (const m of npc.fadingMaterials) {
          m.opacity = alpha;
        }
      }

      if (arrived || pos.x <= -2.20) {
        disposeNpc(npc);
        exitingNpcs.delete(npc);
      }
    }
  }

  function update(dt) {
    if (!npcsLoaded || currentStage !== 'interior') return;
    npcFrameTick++;
    frameAllNpcs.length = 0;
    for (const [, agents] of activeTableGroups) {
      for (let i = 0; i < agents.length; i++) frameAllNpcs.push(agents[i]);
    }
    for (const npc of exitingNpcs) {
      frameAllNpcs.push(npc);
    }

    for (const [, agents] of activeTableGroups) {
      for (let i = 0; i < agents.length; i++) {
        updateSingleNpc(agents[i], dt);
      }
    }
    for (const npc of Array.from(exitingNpcs)) {
      updateSingleNpc(npc, dt);
    }
  }

  return {
    spawnForTable,
    dismissTable,
    syncWithSelectedTables,
    update,
  };
})();

// ============================================================================
// 5. STATE MANAGEMENT: 3-STAGE HIERARCHY & 3-ROLE ACCESS (AGENCY / DRS / GENOVA)
// ============================================================================
let currentStage = 'gate';
let currentCamMode = 'bird';
let top2dFlipped = false;
let showTableNumbers = true;
let activeBlockFilter = 'all';

let currentRole = 'agency'; // 'agency' | 'drs' | 'genova'
let activeStaffTab = 'queue'; // 'queue' | 'workspace'
let activeRequestId = DEFAULT_GROUP_REQUESTS[0].id;
let activeSession = DRS_CODEC.decodeToken('A98XKJ90');
let selectedTables = new Set(DEFAULT_GROUP_REQUESTS[0].assignedTables);
let lockedTables = new Set(TABLE_IDS.filter((id) => !selectedTables.has(id)));
let hoveredTableNum = null;

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getActiveRequest() {
  if (activeRequestId) {
    const found = DRS_STORE.getById(activeRequestId);
    if (found) return found;
  }
  if (currentRole === 'agency' && activeSession) {
    // Stateless V2/V1 token not yet in local store — synthesize a live record when Agency acts!
    return {
      id: `TOK-${activeSession.code.slice(0, 8)}`,
      code: activeSession.code,
      groupName: activeSession.groupName,
      cruiseDate: 'Current Sailing',
      seating: activeSession.seating || 'L',
      roomCode: 'T',
      targetPax: activeSession.targetPax || 44,
      genovaNotes: 'Loaded via cryptographic Shipboard DRS access token.',
      status: activeSession.status || 'proposed',
      assignedTables: [...(activeSession.assignedTables || [])],
      occupiedTables: [],
      relayoutRequest: null,
      approvalMode: null,
      ttgTabAssignments: [],
      outlookRef: `COS-ARL-${activeSession.code.replace(/[^A-Z0-9]/g, '').slice(-4)}`,
      updatedAt: new Date().toISOString(),
    };
  }
  return DRS_STORE.getAll()[0] || DEFAULT_GROUP_REQUESTS[0];
}

let camAnim = null;
let currentViewOffsetX = 0;
let targetViewOffsetX = 0;

function updateCameraViewOffset() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight - 57);
  targetViewOffsetX = currentStage === 'gate' && w > 960 ? Math.round(Math.min(200, w * 0.145)) : 0;

  if (Math.abs(currentViewOffsetX) > 0.5) {
    perspCamera.setViewOffset(w, h, -currentViewOffsetX, 0, w, h);
  } else {
    perspCamera.clearViewOffset();
  }
}

function runStageViewTransition(domMutator, focusElementId = null) {
  const finishFocus = () => {
    if (focusElementId) {
      document.getElementById(focusElementId)?.focus({ preventScroll: true });
    }
  };
  if (!document.startViewTransition) {
    domMutator();
    finishFocus();
    return;
  }
  const transition = document.startViewTransition(() => {
    domMutator();
  });
  transition.finished.finally(finishFocus);
}

function animateCameraTo(targetPos, targetLookAt, durationMs = 800, onDone = null) {
  const startPos = activeCamera.position.clone();
  const startLook = controls.target.clone();
  const startTime = performance.now();

  camAnim = {
    update(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      activeCamera.position.lerpVectors(startPos, targetPos, ease);
      controls.target.lerpVectors(startLook, targetLookAt, ease);
      css2dDirty = true;
      if (t >= 1) {
        camAnim = null;
        if (onDone) onDone();
      }
    },
  };
}

// STAGE 0: INITIAL ACCESS GATE
function setGateStage(instant = false) {
  currentStage = 'gate';
  activeCamera = perspCamera;
  perspCamera.fov = 42;
  perspCamera.up.set(0, 1, 0);
  perspCamera.updateProjectionMatrix();

  controls.object = perspCamera;
  controls.enabled = true;
  controls.enableRotate = true;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.468;

  scene.environment = shipEnvMap;
  renderer.toneMappingExposure = 1.00;
  sunLight.position.set(42, 34, 40);
  sunLight.intensity = 3.25;
  sunLight.castShadow = true;
  shipRimLight.visible = true;
  ambientLight.intensity = 0.26;
  hemiLight.color.setHex(0xd4eeff);
  hemiLight.groundColor.setHex(0x164a66);
  hemiLight.intensity = 0.74;

  shipStageGroup.visible = true;
  restaurantGroup.visible = false;
  interiorLightGroup.visible = false;

  if (shipEmbeddedArlecchinoNode) {
    shipEmbeddedArlecchinoNode.visible = false;
  }

  shipLayerTargetY.L1 = 0;
  shipLayerTargetY.L2 = 0;
  shipLayerTargetY.L3 = 0;
  shipLayerTargetY.L4 = 0;
  Object.values(deckCutawayLabels).forEach((lbl) => setDeckLabelVis(lbl, false));

  updateTableMarkersVisibility();
  requestShadowUpdate();

  const applyDOM = () => {
    document.getElementById('gate-access-ui').classList.add('is-active');
    document.getElementById('hero-ship-ui').classList.remove('is-active');
    document.getElementById('interior-ui').classList.remove('is-active');

    document.getElementById('ship-toolbar').hidden = true;
    document.getElementById('interior-toolbar').hidden = true;
    document.getElementById('active-session-bar').hidden = true;
    document.getElementById('stage-subtitle').textContent = 'GROUP DINING RESERVATION SYSTEM';
  };

  if (instant) {
    applyDOM();
    currentViewOffsetX = window.innerWidth > 960 ? Math.round(Math.min(200, window.innerWidth * 0.145)) : 0;
    updateCameraViewOffset();
    perspCamera.position.set(42, 16.5, 58);
    controls.target.set(-2.0, 5.2, 0);
    controls.update();
  } else {
    runStageViewTransition(applyDOM, 'gate-heading');
    animateCameraTo(new THREE.Vector3(42, 16.5, 58), new THREE.Vector3(-2.0, 5.2, 0), 800);
  }
}

// STAGE 1: SHIP CUTAWAY DASHBOARD
function setHeroShipCamera(instant = false) {
  currentStage = 'ship';
  activeCamera = perspCamera;
  perspCamera.fov = 42;
  perspCamera.up.set(0, 1, 0);
  perspCamera.updateProjectionMatrix();

  controls.object = perspCamera;
  controls.enabled = true;
  controls.enableRotate = true;
  controls.enablePan = true;
  controls.maxPolarAngle = Math.PI * 0.468;

  scene.environment = shipEnvMap;
  renderer.toneMappingExposure = 1.00;
  sunLight.position.set(42, 34, 40);
  sunLight.intensity = 3.25;
  sunLight.castShadow = true;
  shipRimLight.visible = true;
  ambientLight.intensity = 0.26;
  hemiLight.color.setHex(0xd4eeff);
  hemiLight.groundColor.setHex(0x164a66);
  hemiLight.intensity = 0.74;

  shipStageGroup.visible = true;
  restaurantGroup.visible = false;
  interiorLightGroup.visible = false;
  updateTableMarkersVisibility();
  requestShadowUpdate();

  const applyDOM = () => {
    document.getElementById('gate-access-ui').classList.remove('is-active');
    document.getElementById('hero-ship-ui').classList.add('is-active');
    document.getElementById('interior-ui').classList.remove('is-active');

    document.getElementById('ship-toolbar').hidden = false;
    document.getElementById('interior-toolbar').hidden = true;
    document.getElementById('active-session-bar').hidden = false;
  };

  if (instant) {
    applyDOM();
  } else {
    runStageViewTransition(applyDOM, 'ship-card-title');
  }

  setShipCutawayLayer('full', !instant);
  if (instant) {
    perspCamera.position.set(36, 16.5, 48);
    controls.target.set(0, 5.2, 0);
    controls.update();
  }
}

setGateStage(true);

function enterInterior2Blocks() {
  if (currentStage !== 'ship') return;
  if (!interiorGlbLoaded) {
    pendingEnterInterior = true;
    if (loaderTitleEl) loaderTitleEl.textContent = 'Loading Ristorante Arlecchino 3D...';
    loaderOverlay.classList.remove('is-hidden');
    return;
  }

  setShipCutawayLayer('deck6', false);
  Object.values(deckCutawayLabels).forEach((lbl) => setDeckLabelVis(lbl, false));

  animateCameraTo(
    new THREE.Vector3(-0.5, 5.2, 6.8),
    new THREE.Vector3(-1.5, 3.0, 1.5),
    750,
    () => {
      currentStage = 'interior';
      shipStageGroup.visible = false;
      restaurantGroup.visible = true;
      interiorLightGroup.visible = true;

      scene.environment = null;
      renderer.toneMappingExposure = 1.08;
      sunLight.position.set(12.9, 48, -8.73);
      sunLight.intensity = 1.15;
      sunLight.castShadow = false;
      shipRimLight.visible = false;
      ambientLight.intensity = 1.75;
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x3b2314);
      hemiLight.intensity = 1.3;

      runStageViewTransition(() => {
        document.getElementById('gate-access-ui').classList.remove('is-active');
        document.getElementById('hero-ship-ui').classList.remove('is-active');
        document.getElementById('interior-ui').classList.add('is-active');
        document.getElementById('ship-toolbar').hidden = true;
        document.getElementById('interior-toolbar').hidden = false;
        document.getElementById('active-session-bar').hidden = false;
        document.getElementById('stage-subtitle').textContent =
          'DECK 6 ROMA · RISTORANTE ARLECCHINO';
      }, 'interior-sidebar-heading');

      setInteriorCameraMode('bird');
      updateTableMarkersVisibility();
    }
  );
}

function setCeilingVisible(vis, showChandelier = vis) {
  ceilingBatchGroup.visible = vis;
  chandelierBatchGroup.visible = showChandelier;
  for (const m of ceilingMeshes) {
    m.visible = vis;
  }
  for (const m of chandelierMeshes) {
    m.visible = showChandelier;
  }
}

function updateTableMarkersVisibility() {
  const shouldShow = currentStage === 'interior' && showTableNumbers;
  for (const [num, entry] of tableRegistry) {
    if (!entry.labelEl || !entry.labelObj) continue;
    const vis =
      shouldShow &&
      (currentRole === 'agency'
        ? selectedTables.has(num)
        : activeBlockFilter === 'all' || entry.meta.block === activeBlockFilter);
    entry.labelObj.visible = vis;
    entry.labelEl.classList.toggle('is-hidden', !vis);
  }
  css2dDirty = true;
}

// ============================================================================
// 6. THREE INTERIOR CAMERA MODES: BIRD'S-EYE, 2D PLAN, WALK MODE
// ============================================================================
let walkYaw = WALK_SPOTS.crossroads.yaw;
let walkPitch = WALK_SPOTS.crossroads.pitch;
const walkKeys = { forward: false, backward: false, left: false, right: false };
let isDraggingLook = false;
let prevPointer = { x: 0, y: 0 };

function setInteriorCameraMode(mode) {
  currentCamMode = mode;

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    const isAct = btn.dataset.camMode === mode;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', String(isAct));
  });

  const walkHud = document.getElementById('walk-hud');
  walkHud.hidden = mode !== 'walk';

  if (mode === 'bird') {
    setCeilingVisible(false, true);
    activeCamera = perspCamera;
    perspCamera.fov = 42;
    perspCamera.updateProjectionMatrix();

    controls.object = perspCamera;
    controls.enabled = true;
    controls.enableRotate = true;
    controls.enablePan = true;
    controls.maxPolarAngle = Math.PI * 0.47;

    const targetPos = top2dFlipped
      ? new THREE.Vector3(-6.5, 22.0, -8.73)
      : new THREE.Vector3(32.5, 22.0, -8.73);
    const lookTarget = new THREE.Vector3(12.9, 0.55, -8.73);
    animateCameraTo(targetPos, lookTarget, 700);
  } else if (mode === 'top2d') {
    setCeilingVisible(false, false);
    camAnim = null;
    activeCamera = orthoCamera;

    const centerX = 12.9;
    const centerZ = -8.73;
    orthoCamera.position.set(centerX, 26.0, centerZ);
    orthoCamera.up.set(0, 0, top2dFlipped ? -1 : 1);
    orthoCamera.lookAt(centerX, 0.0, centerZ);
    orthoCamera.zoom = 0.72;
    orthoCamera.updateProjectionMatrix();

    controls.object = orthoCamera;
    controls.target.set(centerX, 0.0, centerZ);
    controls.enabled = true;
    controls.enableRotate = false;
    controls.enablePan = true;
    controls.update();
    css2dDirty = true;
  } else if (mode === 'walk') {
    setCeilingVisible(true, true);
    camAnim = null;
    activeCamera = perspCamera;
    perspCamera.fov = 62;
    perspCamera.up.set(0, 1, 0);
    perspCamera.updateProjectionMatrix();

    controls.enabled = false;
    teleportWalkTo('crossroads');
  }
}

function teleportWalkTo(spotKey) {
  const spot = WALK_SPOTS[spotKey] || WALK_SPOTS.crossroads;
  perspCamera.position.copy(spot.pos);
  walkYaw = spot.yaw;
  walkPitch = spot.pitch;
  syncWalkCameraLook();

  document.querySelectorAll('[data-walk-spot]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.walkSpot === spotKey);
  });
}

function syncWalkCameraLook() {
  const dir = new THREE.Vector3(
    -Math.sin(walkYaw) * Math.cos(walkPitch),
    Math.sin(walkPitch),
    -Math.cos(walkYaw) * Math.cos(walkPitch)
  );
  const lookTarget = perspCamera.position.clone().add(dir);
  perspCamera.lookAt(lookTarget);
  css2dDirty = true;
}

// ============================================================================
// 7. ROLE-AWARE 3D WORKSPACE, QUEUE, HOVER PILL & ACCESS SESSION FLOWS
// ============================================================================
const hoverCard = document.getElementById('hover-glass-card');

function buildSidebarTableRowsOnce() {
  const listEl = document.getElementById('sidebar-table-list');
  listEl.innerHTML = '';

  for (const meta of TABLE_CATALOG) {
    const entry = tableRegistry.get(meta.num);
    const row = document.createElement('div');
    row.className = 'table-row-item';
    row.setAttribute('role', 'listitem');
    row.innerHTML = `
      <div class="tri-left">
        <div class="tri-num">${meta.num}</div>
        <div class="tri-meta">
          <strong>Table ${meta.num} · ${meta.pax} Pax</strong>
          <small>${meta.zone}</small>
        </div>
      </div>
      <span class="tri-badge">Open</span>
    `;
    row.addEventListener('mouseenter', () => setHoveredTable(meta.num));
    row.addEventListener('mouseleave', () => setHoveredTable(null));
    row.addEventListener('click', () => handleTableClick(meta.num));
    listEl.appendChild(row);

    if (entry) {
      entry.rowEl = row;
      entry.rowBadgeEl = row.querySelector('.tri-badge');
    }
  }
}

function focusCameraOnTable(tableNum) {
  const entry = tableRegistry.get(tableNum);
  if (!entry || currentCamMode === 'walk') return;
  const cx = entry.center.x;
  const cz = entry.center.z;
  if (currentCamMode === 'bird') {
    animateCameraTo(new THREE.Vector3(cx + 6.5, 9.5, cz + 6.5), new THREE.Vector3(cx, 0.7, cz), 550);
  }
}

function handleTableClick(tableNum) {
  // ONLY Shipboard DRS has authority to add/remove tables on the floor plan!
  // Agency & Genova inspect the DRS-assigned tables in read-only mode (clicking focuses camera).
  if (currentRole !== 'drs') {
    if (selectedTables.has(tableNum)) {
      focusCameraOnTable(tableNum);
    }
    return;
  }
  if (lockedTables.has(tableNum)) return;
  if (selectedTables.has(tableNum)) {
    selectedTables.delete(tableNum);
  } else {
    selectedTables.add(tableNum);
  }
  syncSelectionUI();
  if (hoveredTableNum === tableNum) {
    const tmp = hoveredTableNum;
    hoveredTableNum = null;
    setHoveredTable(tmp);
  }
}

function setHoveredTable(tableNum) {
  if (hoveredTableNum === tableNum) return;

  if (hoveredTableNum && tableRegistry.has(hoveredTableNum)) {
    const prevEntry = tableRegistry.get(hoveredTableNum);
    if (prevEntry.labelEl) prevEntry.labelEl.classList.remove('is-hovered');
  }

  hoveredTableNum = tableNum;
  if (currentCamMode === 'walk') {
    canvas.style.cursor = 'grab';
  } else if (tableNum && (currentRole === 'drs' ? !lockedTables.has(tableNum) : selectedTables.has(tableNum))) {
    canvas.style.cursor = 'pointer';
  } else {
    canvas.style.cursor = 'default';
  }

  if (tableNum && tableRegistry.has(tableNum)) {
    const curEntry = tableRegistry.get(tableNum);
    if (curEntry.labelEl) curEntry.labelEl.classList.add('is-hovered');
  }

  if (!tableNum || currentStage !== 'interior' || currentCamMode === 'walk') {
    hoverCard.hidden = true;
    return;
  }

  const entry = tableRegistry.get(tableNum);
  if (!entry) return;

  const isLocked = lockedTables.has(tableNum);
  const isSel = selectedTables.has(tableNum);

  const statusBadge = document.getElementById('hgc-status');
  if (currentRole === 'agency') {
    if (isSel) {
      statusBadge.textContent = 'Assigned to Group';
      statusBadge.style.backgroundColor = 'var(--good-bg)';
      statusBadge.style.color = 'var(--good-ink)';
      statusBadge.style.border = '1px solid var(--good-border)';
    } else {
      statusBadge.textContent = 'Outside Allocation';
      statusBadge.style.backgroundColor = 'var(--surface-inner)';
      statusBadge.style.color = 'var(--muted)';
      statusBadge.style.border = '1px solid var(--border-inner)';
    }
  } else if (currentRole === 'genova') {
    if (isSel) {
      statusBadge.textContent = 'DRS Assigned';
      statusBadge.style.backgroundColor = 'var(--good-bg)';
      statusBadge.style.color = 'var(--good-ink)';
      statusBadge.style.border = '1px solid var(--good-border)';
    } else if (isLocked) {
      statusBadge.textContent = 'Occupied';
      statusBadge.style.backgroundColor = 'var(--bad-bg)';
      statusBadge.style.color = 'var(--bad-ink)';
      statusBadge.style.border = '1px solid var(--bad-border)';
    } else {
      statusBadge.textContent = 'Open Pool';
      statusBadge.style.backgroundColor = 'var(--surface-inner)';
      statusBadge.style.color = 'var(--muted)';
      statusBadge.style.border = '1px solid var(--border-inner)';
    }
  } else {
    // Shipboard DRS Editor
    if (isLocked) {
      statusBadge.textContent = 'Occupied (Other)';
      statusBadge.style.backgroundColor = 'var(--bad-bg)';
      statusBadge.style.color = 'var(--bad-ink)';
      statusBadge.style.border = '1px solid var(--bad-border)';
    } else if (isSel) {
      statusBadge.textContent = 'Assigned · Click to Remove';
      statusBadge.style.backgroundColor = 'var(--good-bg)';
      statusBadge.style.color = 'var(--good-ink)';
      statusBadge.style.border = '1px solid var(--good-border)';
    } else {
      statusBadge.textContent = 'Available · Click to Assign';
      statusBadge.style.backgroundColor = 'var(--brand-dim)';
      statusBadge.style.color = 'var(--brand)';
      statusBadge.style.border = '1px solid var(--brand-border)';
    }
  }

  document.getElementById('hgc-number').textContent = entry.meta.num;
  document.getElementById('hgc-title').textContent = `Table ${entry.meta.num} · ${entry.meta.pax} Seats`;
  document.getElementById('hgc-desc').textContent = `${entry.meta.zone} · ${entry.meta.chairDesc}`;

  hoverCard.hidden = false;
}

function setStaffTab(tabName) {
  activeStaffTab = tabName;
  const isStaff = currentRole === 'drs' || currentRole === 'genova';
  const queueView = document.getElementById('staff-queue-view');
  const workView = document.getElementById('group-workspace-view');

  document.querySelectorAll('[data-staff-tab]').forEach((btn) => {
    const isAct = btn.dataset.staffTab === tabName;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  if (!isStaff) {
    queueView.hidden = true;
    workView.hidden = false;
    return;
  }

  queueView.hidden = tabName !== 'queue';
  workView.hidden = tabName !== 'workspace';
}

function renderStaffQueue() {
  const listEl = document.getElementById('staff-queue-list');
  const reqs = DRS_STORE.getAll();
  document.getElementById('queue-count-badge').textContent = String(reqs.length);
  document.getElementById('btn-open-new-request').hidden = currentRole !== 'genova';

  listEl.innerHTML = '';
  for (const r of reqs) {
    const st = getStatusBadgeInfo(r.status);
    const mix = computeTableMix(r.assignedTables || []);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `queue-card ${r.id === activeRequestId ? 'is-active' : ''}`;
    btn.setAttribute('role', 'listitem');

    let alertHtml = '';
    if (r.status === 'relayout_requested' && r.relayoutRequest) {
      alertHtml = `<div class="qc-alert">Agency Re-Layout: ${escHtml(formatMixObj(r.relayoutRequest.mix))} (${r.relayoutRequest.totalPax}P)</div>`;
    } else if (r.status === 'approved_ttgtab') {
      alertHtml = `<div class="qc-alert" style="background:var(--good-bg);border-color:var(--good-border);color:var(--good-ink);">SAPI TtgTab Ready · ${(r.ttgTabAssignments || []).length} Tables Mapped</div>`;
    } else if (r.status === 'approved_free') {
      alertHtml = `<div class="qc-alert" style="background:var(--good-bg);border-color:var(--good-border);color:var(--good-ink);">Agency Approved · Free-Assign by Ship DRS</div>`;
    }

    btn.innerHTML = `
      <div class="qc-top">
        <span class="qc-id">${escHtml(r.id)} · ${r.seating === 'M' ? 'MAIN' : 'LATE'}</span>
        <span class="qc-status ${st.cls}">${escHtml(st.text)}</span>
      </div>
      <div class="qc-name">${escHtml(r.groupName)} (${r.targetPax} Pax)</div>
      <div class="qc-meta">${escHtml(r.cruiseDate)} · ${(r.assignedTables || []).length} tbl (${mix.totalPax}P)</div>
      ${alertHtml}
    `;
    btn.addEventListener('click', () => {
      loadRequestIntoWorkspace(r.id);
      setStaffTab('workspace');
    });
    listEl.appendChild(btn);
  }
}

function loadRequestIntoWorkspace(reqId) {
  activeRequestId = reqId;
  const req = getActiveRequest();
  selectedTables = new Set(req.assignedTables || []);

  if (currentRole === 'agency') {
    // Agency sees ONLY their DRS-assigned tables active; all other tables are strictly locked/non-editable
    lockedTables = new Set(TABLE_IDS.filter((id) => !selectedTables.has(id)));
  } else {
    // Ship DRS & Genova see occupied tables by other guests as locked, and all remaining tables open for DRS assignment
    lockedTables = new Set((req.occupiedTables || []).filter((id) => !selectedTables.has(id)));
  }

  renderStaffQueue();
  syncSelectionUI();
  updateTableMarkersVisibility();
}

function updateShipStageSummaryCard() {
  const reqs = DRS_STORE.getAll();
  const req = getActiveRequest();
  const st = getStatusBadgeInfo(req.status);
  const mix = computeTableMix(req.assignedTables || []);

  if (currentRole === 'agency') {
    document.getElementById('ship-card-desc').textContent =
      'Inspect Costa Smeralda deck cutaways or enter Deck 6 to walk through your DRS-assigned tables in 3D.';
    document.getElementById('sts-avail-Info').textContent =
      `${req.targetPax} Pax · ${(req.assignedTables || []).length} Assigned Tables (${mix.totalPax} Seats) · ${st.text}`;
    document.getElementById('btn-enter-deck6-label').textContent =
      'Inspect Assigned Tables in 3D';
  } else if (currentRole === 'drs') {
    const needAct = reqs.filter((r) => r.status === 'pending_drs' || r.status === 'relayout_requested').length;
    document.getElementById('ship-card-desc').textContent =
      'Shipboard DRS Mode: full 77-table 3D/2D assignment control, Re-Layout queue & S2 Group Token issuer.';
    document.getElementById('sts-avail-Info').textContent =
      `${reqs.length} Active Group Requests · ${needAct} Action Needed · Full 77 Tables`;
    document.getElementById('btn-enter-deck6-label').textContent =
      'Open Shipboard DRS Operations';
  } else {
    const readySapi = reqs.filter((r) => r.status === 'approved_ttgtab' || r.status === 'approved_free').length;
    document.getElementById('ship-card-desc').textContent =
      'Genova Shoreside Hub: dispatch new group requests, inspect 3D proposals & export SAPI TtgTab CSV.';
    document.getElementById('sts-avail-Info').textContent =
      `${reqs.length} Coordinated Groups · ${readySapi} Approved · SAPI Room T (Arlecchino)`;
    document.getElementById('btn-enter-deck6-label').textContent =
      'Open Genova Coordination Hub';
  }
}

function applyAccessSession(sessionObj) {
  activeSession = sessionObj;
  currentRole = sessionObj.role || 'agency';

  const rolePill = document.getElementById('session-role-pill');
  rolePill.classList.remove('is-role-drs', 'is-role-genova');
  if (currentRole === 'drs') {
    rolePill.classList.add('is-role-drs');
    document.getElementById('active-role-tag').textContent = 'SHIP DRS';
    document.getElementById('active-welcome-badge').textContent = 'Shipboard DRS Team';
  } else if (currentRole === 'genova') {
    rolePill.classList.add('is-role-genova');
    document.getElementById('active-role-tag').textContent = 'GENOVA';
    document.getElementById('active-welcome-badge').textContent = 'Genova Shoreside';
  } else {
    document.getElementById('active-role-tag').textContent = 'AGENCY';
    document.getElementById('active-welcome-badge').textContent = `Welcome, ${sessionObj.groupName}`;
  }

  const isStaff = currentRole === 'drs' || currentRole === 'genova';
  document.getElementById('staff-tab-bar').hidden = !isStaff;
  document.getElementById('footer-agency').hidden = currentRole !== 'agency';
  document.getElementById('footer-drs').hidden = currentRole !== 'drs';
  document.getElementById('footer-genova').hidden = currentRole !== 'genova';
  document.getElementById('tab-btn-workspace').textContent =
    currentRole === 'drs' ? '3D Assignment' : 'Inspect & SAPI';

  if (currentRole === 'agency') {
    activeRequestId = sessionObj.requestId || null;
    if (activeRequestId && DRS_STORE.getById(activeRequestId)) {
      loadRequestIntoWorkspace(activeRequestId);
    } else {
      selectedTables = new Set(sessionObj.assignedTables || []);
      lockedTables = new Set(TABLE_IDS.filter((id) => !selectedTables.has(id)));
      syncSelectionUI();
      updateTableMarkersVisibility();
    }
    setStaffTab('workspace');
  } else {
    // Staff starts with highest-priority actionable request loaded in 3D, and Queue tab open
    const all = DRS_STORE.getAll();
    const priority =
      all.find((r) => r.status === 'relayout_requested' || r.status === 'pending_drs') || all[0];
    if (priority) {
      loadRequestIntoWorkspace(priority.id);
    }
    setStaffTab('queue');
  }

  updateShipStageSummaryCard();
}

function syncSelectionUI() {
  const req = getActiveRequest();
  const targetPax = req.targetPax || 44;
  const seatingLabel = req.seating === 'M' ? 'Main (M)' : 'Late (L)';
  const st = getStatusBadgeInfo(req.status);
  const mix = computeTableMix(Array.from(selectedTables));
  const totalPax = mix.totalPax;

  // Update sidebar header & context banner per role
  const eyebrowEl = document.getElementById('sidebar-eyebrow');
  const titleEl = document.getElementById('interior-sidebar-heading');
  const bannerEl = document.getElementById('workspace-context-banner');
  const blockFilterBar = document.getElementById('block-filter-bar');

  if (currentRole === 'agency') {
    eyebrowEl.textContent = `DRS PROPOSAL · ${seatingLabel.toUpperCase()}`;
    titleEl.innerHTML = `${escHtml(req.groupName)}<span class="title-dot">.</span>`;
    blockFilterBar.hidden = true;
  } else if (currentRole === 'drs') {
    eyebrowEl.textContent = `SHIP DRS · ${escHtml(req.id)} · ${seatingLabel.toUpperCase()}`;
    titleEl.innerHTML = `${escHtml(req.groupName)}<span class="title-dot">.</span>`;
    blockFilterBar.hidden = false;
  } else {
    eyebrowEl.textContent = `GENOVA · ${escHtml(req.id)} · ${seatingLabel.toUpperCase()}`;
    titleEl.innerHTML = `${escHtml(req.groupName)}<span class="title-dot">.</span>`;
    blockFilterBar.hidden = false;
  }

  // Context banner shows Re-Layout alert, Approved confirmation, or Genova notes
  bannerEl.classList.remove('is-warn', 'is-good');
  if (req.status === 'relayout_requested' && req.relayoutRequest) {
    bannerEl.hidden = false;
    bannerEl.classList.add('is-warn');
    bannerEl.innerHTML = `
      <strong>Re-Layout Requested (${req.relayoutRequest.totalPax} Pax):</strong>
      <span class="summary-mono">${escHtml(formatMixObj(req.relayoutRequest.mix))}</span>
      ${req.relayoutRequest.notes ? `<div style="margin-top:3px;">"${escHtml(req.relayoutRequest.notes)}"</div>` : ''}
    `;
  } else if (req.status === 'approved_ttgtab') {
    bannerEl.hidden = false;
    bannerEl.classList.add('is-good');
    bannerEl.innerHTML = `
      <strong>Approved with SAPI TtgTab (${(req.ttgTabAssignments || []).length} Tables)</strong>
      <div>Ref: <span class="summary-mono">${escHtml(req.outlookRef)}</span> · Ready for SAPI entry.</div>
    `;
  } else if (req.status === 'approved_free') {
    bannerEl.hidden = false;
    bannerEl.classList.add('is-good');
    bannerEl.innerHTML = `
      <strong>Approved (Free-Assign by Ship DRS)</strong>
      <div>Ref: <span class="summary-mono">${escHtml(req.outlookRef)}</span> · Confirm via Outlook chat.</div>
    `;
  } else if (req.genovaNotes) {
    bannerEl.hidden = false;
    bannerEl.innerHTML = `<strong>Notes (${escHtml(st.text)}):</strong> ${escHtml(req.genovaNotes)}`;
  } else {
    bannerEl.hidden = true;
  }

  // Sync 3D markers & right-drawer table rows
  const ttgMap = new Map((req.ttgTabAssignments || []).map((a) => [a.tableNum, a]));

  for (const [num, entry] of tableRegistry) {
    const isSel = selectedTables.has(num);
    const isLock = lockedTables.has(num);

    if (entry.labelEl) {
      entry.labelEl.classList.toggle('is-selected', isSel);
      entry.labelEl.classList.toggle('is-locked', currentRole !== 'agency' && isLock);
    }

    if (entry.rowEl) {
      let showRow = true;
      if (currentRole === 'agency') {
        // Agency list shows ONLY their DRS-assigned tables (clean, focused, zero confusion!)
        showRow = isSel;
      } else {
        showRow = activeBlockFilter === 'all' || entry.meta.block === activeBlockFilter;
      }

      entry.rowEl.classList.toggle('is-hidden-by-filter', !showRow);
      entry.rowEl.classList.toggle('is-selected', isSel);
      entry.rowEl.classList.toggle('is-locked', currentRole !== 'agency' && isLock);

      if (entry.rowBadgeEl) {
        const mapped = ttgMap.get(num);
        if (mapped && mapped.bkgNo) {
          entry.rowBadgeEl.textContent = `Bkg ${mapped.bkgNo.slice(-4)}`;
        } else if (currentRole === 'agency') {
          entry.rowBadgeEl.textContent = 'Assigned';
        } else if (currentRole === 'genova') {
          entry.rowBadgeEl.textContent = isSel ? 'Assigned' : isLock ? 'Occupied' : 'Open';
        } else {
          entry.rowBadgeEl.textContent = isLock ? 'Occupied' : isSel ? 'Assigned' : 'Assign';
        }
      }
    }
  }

  document.getElementById('selected-pax-count').textContent = String(totalPax);
  document.getElementById('target-pax-count').textContent = String(targetPax);
  document.getElementById('selected-table-count').textContent =
    `${selectedTables.size} ${selectedTables.size === 1 ? 'Table' : 'Tables'}`;
  document.getElementById('table-mix-value').textContent = mix.label;

  const pct = Math.min(100, Math.round((totalPax / Math.max(1, targetPax)) * 100));
  document.getElementById('pax-progress-fill').style.width = `${pct}%`;
  document.getElementById('pax-progressbar').setAttribute('aria-valuenow', String(totalPax));
  document.getElementById('pax-progressbar').setAttribute('aria-valuemax', String(targetPax));

  const pill = document.getElementById('pax-status-pill');
  const diff = targetPax - totalPax;
  pill.classList.remove('is-warn', 'is-good');
  if (totalPax === 0) {
    pill.textContent = `0 / ${targetPax} Pax`;
  } else if (diff > 0) {
    pill.textContent = `${diff} Short`;
    pill.classList.add('is-warn');
  } else {
    pill.textContent = `${totalPax} / ${targetPax} Pax`;
    pill.classList.add('is-good');
  }

  // Role-specific footer button states
  const drsPubBtn = document.getElementById('btn-drs-publish');
  if (drsPubBtn) {
    drsPubBtn.disabled = selectedTables.size === 0;
    drsPubBtn.innerHTML = `<span>Save &amp; Issue Group Code (${totalPax} Pax)</span>`;
  }
  const drsSapiBtn = document.getElementById('btn-drs-sapi-export');
  if (drsSapiBtn) {
    drsSapiBtn.hidden = !(req.status === 'approved_ttgtab' || req.status === 'approved_free');
  }
  const agencyApproveBtn = document.getElementById('btn-agency-approve');
  if (agencyApproveBtn) {
    agencyApproveBtn.disabled = selectedTables.size === 0;
    agencyApproveBtn.innerHTML =
      req.status === 'approved_ttgtab' || req.status === 'approved_free'
        ? '<span>Update Approval / TtgTab</span>'
        : `<span>Approve Assignment (${totalPax} Pax)</span>`;
  }

  npcCrowdSystem.syncWithSelectedTables(selectedTables);
}

// ============================================================================
// 7B. STAGE 0 GATE FORM VALIDATION, LIVE PREVIEW & 3-ROLE ROUTING
// ============================================================================
const gateForm = document.getElementById('gate-access-form');
const gateInput = document.getElementById('gate-code-input');
const gateErrorEl = document.getElementById('gate-code-error');
const gatePreviewBox = document.getElementById('gate-token-preview');

function evaluateGateCodeInput(showErrors = false) {
  const raw = gateInput.value.trim();
  gateErrorEl.hidden = true;
  gateInput.classList.remove('is-code-error', 'is-code-valid');
  gateInput.setCustomValidity('');

  if (!raw) {
    gatePreviewBox.hidden = true;
    if (showErrors) {
      gateErrorEl.textContent = 'Please enter a Group Access Code or Staff Password.';
      gateErrorEl.hidden = false;
      gateInput.classList.add('is-code-error');
    }
    return null;
  }

  const res = DRS_CODEC.decodeToken(raw);
  if (!res.valid) {
    gatePreviewBox.hidden = true;
    if (showErrors) {
      gateInput.setCustomValidity(res.reason);
      gateErrorEl.textContent = res.reason;
      gateErrorEl.hidden = false;
      gateInput.classList.add('is-code-error');
    }
    return null;
  }

  gatePreviewBox.hidden = false;
  gatePreviewBox.classList.toggle('is-expired', Boolean(res.isExpired));

  if (res.role === 'drs' || res.role === 'genova') {
    const allReqs = DRS_STORE.getAll();
    const pendingCnt = allReqs.filter((r) => r.status === 'pending_drs' || r.status === 'relayout_requested').length;
    const approvedCnt = allReqs.filter((r) => r.status === 'approved_ttgtab' || r.status === 'approved_free').length;

    document.getElementById('gtp-greeting-text').textContent = res.groupName;
    document.getElementById('gtp-status-badge').textContent = `${res.badge} ACCESS`;
    document.getElementById('gtp-expiry-text').textContent = 'Internal Workspace';
    document.getElementById('gtp-target-pax').textContent = `${allReqs.length} Groups`;
    document.getElementById('gtp-lbl-1').textContent = 'Active Queue';
    document.getElementById('gtp-avail-tables').textContent = `${pendingCnt} Pending`;
    document.getElementById('gtp-lbl-2').textContent = 'Action Needed';
    document.getElementById('gtp-locked-tables').textContent = `${approvedCnt} Ready`;
    document.getElementById('gtp-lbl-3').textContent = 'SAPI Approved';
    document.getElementById('btn-unlock-label').textContent =
      res.role === 'drs' ? 'Enter Shipboard DRS Dashboard' : 'Enter Genova Coordination Hub';
  } else {
    const st = getStatusBadgeInfo(res.status || 'proposed');
    document.getElementById('gtp-greeting-text').textContent = `Welcome, ${res.groupName}!`;
    document.getElementById('gtp-status-badge').textContent = res.isExpired
      ? 'Expired Token'
      : 'Verified Agency Token';
    document.getElementById('gtp-expiry-text').textContent = res.expiryLabel;
    document.getElementById('gtp-target-pax').textContent = `${res.targetPax} Pax`;
    document.getElementById('gtp-lbl-1').textContent = 'Group Size';
    document.getElementById('gtp-avail-tables').textContent = `${(res.assignedTables || []).length} Tables`;
    document.getElementById('gtp-lbl-2').textContent = 'DRS Proposal';
    document.getElementById('gtp-locked-tables').textContent = st.text;
    document.getElementById('gtp-lbl-3').textContent = 'Status';
    document.getElementById('btn-unlock-label').textContent = 'Inspect Group Proposal in 3D';
  }

  if (res.isExpired) {
    const expMsg = `Access code expired (${res.expiryLabel}). Please request a fresh code from Shipboard DRS.`;
    gateInput.setCustomValidity(expMsg);
    if (showErrors) {
      gateErrorEl.textContent = expMsg;
      gateErrorEl.hidden = false;
      gateInput.classList.add('is-code-error');
    }
    return null;
  }

  gateInput.classList.add('is-code-valid');
  return res;
}

gateInput.addEventListener('input', () => {
  evaluateGateCodeInput(false);
});

gateInput.addEventListener('blur', () => {
  if (gateInput.value.trim().length > 0) {
    evaluateGateCodeInput(true);
  }
});

gateForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const decoded = evaluateGateCodeInput(true);
  if (!decoded) {
    gateInput.focus();
    return;
  }
  applyAccessSession(decoded);
  setHeroShipCamera(false);
});

document.getElementById('btn-paste-code').addEventListener('click', async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip) {
      gateInput.value = clip.trim().toUpperCase();
      evaluateGateCodeInput(true);
      gateInput.focus();
    }
  } catch (_) {
    gateInput.focus();
  }
});

document.querySelectorAll('[data-demo-code]').forEach((chip) => {
  chip.addEventListener('click', () => {
    gateInput.value = chip.dataset.demoCode;
    evaluateGateCodeInput(true);
    gateInput.focus();
  });
});

document.getElementById('btn-change-code').addEventListener('click', () => {
  setGateStage(false);
});

// ============================================================================
// 8. THROTTLED RAYCASTING (1X PER FRAME MAX, FAST BOUNDING-BOX PROXIES)
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };
let pointerDirty = false;

function updatePointerNDC(event) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointermove', (event) => {
  if (currentStage === 'interior' && currentCamMode === 'walk' && isDraggingLook) {
    const dx = event.clientX - prevPointer.x;
    const dy = event.clientY - prevPointer.y;
    prevPointer = { x: event.clientX, y: event.clientY };
    walkYaw -= dx * 0.0042;
    walkPitch = Math.max(-0.65, Math.min(0.65, walkPitch - dy * 0.0035));
    syncWalkCameraLook();
    return;
  }

  if (isOrbitDragging) return;
  updatePointerNDC(event);
  pointerDirty = true;
});

function performHoverRaycast() {
  pointerDirty = false;
  raycaster.setFromCamera(pointerNDC, activeCamera);

  if (currentStage === 'gate') {
    canvas.style.cursor = 'grab';
    return;
  }

  if (currentStage === 'ship' && arlecchinoHitboxMesh) {
    const hits = raycaster.intersectObject(arlecchinoHitboxMesh, false);
    const hitArl = hits.length > 0;
    canvas.style.cursor = hitArl ? 'pointer' : 'grab';
    if (arlecchinoHitboxMesh.material) {
      arlecchinoHitboxMesh.material.emissiveIntensity = hitArl ? 1.1 : 0.65;
    }
    return;
  }

  if (currentStage === 'interior') {
    const hits = raycaster.intersectObjects(interactiveHitProxies, false);
    if (hits.length > 0) {
      setHoveredTable(hits[0].object.userData.tableNum || null);
    } else {
      setHoveredTable(null);
    }
  }
}

canvas.addEventListener('pointerdown', (event) => {
  pointerDownPos = { x: event.clientX, y: event.clientY };
  if (currentStage === 'interior' && currentCamMode === 'walk') {
    isDraggingLook = true;
    prevPointer = { x: event.clientX, y: event.clientY };
    canvas.style.cursor = 'grabbing';
  }
});

window.addEventListener('pointerup', (event) => {
  if (isDraggingLook) {
    isDraggingLook = false;
    canvas.style.cursor = 'grab';
  }

  const moveDist = Math.hypot(
    event.clientX - pointerDownPos.x,
    event.clientY - pointerDownPos.y
  );
  if (moveDist > 6 || event.target !== canvas) return;

  if (currentStage === 'gate') return;

  updatePointerNDC(event);
  raycaster.setFromCamera(pointerNDC, activeCamera);

  if (currentStage === 'ship' && arlecchinoHitboxMesh) {
    const hits = raycaster.intersectObject(arlecchinoHitboxMesh, false);
    if (hits.length > 0) {
      enterInterior2Blocks();
    }
    return;
  }

  if (currentStage === 'interior') {
    const hits = raycaster.intersectObjects(interactiveHitProxies, false);
    if (hits.length > 0 && hits[0].object.userData.tableNum) {
      handleTableClick(hits[0].object.userData.tableNum);
    }
  }
});

// ============================================================================
// 9. UI EVENT LISTENERS
// ============================================================================
document.getElementById('btn-enter-deck6').addEventListener('click', enterInterior2Blocks);
document.getElementById('btn-brand-home').addEventListener('click', () => {
  if (currentStage === 'gate') {
    animateCameraTo(new THREE.Vector3(42, 16.5, 58), new THREE.Vector3(-2.0, 5.2, 0), 750);
  } else {
    setHeroShipCamera(false);
  }
});

document.querySelectorAll('[data-cutaway-layer]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (currentStage === 'gate') return;
    const layer = btn.dataset.cutawayLayer;
    if (layer === 'deck6' && currentStage === 'ship' && currentCutawayMode === 'deck6') {
      enterInterior2Blocks();
      return;
    }
    setShipCutawayLayer(layer, true);
  });
});

document.querySelectorAll('.block-filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeBlockFilter = btn.dataset.blockFilter;
    document.querySelectorAll('.block-filter-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    syncSelectionUI();
    updateTableMarkersVisibility();
  });
});

const drawerEl = document.getElementById('drs-drawer');
const drawerToggleBtn = document.getElementById('btn-toggle-drawer');
const drawerToggleLabel = document.getElementById('drawer-toggle-label');
let isDrawerCollapsed = false;

drawerToggleBtn.addEventListener('click', () => {
  isDrawerCollapsed = !isDrawerCollapsed;
  drawerEl.classList.toggle('is-collapsed', isDrawerCollapsed);
  drawerToggleBtn.classList.toggle('is-collapsed', isDrawerCollapsed);
  drawerToggleBtn.setAttribute('aria-expanded', String(!isDrawerCollapsed));
  drawerToggleLabel.textContent = isDrawerCollapsed ? 'Show Panel' : 'Hide Panel';
});

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setInteriorCameraMode(btn.dataset.camMode);
  });
});

const tableNumSwitch = document.getElementById('toggle-table-numbers');
tableNumSwitch.addEventListener('change', () => {
  showTableNumbers = tableNumSwitch.checked;
  updateTableMarkersVisibility();
});

document.getElementById('btn-flip-orientation').addEventListener('click', () => {
  top2dFlipped = !top2dFlipped;
  if (currentCamMode === 'top2d' || currentCamMode === 'bird') {
    setInteriorCameraMode(currentCamMode);
  } else {
    walkYaw += Math.PI;
    syncWalkCameraLook();
  }
});

document.getElementById('btn-reset-view').addEventListener('click', () => {
  setInteriorCameraMode(currentCamMode);
});

document.querySelectorAll('[data-walk-spot]').forEach((btn) => {
  btn.addEventListener('click', () => teleportWalkTo(btn.dataset.walkSpot));
});

document.querySelectorAll('[data-walk-dir]').forEach((btn) => {
  const dir = btn.dataset.walkDir;
  const startMove = () => { walkKeys[dir] = true; };
  const stopMove = () => { walkKeys[dir] = false; };
  btn.addEventListener('pointerdown', startMove);
  btn.addEventListener('pointerup', stopMove);
  btn.addEventListener('pointerleave', stopMove);
});

window.addEventListener('keydown', (e) => {
  if (currentStage !== 'interior' || currentCamMode !== 'walk') return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') walkKeys.forward = true;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') walkKeys.backward = true;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') walkKeys.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') walkKeys.right = true;
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') walkKeys.forward = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') walkKeys.backward = false;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') walkKeys.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') walkKeys.right = false;
});

// Staff Workspace Tabs & Demo Reset
document.querySelectorAll('[data-staff-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setStaffTab(btn.dataset.staffTab);
  });
});

document.getElementById('btn-reset-demo-store').addEventListener('click', () => {
  DRS_STORE.reset();
  const first = DRS_STORE.getAll()[0];
  if (first) loadRequestIntoWorkspace(first.id);
  updateShipStageSummaryCard();
});

// Shipboard DRS Tools: Auto-Fit, Clear, Preview as Agency, Publish Group Code
document.getElementById('btn-auto-recommend').addEventListener('click', () => {
  if (currentRole !== 'drs') return;
  const req = getActiveRequest();
  selectedTables.clear();
  let acc = 0;
  for (const t of TABLE_CATALOG) {
    if (lockedTables.has(t.num)) continue;
    if (acc >= (req.targetPax || 44)) break;
    selectedTables.add(t.num);
    acc += t.pax;
  }
  syncSelectionUI();
});

document.getElementById('btn-clear-selection').addEventListener('click', () => {
  if (currentRole !== 'drs') return;
  selectedTables.clear();
  syncSelectionUI();
});

document.getElementById('btn-drs-preview-agency').addEventListener('click', () => {
  const req = getActiveRequest();
  // Save draft tables temporarily if DRS edited them, then jump into Agency View
  if (selectedTables.size > 0) {
    req.assignedTables = TABLE_IDS.filter((id) => selectedTables.has(id));
    DRS_STORE.upsert(req);
  }
  const decoded = DRS_CODEC.decodeToken(req.code);
  if (decoded.valid) {
    applyAccessSession(decoded);
  }
});

// Helper: Render Full 5-Block + SAPI TtgTab Manifest Modal (#booking-dialog)
let activeManifestCsvRows = [];

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value) {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${CSV_FORMULA_PREFIX.test(safe) ? "'" + safe : safe}"`;
}

function buildSapiCsv(req) {
  const lines = ['Bkg No.,Cabins,Group,Room,Seating,TtgTab,TableCap,AssignedPax,Status,Ref'];
  const ttgRows = req.ttgTabAssignments || [];
  if (ttgRows.length > 0) {
    for (const row of ttgRows) {
      lines.push(
        [
          csvCell(row.bkgNo || ''),
          csvCell(row.cabins || ''),
          csvCell(req.groupName || ''),
          req.roomCode || 'T',
          req.seating || 'L',
          row.tableNum,
          row.cap,
          row.pax,
          'APPROVED_TTGTAB',
          csvCell(req.outlookRef || req.id),
        ].join(',')
      );
    }
  } else {
    for (const num of req.assignedTables || []) {
      const m = TABLE_BY_NUM.get(num);
      lines.push(
        [
          'FREE-ASSIGN',
          '',
          csvCell(req.groupName || ''),
          req.roomCode || 'T',
          req.seating || 'L',
          num,
          m ? m.pax : '',
          m ? m.pax : '',
          req.status.toUpperCase(),
          csvCell(req.outlookRef || req.id),
        ].join(',')
      );
    }
  }
  return lines.join('\n');
}

function openManifestModal(req, titleText, eyebrowText, leadText) {
  const chosenList = TABLE_CATALOG.filter((t) => (req.assignedTables || []).includes(t.num));
  const mix = computeTableMix(req.assignedTables || []);
  const byBlock = (b) =>
    chosenList
      .filter((t) => t.block === b)
      .map((t) => `#${t.num} (${t.pax}P)`)
      .join(', ') || 'None';

  let ttgHtml = '';
  if (req.ttgTabAssignments && req.ttgTabAssignments.length > 0) {
    ttgHtml = `
      <div style="margin-top:8px;"><strong>SAPI TtgTab Sub-Group Mapping (Room ${escHtml(req.roomCode || 'T')} · Seating ${escHtml(req.seating || 'L')}):</strong></div>
      <table class="sapi-mini-table">
        <thead><tr><th>TtgTab</th><th>Bkg No.</th><th>Cabins</th><th>Pax</th></tr></thead>
        <tbody>
          ${req.ttgTabAssignments
            .map(
              (r) =>
                `<tr><td>${escHtml(r.tableNum)} (${r.cap}P)</td><td>${escHtml(r.bkgNo || '—')}</td><td>${escHtml(r.cabins || '—')}</td><td>${r.pax}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  document.getElementById('dialog-eyebrow').textContent = eyebrowText;
  document.getElementById('dialog-booking-title').innerHTML = `${escHtml(titleText)}<span class="title-dot">.</span>`;
  document.getElementById('dialog-lead-text').textContent = leadText;
  document.getElementById('dialog-summary-content').innerHTML = `
    <div><strong>Group:</strong> ${escHtml(req.groupName)} (${req.targetPax} Pax · ${req.seating === 'M' ? 'Main' : 'Late'})</div>
    <div><strong>Active Agency Access Code:</strong> <span class="summary-mono">${escHtml(req.code)}</span></div>
    <div><strong>Table Mix (${chosenList.length} Tables · ${mix.totalPax} Seats):</strong> <span class="summary-mono">${escHtml(mix.label)}</span></div>
    <div><strong>Block 1 Port Fwd:</strong> <span class="summary-mono">${byBlock('B1')}</span></div>
    <div><strong>Block 2 Stbd Fwd:</strong> <span class="summary-mono">${byBlock('B2')}</span></div>
    <div><strong>Block 3 Port Aft:</strong> <span class="summary-mono">${byBlock('B3')}</span></div>
    <div><strong>Block 4 Stbd Aft:</strong> <span class="summary-mono">${byBlock('B4')}</span></div>
    <div><strong>Block 5 Green Zone:</strong> <span class="summary-mono">${byBlock('B5')}</span></div>
    ${ttgHtml}
    <div class="outlook-chat-hint">
      <strong>Outlook Confirmation Ref (${escHtml(req.outlookRef || req.id)}):</strong>
      Portal state is now updated. Send a brief confirmation message in Outlook—no map screenshots or Excel files needed.
    </div>
  `;

  activeManifestCsvRows = buildSapiCsv(req);
  const csvBtn = document.getElementById('btn-export-sapi-csv');
  csvBtn.hidden = false;
  csvBtn.dataset.filename = `SAPI_TtgTab_${(req.outlookRef || req.id).replace(/[^A-Z0-9_-]/gi, '_')}.csv`;
  bookingDialog.showModal();
}

// Ship DRS: Save Assignment & Issue Fresh V2 77-Table Token!
document.getElementById('btn-drs-publish').addEventListener('click', () => {
  if (currentRole !== 'drs' || selectedTables.size === 0) return;
  const req = getActiveRequest();
  const ordered = TABLE_IDS.filter((id) => selectedTables.has(id));
  const freshToken = DRS_CODEC.encodeToken({
    assignedTables: ordered,
    targetPax: req.targetPax,
    groupName: req.groupName,
    seating: req.seating || 'L',
    ttlIdx: 4,
  });

  req.assignedTables = ordered;
  req.code = freshToken;
  req.status = 'proposed';
  req.relayoutRequest = null;
  req.ttgTabAssignments = [];
  req.approvalMode = null;
  DRS_STORE.upsert(req);

  renderStaffQueue();
  syncSelectionUI();
  updateShipStageSummaryCard();

  openManifestModal(
    req,
    'Proposal Published & Token Issued',
    'SHIPBOARD DRS · V2 77-TABLE TOKEN',
    'The updated 3D/2D assignment is live in the DRS Portal for Genova & Agency review. Share the Group Access Code below.'
  );
});

// Ship DRS & Genova: Inspect / Export SAPI TtgTab Manifest
document.getElementById('btn-drs-sapi-export').addEventListener('click', () => {
  const req = getActiveRequest();
  openManifestModal(
    req,
    'SAPI TtgTab Dining Manifest',
    'SHIPBOARD DRS · SAPI EXPORT',
    'Verified table allocation & sub-group Booking/Cabin mapping for Ristorante Arlecchino (SAPI Room T).'
  );
});

document.getElementById('btn-genova-sapi-export').addEventListener('click', () => {
  const req = getActiveRequest();
  openManifestModal(
    req,
    'Genova SAPI TtgTab Manifest',
    'GENOVA SHORESIDE · SAPI HANDOFF',
    'Review the confirmed tables and export the SAPI TtgTab CSV directly—zero manual Excel map decoding.'
  );
});

document.getElementById('btn-genova-copy-code').addEventListener('click', (e) => {
  const req = getActiveRequest();
  safeClipboardCopy(req.code);
  const btn = e.currentTarget;
  btn.textContent = 'Copied Code!';
  setTimeout(() => {
    btn.textContent = 'Copy Group Code';
  }, 1400);
});

document.getElementById('btn-export-sapi-csv').addEventListener('click', (e) => {
  const blob = new Blob([activeManifestCsvRows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = e.currentTarget.dataset.filename || 'SAPI_TtgTab_Manifest.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

document.getElementById('btn-copy-manifest').addEventListener('click', (e) => {
  const text = document.getElementById('dialog-summary-content').innerText;
  safeClipboardCopy(text);
  const btn = e.currentTarget;
  btn.textContent = 'Copied!';
  setTimeout(() => {
    btn.textContent = 'Copy Summary';
  }, 1500);
});

// ============================================================================
// 9B. AGENCY DUAL-PATH APPROVAL MODAL (Free-Assign OR SAPI TtgTab Mapping)
// ============================================================================
function syncApprovalModeUI() {
  const mode = document.querySelector('input[name="approval_mode"]:checked')?.value || 'free_assign';
  document.getElementById('choice-free-card').classList.toggle('is-checked', mode === 'free_assign');
  document.getElementById('choice-ttgtab-card').classList.toggle('is-checked', mode === 'ttgtab');
  document.getElementById('ttgtab-editor-wrap').hidden = mode !== 'ttgtab';
  document.getElementById('ttgtab-val-error').hidden = true;
}

document.querySelectorAll('input[name="approval_mode"]').forEach((rad) => {
  rad.addEventListener('change', syncApprovalModeUI);
});

document.getElementById('btn-agency-approve').addEventListener('click', () => {
  const req = getActiveRequest();
  const rowsEl = document.getElementById('ttgtab-rows-container');
  const existingMap = new Map((req.ttgTabAssignments || []).map((x) => [x.tableNum, x]));
  rowsEl.innerHTML = '';

  const assignedList = TABLE_CATALOG.filter((t) => selectedTables.has(t.num));
  for (const t of assignedList) {
    const prev = existingMap.get(t.num);
    const row = document.createElement('div');
    row.className = 'ttgtab-row';
    row.dataset.tableNum = t.num;
    row.dataset.cap = String(t.pax);
    row.innerHTML = `
      <span class="ttgtab-tbl-badge">${t.num} <small>(${t.pax}P)</small></span>
      <input type="text" class="ttgtab-inp ttg-bkg" placeholder="e.g. 34592826" value="${escHtml(prev ? prev.bkgNo : '')}" />
      <input type="text" class="ttgtab-inp ttg-cab" placeholder="10004, 10006" value="${escHtml(prev ? prev.cabins : '')}" />
      <input type="number" class="ttgtab-inp ttg-pax" min="1" max="${t.pax}" value="${prev ? prev.pax : t.pax}" />
    `;
    const paxInp = row.querySelector('.ttg-pax');
    paxInp.addEventListener('input', () => {
      const val = Number(paxInp.value) || 0;
      paxInp.classList.toggle('is-over', val > t.pax || val < 1);
    });
    rowsEl.appendChild(row);
  }

  const initMode = req.approvalMode === 'ttgtab' ? 'ttgtab' : 'free_assign';
  document.querySelector(`input[name="approval_mode"][value="${initMode}"]`).checked = true;
  document.getElementById('approve-receipt-box').hidden = true;
  document.getElementById('btn-submit-approval').hidden = false;
  const approveCloseBtn = approveDialog.querySelector('.dialog-actions .btn-secondary');
  if (approveCloseBtn) approveCloseBtn.textContent = 'Cancel';
  syncApprovalModeUI();
  approveDialog.showModal();
});

document.getElementById('btn-submit-approval').addEventListener('click', () => {
  const req = getActiveRequest();
  const mode = document.querySelector('input[name="approval_mode"]:checked')?.value || 'free_assign';
  const errEl = document.getElementById('ttgtab-val-error');
  errEl.hidden = true;

  if (mode === 'ttgtab') {
    const mapped = [];
    const rows = document.querySelectorAll('#ttgtab-rows-container .ttgtab-row');
    for (const r of rows) {
      const tableNum = r.dataset.tableNum;
      const cap = Number(r.dataset.cap);
      const bkgNo = r.querySelector('.ttg-bkg').value.trim();
      const cabins = r.querySelector('.ttg-cab').value.trim();
      const pax = Number(r.querySelector('.ttg-pax').value) || 0;
      if (pax < 1 || pax > cap) {
        errEl.textContent = `Table ${tableNum} holds max ${cap} seats (entered ${pax}). Please adjust pax count.`;
        errEl.hidden = false;
        r.querySelector('.ttg-pax').classList.add('is-over');
        return;
      }
      mapped.push({ tableNum, cap, bkgNo: bkgNo || `GRP-${tableNum}`, cabins: cabins || 'TBD', pax });
    }
    req.status = 'approved_ttgtab';
    req.approvalMode = 'ttgtab';
    req.ttgTabAssignments = mapped;
  } else {
    req.status = 'approved_free';
    req.approvalMode = 'free_assign';
    req.ttgTabAssignments = [];
  }

  req.relayoutRequest = null;
  req.assignedTables = TABLE_IDS.filter((id) => selectedTables.has(id));
  activeRequestId = req.id;
  DRS_STORE.upsert(req);

  syncSelectionUI();
  updateShipStageSummaryCard();

  const receipt = document.getElementById('approve-receipt-box');
  receipt.hidden = false;
  receipt.innerHTML = `
    <div><strong>Confirmed in Costa DRS Portal!</strong></div>
    <div><strong>Reference:</strong> <span class="summary-mono">${escHtml(req.outlookRef)}</span> · Status: <strong>${mode === 'ttgtab' ? 'Approved (SAPI TtgTab Ready)' : 'Approved (Free-Assign by Ship DRS)'}</strong></div>
    <div class="outlook-chat-hint">
      Genova &amp; Shipboard DRS now see your confirmation live inside the portal. You may now reply briefly in Outlook: <em>"Dear all, our group has confirmed ref ${escHtml(req.outlookRef)} in the DRS portal."</em>
    </div>
  `;
  document.getElementById('btn-submit-approval').hidden = true;
  const approveDoneBtn = approveDialog.querySelector('.dialog-actions .btn-secondary');
  if (approveDoneBtn) approveDoneBtn.textContent = 'Done';
});

// ============================================================================
// 9C. AGENCY STRUCTURED CAPACITY RE-LAYOUT REQUEST MODAL (ZERO FREE-SWAP!)
// ============================================================================
const relayoutCounts = { 2: 0, 4: 0, 6: 0, 8: 0, 10: 0 };

function syncRelayoutStepperUI() {
  const req = getActiveRequest();
  let sumPax = 0;
  for (const cap of [2, 4, 6, 8, 10]) {
    const cnt = relayoutCounts[cap] || 0;
    sumPax += cnt * cap;
    document.getElementById(`rl-cnt-${cap}`).textContent = String(cnt);
    document.getElementById(`rl-sub-${cap}`).textContent = `${cnt * cap} seats`;
  }
  const lbl = document.getElementById('rl-total-pax-label');
  lbl.textContent = `${sumPax} / ${req.targetPax || 44} Pax`;
  lbl.style.color = sumPax >= (req.targetPax || 44) ? 'var(--good-ink)' : 'var(--warn-ink)';
  document.getElementById('btn-submit-relayout').disabled = sumPax === 0;
}

document.querySelectorAll('.rl-inc').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cap = Number(btn.dataset.cap);
    relayoutCounts[cap] = Math.min(30, (relayoutCounts[cap] || 0) + 1);
    syncRelayoutStepperUI();
  });
});

document.querySelectorAll('.rl-dec').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cap = Number(btn.dataset.cap);
    relayoutCounts[cap] = Math.max(0, (relayoutCounts[cap] || 0) - 1);
    syncRelayoutStepperUI();
  });
});

document.getElementById('btn-agency-relayout').addEventListener('click', () => {
  const req = getActiveRequest();
  const baseMix = req.relayoutRequest ? req.relayoutRequest.mix : computeTableMix(Array.from(selectedTables)).counts;
  for (const cap of [2, 4, 6, 8, 10]) {
    relayoutCounts[cap] = Number(baseMix[cap]) || 0;
  }
  document.getElementById('relayout-notes-input').value = req.relayoutRequest ? req.relayoutRequest.notes || '' : '';
  document.getElementById('relayout-receipt-box').hidden = true;
  document.getElementById('btn-submit-relayout').hidden = false;
  const rlCloseBtn = relayoutDialog.querySelector('.dialog-actions .btn-secondary');
  if (rlCloseBtn) rlCloseBtn.textContent = 'Cancel';
  syncRelayoutStepperUI();
  relayoutDialog.showModal();
});

document.getElementById('btn-submit-relayout').addEventListener('click', () => {
  const req = getActiveRequest();
  let sumPax = 0;
  for (const cap of [2, 4, 6, 8, 10]) sumPax += (relayoutCounts[cap] || 0) * cap;
  if (sumPax <= 0) return;

  req.status = 'relayout_requested';
  req.relayoutRequest = {
    mix: { ...relayoutCounts },
    totalPax: sumPax,
    notes: document.getElementById('relayout-notes-input').value.trim(),
    at: new Date().toISOString(),
  };
  req.assignedTables = TABLE_IDS.filter((id) => selectedTables.has(id));
  activeRequestId = req.id;
  DRS_STORE.upsert(req);

  syncSelectionUI();
  updateShipStageSummaryCard();

  const receipt = document.getElementById('relayout-receipt-box');
  receipt.hidden = false;
  receipt.innerHTML = `
    <div><strong>Re-Layout Request Logged in DRS Portal!</strong></div>
    <div><strong>Requested Mix:</strong> <span class="summary-mono">${escHtml(formatMixObj(relayoutCounts))}</span> (${sumPax} seats)</div>
    <div class="outlook-chat-hint">
      Genova &amp; Shipboard DRS now see this request directly in their queue. Send a short confirmation in Outlook referencing <strong>${escHtml(req.outlookRef)}</strong>.
    </div>
  `;
  document.getElementById('btn-submit-relayout').hidden = true;
  const rlDoneBtn = relayoutDialog.querySelector('.dialog-actions .btn-secondary');
  if (rlDoneBtn) rlDoneBtn.textContent = 'Done';
});

// ============================================================================
// 9D. GENOVA SHORESIDE — CREATE NEW GROUP REQUEST MODAL
// ============================================================================
function openNewRequestModal() {
  document.getElementById('nr-group-name').value = '';
  document.getElementById('nr-pax').value = '56';
  document.getElementById('nr-notes').value = '';
  newRequestDialog.showModal();
}

document.getElementById('btn-open-new-request').addEventListener('click', openNewRequestModal);
document.getElementById('btn-genova-new-req-inline').addEventListener('click', openNewRequestModal);

document.getElementById('btn-create-group-request').addEventListener('click', () => {
  const nameInp = document.getElementById('nr-group-name');
  const gName = nameInp.value.trim();
  if (!gName) {
    nameInp.focus();
    return;
  }
  const pax = Math.max(4, Math.min(336, Number(document.getElementById('nr-pax').value) || 40));
  const seating = document.getElementById('nr-seating').value || 'L';
  const dates = document.getElementById('nr-dates').value.trim() || 'Next Sailing';
  const notes = document.getElementById('nr-notes').value.trim();
  const numTag = String(Math.floor(100 + Math.random() * 899));
  const newReq = {
    id: `GRP-2026-${numTag}`,
    code: `PENDING-${numTag}`,
    groupName: gName,
    cruiseDate: dates,
    seating,
    roomCode: 'T',
    targetPax: pax,
    genovaNotes: notes || 'Dispatched from Genova Shoreside; awaiting Shipboard DRS table assignment.',
    status: 'pending_drs',
    assignedTables: [],
    occupiedTables: ['301', '407', '374', '376'],
    relayoutRequest: null,
    approvalMode: null,
    ttgTabAssignments: [],
    outlookRef: `COS-ARL-${numTag}`,
    updatedAt: new Date().toISOString(),
  };

  DRS_STORE.upsert(newReq);
  loadRequestIntoWorkspace(newReq.id);
  setStaffTab('queue');
  updateShipStageSummaryCard();
  newRequestDialog.close();
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight - 57);
  const asp = w / h;

  perspCamera.aspect = asp;
  perspCamera.updateProjectionMatrix();
  updateCameraViewOffset();

  orthoCamera.left = (-orthoFrustumH * asp) / 2;
  orthoCamera.right = (orthoFrustumH * asp) / 2;
  orthoCamera.top = orthoFrustumH / 2;
  orthoCamera.bottom = -orthoFrustumH / 2;
  orthoCamera.updateProjectionMatrix();

  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  css2dDirty = true;
});

// ============================================================================
// 10. MAIN RENDER & ANIMATION LOOP (OPTIMIZED FOR 60+ FPS PRESENTATION)
// ============================================================================
let prevTime = performance.now();
let isPageHidden = document.hidden;

document.addEventListener('visibilitychange', () => {
  isPageHidden = document.hidden;
  if (!isPageHidden) {
    prevTime = performance.now();
  }
});

function animate(now) {
  requestAnimationFrame(animate);
  if (isPageHidden) return;

  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const timeSec = now * 0.001;

  if (camAnim) {
    camAnim.update(now);
  }

  if (pointerDirty && !isOrbitDragging) {
    performHoverRaycast();
  }

  const w = window.innerWidth;
  targetViewOffsetX = currentStage === 'gate' && w > 960 ? Math.round(Math.min(200, w * 0.145)) : 0;
  if (Math.abs(targetViewOffsetX - currentViewOffsetX) > 0.35) {
    currentViewOffsetX += (targetViewOffsetX - currentViewOffsetX) * Math.min(1.0, dt * 8.0);
    updateCameraViewOffset();
  } else if (currentViewOffsetX !== targetViewOffsetX) {
    currentViewOffsetX = targetViewOffsetX;
    updateCameraViewOffset();
  }

  if (currentStage === 'gate' || currentStage === 'ship') {
    oceanUniforms.uTime.value = timeSec;
    marineLifeSystem.update(timeSec);

    const lerpRate = Math.min(1.0, dt * 7.0);
    let layersMoving = false;
    for (const key of ['L1', 'L2', 'L3', 'L4']) {
      const node = shipLayerNodes[key];
      if (node) {
        const diff = shipLayerTargetY[key] - node.position.y;
        if (Math.abs(diff) > 0.005) {
          node.position.y += diff * lerpRate;
          layersMoving = true;
        } else {
          node.position.y = shipLayerTargetY[key];
        }
      }
    }
    if (layersMoving) {
      requestShadowUpdate();
      css2dDirty = true;
    }
    controls.update();
  } else if (currentStage === 'interior') {
    if (currentCamMode === 'walk') {
      const speed = 3.4 * dt;
      const forwardFlat = new THREE.Vector3(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
      const rightFlat = new THREE.Vector3(Math.cos(walkYaw), 0, -Math.sin(walkYaw));

      const moved =
        walkKeys.forward || walkKeys.backward || walkKeys.right || walkKeys.left;
      if (walkKeys.forward) perspCamera.position.addScaledVector(forwardFlat, speed);
      if (walkKeys.backward) perspCamera.position.addScaledVector(forwardFlat, -speed);
      if (walkKeys.right) perspCamera.position.addScaledVector(rightFlat, speed);
      if (walkKeys.left) perspCamera.position.addScaledVector(rightFlat, -speed);

      if (moved) {
        perspCamera.position.x = Math.max(-1.85, Math.min(40.6, perspCamera.position.x));
        perspCamera.position.z = Math.max(-17.0, Math.min(-0.55, perspCamera.position.z));
        perspCamera.position.y = 1.56;
        syncWalkCameraLook();
      }
    } else {
      controls.update();
    }

    npcCrowdSystem.update(dt);

    for (const [num, entry] of tableRegistry) {
      if (!entry.glassPad) continue;
      const isHov = hoveredTableNum === num;
      const isSel = selectedTables.has(num);
      const isLock = lockedTables.has(num);

      const mat = entry.glassPad.material;
      const bMat = entry.glassBorder.material;

      let targetOp = 0.0;
      let targetBorderOp = 0.0;

      if (isSel) {
        mat.color.setHex(0x1f7a54);
        mat.emissive.setHex(0x1f7a54);
        bMat.color.setHex(0x1f7a54);
        targetOp = isHov ? 0.56 : 0.43;
        targetBorderOp = 0.96;
      } else if (isLock) {
        if (currentRole === 'agency') {
          // Keep non-assigned tables clean & unobstructed for Agency luxury presentation
          mat.color.setHex(0x64748b);
          mat.emissive.setHex(0x64748b);
          bMat.color.setHex(0x64748b);
          targetOp = isHov ? 0.10 : 0.0;
          targetBorderOp = isHov ? 0.32 : 0.0;
        } else {
          mat.color.setHex(0xb3402e);
          mat.emissive.setHex(0xb3402e);
          bMat.color.setHex(0xb3402e);
          targetOp = isHov ? 0.35 : 0.18;
          targetBorderOp = isHov ? 0.85 : 0.4;
        }
      } else if (isHov) {
        mat.color.setHex(0x0071a3);
        mat.emissive.setHex(0x0071a3);
        bMat.color.setHex(0x0071a3);
        targetOp = 0.45;
        targetBorderOp = 1.0;
      }

      if (Math.abs(targetOp - mat.opacity) > 0.002) {
        mat.opacity += (targetOp - mat.opacity) * 0.22;
      } else {
        mat.opacity = targetOp;
      }
      if (Math.abs(targetBorderOp - bMat.opacity) > 0.002) {
        bMat.opacity += (targetBorderOp - bMat.opacity) * 0.22;
      } else {
        bMat.opacity = targetBorderOp;
      }
    }
  }

  renderer.render(scene, activeCamera);

  // Only run CSS2DRenderer DOM layout when labels are visible and camera/state changed!
  const hasVisibleLabels =
    (currentStage === 'interior' && showTableNumbers) ||
    (currentStage === 'ship' && currentCutawayMode !== 'full');
  if (hasVisibleLabels && css2dDirty) {
    labelRenderer.render(scene, activeCamera);
    css2dDirty = false;
  }
}

requestAnimationFrame(animate);
