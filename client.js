/*
 * Christmas Snowscape — DeepSeek Harness client decoration.
 *
 * A quiet Christmas night for the harness window: three depths of falling snow
 * across the whole viewport and a slowly turning, star-lit Christmas tree in
 * the lower-right margin.
 *
 * The tree's two-spiral geometry is adapted from anvaka/atree (MIT):
 * https://github.com/anvaka/atree — see README.md for the full credits.
 * Everything is drawn locally on one Canvas; no network, no session data.
 */
window.__ModuleLoader__.load({
  id: 'dsh-christmas-snowscape',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const PLUGIN_ID = 'dsh-christmas-snowscape';
    const STORAGE_KEY = 'dsh.christmas-snowscape.v1';
    const LOCALE_NS = PLUGIN_ID;
    const TAU = Math.PI * 2;

    const STRINGS = {
      zh: {
        'title': '圣诞雪境',
        'toggle.label': '圣诞雪境',
        'toggle.hide': '隐藏圣诞雪境',
        'toggle.show': '显示圣诞雪境',
        'toggle.title.hide': '圣诞雪境：已开启 · 点击隐藏',
        'toggle.title.show': '圣诞雪境：已关闭 · 点击开启',
        'settings.title': '圣诞雪境',
        'settings.desc': '三层景深飘雪，右下角一棵缓慢转动的光点圣诞树。也可用输入框右侧的「圣诞雪境」按钮切换。',
        'settings.aria': '启用圣诞雪境',
        'settings.on': '已开启',
        'settings.off': '已关闭',
      },
      en: {
        'title': 'Christmas snowscape',
        'toggle.label': 'Christmas snowscape',
        'toggle.hide': 'Hide Christmas snowscape',
        'toggle.show': 'Show Christmas snowscape',
        'toggle.title.hide': 'Christmas snowscape: on · click to hide',
        'toggle.title.show': 'Christmas snowscape: off · click to show',
        'settings.title': 'Christmas snowscape',
        'settings.desc': 'Three depths of falling snow and a slowly turning tree of starlight in the lower-right corner. You can also use the Christmas snowscape button beside the message composer.',
        'settings.aria': 'Enable Christmas snowscape',
        'settings.on': 'On',
        'settings.off': 'Off',
      },
    };

    // ---- tiny persistent store (localStorage-backed, never throws) ---------

    function readEnabled() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return true;
        const parsed = JSON.parse(raw);
        return parsed && parsed.enabled !== false;
      } catch {
        return true;
      }
    }

    function writeEnabled(enabled) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled }));
      } catch {
        // Storage unavailable: the switch still works for this page life.
      }
    }

    function createStore() {
      let enabled = readEnabled();
      const listeners = new Set();
      return {
        getSnapshot: () => enabled,
        subscribe(fn) {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        set(next) {
          if (next === enabled) return;
          enabled = next;
          writeEnabled(enabled);
          for (const fn of Array.from(listeners)) {
            try { fn(); } catch { /* one bad listener must not stop the rest */ }
          }
        },
        toggle() { this.set(!enabled); },
      };
    }

    // ---- small math helpers ------------------------------------------------

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function lerp(a, b, t) { return a + (b - a) * t; }

    function mulberry32(seed) {
      let a = seed >>> 0;
      return function random() {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function isDarkTheme() {
      try {
        const body = document.body;
        if (!body) return true;
        if (body.hasAttribute('data-ds-dark-theme')) return true;
        if (document.documentElement.classList.contains('dark')) return true;
        const bg = window.getComputedStyle(body).backgroundColor || '';
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (m) {
          const lum = (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000;
          return lum < 128;
        }
      } catch {
        // Fall through to the dark treatment.
      }
      return true;
    }

    function prefersReducedMotion() {
      try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
    }

    function usePrefersReducedMotion() {
      const [reduced, setReduced] = React.useState(prefersReducedMotion);
      React.useEffect(() => {
        let mq;
        try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch { return undefined; }
        const onChange = () => setReduced(!!mq.matches);
        try { mq.addEventListener('change', onChange); } catch { /* old engines */ }
        return () => { try { mq.removeEventListener('change', onChange); } catch { /* ignore */ } };
      }, []);
      return reduced;
    }

    // ---- palettes (artwork owns its colours; controls use theme tokens) ---

    function palette(dark) {
      if (dark) {
        return {
          dark: true,
          snow: '235,243,255',
          gold: '243,214,144',
          mint: '148,224,196',
          amber: '255,193,103',
          coral: '255,122,103',
          ivory: '255,240,196',
          frosted: '150,230,205',
          halo: '255,210,128',
        };
      }
      return {
        dark: false,
        snow: '98,120,146',
        gold: '170,140,82',
        mint: '86,132,108',
        amber: '190,132,58',
        coral: '166,96,78',
        ivory: '178,145,78',
        frosted: '104,144,120',
        halo: '160,140,104',
      };
    }

    // ---- the tree geometry: anvaka/atree's two interleaved spirals --------

    let treeGeometryCache = null;

    function buildTreeGeometry() {
      if (treeGeometryCache) return treeGeometryCache;
      const rate = 1 / TAU;
      const factor = rate / 3;
      const thetaMax = 6 * Math.PI;
      const lineLength = 0.0125; // dense enough for a point-cloud look, ~800 points a spiral
      const points = [];
      let lo = 1e9, hi = -1e9, top = 1e9, bottom = -1e9;

      for (let arm = 0; arm < 2; arm += 1) {
        const offset = arm === 0 ? Math.PI : 0; // the two arms are half a turn apart
        let theta = 0;
        while (theta < thetaMax) {
          const x = theta * factor * Math.cos(theta + offset);
          const z = -theta * factor * Math.sin(theta + offset);
          const y = rate * theta;
          const px = 360 * x / (z + 3);
          const py = 360 * (y - 2) / (z + 3) + 240;
          points.push({ x, y, z, arm, twinkle: points.length });
          if (px < lo) lo = px;
          if (px > hi) hi = px;
          if (py < top) top = py;
          if (py > bottom) bottom = py;
          theta += lineLength / Math.sqrt(rate * rate + factor * factor * theta * theta);
        }
      }

      const centerShift = (lo + hi) / 2;
      // Pretty deterministic twinkle phases / sizes per point.
      const rnd = mulberry32(0xC0FFEE);
      for (let i = 0; i < points.length; i += 1) {
        points[i].size = lerp(0.6, 1.35, rnd());
        points[i].phase = rnd() * TAU;
        points[i].freq = lerp(0.7, 1.9, rnd());
      }

      // Lights: 24 points spread over both spirals; alternate warm colours.
      const lightColors = ['amber', 'coral', 'ivory', 'frosted'];
      const lights = [];
      for (let i = 0; i < 24; i += 1) {
        const p = points[Math.floor(((i + 0.5) / 24) * points.length)];
        lights.push({
          x: p.x, y: p.y, z: p.z,
          color: lightColors[i % lightColors.length],
          phase: rnd() * TAU,
          size: lerp(1.9, 3.4, rnd()),
          period: lerp(2200, 4200, rnd()),
        });
      }

      // Star dust: a few four-point sparkles around the body.
      const sparkles = [];
      for (let i = 0; i < 12; i += 1) {
        const p = points[Math.floor(((i + 0.5) / 12) * points.length)];
        sparkles.push({ x: p.x, y: p.y, z: p.z, phase: rnd() * TAU, size: lerp(2.4, 4.6, rnd()) });
      }

      treeGeometryCache = { points, lights, sparkles, centerShift, top, bottom, width: hi - lo, height: bottom - top };
      return treeGeometryCache;
    }

    // ---- snow field --------------------------------------------------------

    const SNOW_SPECS = [
      { rMin: 0.45, rMax: 0.95, vMin: 12, vMax: 24, aMin: 0.18, aMax: 0.36, sMin: 2, sMax: 8, fMin: 0.45, fMax: 1.2 },
      { rMin: 1.0, rMax: 2.2, vMin: 24, vMax: 52, aMin: 0.42, aMax: 0.7, sMin: 4, sMax: 12, fMin: 0.5, fMax: 1.4 },
      { rMin: 2.3, rMax: 4.3, vMin: 52, vMax: 88, aMin: 0.1, aMax: 0.25, sMin: 6, sMax: 16, fMin: 0.3, fMax: 0.9 },
    ];

    function buildSnow(w, h, count, rand) {
      const flakes = [];
      for (let i = 0; i < count; i += 1) {
        const pick = rand();
        const layer = pick < 0.6 ? 0 : pick < 0.85 ? 1 : 2;
        const s = SNOW_SPECS[layer];
        flakes.push({
          layer,
          x: rand() * w,
          y: rand() * h,
          r: lerp(s.rMin, s.rMax, rand()),
          vy: lerp(s.vMin, s.vMax, rand()),
          alpha: lerp(s.aMin, s.aMax, rand()),
          sway: lerp(s.sMin, s.sMax, rand()),
          freq: lerp(s.fMin, s.fMax, rand()),
          phase: rand() * TAU,
          spin: (rand() - 0.5) * 0.7,
          rot: rand() * TAU,
          star: layer === 1 && rand() < 0.28,
        });
      }
      return flakes;
    }

    // ---- drawing -----------------------------------------------------------

    function drawStar(ctx, cx, cy, outer, inner, points, rotation) {
      ctx.beginPath();
      for (let i = 0; i < points * 2; i += 1) {
        const r = i % 2 === 0 ? outer : inner;
        const a = rotation + (i * Math.PI) / points;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    function ChristmasStage({ store }) {
      const enabled = React.useSyncExternalStore(store.subscribe, store.getSnapshot);
      const reduced = usePrefersReducedMotion();
      const canvasRef = React.useRef(null);

      React.useEffect(() => {
        if (!enabled) return undefined;
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const geom = buildTreeGeometry();
        let W = 0, H = 0, DPR = 1;
        let flakes = [];
        let quality = 1;
        let raf = 0;
        let last = 0;
        let slowStreak = 0;
        let dark = isDarkTheme();
        let killed = false;

        const rebuild = () => {
          const areaCount = Math.round(clamp((W * H) / 8000, 70, 260));
          const count = Math.max(40, Math.round(areaCount * quality));
          flakes = buildSnow(W, H, count, mulberry32(0x5EED1234 ^ (W * 31 + H * 17)));
        };

        const measure = () => {
          const w = Math.max(1, Math.round(window.innerWidth || document.documentElement.clientWidth || 1));
          const h = Math.max(1, Math.round(window.innerHeight || document.documentElement.clientHeight || 1));
          const d = Math.min(2, window.devicePixelRatio || 1);
          if (w === W && h === H && d === DPR) return false;
          W = w; H = h; DPR = d;
          canvas.width = Math.round(W * DPR);
          canvas.height = Math.round(H * DPR);
          canvas.style.width = W + 'px';
          canvas.style.height = H + 'px';
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          rebuild();
          return true;
        };

        // Compute where the tree can live without touching the conversation.
        const layout = () => {
          const baseH = Math.max(360, window.innerHeight || 900);
          const budgetH = Math.min(460, Math.max(280, baseH * 0.46));
          let gutter = 0;
          try {
            const card = document.querySelector('[data-composer-card]');
            if (card) {
              const r = card.getBoundingClientRect();
              if (r.width > 40) gutter = W - r.right;
            }
          } catch { /* ignore */ }
          if (gutter < 130) return null; // narrow window: snow only
          const usable = gutter - 40; // keep clear of the scrollbar track on the window edge
          const k = Math.min(1.35, usable / geom.width, budgetH / geom.height);
          if (k < 0.45) return null;
          const anchorCx = W - gutter / 2;
          const centerX = anchorCx - geom.centerShift * k;
          const bottomY = H - 96; // clear the round scroll-to-bottom control and footer row
          const topY = bottomY - geom.height * k;
          return { centerX, topY, k, bottomY };
        };

        const drawTree = (tSec, pal, lay) => {
          if (!lay) return;
          const { centerX: cx, topY, k } = lay;
          const ang = tSec * 0.055; // one turn about 114 s — barely perceptible, alive
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const project = (p) => {
            const rx = p.x * ca - p.z * sa;
            const rz = p.x * sa + p.z * ca;
            const denom = rz + 3;
            return { sx: cx + (360 * rx / denom) * k, sy: topY + (360 * (p.y - 2) / denom + 240) * k, depth: clamp((rz + 1) * 0.7 + 0.45, 0.2, 1) };
          };

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';

          // a very soft halo so the tree sits in the night instead of on it
          const halo = ctx.createRadialGradient(cx, topY + geom.height * k * 0.5, 0, cx, topY + geom.height * k * 0.5, geom.height * k * 0.6);
          halo.addColorStop(0, 'rgba(' + pal.halo + ',0.085)');
          halo.addColorStop(1, 'rgba(' + pal.halo + ',0)');
          ctx.fillStyle = halo;
          ctx.fillRect(cx - geom.height * k, topY, geom.height * k * 2, geom.height * k);

          // the point cloud
          for (let i = 0; i < geom.points.length; i += 1) {
            const p = geom.points[i];
            const q = project(p);
            const tw = 0.72 + 0.28 * Math.sin(tSec * p.freq * 1.8 + p.phase);
            ctx.globalAlpha = clamp(0.24 + 0.52 * q.depth, 0, 1) * tw;
            ctx.fillStyle = 'rgb(' + (p.arm === 0 ? pal.gold : pal.mint) + ')';
            ctx.beginPath();
            ctx.arc(q.sx, q.sy, p.size * k, 0, TAU);
            ctx.fill();
          }

          // 24 slow-breathing lights on the spirals
          for (let i = 0; i < geom.lights.length; i += 1) {
            if (quality < 1 && i % 2 === 1) continue;
            const l = geom.lights[i];
            const q = project(l);
            const breathe = 0.55 + 0.45 * Math.sin((tSec * 1000 / l.period) * TAU + l.phase);
            const rad = l.size * k * (0.86 + 0.3 * breathe);
            const g = ctx.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, rad * 3.5);
            g.addColorStop(0, 'rgba(' + pal[l.color] + ',0.55)');
            g.addColorStop(0.42, 'rgba(' + pal[l.color] + ',0.18)');
            g.addColorStop(1, 'rgba(' + pal[l.color] + ',0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(q.sx, q.sy, rad * 3.5, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgb(' + pal.ivory + ')';
            ctx.globalAlpha = 0.65 + 0.3 * breathe;
            ctx.beginPath();
            ctx.arc(q.sx, q.sy, Math.max(0.7, rad * 0.8), 0, TAU);
            ctx.fill();
          }

          // four-point star dust
          for (let i = 0; i < geom.sparkles.length; i += 1) {
            if (quality < 1 && i % 2 === 1) continue;
            const s = geom.sparkles[i];
            const q = project(s);
            const tw = Math.max(0, Math.sin(tSec * 0.9 + s.phase));
            if (tw < 0.25) continue;
            ctx.globalAlpha = (tw - 0.25) * 0.65;
            ctx.fillStyle = 'rgb(' + pal.ivory + ')';
            const sz = s.size * k * (0.6 + tw);
            ctx.beginPath();
            ctx.moveTo(q.sx, q.sy - sz); ctx.lineTo(q.sx + sz * 0.22, q.sy); ctx.lineTo(q.sx, q.sy + sz);
            ctx.lineTo(q.sx - sz * 0.22, q.sy); ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(q.sx - sz, q.sy); ctx.lineTo(q.sx, q.sy + sz * 0.22); ctx.lineTo(q.sx + sz, q.sy);
            ctx.lineTo(q.sx, q.sy - sz * 0.22); ctx.closePath();
            ctx.fill();
          }

          // topper: four-point star with halo
          const pulse = 0.75 + 0.25 * Math.sin(tSec * TAU / 2.8);
          const starX = cx;
          const starY = topY + 6 * k;
          const haloG = ctx.createRadialGradient(starX, starY, 0, starX, starY, 60 * k);
          haloG.addColorStop(0, 'rgba(' + pal.ivory + ',' + (0.22 * pulse).toFixed(3) + ')');
          haloG.addColorStop(0.4, 'rgba(' + pal.halo + ',' + (0.1 * pulse).toFixed(3) + ')');
          haloG.addColorStop(1, 'rgba(' + pal.halo + ',0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = haloG;
          ctx.beginPath(); ctx.arc(starX, starY, 60 * k, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgb(' + pal.ivory + ')';
          ctx.globalAlpha = 0.82 + 0.18 * pulse;
          drawStar(ctx, starX, starY, 15 * k * (0.92 + 0.08 * pulse), 3.8 * k, 4, 0);
          ctx.fill();
          drawStar(ctx, starX, starY, 8 * k, 2.2 * k, 4, Math.PI / 4);
          ctx.fill();

          // a quiet snow foot
          const footW = Math.min(geom.width * k * 0.55, W - cx - 24);
          const foot = ctx.createRadialGradient(cx, lay.bottomY, 0, cx, lay.bottomY, footW);
          foot.addColorStop(0, 'rgba(' + pal.snow + ',0.09)');
          foot.addColorStop(1, 'rgba(' + pal.snow + ',0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = foot;
          ctx.beginPath();
          ctx.ellipse(cx, lay.bottomY, footW, 10 * k, 0, 0, TAU);
          ctx.fill();

          ctx.restore();
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        };

        const drawSnow = (dt, tSec, pal) => {
          const wind = 8 + Math.sin(tSec * 0.13) * 5;
          const scale = clamp(Math.sqrt((W * H) / (1296 * 828)), 0.8, 1.25);
          for (let i = 0; i < flakes.length; i += 1) {
            const f = flakes[i];
            if (dt > 0) {
              f.y += f.vy * dt * scale;
              f.x += (wind * (0.35 + f.layer * 0.35) + Math.sin(tSec * f.freq + f.phase) * f.sway) * dt;
              f.rot += f.spin * dt;
              if (f.y > H + f.r * 3) { f.y = -f.r * 3; f.x = Math.random() * W; }
              if (f.x > W + 24) f.x -= W + 48;
              if (f.x < -24) f.x += W + 48;
            }
            ctx.globalAlpha = f.alpha * (pal.dark ? 1 : 0.8);
            ctx.fillStyle = 'rgb(' + pal.snow + ')';
            if (f.star) {
              // small six-armed flake for a minority of mid-layer flakes
              const a = f.rot;
              const r = f.r * 1.8;
              ctx.beginPath();
              ctx.moveTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
              ctx.lineTo(f.x - Math.cos(a) * r, f.y - Math.sin(a) * r);
              ctx.moveTo(f.x + Math.cos(a + 1.05) * r, f.y + Math.sin(a + 1.05) * r);
              ctx.lineTo(f.x - Math.cos(a + 1.05) * r, f.y - Math.sin(a + 1.05) * r);
              ctx.moveTo(f.x + Math.cos(a + 2.1) * r, f.y + Math.sin(a + 2.1) * r);
              ctx.lineTo(f.x - Math.cos(a + 2.1) * r, f.y - Math.sin(a + 2.1) * r);
              ctx.lineWidth = Math.max(0.55, f.r * 0.42);
              ctx.strokeStyle = 'rgb(' + pal.snow + ')';
              ctx.stroke();
            } else if (f.layer === 2) {
              // soft bokeh: a blurred disc, not a hard dot
              const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.4);
              g.addColorStop(0, 'rgba(' + pal.snow + ',' + f.alpha + ')');
              g.addColorStop(0.45, 'rgba(' + pal.snow + ',' + (f.alpha * 0.55) + ')');
              g.addColorStop(1, 'rgba(' + pal.snow + ',0)');
              ctx.fillStyle = g;
              ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.4, 0, TAU); ctx.fill();
            } else {
              ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        };

        const draw = (dt, now) => {
          const pal = palette(dark);
          ctx.clearRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          drawTree(now / 1000, pal, layout());
          drawSnow(dt, now / 1000, pal);
        };

        const restart = () => {
          if (killed) return;
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          last = 0;
          if (reduced) { draw(0, performance.now()); return; }
          const tick = (now) => {
            if (killed) return;
            raf = requestAnimationFrame(tick);
            if (document.hidden) { last = now; return; }
            const raw = last ? now - last : 16.7;
            last = now;
            const dt = Math.min(0.05, raw / 1000);
            // sustained low frame rate: quietly thin the crowd rather than stutter
            if (raw > 24) slowStreak += 1; else slowStreak = Math.max(0, slowStreak - 1);
            if (slowStreak > 90 && quality > 0.55) { quality = 0.55; slowStreak = 0; rebuild(); }
            draw(dt, now);
          };
          raf = requestAnimationFrame(tick);
        };

        measure();
        restart();

        const onResize = () => { if (measure()) { if (reduced) draw(0, performance.now()); } };
        window.addEventListener('resize', onResize);

        const mo = new MutationObserver(() => { dark = isDarkTheme(); if (reduced) draw(0, performance.now()); });
        try {
          mo.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class'] });
          mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        } catch { /* ignore */ }

        const onVisibility = () => { if (!document.hidden) last = 0; };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
          killed = true;
          if (raf) cancelAnimationFrame(raf);
          window.removeEventListener('resize', onResize);
          document.removeEventListener('visibilitychange', onVisibility);
          mo.disconnect();
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        };
      }, [enabled, reduced]);

      if (!enabled) return null;
      return h('canvas', {
        ref: canvasRef,
        'aria-hidden': true,
        'data-dsh-christmas-snowscape': 'stage',
        className: 'dsh-christmas-snowscape-stage',
        style: {
          position: 'fixed', left: 0, top: 0, width: '100vw', height: '100vh',
          pointerEvents: 'none', display: 'block', zIndex: 0,
        },
      });
    }

    // ---- composer pill -----------------------------------------------------

    function StarGlyph({ size }) {
      return h('svg', {
        width: size || 14, height: size || 14, viewBox: '0 0 16 16', 'aria-hidden': true,
        style: { display: 'block', flex: '0 0 auto' },
      },
        h('path', {
          d: 'M8 1.2 L9.7 6.3 L14.8 8 L9.7 9.7 L8 14.8 L6.3 9.7 L1.2 8 L6.3 6.3 Z',
          fill: 'currentColor',
        }));
    }

    function ChristmasToggle({ store, t }) {
      const enabled = React.useSyncExternalStore(store.subscribe, store.getSnapshot);
      const tr = t || ((key) => (STRINGS.zh[key] || key));
      const title = tr(enabled ? 'toggle.title.hide' : 'toggle.title.show');
      const action = tr(enabled ? 'toggle.hide' : 'toggle.show');
      return h('button', {
        type: 'button',
        className: 'dsh-christmas-snowscape-pill' + (enabled ? ' is-on' : ''),
        title,
        'aria-label': title,
        'aria-pressed': enabled,
        onMouseDown: (e) => { e.preventDefault(); },
        onClick: () => store.toggle(),
      }, h(StarGlyph, { size: 14 }), h('span', null, action));
    }

    // ---- settings card -----------------------------------------------------

    function ChristmasSettingsCard({ store, t }) {
      const enabled = React.useSyncExternalStore(store.subscribe, store.getSnapshot);
      const tr = t || ((key) => (STRINGS.zh[key] || key));
      return h('div', { className: 'dsh-christmas-snowscape-settings-row' },
        h('div', { className: 'dsh-christmas-snowscape-settings-copy' },
          h('div', { className: 'dsh-christmas-snowscape-settings-title' }, tr('settings.title')),
          h('div', { className: 'dsh-christmas-snowscape-settings-desc' }, tr('settings.desc'))),
        h('button', {
          type: 'button', role: 'switch', 'aria-checked': enabled,
          'aria-label': tr('settings.aria'),
          className: 'dsh-christmas-snowscape-switch' + (enabled ? ' is-on' : ''),
          onClick: () => store.toggle(),
        },
          h('span', { className: 'dsh-christmas-snowscape-switch-thumb', 'aria-hidden': true }),
          h('span', { className: 'dsh-christmas-snowscape-switch-label' }, tr(enabled ? 'settings.on' : 'settings.off'))
        )
      );
    }

    // ---- styles using only host theme tokens -------------------------------

    const STYLE_CSS = `
.dsh-christmas-snowscape-stage { z-index: 0; }
.dsh-christmas-snowscape-pill {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 8px;
  border: 0.5px solid transparent; border-radius: var(--dsw-radius-sm, 8px);
  background: transparent; color: var(--dsw-alias-label-secondary, #6b7280);
  font: inherit; font-size: 12.5px; font-weight: 500; line-height: 18px;
  white-space: nowrap; cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}
.dsh-christmas-snowscape-pill:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #111) 8%, transparent);
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-christmas-snowscape-pill.is-on { color: var(--dsw-alias-brand-primary, #b8860b); }
.dsh-christmas-snowscape-pill:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #b8860b); outline-offset: 2px; }
.dsh-christmas-snowscape-pill:not(.is-on) { opacity: 0.62; }

.dsh-christmas-snowscape-settings-row {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 14px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));
}
.dsh-christmas-snowscape-settings-copy { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.dsh-christmas-snowscape-settings-title { font-size: 14px; font-weight: 500; line-height: 22px; color: var(--dsw-alias-label-primary, inherit); }
.dsh-christmas-snowscape-settings-desc { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #888); }

.dsh-christmas-snowscape-switch {
  display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto;
  height: 26px; padding: 0 8px 0 4px;
  border: 0.5px solid var(--dsw-alias-border-l1, rgba(128,128,128,.28));
  border-radius: 999px; background: transparent;
  color: var(--dsw-alias-label-secondary, #666);
  font: inherit; font-size: 12px; line-height: 1; cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.dsh-christmas-snowscape-switch-thumb {
  width: 18px; height: 18px; border-radius: 50%;
  background: var(--dsw-alias-label-secondary, #888); opacity: .45;
  transition: transform 160ms ease, background-color 160ms ease, opacity 160ms ease;
}
.dsh-christmas-snowscape-switch.is-on { border-color: var(--dsw-alias-brand-primary, #b8860b); color: var(--dsw-alias-label-primary, inherit); }
.dsh-christmas-snowscape-switch.is-on .dsh-christmas-snowscape-switch-thumb { background: var(--dsw-alias-brand-primary, #b8860b); opacity: 1; }
.dsh-christmas-snowscape-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #b8860b); outline-offset: 2px; }
`;

    function installStyles(ctx) {
      if (typeof document === 'undefined') return;
      ctx.effect(() => {
        const tag = document.createElement('style');
        tag.dataset.plugin = PLUGIN_ID;
        tag.dataset.pluginCss = PLUGIN_ID + '/styles.css';
        tag.textContent = STYLE_CSS;
        document.head.appendChild(tag);
        return () => { tag.remove(); };
      });
    }

    return {
      name: PLUGIN_ID,
      inject: ['slots', 'locale'],
      apply(ctx) {
        const store = createStore();
        ctx.effect(() => ctx.locale.register(LOCALE_NS, STRINGS), 'dsh-christmas-snowscape: dictionaries');
        installStyles(ctx);

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'christmas-snowscape-stage',
          order: 60,
          inject: () => ({ store }),
        }, ChristmasStage));

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'christmas-snowscape-toggle',
          order: 20,
          locale: LOCALE_NS,
          inject: () => ({ store }),
        }, ChristmasToggle));

        ctx.slots.inject('settings.general.item', () => ctx.slots.register({
          name: 'settings.general.item',
          id: 'christmas-snowscape-settings',
          order: 90,
          locale: LOCALE_NS,
          inject: () => ({ store }),
        }, ChristmasSettingsCard));
      },
    };
  },
});
