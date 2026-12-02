/* =========================================================
   Marian Angeles — Editorial Remaster v2.0 (Awwwards Edition)
   Stack: Lenis + GSAP 3 + ScrollTrigger + Taxi.js + Canvas
   ---------------------------------------------------------
   Arquitectura:
   1. Bucle RAF unificado (gsap.ticker -> Lenis + Silk BG + Shimmer)
   2. Cursor global de pincel cosmético (#ma-brush-cursor) +
      partículas de polvo iluminador (#ma-shimmer-canvas)
   3. Hero Editorial Interactivo Antes/Después (#home) +
      SplitText cinético + Tarjeta "Agenda Abierta"
   4. Atmósferas cosméticas dinámicas (data-bg-theme) +
      textura de satín líquido (#ma-silk-bg)
   5. Acto 2 (#ritual), Acto 3 (#brush-reveal), Galería Horizontal
      fijada (#gallery), Acto 4 (#services), Acto 5 (#contact)
   6. Transiciones SPA Taxi.js (.ma-page-transition) con ciclo
      de vida limpio (cero fugas de memoria)
   ========================================================= */
(function () {
    'use strict';

    var root = document.documentElement;
    var gsap = window.gsap;
    var ScrollTrigger = window.ScrollTrigger;
    var hasGSAP = !!gsap;
    var hasST = hasGSAP && !!ScrollTrigger;
    var hasLenis = typeof window.Lenis === 'function';
    var prefersReduced = matches('(prefers-reduced-motion: reduce)');
    var isFinePointer = matches('(hover: hover) and (pointer: fine)');

    var lenis = null;
    var activeMM = null;
    var viewAC = null; // AbortController para limpiar listeners al cambiar vista SPA
    var viewResizeObservers = [];
    var silkController = null;
    var shimmerController = null;
    var cursorController = null;
    var currentAtmo = 'ivory';
    var taxiInstance = null;

    var ATMO_PALETTE = {
        ivory:     { bg: '#FAF6F1', gl: [[0.98, 0.96, 0.94], [0.95, 0.90, 0.84], [0.85, 0.72, 0.42]], ribbons: ['rgba(230,201,148,0.34)', 'rgba(243,231,217,0.45)', 'rgba(212,175,55,0.16)'] },
        champagne: { bg: '#F3E7D9', gl: [[0.95, 0.90, 0.85], [0.89, 0.80, 0.70], [0.83, 0.68, 0.22]], ribbons: ['rgba(212,175,55,0.22)', 'rgba(166,124,82,0.18)', 'rgba(255,250,242,0.42)'] },
        rose:      { bg: '#EFE0D6', gl: [[0.94, 0.88, 0.84], [0.88, 0.76, 0.72], [0.84, 0.67, 0.34]], ribbons: ['rgba(217,164,150,0.26)', 'rgba(212,175,55,0.18)', 'rgba(250,240,234,0.42)'] },
        espresso:  { bg: '#1A1512', gl: [[0.10, 0.08, 0.07], [0.18, 0.13, 0.10], [0.83, 0.69, 0.22]], ribbons: ['rgba(212,175,55,0.24)', 'rgba(166,124,82,0.22)', 'rgba(230,201,148,0.14)'] },
        pearl:     { bg: '#FFFFFF', gl: [[1.00, 0.99, 0.98], [0.96, 0.92, 0.87], [0.86, 0.74, 0.45]], ribbons: ['rgba(243,231,217,0.52)', 'rgba(212,175,55,0.16)', 'rgba(230,201,148,0.28)'] }
    };

    // -------------------------------------------------------
    // Utilidades
    // -------------------------------------------------------
    function matches(q) {
        return !!(window.matchMedia && window.matchMedia(q).matches);
    }

    function toArray(list) {
        return Array.prototype.slice.call(list || []);
    }

    function clamp(v, min, max) {
        return Math.min(max, Math.max(min, v));
    }

    function safe(name, fn) {
        try {
            fn();
        } catch (err) {
            if (window.console && console.warn) {
                console.warn('[editorial-remaster] "' + name + '" desactivado:', err);
            }
        }
    }

    function releasePreload() {
        root.classList.remove('er-preload');
    }

    function easeOutExpo(t) {
        return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    }

    function getScrollMargin(el) {
        var val = parseFloat(window.getComputedStyle(el).scrollMarginTop);
        return isNaN(val) ? 0 : val;
    }

    function sendGa4(eventName, params) {
        try {
            if (typeof window.gtag === 'function') {
                window.gtag('event', eventName, params);
            } else if (Array.isArray(window.dataLayer)) {
                var payload = { event: eventName };
                Object.keys(params || {}).forEach(function (k) { payload[k] = params[k]; });
                window.dataLayer.push(payload);
            }
        } catch (e) { /* silencioso */ }
    }

    function addViewListener(target, type, handler, opts) {
        if (!target) return;
        var options = typeof opts === 'object' && opts !== null ? Object.assign({}, opts) : { capture: !!opts };
        if (viewAC && viewAC.signal) options.signal = viewAC.signal;
        target.addEventListener(type, handler, options);
    }

    function trackObserver(ro) {
        if (ro) viewResizeObservers.push(ro);
        return ro;
    }

    // -------------------------------------------------------
    // Scroll programático unificado (Lenis + pin-spacer aware)
    // -------------------------------------------------------
    function erScrollTo(target, immediate) {
        var y;
        if (typeof target === 'number') {
            y = target;
        } else {
            var el = typeof target === 'string' ? document.querySelector(target) : target;
            if (!el || !el.getBoundingClientRect) return;
            var anchor = (el.parentElement && el.parentElement.classList.contains('pin-spacer')) ? el.parentElement : el;
            y = anchor.getBoundingClientRect().top + window.pageYOffset - getScrollMargin(el);
        }
        y = Math.max(0, Math.round(y));

        if (lenis) {
            lenis.scrollTo(y, immediate ? { immediate: true, force: true } : { duration: 1.3, easing: easeOutExpo });
        } else {
            window.scrollTo({ top: y, behavior: (immediate || prefersReduced) ? 'auto' : 'smooth' });
        }
    }
    window.erScrollTo = erScrollTo;

    // -------------------------------------------------------
    // 1. Bucle RAF Unificado (Lenis + Silk BG + Shimmer)
    // -------------------------------------------------------
    var rafCallbacks = [];
    var viewFrameCallbacks = [];
    var unifiedStarted = false;

    function registerFrame(fn) {
        rafCallbacks.push(fn);
    }

    function registerViewFrame(fn) {
        viewFrameCallbacks.push(fn);
    }

    function startUnifiedTicker() {
        if (unifiedStarted) return;
        unifiedStarted = true;

        var lastNow = performance.now();
        function runFrame(nowMs) {
            var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastNow) / 1000));
            lastNow = nowMs;
            if (lenis) lenis.raf(nowMs);
            for (var i = 0; i < rafCallbacks.length; i++) {
                rafCallbacks[i](nowMs, dt);
            }
            for (var j = 0; j < viewFrameCallbacks.length; j++) {
                viewFrameCallbacks[j](nowMs, dt);
            }
        }

        if (hasGSAP) {
            gsap.ticker.add(function (timeSec) { runFrame(timeSec * 1000); });
            gsap.ticker.lagSmoothing(0);
        } else {
            var loop = function (t) {
                runFrame(t);
                window.requestAnimationFrame(loop);
            };
            window.requestAnimationFrame(loop);
        }
    }

    // -------------------------------------------------------
    // 2. Lenis (smooth scroll) + Modal + Anclas
    // -------------------------------------------------------
    function initLenis() {
        if (!hasLenis || prefersReduced) return;

        lenis = new window.Lenis({
            lerp: 0.085,
            smoothWheel: true,
            wheelMultiplier: 0.95,
            touchMultiplier: 1.4,
            syncTouch: false
        });
        window.lenis = lenis;

        if (hasST) {
            lenis.on('scroll', ScrollTrigger.update);
        }

        var modal = document.getElementById('galleryModal');
        if (modal && 'MutationObserver' in window) {
            new MutationObserver(function () {
                if (!lenis) return;
                if (modal.classList.contains('active')) lenis.stop();
                else lenis.start();
            }).observe(modal, { attributes: true, attributeFilter: ['class'] });
        }
    }

    function initAnchors() {
        document.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var link = e.target.closest && e.target.closest('a[href]');
            if (!link || link.target === '_blank') return;

            var rawHref = link.getAttribute('href') || '';
            if (!rawHref || rawHref.indexOf('mailto:') === 0 || rawHref.indexOf('tel:') === 0) return;

            var hash = '';
            var isSamePage = false;
            if (rawHref.charAt(0) === '#') {
                hash = rawHref;
                isSamePage = true;
            } else if (link.origin === window.location.origin && link.hash && link.hash.length > 1) {
                hash = link.hash;
                isSamePage = (link.pathname.replace(/\/index\.html$/, '/') === window.location.pathname.replace(/\/index\.html$/, '/'));
            } else {
                return;
            }

            if (!hash || hash.length < 2) return;
            var targetId;
            try { targetId = decodeURIComponent(hash.slice(1)); } catch (err) { return; }
            var target = document.getElementById(targetId);

            // Cierra el menú móvil si estaba abierto
            var navMenu = document.getElementById('navMenu');
            var navToggle = document.getElementById('navToggle');
            if (navMenu && navMenu.classList.contains('active')) {
                navMenu.classList.remove('active');
                if (navToggle) navToggle.classList.remove('active');
            }

            // Enlace con #ancla hacia otra vista (ej. desde una zona hacia index.html#services)
            if ((!isSamePage || !target) && taxiInstance) {
                var destBase = rawHref.charAt(0) === '#'
                    ? (window.__maHomeUrl || '../index.html')
                    : link.href.split('#')[0];
                e.preventDefault();
                window.__maPendingHash = '#' + targetId;
                taxiInstance.navigateTo(destBase);
                return;
            }
            if (!target) return;

            e.preventDefault();
            erScrollTo(target);
        });
    }

    // -------------------------------------------------------
    // 3. Shader WebGL de Satín Líquido Cosmético (#ma-silk-bg)
    //    con fallback automático a Canvas 2D
    // -------------------------------------------------------
    function initSilkWebGL(canvas) {
        var gl = null;
        try {
            gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' })
              || canvas.getContext('experimental-webgl', { alpha: true, antialias: false });
        } catch (e) { gl = null; }
        if (!gl) return null;

        var vsSrc = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}';
        var fsSrc = [
            'precision mediump float;',
            'uniform vec2 uRes;',
            'uniform vec2 uMouse;',
            'uniform float uTime;',
            'uniform float uVel;',
            'uniform vec3 uColA;',
            'uniform vec3 uColB;',
            'uniform vec3 uAccent;',
            'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
            'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
            'return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}',
            'float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*noise(p);p*=2.02;a*=0.5;}return v;}',
            'void main(){',
            '  vec2 uv=gl_FragCoord.xy/uRes;',
            '  vec2 p=(uv-0.5)*vec2(uRes.x/max(uRes.y,1.0),1.0);',
            '  float md=length(uv-uMouse);',
            '  vec2 warp=vec2(fbm(p*2.1+vec2(uTime*0.14,uTime*0.09)),fbm(p*2.1+vec2(-uTime*0.11,uTime*0.13)+3.1));',
            '  float silk=fbm(p*2.6+warp*(1.35+uVel*0.18)+exp(-md*3.2)*0.45);',
            '  float sheen=smoothstep(0.58,0.88,silk);',
            '  vec3 col=mix(uColA,uColB,smoothstep(0.22,0.78,silk));',
            '  col=mix(col,uAccent,sheen*0.42+exp(-md*4.2)*0.16);',
            '  gl_FragColor=vec4(col,0.92);',
            '}'
        ].join('\n');

        function compile(type, src) {
            var s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
            return s;
        }
        var vs = compile(gl.VERTEX_SHADER, vsSrc);
        var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;

        var prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        gl.useProgram(prog);

        var buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(prog, 'aPos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        var uRes = gl.getUniformLocation(prog, 'uRes');
        var uMouse = gl.getUniformLocation(prog, 'uMouse');
        var uTime = gl.getUniformLocation(prog, 'uTime');
        var uVel = gl.getUniformLocation(prog, 'uVel');
        var uColA = gl.getUniformLocation(prog, 'uColA');
        var uColB = gl.getUniformLocation(prog, 'uColB');
        var uAccent = gl.getUniformLocation(prog, 'uAccent');

        var tMouse = { x: 0.5, y: 0.5 }, cMouse = { x: 0.5, y: 0.5 };
        var curA = [0.98, 0.96, 0.94], curB = [0.95, 0.90, 0.84], curC = [0.85, 0.72, 0.42];
        var phase = 0, smoothVel = 0;

        window.addEventListener('pointermove', function (e) {
            tMouse.x = e.clientX / Math.max(window.innerWidth, 1);
            tMouse.y = 1 - (e.clientY / Math.max(window.innerHeight, 1));
        }, { passive: true });

        function resize() {
            var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
            canvas.width = Math.max(1, Math.round(window.innerWidth * dpr * 0.65));
            canvas.height = Math.max(1, Math.round(window.innerHeight * dpr * 0.65));
            gl.viewport(0, 0, canvas.width, canvas.height);
        }
        resize();
        window.addEventListener('resize', resize, { passive: true });

        function lerp3(curr, target, k) {
            curr[0] += (target[0] - curr[0]) * k;
            curr[1] += (target[1] - curr[1]) * k;
            curr[2] += (target[2] - curr[2]) * k;
        }

        registerFrame(function (now, dt) {
            if (document.hidden || !canvas.width || !canvas.height) return;
            var rawVel = (lenis && typeof lenis.velocity === 'number') ? Math.abs(lenis.velocity) : 0;
            smoothVel += (Math.min(18, rawVel) - smoothVel) * 0.06;
            phase += dt * (0.85 + smoothVel * 0.08);
            cMouse.x += (tMouse.x - cMouse.x) * 0.05;
            cMouse.y += (tMouse.y - cMouse.y) * 0.05;

            var isDark = root.getAttribute('data-theme') === 'dark';
            var pal = isDark ? ATMO_PALETTE.espresso : (ATMO_PALETTE[currentAtmo] || ATMO_PALETTE.ivory);
            lerp3(curA, pal.gl[0], 0.05);
            lerp3(curB, pal.gl[1], 0.05);
            lerp3(curC, pal.gl[2], 0.05);

            gl.uniform2f(uRes, canvas.width, canvas.height);
            gl.uniform2f(uMouse, cMouse.x, cMouse.y);
            gl.uniform1f(uTime, phase);
            gl.uniform1f(uVel, smoothVel * 0.12);
            gl.uniform3fv(uColA, curA);
            gl.uniform3fv(uColB, curB);
            gl.uniform3fv(uAccent, curC);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });

        canvas.setAttribute('data-renderer', 'webgl-silk');
        return { resize: resize, mode: 'webgl' };
    }

    function initSilkBg() {
        var canvas = document.getElementById('ma-silk-bg');
        if (!canvas || prefersReduced) return null;

        // Primero intentamos el shader WebGL de satín líquido; si no está disponible, fallback Canvas 2D
        var webglCtrl = initSilkWebGL(canvas);
        if (webglCtrl) return webglCtrl;

        if (!canvas.getContext) return null;
        var ctx = canvas.getContext('2d');
        var w = 0, h = 0, dpr = 1;
        var phase = 0;
        var smoothVel = 0;

        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            w = window.innerWidth;
            h = window.innerHeight;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        resize();
        window.addEventListener('resize', resize, { passive: true });

        function tick(now, dt) {
            if (document.hidden || !w || !h) return;
            var rawVel = (lenis && typeof lenis.velocity === 'number') ? lenis.velocity : 0;
            smoothVel += (clamp(rawVel, -40, 40) - smoothVel) * 0.08;
            phase += dt * (0.28 + Math.min(1.6, Math.abs(smoothVel) * 0.045));

            var isDark = root.getAttribute('data-theme') === 'dark';
            var pal = isDark ? ATMO_PALETTE.espresso : (ATMO_PALETTE[currentAtmo] || ATMO_PALETTE.ivory);
            var ribbons = pal.ribbons;

            ctx.clearRect(0, 0, w, h);

            for (var r = 0; r < ribbons.length; r++) {
                var baseY = h * (0.24 + r * 0.27);
                var amp = (28 + r * 14) + Math.min(28, Math.abs(smoothVel) * 0.65);
                var freq = 0.0022 + r * 0.00055;
                var speedOffset = phase * (0.9 + r * 0.25) + r * 2.1;

                ctx.beginPath();
                ctx.moveTo(0, h);
                ctx.lineTo(0, baseY);
                var step = Math.max(48, Math.round(w / 14));
                for (var x = 0; x <= w + step; x += step) {
                    var y = baseY
                        + Math.sin(x * freq + speedOffset) * amp
                        + Math.cos(x * freq * 0.55 - speedOffset * 0.7) * (amp * 0.45);
                    ctx.lineTo(x, y);
                }
                ctx.lineTo(w, h);
                ctx.closePath();

                var grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + h * 0.45);
                grad.addColorStop(0, ribbons[r]);
                grad.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = grad;
                ctx.fill();
            }
        }

        canvas.setAttribute('data-renderer', 'canvas2d-silk');
        registerFrame(tick);
        return { resize: resize, mode: '2d' };
    }

    // -------------------------------------------------------
    // 4. Partículas de Polvo Iluminador (#ma-shimmer-canvas)
    //    Desktop: estela del pincel · Móvil: destellos 24K al toque y al maquillar
    // -------------------------------------------------------
    function initShimmerCanvas() {
        var canvas = document.getElementById('ma-shimmer-canvas');
        if (!canvas || !canvas.getContext || prefersReduced) return null;

        var ctx = canvas.getContext('2d');
        var w = 0, h = 0, dpr = 1;
        var MAX = isFinePointer ? 90 : 32;
        var pool = [];
        var wasDirty = false;
        var COLORS = [
            [212, 175, 55],  // Oro puro
            [230, 201, 148], // Champagne
            [255, 248, 232]  // Perla luminosa
        ];

        for (var i = 0; i < MAX; i++) {
            pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 1, life: 0, maxLife: 1, col: COLORS[0] });
        }

        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, isFinePointer ? 2 : 1.5);
            w = window.innerWidth;
            h = window.innerHeight;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        resize();
        window.addEventListener('resize', resize, { passive: true });

        function spawn(x, y, count, boost, customRgb) {
            var spawned = 0;
            for (var i = 0; i < MAX && spawned < count; i++) {
                var p = pool[i];
                if (!p.active) {
                    var angle = Math.random() * Math.PI * 2;
                    var speed = (8 + Math.random() * 28) * (boost ? 1.45 : 1);
                    p.active = true;
                    p.x = x + (Math.random() - 0.5) * 10;
                    p.y = y + (Math.random() - 0.5) * 10;
                    p.vx = Math.cos(angle) * speed;
                    p.vy = Math.sin(angle) * speed + 6;
                    p.r = (1.1 + Math.random() * 2.1) * (boost ? 1.25 : 1);
                    p.life = 0;
                    p.maxLife = 0.42 + Math.random() * 0.45;
                    p.col = customRgb || COLORS[Math.floor(Math.random() * COLORS.length)];
                    spawned++;
                    wasDirty = true;
                }
            }
        }

        // En móvil/táctil: destello sutil de polvo dorado 24K al tocar botones y tarjetas
        if (!isFinePointer) {
            var TOUCH_SEL = 'a, button, .service-card, .service-area-card, .ma-deck-stage, .ma-layer-step, .gallery-item, .ma-zone-swatch, .ma-atlas-card';
            document.addEventListener('pointerdown', function (e) {
                if (e.pointerType === 'mouse') return;
                var t = e.target;
                if (t && t.closest && t.closest(TOUCH_SEL)) {
                    spawn(e.clientX, e.clientY, 6, true);
                }
            }, { passive: true });
        }

        function tick(now, dt) {
            if (document.hidden || !w || !h || !wasDirty) return;
            var any = false;
            ctx.clearRect(0, 0, w, h);

            for (var i = 0; i < MAX; i++) {
                var p = pool[i];
                if (!p.active) continue;
                p.life += dt;
                if (p.life >= p.maxLife) {
                    p.active = false;
                    continue;
                }
                any = true;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vx *= 0.94;
                p.vy *= 0.94;

                var progress = p.life / p.maxLife;
                var alpha = (1 - progress) * (0.65 + 0.35 * Math.sin(progress * Math.PI * 3));
                var rad = p.r * (1 - progress * 0.45);
                var c = p.col;

                ctx.beginPath();
                ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha.toFixed(3) + ')';
                ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
                ctx.fill();
            }
            wasDirty = any;
            return any;
        }

        registerFrame(tick);
        return { spawn: spawn };
    }

    // -------------------------------------------------------
    // 5. Cursor Global de Pincel Cosmético (#ma-brush-cursor)
    // -------------------------------------------------------
    function initGlobalBrushCursor() {
        var el = document.getElementById('ma-brush-cursor');
        if (!el || !hasGSAP || !isFinePointer || prefersReduced) return null;

        root.classList.add('ma-cursor-ready');
        var xTo = gsap.quickTo(el, 'x', { duration: 0.16, ease: 'power3.out' });
        var yTo = gsap.quickTo(el, 'y', { duration: 0.16, ease: 'power3.out' });
        var rTo = gsap.quickTo(el, 'rotation', { duration: 0.32, ease: 'power2.out' });

        var lastX = null, lastY = null, distAccum = 0;
        var mode = 'default';
        var restTimer = 0;

        function setMode(next) {
            if (mode === next) return;
            mode = next;
            el.classList.toggle('is-hover', next === 'hover');
            el.classList.toggle('is-painting', next === 'painting');
        }

        window.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
            el.classList.add('is-visible');
            xTo(e.clientX - 4);
            yTo(e.clientY - 4);

            if (lastX !== null) {
                var dx = e.clientX - lastX;
                var dy = e.clientY - lastY;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > 2) {
                    // Rotación orgánica del pincel según vector de velocidad (atan2)
                    var angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
                    var tilt = clamp(angleDeg * 0.14, -26, 26);
                    rTo(tilt);
                    window.clearTimeout(restTimer);
                    restTimer = window.setTimeout(function () { rTo(0); }, 180);

                    distAccum += dist;
                    var threshold = mode === 'painting' ? 7 : 16;
                    if (shimmerController && distAccum >= threshold) {
                        distAccum = 0;
                        shimmerController.spawn(e.clientX, e.clientY, mode === 'painting' ? 3 : 1, mode !== 'default');
                    }
                }
            }
            lastX = e.clientX;
            lastY = e.clientY;
        }, { passive: true });

        document.addEventListener('pointerleave', function () {
            el.classList.remove('is-visible');
        });

        // Estados interactivos delegados (sobreviven a transiciones SPA de Taxi.js)
        var PAINT_SEL = '.ma-hero-stage';
        var HOVER_SEL = 'a, button, .service-card, .service-area-card, .gallery-item, .faq-question, summary, .ma-zone-nav-card, .ma-atlas-card, .ma-zone-swatch, .ma-palette-pan, .ma-zone-look, .ma-layer-step';

        document.addEventListener('pointerover', function (e) {
            var t = e.target;
            if (!t || !t.closest) return;
            if (t.closest(PAINT_SEL)) {
                setMode('painting');
            } else if (t.closest(HOVER_SEL)) {
                setMode('hover');
                if (shimmerController && lastX !== null) {
                    shimmerController.spawn(lastX, lastY, 4, true);
                }
            } else {
                setMode('default');
            }
        });

        document.addEventListener('pointerout', function (e) {
            var rel = e.relatedTarget;
            if (!rel || !rel.closest) {
                setMode('default');
                return;
            }
            if (rel.closest(PAINT_SEL)) setMode('painting');
            else if (rel.closest(HOVER_SEL)) setMode('hover');
            else setMode('default');
        });

        return { setMode: setMode };
    }

    // -------------------------------------------------------
    // 6. Atmósferas Dinámicas por Scroll (data-bg-theme)
    // -------------------------------------------------------
    function applyAtmo(themeName) {
        currentAtmo = themeName || 'ivory';
        root.setAttribute('data-atmo', currentAtmo);
        if (root.getAttribute('data-theme') === 'dark') return;
        var entry = ATMO_PALETTE[currentAtmo] || ATMO_PALETTE.ivory;
        root.style.setProperty('--ma-atmo-current', entry.bg);
    }

    function initAtmospheres(scope) {
        var sections = toArray((scope || document).querySelectorAll('section[data-bg-theme]'));
        if (!sections.length) {
            applyAtmo('champagne');
            return;
        }

        function syncAtmosphere() {
            var mid = window.innerHeight * 0.48;
            var matched = null;
            for (var i = 0; i < sections.length; i++) {
                var r = sections[i].getBoundingClientRect();
                if (r.top <= mid && r.bottom >= mid) {
                    matched = sections[i].getAttribute('data-bg-theme');
                    break;
                }
            }
            if (!matched) {
                // Si el punto medio cae entre márgenes, toma la sección más cercana visible
                var bestDist = Infinity;
                for (var j = 0; j < sections.length; j++) {
                    var br = sections[j].getBoundingClientRect();
                    var dist = Math.min(Math.abs(br.top - mid), Math.abs(br.bottom - mid));
                    if (dist < bestDist) {
                        bestDist = dist;
                        matched = sections[j].getAttribute('data-bg-theme');
                    }
                }
            }
            if (matched && matched !== currentAtmo) {
                applyAtmo(matched);
            }
        }

        applyAtmo(sections[0].getAttribute('data-bg-theme') || 'ivory');
        syncAtmosphere();

        if (hasST) {
            ScrollTrigger.create({
                start: 0,
                end: 'max',
                onUpdate: syncAtmosphere,
                onRefresh: syncAtmosphere
            });
        } else {
            addViewListener(window, 'scroll', syncAtmosphere, { passive: true });
        }
    }

    function watchDarkModePriority() {
        if (!('MutationObserver' in window)) return;
        new MutationObserver(function () {
            if (root.getAttribute('data-theme') === 'dark') {
                root.style.removeProperty('--ma-atmo-current');
            } else {
                applyAtmo(currentAtmo);
            }
        }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    }

    // -------------------------------------------------------
    // 7. Barra de Progreso Global
    // -------------------------------------------------------
    function initProgress() {
        if (!hasST || prefersReduced) return;
        var bar = document.querySelector('.er-progress');
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'er-progress';
            bar.setAttribute('aria-hidden', 'true');
            document.body.appendChild(bar);
        }
        gsap.set(bar, { scaleX: 0 });
        gsap.to(bar, {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: { start: 0, end: 'max', scrub: 0.3 }
        });
    }

    // -------------------------------------------------------
    // 8. Motor compartido de Stamp de Brocha Suave (Canvas)
    // -------------------------------------------------------
    function buildBrushStamp(size, softAlpha) {
        var c = document.createElement('canvas');
        c.width = c.height = size;
        var g = c.getContext('2d');
        var r = size / 2;
        var grad = g.createRadialGradient(r, r, 0, r, r, r);
        grad.addColorStop(0, 'rgba(0,0,0,' + (softAlpha || 0.72) + ')');
        grad.addColorStop(0.55, 'rgba(0,0,0,' + ((softAlpha || 0.72) * 0.68).toFixed(2) + ')');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        for (var i = 0; i < 42; i++) {
            var a = Math.random() * Math.PI * 2;
            var d = r * (0.45 + Math.random() * 0.5);
            g.beginPath();
            g.fillStyle = 'rgba(0,0,0,' + (0.08 + Math.random() * 0.22).toFixed(2) + ')';
            g.arc(r + Math.cos(a) * d, r + Math.sin(a) * d, r * (0.04 + Math.random() * 0.1), 0, Math.PI * 2);
            g.fill();
        }
        return c;
    }

    function drawCoverImage(ctx, img, W, H, fx, fy) {
        var iw = img.naturalWidth;
        var ih = img.naturalHeight;
        if (!iw || !ih) return;
        var s = Math.max(W / iw, H / ih);
        var dw = iw * s;
        var dh = ih * s;
        ctx.drawImage(img, (W - dw) * fx, (H - dh) * fy, dw, dh);
    }

    // -------------------------------------------------------
    // 8B. Máscara automática exclusiva del rostro (YCbCr + óvalo suave)
    //     Mantiene el fondo, ropa y cabello 100% intactos en color real;
    //     el efecto "Antes / Después" aplica ÚNICAMENTE sobre el rostro.
    // -------------------------------------------------------
    function smoothstep(edge0, edge1, x) {
        var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    function buildFaceOnlyLayer(beforeImg, afterImg, W, H, fx, fy) {
        var out = document.createElement('canvas');
        out.width = W;
        out.height = H;
        var octx = out.getContext('2d');
        if (!octx || !beforeImg || !beforeImg.naturalWidth) return { canvas: out, cx: 0.5, cy: 0.44, rx: 0.28, ry: 0.32 };

        // Analiza el retrato terminado en baja resolución (< 2 ms) para aislar solo piel + maquillaje del rostro
        var sw = 128;
        var sh = Math.max(64, Math.round(sw * (H / Math.max(W, 1))));
        var sample = document.createElement('canvas');
        sample.width = sw;
        sample.height = sh;
        var sctx = sample.getContext('2d', { willReadFrequently: true });

        var maskSmall = document.createElement('canvas');
        maskSmall.width = sw;
        maskSmall.height = sh;
        var mctx = maskSmall.getContext('2d');

        var cx = 0.5, cy = 0.48, rx = 0.26, ry = 0.30;
        var pixelMaskBuilt = false;

        if (afterImg && afterImg.naturalWidth) {
            try {
                drawCoverImage(sctx, afterImg, sw, sh, fx, fy);
                var imgData = sctx.getImageData(0, 0, sw, sh);
                var data = imgData.data;
                var skin = new Float32Array(sw * sh);

                // Paso 1: Probabilidad de tono de piel / rubor / labial en espacio YCbCr
                var sumW = 0, sumX = 0, sumY = 0;
                for (var y = 0; y < sh; y++) {
                    var ny = y / sh;
                    for (var x = 0; x < sw; x++) {
                        var nx = x / sw;
                        var idx = (y * sw + x) * 4;
                        var r = data[idx], g = data[idx + 1], b = data[idx + 2];

                        var Y  = 0.299 * r + 0.587 * g + 0.114 * b;
                        var Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
                        var Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

                        // Excluye paredes neutras/grises, plantas verdes y blusas blancas
                        var wCr = smoothstep(132, 139, Cr) * (1 - smoothstep(174, 188, Cr));
                        var wCb = smoothstep(76, 86, Cb) * (1 - smoothstep(123, 130, Cb));
                        var wWarm = smoothstep(10, 22, r - b) * smoothstep(2, 12, r - g);
                        var wNotWhite = 1 - smoothstep(205, 226, Y) * (1 - smoothstep(135, 144, Cr));
                        var wNotDark = smoothstep(42, 68, Y);
                        var p = wCr * wCb * wWarm * wNotWhite * wNotDark;
                        skin[y * sw + x] = p;

                        // Prioriza la zona central-superior del retrato para hallar el rostro (ignora cuello/escote en bordes)
                        if (p > 0.25 && nx > 0.16 && nx < 0.84 && ny > 0.14 && ny < 0.82) {
                            var spatialBias = 1 - Math.abs(nx - 0.5) * 0.6;
                            var w = p * spatialBias;
                            sumW += w;
                            sumX += nx * w;
                            sumY += ny * w;
                        }
                    }
                }

                if (sumW > 120) {
                    cx = clamp(sumX / sumW, 0.28, 0.72);
                    cy = clamp(sumY / sumW, 0.24, 0.68);

                    var varX = 0, varY = 0;
                    for (var y2 = 0; y2 < sh; y2++) {
                        var ny2 = y2 / sh;
                        for (var x2 = 0; x2 < sw; x2++) {
                            var nx2 = x2 / sw;
                            var p2 = skin[y2 * sw + x2];
                            if (p2 > 0.25 && nx2 > 0.16 && nx2 < 0.84 && ny2 > 0.14 && ny2 < 0.82) {
                                var dx2 = nx2 - cx;
                                var dy2 = ny2 - cy;
                                varX += dx2 * dx2 * p2;
                                varY += dy2 * dy2 * p2;
                            }
                        }
                    }
                    rx = clamp(Math.sqrt(varX / sumW) * 2.15, 0.20, 0.36);
                    ry = clamp(Math.sqrt(varY / sumW) * 2.15, 0.24, 0.40);

                    // Paso 2: Combina probabilidad de piel + núcleo ocular/cejas/labios dentro del rostro,
                    // manteniendo el fondo, cabello exterior y ropa completamente transparentes (alpha = 0).
                    var maskData = mctx.createImageData(sw, sh);
                    var md = maskData.data;
                    for (var y3 = 0; y3 < sh; y3++) {
                        var ny3 = y3 / sh;
                        for (var x3 = 0; x3 < sw; x3++) {
                            var nx3 = x3 / sw;
                            var ox = (nx3 - cx) / rx;
                            var oy = (ny3 - cy) / ry;
                            var dist = Math.sqrt(ox * ox + oy * oy);
                            var i3 = (y3 * sw + x3) * 4;
                            var r3 = data[i3], g3 = data[i3 + 1], b3 = data[i3 + 2];
                            var Y3 = 0.299 * r3 + 0.587 * g3 + 0.114 * b3;
                            var Cr3 = 128 + 0.5 * r3 - 0.418688 * g3 - 0.081312 * b3;

                            // Recorte espacial suave alrededor del rostro detectado
                            var outerGate = 1 - smoothstep(0.76, 1.18, dist);
                            // Núcleo interior (incluye ojos, pestañas, cejas y labios oscuros sin tocar el cabello exterior)
                            var isNotWallOrShirt = 1 - smoothstep(195, 220, Y3) * (1 - smoothstep(134, 142, Cr3));
                            var innerCore = (1 - smoothstep(0.50, 0.78, dist)) * isNotWallOrShirt;

                            var sp = skin[y3 * sw + x3];
                            var alpha = Math.max(sp * outerGate, innerCore * 0.92);
                            // Evita sangrar hacia el cuello inferior extremo o borde superior del cabello
                            if (ny3 > cy + ry * 0.95) alpha *= 1 - smoothstep(cy + ry * 0.95, cy + ry * 1.18, ny3);

                            md[i3] = 0;
                            md[i3 + 1] = 0;
                            md[i3 + 2] = 0;
                            md[i3 + 3] = Math.round(clamp(alpha, 0, 1) * 255);
                        }
                    }
                    mctx.putImageData(maskData, 0, 0);
                    pixelMaskBuilt = true;
                }
            } catch (e) {
                pixelMaskBuilt = false;
            }
        }

        // Dibuja la capa "Antes" (piel natural sin maquillar) con contraste claro frente al look HD terminado,
        // manteniendo fondo, planta, cabello y ropa 100% intactos en color real.
        octx.globalCompositeOperation = 'source-over';
        octx.globalAlpha = 0.88;
        drawCoverImage(octx, beforeImg, W, H, fx, fy);
        octx.globalAlpha = 1;

        var featherMask = document.createElement('canvas');
        featherMask.width = W;
        featherMask.height = H;
        var fctx = featherMask.getContext('2d');

        if (pixelMaskBuilt) {
            if ('filter' in fctx) {
                fctx.filter = 'blur(' + Math.max(8, Math.round(W * 0.024)) + 'px)';
            }
            fctx.drawImage(maskSmall, 0, 0, W, H);
            if ('filter' in fctx) fctx.filter = 'none';
        } else {
            // Fallback suave por óvalo anatómico si CORS impidiera leer píxeles
            var gcx = W * cx, gcy = H * cy, gr = Math.min(W, H) * 0.34;
            var grad = fctx.createRadialGradient(gcx, gcy, gr * 0.42, gcx, gcy, gr);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(0.75, 'rgba(0,0,0,0.85)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            fctx.fillStyle = grad;
            fctx.fillRect(0, 0, W, H);
        }

        octx.globalCompositeOperation = 'destination-in';
        octx.drawImage(featherMask, 0, 0);
        octx.globalCompositeOperation = 'source-over';

        return { canvas: out, cx: cx, cy: cy, rx: rx, ry: ry };
    }

    // -------------------------------------------------------
    // 9. HERO EDITORIAL INTERACTIVO "ANTES / DESPUÉS" (#home)
    // -------------------------------------------------------
    function splitChars(el) {
        if (!el) return [];
        if (el.getAttribute('data-er-split')) return toArray(el.querySelectorAll('.er-char'));
        var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return [];
        el.setAttribute('data-er-split', 'true');

        var sr = document.createElement('span');
        sr.className = 'er-sr';
        sr.textContent = text;

        var visual = document.createElement('span');
        visual.className = 'er-chars';
        visual.setAttribute('aria-hidden', 'true');

        var chars = [];
        text.split(' ').forEach(function (word, idx) {
            if (idx > 0) visual.appendChild(document.createTextNode(' '));
            var wordEl = document.createElement('span');
            wordEl.className = 'er-word';
            Array.from(word).forEach(function (ch) {
                var mask = document.createElement('span');
                mask.className = 'er-char-mask';
                var charEl = document.createElement('span');
                charEl.className = 'er-char';
                charEl.textContent = ch;
                mask.appendChild(charEl);
                wordEl.appendChild(mask);
                chars.push(charEl);
            });
            visual.appendChild(wordEl);
        });

        el.textContent = '';
        el.appendChild(sr);
        el.appendChild(visual);
        return chars;
    }

    function initHeroCanvas(hero) {
        var stage = hero.querySelector('.ma-hero-stage');
        var canvas = stage && stage.querySelector('.ma-hero-canvas');
        var toggleBtn = stage && stage.querySelector('[data-ma-hero-toggle]');
        if (!stage || !canvas || !canvas.getContext) return;

        var beforeSrc = stage.getAttribute('data-before-src');
        if (!beforeSrc) return;

        var ctx = canvas.getContext('2d');
        var fx = parseFloat(stage.getAttribute('data-focus-x'));
        var fy = parseFloat(stage.getAttribute('data-focus-y'));
        if (isNaN(fx)) fx = 0.5;
        if (isNaN(fy)) fy = 0.32;

        var afterImg = stage.querySelector('.ma-hero-stage__after');
        if (afterImg) afterImg.style.objectPosition = (fx * 100) + '% ' + (fy * 100) + '%';

        // Pill superior clara de invitación a maquillar con la brocha
        var pill = stage.querySelector('.ma-hero-stage__pill');
        if (pill) {
            pill.innerHTML = isFinePointer
                ? '<i class="fas fa-paintbrush" aria-hidden="true"></i> Pasa la brocha para maquillar'
                : '<i class="fas fa-paintbrush" aria-hidden="true"></i> Desliza tu dedo para maquillar';
        }

        // Indicador vivo de estado en esquina inferior izquierda: ANTES -> MAQUILLANDO % -> DESPUÉS · HD
        var statusBadge = stage.querySelector('.ma-brush-status');
        if (!statusBadge) {
            statusBadge = document.createElement('span');
            statusBadge.className = 'ma-brush-status';
            statusBadge.innerHTML = '<span class="ma-brush-status__dot" aria-hidden="true"></span><span class="ma-brush-status__text">Antes · Sin maquillaje</span>';
            stage.appendChild(statusBadge);
        }
        var statusText = statusBadge.querySelector('.ma-brush-status__text');

        // Punto guía pulsante sobre la mejilla (desaparece en cuanto el usuario pasa la brocha)
        var guideDot = stage.querySelector('.ma-brush-guide');
        if (!guideDot) {
            guideDot = document.createElement('span');
            guideDot.className = 'ma-brush-guide';
            guideDot.setAttribute('aria-hidden', 'true');
            stage.appendChild(guideDot);
        }

        // Barra fina dorada de progreso al borde inferior
        var progressFill = stage.querySelector('.ma-brush-progress__fill');
        if (!progressFill) {
            var prog = document.createElement('span');
            prog.className = 'ma-brush-progress';
            prog.setAttribute('aria-hidden', 'true');
            progressFill = document.createElement('span');
            progressFill.className = 'ma-brush-progress__fill';
            prog.appendChild(progressFill);
            stage.appendChild(prog);
        }

        var stamp = buildBrushStamp(150, 0.88);
        var beforeImg = new Image();
        beforeImg.crossOrigin = 'anonymous';
        var afterProbe = new Image();
        afterProbe.crossOrigin = 'anonymous';
        var afterSrc = afterImg ? (afterImg.currentSrc || afterImg.getAttribute('src') || '') : '';

        // Sonda ligera para medir % real del rostro maquillado (sin contar el fondo)
        var probe = document.createElement('canvas');
        probe.width = 44;
        probe.height = 55;
        var pctx = probe.getContext('2d', { willReadFrequently: true });

        var st = {
            w: 0, h: 0, dpr: 1, radius: 52, last: null, dragging: false,
            revealed: false, ready: false, painted: false,
            beforeLoaded: false, afterLoaded: !afterSrc,
            faceLayer: null, faceCx: 0.5, faceCy: 0.48, faceRx: 0.26, faceRy: 0.30,
            coverage: 0, covTimer: 0
        };

        function updateUI() {
            if (toggleBtn) {
                var span = toggleBtn.querySelector('span');
                var icon = toggleBtn.querySelector('i');
                if (span) span.textContent = st.revealed ? 'Maquillar de nuevo' : 'Ver Después';
                if (icon) icon.className = st.revealed ? 'fas fa-paintbrush' : 'fas fa-wand-magic-sparkles';
            }
            if (statusText) {
                if (st.revealed) {
                    statusText.textContent = 'Después · Look HD';
                } else if (st.coverage >= 0.08) {
                    statusText.textContent = 'Maquillando · ' + Math.min(99, Math.round(st.coverage * 100)) + '%';
                } else {
                    statusText.textContent = 'Antes · Piel natural';
                }
            }
            statusBadge.classList.toggle('is-after', st.revealed);
            statusBadge.classList.toggle('is-active', !st.revealed && st.coverage >= 0.08);
            stage.classList.toggle('is-revealed', st.revealed);
            if (progressFill) {
                progressFill.style.transform = 'scaleX(' + (st.revealed ? 1 : clamp(st.coverage, 0, 1)).toFixed(3) + ')';
            }
        }

        function fillBefore() {
            ctx.globalCompositeOperation = 'source-over';
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (st.ready && !st.revealed) {
                if (!st.faceLayer || st.faceLayer.width !== canvas.width || st.faceLayer.height !== canvas.height) {
                    var res = buildFaceOnlyLayer(beforeImg, afterProbe.naturalWidth ? afterProbe : null, canvas.width, canvas.height, fx, fy);
                    st.faceLayer = res.canvas;
                    st.faceCx = res.cx;
                    st.faceCy = res.cy;
                    st.faceRx = res.rx;
                    st.faceRy = res.ry;
                    // Coloca el punto guía justo sobre el pómulo detectado del rostro
                    guideDot.style.left = (st.faceCx * 100).toFixed(1) + '%';
                    guideDot.style.top = (clamp(st.faceCy + st.faceRy * 0.06, 0.25, 0.72) * 100).toFixed(1) + '%';
                }
                ctx.drawImage(st.faceLayer, 0, 0);
            }
            updateUI();
        }

        function resize(force) {
            var r = stage.getBoundingClientRect();
            var w = Math.max(1, Math.round(r.width));
            var h = Math.max(1, Math.round(r.height));
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (!force && w === st.w && h === st.h && dpr === st.dpr) return;
            st.w = w;
            st.h = h;
            st.dpr = dpr;
            st.radius = clamp(w * 0.115, 36, 74);
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            st.faceLayer = null;
            fillBefore();
        }

        function measureFaceCoverage() {
            if (!st.faceLayer) return 0;
            pctx.clearRect(0, 0, probe.width, probe.height);
            pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
            var cur = pctx.getImageData(0, 0, probe.width, probe.height).data;
            pctx.clearRect(0, 0, probe.width, probe.height);
            pctx.drawImage(st.faceLayer, 0, 0, probe.width, probe.height);
            var orig = pctx.getImageData(0, 0, probe.width, probe.height).data;

            var origSum = 0, curSum = 0;
            for (var i = 3; i < orig.length; i += 4) {
                if (orig[i] > 45) {
                    origSum += orig[i];
                    curSum += cur[i];
                }
            }
            if (!origSum) return 0;
            return clamp(1 - (curSum / origSum), 0, 1);
        }

        function completeReveal() {
            if (st.revealed) return;
            st.revealed = true;
            st.coverage = 1;
            st.painted = true;
            stage.classList.add('has-painted');
            if (hasGSAP && !prefersReduced) {
                gsap.to(canvas, {
                    opacity: 0,
                    duration: 0.48,
                    ease: 'power2.out',
                    onComplete: function () {
                        ctx.clearRect(0, 0, canvas.width, canvas.height);
                        canvas.style.opacity = '1';
                    }
                });
            } else {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
            if (shimmerController) {
                var r = stage.getBoundingClientRect();
                shimmerController.spawn(r.left + r.width * st.faceCx, r.top + r.height * st.faceCy, 18, true, [243, 220, 138]);
            }
            updateUI();
        }

        function queueCoverage() {
            if (st.covTimer || st.revealed) return;
            st.covTimer = window.setTimeout(function () {
                st.covTimer = 0;
                st.coverage = measureFaceCoverage();
                if (st.coverage >= 0.72) {
                    completeReveal();
                } else {
                    updateUI();
                }
            }, 160);
        }

        function eraseAt(x, y, rad) {
            var d = st.dpr;
            var sz = rad * 2 * d;
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.translate(x * d, y * d);
            ctx.rotate(Math.random() * Math.PI * 2);
            ctx.drawImage(stamp, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
        }

        function paintLine(x, y, scale) {
            if (!st.ready || st.revealed) return;
            var rad = st.radius * (scale || 1);
            if (!st.last) {
                eraseAt(x, y, rad);
            } else {
                var dx = x - st.last.x;
                var dy = y - st.last.y;
                var dist = Math.sqrt(dx * dx + dy * dy);
                var step = Math.max(3, rad * 0.22);
                var steps = Math.min(240, Math.ceil(dist / step));
                for (var i = 1; i <= steps; i++) {
                    eraseAt(st.last.x + (dx * i) / steps, st.last.y + (dy * i) / steps, rad);
                }
            }
            st.last = { x: x, y: y };
            queueCoverage();
        }

        function pointFromEvent(e) {
            var r = stage.getBoundingClientRect();
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        }

        var lastTouchSpark = 0;
        function onPaint(e) {
            if (!st.ready || st.revealed) return;
            if (!st.painted) {
                st.painted = true;
                stage.classList.add('has-painted');
            }
            var p = pointFromEvent(e);
            paintLine(p.x, p.y, 1);
            if (!isFinePointer && shimmerController && performance.now() - lastTouchSpark > 48) {
                lastTouchSpark = performance.now();
                shimmerController.spawn(e.clientX, e.clientY, 2, true);
            }
        }

        addViewListener(stage, 'pointerenter', function () { st.last = null; });
        addViewListener(stage, 'pointerleave', function () { st.last = null; st.dragging = false; });
        addViewListener(stage, 'pointerdown', function (e) {
            if (e.target && e.target.closest && e.target.closest('[data-ma-hero-toggle]')) return;
            st.dragging = true;
            st.last = null;
            if (e.pointerType !== 'mouse' && stage.setPointerCapture && e.pointerId != null) {
                try { stage.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
            }
            onPaint(e);
        });
        addViewListener(stage, 'pointermove', function (e) {
            if (e.pointerType === 'mouse' || st.dragging) onPaint(e);
        });
        addViewListener(window, 'pointerup', function () { st.dragging = false; st.last = null; });

        if (toggleBtn) {
            addViewListener(toggleBtn, 'click', function (e) {
                e.stopPropagation();
                if (!st.revealed) {
                    completeReveal();
                } else {
                    st.revealed = false;
                    st.painted = false;
                    st.coverage = 0;
                    st.last = null;
                    canvas.style.opacity = '1';
                    stage.classList.remove('has-painted', 'is-revealed');
                    fillBefore();
                }
            });
        }

        if ('ResizeObserver' in window) {
            var ro = new ResizeObserver(function () { resize(false); });
            ro.observe(stage);
            trackObserver(ro);
        } else {
            addViewListener(window, 'resize', function () { resize(false); });
        }

        function tryReady() {
            if (st.ready || !st.beforeLoaded || !st.afterLoaded) return;
            st.ready = true;
            st.faceLayer = null;
            resize(true);
        }

        beforeImg.onload = function () {
            st.beforeLoaded = true;
            tryReady();
        };
        beforeImg.onerror = function () {
            st.revealed = true;
            updateUI();
        };
        if (afterSrc) {
            afterProbe.onload = function () {
                st.afterLoaded = true;
                tryReady();
            };
            afterProbe.onerror = function () {
                st.afterLoaded = true;
                tryReady();
            };
            afterProbe.src = afterSrc;
        }
        beforeImg.src = beforeSrc;
    }

    function initHero(scope, isSpaEntry) {
        var hero = (scope || document).querySelector('#home');
        if (!hero) {
            releasePreload();
            return;
        }
        initHeroCanvas(hero);

        if (!hasGSAP || prefersReduced) {
            releasePreload();
            return;
        }

        var skipIntro = !isSpaEntry && !!window.__erPreloadExpired;
        root.classList.add('er-motion');

        var content = hero.querySelector('.hero-content');
        var kicker = hero.querySelector('.ma-hero-kicker');
        var subtitle = hero.querySelector('.subtitle');
        var title = hero.querySelector('.main-title');
        var desc = hero.querySelector('.hero-description');
        var buttons = toArray(hero.querySelectorAll('.hero-buttons .btn'));
        var visual = hero.querySelector('.ma-hero-stage');
        var agenda = hero.querySelector('.ma-agenda-card');
        var overlay = hero.querySelector('.hero-overlay');

        var glow = hero.querySelector('.er-hero-glow');
        if (!glow) {
            glow = document.createElement('div');
            glow.className = 'er-hero-glow';
            glow.setAttribute('aria-hidden', 'true');
            if (overlay && overlay.parentNode === hero) overlay.insertAdjacentElement('afterend', glow);
            else hero.insertBefore(glow, hero.firstChild);
        }
        gsap.set(glow, { xPercent: -50, yPercent: -50 });

        var chars = splitChars(title);
        releasePreload();

        var POLY_HIDDEN = 'polygon(0 100%, 100% 100%, 100% 100%, 0 100%)';
        var POLY_SHOWN  = 'polygon(0 0, 100% 0, 100% 100%, 0 100%)';

        var tl = gsap.timeline({ defaults: { ease: 'expo.out' }, delay: skipIntro ? 0 : 0.08 });

        if (!skipIntro) {
            buttons.forEach(function (b) { b.classList.add('er-no-transition'); });
            if (kicker) {
                tl.fromTo(kicker, { clipPath: POLY_HIDDEN, y: 14 }, { clipPath: POLY_SHOWN, y: 0, duration: 0.9, clearProps: 'clipPath,transform' }, 0);
            }
            if (subtitle) {
                tl.fromTo(subtitle, { clipPath: POLY_HIDDEN, y: 16 }, { clipPath: POLY_SHOWN, y: 0, duration: 1.05, clearProps: 'clipPath,transform' }, 0.08);
            }
            if (chars.length) {
                tl.fromTo(chars,
                    { yPercent: 115, clipPath: POLY_HIDDEN, rotate: 4 },
                    { yPercent: 0, clipPath: POLY_SHOWN, rotate: 0, duration: 1.2, stagger: 0.035, clearProps: 'clipPath' }, 0.22);
            }
            if (desc) {
                tl.fromTo(desc, { clipPath: POLY_HIDDEN, y: 18 }, { clipPath: POLY_SHOWN, y: 0, duration: 1.05, clearProps: 'clipPath,transform' }, 0.55);
            }
            if (buttons.length) {
                tl.fromTo(buttons,
                    { y: 20, autoAlpha: 0 },
                    {
                        y: 0, autoAlpha: 1, duration: 0.85, stagger: 0.1,
                        clearProps: 'transform,opacity,visibility',
                        onComplete: function () {
                            buttons.forEach(function (b) { b.classList.remove('er-no-transition'); });
                            initMagnetic(buttons);
                        }
                    }, 0.72);
            }
            if (visual) {
                tl.fromTo(visual,
                    { clipPath: 'inset(12% 0% 0% 0% round 220px 220px 28px 28px)', scale: 1.04, autoAlpha: 0 },
                    { clipPath: 'inset(0% 0% 0% 0% round 220px 220px 28px 28px)', scale: 1, autoAlpha: 1, duration: 1.35, clearProps: 'clipPath,transform,opacity,visibility' }, 0.25);
            }
            if (agenda) {
                tl.fromTo(agenda, { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.95, clearProps: 'transform,opacity,visibility' }, 0.8);
            }
        } else if (buttons.length) {
            initMagnetic(buttons);
        }

        tl.fromTo(glow, { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1, duration: 2.0, ease: 'power2.out' }, skipIntro ? 0 : 0.18);
        if (title) {
            tl.fromTo(title,
                { textShadow: '0 0 0px rgba(212,175,55,0)' },
                { textShadow: '0 0 26px rgba(212,175,55,0.36)', duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 1, clearProps: 'textShadow' }, skipIntro ? 0.15 : 1.0);
        }

        if (isFinePointer) {
            var xTo = gsap.quickTo(glow, 'x', { duration: 1.4, ease: 'power3.out' });
            var yTo = gsap.quickTo(glow, 'y', { duration: 1.4, ease: 'power3.out' });
            addViewListener(hero, 'pointermove', function (e) {
                var r = hero.getBoundingClientRect();
                xTo((e.clientX - r.left - r.width / 2) * 0.18);
                yTo((e.clientY - r.top - r.height / 2) * 0.18);
            });
        }

        if (hasST && content) {
            gsap.to(content, {
                yPercent: -8,
                autoAlpha: 0.4,
                ease: 'none',
                scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true }
            });
        }
    }

    function initMagnetic(buttons) {
        if (!hasGSAP || prefersReduced || !isFinePointer) return;
        buttons.forEach(function (btn) {
            btn.classList.add('er-magnetic');
            var xTo = gsap.quickTo(btn, 'x', { duration: 0.6, ease: 'power3.out' });
            var yTo = gsap.quickTo(btn, 'y', { duration: 0.6, ease: 'power3.out' });
            addViewListener(btn, 'pointermove', function (e) {
                var r = btn.getBoundingClientRect();
                xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
                yTo((e.clientY - (r.top + r.height / 2)) * 0.3 - 2);
            });
            addViewListener(btn, 'pointerleave', function () { xTo(0); yTo(0); });
        });
    }

    // -------------------------------------------------------
    // 10. ACTO 2 · El Ritual — pinning por capas (desktop)
    // -------------------------------------------------------
    function initRitual(scope, mm) {
        var section = (scope || document).querySelector('#ritual');
        if (!section) return;

        var steps = toArray(section.querySelectorAll('.er-ritual__step'));
        var layers = toArray(section.querySelectorAll('.er-ritual__layer'));
        var indexItems = toArray(section.querySelectorAll('.er-ritual__index li'));
        var bar = section.querySelector('.er-ritual__progress-bar');
        var current = -1;

        function setActive(i) {
            if (i === current) return;
            current = i;
            indexItems.forEach(function (li, k) {
                li.classList.toggle('is-active', k === i);
                li.classList.toggle('is-done', k < i);
            });
        }
        setActive(0);

        if (!hasST || prefersReduced || !mm || !steps.length) return;

        mm.add('(min-width: 992px) and (min-height: 620px)', function () {
            section.classList.add('er-ritual--pinned');
            var total = steps.length;

            gsap.set(steps, { autoAlpha: 0, y: 40 });
            gsap.set(steps[0], { autoAlpha: 1, y: 0 });
            gsap.set(layers, { autoAlpha: 0, scale: 1.05 });
            if (layers[0]) gsap.set(layers[0], { autoAlpha: 1, scale: 1 });
            if (bar) gsap.set(bar, { scaleY: 0 });

            var tl = gsap.timeline({
                defaults: { ease: 'power2.inOut' },
                scrollTrigger: {
                    trigger: section,
                    start: 'top top',
                    end: function () { return '+=' + Math.round(window.innerHeight * 2.1); },
                    pin: true,
                    scrub: 0.9,
                    anticipatePin: 1,
                    invalidateOnRefresh: true,
                    onUpdate: function (self) {
                        setActive(clamp(Math.floor(self.progress * total * 0.9999), 0, total - 1));
                    }
                }
            });

            if (bar) tl.to(bar, { scaleY: 1, ease: 'none', duration: total }, 0);
            for (var i = 1; i < total; i++) {
                tl.to(steps[i - 1], { autoAlpha: 0, y: -40, duration: 0.45 }, i - 0.25)
                  .to(steps[i], { autoAlpha: 1, y: 0, duration: 0.45 }, i - 0.05);
                if (layers[i - 1]) tl.to(layers[i - 1], { autoAlpha: 0, scale: 1.04, duration: 0.5 }, i - 0.2);
                if (layers[i]) tl.to(layers[i], { autoAlpha: 1, scale: 1, duration: 0.6 }, i - 0.2);
            }
            tl.set({}, {}, total);

            return function () {
                section.classList.remove('er-ritual--pinned');
                current = -1;
                setActive(0);
            };
        });

        mm.add('(max-width: 991.98px), (max-height: 619.98px)', function () {
            gsap.set(layers, { autoAlpha: 0 });
            if (layers[0]) gsap.set(layers[0], { autoAlpha: 1 });
            steps.forEach(function (step, idx) {
                gsap.from(step, {
                    y: 40, autoAlpha: 0, duration: 0.9, ease: 'power3.out',
                    scrollTrigger: {
                        trigger: step,
                        start: 'top 84%',
                        onEnter: function () {
                            layers.forEach(function (ly, k) {
                                gsap.to(ly, { autoAlpha: k === idx ? 1 : 0, duration: 0.5, overwrite: 'auto' });
                            });
                        },
                        onEnterBack: function () {
                            layers.forEach(function (ly, k) {
                                gsap.to(ly, { autoAlpha: k === idx ? 1 : 0, duration: 0.5, overwrite: 'auto' });
                            });
                        }
                    }
                });
            });
        });
    }

    // -------------------------------------------------------
    // 11. ACTO 3 · La Prueba HD — Mazo Editorial 3D de 4 Tarjetas Nítidas (#brush-reveal)
    //     Cero blur y cero ruido: 4 fotografías reales en profundidad 3D estilo lookbook
    // -------------------------------------------------------
    function initLayers3D(scope, mm) {
        var section = (scope || document).querySelector('#brush-reveal.ma-layers-section');
        if (!section) return;

        var stage = section.querySelector('[data-ma-deck-stage]');
        var cards = toArray(section.querySelectorAll('.ma-deck-card'));
        var flare = section.querySelector('.ma-deck-flare');
        var steps = toArray(section.querySelectorAll('.ma-layer-step'));
        var railFill = section.querySelector('.ma-layers-rail__fill');
        var nextBtn = section.querySelector('[data-ma-deck-next]');
        if (!stage || cards.length < 4) return;

        var activeIdx = -1;
        var flareFired = false;
        var pinnedST = null;

        function deckTransform(cardIndex, focusIndex) {
            var diff = cardIndex - focusIndex;
            var compact = window.innerWidth < 640;
            if (diff === 0) {
                return { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, zIndex: 40 };
            }
            if (diff > 0) {
                // Tarjetas siguientes asoman ordenadas en abanico 3D detrás a la derecha
                return {
                    x: diff * (compact ? 16 : 26),
                    y: -diff * (compact ? 6 : 9),
                    scale: Math.max(0.82, 1 - diff * 0.055),
                    rotate: diff * 2.1,
                    opacity: Math.max(0.28, 1 - diff * 0.22),
                    zIndex: 40 - diff
                };
            }
            // Tarjetas ya vistas salen suavemente hacia abajo-izquierda sin estorbar
            return {
                x: compact ? -32 : -56,
                y: 22,
                scale: 0.92,
                rotate: -5.5,
                opacity: 0,
                zIndex: 10 + cardIndex
            };
        }

        function setDeckIndex(idx, animate) {
            var next = clamp(idx, 0, cards.length - 1);
            if (next === activeIdx && animate !== false) return;
            activeIdx = next;

            steps.forEach(function (btn, k) {
                var isAct = k === next;
                btn.classList.toggle('is-active', isAct);
                btn.classList.toggle('is-done', k < next);
                btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
            });

            cards.forEach(function (card, k) {
                var isFront = k === next;
                card.classList.toggle('is-front', isFront);
                var t = deckTransform(k, next);
                card.style.zIndex = String(t.zIndex);
                if (hasGSAP && animate !== false && !prefersReduced) {
                    gsap.to(card, {
                        x: t.x,
                        y: t.y,
                        scale: t.scale,
                        rotation: t.rotate,
                        opacity: t.opacity,
                        duration: 0.65,
                        ease: 'expo.out',
                        overwrite: 'auto'
                    });
                } else if (hasGSAP) {
                    gsap.set(card, { x: t.x, y: t.y, scale: t.scale, rotation: t.rotate, opacity: t.opacity });
                } else {
                    card.style.opacity = String(t.opacity);
                }
            });

            if (railFill) {
                var frac = (next + 1) / cards.length;
                if (hasGSAP && animate !== false && !prefersReduced) {
                    gsap.to(railFill, { scaleY: frac, duration: 0.45, ease: 'power2.out', overwrite: 'auto' });
                } else {
                    railFill.style.transform = 'scaleY(' + frac + ')';
                }
            }

            if (nextBtn) {
                var sp = nextBtn.querySelector('span');
                var ic = nextBtn.querySelector('i');
                var isLast = next === cards.length - 1;
                if (sp) sp.textContent = isLast ? 'Volver a etapa 01' : 'Siguiente etapa';
                if (ic) ic.className = isLast ? 'fas fa-rotate-left' : 'fas fa-arrow-right';
            }

            if (next === cards.length - 1 && !flareFired) {
                flareFired = true;
                if (flare && hasGSAP && !prefersReduced) {
                    gsap.fromTo(flare, { xPercent: -150, opacity: 0.9 }, { xPercent: 185, opacity: 0, duration: 0.95, ease: 'power2.inOut' });
                }
                if (shimmerController) {
                    var r = stage.getBoundingClientRect();
                    shimmerController.spawn(r.left + r.width * 0.5, r.top + r.height * 0.45, 16, true, [243, 220, 138]);
                }
            } else if (next < cards.length - 1) {
                flareFired = false;
            }
        }

        function goToStep(idx) {
            var targetIdx = clamp(idx, 0, cards.length - 1);
            if (pinnedST) {
                var anchors = [0.05, 0.34, 0.64, 0.92];
                var y = pinnedST.start + (pinnedST.end - pinnedST.start) * anchors[targetIdx];
                erScrollTo(y);
            } else {
                setDeckIndex(targetIdx, true);
            }
        }

        steps.forEach(function (btn, idx) {
            addViewListener(btn, 'click', function () { goToStep(idx); });
        });

        if (nextBtn) {
            addViewListener(nextBtn, 'click', function () {
                goToStep((activeIdx + 1) % cards.length);
            });
        }

        // Gesto táctil swipe izquierda/derecha sobre el mazo 3D + clic directo para avanzar
        var swipeStartX = 0, swipeStartY = 0, justSwiped = false;
        addViewListener(stage, 'pointerdown', function (e) {
            swipeStartX = e.clientX;
            swipeStartY = e.clientY;
        });
        addViewListener(stage, 'pointerup', function (e) {
            var dx = e.clientX - swipeStartX;
            var dy = e.clientY - swipeStartY;
            if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
                justSwiped = true;
                if (dx < 0) goToStep((activeIdx + 1) % cards.length);
                else goToStep((activeIdx - 1 + cards.length) % cards.length);
                window.setTimeout(function () { justSwiped = false; }, 120);
            }
        });
        addViewListener(stage, 'click', function () {
            if (justSwiped) return;
            goToStep((activeIdx + 1) % cards.length);
        });

        // Micro-inclinación 3D elegante al pasar el puntero (desktop puntero fino)
        if (hasGSAP && isFinePointer && !prefersReduced) {
            var rxTo = gsap.quickTo(stage, 'rotateY', { duration: 0.7, ease: 'power3.out' });
            var ryTo = gsap.quickTo(stage, 'rotateX', { duration: 0.7, ease: 'power3.out' });
            addViewListener(stage, 'pointermove', function (e) {
                var r = stage.getBoundingClientRect();
                var nx = ((e.clientX - r.left) / Math.max(r.width, 1)) - 0.5;
                var ny = ((e.clientY - r.top) / Math.max(r.height, 1)) - 0.5;
                rxTo(nx * 9);
                ryTo(-ny * 7);
            });
            addViewListener(stage, 'pointerleave', function () { rxTo(0); ryTo(0); });
        }

        setDeckIndex(0, false);

        if (!hasST || prefersReduced || !mm) return;

        // Desktop: Scrollytelling fijado repartiendo suavemente el mazo 01 -> 02 -> 03 -> 04
        mm.add('(min-width: 992px) and (min-height: 620px)', function () {
            section.classList.add('ma-layers--pinned');
            setDeckIndex(0, false);

            pinnedST = ScrollTrigger.create({
                trigger: section,
                start: 'top top',
                end: function () { return '+=' + Math.round(window.innerHeight * 2.0); },
                pin: true,
                scrub: 0.5,
                anticipatePin: 1,
                invalidateOnRefresh: true,
                onUpdate: function (self) {
                    var idx = clamp(Math.floor(self.progress * cards.length * 0.9999), 0, cards.length - 1);
                    setDeckIndex(idx, true);
                }
            });

            return function () {
                section.classList.remove('ma-layers--pinned');
                if (pinnedST) { pinnedST.kill(); pinnedST = null; }
                setDeckIndex(0, false);
            };
        });

        // Móvil / pantallas cortas: interacción táctil limpia sin atrapar el scroll
        mm.add('(max-width: 991.98px), (max-height: 619.98px)', function () {
            setDeckIndex(0, false);
        });
    }

    // -------------------------------------------------------
    // 12. GALERÍA EDITORIAL EN SCROLL HORIZONTAL (#gallery)
    // -------------------------------------------------------
    function initHorizontalGallery(scope, mm) {
        var section = (scope || document).querySelector('#gallery');
        var viewport = section && section.querySelector('.ma-gallery-viewport');
        var track = section && section.querySelector('#galleryGrid');
        if (!section || !viewport || !track) return;

        var hudFill = section.querySelector('.ma-gallery-hud__fill');
        var hudCount = section.querySelector('.ma-gallery-hud__count');
        var items = toArray(track.querySelectorAll('.gallery-item'));
        var calligraphyPaths = toArray(track.querySelectorAll('.ma-calligraphy-path'));

        if (hudCount && items.length) hudCount.textContent = items.length + ' Looks';

        // Prepara los trazos SVG caligráficos para animación stroke-dashoffset
        calligraphyPaths.forEach(function (path) {
            if (typeof path.getTotalLength !== 'function') return;
            var len = path.getTotalLength();
            path.style.strokeDasharray = len;
            path.style.strokeDashoffset = prefersReduced ? '0' : String(len);
        });

        if (!hasST || prefersReduced || !mm) return;

        mm.add('(min-width: 992px) and (min-height: 620px)', function () {
            section.classList.add('ma-gallery--pinned');

            // Precarga progresiva para imágenes del track horizontal (translateX no siempre dispara loading=lazy)
            if ('IntersectionObserver' in window) {
                var preloadIO = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            toArray(track.querySelectorAll('img[loading="lazy"]')).forEach(function (im) {
                                im.loading = 'eager';
                            });
                            preloadIO.disconnect();
                        }
                    });
                }, { rootMargin: '600px 0px' });
                preloadIO.observe(section);
                trackObserver(preloadIO);
            }

            function getTravel() {
                return Math.max(0, track.scrollWidth - viewport.clientWidth);
            }

            var horizTween = gsap.to(track, {
                x: function () { return -getTravel(); },
                ease: 'none',
                scrollTrigger: {
                    trigger: section,
                    start: 'top top',
                    end: function () { return '+=' + Math.max(600, Math.round(getTravel() * 0.85)); },
                    pin: true,
                    scrub: 1,
                    anticipatePin: 1,
                    invalidateOnRefresh: true,
                    onUpdate: function (self) {
                        if (hudFill) hudFill.style.transform = 'scaleX(' + self.progress.toFixed(4) + ')';
                    }
                }
            });

            // Los trazos caligráficos se dibujan automáticamente al entrar en el viewport horizontal
            calligraphyPaths.forEach(function (path) {
                var quote = path.closest('.ma-gallery-quote');
                if (!quote) return;
                gsap.to(path, {
                    strokeDashoffset: 0,
                    duration: 1.4,
                    ease: 'power2.out',
                    scrollTrigger: {
                        trigger: quote,
                        containerAnimation: horizTween,
                        start: 'left 85%',
                        once: true
                    }
                });
            });

            return function () {
                section.classList.remove('ma-gallery--pinned');
                gsap.set(track, { clearProps: 'transform' });
                if (hudFill) hudFill.style.transform = 'scaleX(0)';
            };
        });

        mm.add('(max-width: 991.98px), (max-height: 619.98px)', function () {
            // Sincroniza barra dorada de progreso al deslizar el carrusel horizontal táctil
            var onMobScroll = function () {
                var maxScroll = Math.max(1, viewport.scrollWidth - viewport.clientWidth);
                var p = clamp(viewport.scrollLeft / maxScroll, 0, 1);
                if (hudFill) hudFill.style.transform = 'scaleX(' + Math.max(0.06, p).toFixed(4) + ')';
            };
            onMobScroll();
            viewport.addEventListener('scroll', onMobScroll, { passive: true });

            // Precarga progresiva para el carrusel táctil horizontal
            if ('IntersectionObserver' in window) {
                var mobIO = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            toArray(track.querySelectorAll('img[loading="lazy"]')).forEach(function (im) { im.loading = 'eager'; });
                            mobIO.disconnect();
                        }
                    });
                }, { rootMargin: '400px 0px' });
                mobIO.observe(section);
                trackObserver(mobIO);
            }

            calligraphyPaths.forEach(function (path) {
                path.style.strokeDashoffset = '0';
            });

            return function () {
                viewport.removeEventListener('scroll', onMobScroll);
                if (hudFill) hudFill.style.transform = 'scaleX(0)';
            };
        });
    }

    // -------------------------------------------------------
    // 13. Revelados + Servicios + Contacto
    // -------------------------------------------------------
    function initReveals(scope) {
        if (!hasST || prefersReduced) return;
        toArray((scope || document).querySelectorAll('[data-er-reveal]')).forEach(function (el) {
            if (el.classList.contains('er-brush__stage')) {
                gsap.fromTo(el,
                    { clipPath: 'inset(9% 9% 9% 9% round 28px)' },
                    {
                        clipPath: 'inset(0% 0% 0% 0% round 28px)',
                        duration: 1.35, ease: 'expo.out', clearProps: 'clipPath',
                        scrollTrigger: { trigger: el, start: 'top 85%', once: true }
                    });
            } else {
                gsap.from(el, {
                    y: 34, autoAlpha: 0, duration: 0.95, ease: 'power3.out',
                    scrollTrigger: { trigger: el, start: 'top 88%', once: true }
                });
            }
        });
    }

    // -------------------------------------------------------
    // 13B. Polvo Dorado Bokeh Macro (#brush-reveal y .ma-zone-brush)
    // -------------------------------------------------------
    function initMacroBackdrop(scope) {
        if (prefersReduced) return;
        var rootScope = scope || document;
        var canvas = rootScope.querySelector('#ma-macro-shimmer-bg, .ma-macro-canvas');
        if (!canvas || !canvas.getContext) return;
        var container = canvas.parentElement || rootScope;

        var ctx = canvas.getContext('2d');
        var w = 0, h = 0, dpr = 1, visible = true;
        var COUNT = window.innerWidth < 768 ? 18 : 34;
        var motes = [];
        var TONES = [
            [212, 175, 55],
            [243, 220, 138],
            [230, 201, 148],
            [255, 248, 232]
        ];

        function resetMote(m, randomY) {
            m.x = Math.random() * Math.max(w, 1);
            m.y = randomY ? Math.random() * Math.max(h, 1) : -12;
            m.r = 1.2 + Math.random() * 4.4;
            m.vy = 10 + Math.random() * 24;
            m.vx = (Math.random() - 0.5) * 14;
            m.phase = Math.random() * Math.PI * 2;
            m.alpha = 0.14 + Math.random() * 0.34;
            m.col = TONES[Math.floor(Math.random() * TONES.length)];
        }

        function resize() {
            var r = container.getBoundingClientRect();
            w = Math.max(1, Math.round(r.width));
            h = Math.max(1, Math.round(r.height));
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            if (!motes.length) {
                for (var i = 0; i < COUNT; i++) {
                    var m = {};
                    resetMote(m, true);
                    motes.push(m);
                }
            }
        }
        resize();

        if ('ResizeObserver' in window) {
            var ro = new ResizeObserver(resize);
            ro.observe(container);
            trackObserver(ro);
        } else {
            addViewListener(window, 'resize', resize);
        }

        if ('IntersectionObserver' in window) {
            var io = new IntersectionObserver(function (entries) {
                visible = !!(entries[0] && entries[0].isIntersecting);
            }, { rootMargin: '120px 0px' });
            io.observe(container);
            trackObserver(io);
        }

        registerViewFrame(function (now, dt) {
            if (document.hidden || !visible || !w || !h) return;
            ctx.clearRect(0, 0, w, h);
            for (var i = 0; i < motes.length; i++) {
                var m = motes[i];
                m.phase += dt * 1.4;
                m.x += (m.vx + Math.sin(m.phase) * 8) * dt;
                m.y += m.vy * dt;
                if (m.y > h + 16) resetMote(m, false);
                if (m.x < -16) m.x = w + 12;
                if (m.x > w + 16) m.x = -12;

                var twinkle = m.alpha * (0.65 + 0.35 * Math.sin(m.phase * 1.8));
                var c = m.col;
                var grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
                grad.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + twinkle.toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }

    // -------------------------------------------------------
    // 13C. Paleta Cosmética Interactiva en #services
    // -------------------------------------------------------
    function initPaletteSwatches(scope) {
        var services = (scope || document).querySelector('#services');
        if (!services) return;
        var pans = toArray(services.querySelectorAll('.ma-palette-pan'));
        var label = services.querySelector('[data-ma-shade-label]');
        if (!pans.length) return;

        function activatePan(pan, burst) {
            pans.forEach(function (p) { p.classList.toggle('is-active', p === pan); });
            var shade = pan.getAttribute('data-shade');
            var tint = pan.getAttribute('data-tint');
            var rgbAttr = pan.getAttribute('data-rgb');
            if (label && shade) label.textContent = shade;
            if (tint) services.style.setProperty('--ma-palette-tint', tint);

            if (burst && shimmerController && rgbAttr) {
                var rgb = rgbAttr.split(',').map(Number);
                var r = pan.getBoundingClientRect();
                shimmerController.spawn(r.left + r.width / 2, r.top + r.height / 2, 14, true, rgb);
            }
        }

        pans.forEach(function (pan) {
            addViewListener(pan, 'mouseenter', function () { activatePan(pan, true); });
            addViewListener(pan, 'click', function () { activatePan(pan, true); });
        });
    }

    function initServices(scope) {
        var grid = (scope || document).querySelector('#servicesGrid');
        if (!grid) return;
        var cards = toArray(grid.querySelectorAll('.service-card'));
        if (!cards.length) return;

        cards.forEach(function (card) {
            card.classList.add('er-card');
            if (!isFinePointer) return;
            addViewListener(card, 'pointermove', function (e) {
                var r = card.getBoundingClientRect();
                card.style.setProperty('--er-mx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
                card.style.setProperty('--er-my', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
            });
        });

        if (!hasST || prefersReduced) return;
        gsap.fromTo(cards,
            { y: 70, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                scale: function (i, el) {
                    return el.classList.contains('featured') && window.innerWidth > 768 ? 1.05 : 1;
                },
                duration: 1.1,
                ease: 'power3.out',
                stagger: 0.12,
                clearProps: 'transform,opacity,visibility',
                scrollTrigger: { trigger: grid, start: 'top 82%', once: true },
                onStart: function () { cards.forEach(function (c) { c.classList.add('er-no-transition'); }); },
                onComplete: function () { cards.forEach(function (c) { c.classList.remove('er-no-transition'); }); }
            });
    }

    function initContact(scope) {
        var section = (scope || document).querySelector('#contact');
        var form = (scope || document).querySelector('#contactForm');
        if (!section || !form) return;

        form.classList.add('er-form');
        var activate = function () { section.classList.add('er-contact-live'); };

        if (hasST && !prefersReduced) {
            ScrollTrigger.create({ trigger: form, start: 'top 78%', once: true, onEnter: activate });
        } else {
            activate();
        }

        addViewListener(form, 'focusin', function () { form.classList.add('is-focused'); });
        addViewListener(form, 'focusout', function () {
            window.setTimeout(function () {
                if (!form.contains(document.activeElement)) form.classList.remove('is-focused');
            }, 0);
        });
    }

    // -------------------------------------------------------
    // 14. Re-vinculación segura tras volver al Home vía Taxi SPA
    // -------------------------------------------------------
    function rebindHomeInteractive(scope) {
        // 1) Galería -> Modal (#galleryModal)
        var modal = document.getElementById('galleryModal');
        var modalImage = document.getElementById('modalImage');
        var items = toArray(scope.querySelectorAll('.gallery-item'));
        if (modal && modalImage && items.length) {
            var imgs = items.map(function (it) {
                var img = it.querySelector('img');
                return { src: img.getAttribute('data-src') || img.src, alt: img.alt };
            });
            items.forEach(function (item, idx) {
                addViewListener(item, 'click', function () {
                    modalImage.src = imgs[idx].src;
                    modalImage.alt = imgs[idx].alt;
                    modal.classList.add('active');
                    document.body.style.overflow = 'hidden';
                    sendGa4('view_item', {
                        content_type: 'portfolio_gallery',
                        item_id: 'gallery_' + (idx + 1),
                        item_name: (imgs[idx].alt || '').slice(0, 100),
                        page_location: location.pathname
                    });
                });
            });
        }

        // 2) Acordeón FAQ
        var faqItems = toArray(scope.querySelectorAll('.faq-item'));
        faqItems.forEach(function (item, idx) {
            var btn = item.querySelector('.faq-question');
            var ans = item.querySelector('.faq-answer');
            if (!btn || !ans) return;
            addViewListener(btn, 'click', function () {
                var isOpen = item.classList.contains('is-open');
                faqItems.forEach(function (el) {
                    el.classList.remove('is-open');
                    var q = el.querySelector('.faq-question');
                    var a = el.querySelector('.faq-answer');
                    if (q) q.setAttribute('aria-expanded', 'false');
                    if (a) a.hidden = true;
                });
                if (!isOpen) {
                    item.classList.add('is-open');
                    btn.setAttribute('aria-expanded', 'true');
                    ans.hidden = false;
                    sendGa4('select_content', {
                        content_type: 'faq',
                        content_id: 'faq_' + (idx + 1),
                        item_name: (btn.textContent || '').trim().slice(0, 100),
                        page_location: location.pathname
                    });
                }
            });
        });

        // 3) Animaciones [data-aos] dentro de la vista re-inyectada
        var aosEls = toArray(scope.querySelectorAll('[data-aos]'));
        if (aosEls.length && 'IntersectionObserver' in window) {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (en.isIntersecting) en.target.classList.add('aos-animate');
                });
            }, { threshold: 0.1 });
            aosEls.forEach(function (el) { io.observe(el); });
            trackObserver(io);
        }

        // 4) Formulario #contactForm (mantiene validación + tracking + WhatsApp)
        var form = scope.querySelector('#contactForm');
        if (form) {
            var started = false;
            addViewListener(form, 'focusin', function () {
                if (started) return;
                started = true;
                sendGa4('form_start', { form_id: 'contactForm', form_name: 'formulario_cotizacion', page_location: location.pathname });
            });
            addViewListener(form, 'submit', function (e) {
                e.preventDefault();
                var name = (form.querySelector('#name') || {}).value || '';
                var email = (form.querySelector('#email') || {}).value || '';
                var phone = ((form.querySelector('#phone') || {}).value || '').replace(/\D/g, '');
                var serviceEl = form.querySelector('#service');
                var zonaEl = form.querySelector('#zona');
                var fecha = (form.querySelector('#fecha') || {}).value || '';
                var personas = (form.querySelector('#personas') || {}).value || '';
                if (!name || !email || phone.length !== 10 || !serviceEl.value || !fecha || !zonaEl.value || !personas) return;
                var serviceName = serviceEl.options[serviceEl.selectedIndex].text;
                var zonaName = zonaEl.options[zonaEl.selectedIndex].text;
                var dateFormatted = new Date(fecha).toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                var msg = encodeURIComponent(
                    'Hola! Me gustaría agendar un servicio:\nNombre: ' + name + '\nEmail: ' + email +
                    '\nTeléfono: ' + phone + '\nServicio: ' + serviceName + '\nFecha: ' + dateFormatted +
                    '\nZona: ' + zonaName + '\nPersonas: ' + personas + '\n\nQuedo atenta a tu respuesta. Gracias!'
                );
                sendGa4('generate_lead', {
                    method: 'whatsapp_form', content_type: 'lead_form', content_id: 'form_cotizacion_submit',
                    service_type: serviceEl.value, service_name: serviceName, zone_name: zonaName,
                    people_count: personas, currency: 'MXN', value: 100, page_location: location.pathname
                });
                window.open('https://wa.me/525661430855?text=' + msg, '_blank', 'noopener,noreferrer');
                form.reset();
            });
        }
    }

    function initZoneView(scope) {
        releasePreload();
        var zone = scope.getAttribute('data-zone-slug') || 'zona';

        // 1) Tracking original data-zone-contact (preservado al 100%)
        toArray(scope.querySelectorAll('a[data-zone-contact]')).forEach(function (link) {
            addViewListener(link, 'click', function () {
                var label = link.getAttribute('data-zone-contact') || 'whatsapp_click';
                sendGa4('generate_lead', { method: 'whatsapp', source: 'zona_page', zone: zone, link_label: label });
                sendGa4('contact_from_' + zone, { method: 'whatsapp', source: 'zona_page', link_label: label });
            });
        });

        // 2) Lienzo interactivo Antes/Después de la zona (reutiliza motor destination-out)
        var brushSection = scope.querySelector('.ma-zone-brush');
        if (brushSection) {
            initHeroCanvas(brushSection);
            initMacroBackdrop(brushSection);
        }

        // 3) Swatches interactivos de pigmentos sugeridos para el destino
        toArray(scope.querySelectorAll('.ma-zone-swatch')).forEach(function (sw) {
            var burst = function () {
                var rgbAttr = sw.getAttribute('data-rgb');
                if (shimmerController && rgbAttr) {
                    var rgb = rgbAttr.split(',').map(Number);
                    var r = sw.getBoundingClientRect();
                    shimmerController.spawn(r.left + r.width / 2, r.top + r.height / 2, 12, true, rgb);
                }
            };
            addViewListener(sw, 'mouseenter', burst);
            addViewListener(sw, 'click', burst);
        });

        // 4) Animación cinética del Hero de Zona + botones magnéticos
        if (hasGSAP && !prefersReduced) {
            var title = scope.querySelector('.ma-zone-title');
            var chars = splitChars(title);
            var POLY_HIDDEN = 'polygon(0 100%, 100% 100%, 100% 100%, 0 100%)';
            var POLY_SHOWN  = 'polygon(0 0, 100% 0, 100% 100%, 0 100%)';
            var tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
            if (chars.length) {
                tl.fromTo(chars, { yPercent: 110, clipPath: POLY_HIDDEN }, { yPercent: 0, clipPath: POLY_SHOWN, duration: 0.85, stagger: 0.012, clearProps: 'clipPath' }, 0.05);
            }
            var arch = scope.querySelector('.ma-zone-arch');
            if (arch) {
                tl.fromTo(arch, { scale: 1.05, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.15, clearProps: 'transform,opacity,visibility' }, 0.15);
            }
            initMagnetic(toArray(scope.querySelectorAll('.ma-zone-actions .btn')));
        }
    }

    // -------------------------------------------------------
    // 15. Ciclo de Vida de Vista (Mount / Unmount cero fugas)
    // -------------------------------------------------------
    function teardownView() {
        if (viewAC) {
            viewAC.abort();
            viewAC = null;
        }
        viewResizeObservers.forEach(function (obs) {
            try { obs.disconnect(); } catch (e) { /* noop */ }
        });
        viewResizeObservers = [];
        viewFrameCallbacks = [];

        if (activeMM) {
            activeMM.revert();
            activeMM = null;
        }
        if (hasST) {
            ScrollTrigger.getAll().forEach(function (st) { st.kill(); });
        }
    }

    function mountView(scope, isSpaEntry) {
        teardownView();
        viewAC = ('AbortController' in window) ? new AbortController() : null;
        activeMM = hasST ? gsap.matchMedia() : null;

        var viewEl = scope || document.querySelector('[data-taxi-view]') || document;
        var viewName = (viewEl.getAttribute && viewEl.getAttribute('data-taxi-view')) || 'home';
        root.classList.toggle('ma-view-zone', viewName === 'zone');
        root.classList.toggle('ma-view-home', viewName !== 'zone');

        safe('progress', initProgress);

        if (viewName === 'home') {
            safe('hero', function () { initHero(viewEl, isSpaEntry); });
            safe('ritual', function () { initRitual(viewEl, activeMM); });
            safe('layers3D', function () { initLayers3D(viewEl, activeMM); });
            safe('macroBackdrop', function () { initMacroBackdrop(viewEl); });
            safe('horizontalGallery', function () { initHorizontalGallery(viewEl, activeMM); });
            safe('reveals', function () { initReveals(viewEl); });
            safe('paletteSwatches', function () { initPaletteSwatches(viewEl); });
            safe('services', function () { initServices(viewEl); });
            safe('contact', function () { initContact(viewEl); });
            if (isSpaEntry) safe('rebindHome', function () { rebindHomeInteractive(viewEl); });
        } else {
            safe('zoneView', function () { initZoneView(viewEl); });
            safe('reveals', function () { initReveals(viewEl); });
        }

        // Las atmósferas y el enfoque dorado móvil se registran tras crear los pins
        safe('atmospheres', function () { initAtmospheres(viewEl); });
        safe('mobileFocus', function () { initMobileScrollFocus(viewEl); });

        if (hasST) {
            ScrollTrigger.sort();
            ScrollTrigger.refresh();
        }
    }

    // -------------------------------------------------------
    // 16. Transiciones SPA con Taxi.js (@unseenco/taxi@2.0.2)
    // -------------------------------------------------------
    function initTaxi() {
        if (taxiInstance) return;
        var lib = window.__maTaxiLib;
        if (!lib || !lib.Core || !lib.Transition) return;
        if (!document.querySelector('[data-taxi]')) return;

        var initialView = document.querySelector('[data-taxi-view]');
        var isInitialZone = !!(initialView && initialView.getAttribute('data-taxi-view') === 'zone');
        window.__maHomeUrl = isInitialZone
            ? new URL('../index.html', window.location.href).href
            : window.location.href.split('#')[0];

        // Congela rutas relativas del shell persistente (#navbar) para sobrevivir a cualquier profundidad de carpeta en SPA
        toArray(document.querySelectorAll('#navbar a[href]:not([href^="#"]):not([target="_blank"])')).forEach(function (a) {
            a.setAttribute('href', a.href);
        });

        var overlay = document.getElementById('maPageTransition');
        var layerGold = overlay && overlay.querySelector('.ma-transition-layer--gold');
        var layerEspresso = overlay && overlay.querySelector('.ma-transition-layer--espresso');
        var brand = overlay && overlay.querySelector('.ma-transition-brand');
        var strokes = overlay ? toArray(overlay.querySelectorAll('.ma-monogram-stroke')) : [];

        strokes.forEach(function (p) {
            if (typeof p.getTotalLength === 'function') {
                var l = p.getTotalLength();
                p.style.strokeDasharray = l;
                p.style.strokeDashoffset = l;
            }
        });

        class BrushTransition extends lib.Transition {
            onLeave({ done }) {
                if (lenis) lenis.stop();
                if (cursorController) cursorController.setMode('default');

                if (!overlay || !hasGSAP || prefersReduced) {
                    teardownView();
                    done();
                    return;
                }

                overlay.classList.add('is-active');
                var START_RIGHT = 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)';
                var FULL        = 'polygon(0 0, 100% 0, 100% 100%, 0 100%)';

                gsap.set([layerGold, layerEspresso], { clipPath: START_RIGHT });
                gsap.set(brand, { autoAlpha: 0, y: 12 });
                strokes.forEach(function (p) {
                    if (typeof p.getTotalLength === 'function') gsap.set(p, { strokeDashoffset: p.getTotalLength() });
                });

                var tl = gsap.timeline({
                    onComplete: function () {
                        teardownView();
                        done();
                    }
                });
                tl.to(layerGold, { clipPath: FULL, duration: 0.42, ease: 'power3.inOut' }, 0)
                  .to(layerEspresso, { clipPath: FULL, duration: 0.46, ease: 'power3.inOut' }, 0.08)
                  .to(brand, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out' }, 0.24)
                  .to(strokes, { strokeDashoffset: 0, duration: 0.42, stagger: 0.08, ease: 'power2.out' }, 0.26);
            }

            onEnter({ to, done }) {
                window.scrollTo(0, 0);
                mountView(to, true);
                if (lenis) {
                    lenis.start();
                    lenis.scrollTo(0, { immediate: true, force: true });
                }

                sendGa4('page_view', {
                    page_title: document.title,
                    page_location: window.location.href,
                    page_path: window.location.pathname
                });

                // Si venía de un enlace #ancla desde una zona hacia el Home
                if (window.__maPendingHash) {
                    var pending = window.__maPendingHash;
                    window.__maPendingHash = null;
                    window.setTimeout(function () { erScrollTo(pending); }, 480);
                }

                if (!overlay || !hasGSAP || prefersReduced) {
                    done();
                    return;
                }

                var EXIT_LEFT = 'polygon(0 0, 0 0, 0 100%, 0 100%)';
                var tl = gsap.timeline({
                    delay: 0.08,
                    onComplete: function () {
                        overlay.classList.remove('is-active');
                        if (hasST) ScrollTrigger.refresh();
                        done();
                    }
                });
                tl.to(brand, { autoAlpha: 0, y: -10, duration: 0.24, ease: 'power2.in' }, 0)
                  .to(layerEspresso, { clipPath: EXIT_LEFT, duration: 0.48, ease: 'power3.inOut' }, 0.1)
                  .to(layerGold, { clipPath: EXIT_LEFT, duration: 0.44, ease: 'power3.inOut' }, 0.18);
            }
        }

        taxiInstance = new lib.Core({
            links: 'a:not([target="_blank"]):not([href^="#"]):not([href^="mailto:"]):not([href^="tel:"]):not([data-taxi-ignore])',
            transitions: { default: BrushTransition }
        });
        window.__maTaxi = taxiInstance;
        window.__maTaxiActive = true;
    }

    // -------------------------------------------------------
    // 16B. Experiencia Móvil Awwwards (Header colapsable + Brillo dorado al scroll)
    // -------------------------------------------------------
    function initMobileChrome() {
        var sync = function () {
            root.classList.toggle('ma-mob-scrolled', (window.scrollY || window.pageYOffset || 0) > 60);
        };
        sync();
        window.addEventListener('scroll', sync, { passive: true });
    }

    function initMobileScrollFocus(scope) {
        if (isFinePointer || !('IntersectionObserver' in window)) return;
        var cards = toArray((scope || document).querySelectorAll('.service-card, .service-area-card, .ma-atlas-card'));
        if (!cards.length) return;
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                en.target.classList.toggle('is-in-focus', en.isIntersecting);
            });
        }, { rootMargin: '-28% 0px -28% 0px', threshold: 0.15 });
        cards.forEach(function (c) { io.observe(c); });
        trackObserver(io);
    }

    // -------------------------------------------------------
    // INIT GLOBAL
    // -------------------------------------------------------
    function init() {
        if (hasST) {
            gsap.registerPlugin(ScrollTrigger);
            ScrollTrigger.config({ ignoreMobileResize: true });
        }
        root.classList.add('er-enhanced');

        safe('lenis', initLenis);
        safe('anchors', initAnchors);
        safe('mobileChrome', initMobileChrome);
        safe('silk', function () { silkController = initSilkBg(); });
        safe('shimmer', function () { shimmerController = initShimmerCanvas(); });
        safe('cursor', function () { cursorController = initGlobalBrushCursor(); });
        safe('darkPriority', watchDarkModePriority);
        safe('ticker', startUnifiedTicker);

        mountView(document.querySelector('[data-taxi-view]') || document, false);
        releasePreload();

        // Inicializa Taxi.js en cuanto el módulo ESM esté listo
        safe('taxi', initTaxi);
        window.addEventListener('ma:taxi-ready', function () { safe('taxi', initTaxi); });

        if (hasST) {
            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
            }
            window.addEventListener('load', function () { ScrollTrigger.refresh(); });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
