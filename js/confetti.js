(function (root) {
    'use strict';

    const COLORS = [
        '#ff5a36', '#fbbf24', '#38bdf8', '#34d399',
        '#f472b6', '#a78bfa', '#ffffff', '#fde047'
    ];

    let canvas = null;
    let ctx = null;
    let particles = [];
    let rafId = null;
    let lastTime = 0;
    let reducedMotion = false;

    function checkReducedMotion() {
        try {
            return Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_e) {
            return false;
        }
    }

    function resize() {
        if (!canvas || !ctx) return;
        const dpr = Math.min(root.devicePixelRatio || 1, 2);
        const w = root.innerWidth || 1024;
        const h = root.innerHeight || 768;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function ensureCanvas() {
        if (canvas && ctx) return true;
        if (typeof document === 'undefined' || !document.body) return false;
        canvas = document.getElementById('confetti-canvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'confetti-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            document.body.appendChild(canvas);
        }
        ctx = canvas.getContext('2d');
        if (!ctx) return false;
        resize();
        root.addEventListener('resize', resize, { passive: true });
        return true;
    }

    function spawn(options) {
        reducedMotion = checkReducedMotion();
        if (reducedMotion) return;
        if (!ensureCanvas()) return;

        const opts = options || {};
        const count = Math.min(260, Math.max(8, opts.count || 60));
        const w = root.innerWidth || 1024;
        const h = root.innerHeight || 768;
        const originX = typeof opts.x === 'number' ? opts.x : w * 0.5;
        const originY = typeof opts.y === 'number' ? opts.y : h * 0.35;
        const spread = opts.spread || 1;
        const palette = Array.isArray(opts.colors) && opts.colors.length ? opts.colors : COLORS;

        // Cap total active particles to keep mobile 60fps smooth
        if (particles.length > 420) {
            particles.splice(0, particles.length - 300);
        }

        for (let i = 0; i < count; i++) {
            const angle = (Math.random() * Math.PI * 2);
            const speed = (220 + Math.random() * 520) * spread;
            particles.push({
                x: originX + (Math.random() - 0.5) * 40,
                y: originY + (Math.random() - 0.5) * 30,
                vx: Math.cos(angle) * speed * (0.65 + Math.random() * 0.5),
                vy: Math.sin(angle) * speed - (180 + Math.random() * 240),
                size: 6 + Math.random() * 7,
                aspect: 0.45 + Math.random() * 0.55,
                rotation: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 14,
                color: palette[Math.floor(Math.random() * palette.length)],
                life: 0,
                maxLife: 1.6 + Math.random() * 1.4,
                shape: Math.random() < 0.25 ? 'circle' : 'rect'
            });
        }

        if (!rafId) {
            lastTime = performance.now();
            rafId = root.requestAnimationFrame(tick);
        }
    }

    function tick(now) {
        const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;

        const w = root.innerWidth || 1024;
        const h = root.innerHeight || 768;
        ctx.clearRect(0, 0, w, h);

        const gravity = 820;
        const drag = Math.pow(0.96, dt * 60);

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life += dt;
            if (p.life >= p.maxLife || p.y > h + 40) {
                particles.splice(i, 1);
                continue;
            }
            p.vx *= drag;
            p.vy = p.vy * drag + gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rotation += p.vRot * dt;

            const fade = p.life > p.maxLife * 0.7
                ? Math.max(0, 1 - (p.life - p.maxLife * 0.7) / (p.maxLife * 0.3))
                : 1;

            ctx.save();
            ctx.globalAlpha = fade;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.color;
            if (p.shape === 'circle') {
                ctx.beginPath();
                ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillRect(-p.size * 0.5, -p.size * p.aspect * 0.5, p.size, p.size * p.aspect);
            }
            ctx.restore();
        }

        if (particles.length > 0) {
            rafId = root.requestAnimationFrame(tick);
        } else {
            ctx.clearRect(0, 0, w, h);
            rafId = null;
        }
    }

    const Confetti = {
        burst: function (x, y, count) {
            spawn({ x: x, y: y, count: count || 45, spread: 0.9 });
        },
        goldBurst: function () {
            const w = root.innerWidth || 1024;
            const h = root.innerHeight || 768;
            spawn({
                x: w * 0.5,
                y: h * 0.25,
                count: 90,
                spread: 1.15,
                colors: ['#fbbf24', '#fde047', '#f59e0b', '#ffffff', '#ff9248']
            });
        },
        mega: function () {
            const w = root.innerWidth || 1024;
            const h = root.innerHeight || 768;
            spawn({ x: w * 0.2, y: h * 0.3, count: 90, spread: 1.25 });
            spawn({ x: w * 0.8, y: h * 0.3, count: 90, spread: 1.25 });
            setTimeout(function () {
                spawn({ x: w * 0.5, y: h * 0.22, count: 120, spread: 1.35 });
            }, 220);
        }
    };

    root.StrikeoutConfetti = Confetti;
}(typeof window !== 'undefined' ? window : globalThis));
