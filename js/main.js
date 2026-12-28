/* ==========================================================================
   LOCNJOY — Main Script · Night Road Edition (vanilla JS, zero dependency)
   Modules : loader compteur · scroll inertiel · traînée de phares · magnétisme ·
             split/scramble text · marquee · canvas autoroute · flotte + modale ·
             réservation (email) · reveals · accordéons · avis · recherche ·
             mini-jeu Le Slalom · ligne médiane · easter egg
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const EUR = n => n.toLocaleString('fr-FR') + ' €';

  /* ======================================================================
     1. LOADER — compteur de vitesse : aiguille, arc, checks de départ
  ====================================================================== */
  const loader = $('#loader');
  const checks = ['Contrôle des niveaux', 'Pression des pneus', 'Plein d’essence', 'Clés en main'];

  // graduations du compteur
  (function buildTicks() {
    const g = $('#gaugeTicks');
    if (!g) return;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI - (i / 10) * Math.PI; // 180° -> 0°
      const x1 = 110 + Math.cos(a) * 78, y1 = 120 - Math.sin(a) * 78;
      const x2 = 110 + Math.cos(a) * 86, y2 = 120 - Math.sin(a) * 86;
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1);
      l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      g.appendChild(l);
    }
  })();

  const gaugeFill = $('#gaugeFill');
  const ARC_LEN = 283; // ≈ π * 90
  if (gaugeFill) {
    gaugeFill.style.strokeDasharray = ARC_LEN;
    gaugeFill.style.strokeDashoffset = ARC_LEN;
  }

  function runLoader() {
    if (!loader || loader.classList.contains('done')) return;
    const fill = $('#loaderFill'), count = $('#loaderCount'), check = $('#loaderCheck'), needle = $('#gaugeNeedle');
    const dur = RM ? 200 : 2100;
    const start = performance.now();
    (function tick(now) {
      const p = clamp((now - start) / dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      const pct = Math.round(e * 100);
      fill.style.width = pct + '%';
      count.textContent = pct;
      check.textContent = checks[clamp(Math.floor(e * checks.length), 0, checks.length - 1)];
      gaugeFill.style.strokeDashoffset = ARC_LEN * (1 - e);
      needle.style.transform = `rotate(${e * 180}deg)`;
      if (p < 1) requestAnimationFrame(tick);
      else finishLoader();
    })(start);
  }
  function finishLoader() {
    setTimeout(() => {
      loader.classList.add('done');
      document.body.classList.add('loaded');
      revealHero();
      setTimeout(() => loader.remove(), 1100);
    }, 220);
  }
  window.addEventListener('load', runLoader);
  setTimeout(() => { if (!document.body.classList.contains('loaded')) runLoader(); }, 700);

  /* ======================================================================
     2. SCROLL — glissé inertiel avec inclinaison (ordinateur), natif (mobile)
  ====================================================================== */
  /* Ordinateur : la page glisse et s'incline légèrement selon la vitesse, comme avant.
     Version allégée : la boucle ne tourne que pendant le mouvement, et rien n'est
     remesuré à chaque image (positions mesurées une fois, puis à chaque changement
     de mise en page). Téléphone et « mouvement réduit » : défilement natif. */
  const scrollEl = $('#scroll');
  const SMOOTH = !TOUCH && !RM && !!scrollEl;
  const EASE = 0.1;            // douceur du glissé (plus petit = plus glissant)
  let scrollCurrent = window.scrollY, velocity = 0, lastScrollAt = 0;
  const Scroll = {
    get y() { return scrollCurrent; },
    get v() { return SMOOTH || performance.now() - lastScrollAt < 120 ? velocity : 0; },
  };
  const scrollHooks = [];      // fonctions (y, v) appelées une fois par image pendant le défilement
  const measureHooks = [];     // fonctions appelées quand la mise en page change
  const pageTop = el => el.getBoundingClientRect().top + (SMOOTH ? scrollCurrent : window.scrollY);
  const runHooks = (y, v) => { for (const f of scrollHooks) f(y, v); };

  function initScroll() {
    const setHeight = () => { document.body.style.height = scrollEl.offsetHeight + 'px'; };
    let mq = false;
    const remeasure = () => {
      if (mq) return; mq = true;
      requestAnimationFrame(() => {
        mq = false;
        if (SMOOTH) setHeight();
        measureHooks.forEach(f => f());
        runHooks(scrollCurrent, velocity);
      });
    };

    if (SMOOTH) {
      Object.assign(scrollEl.style, { position: 'fixed', top: '0', left: '0', width: '100%', willChange: 'transform' });
      setHeight();
      let running = false;
      const render = () => {
        const target = window.scrollY;
        const prev = scrollCurrent;
        scrollCurrent += (target - scrollCurrent) * EASE;
        const done = Math.abs(target - scrollCurrent) < 0.1;
        if (done) scrollCurrent = target;
        velocity = done ? 0 : scrollCurrent - prev;
        const skew = clamp(velocity * 0.05, -2.5, 2.5);
        scrollEl.style.transform = `translate3d(0, ${(-scrollCurrent).toFixed(2)}px, 0) skewY(${skew.toFixed(3)}deg)`;
        runHooks(scrollCurrent, velocity);
        if (done) { running = false; document.documentElement.classList.toggle('is-scrolling', false); }
        else requestAnimationFrame(render);
      };
      window.addEventListener('scroll', () => {
        lastScrollAt = performance.now();
        if (!running) { running = true; document.documentElement.classList.toggle('is-scrolling', true); requestAnimationFrame(render); }
      }, { passive: true });
      new ResizeObserver(remeasure).observe(scrollEl);
    } else {
      let queued = false, idleTimer = 0;
      const frame = () => {
        queued = false;
        const y = window.scrollY;
        velocity = y - scrollCurrent;
        scrollCurrent = y;
        runHooks(y, velocity);
      };
      window.addEventListener('scroll', () => {
        lastScrollAt = performance.now();
        if (!queued) { queued = true; requestAnimationFrame(frame); }
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => { velocity = 0; runHooks(window.scrollY, 0); }, 140);
      }, { passive: true });
      new ResizeObserver(remeasure).observe(document.body);
    }
    window.addEventListener('resize', remeasure);
    window.addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    remeasure();
  }

  /* ---------- parallax (stickers) ---------- */
  const parallaxItems = [];
  function registerParallax() {
    if (RM) return;
    $$('[data-parallax]').forEach(el => {
      parallaxItems.push({ el, speed: parseFloat(el.dataset.parallax) || 0.1, mid: 0 });
    });
    measureHooks.push(() => {
      for (const p of parallaxItems) p.el.style.translate = '';
      for (const p of parallaxItems) { const r = p.el.getBoundingClientRect(); p.mid = r.top + window.scrollY + r.height / 2; }
    });
    scrollHooks.push(y => {
      const vh = innerHeight;
      for (const p of parallaxItems) {
        const center = p.mid - y - vh / 2;
        if (Math.abs(center) > vh * 1.5) continue;          // hors écran : rien à faire
        p.el.style.translate = `0 ${(-center * p.speed).toFixed(1)}px`;
      }
    });
  }

  /* ---------- tracés SVG dessinés au scroll ---------- */
  const drawItems = [];
  function registerDraw() {
    $$('[data-draw] path').forEach(path => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = '14 18';
      path.style.strokeDashoffset = len;
      drawItems.push({ path, len, svg: path.closest('svg'), top: 0, last: -1 });
    });
    measureHooks.push(() => { for (const d of drawItems) d.top = pageTop(d.svg); });
    scrollHooks.push(y => {
      const vh = innerHeight;
      for (const d of drawItems) {
        const prog = clamp((vh * 0.9 - (d.top - y)) / (vh * 0.9), 0, 1);
        if (prog === d.last) continue;
        d.last = prog;
        d.path.style.strokeDashoffset = d.len * (1 - prog);
      }
    });
  }

  /* ---------- animation qui ne tourne que si son élément est visible (et l'onglet ouvert) ---------- */
  function loopWhileVisible(el, step, threshold = 0) {
    let visible = false, running = false;
    const tick = () => {
      if (!visible || document.hidden) { running = false; return; }
      step();
      requestAnimationFrame(tick);
    };
    const start = () => { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(tick); } };
    new IntersectionObserver(es => { visible = es[0].isIntersecting; start(); }, { threshold }).observe(el);
    document.addEventListener('visibilitychange', start);
  }

  /* ======================================================================
     3. TRAÎNÉE DE PHARES — particules lumineuses derrière le curseur
  ====================================================================== */
  const trail = $('#trailCanvas');
  if (!TOUCH && trail && !RM) {
    const tctx = trail.getContext('2d');
    let tw, th, tdpr, pmx = innerWidth / 2, pmy = innerHeight / 2;
    const sparks = [];
    function sizeTrail() {
      tdpr = Math.min(devicePixelRatio || 1, 2);
      tw = trail.width = innerWidth * tdpr;
      th = trail.height = innerHeight * tdpr;
    }
    sizeTrail();
    window.addEventListener('resize', sizeTrail);

    window.addEventListener('pointermove', e => {
      const mx = e.clientX, my = e.clientY;
      const speed = Math.hypot(mx - pmx, my - pmy);
      const n = clamp(Math.floor(speed / 7), 0, 4);
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        sparks.push({
          x: lerp(pmx, mx, t) * tdpr,
          y: lerp(pmy, my, t) * tdpr,
          vx: (mx - pmx) * 0.06 * tdpr,
          vy: (my - pmy) * 0.06 * tdpr,
          r: (1.2 + Math.random() * 2.4) * tdpr,
          life: 1,
          decay: 0.02 + Math.random() * 0.03,
          red: Math.random() < 0.14,
        });
      }
      if (sparks.length > 180) sparks.splice(0, sparks.length - 180);
      pmx = mx; pmy = my;
      if (n && !trailOn) { trailOn = true; requestAnimationFrame(renderTrail); }
    });

    let trailOn = false;
    function renderTrail() {
      tctx.clearRect(0, 0, tw, th);
      if (!sparks.length) { trailOn = false; return; }   // plus rien à dessiner : la boucle s'arrête
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= p.decay;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.94; p.vy *= 0.94;
        const grad = tctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        const c = p.red ? '226, 61, 46' : '255, 169, 40';
        grad.addColorStop(0, `rgba(${c}, ${0.5 * p.life})`);
        grad.addColorStop(1, `rgba(${c}, 0)`);
        tctx.fillStyle = grad;
        tctx.beginPath();
        tctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
        tctx.fill();
      }
      requestAnimationFrame(renderTrail);
    }
  }

  /* ======================================================================
     4. MAGNÉTISME
  ====================================================================== */
  function makeMagnetic(scope = document) {
    if (TOUCH) return;
    $$('[data-magnetic]', scope).forEach(el => {
      if (el.dataset.magReady) return;
      el.dataset.magReady = '1';
      const strength = parseFloat(el.dataset.magnetic) || 0.35;
      let raf;
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * strength;
        const y = (e.clientY - r.top - r.height / 2) * strength;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { el.style.transform = `translate(${x}px, ${y}px)`; });
      });
      el.addEventListener('pointerleave', () => {
        cancelAnimationFrame(raf);
        el.style.transition = 'transform .5s cubic-bezier(.34,1.56,.64,1)';
        el.style.transform = 'translate(0,0)';
        setTimeout(() => (el.style.transition = ''), 500);
      });
    });
  }

  /* ======================================================================
     5. SPLIT TEXT — hero + scramble des titres
  ====================================================================== */
  $$('[data-char-line]').forEach(line => {
    const words = line.textContent.split(' ');
    line.textContent = '';
    words.forEach((word, wi) => {
      const w = document.createElement('span');
      w.className = 'word';
      [...word].forEach(ch => {
        const s = document.createElement('span');
        s.className = 'char';
        s.textContent = ch;
        w.appendChild(s);
      });
      line.appendChild(w);
      if (wi < words.length - 1) line.appendChild(document.createTextNode(' '));
    });
  });
  function revealHero() {
    $$('.hero-title .char').forEach((c, i) => {
      c.style.transition = 'transform 1s cubic-bezier(.16,1,.3,1)';
      c.style.transitionDelay = (i * 0.02) + 's';
      requestAnimationFrame(() => { c.style.transform = 'translateY(0) rotate(0)'; });
    });
    $$('.hero [data-reveal]').forEach((el, i) => {
      setTimeout(() => el.classList.add('in'), 500 + i * 120);
    });
  }

  const GLYPHS = '!<>-_\\/[]{}—=+*^?#§€@km/h';
  function scramble(el) {
    const final = el.dataset.text || el.textContent;
    el.dataset.text = final;
    const dur = 900, start = performance.now();
    const seeds = [...final].map(() => Math.random());
    (function tick(now) {
      const p = clamp((now - start) / dur, 0, 1);
      let out = '';
      for (let i = 0; i < final.length; i++) {
        if (p > i / final.length + 0.05) out += final[i];
        else if (final[i] === ' ') out += ' ';
        else out += GLYPHS[Math.floor((seeds[i] + p * 30) * GLYPHS.length) % GLYPHS.length];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = final;
    })(start);
  }

  /* ======================================================================
     6. MARQUEE — dérive + boost par vélocité de scroll
  ====================================================================== */
  const mTrack = $('#marqueeTrack');
  if (mTrack) {
    mTrack.innerHTML += mTrack.innerHTML + mTrack.innerHTML;
    let offset = 0, single = mTrack.scrollWidth / 3;
    measureHooks.push(() => { single = mTrack.scrollWidth / 3; });
    if (!RM) loopWhileVisible(mTrack, () => {
      offset -= 0.8 + Scroll.v * 0.3;
      if (-offset >= single) offset += single;
      if (offset > 0) offset -= single;
      mTrack.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
    });
  }

  /* ======================================================================
     7. HERO CANVAS — autoroute de nuit générative
     Route en perspective, marquage défilant, phares qui montent,
     feux rouges qui s'éloignent. Le pointeur "braque" le point de fuite.
  ====================================================================== */
  const road = $('#heroCanvas');
  if (road && !RM) {
    const ctx = road.getContext('2d');
    let w, h, dpr, t = 0;
    let vpx = 0.5, vpxTarget = 0.5; // point de fuite (0..1)
    const cars = []; // {p: 0..1 progression, lane: -1|1, speed, oncoming}

    function size() {
      dpr = Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2);
      w = road.width = road.offsetWidth * dpr;
      h = road.height = road.offsetHeight * dpr;
    }

    function spawnCar() {
      const oncoming = Math.random() < 0.5;
      cars.push({
        p: oncoming ? 0.02 : 1,
        lane: oncoming ? -1 : 1,
        speed: (0.0016 + Math.random() * 0.0022) * (oncoming ? 1 : -0.55),
        oncoming,
        drift: (Math.random() - 0.5) * 0.06,
      });
    }

    function frame() {
      t += 1;
      ctx.clearRect(0, 0, w, h);

      const horizon = h * 0.52;
      const vx = w * lerp(0.35, 0.65, vpx);
      vpx = lerp(vpx, vpxTarget, 0.04);

      // ciel : dégradé + étoiles discrètes
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#0B0F17');
      sky.addColorStop(1, '#131A28');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizon);
      ctx.fillStyle = 'rgba(232,228,216,.5)';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 8971) % 997) / 997 * w;
        const sy = ((i * 6329) % 613) / 613 * horizon * 0.85;
        const tw2 = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.01 + i));
        ctx.globalAlpha = 0.25 * tw2;
        ctx.fillRect(sx, sy, 1.6 * dpr, 1.6 * dpr);
      }
      ctx.globalAlpha = 1;

      // lueur de ville à l'horizon
      const glow = ctx.createRadialGradient(vx, horizon, 0, vx, horizon, w * 0.5);
      glow.addColorStop(0, 'rgba(255,169,40,.16)');
      glow.addColorStop(1, 'rgba(255,169,40,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // chaussée
      const roadHalfBottom = w * 0.42;
      ctx.fillStyle = '#10151F';
      ctx.beginPath();
      ctx.moveTo(vx, horizon);
      ctx.lineTo(w / 2 - roadHalfBottom, h);
      ctx.lineTo(w / 2 + roadHalfBottom, h);
      ctx.closePath();
      ctx.fill();

      // bords de chaussée
      ctx.strokeStyle = 'rgba(232,228,216,.22)';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(vx, horizon); ctx.lineTo(w / 2 - roadHalfBottom, h);
      ctx.moveTo(vx, horizon); ctx.lineTo(w / 2 + roadHalfBottom, h);
      ctx.stroke();

      // marquage central défilant (perspective)
      const scrollP = (t * 0.012) % 1;
      ctx.strokeStyle = 'rgba(255,169,40,.85)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        let p0 = ((i / 8) + scrollP) % 1;
        let p1 = p0 + 0.045;
        if (p1 > 1) continue;
        const y0 = horizon + Math.pow(p0, 2.2) * (h - horizon);
        const y1 = horizon + Math.pow(p1, 2.2) * (h - horizon);
        const x0 = lerp(vx, w / 2, Math.pow(p0, 2.2));
        const x1 = lerp(vx, w / 2, Math.pow(p1, 2.2));
        ctx.lineWidth = lerp(0.5, 7, Math.pow(p0, 2)) * dpr;
        ctx.globalAlpha = lerp(0.15, 0.9, p0);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // véhicules : paires de phares / feux arrière
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        c.p += c.speed;
        if (c.p > 1.05 || c.p < 0.01) { cars.splice(i, 1); continue; }
        const pp = Math.pow(clamp(c.p, 0, 1), 2.2);
        const y = horizon + pp * (h - horizon);
        const laneOff = (c.lane * (0.16 + c.drift)) * lerp(0, roadHalfBottom * 2, pp);
        const x = lerp(vx, w / 2, pp) + laneOff;
        const sep = lerp(1, 26, pp) * dpr;
        const r = lerp(0.6, 7, pp) * dpr;
        const col = c.oncoming ? '244, 240, 220' : '226, 61, 46';
        const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 7);
        halo.addColorStop(0, `rgba(${col}, .5)`);
        halo.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(x, y, r * 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(${col}, .95)`;
        ctx.beginPath(); ctx.arc(x - sep / 2, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + sep / 2, y, r, 0, Math.PI * 2); ctx.fill();
      }
      if (cars.length < 6 && Math.random() < 0.02) spawnCar();
    }

    size(); frame();
    loopWhileVisible(road, frame);
    for (let i = 0; i < 3; i++) spawnCar();
    window.addEventListener('resize', size);
    window.addEventListener('pointermove', e => { vpxTarget = e.clientX / innerWidth; });
  } else if (road) {
    // reduced motion : dégradé statique
    road.style.background = 'linear-gradient(to bottom, #0B0F17 50%, #131A28)';
  }

  /* ======================================================================
     8. LA FLOTTE — données, rendu, filtres, tilt, fallback d'images
  ====================================================================== */
  const SIL = {
    car: '<svg viewBox="0 0 120 44" aria-hidden="true"><path d="M6 30 Q8 18 24 16 L38 8 Q40 6 44 6 L70 6 Q76 6 80 10 L90 16 Q112 18 114 28 L114 30 Q114 33 110 33 L10 33 Q6 33 6 30 Z" fill="currentColor"/><circle cx="32" cy="33" r="6.5" fill="#10151F" stroke="currentColor" stroke-width="3"/><circle cx="90" cy="33" r="6.5" fill="#10151F" stroke="currentColor" stroke-width="3"/></svg>',
    van: '<svg viewBox="0 0 120 48" aria-hidden="true"><path d="M8 36 L8 12 Q8 8 12 8 L84 8 L102 18 Q112 20 112 30 L112 36 Q112 38 109 38 L11 38 Q8 38 8 36 Z" fill="currentColor"/><rect x="88" y="13" width="14" height="9" rx="2" fill="#10151F"/><circle cx="30" cy="38" r="7" fill="#10151F" stroke="currentColor" stroke-width="3"/><circle cx="92" cy="38" r="7" fill="#10151F" stroke="currentColor" stroke-width="3"/></svg>',
    moto: '<svg viewBox="0 0 120 52" aria-hidden="true"><circle cx="24" cy="38" r="12" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="96" cy="38" r="12" fill="none" stroke="currentColor" stroke-width="4"/><path d="M24 38 L44 20 L58 20 L52 12 L64 12 M44 20 L60 34 L84 34 L96 38 M60 34 L70 16 L88 16 L96 38" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  const FLEET = [
    { id: 'clio6', name: 'Clio 6 Esprit Alpine noir', cat: 'citadine', catLabel: 'Citadine · Boîte automatique', price: 120,
      imgs: ['01','02','03','04','05','06','07','08'].map(n => `images/clio-6-esprit-alpine/${n}.jpg`),
      sil: 'car', c1: '#12225E', c2: '#2E63D8', stamp: 'Coup de cœur',
      chips: ['5 places', 'Hybride essence', '160 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique E-Tech', Carburant: 'Hybride essence', Puissance: '160 ch', Coffre: '391 L', Consommation: '4,3 L/100', Caution: '1 500 €' } },
    { id: 'clio6gris', name: 'Clio 6 Esprit Alpine gris', cat: 'citadine', catLabel: 'Citadine · Boîte automatique', price: 120,
      imgs: ['01','02','03'].map(n => `images/clio-6-esprit-alpine-gris/${n}.jpg`),
      sil: 'car', c1: '#3A3F48', c2: '#A9AEB8', stamp: 'Coup de cœur',
      chips: ['5 places', 'Hybride essence', '160 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique E-Tech', Carburant: 'Hybride essence', Puissance: '160 ch', Coffre: '391 L', Consommation: '4,3 L/100', Caution: '1 500 €' } },
    { id: 'classea', name: 'Classe A Pack AMG', cat: 'citadine', catLabel: 'Compacte · Boîte automatique', price: 150,
      imgs: ['01','02','03','04'].map(n => `images/mercedes-classe-a-pack-amg/${n}.jpg`),
      sil: 'car', c1: '#23272E', c2: '#8E959F', stamp: 'Pack AMG',
      chips: ['5 places', 'Essence', '163 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique 7G DCT', Carburant: 'Essence', Puissance: '163 ch', Coffre: '355 L', Consommation: '6,2 L/100', Caution: '1 500 €' } },
    { id: 'golf8', name: 'Golf 8 R-Line', cat: 'citadine', catLabel: 'Compacte · Boîte automatique', price: 130,
      imgs: ['01','02','03','04','05','06'].map(n => `images/golf-8-r-line/${n}.jpg`),
      sil: 'car', c1: '#1F2E45', c2: '#4A7AB5', stamp: '',
      chips: ['5 places', 'Essence', '150 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique DSG7', Carburant: 'Essence', Puissance: '150 ch', Coffre: '380 L', Consommation: '5,9 L/100', Caution: '1 500 €' } },
    { id: 'clio5', name: 'Clio 5 E-Tech', cat: 'citadine', catLabel: 'Citadine · Boîte automatique', price: 80,
      imgs: ['01','02','03','04','05','06','07'].map(n => `images/clio-5-e-tech/${n}.jpg`),
      sil: 'car', c1: '#6E2B10', c2: '#E8712A', stamp: 'Hybride',
      chips: ['5 places', 'Hybride essence', '145 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique E-Tech', Carburant: 'Hybride essence', Puissance: '145 ch', Coffre: '301 L', Consommation: '4,1 L/100', Caution: '1 000 €' } },
    { id: 'megane4', name: 'Mégane 4 Intense', cat: 'citadine', catLabel: 'Compacte · Boîte automatique', price: 60,
      imgs: ['01','02','03','04','05'].map(n => `images/megane-4-intense/${n}.jpg`),
      sil: 'car', c1: '#4A1220', c2: '#B03A52', stamp: '',
      chips: ['5 places', 'Essence', '140 ch'],
      specs: { Places: '5', 'Boîte': 'Automatique EDC', Carburant: 'Essence', Puissance: '140 ch', Coffre: '434 L', Consommation: '6,0 L/100', Caution: '800 €' } },
    /* ---- citadines petit budget, caution 300 € ---- */
    { id: 'ds3', name: 'Citroën DS3', cat: 'citadine', catLabel: 'Citadine · Boîte manuelle', price: 50,
      imgs: ['01','02','03','04','05','06'].map(n => `images/citroen-ds3-hdi-112/${n}.jpg`),
      sil: 'car', c1: '#3A1420', c2: '#7A8290', stamp: 'Caution 300 €', budget: true,
      chips: ['5 places', 'Diesel', '112 ch'],
      specs: { Places: '5', 'Boîte': 'Manuelle 6 vitesses', Carburant: 'Diesel', Puissance: '112 ch', Coffre: '285 L', Consommation: '4,2 L/100', Caution: '300 €' } },
    { id: 'p208', name: 'Peugeot 208', cat: 'citadine', catLabel: 'Citadine · Boîte manuelle', price: 50,
      imgs: ['01','02','03','04','05'].map(n => `images/peugeot-208/${n}.jpg`),
      sil: 'car', c1: '#0E1116', c2: '#4A5160', stamp: 'Caution 300 €', budget: true,
      chips: ['5 places', 'Essence', '82 ch'],
      specs: { Places: '5', 'Boîte': 'Manuelle 5 vitesses', Carburant: 'Essence', Puissance: '82 ch', Coffre: '285 L', Consommation: '4,5 L/100', Caution: '300 €' } },
    { id: 'twingo3', name: 'Twingo 3', cat: 'citadine', catLabel: 'Citadine · Boîte manuelle', price: 50,
      imgs: ['01','02','03','04','05'].map(n => `images/renault-twingo-3/${n}.jpg`),
      sil: 'car', c1: '#121212', c2: '#B32630', stamp: 'Caution 300 €', budget: true,
      chips: ['4 places', 'Essence', '69 ch'],
      specs: { Places: '4', 'Boîte': 'Manuelle 5 vitesses', Carburant: 'Essence', Puissance: '69 ch', Coffre: '219 L', Consommation: '4,5 L/100', Caution: '300 €' } },
    { id: 'fiat500', name: 'Fiat 500', cat: 'citadine', catLabel: 'Citadine · Boîte manuelle', price: 50,
      imgs: ['01','02','03','04'].map(n => `images/fiat-500/${n}.jpg`),
      sil: 'car', c1: '#3B3833', c2: '#8C857A', stamp: 'Caution 300 €', budget: true,
      chips: ['4 places', 'Essence', '85 ch'],
      specs: { Places: '4', 'Boîte': 'Manuelle 5 vitesses', Carburant: 'Essence', Puissance: '85 ch', Coffre: '185 L', Consommation: '4,0 L/100', Caution: '300 €' } },
    { id: 'smart', name: 'Smart fortwo', cat: 'citadine', catLabel: 'Citadine · Boîte automatique', price: 50,
      imgs: ['01'].map(n => `images/smart-fortwo/${n}.jpg`),
      sil: 'car', c1: '#2E3036', c2: '#9A9DA3', stamp: 'Caution 300 €', budget: true,
      chips: ['2 places', 'Essence', '61 ch'],
      specs: { Places: '2', 'Boîte': 'Robotisée 6 vitesses', Carburant: 'Essence', Puissance: '61 ch', Coffre: '150 L', Consommation: '4,7 L/100', Caution: '300 €' } },
  ];

  const fleetGrid = $('#fleetGrid');
  const fleetEmpty = $('#fleetEmpty');
  const byId = id => FLEET.find(v => v.id === id);

  /* ---- gammes, filtres et tri ---- */
  const isBudget = v => v.budget === true;
  // une boîte robotisée (Smart) se conduit sans embrayage : elle compte comme automatique
  const isAuto = v => /^(Automatique|Robotisée)/.test(v.specs['Boîte']);
  const FILTERS = [
    ['all', 'Toutes', () => true],
    ['premium', 'Premium', v => !isBudget(v)],
    ['budget', 'Petit budget', isBudget],
    ['auto', 'Automatique', isAuto],
    ['manuelle', 'Manuelle', v => !isAuto(v)],
  ];
  const matches = (v, cat) => (FILTERS.find(f => f[0] === cat) || FILTERS[0])[2](v);
  const GROUPS = [
    { id: 'premium', num: '01', title: 'Citadine premium', sub: 'Boîte automatique · caution de 800 à 1 500 €', test: v => !isBudget(v) },
    { id: 'budget', num: '02', title: 'Petit budget', sub: 'Boîte manuelle ou automatique · caution de 300 €', test: isBudget },
  ];
  const priceRange = list => {
    const p = list.map(v => v.price), lo = Math.min(...p), hi = Math.max(...p);
    return lo === hi ? `${lo} €/j` : `de ${lo} à ${hi} €/j`;
  };
  const ICON_PREV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const two = n => String(n).padStart(2, '0');

  /* ---- galerie photo : cartes (diaporama) et fiche (grande galerie) ---- */
  function mediaHTML(v, mode) {
    const list = v.imgs || [];
    const slides = list.map((src, i) =>
      `<img class="card-img" ${i === 0 ? `src="${src}"` : `data-src="${src}"`} alt="Location ${v.name} à Paris, ${v.catLabel.toLowerCase()}, photo ${i + 1}"${i === 0 && mode === 'card' ? ' loading="lazy"' : ''} draggable="false">`).join('');
    const ui = list.length > 1 ? `
      <button class="gal-arrow prev" type="button" aria-label="Photo précédente">${ICON_PREV}</button>
      <button class="gal-arrow next" type="button" aria-label="Photo suivante">${ICON_NEXT}</button>
      <span class="gal-count"><b>01</b> / ${two(list.length)}</span>
      <span class="gal-bars">${list.map((_, i) => `<button type="button" aria-label="Voir la photo ${i + 1}"><i></i></button>`).join('')}</span>` : '';
    return `<div class="card-fallback" style="--c1:${v.c1};--c2:${v.c2}">${SIL[v.sil]}<span>${v.name}</span></div>
      <div class="gal-track">${slides}</div>${ui}`;
  }

  function gallery(media, opts = {}) {
    const track = $('.gal-track', media);
    let slides = $$('.card-img', track);
    let idx = 0;
    let manual = !opts.auto || RM;
    if (manual) media.classList.add('is-manual');
    const load = img => { if (img && img.dataset.src) { img.src = img.dataset.src; img.removeAttribute('data-src'); } };
    const bars = () => $$('.gal-bars button', media);

    function paint() {
      track.style.transform = `translateX(${-idx * 100}%)`;
      slides.forEach((s, i) => s.classList.toggle('is-on', i === idx));
      bars().forEach((b, i) => {
        b.classList.toggle('done', i < idx);
        b.classList.toggle('on', i === idx);
        b.setAttribute('aria-current', i === idx ? 'true' : 'false');
      });
      const on = bars()[idx] && $('i', bars()[idx]);
      if (on) { on.style.animation = 'none'; void on.offsetWidth; on.style.animation = ''; }   // relance la barre
      const c = $('.gal-count b', media);
      if (c) c.textContent = two(idx + 1);
      if (opts.onChange) opts.onChange(idx);
    }
    function go(n, byUser) {
      if (slides.length < 2) return;
      if (byUser && !manual) { manual = true; media.classList.add('is-manual'); }
      idx = (n + slides.length) % slides.length;
      load(slides[idx]); load(slides[(idx + 1) % slides.length]);
      paint();
    }
    // la barre qui se remplit donne le tempo : quand elle est pleine, photo suivante
    media.addEventListener('animationend', e => {
      if (!manual && e.target.parentElement && e.target.parentElement.classList.contains('on')) go(idx + 1);
    });
    $$('.gal-bars button', media).forEach((b, i) => b.addEventListener('click', e => { e.stopPropagation(); go(i, true); }));
    const prev = $('.gal-arrow.prev', media), next = $('.gal-arrow.next', media);
    if (prev) prev.addEventListener('click', e => { e.stopPropagation(); go(idx - 1, true); });
    if (next) next.addEventListener('click', e => { e.stopPropagation(); go(idx + 1, true); });

    slides.forEach(img => {
      const done = () => img.classList.add('loaded');
      img.addEventListener('load', done);
      img.addEventListener('error', () => {   // photo manquante : on la retire sans rien casser
        const k = slides.indexOf(img);
        img.remove();
        const b = bars()[k]; if (b) b.remove();
        slides = $$('.card-img', track);
        const total = $('.gal-count', media);
        if (total) total.innerHTML = `<b>${two(Math.min(idx, slides.length - 1) + 1)}</b> / ${two(slides.length)}`;
        if (slides.length < 2) $$('.gal-arrow, .gal-count, .gal-bars', media).forEach(el => el.remove());
        idx = Math.max(0, Math.min(idx, slides.length - 1));
        paint();
      });
      if (img.complete && img.naturalWidth > 0) done();
    });

    if (opts.swipe) {   // glisser au doigt (fiche) : sur les cartes, le geste fait défiler la rangée
      let x0 = null, y0 = 0;
      media.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
      media.addEventListener('pointerup', e => {
        if (x0 === null) return;
        const dx = e.clientX - x0, dy = e.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { media.dataset.swiped = '1'; go(idx + (dx < 0 ? 1 : -1), true); }
      });
    }
    if (opts.auto) {   // pause hors écran ; on précharge la photo suivante quand la carte arrive
      new IntersectionObserver(es => {
        const vis = es[0].isIntersecting;
        media.classList.toggle('is-paused', !vis);
        if (vis) load(slides[(idx + 1) % slides.length]);
      }, { threshold: 0.15 }).observe(media);
    }
    paint();
    return { go, get index() { return idx; }, get count() { return slides.length; } };
  }

  function cardHTML(v, i) {
    return `
      <article class="card" data-tilt data-id="${v.id}" data-cat="${v.cat}">
        <div class="card-media" style="--dur:${(3.8 + (i % 4) * 0.35).toFixed(2)}s">${mediaHTML(v, 'card')}
          ${v.stamp ? `<span class="card-stamp${/V8|Légende|Caution 300/.test(v.stamp) ? ' red' : ''}">${v.stamp}</span>` : ''}
        </div>
        <div class="card-foot">
          <h4>${v.name}</h4>
          <span class="card-cat">${v.catLabel}</span>
          <ul class="card-specs">${v.chips.map(c => `<li>${c}</li>`).join('')}</ul>
          <div class="card-price">
            <b>${v.price}<small> €/j</small></b>
            <button class="card-more" data-open="${v.id}">Fiche &amp; réservation</button>
          </div>
        </div>
      </article>`;
  }

  function renderFleet() {
    if (!fleetGrid) return;
    let n = 0;
    fleetGrid.innerHTML = GROUPS.map(g => {
      const list = FLEET.filter(g.test);
      return `
      <section class="fleet-group is-${g.id}" data-group="${g.id}" aria-labelledby="grp-${g.id}">
        <header class="group-head">
          <span class="group-num">Gamme ${g.num}</span>
          <h3 class="group-title" id="grp-${g.id}">${g.title}</h3>
          <p class="group-sub">${g.sub}</p>
          <span class="group-meta"><b class="group-n">${plural(list.length, 'voiture')}</b> · <span class="group-price">${priceRange(list)}</span></span>
        </header>
        <div class="fleet-row">${list.map(v => cardHTML(v, n++)).join('')}</div>
        <p class="row-hint" aria-hidden="true">Glissez pour voir toutes les voitures <span>→</span></p>
      </section>`;
    }).join('');

    $$('.card', fleetGrid).forEach(card => {
      const v = byId(card.dataset.id);
      const media = $('.card-media', card);
      const gal = gallery(media, { auto: true });
      // photo : sur ordinateur, un clic ouvre la fiche ; au doigt, gauche / droite change de photo, le centre ouvre la fiche
      media.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        const r = media.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
        if (TOUCH && gal.count > 1 && x < 0.3) return gal.go(gal.index - 1, true);
        if (TOUCH && gal.count > 1 && x > 0.7) return gal.go(gal.index + 1, true);
        openModal(v.id, gal.index);
      });
      $('.card-more', card).addEventListener('click', () => openModal(v.id, gal.index));
    });
    wireTilt(fleetGrid);
    $$('.card', fleetGrid).forEach((card, i) => {
      card.classList.add('is-entering');
      setTimeout(() => card.classList.remove('is-entering'), 60 + i * 55);
    });
    renderFilters();
  }

  /* ---------- filtres et tri ---------- */
  let activeCat = 'all';
  const filtersEl = $('#filters');
  function renderFilters() {
    if (!filtersEl) return;
    filtersEl.innerHTML = FILTERS.map(([id, label, test]) =>
      `<button class="chip${id === activeCat ? ' is-on' : ''}" data-cat="${id}" role="tab" aria-selected="${id === activeCat}">${label}<sup>${FLEET.filter(test).length}</sup></button>`).join('');
    $$('.chip', filtersEl).forEach(chip => chip.addEventListener('click', () => applyFilter(chip.dataset.cat)));
  }
  function applyFilter(cat) {
    activeCat = FILTERS.some(f => f[0] === cat) ? cat : 'all';
    $$('#filters .chip').forEach(c => {
      const on = c.dataset.cat === activeCat;
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-selected', on);
    });
    let visible = 0;
    $$('.fleet-group', fleetGrid).forEach(group => {
      const shown = [];
      $$('.card', group).forEach(card => {
        const v = byId(card.dataset.id);
        const show = matches(v, activeCat);
        if (show) { shown.push(v); visible++; }
        if (show && card.style.display === 'none') {
          card.style.display = '';
          card.classList.add('is-entering');
          requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('is-entering')));
        } else if (!show) {
          card.style.display = 'none';
        }
      });
      group.hidden = !shown.length;
      if (shown.length) {
        $('.group-n', group).textContent = plural(shown.length, 'voiture');
        $('.group-price', group).textContent = priceRange(shown);
      }
      const row = $('.fleet-row', group);
      if (row) row.scrollLeft = 0;
    });
    if (fleetEmpty) fleetEmpty.hidden = visible > 0;
  }
  const sortEl = $('#fleetSort');
  if (sortEl) sortEl.addEventListener('change', () => {
    const mode = sortEl.value;
    const rank = id => FLEET.findIndex(v => v.id === id);
    $$('.fleet-row', fleetGrid).forEach(row => {
      const cards = $$('.card', row).sort((a, b) => {
        const va = byId(a.dataset.id), vb = byId(b.dataset.id);
        if (mode === 'asc') return va.price - vb.price || rank(va.id) - rank(vb.id);
        if (mode === 'desc') return vb.price - va.price || rank(va.id) - rank(vb.id);
        return rank(va.id) - rank(vb.id);
      });
      cards.forEach(c => row.appendChild(c));
      row.scrollLeft = 0;
    });
    // prix croissant : le petit budget passe en premier
    const groups = $$('.fleet-group', fleetGrid);
    const order = mode === 'asc' ? ['budget', 'premium'] : ['premium', 'budget'];
    order.forEach(id => { const g = groups.find(x => x.dataset.group === id); if (g) fleetGrid.appendChild(g); });
  });

  /* ---------- tilt 3D ---------- */
  function wireTilt(scope) {
    if (TOUCH) return;
    $$('[data-tilt]', scope).forEach(card => {
      const media = $('.card-media', card);
      if (!media) return;
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        media.style.transform = `perspective(900px) rotateY(${px * 8}deg) rotateX(${-py * 8}deg)`;
      });
      card.addEventListener('pointerleave', () => {
        media.style.transition = 'transform .6s cubic-bezier(.34,1.56,.64,1)';
        media.style.transform = '';
        setTimeout(() => (media.style.transition = ''), 600);
      });
    });
  }

  /* ======================================================================
     9. RÉSERVATION — extras, dates et heures, modale, formulaire, envoi email
  ====================================================================== */
  /* Les demandes sont envoyées par email via FormSubmit (aucun serveur à gérer).
     À la toute première demande, FormSubmit envoie à cette adresse un email
     « Activate Form » : cliquez une fois sur le lien pour activer la réception. */
  const BOOKING_EMAIL = 'locnjoy75@gmail.com';
  const BOOKING_ENDPOINT = `https://formsubmit.co/ajax/${BOOKING_EMAIL}`;
  const AGENCY = 'Agence · 42 Allée Albert Girard, Aubervilliers';
  const PHONE = '07 66 69 71 51';

  /* Extras : changez librement le nom et le prix.
     per : 'jour' = facturé par jour · 'forfait' = facturé une seule fois. */
  const EXTRAS = [
    { id: 'plein', name: 'Plein fait au départ (à rendre plein)', price: 0, per: 'forfait' },
    { id: 'lavage', name: 'Retour sans lavage', price: 20, per: 'forfait' },
  ];

  /* ---- dates et heures (toujours en heure locale) ---- */
  const pad = n => String(n).padStart(2, '0');
  const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => isoDay(new Date());
  const addDaysISO = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return isoDay(d); };
  const at = (date, time) => (date ? new Date(`${date}T${time || '10:00'}`) : null);
  const fmtDT = d => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    + ` à ${pad(d.getHours())}h${pad(d.getMinutes())}`;
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

  /* créneaux de l'agence : 7h à 22h, toutes les 30 min */
  const TIMES = [];
  for (let m = 7 * 60; m <= 22 * 60; m += 30) TIMES.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  $$('.time-sel').forEach(sel => {
    sel.innerHTML = TIMES.map(t => `<option value="${t}"${t === '10:00' ? ' selected' : ''}>${t.replace(':', 'h')}</option>`).join('');
  });

  /* durée facturée : tranches de 24 h entamées (1 h de tolérance) */
  function rentalDays(from, to) {
    if (!from || !to || to <= from) return 0;
    const hours = Math.round((to - from) / 3600000);
    return Math.max(1, Math.ceil((hours - 1) / 24));
  }

  /* Grille tarifaire Loc'N'Joy : prix TOTAL pour 24 h, 48 h, 72 h, 5 jours, 7 jours, 1 mois.
     Entre deux durées de la grille, le prix est calculé au prorata entre les deux ;
     au-delà d'un mois, au prorata du prix mensuel. Voitures absentes de la grille :
     prix/jour, −10 % dès 7 jours (ancien calcul). */
  const GRID_DAYS = [1, 2, 3, 5, 7, 30];
  const SMALL = [50, 100, 90, 170, 220, 820];
  const GRID = {
    classea:   [150, 300, 400, 450, 650, 2300],
    clio6:     [120, 240, 330, 400, 550, 2000],
    clio6gris: [120, 240, 330, 400, 550, 2000],
    clio5:     [80, 160, 240, 350, 450, 1700],
    smart:     [50, 100, 120, 200, 250, 900],
    p208: SMALL, twingo3: SMALL, fiat500: SMALL, ds3: SMALL,
  };
  function gridPrice(row, days) {
    if (days >= 30) return Math.round(row[5] * days / 30);
    for (let i = 0; i < GRID_DAYS.length - 1; i++) {
      const a = GRID_DAYS[i], b = GRID_DAYS[i + 1];
      if (days <= b) return Math.round(row[i] + (row[i + 1] - row[i]) * (days - a) / (b - a));
    }
    return row[5];
  }
  function estimate(v, days, ids) {
    days = Math.max(1, days);
    const row = GRID[v.id];
    const discount = !row && days >= 7 ? 0.10 : 0;
    const base = row ? gridPrice(row, days) : Math.round(v.price * days * (1 - discount));
    const extras = EXTRAS.filter(x => ids.includes(x.id))
      .reduce((sum, x) => sum + x.price * (x.per === 'jour' ? days : 1), 0);
    return { grid: !!row, discount, base, extras, total: base + extras };
  }
  const extraNames = ids => EXTRAS.filter(x => ids.includes(x.id)).map(x => x.name);
  const extrasHTML = name => EXTRAS.map(x =>
    `<label><input type="checkbox" name="${name}" value="${x.id}"> <span>${esc(x.name)}</span> <em>${x.price ? `+${x.price}&nbsp;€${x.per === 'jour' ? '/j' : ''}` : 'Gratuit'}</em></label>`).join('');
  const noCaution = v => v.budget === true;   // gamme petit budget (caution 300 €)

  const modal = $('#modal');
  const book = $('#book');
  let currentVehicle = null, lastFocus = null;
  let pendingDays = 0;   // durée choisie dans la fiche, appliquée dès qu'une date de départ est saisie

  /* ---- la demande est aussi enregistrée sur le serveur du site (espace particulier / admin) ---- */
  async function saveOnline(entry) {
    if (location.protocol === 'file:') return false;
    try {
      const res = await fetch('api/index.php?a=reserve', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-LNJ': '1' },
        body: JSON.stringify(entry),
      });
      const data = await res.json().catch(() => ({}));
      return res.ok && data.ok === true;
    } catch (_) { return false; }
  }

  /* ---------- modale véhicule + calculateur ---------- */
  let modalGal = null;
  function openModal(id, start = 0) {
    const v = FLEET.find(x => x.id === id);
    if (!v || !modal) return;
    currentVehicle = v;
    lastFocus = document.activeElement;
    // grande galerie : photo principale (flèches, glisser, clavier) + miniatures
    const imgs = v.imgs || [];
    $('#modalMedia').innerHTML = `<div class="gal-main">${mediaHTML(v, 'modal')}</div>` + (imgs.length > 1
      ? `<div class="gal-thumbs">${imgs.map((src, i) => `<button type="button" aria-label="Photo ${i + 1}"><img src="${src}" alt="" loading="lazy"></button>`).join('')}</div>` : '');
    const thumbs = $$('.gal-thumbs button', modal);
    modalGal = gallery($('.gal-main', modal), {
      swipe: true,
      onChange: i => thumbs.forEach((t, k) => {
        t.classList.toggle('on', k === i);
        if (k === i) { const row = t.parentElement; row.scrollTo({ left: t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' }); }
      }),
    });
    thumbs.forEach((t, k) => t.addEventListener('click', () => modalGal.go(k, true)));
    if (start) modalGal.go(start, true);
    $('#modalCat').textContent = v.catLabel;
    $('#modalTitle').textContent = v.name;
    $('#modalSpecs').innerHTML = Object.entries(v.specs)
      .map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`).join('');
    const b = book ? readBooking() : null;
    $('#calcDays').value = clamp((b && b.days) || pendingDays || 3, 1, 30);
    const chosen = b ? b.extras : [];
    $$('#calcOpts input').forEach(i => (i.checked = chosen.includes(i.value)));
    updateCalc();
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    $('#modalClose').focus();
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus) lastFocus.focus();
  }
  function updateCalc() {
    if (!currentVehicle) return;
    const days = parseInt($('#calcDays').value, 10);
    $('#calcDaysOut').textContent = plural(days, 'jour');
    const e = estimate(currentVehicle, days, $$('#calcOpts input:checked').map(i => i.value));
    $('#calcDetail').textContent =
      (e.grid ? `Tarif ${plural(days, 'jour')} : ${EUR(e.base)}`
              : `${currentVehicle.price} € × ${days} j` + (e.discount ? ' avec remise 10 %' : '')) +
      (e.extras ? ` + extras ${e.extras} €` : '');
    $('#calcTotal').textContent = EUR(e.total);
  }
  if (modal) {
    $('#calcOpts').innerHTML = extrasHTML('m-extra');
    $('#modalClose').addEventListener('click', closeModal);
    $('#modalBackdrop').addEventListener('click', closeModal);
    window.addEventListener('keydown', e => {
      if (modal.hidden) return;
      if (e.key === 'Escape') closeModal();
      if (modalGal && e.target.type !== 'range' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) modalGal.go(modalGal.index + (e.key === 'ArrowRight' ? 1 : -1), true);
    });
    $('#calcDays').addEventListener('input', updateCalc);
    $$('#calcOpts input').forEach(i => i.addEventListener('change', updateCalc));
    $('#modalBook').addEventListener('click', () => {
      const v = currentVehicle;
      const days = parseInt($('#calcDays').value, 10);
      if (book) {
        $('#bk-car').value = v.id;
        const ids = $$('#calcOpts input:checked').map(i => i.value);
        $$('#bk-extras input').forEach(i => (i.checked = ids.includes(i.value)));
        const from = $('#bk-from');
        if (from.value) {
          $('#bk-to').value = addDaysISO(from.value, days);
          $('#bk-to-t').value = $('#bk-from-t').value;
          pendingDays = 0;
        } else {
          pendingDays = days;
        }
        showBookingForm();
        updateSummary();
      }
      closeModal();
      scrollToId('#reserver');
      showToast(`<b>${esc(v.name)}</b> ajoutée à votre demande. Choisissez vos dates ci-dessous.`);
    });
  }

  /* ---------- formulaire de réservation ---------- */
  function readBooking() {
    const v = FLEET.find(x => x.id === $('#bk-car').value) || null;
    const placeEl = $('input[name="place"]:checked', book);
    const from = at($('#bk-from').value, $('#bk-from-t').value);
    const to = at($('#bk-to').value, $('#bk-to-t').value);
    return {
      v,
      place: placeEl ? placeEl.value : 'agence',
      address: $('#bk-addr').value.trim(),
      ret: ($('input[name="ret"]:checked', book) || {}).value || 'same',
      retAddress: $('#bk-ret-addr').value.trim(),
      retKm: $('#bk-ret-km').value,
      from, to,
      days: rentalDays(from, to),
      extras: $$('#bk-extras input:checked').map(i => i.value),
    };
  }
  /* retour à une autre adresse : prix selon la distance depuis l'agence (45 km maximum) */
  const RETURN_FEES = { '10': [20, 'moins de 10 km'], '20': [40, 'de 10 à 20 km'], '45': [50, 'de 20 à 45 km'] };
  const returnFee = b => (b.ret === 'autre' && RETURN_FEES[b.retKm] ? RETURN_FEES[b.retKm][0] : 0);
  const returnLabel = b => {
    if (b.ret !== 'autre') return 'Même lieu qu\'au départ';
    const f = RETURN_FEES[b.retKm];
    return `Autre adresse${b.retAddress ? ' : ' + b.retAddress : ' (à indiquer)'}${f ? ` · ${f[1]} · +${f[0]} €` : ''}`;
  };
  const bookingTotal = b => estimate(b.v, b.days, b.extras).total + returnFee(b);
  const placeLabel = b => (b.place === 'livraison'
    ? `Livraison${b.address ? ' : ' + b.address : ' (adresse à indiquer)'}`
    : AGENCY);

  function updateSummary() {
    if (!book) return;
    const b = readBooking();
    const names = extraNames(b.extras);
    const rows = [
      ['Véhicule', b.v ? `${b.v.name} · ${b.v.price} €/j · caution ${b.v.specs.Caution}` : 'À choisir'],
      ['Départ', placeLabel(b)],
      ['Retour', returnLabel(b)],
      ['Période', b.from && b.to && b.days ? `${fmtDT(b.from)} → ${fmtDT(b.to)}` : 'À choisir'],
      ['Durée', b.days ? plural(b.days, 'jour') : '—'],
      ['Extras', names.length ? names.join(', ') : 'Aucun'],
    ];
    const total = b.v && b.days ? bookingTotal(b) : null;
    $('#bk-summary').innerHTML = `
      <dl>${rows.map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`).join('')}</dl>
      <div class="bk-total"><span>Estimation</span><b>${total !== null ? EUR(total) : '—'}</b></div>
      <p class="bk-note">Estimation indicative${b.place === 'livraison' ? ', hors frais de livraison' : ''}. Le tarif définitif est confirmé par l'agence.</p>`;
  }

  function showBookingForm() {
    if (!book) return;
    book.hidden = false;
    $('#bk-done').hidden = true;
  }

  function showError(html) {
    const box = $('#bk-error');
    box.innerHTML = html;
    box.hidden = !html;
  }

  if (book) {
    const carSel = $('#bk-car');
    const groups = [
      ['Citadine premium', FLEET.filter(v => !noCaution(v))],
      ['Citadine petit budget · caution 300 €', FLEET.filter(noCaution)],
    ];
    carSel.innerHTML = '<option value="">Choisissez un véhicule</option>' + groups.filter(g => g[1].length).map(([label, list]) =>
      `<optgroup label="${label}">${list.map(v => `<option value="${v.id}">${esc(v.name)} · ${v.price} €/j</option>`).join('')}</optgroup>`).join('');
    $('#bk-extras').innerHTML = extrasHTML('extra');

    const fromD = $('#bk-from'), toD = $('#bk-to');
    fromD.min = toD.min = todayISO();
    fromD.addEventListener('change', () => {
      if (!fromD.value) return;
      toD.min = fromD.value;
      if (pendingDays && !toD.value) {
        toD.value = addDaysISO(fromD.value, pendingDays);
        $('#bk-to-t').value = $('#bk-from-t').value;
        pendingDays = 0;
      } else if (toD.value && toD.value < fromD.value) {
        toD.value = '';
      }
    });

    const addrWrap = $('#bk-addr-wrap'), addr = $('#bk-addr');
    const syncPlace = () => {
      const delivery = readBooking().place === 'livraison';
      addrWrap.hidden = !delivery;
      addr.required = delivery;
    };
    $$('input[name="place"]', book).forEach(r => r.addEventListener('change', syncPlace));

    const retAddr = $('#bk-ret-addr'), retKm = $('#bk-ret-km');
    const syncReturn = () => {
      const other = readBooking().ret === 'autre';
      $('#bk-ret-addr-wrap').hidden = $('#bk-ret-km-wrap').hidden = !other;
      retAddr.required = retKm.required = other;
    };
    $$('input[name="ret"]', book).forEach(r => r.addEventListener('change', syncReturn));

    const clearCustom = e => { if (e.target.setCustomValidity) e.target.setCustomValidity(''); };
    book.addEventListener('input', e => { clearCustom(e); updateSummary(); });
    book.addEventListener('change', e => { clearCustom(e); updateSummary(); });

    function validate(b) {
      const fields = $$('input, select, textarea', book);
      fields.forEach(f => f.setCustomValidity && f.setCustomValidity(''));
      if (!b.v) carSel.setCustomValidity('Choisissez un véhicule.');
      if (b.place === 'livraison' && !b.address) addr.setCustomValidity('Indiquez l\'adresse de livraison.');
      if (b.ret === 'autre' && !b.retAddress) retAddr.setCustomValidity('Indiquez l\'adresse de retour.');
      if (b.ret === 'autre' && !b.retKm) retKm.setCustomValidity('Choisissez la distance de l\'adresse de retour.');
      const msg = $('#bk-msg');
      if (!msg.value.trim()) msg.setCustomValidity('Écrivez un petit message pour l\'agence.');
      if (!fromD.value) fromD.setCustomValidity('Indiquez la date de départ.');
      else if (b.from < new Date()) fromD.setCustomValidity('Ce départ est déjà passé : choisissez une date et une heure à venir.');
      if (!toD.value) toD.setCustomValidity('Indiquez la date de retour.');
      else if (b.from && b.to <= b.from) toD.setCustomValidity('Le retour doit être après le départ.');
      const phone = $('#bk-phone');
      const digits = phone.value.replace(/\D/g, '');
      if (phone.value.trim() && (digits.length < 10 || digits.length > 15)) phone.setCustomValidity('Indiquez un numéro de téléphone valide.');
      return fields.find(f => f.type !== 'hidden' && !f.classList.contains('bk-honey') && !f.checkValidity()) || null;
    }

    function mailtoLink(lines, subject) {
      return `mailto:${BOOKING_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    }

    book.addEventListener('submit', async e => {
      e.preventDefault();
      showError('');
      const b = readBooking();
      const bad = validate(b);
      if (bad) {
        showError(esc(bad.validationMessage));
        bad.focus();
        bad.reportValidity();
        return;
      }
      if ($('.bk-honey', book).value) return;   // robot
      if (location.protocol === 'file:') {
        showError(`L'envoi ne marche que quand le site est en ligne (www.locnjoy.com), pas en ouvrant le fichier sur l'ordinateur.`);
        return;
      }

      const ref = 'LNJ-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
      const est = { total: bookingTotal(b) };
      const names = extraNames(b.extras);
      const first = $('#bk-first').value.trim(), last = $('#bk-last').value.trim();
      const email = $('#bk-email').value.trim(), phone = $('#bk-phone').value.trim();
      const notes = $('#bk-msg').value.trim();
      const fields = {
        'Référence': ref,
        'Véhicule': `${b.v.name} (${b.v.price} €/j)`,
        'Gamme': noCaution(b.v) ? `Citadine petit budget · caution ${b.v.specs.Caution}` : `Citadine premium · caution ${b.v.specs.Caution}`,
        'Lieu de départ': b.place === 'livraison' ? 'Livraison' : AGENCY,
        'Adresse de livraison': b.place === 'livraison' ? b.address : '—',
        'Lieu de retour': returnLabel(b),
        'Frais de retour': returnFee(b) ? `${returnFee(b)} €` : '—',
        'Départ': fmtDT(b.from),
        'Retour': fmtDT(b.to),
        'Durée': plural(b.days, 'jour'),
        'Extras': names.length ? names.join(', ') : 'Aucun',
        'Estimation': `${EUR(est.total)} (indicatif)`,
        'Prénom': first,
        'Nom': last,
        'email': email,
        'Téléphone': phone,
        'Message': notes || '—',
        'À accepter avant': new Date(Date.now() + 3 * 3600e3).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ' (sinon refusée automatiquement)',
        'Espace admin': new URL('espace.html?espace=admin', location.href).href,
      };
      const subject = `Réservation ${ref} · ${b.v.name} · ${fmtDT(b.from)}`;
      const send = $('#bk-send');
      send.disabled = true;
      send.textContent = 'Envoi en cours…';

      const entry = {
        id: ref, car: b.v.name, cat: b.v.catLabel, price: b.v.price, days: b.days, total: est.total,
        options: names, name: `${first} ${last}`, email, phone,
        pickup: b.place === 'livraison' ? `Livraison : ${b.address}` : AGENCY,
        dropoff: returnLabel(b),
        from: isoDay(b.from), fromTime: `${pad(b.from.getHours())}:${pad(b.from.getMinutes())}`,
        to: isoDay(b.to), toTime: `${pad(b.to.getHours())}:${pad(b.to.getMinutes())}`,
        notes,
      };
      const online = saveOnline(entry);   // en parallèle de l'email

      let ok = false, serverMsg = '';
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        const res = await fetch(BOOKING_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ _subject: subject, _template: 'table', _captcha: 'false', ...fields }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        const data = await res.json().catch(() => ({}));
        ok = res.ok && String(data.success) === 'true';
        serverMsg = String(data.message || '');
        if (!ok) console.warn('Envoi réservation :', res.status, serverMsg);
      } catch (_) { ok = false; }
      const savedOnline = await online;
      ok = ok || savedOnline;   // reçue par email OU visible dans l'espace admin

      send.disabled = false;
      send.textContent = 'Envoyer ma demande';

      if (!ok && /activat/i.test(serverMsg)) {
        showError(`Le formulaire doit d'abord être activé (une seule fois) : ouvrez la boîte
          ${BOOKING_EMAIL} (regardez aussi les spams), ouvrez l'email de FormSubmit et cliquez
          sur « Activate Form ». Renvoyez ensuite la demande.`);
        return;
      }
      if (!ok && location.protocol === 'file:') {
        showError(`L'envoi ne marche que sur le site en ligne (www.locnjoy.com), pas en ouvrant le fichier sur l'ordinateur.`);
        return;
      }
      if (!ok) {
        const lines = Object.entries(fields).map(([k, val]) => `${k === 'email' ? 'Email' : k} : ${val}`);
        showError(`L'envoi automatique n'a pas abouti. Envoyez la même demande
          <a href="${mailtoLink(lines, subject)}">par email en un clic</a>
          ou appelez l'agence au <a href="tel:+33766697151">${PHONE}</a>.`);
        return;
      }

      $('#bk-done-name').textContent = first;
      $('#bk-ref').textContent = ref;
      $('#bk-done-recap').textContent =
        `${b.v.name} · ${fmtDT(b.from)} → ${fmtDT(b.to)} · ${b.place === 'livraison' ? 'livraison' : 'départ agence d\'Aubervilliers'}.`;
      book.hidden = true;
      const done = $('#bk-done');
      done.hidden = false;
      done.focus();
    });

    $('#bk-again').addEventListener('click', () => {
      book.reset();
      $$('.time-sel', book).forEach(s => (s.value = '10:00'));
      syncPlace();
      syncReturn();
      showError('');
      showBookingForm();
      updateSummary();
    });

    syncPlace();
    syncReturn();
    updateSummary();
  }

  /* ======================================================================
     10. TOAST
  ====================================================================== */
  const toast = $('#toast');
  let toastTimer;
  function showToast(html) {
    if (!toast) return;
    toast.innerHTML = html;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 4200);
  }

  /* ======================================================================
     11. RECHERCHE — lieu, dates et heures : filtre la flotte et pré-remplit la réservation
  ====================================================================== */
  const search = $('#search');
  if (search) {
    const from = $('#s-from'), to = $('#s-to');
    from.min = to.min = todayISO();
    from.addEventListener('change', () => {
      if (!from.value) return;
      to.min = from.value;
      if (to.value && to.value < from.value) to.value = '';
    });

    search.addEventListener('submit', e => {
      e.preventDefault();
      const cat = $('#s-cat').value;
      const place = $('#s-city').value;
      const f = at(from.value, $('#s-from-t').value), t = at(to.value, $('#s-to-t').value);
      if (f && f < new Date()) { showToast('Ce départ est déjà passé : choisissez une date et une heure à venir.'); return; }
      if (f && t && t <= f) { showToast('Le retour doit être après le départ.'); return; }

      if (book) {   // la recherche pré-remplit le formulaire de réservation
        const radio = $(`input[name="place"][value="${place}"]`, book);
        if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
        if (from.value) { $('#bk-from').value = from.value; $('#bk-from-t').value = $('#s-from-t').value; $('#bk-to').min = from.value; }
        if (to.value) { $('#bk-to').value = to.value; $('#bk-to-t').value = $('#s-to-t').value; }
        updateSummary();
      }
      applyFilter(cat);
      const n = FLEET.filter(v => matches(v, cat)).length;
      const where = place === 'livraison' ? 'en livraison' : 'au départ de l\'agence d\'Aubervilliers';
      const period = f && t ? ` du ${fmtDT(f)} au ${fmtDT(t)}` : '';
      showToast(`<b>${plural(n, 'voiture')}</b> ${where}${period}. Choisissez la vôtre.`);
      scrollToId('#flotte');
    });
  }

  /* ======================================================================
     12. REVEALS / SCRAMBLE / COMPTEURS
  ====================================================================== */
  const revIO = new IntersectionObserver((ents) => {
    ents.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target;
      el.classList.add('in');
      if (el.hasAttribute('data-scramble') && !RM) scramble(el);
      revIO.unobserve(el);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -60px 0px' });
  $$('[data-reveal]').forEach(el => { if (!el.closest('.hero')) revIO.observe(el); });
  $$('[data-scramble]:not([data-reveal])').forEach(el => revIO.observe(el));

  const cIO = new IntersectionObserver((ents) => {
    ents.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target;
      const target = parseFloat(el.dataset.count);
      const dec = parseInt(el.dataset.decimals || '0', 10);
      const start = performance.now(), dur = 1600;
      (function step(now) {
        const p = clamp((now - start) / dur, 0, 1);
        const val = (1 - Math.pow(1 - p, 3)) * target;
        el.textContent = dec
          ? val.toFixed(dec).replace('.', ',')
          : Math.round(val).toLocaleString('fr-FR');
        if (p < 1) requestAnimationFrame(step);
      })(start);
      cIO.unobserve(el);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach(el => cIO.observe(el));

  /* ======================================================================
     13. MANIFESTO — allumage des mots au scroll
  ====================================================================== */
  const mText = $('[data-words]');
  if (mText) {
    const words = mText.textContent.trim().split(/\s+/);
    mText.textContent = '';
    words.forEach(word => {
      const s = document.createElement('span');
      s.className = 'w' + (word.includes(`Loc'N'Joy`) ? ' nous' : '');
      s.textContent = word + ' ';
      mText.appendChild(s);
    });
    const wEls = $$('.w', mText);
    let mTop = 0, mH = 0, litNow = -1;
    measureHooks.push(() => { mTop = pageTop(mText); mH = mText.offsetHeight; });
    scrollHooks.push(y => {
      const prog = clamp((innerHeight * 0.85 - (mTop - y)) / (mH + innerHeight * 0.35), 0, 1);
      const lit = Math.floor(prog * wEls.length);
      if (lit === litNow) return;
      litNow = lit;
      wEls.forEach((w, i) => w.classList.toggle('lit', i < lit));
    });
  }

  /* ======================================================================
     14. ACCORDÉONS (étapes + FAQ)
  ====================================================================== */
  $$('.acc').forEach(acc => {
    $$('.acc-row', acc).forEach(row => {
      const head = $('.acc-head', row);
      head.addEventListener('click', () => {
        const open = row.classList.contains('open');
        $$('.acc-row', acc).forEach(r => {
          r.classList.remove('open');
          $('.acc-head', r).setAttribute('aria-expanded', 'false');
        });
        if (!open) {
          row.classList.add('open');
          head.setAttribute('aria-expanded', 'true');
        }
      });
    });
  });

  /* ======================================================================
     15. AVIS — rotation automatique + navigation
  ====================================================================== */
  const reviews = $$('.review');
  const rdots = $$('.rdot');
  if (reviews.length) {
    let rIdx = 0, rTimer;
    function showReview(i) {
      rIdx = (i + reviews.length) % reviews.length;
      reviews.forEach((r, j) => r.classList.toggle('is-active', j === rIdx));
      rdots.forEach((d, j) => {
        d.classList.toggle('is-on', j === rIdx);
        d.setAttribute('aria-selected', j === rIdx);
      });
    }
    function armReviews() {
      clearInterval(rTimer);
      rTimer = setInterval(() => showReview(rIdx + 1), 5200);
    }
    rdots.forEach((d, i) => d.addEventListener('click', () => { showReview(i); armReviews(); }));
    const stage = $('.reviews-stage');
    stage.addEventListener('pointerenter', () => clearInterval(rTimer));
    stage.addEventListener('pointerleave', armReviews);
    armReviews();
  }

  /* ======================================================================
     16. HEADER hide/show + menu mobile
  ====================================================================== */
  const header = $('#header');
  let lastY = 0;
  scrollHooks.push(y => {
    if (y > lastY + 1 && y > 160) header.classList.add('hide');
    else if (y < lastY - 1) header.classList.remove('hide');
    lastY = y;
  });

  const burger = $('#burger'), menu = $('#menu');
  function toggleMenu(force) {
    const open = force ?? !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    burger.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    document.body.classList.toggle('no-scroll', open && !SMOOTH);
  }
  burger.addEventListener('click', () => toggleMenu());
  $$('#menu a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));

  /* ======================================================================
     17. ANCRES
  ====================================================================== */
  function scrollToId(id) {
    const tgt = $(id);
    if (!tgt) return;
    const top = tgt.getBoundingClientRect().top + (SMOOTH ? scrollCurrent : window.scrollY);
    window.scrollTo({ top: top - 40, behavior: SMOOTH || RM ? 'auto' : 'smooth' });
  }
  $$('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href');
      if (id === '#' || id.length < 2) return;
      e.preventDefault();
      scrollToId(id);
    });
  });

  /* ======================================================================
     19. MINI-JEU — LE SLALOM
     3 voies, cônes à éviter, 800 m = code promo. Clavier / swipe / d-pad.
  ====================================================================== */
  const slalom = $('#slalomCanvas');
  if (slalom) {
    const sctx = slalom.getContext('2d');
    const startBox = $('#slalomStart'), winBox = $('#slalomWin'), loseBox = $('#slalomLose');
    const distEl = $('#gameDist'), bestEl = $('#gameBest'), loseDistEl = $('#loseDist');
    const WIN_DIST = 800;
    let W, H, dpr2, running = false, finished = false;
    let lane = 1, carX = 0, dist = 0, speed = 0, roadShift = 0;
    let cones = [], sparks2 = [];
    let best = 0;
    try { best = parseInt(localStorage.getItem('locnjoy-slalom-best') || '0', 10) || 0; } catch (_) {}
    bestEl.textContent = best;

    function sizeSlalom() {
      dpr2 = Math.min(devicePixelRatio || 1, 2);
      const cssW = slalom.parentElement.clientWidth;
      const cssH = Math.min(440, Math.max(320, Math.round(cssW * 0.82)));
      slalom.style.height = cssH + 'px';
      W = slalom.width = cssW * dpr2;
      H = slalom.height = cssH * dpr2;
    }

    const laneX = l => W * (0.5 + (l - 1) * 0.27);

    function resetSlalom(autostart) {
      lane = 1; carX = laneX(1); dist = 0; speed = 2.6; roadShift = 0;
      cones = []; sparks2 = []; finished = false;
      distEl.textContent = '0';
      winBox.hidden = true; loseBox.hidden = true;
      running = !!autostart;
      if (autostart) startBox.hidden = true;
    }

    function crash() {
      running = false; finished = true;
      const d = Math.floor(dist);
      loseDistEl.textContent = d;
      if (d > best) {
        best = d;
        bestEl.textContent = best;
        try { localStorage.setItem('locnjoy-slalom-best', String(best)); } catch (_) {}
      }
      // gerbe d'étincelles
      for (let i = 0; i < 50; i++) {
        const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
        sparks2.push({ x: carX, y: H * 0.78, vx: Math.cos(a) * v * dpr2, vy: Math.sin(a) * v * dpr2 - 2 * dpr2,
          life: 1, color: Math.random() < 0.6 ? '#FFA928' : '#E23D2E', size: (2 + Math.random() * 4) * dpr2 });
      }
      setTimeout(() => { loseBox.hidden = false; }, 650);
    }

    function win() {
      running = false; finished = true;
      if (WIN_DIST > best) {
        best = WIN_DIST;
        bestEl.textContent = best;
        try { localStorage.setItem('locnjoy-slalom-best', String(best)); } catch (_) {}
      }
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6;
        sparks2.push({ x: W / 2, y: H * 0.4, vx: Math.cos(a) * v * dpr2, vy: Math.sin(a) * v * dpr2 - 3 * dpr2,
          life: 1, color: Math.random() < 0.7 ? '#FFA928' : '#E8E4D8', size: (3 + Math.random() * 5) * dpr2 });
      }
      setTimeout(() => { winBox.hidden = false; }, 650);
    }

    function steer(dir) {
      if (!running) return;
      if (dir === 'left') lane = clamp(lane - 1, 0, 2);
      if (dir === 'right') lane = clamp(lane + 1, 0, 2);
    }

    function drawCar(x, y, s, color) {
      sctx.save();
      sctx.translate(x, y);
      const w2 = 30 * s, h2 = 52 * s;
      sctx.fillStyle = color;
      sctx.beginPath();
      if (sctx.roundRect) sctx.roundRect(-w2 / 2, -h2 / 2, w2, h2, 9 * s);
      else sctx.rect(-w2 / 2, -h2 / 2, w2, h2);
      sctx.fill();
      sctx.fillStyle = 'rgba(11,15,23,.5)';
      sctx.fillRect(-w2 / 2 + 4 * s, -h2 / 2 + 12 * s, w2 - 8 * s, 12 * s);
      sctx.fillRect(-w2 / 2 + 4 * s, h2 / 2 - 16 * s, w2 - 8 * s, 9 * s);
      // phares
      sctx.fillStyle = 'rgba(255,235,180,.95)';
      sctx.fillRect(-w2 / 2 + 3 * s, -h2 / 2 + 1 * s, 7 * s, 4 * s);
      sctx.fillRect(w2 / 2 - 10 * s, -h2 / 2 + 1 * s, 7 * s, 4 * s);
      sctx.restore();
    }

    function frameSlalom() {
      sctx.clearRect(0, 0, W, H);

      // route
      sctx.fillStyle = '#10151F';
      sctx.fillRect(0, 0, W, H);
      const edge = W * 0.14;
      sctx.fillStyle = '#0B0F17';
      sctx.fillRect(0, 0, edge, H);
      sctx.fillRect(W - edge, 0, edge, H);
      sctx.strokeStyle = 'rgba(232,228,216,.3)';
      sctx.lineWidth = 3 * dpr2;
      sctx.beginPath();
      sctx.moveTo(edge, 0); sctx.lineTo(edge, H);
      sctx.moveTo(W - edge, 0); sctx.lineTo(W - edge, H);
      sctx.stroke();

      // marquage des voies, défilement
      if (running) roadShift = (roadShift + speed * dpr2) % (64 * dpr2);
      sctx.strokeStyle = 'rgba(255,169,40,.55)';
      sctx.lineWidth = 4 * dpr2;
      sctx.setLineDash([28 * dpr2, 36 * dpr2]);
      sctx.lineDashOffset = -roadShift;
      [0.5 - 0.135, 0.5 + 0.135].forEach(fx => {
        sctx.beginPath();
        sctx.moveTo(W * fx, 0); sctx.lineTo(W * fx, H);
        sctx.stroke();
      });
      sctx.setLineDash([]);

      if (running) {
        dist += speed * 0.055;
        speed = Math.min(7.5, speed + 0.0016);
        distEl.textContent = Math.floor(dist);

        // spawn des cônes — jamais 3 voies bloquées d'un coup
        if (Math.random() < 0.022 + speed * 0.004) {
          const l = Math.floor(Math.random() * 3);
          const tooClose = cones.some(c => c.y < 120 * dpr2);
          if (!tooClose) cones.push({ lane: l, y: -30 * dpr2 });
        }
        if (dist >= WIN_DIST) win();
      }

      // cônes
      for (let i = cones.length - 1; i >= 0; i--) {
        const c = cones[i];
        if (running) c.y += speed * 1.9 * dpr2;
        if (c.y > H + 40 * dpr2) { cones.splice(i, 1); continue; }
        const cx = laneX(c.lane);
        const s = dpr2;
        sctx.fillStyle = '#E86A10';
        sctx.beginPath();
        sctx.moveTo(cx, c.y - 16 * s);
        sctx.lineTo(cx + 12 * s, c.y + 12 * s);
        sctx.lineTo(cx - 12 * s, c.y + 12 * s);
        sctx.closePath();
        sctx.fill();
        sctx.fillStyle = '#F2EFE7';
        sctx.fillRect(cx - 7 * s, c.y - 2 * s, 14 * s, 5 * s);
        sctx.fillStyle = '#C24E08';
        sctx.fillRect(cx - 15 * s, c.y + 12 * s, 30 * s, 4 * s);

        // collision
        const carY = H * 0.78;
        if (running && Math.abs(c.y - carY) < 34 * dpr2 && Math.abs(cx - carX) < 26 * dpr2) crash();
      }

      // voiture du joueur (lissée)
      carX = lerp(carX || laneX(lane), laneX(lane), 0.22);
      const tilt = (laneX(lane) - carX) * 0.0009;
      sctx.save();
      sctx.translate(0, 0);
      sctx.translate(carX, H * 0.78);
      sctx.rotate(tilt);
      sctx.translate(-carX, -H * 0.78);
      drawCar(carX, H * 0.78, dpr2, '#FFA928');
      sctx.restore();

      // étincelles / confettis
      for (let i = sparks2.length - 1; i >= 0; i--) {
        const p = sparks2[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.16 * dpr2; p.life -= 0.012;
        if (p.life <= 0) { sparks2.splice(i, 1); continue; }
        sctx.globalAlpha = p.life;
        sctx.fillStyle = p.color;
        sctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.7);
        sctx.globalAlpha = 1;
      }
    }

    /* ---- contrôles ---- */
    let gameVisible = false;
    new IntersectionObserver(ents => { gameVisible = ents[0].isIntersecting; }, { threshold: 0.25 }).observe(slalom);

    const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', q: 'left', d: 'right', a: 'left' };
    window.addEventListener('keydown', e => {
      const dir = KEYS[e.key];
      if (!dir || !gameVisible) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      e.preventDefault();
      steer(dir);
    });

    let tsx = 0;
    slalom.addEventListener('touchstart', e => { tsx = e.touches[0].clientX; }, { passive: true });
    slalom.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - tsx;
      if (Math.abs(dx) < 20) return;
      steer(dx > 0 ? 'right' : 'left');
    }, { passive: true });

    $$('#gamePad button').forEach(b => b.addEventListener('click', () => steer(b.dataset.dir)));
    $('#slalomGo').addEventListener('click', () => { resetSlalom(true); slalom.focus({ preventScroll: true }); });
    $('#slalomRetry').addEventListener('click', () => { resetSlalom(true); slalom.focus({ preventScroll: true }); });
    $('#gameReset').addEventListener('click', () => { resetSlalom(false); startBox.hidden = false; });
    $('#promoCopy').addEventListener('click', () => {
      const code = $('#promoCode').textContent;
      const done = () => showToast(`Code <b>${code}</b> copié — valable sur votre prochaine réservation.`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, done);
      else done();
    });

    window.addEventListener('resize', () => { sizeSlalom(); carX = laneX(lane); });
    sizeSlalom();
    resetSlalom(false);
    frameSlalom();
    loopWhileVisible(slalom, frameSlalom);
  }

  /* ======================================================================
     20. SIGNATURE — ligne médiane de progression, horloge, stickers,
         image de secours, easter egg "vroom"
  ====================================================================== */

  /* ---- ligne médiane : marquage dessiné + voiture-curseur ---- */
  const laneDash = $('#laneDash'), laneCar = $('#laneCar');
  if (laneDash && laneCar && !RM) {
    let maxScroll = 1;
    measureHooks.push(() => { maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight); });
    scrollHooks.push((y, v) => {
      const p = clamp(y / maxScroll, 0, 1);
      const px = p * (innerHeight - 46);
      laneDash.style.height = px.toFixed(1) + 'px';
      const tilt2 = clamp((TOUCH ? 0 : v) * 0.5, -14, 14);
      laneCar.style.transform = `translateY(${(px - 10).toFixed(1)}px) rotate(${tilt2.toFixed(1)}deg)`;
    });
  }

  /* ---- logo : le fichier images/logo.png prend la place du mot-symbole ---- */
  const brandFile = $('.brand-file');
  if (brandFile) {
    brandFile.addEventListener('load', () => {
      if (brandFile.naturalWidth > 0) {
        brandFile.hidden = false;
        $$('.brand-mark, .brand-text').forEach(el => el.remove());
      }
    });
    brandFile.addEventListener('error', () => brandFile.remove());
  }

  /* ---- horloge (heure de Paris) ---- */
  const clock = $('#clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const tickClock = () => { clock.textContent = fmt.format(new Date()); };
    tickClock();
    setInterval(tickClock, 1000);
  }

  /* ---- lettres du hero qui dansent ---- */
  if (!TOUCH) {
    $$('.hero-title .char').forEach(c => {
      c.addEventListener('mouseenter', () => {
        if (c.classList.contains('jig')) return;
        c.classList.add('jig');
        c.addEventListener('animationend', () => c.classList.remove('jig'), { once: true });
      });
    });
  }

  /* ---- stickers : attraper, lancer, retour élastique ---- */
  $$('.sticker').forEach(st => {
    let ox = 0, oy = 0, sx = 0, sy = 0, vx = 0, vy = 0, lx = 0, ly = 0;
    let dragging = false, raf;

    function onMove(e) {
      if (!dragging) return;
      const nx = e.clientX - sx, ny = e.clientY - sy;
      vx = nx - lx; vy = ny - ly; lx = nx; ly = ny;
      ox = nx; oy = ny;
      st.style.transform = `translate(${ox}px, ${oy}px) rotate(${clamp(vx * 1.2, -20, 20)}deg)`;
    }
    function onUp() {
      if (!dragging) return;
      dragging = false;
      window.removeEventListener('pointermove', onMove);
      (function fling() {
        vx *= 0.92; vy = vy * 0.92 + 0.5;
        ox += vx; oy += vy;
        st.style.transform = `translate(${ox}px, ${oy}px) rotate(${clamp(vx * 2, -30, 30)}deg)`;
        if (Math.abs(vx) > 0.3 || Math.abs(vy) > 0.3) raf = requestAnimationFrame(fling);
        else {
          st.style.transition = 'transform .9s cubic-bezier(.34,1.56,.64,1)';
          st.style.transform = 'translate(0,0) rotate(0)';
          setTimeout(() => {
            st.style.transition = '';
            st.classList.remove('grabbed');
            ox = oy = 0;
          }, 900);
        }
      })();
    }
    st.addEventListener('pointerdown', e => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      dragging = true;
      st.classList.add('grabbed');
      st.style.transition = '';
      sx = e.clientX - ox; sy = e.clientY - oy;
      lx = ox; ly = oy; vx = vy = 0;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp, { once: true });
    });
  });

  /* ---- bannière route : secours si l'image ne charge pas ---- */
  $$('[data-fallback="road"]').forEach(img => {
    img.addEventListener('error', () => {
      img.parentElement.classList.add('no-img');
      img.remove();
    }, { once: true });
  });

  /* ---- easter egg : tapez "vroom" ---- */
  const vroom = $('#vroom');
  if (vroom) {
    let buffer = '';
    window.addEventListener('keydown', e => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.key.length !== 1) return;
      buffer = (buffer + e.key.toLowerCase()).slice(-5);
      if (buffer === 'vroom' && !vroom.classList.contains('pop')) {
        vroom.classList.add('pop');
        vroom.setAttribute('aria-hidden', 'false');
        setTimeout(() => {
          vroom.classList.remove('pop');
          vroom.setAttribute('aria-hidden', 'true');
        }, 1650);
      }
    });
  }

  /* ======================================================================
     21. BOOT
  ====================================================================== */
  $('#year').textContent = new Date().getFullYear();
  renderFleet();
  makeMagnetic();
  registerParallax();
  registerDraw();
  initScroll();
})();
