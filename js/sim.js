(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.StrikeoutSim = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Epoch: 2026-12-16 18:00:00 JST (+09:00)
    const EPOCH_ISO = '2026-12-16T18:00:00+09:00';
    const EPOCH_MS = Date.parse(EPOCH_ISO);
    const HOUR_MS = 3600 * 1000;
    const CYCLE_HOURS = 8760; // 365 days = 1 full cycle for O(1) prefix-sum lookup

    const INITIAL_AMOUNT = 128400;
    const INITIAL_SUPPORTERS = 87;

    // 100% fictional, funny original nicknames (no real people or real brands)
    const NPC_PREFIXES = [
        '全力', '深夜の', '伝説の', '爆速', '謎の', '無重力', '超次元', '週末の',
        '熱血', '豪速球', '妄想', '寝不足の', 'ご近所の', '異世界', 'さすらいの',
        '光速', '宇宙的', '気まぐれ', '無課金(自称)', '通りすがりの', '永遠の',
        '炎の', '雷鳴の', '限界突破', 'ふわふわ', 'ガチ勢の', '奇跡の', '電光石火'
    ];

    const NPC_CORES = [
        'ストラック太郎', '剛速球おじさん', '的抜き職人', 'ピッチャー見習い',
        'マウンドの妖精', '白球コレクター', '変化球マニア', '100面ハンター',
        '球速180キロ(夢)', 'バッティング仙人', '野球盤マスター', '全力投球くん',
        'ベンチの守護神', 'スコアボード係', '外野の風', 'スライダー職人',
        'ナックル研究家', 'キャッチャー猫', '審判ロボット', 'ナイター観戦民',
        'ブルペン常連', '応援団長見習い', 'メガホン大臣', '芝生ソムリエ',
        'ロジンバッグ愛好家', 'ホームラン夢想家', 'フォークボール師匠', '完全試合(脳内)',
        '代打の切り札', 'リリーフ待機中', '球場のカラス', '延長18回民',
        '鉄腕サウスポー', '謎のドラフト1位', '草野球エース', '特設スタンド民',
        'パネル破壊王', 'パーフェクト志願者', '投球フォーム評論家', '白線引き職人'
    ];

    const NPC_SINGLES = [
        '右肩が爆発寸前', '的が100個とか正気か', '球拾いバイト募集中',
        'ストラックアウト沼の住人', '今日も肩が温まってる', '99面目で外す呪い',
        '手首のスナップ職人', '投げすぎ注意報', '仮想マネー富豪',
        'おこづかい全ツッパ(架空)', '野球部じゃないけど応援', '100面制覇を見届けたい',
        '的を全部抜くまで寝ない', 'コントロール0の豪腕', '暴投キング',
        'キャッチャーミット愛好会', '球場の照明係', '全力応援bot(手動)',
        'ポケットから100円玉', '応援の鬼', 'ストラックアウト推進委員会',
        '謎のスポンサーX', 'ただの面白がり屋', 'ノリで支援した民',
        '夜更かし投球部', '肩のアイシング中', '球速測定器になりたい',
        '100枚抜き目撃者', 'ボールパーク建設予定地', 'マウンドの砂マニア'
    ];

    const OIL_KING_NAMES = [
        '第99代仮想油田オーナー',
        '架空砂漠の大富豪',
        'ゴールデン剛速球伯爵',
        '仮想石油パイプライン公爵',
        '純金マウンド建設予定者',
        '異世界オイルキング',
        '伝説の仮想パトロン卿',
        'ダイヤモンド白球長者',
        '埋蔵金発掘クラブ会長(架空)',
        '銀河系スポンサー代表'
    ];

    const OIL_KING_AMOUNTS = [100000, 120000, 150000, 200000, 250000, 300000];
    const BUZZ_AMOUNTS = [500, 1000, 1000, 2000, 3000, 5000];

    const STAGE_THEMES = [
        { key: 'orange',  name: 'スタジアム・ブレイズ', accent: '#ff5a36', accent2: '#ff9248', glow: 'rgba(255, 90, 54, 0.55)' },
        { key: 'cyan',    name: 'ナイター・サイバー',   accent: '#06b6d4', accent2: '#38bdf8', glow: 'rgba(6, 182, 212, 0.55)' },
        { key: 'emerald', name: 'ターフ・エメラルド',   accent: '#10b981', accent2: '#34d399', glow: 'rgba(16, 185, 129, 0.55)' },
        { key: 'gold',    name: 'ゴールデン・ドーム',   accent: '#f59e0b', accent2: '#fde047', glow: 'rgba(245, 158, 11, 0.58)' },
        { key: 'magenta', name: 'ネオン・マジェンタ',   accent: '#ec4899', accent2: '#f472b6', glow: 'rgba(236, 72, 153, 0.55)' },
        { key: 'violet',  name: 'ギャラクシー・ドーム', accent: '#8b5cf6', accent2: '#c084fc', glow: 'rgba(139, 92, 246, 0.55)' }
    ];

    // Pure 32-bit deterministic hash & PRNG (mulberry32)
    function hash32(a, b) {
        let h = (a ^ 0x811c9dc5) >>> 0;
        h = Math.imul(h ^ (b >>> 0), 0x01000193) >>> 0;
        h ^= h >>> 16;
        h = Math.imul(h, 0x85ebca6b) >>> 0;
        h ^= h >>> 13;
        h = Math.imul(h, 0xc2b2ae35) >>> 0;
        h ^= h >>> 16;
        return h >>> 0;
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randInt(rng, min, max) {
        return min + Math.floor(rng() * (max - min + 1));
    }

    function pick(rng, arr) {
        return arr[Math.floor(rng() * arr.length)];
    }

    function generateNpcName(rng, isOilKing) {
        if (isOilKing) {
            return pick(rng, OIL_KING_NAMES);
        }
        const roll = rng();
        if (roll < 0.35) {
            return pick(rng, NPC_SINGLES);
        }
        if (roll < 0.85) {
            return pick(rng, NPC_PREFIXES) + pick(rng, NPC_CORES);
        }
        const num = randInt(rng, 2, 999);
        return pick(rng, NPC_CORES) + num + '号';
    }

    // Deterministic specification of an hour's exact event counts & amounts.
    // Both O(1) prefix sums and detailed hour event lists derive from this exact spec,
    // guaranteeing 0-yen discontinuity across hour and year boundaries.
    function getHourSpec(hMod) {
        const rng = mulberry32(hash32(hMod, 0x51a7e001));

        const c500 = randInt(rng, 36, 56);
        const c1000 = randInt(rng, 42, 66);
        const c2000 = randInt(rng, 18, 30);
        const c3000 = randInt(rng, 16, 26);
        const c5000 = randInt(rng, 8, 16);
        const c10000 = randInt(rng, 3, 7);
        const c30000 = randInt(rng, 0, 2);
        const c50000 = rng() < 0.55 ? 1 : 0;

        // Rare Oil King events (¥100,000 - ¥300,000)
        const oilRoll = rng();
        const oilCount = oilRoll < 0.18 ? 0 : (oilRoll < 0.78 ? 1 : 2);
        const oilAmounts = [];
        for (let i = 0; i < oilCount; i++) {
            oilAmounts.push(pick(rng, OIL_KING_AMOUNTS));
        }

        // Buzz rush bursts (1-2 bursts per hour, 7-10 rapid events each)
        const buzzCount = rng() < 0.65 ? 1 : 2;
        const buzzBursts = [];
        for (let b = 0; b < buzzCount; b++) {
            const burstLen = randInt(rng, 7, 10);
            const amounts = [];
            for (let j = 0; j < burstLen; j++) {
                amounts.push(pick(rng, BUZZ_AMOUNTS));
            }
            buzzBursts.push(amounts);
        }

        let totalCount = c500 + c1000 + c2000 + c3000 + c5000 + c10000 + c30000 + c50000 + oilAmounts.length;
        let totalAmount =
            c500 * 500 +
            c1000 * 1000 +
            c2000 * 2000 +
            c3000 * 3000 +
            c5000 * 5000 +
            c10000 * 10000 +
            c30000 * 30000 +
            c50000 * 50000;

        for (let i = 0; i < oilAmounts.length; i++) {
            totalAmount += oilAmounts[i];
        }
        for (let b = 0; b < buzzBursts.length; b++) {
            const arr = buzzBursts[b];
            totalCount += arr.length;
            for (let j = 0; j < arr.length; j++) {
                totalAmount += arr[j];
            }
        }

        return {
            counts: [
                [500, c500],
                [1000, c1000],
                [2000, c2000],
                [3000, c3000],
                [5000, c5000],
                [10000, c10000],
                [30000, c30000],
                [50000, c50000]
            ],
            oilAmounts: oilAmounts,
            buzzBursts: buzzBursts,
            totalCount: totalCount,
            totalAmount: totalAmount
        };
    }

    // Lazy-initialized prefix tables for O(1) lookup at any future year
    let prefixAmount = null;
    let prefixCount = null;
    let cycleTotalAmount = 0;
    let cycleTotalCount = 0;

    function ensurePrefixTables() {
        if (prefixAmount !== null) return;
        prefixAmount = new Float64Array(CYCLE_HOURS + 1);
        prefixCount = new Float64Array(CYCLE_HOURS + 1);
        let accAmt = 0;
        let accCnt = 0;
        for (let h = 0; h < CYCLE_HOURS; h++) {
            prefixAmount[h] = accAmt;
            prefixCount[h] = accCnt;
            const spec = getHourSpec(h);
            accAmt += spec.totalAmount;
            accCnt += spec.totalCount;
        }
        prefixAmount[CYCLE_HOURS] = accAmt;
        prefixCount[CYCLE_HOURS] = accCnt;
        cycleTotalAmount = accAmt;
        cycleTotalCount = accCnt;
    }

    // Small cache of materialized hour event arrays
    const hourEventsCache = new Map();
    const MAX_HOUR_CACHE = 6;

    function getHourEvents(hourIndex) {
        if (hourIndex < 0) return [];
        if (hourEventsCache.has(hourIndex)) {
            return hourEventsCache.get(hourIndex);
        }

        const hMod = hourIndex % CYCLE_HOURS;
        const spec = getHourSpec(hMod);
        // Mix actual hourIndex so names & exact timestamps stay fresh across years
        const rng = mulberry32(hash32(hourIndex, 0x7f4a7c15));
        const hourStartMs = EPOCH_MS + hourIndex * HOUR_MS;
        const events = [];
        let seq = 0;

        // Regular denomination events spread smoothly across the hour
        const regularAmounts = [];
        for (let i = 0; i < spec.counts.length; i++) {
            const amt = spec.counts[i][0];
            const cnt = spec.counts[i][1];
            for (let k = 0; k < cnt; k++) {
                regularAmounts.push(amt);
            }
        }

        // Fisher-Yates shuffle amounts for natural pacing
        for (let i = regularAmounts.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = regularAmounts[i];
            regularAmounts[i] = regularAmounts[j];
            regularAmounts[j] = tmp;
        }

        // Stratified timestamps so events happen roughly every ~15-25 seconds without huge dead gaps
        const nReg = regularAmounts.length;
        const stride = HOUR_MS / Math.max(1, nReg);
        for (let i = 0; i < nReg; i++) {
            const jitter = rng() * stride * 0.92;
            const offset = Math.min(HOUR_MS - 1, Math.floor(i * stride + jitter));
            const amount = regularAmounts[i];
            events.push({
                id: 'npc-' + hourIndex + '-' + (seq++),
                ts: hourStartMs + offset,
                name: generateNpcName(rng, false),
                amount: amount,
                type: amount >= 30000 ? 'high' : 'normal'
            });
        }

        // Oil King events
        for (let i = 0; i < spec.oilAmounts.length; i++) {
            const offset = randInt(rng, 90000, HOUR_MS - 60000);
            events.push({
                id: 'oil-' + hourIndex + '-' + (seq++),
                ts: hourStartMs + offset,
                name: generateNpcName(rng, true),
                amount: spec.oilAmounts[i],
                type: 'oil_king'
            });
        }

        // Buzz rush bursts (tight 16-second flurries)
        for (let b = 0; b < spec.buzzBursts.length; b++) {
            const burst = spec.buzzBursts[b];
            const windowStart = Math.floor((HOUR_MS / (spec.buzzBursts.length + 1)) * (b + 1)) + randInt(rng, -300000, 300000);
            const clampedStart = Math.max(45000, Math.min(HOUR_MS - 30000, windowStart));
            for (let j = 0; j < burst.length; j++) {
                const offset = Math.min(HOUR_MS - 1, clampedStart + j * 1800 + randInt(rng, 0, 1200));
                events.push({
                    id: 'buzz-' + hourIndex + '-' + b + '-' + (seq++),
                    ts: hourStartMs + offset,
                    name: generateNpcName(rng, false),
                    amount: burst[j],
                    type: j === 0 ? 'buzz_start' : 'buzz'
                });
            }
        }

        events.sort(function (a, b) {
            if (a.ts !== b.ts) return a.ts - b.ts;
            return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
        });

        if (hourEventsCache.size >= MAX_HOUR_CACHE) {
            const firstKey = hourEventsCache.keys().next().value;
            hourEventsCache.delete(firstKey);
        }
        hourEventsCache.set(hourIndex, events);
        return events;
    }

    // Deterministic pre-epoch seed supporters so recent list is populated right at t = EPOCH_MS
    const INITIAL_RECENT_SUPPORTERS = (function () {
        const rng = mulberry32(hash32(0, 0x12345678));
        const amounts = [1000, 3000, 500, 5000, 1000, 2000, 10000, 500, 3000, 1000, 500, 2000];
        const list = [];
        for (let i = 0; i < amounts.length; i++) {
            list.push({
                id: 'seed-' + i,
                ts: EPOCH_MS - (amounts.length - i) * 35000,
                name: generateNpcName(rng, false),
                amount: amounts[i],
                type: 'normal'
            });
        }
        return list; // chronological ascending
    })();

    // Binary search: count of events in sorted array with e.ts <= targetMs
    function upperBoundTs(events, targetMs) {
        let lo = 0;
        let hi = events.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (events[mid].ts <= targetMs) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    }

    /**
     * Compute exact deterministic simulation state at timestampMs.
     * Guaranteed O(1) even 1 year or 100 years after EPOCH_MS.
     */
    function getSimulationState(timestampMs, recentLimit) {
        ensurePrefixTables();
        const limit = typeof recentLimit === 'number' && recentLimit > 0 ? recentLimit : 15;
        const ts = typeof timestampMs === 'number' && Number.isFinite(timestampMs) ? Math.floor(timestampMs) : EPOCH_MS;

        if (ts < EPOCH_MS) {
            return {
                timestampMs: ts,
                totalAmount: INITIAL_AMOUNT,
                supporterCount: INITIAL_SUPPORTERS,
                recentSupporters: INITIAL_RECENT_SUPPORTERS.slice(-limit).reverse(),
                isBuzzActive: false
            };
        }

        const elapsedMs = ts - EPOCH_MS;
        const hourIndex = Math.floor(elapsedMs / HOUR_MS);
        const fullCycles = Math.floor(hourIndex / CYCLE_HOURS);
        const remHours = hourIndex % CYCLE_HOURS;

        let totalAmount = INITIAL_AMOUNT + fullCycles * cycleTotalAmount + prefixAmount[remHours];
        let supporterCount = INITIAL_SUPPORTERS + fullCycles * cycleTotalCount + prefixCount[remHours];

        const curEvents = getHourEvents(hourIndex);
        const cutoff = upperBoundTs(curEvents, ts);
        for (let i = 0; i < cutoff; i++) {
            totalAmount += curEvents[i].amount;
        }
        supporterCount += cutoff;

        // Gather latest `limit` events (newest first)
        const recent = [];
        for (let i = cutoff - 1; i >= 0 && recent.length < limit; i--) {
            recent.push(curEvents[i]);
        }
        if (recent.length < limit && hourIndex > 0) {
            const prevEvents = getHourEvents(hourIndex - 1);
            for (let i = prevEvents.length - 1; i >= 0 && recent.length < limit; i--) {
                recent.push(prevEvents[i]);
            }
        }
        if (recent.length < limit) {
            for (let i = INITIAL_RECENT_SUPPORTERS.length - 1; i >= 0 && recent.length < limit; i--) {
                recent.push(INITIAL_RECENT_SUPPORTERS[i]);
            }
        }

        // Check if a buzz event fired within the last 18 seconds
        let isBuzzActive = false;
        for (let i = 0; i < recent.length; i++) {
            if (ts - recent[i].ts > 18000) break;
            if (recent[i].type === 'buzz_start' || recent[i].type === 'buzz') {
                isBuzzActive = true;
                break;
            }
        }

        return {
            timestampMs: ts,
            totalAmount: totalAmount,
            supporterCount: supporterCount,
            recentSupporters: recent,
            isBuzzActive: isBuzzActive
        };
    }

    /**
     * Get deterministic NPC events strictly in (fromMs, toMs].
     * Caps huge gaps (e.g. tab sleep) safely to avoid UI flood.
     */
    function getEventsBetween(fromMs, toMs, maxEvents) {
        const cap = typeof maxEvents === 'number' && maxEvents > 0 ? maxEvents : 20;
        const start = Math.max(EPOCH_MS - 1, Math.floor(fromMs));
        const end = Math.floor(toMs);
        if (end <= start || end < EPOCH_MS) {
            return { events: [], skippedCount: 0 };
        }

        const startHour = Math.max(0, Math.floor(Math.max(0, start - EPOCH_MS) / HOUR_MS));
        const endHour = Math.floor((end - EPOCH_MS) / HOUR_MS);

        // If user was away for > 2 hours, just return latest events from endHour
        if (endHour - startHour > 2) {
            const cur = getHourEvents(endHour);
            const cut = upperBoundTs(cur, end);
            const slice = cur.slice(Math.max(0, cut - cap), cut);
            const prevState = getSimulationState(start, 1);
            const nextState = getSimulationState(end, 1);
            const totalDiff = Math.max(0, nextState.supporterCount - prevState.supporterCount);
            return {
                events: slice,
                skippedCount: Math.max(0, totalDiff - slice.length)
            };
        }

        const collected = [];
        for (let h = startHour; h <= endHour; h++) {
            const evs = getHourEvents(h);
            const lo = upperBoundTs(evs, start);
            const hi = upperBoundTs(evs, end);
            for (let i = lo; i < hi; i++) {
                collected.push(evs[i]);
            }
        }

        if (collected.length > cap) {
            return {
                events: collected.slice(collected.length - cap),
                skippedCount: collected.length - cap
            };
        }
        return { events: collected, skippedCount: 0 };
    }

    /**
     * Infinite stage progression:
     * Stage 1: 500,000 (50万)
     * Stage 2: 1,000,000 (100万)
     * Stage 3: 3,000,000 (300万)
     * Stage 4: 10,000,000 (1,000万)
     * Stage 5: 30,000,000 (3,000万)
     * Stage 6: 100,000,000 (1億)
     * Stage 7: 300,000,000 (3億) ... infinite
     */
    function getGoalForStage(stage) {
        if (stage <= 1) return 500000;
        const k = Math.floor((stage - 2) / 2);
        const mult = (stage % 2 === 1) ? 3 : 1;
        return mult * Math.pow(10, 6 + k);
    }

    function getStageInfo(totalAmount) {
        const amt = Math.max(0, Math.floor(Number(totalAmount) || 0));
        let stage = 1;
        let prevGoal = 0;
        let goal = getGoalForStage(1);

        while (amt >= goal && stage < 30) {
            prevGoal = goal;
            stage++;
            goal = getGoalForStage(stage);
        }

        const span = Math.max(1, goal - prevGoal);
        const stageProgress = Math.min(100, Math.max(0, ((amt - prevGoal) / span) * 100));
        const overallPercent = Math.min(100, Math.max(0, (amt / goal) * 100));
        const hitCount = Math.min(100, Math.floor(stageProgress));
        const remaining = Math.max(0, goal - amt);
        const theme = STAGE_THEMES[(stage - 1) % STAGE_THEMES.length];

        return {
            stage: stage,
            prevGoal: prevGoal,
            goal: goal,
            remaining: remaining,
            stageProgress: stageProgress,
            overallPercent: overallPercent,
            hitCount: hitCount,
            theme: theme
        };
    }

    /**
     * Deterministic shuffled order of panels 1..100 for a given stage.
     */
    function getStagePanelOrder(stage) {
        const rng = mulberry32(hash32(stage, 0x2468ace0));
        const arr = [];
        for (let i = 1; i <= 100; i++) arr.push(i);
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    function formatYen(num) {
        const n = Math.floor(Number(num) || 0);
        return '¥' + n.toLocaleString('ja-JP');
    }

    function formatJapaneseShortYen(num) {
        const n = Math.floor(Number(num) || 0);
        if (n >= 100000000) {
            const oku = n / 100000000;
            return (Number.isInteger(oku) ? oku : oku.toFixed(1)) + '億円';
        }
        if (n >= 10000) {
            const man = n / 10000;
            return (Number.isInteger(man) ? man : man.toFixed(1)) + '万円';
        }
        return n.toLocaleString('ja-JP') + '円';
    }

    return {
        EPOCH_ISO: EPOCH_ISO,
        EPOCH_MS: EPOCH_MS,
        INITIAL_AMOUNT: INITIAL_AMOUNT,
        INITIAL_SUPPORTERS: INITIAL_SUPPORTERS,
        STAGE_THEMES: STAGE_THEMES,
        NPC_PREFIXES: NPC_PREFIXES,
        NPC_CORES: NPC_CORES,
        NPC_SINGLES: NPC_SINGLES,
        OIL_KING_NAMES: OIL_KING_NAMES,
        hash32: hash32,
        mulberry32: mulberry32,
        getHourSpec: getHourSpec,
        getHourEvents: getHourEvents,
        getSimulationState: getSimulationState,
        getEventsBetween: getEventsBetween,
        getGoalForStage: getGoalForStage,
        getStageInfo: getStageInfo,
        getStagePanelOrder: getStagePanelOrder,
        formatYen: formatYen,
        formatJapaneseShortYen: formatJapaneseShortYen
    };
}));
