(function (root) {
    'use strict';

    let ctx = null;
    let enabled = false; // Always starts OFF (never auto-plays)

    function ensureContext() {
        if (!enabled) return null;
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!ctx) {
            try {
                ctx = new AudioCtx();
            } catch (_e) {
                return null;
            }
        }
        if (ctx.state === 'suspended') {
            ctx.resume().catch(function () {});
        }
        return ctx;
    }

    function playTone(freq, duration, type, volume, delay, endFreq) {
        const audio = ensureContext();
        if (!audio) return;
        const now = audio.currentTime + (delay || 0);
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq && endFreq > 0) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
        }

        const vol = Math.min(0.25, Math.max(0.001, volume || 0.08));
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    const Sound = {
        isEnabled: function () {
            return enabled;
        },

        setEnabled: function (next) {
            enabled = Boolean(next);
            if (enabled) {
                ensureContext();
                playTone(587.33, 0.08, 'triangle', 0.08, 0, 880);
            }
            return enabled;
        },

        toggle: function () {
            return Sound.setEnabled(!enabled);
        },

        playThrow: function (combo, isFever) {
            if (!enabled) return;
            const step = Math.min(24, Math.max(0, combo || 0));
            const base = isFever ? 660 : 440;
            const freq = base * Math.pow(1.035, step);
            playTone(freq, 0.075, isFever ? 'sawtooth' : 'triangle', 0.07, 0, freq * 1.35);
            if (combo > 0 && combo % 10 === 0) {
                playTone(freq * 1.5, 0.14, 'sine', 0.09, 0.05, freq * 2);
            }
        },

        playPanelHit: function () {
            if (!enabled) return;
            playTone(180, 0.09, 'square', 0.06, 0, 70);
            playTone(720, 0.08, 'triangle', 0.05, 0.02, 1080);
        },

        playNpcSupport: function () {
            if (!enabled) return;
            playTone(523.25, 0.07, 'sine', 0.04, 0, 659.25);
        },

        playSlotTick: function () {
            if (!enabled) return;
            playTone(880, 0.03, 'square', 0.035, 0, 440);
        },

        playSlotWin: function (multiplier) {
            if (!enabled) return;
            const notes = multiplier >= 10
                ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
                : (multiplier >= 3 ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25]);
            for (let i = 0; i < notes.length; i++) {
                playTone(notes[i], 0.16, 'triangle', 0.09, i * 0.07);
            }
        },

        playFeverStart: function () {
            if (!enabled) return;
            const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
            for (let i = 0; i < notes.length; i++) {
                playTone(notes[i], 0.18, 'sawtooth', 0.07, i * 0.06);
            }
        },

        playOilKing: function () {
            if (!enabled) return;
            const chord = [392.0, 493.88, 587.33, 783.99, 1174.66];
            for (let i = 0; i < chord.length; i++) {
                playTone(chord[i], 0.35, 'triangle', 0.08, i * 0.055);
            }
        },

        playStageClear: function () {
            if (!enabled) return;
            const melody = [
                [523.25, 0.00, 0.14],
                [659.25, 0.10, 0.14],
                [783.99, 0.20, 0.14],
                [1046.5, 0.32, 0.42],
                [783.99, 0.46, 0.16],
                [1046.5, 0.60, 0.50]
            ];
            for (let i = 0; i < melody.length; i++) {
                playTone(melody[i][0], melody[i][2], 'triangle', 0.11, melody[i][1]);
            }
        }
    };

    root.StrikeoutSound = Sound;
}(typeof window !== 'undefined' ? window : globalThis));
