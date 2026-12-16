(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.StrikeoutStorage = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const STORAGE_KEY = 'strikeout_cf_v2';
    const LAST_RESULT_KEY = 'strikeout_cf_last_result_v2';
    const MAX_USER_SUPPORTS = 30;
    const MAX_NAME_LENGTH = 24;

    const RANKS = [
        { min: 0,        title: '見習いボールボーイ',       icon: '🧢' },
        { min: 500,      title: '草野球ルーキー',           icon: '⚾' },
        { min: 3000,     title: '剛速球リリーフ',           icon: '🔥' },
        { min: 15000,    title: '100面チャレンジャー',      icon: '🎯' },
        { min: 50000,    title: 'スタジアムの守護神',       icon: '🏟️' },
        { min: 150000,   title: '仮想石油王見習い',         icon: '👑' },
        { min: 500000,   title: '伝説の100面破壊王',        icon: '⚡' },
        { min: 2000000,  title: '銀河系スポンサー',         icon: '🌌' }
    ];

    const ACHIEVEMENTS = [
        {
            id: 'first_throw',
            title: '初投球',
            desc: '「¥100投げる！」を初めて押した',
            icon: '⚾',
            check: function (s) { return s.throwCount >= 1; }
        },
        {
            id: 'combo_10',
            title: '連打の目覚め',
            desc: '10コンボを達成',
            icon: '✨',
            check: function (s) { return s.maxCombo >= 10; }
        },
        {
            id: 'combo_50',
            title: '指が光る',
            desc: '50コンボを達成',
            icon: '⚡',
            check: function (s) { return s.maxCombo >= 50; }
        },
        {
            id: 'combo_100',
            title: '音速ピッチング',
            desc: '100コンボを達成',
            icon: '🚀',
            check: function (s) { return s.maxCombo >= 100; }
        },
        {
            id: 'fever_1',
            title: 'フィーバー突入',
            desc: 'フィーバータイムを発動',
            icon: '🔥',
            check: function (s) { return s.feverCount >= 1; }
        },
        {
            id: 'plan_1',
            title: '公式サポーター(仮)',
            desc: '支援プランを1回実行',
            icon: '🎟️',
            check: function (s) { return s.planCount >= 1; }
        },
        {
            id: 'slot_high',
            title: 'スロットの申し子',
            desc: 'スロットで3倍以上を引く',
            icon: '🎰',
            check: function (s) { return s.slotJackpots >= 1; }
        },
        {
            id: 'rich_100k',
            title: '仮想石油王',
            desc: '累計自己支援が ¥100,000 を突破',
            icon: '👑',
            check: function (s) { return s.userTotal >= 100000; }
        }
    ];

    function defaultState() {
        return {
            userTotal: 0,
            userSupportCount: 0,
            throwCount: 0,
            planCount: 0,
            maxCombo: 0,
            feverCount: 0,
            slotJackpots: 0,
            userName: '',
            seriousMode: false,
            myHitStage: 0,
            myHitPanels: [],
            userSupports: []
        };
    }

    function safeNonNegInt(val, maxVal) {
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0) return 0;
        const floored = Math.floor(n);
        if (typeof maxVal === 'number' && floored > maxVal) return maxVal;
        return floored;
    }

    function safePanelNumber(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return 0;
        const floored = Math.floor(n);
        return (floored >= 1 && floored <= 100) ? floored : 0;
    }

    function sanitizeName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
    }

    function sanitizeSupportEntry(entry) {
        if (!entry || typeof entry !== 'object') return null;
        const amount = safeNonNegInt(entry.amount, 1e12);
        if (amount <= 0) return null;
        const ts = safeNonNegInt(entry.ts, 9e15) || Date.now();
        const name = sanitizeName(entry.name) || '名無しの剛速球';
        const multiplier = safeNonNegInt(entry.multiplier, 1000) || 1;
        const type = typeof entry.type === 'string' ? entry.type.slice(0, 20) : 'user';
        return {
            id: typeof entry.id === 'string' ? entry.id.slice(0, 40) : ('usr-' + ts),
            name: name,
            amount: amount,
            ts: ts,
            multiplier: multiplier,
            type: type,
            isUser: true
        };
    }

    function sanitizeState(raw) {
        const base = defaultState();
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            return base;
        }
        base.userTotal = safeNonNegInt(raw.userTotal, 1e14);
        base.userSupportCount = safeNonNegInt(raw.userSupportCount, 1e9);
        base.throwCount = safeNonNegInt(raw.throwCount, 1e9);
        base.planCount = safeNonNegInt(raw.planCount, 1e9);
        base.maxCombo = safeNonNegInt(raw.maxCombo, 1e7);
        base.feverCount = safeNonNegInt(raw.feverCount, 1e7);
        base.slotJackpots = safeNonNegInt(raw.slotJackpots, 1e7);
        base.userName = sanitizeName(raw.userName);
        base.seriousMode = raw.seriousMode === true;
        base.myHitStage = safeNonNegInt(raw.myHitStage, 1000);

        if (Array.isArray(raw.myHitPanels)) {
            const seenPanels = new Set();
            const cleanPanels = [];
            for (let i = 0; i < raw.myHitPanels.length && cleanPanels.length < 100; i++) {
                const p = safePanelNumber(raw.myHitPanels[i]);
                if (p && !seenPanels.has(p)) {
                    seenPanels.add(p);
                    cleanPanels.push(p);
                }
            }
            base.myHitPanels = cleanPanels;
        }

        if (Array.isArray(raw.userSupports)) {
            const clean = [];
            for (let i = 0; i < raw.userSupports.length && clean.length < MAX_USER_SUPPORTS; i++) {
                const item = sanitizeSupportEntry(raw.userSupports[i]);
                if (item) clean.push(item);
            }
            base.userSupports = clean;
        }
        return base;
    }

    function getStorageBackend(customStorage) {
        if (customStorage) return customStorage;
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage;
            }
        } catch (_e) {
            return null;
        }
        return null;
    }

    function loadState(customStorage) {
        const store = getStorageBackend(customStorage);
        if (!store) return defaultState();
        try {
            const raw = store.getItem(STORAGE_KEY);
            if (!raw) return defaultState();
            const parsed = JSON.parse(raw);
            return sanitizeState(parsed);
        } catch (_e) {
            return defaultState();
        }
    }

    function saveState(state, customStorage) {
        const clean = sanitizeState(state);
        const store = getStorageBackend(customStorage);
        if (!store) return clean;
        try {
            store.setItem(STORAGE_KEY, JSON.stringify(clean));
        } catch (_e) {
            // QuotaExceededError or private browsing: ignore gracefully
        }
        return clean;
    }

    function applyMyHitPanels(state, stage, newPanels) {
        if (!state || typeof state !== 'object') return state;
        const targetStage = safeNonNegInt(stage, 1000);
        if (targetStage <= 0) return state;

        if (state.myHitStage !== targetStage) {
            state.myHitStage = targetStage;
            state.myHitPanels = [];
        } else if (!Array.isArray(state.myHitPanels)) {
            state.myHitPanels = [];
        }

        if (Array.isArray(newPanels)) {
            const seen = new Set(state.myHitPanels);
            for (let i = 0; i < newPanels.length && state.myHitPanels.length < 100; i++) {
                const p = safePanelNumber(newPanels[i]);
                if (p && !seen.has(p)) {
                    seen.add(p);
                    state.myHitPanels.push(p);
                }
            }
        }
        return state;
    }

    function recordPlanSupport(params, customStorage) {
        const state = loadState(customStorage);
        const name = sanitizeName(params.name) || '名無しの剛速球';
        const baseAmount = safeNonNegInt(params.baseAmount, 1e9) || 1000;
        const multiplier = Math.max(1, safeNonNegInt(params.multiplier, 100));
        const finalAmount = baseAmount * multiplier;
        const now = safeNonNegInt(params.ts, 9e15) || Date.now();

        state.userName = name;
        state.userTotal += finalAmount;
        state.userSupportCount += 1;
        state.planCount += 1;
        if (multiplier >= 3) {
            state.slotJackpots += 1;
        }
        if (params.hitInfo) {
            applyMyHitPanels(state, params.hitInfo.stage, params.hitInfo.panels);
        }

        const entry = {
            id: 'plan-' + now + '-' + state.planCount,
            name: name,
            amount: finalAmount,
            baseAmount: baseAmount,
            multiplier: multiplier,
            ts: now,
            type: multiplier >= 10 ? 'user_jackpot' : 'user_plan',
            isUser: true
        };
        state.userSupports.unshift(entry);
        if (state.userSupports.length > MAX_USER_SUPPORTS) {
            state.userSupports.length = MAX_USER_SUPPORTS;
        }

        const saved = saveState(state, customStorage);
        saveLastResult(entry, customStorage);
        return { state: saved, entry: entry };
    }

    function recordThrow(amount, combo, customStorage) {
        const state = loadState(customStorage);
        const addAmt = safeNonNegInt(amount, 1e9);
        const c = safeNonNegInt(combo, 1e7);
        state.userTotal += addAmt;
        state.throwCount += 1;
        if (c > state.maxCombo) {
            state.maxCombo = c;
        }
        return saveState(state, customStorage);
    }

    function recordMiniSlot(amount, multiplier, name, customStorage) {
        const state = loadState(customStorage);
        const addAmt = safeNonNegInt(amount, 1e9);
        const mult = Math.max(1, safeNonNegInt(multiplier, 100));
        const now = Date.now();
        const displayName = sanitizeName(name || state.userName) || 'あなた（スロット）';

        state.userTotal += addAmt;
        state.userSupportCount += 1;
        if (mult >= 3) {
            state.slotJackpots += 1;
        }

        const entry = {
            id: 'slot-' + now,
            name: displayName,
            amount: addAmt,
            multiplier: mult,
            ts: now,
            type: mult >= 10 ? 'user_jackpot' : 'user_slot',
            isUser: true
        };
        state.userSupports.unshift(entry);
        if (state.userSupports.length > MAX_USER_SUPPORTS) {
            state.userSupports.length = MAX_USER_SUPPORTS;
        }
        return { state: saveState(state, customStorage), entry: entry };
    }

    function saveLastResult(entry, customStorage) {
        const store = getStorageBackend(customStorage);
        if (!store) return;
        try {
            store.setItem(LAST_RESULT_KEY, JSON.stringify(entry));
        } catch (_e) {
            // ignore
        }
    }

    function loadLastResult(customStorage) {
        const store = getStorageBackend(customStorage);
        if (!store) return null;
        try {
            const raw = store.getItem(LAST_RESULT_KEY);
            if (!raw) return null;
            return sanitizeSupportEntry(JSON.parse(raw));
        } catch (_e) {
            return null;
        }
    }

    function resetState(customStorage) {
        const store = getStorageBackend(customStorage);
        if (store) {
            try {
                store.removeItem(STORAGE_KEY);
                store.removeItem(LAST_RESULT_KEY);
            } catch (_e) {
                // ignore
            }
        }
        return defaultState();
    }

    function getUserRank(userTotal) {
        const total = safeNonNegInt(userTotal, 1e14);
        let current = RANKS[0];
        let next = RANKS[1] || null;
        for (let i = 0; i < RANKS.length; i++) {
            if (total >= RANKS[i].min) {
                current = RANKS[i];
                next = RANKS[i + 1] || null;
            }
        }
        return { current: current, next: next };
    }

    function getAchievementsStatus(state) {
        const clean = sanitizeState(state);
        return ACHIEVEMENTS.map(function (a) {
            return {
                id: a.id,
                title: a.title,
                desc: a.desc,
                icon: a.icon,
                unlocked: a.check(clean)
            };
        });
    }

    return {
        STORAGE_KEY: STORAGE_KEY,
        RANKS: RANKS,
        ACHIEVEMENTS: ACHIEVEMENTS,
        defaultState: defaultState,
        sanitizeState: sanitizeState,
        sanitizeName: sanitizeName,
        loadState: loadState,
        saveState: saveState,
        applyMyHitPanels: applyMyHitPanels,
        recordPlanSupport: recordPlanSupport,
        recordThrow: recordThrow,
        recordMiniSlot: recordMiniSlot,
        saveLastResult: saveLastResult,
        loadLastResult: loadLastResult,
        resetState: resetState,
        getUserRank: getUserRank,
        getAchievementsStatus: getAchievementsStatus
    };
}));
