'use strict';

const assert = require('assert');
const Sim = require('../js/sim.js');
const Store = require('../js/storage.js');

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log('PASS:', name);
}

test('Initial state at and before epoch', () => {
    const before = Sim.getSimulationState(Sim.EPOCH_MS - 60000);
    assert.strictEqual(before.totalAmount, Sim.INITIAL_AMOUNT);
    assert.strictEqual(before.supporterCount, Sim.INITIAL_SUPPORTERS);
    assert.ok(before.recentSupporters.length > 0);

    const atEpoch = Sim.getSimulationState(Sim.EPOCH_MS);
    assert.ok(atEpoch.totalAmount >= Sim.INITIAL_AMOUNT);
    assert.ok(atEpoch.supporterCount >= Sim.INITIAL_SUPPORTERS);
});

test('Determinism: same timestamp yields identical totals and recent supporters', () => {
    const samples = [
        Sim.EPOCH_MS + 123456,
        Sim.EPOCH_MS + 3600 * 1000 * 5 + 987654,
        Sim.EPOCH_MS + 86400 * 1000 * 42 + 54321,
        Sim.EPOCH_MS + 86400 * 1000 * 400 + 77777
    ];
    for (const ts of samples) {
        const a = Sim.getSimulationState(ts, 15);
        const b = Sim.getSimulationState(ts, 15);
        assert.strictEqual(a.totalAmount, b.totalAmount);
        assert.strictEqual(a.supporterCount, b.supporterCount);
        assert.deepStrictEqual(a.recentSupporters, b.recentSupporters);
    }
});

test('Strict monotonicity across seconds, minutes, hour boundaries, day boundaries, and year cycle boundary', () => {
    const HOUR = 3600 * 1000;
    const DAY = 24 * HOUR;
    const YEAR = 365 * DAY;

    const checkpoints = [];
    // Fine 10-second steps across the first 10 minutes
    for (let s = 0; s <= 600; s += 10) {
        checkpoints.push(Sim.EPOCH_MS + s * 1000);
    }
    // Exact hour boundary transitions (H=0->1, H=1->2, H=23->24)
    for (const h of [1, 2, 24, 100]) {
        checkpoints.push(Sim.EPOCH_MS + h * HOUR - 2);
        checkpoints.push(Sim.EPOCH_MS + h * HOUR - 1);
        checkpoints.push(Sim.EPOCH_MS + h * HOUR);
        checkpoints.push(Sim.EPOCH_MS + h * HOUR + 1);
    }
    // Exact 1-year cycle boundary (8760h) and 2-year boundary
    for (const y of [1, 2, 5]) {
        checkpoints.push(Sim.EPOCH_MS + y * YEAR - 2);
        checkpoints.push(Sim.EPOCH_MS + y * YEAR - 1);
        checkpoints.push(Sim.EPOCH_MS + y * YEAR);
        checkpoints.push(Sim.EPOCH_MS + y * YEAR + 1);
        checkpoints.push(Sim.EPOCH_MS + y * YEAR + 60000);
    }

    checkpoints.sort((a, b) => a - b);

    let prev = Sim.getSimulationState(checkpoints[0]);
    for (let i = 1; i < checkpoints.length; i++) {
        const cur = Sim.getSimulationState(checkpoints[i]);
        assert.ok(
            cur.totalAmount >= prev.totalAmount,
            `Amount decreased at index ${i}: ${cur.totalAmount} < ${prev.totalAmount}`
        );
        assert.ok(
            cur.supporterCount >= prev.supporterCount,
            `Count decreased at index ${i}: ${cur.supporterCount} < ${prev.supporterCount}`
        );
        prev = cur;
    }

    // Confirm substantial growth over 1 year
    const year1 = Sim.getSimulationState(Sim.EPOCH_MS + YEAR);
    assert.ok(year1.totalAmount > Sim.INITIAL_AMOUNT + 100000000, 'Expected substantial growth over 1 year');
    assert.ok(year1.supporterCount > Sim.INITIAL_SUPPORTERS + 100000, 'Expected substantial supporters over 1 year');
});

test('Performance: computing +1 year and +10 years is instant (< 50ms)', () => {
    const YEAR = 365 * 24 * 3600 * 1000;
    // Warm up lazy prefix table once
    Sim.getSimulationState(Sim.EPOCH_MS + 1000);

    const t0 = Date.now();
    for (let i = 1; i <= 10; i++) {
        const s = Sim.getSimulationState(Sim.EPOCH_MS + i * YEAR + 123456);
        assert.ok(Number.isSafeInteger(s.totalAmount));
    }
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 50, `Expected < 50ms for 10 far-future lookups, got ${elapsed}ms`);
});

test('Event distribution includes normal, mid-tier, buzz rush, and rare Oil King events', () => {
    let normal = 0;
    let mid = 0;
    let oilKing = 0;
    let buzz = 0;

    for (let h = 0; h < 12; h++) {
        const evs = Sim.getHourEvents(h);
        for (const ev of evs) {
            if (ev.type === 'oil_king') {
                oilKing++;
                assert.ok(ev.amount >= 100000);
            } else if (ev.type === 'buzz_start' || ev.type === 'buzz') {
                buzz++;
            } else if (ev.amount >= 10000) {
                mid++;
            } else {
                normal++;
                assert.ok(ev.amount >= 500 && ev.amount <= 5000);
            }
        }
    }

    assert.ok(normal > mid * 5, 'Majority of events should be 500-5000 yen');
    assert.ok(mid > 0, 'Should include mid-tier 10000-50000 yen events');
    assert.ok(oilKing > 0 && oilKing < normal * 0.05, 'Oil king should exist and be rare');
    assert.ok(buzz > 0, 'Buzz rush events should occur');
});

test('getEventsBetween matches state diff across hour boundary', () => {
    const HOUR = 3600 * 1000;
    const fromMs = Sim.EPOCH_MS + HOUR - 45000;
    const toMs = Sim.EPOCH_MS + HOUR + 45000;
    const s1 = Sim.getSimulationState(fromMs);
    const s2 = Sim.getSimulationState(toMs);
    const between = Sim.getEventsBetween(fromMs, toMs, 500);
    const sumAmt = between.events.reduce((acc, e) => acc + e.amount, 0);

    assert.strictEqual(between.skippedCount, 0);
    assert.strictEqual(between.events.length, s2.supporterCount - s1.supporterCount);
    assert.strictEqual(sumAmt, s2.totalAmount - s1.totalAmount);
});

test('Infinite stage progression and deterministic 100-panel permutation', () => {
    assert.strictEqual(Sim.getGoalForStage(1), 500000);
    assert.strictEqual(Sim.getGoalForStage(2), 1000000);
    assert.strictEqual(Sim.getGoalForStage(3), 3000000);
    assert.strictEqual(Sim.getGoalForStage(4), 10000000);
    assert.strictEqual(Sim.getGoalForStage(5), 30000000);
    assert.strictEqual(Sim.getGoalForStage(6), 100000000);
    assert.strictEqual(Sim.getGoalForStage(7), 300000000);

    const st1 = Sim.getStageInfo(250000);
    assert.strictEqual(st1.stage, 1);
    assert.strictEqual(st1.hitCount, 50);

    const st2 = Sim.getStageInfo(500000);
    assert.strictEqual(st2.stage, 2);
    assert.strictEqual(st2.hitCount, 0);

    const st6 = Sim.getStageInfo(100000000);
    assert.strictEqual(st6.stage, 7);
    assert.strictEqual(st6.goal, 300000000);

    const order1 = Sim.getStagePanelOrder(1);
    const order1b = Sim.getStagePanelOrder(1);
    assert.strictEqual(order1.length, 100);
    assert.deepStrictEqual(order1, order1b);
    assert.strictEqual(new Set(order1).size, 100);
    assert.strictEqual(Math.min(...order1), 1);
    assert.strictEqual(Math.max(...order1), 100);
});

test('Storage resilience against corrupted JSON and throwing storage', () => {
    const brokenJsonStore = {
        getItem: () => '{not valid json!!!',
        setItem: () => {}
    };
    const loaded1 = Store.loadState(brokenJsonStore);
    assert.strictEqual(loaded1.userTotal, 0);
    assert.deepStrictEqual(loaded1.userSupports, []);

    const hostileValuesStore = {
        getItem: () => JSON.stringify({
            userTotal: -999,
            throwCount: 'NaN',
            maxCombo: Infinity,
            userName: 'テスト\n太郎<script>alert(1)</script>長い名前テストテスト',
            userSupports: [null, { amount: -50 }, { name: '正常', amount: 3000, ts: 1000 }]
        }),
        setItem: () => {}
    };
    const loaded2 = Store.loadState(hostileValuesStore);
    assert.strictEqual(loaded2.userTotal, 0);
    assert.strictEqual(loaded2.throwCount, 0);
    assert.strictEqual(loaded2.maxCombo, 0);
    assert.ok(loaded2.userName.length <= 24);
    assert.strictEqual(loaded2.userSupports.length, 1);
    assert.strictEqual(loaded2.userSupports[0].amount, 3000);

    const throwingStore = {
        getItem: () => { throw new Error('SecurityError'); },
        setItem: () => { throw new Error('QuotaExceededError'); }
    };
    const loaded3 = Store.loadState(throwingStore);
    assert.strictEqual(loaded3.userTotal, 0);
    const saved = Store.recordPlanSupport({ name: '太郎', baseAmount: 3000, multiplier: 5 }, throwingStore);
    assert.strictEqual(saved.entry.amount, 15000);
});

test('Storage MY HIT panel tracking sanitizes values and resets on stage change', () => {
    let mem = {};
    const memStore = {
        getItem: (k) => (k in mem ? mem[k] : null),
        setItem: (k, v) => { mem[k] = String(v); },
        removeItem: (k) => { delete mem[k]; }
    };

    const s1 = Store.recordPlanSupport({
        name: '太郎',
        baseAmount: 5000,
        multiplier: 2,
        hitInfo: { stage: 1, panels: [12, 99, 12, 0, 105, -3] }
    }, memStore);
    assert.strictEqual(s1.state.myHitStage, 1);
    assert.deepStrictEqual(s1.state.myHitPanels, [12, 99]);

    const s2 = Store.applyMyHitPanels(s1.state, 1, [45, 99]);
    assert.strictEqual(s2.myHitStage, 1);
    assert.deepStrictEqual(s2.myHitPanels, [12, 99, 45]);

    // Stage change resets previous stage MY HIT panels
    const s3 = Store.applyMyHitPanels(s2, 2, [7]);
    assert.strictEqual(s3.myHitStage, 2);
    assert.deepStrictEqual(s3.myHitPanels, [7]);
});

console.log(`\nAll ${passed} tests passed!`);
