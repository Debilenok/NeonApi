/* ============================================================
   NEONAPI — вся интерактивность. Vanilla JS, без зависимостей.
   Разбито на блоки-инициализаторы: каждый сам проверяет, есть ли
   нужный элемент на странице, поэтому один файл на все 5 страниц.
   ============================================================ */
(function () {
  'use strict';

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Курс валюты ЦБ РФ на 28–29.11.2026. Меняется в одном месте. */
  const USD_RUB = 82.2732;
  let currency = localStorage.getItem('na_cur') || 'USD';

  /* ------------------------------------------------------------
     1. ЗВЁЗДНОЕ НЕБО (Canvas 2D)
     Звёзды дрейфуют, мерцают, отталкиваются от курсора.
     Плюс кометы и пульсирующие узлы. Интенсивность задаётся
     data-intensity на <canvas>: главная — 1, внутренние — 0.6.
     ------------------------------------------------------------ */
  function initSky() {
    const cv = $('#sky');
    if (!cv) return;
    const ctx = cv.getContext('2d', { alpha: true });
    const intensity = parseFloat(cv.dataset.intensity || '1');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let W = 0, H = 0, dpr = 1, stars = [], comets = [], nodes = [];
    const mouse = { x: -9999, y: -9999, active: false };

    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 2);      // на retina режем до 2 — иначе тормозит
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }

    function build() {
      // плотность зависит от площади экрана и интенсивности страницы
      const count = Math.round(clamp((W * H) / 9000, 60, 260) * intensity);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        ox: 0, oy: 0,                              // смещение от курсора
        r: rnd(0.4, 1.7),
        vx: rnd(-0.06, 0.06),
        vy: rnd(-0.04, 0.04),
        tw: Math.random() * Math.PI * 2,           // фаза мерцания
        ts: rnd(0.006, 0.022),
        hue: Math.random() < 0.25 ? 290 : (Math.random() < 0.5 ? 270 : 200)
      }));
      nodes = Array.from({ length: Math.round(7 * intensity) }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: rnd(1.6, 3.2), p: Math.random() * Math.PI * 2, s: rnd(0.015, 0.04)
      }));
    }

    function spawnComet() {
      const fromLeft = Math.random() < 0.5;
      comets.push({
        x: fromLeft ? -60 : W + 60,
        y: rnd(0, H * 0.6),
        vx: (fromLeft ? 1 : -1) * rnd(3.4, 6.2),
        vy: rnd(0.7, 1.9),
        life: 1
      });
    }

    let last = 0, cometTimer = 0, running = true;
    function frame(t) {
      if (!running) return;
      const dt = Math.min((t - last) / 16.67, 3);  // нормируем к 60fps
      last = t;
      ctx.clearRect(0, 0, W, H);

      // --- звёзды ---
      for (const s of stars) {
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < -10) s.x = W + 10; if (s.x > W + 10) s.x = -10;
        if (s.y < -10) s.y = H + 10; if (s.y > H + 10) s.y = -10;
        s.tw += s.ts * dt;

        // отталкивание от курсора в радиусе 130px
        if (mouse.active) {
          const dx = s.x - mouse.x, dy = s.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 16900 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const force = (130 - d) / 130 * 2.4;
            s.ox += (dx / d) * force; s.oy += (dy / d) * force;
          }
        }
        s.ox *= 0.90; s.oy *= 0.90;                // плавный возврат на место

        const a = (0.35 + Math.sin(s.tw) * 0.35) * intensity;
        const px = s.x + s.ox, py = s.y + s.oy;
        ctx.beginPath();
        ctx.fillStyle = `hsla(${s.hue}, 85%, ${72 + Math.sin(s.tw) * 12}%, ${a})`;
        ctx.arc(px, py, s.r, 0, 6.283);
        ctx.fill();

        // крупным звёздам — ореол
        if (s.r > 1.3) {
          ctx.beginPath();
          ctx.fillStyle = `hsla(${s.hue}, 90%, 70%, ${a * 0.12})`;
          ctx.arc(px, py, s.r * 4.5, 0, 6.283);
          ctx.fill();
        }
      }

      // --- пульсирующие узлы + связи между близкими ---
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.p += n.s * dt;
        const k = 0.5 + Math.sin(n.p) * 0.5;
        ctx.beginPath();
        ctx.fillStyle = `rgba(199,125,255,${0.25 + k * 0.5})`;
        ctx.arc(n.x, n.y, n.r * (0.8 + k * 0.6), 0, 6.283);
        ctx.fill();
        ctx.beginPath();
        ctx.strokeStyle = `rgba(157,78,221,${0.12 * k})`;
        ctx.lineWidth = 1;
        ctx.arc(n.x, n.y, n.r * (3 + k * 7), 0, 6.283);
        ctx.stroke();

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j], dx = n.x - m.x, dy = n.y - m.y;
          const d = Math.hypot(dx, dy);
          if (d < 260) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(157,78,221,${(1 - d / 260) * 0.16 * intensity})`;
            ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
          }
        }
      }

      // --- кометы ---
      cometTimer += dt;
      if (cometTimer > rnd(260, 520) && comets.length < 3) { spawnComet(); cometTimer = 0; }
      for (let i = comets.length - 1; i >= 0; i--) {
        const c = comets[i];
        c.x += c.vx * dt; c.y += c.vy * dt; c.life -= 0.0035 * dt;
        const tailX = c.x - c.vx * 16, tailY = c.y - c.vy * 16;
        const g = ctx.createLinearGradient(c.x, c.y, tailX, tailY);
        g.addColorStop(0, `rgba(255,255,255,${0.85 * c.life})`);
        g.addColorStop(0.4, `rgba(199,125,255,${0.4 * c.life})`);
        g.addColorStop(1, 'rgba(157,78,221,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(tailX, tailY); ctx.stroke();
        if (c.life <= 0 || c.x < -140 || c.x > W + 140 || c.y > H + 140) comets.splice(i, 1);
      }

      requestAnimationFrame(frame);
    }

    addEventListener('resize', resize, { passive: true });
    addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; }, { passive: true });
    addEventListener('mouseleave', () => { mouse.active = false; });
    // вкладка скрыта — гасим цикл, батарею жалко
    document.addEventListener('visibilitychange', () => {
      running = !document.hidden;
      if (running) { last = performance.now(); requestAnimationFrame(frame); }
    });

    resize();
    if (reduce) { // при reduced-motion рисуем один статичный кадр
      running = false;
      ctx.clearRect(0, 0, W, H);
      stars.forEach(s => { ctx.beginPath(); ctx.fillStyle = 'rgba(220,200,255,.5)'; ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill(); });
    } else {
      requestAnimationFrame(frame);
    }
  }

  /* ------------------------------------------------------------
     2. КАСТОМНЫЙ КУРСОР + СВЕТЯЩИЙСЯ СЛЕД
     Только для мыши (на тач-устройствах не создаём вообще).
     ------------------------------------------------------------ */
  function initCursor() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const dot = document.createElement('div'); dot.className = 'cursor-dot';
    const ring = document.createElement('div'); ring.className = 'cursor-ring';
    document.body.append(dot, ring);
    document.body.classList.add('has-cursor');

    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my, lastTrail = 0;
    addEventListener('mousemove', e => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
      const now = performance.now();
      if (now - lastTrail > 26) {                  // троттлинг: точка следа раз в 26мс
        lastTrail = now;
        const t = document.createElement('div');
        t.className = 'trail-dot';
        t.style.transform = `translate(${mx - 2}px, ${my - 2}px)`;
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 560);
      }
    }, { passive: true });

    (function loop() {                             // кольцо догоняет с инерцией
      rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(loop);
    })();

    const hot = 'a, button, .chip, .card, input, select, textarea, .dnd-item, [data-modal-open]';
    document.addEventListener('mouseover', e => { if (e.target.closest(hot)) ring.classList.add('is-hot'); });
    document.addEventListener('mouseout',  e => { if (e.target.closest(hot)) ring.classList.remove('is-hot'); });
  }

  /* ------------------------------------------------------------
     3. RIPPLE НА КНОПКАХ
     Волна расходится ровно из точки клика.
     ------------------------------------------------------------ */
  function initRipple() {
    document.addEventListener('pointerdown', e => {
      const btn = e.target.closest('.btn');
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const span = document.createElement('span');
      span.className = 'ripple';
      span.style.width = span.style.height = size + 'px';
      span.style.left = (e.clientX - r.left - size / 2) + 'px';
      span.style.top  = (e.clientY - r.top  - size / 2) + 'px';
      btn.appendChild(span);
      setTimeout(() => span.remove(), 620);
    });
    // соцкнопки — пульсация по клику
    document.addEventListener('click', e => {
      const s = e.target.closest('.soc');
      if (!s) return;
      s.classList.remove('pulse'); void s.offsetWidth; s.classList.add('pulse');
    });
  }

  /* ------------------------------------------------------------
     4. ТОСТЫ (вместо alert)
     window.toast('Заголовок', 'текст', 'ok' | 'err' | 'info')
     ------------------------------------------------------------ */
  function initToasts() {
    const box = document.createElement('div');
    box.className = 'toasts';
    document.body.appendChild(box);
    window.toast = function (title, text = '', type = 'info', ms = 4000) {
      const el = document.createElement('div');
      el.className = 'toast ' + type;
      const ico = type === 'ok' ? '✓' : type === 'err' ? '!' : 'i';
      el.innerHTML = `<span class="ico">${ico}</span><div><b></b><span></span></div><span class="life"></span>`;
      el.querySelector('b').textContent = title;
      el.querySelector('div span').textContent = text;
      box.appendChild(el);
      const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 340); };
      const timer = setTimeout(kill, ms);
      el.addEventListener('click', () => { clearTimeout(timer); kill(); });
      while (box.children.length > 4) box.firstElementChild.remove();
    };
  }

  /* ------------------------------------------------------------
     5. НАВИГАЦИЯ: бургер, активный пункт, плавный уход со страницы
     ------------------------------------------------------------ */
  function initNav() {
    const bar = $('.topbar'), nav = $('.nav'), burger = $('.burger');
    if (burger && nav) {
      burger.addEventListener('click', () => {
        nav.classList.toggle('open'); burger.classList.toggle('open');
      });
      nav.addEventListener('click', e => { if (e.target.tagName === 'A') { nav.classList.remove('open'); burger.classList.remove('open'); } });
    }
    // активный пункт по имени файла
    const here = decodeURIComponent(location.pathname.split('/').pop() || 'индекс.html');
    $$('.nav a').forEach(a => {
      const target = decodeURIComponent(a.getAttribute('href'));
      if (target === here) a.classList.add('active');
    });
    // тень шапки + полоса прогресса чтения
    const line = $('.progress-line');
    const onScroll = () => {
      if (bar) bar.classList.toggle('scrolled', scrollY > 12);
      if (line) {
        const max = document.documentElement.scrollHeight - innerHeight;
        line.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + '%';
      }
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // fade-out перед переходом на другую страницу сайта
    document.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (!href.endsWith('.html') || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = href; }, 260);
    });
    document.body.classList.add('page-fade');
  }

  /* ------------------------------------------------------------
     6. REVEAL ПРИ СКРОЛЛЕ + ПАРАЛЛАКС
     data-reveal, data-delay="120" (мс), data-parallax="0.15"
     ------------------------------------------------------------ */
  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const d = parseInt(en.target.dataset.delay || '0', 10);
        setTimeout(() => en.target.classList.add('in'), d);
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
    items.forEach(el => io.observe(el));

    const plx = $$('[data-parallax]');
    if (plx.length) {
      let ticking = false;
      addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          plx.forEach(el => {
            const k = parseFloat(el.dataset.parallax);
            el.style.transform = `translate3d(0, ${scrollY * k}px, 0)`;
          });
          ticking = false;
        });
      }, { passive: true });
    }
  }

  /* ------------------------------------------------------------
     7. БЛИК НА КАРТОЧКАХ (следит за мышью внутри карточки)
     ------------------------------------------------------------ */
  function initCardGlow() {
    document.addEventListener('mousemove', e => {
      const c = e.target.closest('.card');
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    }, { passive: true });
  }

  /* ------------------------------------------------------------
     8. МОДАЛКИ
     Открытие: [data-modal-open="#id"]. Закрытие: крест, фон, Esc.
     ------------------------------------------------------------ */
  function initModals() {
    let opened = null;
    window.openModal = function (sel) {
      const m = $(sel); if (!m) return;
      opened = m; m.classList.add('on');
      document.body.style.overflow = 'hidden';
      const f = m.querySelector('input, button, textarea');
      if (f) setTimeout(() => f.focus(), 320);
    };
    window.closeModal = function () {
      if (!opened) return;
      opened.classList.remove('on'); opened = null;
      document.body.style.overflow = '';
    };
    document.addEventListener('click', e => {
      const opener = e.target.closest('[data-modal-open]');
      if (opener) { e.preventDefault(); openModal(opener.dataset.modalOpen); return; }
      if (e.target.closest('.modal-close') || e.target.classList.contains('modal-back')) closeModal();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  }

  /* ------------------------------------------------------------
     9. АККОРДЕОНЫ
     Раскрытие через grid-template-rows 0fr→1fr (плавно и без хаков с maxHeight)
     ------------------------------------------------------------ */
  function initAccordion() {
    $$('.acc-head').forEach(head => {
      head.addEventListener('click', () => {
        const item = head.parentElement;
        const group = item.closest('[data-acc-single]');
        if (group && !item.classList.contains('open')) {
          $$('.acc-item.open', group).forEach(o => o.classList.remove('open'));
        }
        item.classList.toggle('open');
      });
    });
  }

  /* ------------------------------------------------------------
     10. ТАБЫ СО СКОЛЬЗЯЩИМ ИНДИКАТОРОМ
     ------------------------------------------------------------ */
  function initTabs() {
    $$('[data-tabs]').forEach(group => {
      const tabs = $$('.tab', group);
      const ind = $('.tab-ind', group);
      const panels = $$('[data-panel]', group.parentElement);
      function move(btn) {
        if (!ind) return;
        ind.style.width = btn.offsetWidth + 'px';
        ind.style.transform = `translateX(${btn.offsetLeft - 5}px)`;
      }
      tabs.forEach(btn => btn.addEventListener('click', () => {
        tabs.forEach(b => b.classList.remove('on'));
        btn.classList.add('on'); move(btn);
        panels.forEach(p => p.classList.toggle('on', p.dataset.panel === btn.dataset.tab));
      }));
      const active = tabs.find(t => t.classList.contains('on')) || tabs[0];
      if (active) { active.classList.add('on'); requestAnimationFrame(() => move(active)); }
      addEventListener('resize', () => { const a = $('.tab.on', group); if (a) move(a); });
    });
  }

  /* ------------------------------------------------------------
     11. КОПИРОВАНИЕ В БУФЕР (+ fallback для file://)
     ------------------------------------------------------------ */
  function copyText(text) {
    if (navigator.clipboard && location.protocol !== 'file:') {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((res, rej) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); res(); } catch (err) { rej(err); }
      ta.remove();
    });
  }
  function initCopy() {
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      const sel = btn.dataset.copy;
      const text = sel.startsWith('#') ? ($(sel)?.textContent || '') : sel;
      copyText(text.trim()).then(() => {
        const old = btn.textContent;
        btn.textContent = 'Скопировано ✓';
        setTimeout(() => { btn.textContent = old; }, 1600);
        toast('Скопировано', 'Значение в буфере обмена', 'ok', 2200);
      }).catch(() => toast('Не вышло', 'Браузер запретил доступ к буферу', 'err'));
    });
  }

  /* ------------------------------------------------------------
     12. КАТАЛОГ МОДЕЛЕЙ + ФИЛЬТРЫ
     Цены — публичные прайсы провайдеров на ноябрь 2026, $/1M токенов.
     Это витрина-демо: заказы не уходят никуда, ключи ненастоящие.
     ------------------------------------------------------------ */
  const MODELS = [
    // --- OpenAI ---
    { id:'gpt-6.2-astra', vendor:'OpenAI', name:'GPT-6.2 Astra', in:8, out:40, ctx:400000, tags:['reasoning','code','vision','tools'], speed:52, badge:'hot', note:'Флагман для сложных агентных задач' },
    { id:'gpt-6.2-sol', vendor:'OpenAI', name:'GPT-6.2 Sol', in:2, out:10, ctx:400000, tags:['reasoning','code','vision','tools'], speed:88, badge:'', note:'Баланс цены и качества' },
    { id:'gpt-6-astra', vendor:'OpenAI', name:'GPT-6 Astra', in:10, out:50, ctx:400000, tags:['reasoning','code','tools'], speed:44, badge:'', note:'Предыдущее поколение флагмана' },
    { id:'gpt-6-luna', vendor:'OpenAI', name:'GPT-6 Luna', in:0.05, out:0.25, ctx:200000, tags:['cheap','tools'], speed:180, badge:'cheap', note:'Массовая классификация и роутинг' },
    { id:'gpt-realtime-2.1-mini', vendor:'OpenAI', name:'Realtime 2.1 mini', in:0.6, out:2.4, ctx:128000, tags:['audio','vision','tools'], speed:210, badge:'', note:'Голосовые агенты, текстовый тариф' },
    { id:'gpt-image-2.6-flare', vendor:'OpenAI', name:'Image 2.6 Flare', in:8, out:30, ctx:32000, tags:['image','vision'], speed:20, badge:'new', note:'Генерация и редактирование картинок' },

    // --- Anthropic ---
    { id:'claude-fable-5-2', vendor:'Anthropic', name:'Claude Fable 5.2', in:8, out:40, ctx:1000000, tags:['reasoning','code','tools','long'], speed:48, badge:'hot', note:'Длинные агентные сессии' },
    { id:'claude-opus-5-5', vendor:'Anthropic', name:'Claude Opus 5.5', in:4, out:20, ctx:1000000, tags:['reasoning','code','tools','long'], speed:62, badge:'', note:'Кодинг и knowledge work' },
    { id:'claude-sonnet-5-5', vendor:'Anthropic', name:'Claude Sonnet 5.5', in:2, out:10, ctx:1000000, tags:['code','tools','vision','long'], speed:105, badge:'', note:'Рабочая лошадка продакшена' },
    { id:'claude-haiku-5-5', vendor:'Anthropic', name:'Claude Haiku 5.5', in:0.10, out:0.50, ctx:200000, tags:['cheap','tools','vision'], speed:240, badge:'cheap', note:'До 100K токенов в промпте' },

    // --- Google ---
    { id:'gemini-4-carbon', vendor:'Google', name:'Gemini 4 Carbon', in:2, out:10, ctx:1000000, tags:['reasoning','code','vision','long'], speed:70, badge:'hot', note:'Промо до 30.11.2026, дальше $4/$20' },
    { id:'gemini-4-neon', vendor:'Google', name:'Gemini 4 Neon', in:3, out:15, ctx:1000000, tags:['reasoning','code','vision','long'], speed:96, badge:'new', note:'Быстрое завершение сложных задач' },
    { id:'gemini-3-8-flash', vendor:'Google', name:'Gemini 3.8 Flash', in:0.75, out:3.75, ctx:1000000, tags:['code','vision','tools','long'], speed:160, badge:'', note:'Промо до 31.12.2026' },
    { id:'gemini-3-5-flash-lite', vendor:'Google', name:'Gemini 3.5 Flash-Lite', in:0.30, out:2.50, ctx:1000000, tags:['cheap','vision','long'], speed:220, badge:'cheap', note:'Переводы и обработка потока' },

    // --- DeepSeek (цены off-peak, peak ×2) ---
    { id:'deepseek-v4-pro', vendor:'DeepSeek', name:'DeepSeek V4 Pro', in:0.66, out:1.98, ctx:1000000, tags:['reasoning','code','tools','long'], speed:74, badge:'', note:'Off-peak. В пик ×2: $1.32/$3.96' },
    { id:'deepseek-flash', vendor:'DeepSeek', name:'DeepSeek V4.1 Flash', in:0.15, out:0.60, ctx:1000000, tags:['cheap','vision','tools','long'], speed:190, badge:'cheap', note:'Off-peak. В пик ×2: $0.30/$1.20' },

    // --- xAI ---
    { id:'grok-4.7', vendor:'xAI', name:'Grok 4.7', in:2, out:6, ctx:500000, tags:['reasoning','code','vision','tools'], speed:110, badge:'new', note:'Агентный тулколлинг, cutoff май 2026' },

    // --- Mistral ---
    { id:'mistral-large-4', vendor:'Mistral', name:'Mistral Large 4', in:0.7, out:2.1, ctx:1000000, tags:['code','tools','long'], speed:120, badge:'', note:'EU-хостинг, открытые веса' },
    { id:'mistral-small-4', vendor:'Mistral', name:'Mistral Small 4', in:0.15, out:0.60, ctx:256000, tags:['cheap','code','tools'], speed:200, badge:'cheap', note:'Гибрид: instruct + reasoning' },
    { id:'ministral-3-3b', vendor:'Mistral', name:'Ministral 3 3B', in:0.10, out:0.10, ctx:256000, tags:['cheap'], speed:300, badge:'cheap', note:'Симметричный тариф, edge-задачи' },

    // --- Alibaba ---
    { id:'qwen3.8-max', vendor:'Alibaba', name:'Qwen3.8 Max', in:2, out:6, ctx:1000000, tags:['reasoning','code','vision','long'], speed:80, badge:'', note:'Флагман линейки Qwen' },
    { id:'qwen3.7-plus', vendor:'Alibaba', name:'Qwen3.7 Plus', in:0.40, out:1.60, ctx:1000000, tags:['code','tools','long'], speed:140, badge:'', note:'Выше 256K входа: $1.20/$4.80' },
    { id:'qwen3.8-flash', vendor:'Alibaba', name:'Qwen3.8 Flash', in:0.15, out:0.47, ctx:1000000, tags:['cheap','tools','long'], speed:230, badge:'cheap', note:'Дешёвые субагентные ходы' }
  ];
  window.NA_MODELS = MODELS;

  function money(usd) {
    if (currency === 'RUB') {
      const v = usd * USD_RUB;
      return v.toFixed(v < 10 ? 2 : 1) + ' ₽';
    }
    return '$' + (usd < 1 ? usd.toFixed(3).replace(/0$/, '') : usd.toFixed(2));
  }
  window.naMoney = money;

  function ctxLabel(n) { return n >= 1000000 ? (n / 1000000) + 'M' : Math.round(n / 1000) + 'K'; }

  function initCatalog() {
    const box = $('#models');
    if (!box) return;

    const state = {
      q: '', vendors: new Set(), tags: new Set(),
      maxIn: 10, maxCtx: 0, sort: 'popular', cheapOnly: false
    };

    function cardHTML(m) {
      const badge = m.badge ? `<span class="badge ${m.badge}">${m.badge === 'hot' ? 'топ' : m.badge === 'new' ? 'new' : 'дёшево'}</span>` : '';
      return `
      <article class="card glass model" data-id="${m.id}">
        <div class="model-top">
          <div><span class="vendor">${m.vendor}</span><h3>${m.name}</h3></div>
          ${badge}
        </div>
        <div class="tags">${m.tags.map(t => `<span class="tag">${TAG_RU[t] || t}</span>`).join('')}</div>
        <div class="price-row">
          <div><small>вход / 1M</small><b data-usd="${m.in}">${money(m.in)}</b></div>
          <div><small>выход / 1M</small><b data-usd="${m.out}">${money(m.out)}</b></div>
        </div>
        <div class="meta"><span>контекст ${ctxLabel(m.ctx)}</span><span>~${m.speed} tok/s</span></div>
        <p class="dim" style="font-size:.82rem;margin:0">${m.note}</p>
        <div class="model-actions">
          <button class="btn sm" data-rent="${m.id}">Арендовать</button>
          <button class="btn sm ghost" data-info="${m.id}">Инфо</button>
        </div>
      </article>`;
    }

    const TAG_RU = { reasoning:'рассуждения', code:'код', vision:'зрение', tools:'тулзы', cheap:'бюджет', long:'длинный контекст', audio:'аудио', image:'картинки' };

    function apply() {
      const q = state.q.trim().toLowerCase();
      let list = MODELS.filter(m => {
        if (q && !(m.name + ' ' + m.id + ' ' + m.vendor).toLowerCase().includes(q)) return false;
        if (state.vendors.size && !state.vendors.has(m.vendor)) return false;
        if (state.tags.size && ![...state.tags].every(t => m.tags.includes(t))) return false;
        if (m.in > state.maxIn) return false;
        if (state.maxCtx && m.ctx < state.maxCtx) return false;
        if (state.cheapOnly && m.out > 2) return false;
        return true;
      });
      const sorters = {
        popular: (a, b) => (b.badge === 'hot') - (a.badge === 'hot') || a.in - b.in,
        cheap:   (a, b) => (a.in + a.out) - (b.in + b.out),
        pricey:  (a, b) => (b.in + b.out) - (a.in + a.out),
        fast:    (a, b) => b.speed - a.speed,
        ctx:     (a, b) => b.ctx - a.ctx,
        az:      (a, b) => a.name.localeCompare(b.name)
      };
      list.sort(sorters[state.sort]);

      box.innerHTML = list.length
        ? list.map(cardHTML).join('')
        : `<div class="empty glass" style="grid-column:1/-1"><h3>Пусто</h3><p>Под такие фильтры ничего нет. Сбрось пару условий.</p><button class="btn sm ghost" id="reset2">Сбросить фильтры</button></div>`;

      $('#found').textContent = list.length;
      const r2 = $('#reset2'); if (r2) r2.addEventListener('click', resetAll);
      // карточки появляются лесенкой
      $$('.model', box).forEach((el, i) => {
        el.style.opacity = '0'; el.style.transform = 'translateY(16px)';
        setTimeout(() => { el.style.transition = 'opacity .4s, transform .4s'; el.style.opacity = '1'; el.style.transform = 'none'; }, i * 35);
      });
    }

    function resetAll() {
      state.q = ''; state.vendors.clear(); state.tags.clear();
      state.maxIn = 10; state.maxCtx = 0; state.sort = 'popular'; state.cheapOnly = false;
      $('#q').value = '';
      $$('.chip.on').forEach(c => c.classList.remove('on'));
      $('#maxIn').value = 10; $('#maxInVal').textContent = money(10);
      $('#ctxSel').value = '0'; $('#sortSel').value = 'popular';
      $('#cheapOnly').checked = false;
      apply(); toast('Фильтры сброшены', 'Показан весь каталог', 'info', 2000);
    }

    // поиск с дебаунсом
    let deb;
    $('#q').addEventListener('input', e => {
      clearTimeout(deb);
      deb = setTimeout(() => { state.q = e.target.value; apply(); }, 180);
    });
    // чипы провайдеров и возможностей
    $$('[data-vendor]').forEach(c => c.addEventListener('click', () => {
      const v = c.dataset.vendor; c.classList.toggle('on');
      state.vendors.has(v) ? state.vendors.delete(v) : state.vendors.add(v); apply();
    }));
    $$('[data-tag]').forEach(c => c.addEventListener('click', () => {
      const t = c.dataset.tag; c.classList.toggle('on');
      state.tags.has(t) ? state.tags.delete(t) : state.tags.add(t); apply();
    }));
    $('#maxIn').addEventListener('input', e => {
      state.maxIn = parseFloat(e.target.value);
      $('#maxInVal').textContent = money(state.maxIn); apply();
    });
    $('#ctxSel').addEventListener('change', e => { state.maxCtx = +e.target.value; apply(); });
    $('#sortSel').addEventListener('change', e => { state.sort = e.target.value; apply(); });
    $('#cheapOnly').addEventListener('change', e => { state.cheapOnly = e.target.checked; apply(); });
    $('#resetFilters').addEventListener('click', resetAll);

    // делегирование: аренда и инфо
    box.addEventListener('click', e => {
      const rent = e.target.closest('[data-rent]');
      const info = e.target.closest('[data-info]');
      if (rent) openRent(rent.dataset.rent);
      if (info) openInfo(info.dataset.info);
    });

    apply();
    window.naRefreshPrices = apply;   // дёргается при переключении валюты
  }

  /* ---- модалка «Инфо о модели» ---- */
  function openInfo(id) {
    const m = MODELS.find(x => x.id === id); if (!m) return;
    const body = $('#infoBody');
    body.innerHTML = `
      <span class="vendor">${m.vendor}</span>
      <h3 style="margin-top:4px">${m.name}</h3>
      <p class="dim">${m.note}</p>
      <div class="table-wrap mb">
        <table>
          <tbody>
            <tr><td>ID модели</td><td class="num mono">${m.id}</td></tr>
            <tr><td>Вход, за 1M токенов</td><td class="num">${money(m.in)}</td></tr>
            <tr><td>Выход, за 1M токенов</td><td class="num">${money(m.out)}</td></tr>
            <tr><td>Контекстное окно</td><td class="num">${m.ctx.toLocaleString('ru-RU')} токенов</td></tr>
            <tr><td>Скорость (оценка)</td><td class="num">~${m.speed} tok/s</td></tr>
            <tr><td>Batch-скидка</td><td class="num">−50%</td></tr>
          </tbody>
        </table>
      </div>
      <div class="code"><button class="copy-btn" data-copy="#infoCode">копировать</button><pre id="infoCode">curl https://api.neonapi.demo/v1/chat/completions \\
  -H "Authorization: Bearer na_live_ВАШ_КЛЮЧ" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${m.id}","messages":[{"role":"user","content":"привет"}]}'</pre></div>
      <p class="note mt">Демо-витрина. Endpoint и ключи вымышленные, реальных запросов нет.</p>`;
    openModal('#infoModal');
  }

  /* ---- модалка «Аренда»: прогресс-кнопка + выдача фейкового ключа ---- */
  function fakeKey() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789';
    let s = '';
    for (let i = 0; i < 32; i++) s += abc[Math.floor(Math.random() * abc.length)];
    return 'na_live_' + s;
  }
  window.naFakeKey = fakeKey;

  function openRent(id) {
    const m = MODELS.find(x => x.id === id); if (!m) return;
    $('#rentTitle').textContent = 'Аренда · ' + m.name;
    $('#rentDesc').textContent = `${m.vendor} · вход ${money(m.in)} / выход ${money(m.out)} за 1M токенов`;
    const btn = $('#rentConfirm');
    btn.className = 'btn'; btn.innerHTML = 'Выпустить ключ';
    btn.onclick = () => {
      // имитация запроса: прогресс внутри кнопки → спиннер → success
      btn.classList.add('loading');
      btn.innerHTML = '<span class="bar"></span><span class="spinner"></span> Выпускаем ключ…';
      const bar = btn.querySelector('.bar');
      let p = 0;
      const tick = setInterval(() => {
        p = Math.min(100, p + rnd(7, 19));
        bar.style.width = p + '%';
        if (p >= 100) {
          clearInterval(tick);
          setTimeout(() => {
            btn.classList.remove('loading'); btn.classList.add('done');
            btn.innerHTML = '✓ Ключ выпущен';
            const key = fakeKey();
            saveKey({ key, model: m.id, plan: $('#rentPlan').value, created: Date.now() });
            $('#rentResult').innerHTML = `
              <div class="key-row mt">
                <span class="dot-live"></span>
                <span class="key-val" id="newKey">${key}</span>
                <button class="btn sm ghost" data-copy="#newKey">копировать</button>
              </div>
              <p class="note">Ключ показан один раз и хранится только в твоём браузере (localStorage). Он ненастоящий.</p>`;
            toast('Ключ выпущен', m.name + ' подключена к аккаунту', 'ok');
            renderKeys();
          }, 320);
        }
      }, 130);
    };
    $('#rentResult').innerHTML = '';
    openModal('#rentModal');
  }

  /* ---- хранилище ключей (localStorage) ---- */
  function getKeys() { try { return JSON.parse(localStorage.getItem('na_keys') || '[]'); } catch { return []; } }
  function saveKey(k) { const all = getKeys(); all.unshift(k); localStorage.setItem('na_keys', JSON.stringify(all.slice(0, 12))); }
  function renderKeys() {
    const box = $('#keyList'); if (!box) return;
    const all = getKeys();
    if (!all.length) {
      box.innerHTML = `<div class="empty glass"><p>Ключей пока нет. Выпусти первый — кнопка ниже.</p></div>`;
      return;
    }
    box.innerHTML = all.map((k, i) => `
      <div class="key-row">
        <span class="dot-live"></span>
        <span class="key-val" id="k${i}">${k.key.slice(0, 12)}${'•'.repeat(18)}${k.key.slice(-4)}</span>
        <span class="key-meta">${k.model} · ${k.plan} · ${new Date(k.created).toLocaleDateString('ru-RU')}</span>
        <button class="btn sm ghost" data-copy="${k.key}">копировать</button>
        <button class="btn sm ghost" data-del="${k.created}">удалить</button>
      </div>`).join('');
    $$('[data-del]', box).forEach(b => b.addEventListener('click', () => {
      const rest = getKeys().filter(x => String(x.created) !== b.dataset.del);
      localStorage.setItem('na_keys', JSON.stringify(rest));
      renderKeys(); toast('Ключ отозван', 'Он больше не в списке', 'info', 2500);
    }));
  }
  window.naRenderKeys = renderKeys;

  function initKeysPage() {
    if (!$('#keyList')) return;
    renderKeys();
    $('#genKey').addEventListener('click', () => {
      saveKey({ key: fakeKey(), model: 'universal-router', plan: 'Pay-as-you-go', created: Date.now() });
      renderKeys(); toast('Готово', 'Универсальный ключ создан', 'ok');
    });
    $('#clearKeys').addEventListener('click', () => {
      localStorage.removeItem('na_keys'); renderKeys();
      toast('Очищено', 'Все демо-ключи удалены', 'info');
    });
  }

  /* ------------------------------------------------------------
     13. КАЛЬКУЛЯТОР СТОИМОСТИ
     Считает по реальным прайсам, показывает и месячную смету.
     ------------------------------------------------------------ */
  function initCalc() {
    const sel = $('#calcModel'); if (!sel) return;
    sel.innerHTML = MODELS.map(m => `<option value="${m.id}">${m.vendor} — ${m.name}</option>`).join('');
    sel.value = 'claude-sonnet-5-5';
    const inR = $('#calcIn'), outR = $('#calcOut'), cacheR = $('#calcCache'), batch = $('#calcBatch');

    function calc() {
      const m = MODELS.find(x => x.id === sel.value);
      const tin = +inR.value, tout = +outR.value, cache = +cacheR.value / 100;
      const k = batch.checked ? 0.5 : 1;
      // кэшированный вход считаем по 0.1 от базовой ставки (типовой множитель)
      const cost = ((tin * (1 - cache) * m.in) + (tin * cache * m.in * 0.1) + (tout * m.out)) * k;
      $('#calcDay').textContent = money(cost);
      $('#calcMonth').textContent = money(cost * 30);
      $('#calcYear').textContent = money(cost * 365);
      $('#calcReq').textContent = money(cost / 1000);
      $('#calcInVal').textContent = tin.toLocaleString('ru-RU');
      $('#calcOutVal').textContent = tout.toLocaleString('ru-RU');
      $('#calcCacheVal').textContent = cacheR.value + '%';
      $('#calcNote').textContent = `${m.name}: вход ${money(m.in)}, выход ${money(m.out)} за 1M токенов${batch.checked ? ' · применена batch-скидка 50%' : ''}`;
    }
    [sel, inR, outR, cacheR, batch].forEach(el => el.addEventListener('input', calc));
    calc();
    window.naRecalc = calc;
  }

  /* ------------------------------------------------------------
     14. DRAG & DROP: приоритет моделей в роутере
     Работает и мышью (HTML5 DnD), и с клавиатуры (стрелки).
     ------------------------------------------------------------ */
  function initDnD() {
    const lists = $$('.dnd-list'); if (!lists.length) return;
    let dragged = null;

    function refreshPrio() {
      const active = $('#dndActive');
      if (active) $$('.dnd-item', active).forEach((el, i) => { el.querySelector('.prio').textContent = '#' + (i + 1); });
      const total = $$('.dnd-item', active || lists[0]).length;
      const out = $('#dndSummary');
      if (out) out.textContent = total ? `В роутере ${total} модел${total === 1 ? 'ь' : total < 5 ? 'и' : 'ей'}. Порядок = приоритет fallback.` : 'Роутер пуст — перетащи сюда хотя бы одну модель.';
    }

    $$('.dnd-item').forEach(item => {
      item.setAttribute('draggable', 'true');
      item.tabIndex = 0;
      item.addEventListener('dragstart', e => {
        dragged = item; item.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.dataset.model || '');
      });
      item.addEventListener('dragend', () => { item.classList.remove('dragging'); dragged = null; refreshPrio(); });
      // клавиатурная альтернатива: Enter/Space переносит между колонками
      item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const target = lists.find(l => l !== item.parentElement);
          target.appendChild(item); item.focus(); refreshPrio();
          toast('Перенесено', item.dataset.model + ' → ' + (target.id === 'dndActive' ? 'в роутер' : 'в резерв'), 'info', 1800);
        }
      });
    });

    lists.forEach(list => {
      list.addEventListener('dragover', e => {
        e.preventDefault(); list.classList.add('over');
        const after = [...list.querySelectorAll('.dnd-item:not(.dragging)')].find(el => {
          const r = el.getBoundingClientRect();
          return e.clientY <= r.top + r.height / 2;
        });
        if (!dragged) return;
        after ? list.insertBefore(dragged, after) : list.appendChild(dragged);
      });
      list.addEventListener('dragleave', () => list.classList.remove('over'));
      list.addEventListener('drop', e => {
        e.preventDefault(); list.classList.remove('over'); refreshPrio();
        toast('Роутер обновлён', 'Порядок сохранён локально', 'ok', 2000);
      });
    });
    refreshPrio();
  }

  /* ------------------------------------------------------------
     15. ФОРМЫ: live-валидация, shake, прогресс-отправка
     ------------------------------------------------------------ */
  const RULES = {
    name:    v => v.trim().length >= 2            || 'Минимум 2 символа',
    email:   v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) || 'Похоже, в адресе опечатка',
    company: v => v.trim().length === 0 || v.trim().length >= 2 || 'Слишком коротко',
    msg:     v => v.trim().length >= 12           || 'Опиши задачу хотя бы в 12 символах',
    budget:  v => v === '' || (+v >= 0 && +v <= 10000000) || 'От 0 до 10 000 000'
  };

  function validateField(field) {
    const input = field.querySelector('input, textarea, select');
    if (!input) return true;
    const rule = RULES[input.name];
    if (!rule) return true;
    const res = rule(input.value);
    const ok = res === true;
    field.classList.toggle('ok', ok && input.value.trim() !== '');
    field.classList.toggle('bad', !ok && input.value.trim() !== '');
    const hint = field.querySelector('.hint');
    if (hint) hint.textContent = ok ? '' : res;
    return ok;
  }

  function initForms() {
    $$('form[data-validate]').forEach(form => {
      const fields = $$('.field', form);
      fields.forEach(f => {
        const input = f.querySelector('input, textarea, select');
        if (!input) return;
        input.addEventListener('input', () => validateField(f));
        input.addEventListener('blur', () => validateField(f));
      });

      form.addEventListener('submit', e => {
        e.preventDefault();
        let allOk = true;
        fields.forEach(f => { if (!validateField(f)) allOk = false; });
        const agree = form.querySelector('[name=agree]');
        if (agree && !agree.checked) { allOk = false; toast('Нужно согласие', 'Отметь галочку обработки данных', 'err'); }

        if (!allOk) {
          form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
          const bad = form.querySelector('.field.bad input, .field.bad textarea');
          if (bad) bad.focus();
          toast('Проверь поля', 'Красным подсвечено то, что нужно поправить', 'err');
          return;
        }

        const btn = form.querySelector('[type=submit]');
        const original = btn.innerHTML;
        btn.classList.add('loading');
        btn.innerHTML = '<span class="bar"></span><span class="spinner"></span> Отправляем…';
        const bar = btn.querySelector('.bar');
        let p = 0;
        const t = setInterval(() => {
          p = Math.min(100, p + rnd(9, 22));
          bar.style.width = p + '%';
          if (p >= 100) {
            clearInterval(t);
            setTimeout(() => {
              btn.classList.remove('loading'); btn.classList.add('done');
              btn.innerHTML = '✓ Отправлено';
              toast('Заявка принята', 'Демо-форма: данные никуда не ушли', 'ok', 5000);
              setTimeout(() => {
                form.reset();
                fields.forEach(f => f.classList.remove('ok', 'bad'));
                btn.classList.remove('done'); btn.innerHTML = original;
              }, 2200);
            }, 300);
          }
        }, 140);
      });
    });
  }

  /* ------------------------------------------------------------
     16. ПЕРЕКЛЮЧАТЕЛЬ ВАЛЮТЫ (USD ⇄ RUB)
     ------------------------------------------------------------ */
  function initCurrency() {
    const btns = $$('[data-cur]');
    if (!btns.length) return;
    function paint() {
      btns.forEach(b => b.classList.toggle('on', b.dataset.cur === currency));
      // пересчёт всех статичных цен с data-usd
      $$('[data-usd]').forEach(el => { el.textContent = money(parseFloat(el.dataset.usd)); });
      if (window.naRefreshPrices) window.naRefreshPrices();
      if (window.naRecalc) window.naRecalc();
      const mi = $('#maxInVal'); if (mi) mi.textContent = money(parseFloat($('#maxIn').value));
    }
    btns.forEach(b => b.addEventListener('click', () => {
      currency = b.dataset.cur;
      localStorage.setItem('na_cur', currency);
      paint();
      toast('Валюта: ' + currency, currency === 'RUB' ? `Курс ЦБ РФ ${USD_RUB} ₽ за $1` : 'Прайсы провайдеров в долларах', 'info', 2600);
    }));
    paint();
  }

  /* ------------------------------------------------------------
     17. ТЕРМИНАЛ-ДЕМО НА ГЛАВНОЙ (печатающийся ответ)
     ------------------------------------------------------------ */
  function initTerminal() {
    const el = $('#termOut'); if (!el) return;
    const script = [
      { t: '$ curl https://api.neonapi.demo/v1/chat/completions \\\n', c: 'c' },
      { t: '    -H "Authorization: Bearer na_live_7Kq…9xF" \\\n', c: 'c' },
      { t: '    -d \'{"model":"claude-sonnet-5-5","stream":true}\'\n\n', c: 'c' },
      { t: '← 200 OK  ', c: 's' },
      { t: 'x-router: eu-frankfurt-2  x-latency: 214ms\n', c: 'c' },
      { t: '{\n  "model": ', c: '' },
      { t: '"claude-sonnet-5-5"', c: 's' },
      { t: ',\n  "usage": { "input": ', c: '' },
      { t: '1284', c: 'k' },
      { t: ', "output": ', c: '' },
      { t: '391', c: 'k' },
      { t: ' },\n  "cost_usd": ', c: '' },
      { t: '0.006478', c: 'k' },
      { t: '\n}\n', c: '' },
      { t: '\n✓ один ключ — 23 модели у 7 провайдеров', c: 's' }
    ];
    let i = 0, ch = 0;
    el.innerHTML = '';
    function type() {
      if (i >= script.length) {
        const caret = document.createElement('span'); caret.className = 'caret';
        el.appendChild(caret);
        setTimeout(() => { i = 0; ch = 0; el.innerHTML = ''; type(); }, 6000);
        return;
      }
      const part = script[i];
      if (ch === 0) {
        const span = document.createElement('span');
        span.className = part.c; span.dataset.i = i;
        el.appendChild(span);
      }
      const span = el.querySelector(`span[data-i="${i}"]`);
      span.textContent += part.t[ch];
      ch++;
      if (ch >= part.t.length) { i++; ch = 0; }
      setTimeout(type, part.c === 'c' ? 12 : 26);
    }
    // стартуем, когда блок попал в кадр
    const io = new IntersectionObserver(en => {
      if (en[0].isIntersecting) { type(); io.disconnect(); }
    }, { threshold: .3 });
    io.observe(el);
  }

  /* ------------------------------------------------------------
     18. СЧЁТЧИКИ ЦИФР
     ------------------------------------------------------------ */
  function initCounters() {
    $$('[data-count]').forEach(el => {
      const target = parseFloat(el.dataset.count);
      const dec = (el.dataset.dec | 0);
      const io = new IntersectionObserver(en => {
        if (!en[0].isIntersecting) return;
        io.disconnect();
        const dur = 1300, t0 = performance.now();
        (function step(now) {
          const k = clamp((now - t0) / dur, 0, 1);
          const eased = 1 - Math.pow(1 - k, 3);
          el.textContent = (target * eased).toFixed(dec);
          if (k < 1) requestAnimationFrame(step);
        })(t0);
      }, { threshold: .5 });
      io.observe(el);
    });
  }

  /* ------------------------------------------------------------
     19. МЕЛОЧИ: год в футере, «наверх», фильтр блога
     ------------------------------------------------------------ */
  function initMisc() {
    $$('[data-year]').forEach(el => el.textContent = new Date().getFullYear());

    const up = $('#toTop');
    if (up) {
      addEventListener('scroll', () => { up.style.opacity = scrollY > 600 ? '1' : '0'; up.style.pointerEvents = scrollY > 600 ? 'auto' : 'none'; }, { passive: true });
      up.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
    }

    // фильтр статей по рубрике
    const posts = $$('[data-cat]');
    if (posts.length) {
      $$('[data-filter-cat]').forEach(btn => btn.addEventListener('click', () => {
        $$('[data-filter-cat]').forEach(b => b.classList.remove('on'));
        btn.classList.add('on');
        const cat = btn.dataset.filterCat;
        let shown = 0;
        posts.forEach(p => {
          const ok = cat === 'all' || p.dataset.cat === cat;
          p.style.display = ok ? '' : 'none';
          if (ok) shown++;
        });
        const c = $('#postCount'); if (c) c.textContent = shown;
      }));
    }

    // подписка в футере — тоже через тост, без alert
    const sub = $('#subForm');
    if (sub) sub.addEventListener('submit', e => {
      e.preventDefault();
      const val = sub.querySelector('input').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(val)) {
        sub.classList.remove('shake'); void sub.offsetWidth; sub.classList.add('shake');
        toast('Проверь почту', 'Адрес выглядит некорректно', 'err'); return;
      }
      toast('Подписка оформлена', 'Демо: письма приходить не будут', 'ok');
      sub.reset();
    });
  }

  /* ---------- запуск ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initToasts();      // первым: остальные блоки могут звать toast()
    initSky();
    initCursor();
    initRipple();
    initNav();
    initReveal();
    initCardGlow();
    initModals();
    initAccordion();
    initTabs();
    initCopy();
    initCatalog();
    initKeysPage();
    initCalc();
    initDnD();
    initForms();
    initCurrency();
    initTerminal();
    initCounters();
    initMisc();
  });
})();