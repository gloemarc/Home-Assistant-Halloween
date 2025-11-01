// /local/halloween-lite-big.js – Halloween (große Icons), CPU-schonend, + HA-Switch
(() => {
  const ENTITY_ID   = 'input_boolean.pumpkin'; // ggf. anpassen
  const DENSITY     = 1.0;    // 0.6 = leicht, 1.0 = normal, 2.0 = mehr
  const PUMPKINS    = 0.55;   // Verhältnis 🎃 (0..1), Rest 🦇
  const TARGET_FPS  = 30;     // FPS-Deckel
  const MAX_SPRITES = 100;    // Obergrenze (auf Low-Power geringer)
  const SPEED_SCALE = 0.9;    // globale Geschwindigkeits-Skalierung

  // >>> Neu: Größenskalierung & automatische Dichteanpassung <<<
  const SIZE_SCALE  = 2.9;    // 1.0 = normal; >1.0 = größer (z.B. 1.5–2.2)
  const AUTO_DENSITY_COMPENSATION = true; // passt N bei großen Icons automatisch an

  let running=false, raf=0, c, ctx, w=0, h=0, DPR=1;
  let sprites=[], resizeTimer=0, lastT=0, acc=0, stepMs=1000/TARGET_FPS;

  const lowPower = matchMedia('(prefers-reduced-motion: reduce)').matches ||
                   (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
                   /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  function setupCanvas(){
    if(!c){
      c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999';
      document.documentElement.appendChild(c);
      ctx = c.getContext('2d', { alpha:true });
    }
    DPR = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5);
    w = innerWidth; h = innerHeight;
    c.width  = Math.round(w * DPR);
    c.height = Math.round(h * DPR);
    c.style.width  = w + 'px';
    c.style.height = h + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // Emoji-Sprite-Cache
  const glyphCache = new Map();
  function getGlyph(char, size){
    const bucket = Math.max(12, Math.round(size/8)*8);
    const key = char + '@' + bucket;
    if (glyphCache.has(key)) return glyphCache.get(key);

    const pad = Math.round(bucket * 0.3);
    const off = document.createElement('canvas');
    off.width = off.height = bucket + pad*2;
    const g = off.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${bucket}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.fillText(char, off.width/2, off.height/2);
    glyphCache.set(key, off);
    return off;
  }

  function initSprites(){
    const base = lowPower ? 36 : 72;
    const areaScale = Math.min((w*h)/(1920*1080), 1);
    let N = Math.max(16, Math.round(base * areaScale * DENSITY));

    if (AUTO_DENSITY_COMPENSATION && SIZE_SCALE > 1) {
      // etwas weniger Sprites, wenn die Icons deutlich größer sind
      const penalty = Math.pow(SIZE_SCALE, 1.15);
      N = Math.max(12, Math.round(N / penalty));
    }
    N = Math.min(N, lowPower ? Math.min(MAX_SPRITES, 70) : MAX_SPRITES);

    const rand = (a,b)=>a + Math.random()*(b-a);
    sprites = Array.from({ length:N }, () => {
      const pumpkin = Math.random() < PUMPKINS;
      if (pumpkin) {
        return {
          k:'🎃',
          x: Math.random()*w,
          y: Math.random()*h,
          s: rand(16, 36) * SIZE_SCALE,
          vy: rand(0.25, 0.8) * SPEED_SCALE,         // bewusst nicht skaliert, bleibt „leicht“
          vx: rand(-0.25, 0.25) * SPEED_SCALE,
          wob: rand(0, Math.PI*2),
          wobSpd: rand(0.002, 0.006),
          rot: rand(-0.15, 0.15),
          rotSpd: rand(-0.003, 0.003),
          a: rand(0.8, 1)
        };
      } else {
        return {
          k:'🦇',
          x: Math.random()*w,
          y: Math.random()*h,
          s: rand(14, 30) * SIZE_SCALE,
          vy: rand(0.15, 0.55) * SPEED_SCALE,
          vx: rand(-0.6, 0.6) * SPEED_SCALE,
          wob: rand(0, Math.PI*2),
          wobSpd: rand(0.01, 0.025),
          rot: rand(-0.25, 0.25),
          rotSpd: rand(-0.009, 0.009),
          a: rand(0.75, 0.95)
        };
      }
    });
  }

  function step(dt){
    const margin = 8;
    for (const s of sprites){
      s.wob += s.wobSpd * (dt*60);
      s.rot += s.rotSpd * (dt*60);

      const sway = Math.sin(s.wob);
      const side = (s.k==='🦇' ? 0.8 : 0.35) * (dt*60);
      const vsway = (s.k==='🦇' ? Math.cos(s.wob*2)*0.12 : 0.05) * (dt*60);

      s.x += (s.vx + sway * side);
      s.y += (s.vy + vsway);

      if (s.y > h + margin) { s.y = -margin; s.x = Math.random()*w; }
      if (s.x > w + margin) s.x = -margin;
      else if (s.x < -margin) s.x = w + margin;
    }
  }

  function render(){
    ctx.clearRect(0,0,w,h);
    for (const s of sprites){
      const img = getGlyph(s.k, s.s);
      const scale = s.s / (img.height * 0.75);
      const iw = img.width*scale, ih = img.height*scale;

      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.rot) ctx.rotate(s.rot);
      ctx.globalAlpha = s.a;
      ctx.drawImage(img, -iw/2, -ih/2, iw, ih);
      ctx.restore();
    }
  }

  function loop(t){
    if (!running) return;
    if (!lastT) lastT = t;
    let dt = t - lastT;
    if (dt > 120) dt = 120;
    lastT = t;

    acc += dt;
    while (acc >= stepMs) {
      step(stepMs/1000);
      acc -= stepMs;
    }
    render();
    raf = requestAnimationFrame(loop);
  }

  function start(){
    if (running) return;
    running = true;
    setupCanvas();
    initSprites();
    lastT = 0; acc = 0;
    addEventListener('resize', onResize, { passive:true });
    document.addEventListener('visibilitychange', onVis, { passive:true });
    raf = requestAnimationFrame(loop);
  }

  function stop(){
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    c?.remove(); c=null; ctx=null;
    sprites.length = 0;
    glyphCache.clear();
  }

  function onResize(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const oldArea = w*h;
      setupCanvas();
      const newArea = w*h;
      if (Math.abs(newArea - oldArea) / Math.max(oldArea,1) > 0.2) {
        initSprites();
      }
    }, 150);
  }

  function onVis(){
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (running && !raf) {
      lastT = 0; acc = 0;
      raf = requestAnimationFrame(loop);
    }
  }

  // Konsole
  window.__startHalloweenLiteBig = start;
  window.__stopHalloweenLiteBig  = stop;

  function apply(on){ if (on && !running) start(); if (!on && running) stop(); }

  // ---- Home Assistant Switch beobachten ----
  const getHass = () => document.querySelector('home-assistant')?.hass;
  async function waitForHass(maxMs=10000){
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const h = getHass();
      if (h && h.states) return h;
      await new Promise(r => setTimeout(r, 100));
    }
    return null;
  }

  (async () => {
    const hass = await waitForHass();
    let last = hass?.states?.[ENTITY_ID]?.state === 'on';
    apply(last);
    setInterval(() => {
      const h = getHass();
      const now = h?.states?.[ENTITY_ID]?.state === 'on';
      if (now !== last) { last = now; apply(now); }
    }, 400);
  })();
})();
