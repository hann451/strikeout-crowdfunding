(function (root) {
    'use strict';

    const Sim = root.StrikeoutSim;
    const Store = root.StrikeoutStorage;
    const Sound = root.StrikeoutSound;
    const Confetti = root.StrikeoutConfetti;
    const Receipt = root.StrikeoutReceipt;

    const SITE_URL = 'https://hann451.github.io/strikeout-crowdfunding/';
    const VALID_PLANS = [1000, 3000, 10000, 50000];
    const FEVER_DURATION_MS = 15000;
    const COMBO_TIMEOUT_MS = 2400;

    function prefersReducedMotion() {
        try {
            return Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_e) {
            return false;
        }
    }

    function isCalmMode(userState) {
        return prefersReducedMotion() || Boolean(userState && userState.seriousMode);
    }

    function vibrateIfAllowed(pattern, userState) {
        if (isCalmMode(userState)) return;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch (_e) {
            // Ignore on unsupported or restricted browsers
        }
    }

    function computeNewlyHitPanels(beforeTotal, afterTotal) {
        const beforeInfo = Sim.getStageInfo(beforeTotal);
        const afterInfo = Sim.getStageInfo(afterTotal);
        const order = Sim.getStagePanelOrder(afterInfo.stage);
        const startIdx = (afterInfo.stage === beforeInfo.stage) ? beforeInfo.hitCount : 0;
        const panels = [];
        for (let i = startIdx; i < afterInfo.hitCount; i++) {
            panels.push(order[i]);
        }
        return {
            stage: afterInfo.stage,
            panels: panels
        };
    }

    function getComboMultiplier(combo) {
        if (combo >= 100) return 10;
        if (combo >= 50) return 5;
        if (combo >= 25) return 3;
        if (combo >= 10) return 2;
        return 1;
    }

    function rollSlotMultiplier() {
        const r = Math.random();
        if (r < 0.28) return { mult: 1, label: 'x1 ストレート！', tier: 'normal' };
        if (r < 0.58) return { mult: 2, label: 'x2 ツーベース！', tier: 'good' };
        if (r < 0.78) return { mult: 3, label: 'x3 スリーベース！！', tier: 'great' };
        if (r < 0.90) return { mult: 5, label: 'x5 満塁ホームラン！！', tier: 'super' };
        if (r < 0.97) return { mult: 10, label: 'x10 超次元剛速球！！！', tier: 'mega' };
        return { mult: 50, label: '👑 x50 石油王モード発動！！！！', tier: 'oil_king' };
    }

    function showToast(message, variant) {
        const container = document.getElementById('toasts');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = 'toast' + (variant ? ' toast-' + variant : '');
        toast.setAttribute('role', 'status');
        toast.textContent = message;
        container.appendChild(toast);

        // Keep at most 4 stacked toasts
        while (container.children.length > 4) {
            container.removeChild(container.firstChild);
        }

        setTimeout(function () {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 4200);
    }

    function buildShareUrl(totalAmount, stageInfo, userRank) {
        const pct = Math.floor(stageInfo.stageProgress);
        const text =
            '⚾ 100面ストラックアウトを作りたい！（ネタ疑似クラファン）\n' +
            '現在 STAGE ' + stageInfo.stage + ' / 総額 ' + Sim.formatYen(totalAmount) +
            '（ステージ達成率 ' + pct + '%）突破中！\n' +
            '自分の称号：' + userRank.current.icon + ' ' + userRank.current.title + '\n' +
            '※実際のお金は一切動かないシミュレーションネタサイトです #100面ストラックアウト';
        return 'https://x.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(SITE_URL);
    }

    // Commentary generator (NicoNico-style energy)
    function formatNpcCommentary(ev, totalAmount, stageInfo, calm) {
        const amtStr = Sim.formatYen(ev.amount);
        if (calm) {
            return ev.name + 'さんが ' + amtStr + ' を支援しました（仮想シミュレーション）。';
        }

        if (ev.type === 'oil_king') {
            const templates = [
                '👑 石油王ｷﾀ━━━━(ﾟ∀ﾟ)━━━━!! ' + ev.name + 'が ' + amtStr + ' ドーンｗｗｗ',
                '👑 ちょｗｗ ' + ev.name + 'から ' + amtStr + ' 振り込まれた（仮想）！！球場の屋根吹っ飛ぶｗ',
                '👑 ' + ev.name + '「100面全部オレに任せろ」 ' + amtStr + ' は草超えて油田ｗｗｗ'
            ];
            return templates[Math.floor(Math.random() * templates.length)];
        }

        if (ev.type === 'buzz_start') {
            return '🚀 SNSでバズ発生！！トレンド入りで支援ラッシュｷﾀ━━(ﾟ∀ﾟ)━━!! (' + ev.name + ' ' + amtStr + ')';
        }

        if (ev.type === 'buzz') {
            const buzzTmpl = [
                '🚀 バズ勢 ' + ev.name + ' 参戦！ ' + amtStr + ' ナイスピッチｗ',
                '🚀 通知が止まらんｗｗ ' + ev.name + ' が ' + amtStr + ' 投下！',
                '🚀 トレンドから来た ' + ev.name + ' ' + amtStr + ' ありがてえｗｗ'
            ];
            return buzzTmpl[Math.floor(Math.random() * buzzTmpl.length)];
        }

        if (ev.amount >= 30000) {
            const highTmpl = [
                '🔥 ガチ勢あらわるｗ ' + ev.name + ' が ' + amtStr + ' の剛速球！！',
                '🔥 ' + ev.name + ' ' + amtStr + ' は熱すぎｗｗ 88888888',
                '🔥 放送席「' + ev.name + 'の豪腕 ' + amtStr + ' が炸裂しました！」'
            ];
            return highTmpl[Math.floor(Math.random() * highTmpl.length)];
        }

        const normalTmpl = [
            ev.name + ' ナイスピッチｗ ' + amtStr + ' 入りました！',
            'ここすき → ' + ev.name + ' が ' + amtStr + ' 投げてて草',
            ev.name + '「肩あったまってきた」 ' + amtStr + ' 支援乙！',
            'じわじわ的が抜けていくの気持ちよすぎｗ (' + ev.name + ' ' + amtStr + ')',
            '総額 ' + Sim.formatYen(totalAmount) + ' 突破ｗ 残り ' + Sim.formatYen(stageInfo.remaining) + '！',
            'ピッチャー ' + ev.name + '、見事な ' + amtStr + ' ストレート！',
            '88888888 ' + ev.name + ' ' + amtStr + ' たすかる！',
            '100面完成まで止まらねえぞ！ ' + ev.name + ' ' + amtStr + ' 投球！'
        ];
        return normalTmpl[Math.floor(Math.random() * normalTmpl.length)];
    }

    function initSoundButton() {
        const btn = document.getElementById('sound-toggle');
        if (!btn || !Sound) return;

        function render() {
            const on = Sound.isEnabled();
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            btn.classList.toggle('is-active', on);
            btn.textContent = on ? '🔊 効果音: ON' : '🔇 効果音: OFF';
        }
        render();

        btn.addEventListener('click', function () {
            Sound.toggle();
            render();
        });
    }

    /* =========================================================================
       INDEX PAGE CONTROLLER
       ========================================================================= */
    function initIndexPage() {
        let userState = Store.loadState();
        let lastTickMs = Date.now();
        let simState = Sim.getSimulationState(lastTickMs, 15);
        let displayedAmount = simState.totalAmount + userState.userTotal;
        let targetDisplayAmount = displayedAmount;
        let countUpRaf = null;

        let currentStage = 0;
        let stagePanelOrder = [];
        let punchedSet = new Set();
        let myHitSet = new Set();
        let wasHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

        let combo = 0;
        let comboTimer = null;
        let feverCharge = 0;
        let feverEndMs = 0;
        let feverInterval = null;
        let feverConfettiInterval = null;
        let saveThrottleTimer = null;
        let throwPressTimer = null;
        let miniSlotBusy = false;

        // Track previously unlocked achievement IDs to toast new unlocks
        const unlockedIds = new Set(
            Store.getAchievementsStatus(userState)
                .filter(function (a) { return a.unlocked; })
                .map(function (a) { return a.id; })
        );

        // DOM references
        const elStageBadge = document.getElementById('stage-badge');
        const elStageTheme = document.getElementById('stage-theme-name');
        const elCurrentAmount = document.getElementById('current-amount');
        const elTargetAmount = document.getElementById('target-amount');
        const elRemainingAmount = document.getElementById('remaining-amount');
        const elSupporterCount = document.getElementById('supporter-count');
        const elProgressBar = document.getElementById('progress-bar');
        const elStagePercent = document.getElementById('stage-percent');
        const elStrikeoutPercent = document.getElementById('strikeout-percent');
        const elStrikeoutCount = document.getElementById('strikeout-hit-count');
        const elStrikeoutGrid = document.getElementById('strikeout-grid');
        const elMiniGrids = [
            document.getElementById('mini-strikeout-grid'),
            document.getElementById('mini-strikeout-grid-desktop')
        ].filter(Boolean);
        const elMiniHitCounts = document.querySelectorAll('[data-mini-hit-count]');
        let mainPanelCells = [];
        let miniPanelGridCells = [];
        const elCommentaryBox = document.getElementById('commentary-box');
        const elSupportersList = document.getElementById('supporters-list');
        const elBuzzBanner = document.getElementById('buzz-banner');
        const elFeverBanner = document.getElementById('fever-banner');
        const elStageClearBanner = document.getElementById('stage-clear-banner');
        const elShareBtn = document.getElementById('x-share-btn');

        // Throw / Combo / Fever UI
        const elThrowBtn = document.getElementById('throw-btn');
        const elThrowSub = document.getElementById('throw-btn-sub');
        const elComboValue = document.getElementById('combo-value');
        const elComboMult = document.getElementById('combo-mult');
        const elFeverBar = document.getElementById('fever-bar');
        const elFeverText = document.getElementById('fever-text');

        // Mini Slot UI
        const elMiniSlotBtn = document.getElementById('mini-slot-btn');
        const elMiniReels = [
            document.getElementById('mini-reel-1'),
            document.getElementById('mini-reel-2'),
            document.getElementById('mini-reel-3')
        ];
        const elMiniSlotMsg = document.getElementById('mini-slot-msg');

        // Achievements / Stats UI
        const elUserRankIcon = document.getElementById('user-rank-icon');
        const elUserRankTitle = document.getElementById('user-rank-title');
        const elUserRankNext = document.getElementById('user-rank-next');
        const elStatUserTotal = document.getElementById('stat-user-total');
        const elStatThrows = document.getElementById('stat-throws');
        const elStatMaxCombo = document.getElementById('stat-max-combo');
        const elStatFevers = document.getElementById('stat-fevers');
        const elAchievementsGrid = document.getElementById('achievements-grid');

        // Calm mode & reset
        const elCalmToggle = document.getElementById('calm-mode-toggle');
        const elResetBtn = document.getElementById('reset-stats-btn');

        function scheduleSave() {
            if (saveThrottleTimer) return;
            saveThrottleTimer = setTimeout(function () {
                saveThrottleTimer = null;
                userState = Store.saveState(userState);
            }, 150);
        }

        root.addEventListener('beforeunload', function () {
            if (saveThrottleTimer) {
                clearTimeout(saveThrottleTimer);
                saveThrottleTimer = null;
            }
            Store.saveState(userState);
        });

        function addCommentary(text, badgeType) {
            if (!elCommentaryBox) return;
            const row = document.createElement('div');
            row.className = 'comment-row' + (badgeType ? ' comment-' + badgeType : '');

            const timeSpan = document.createElement('span');
            timeSpan.className = 'comment-time';
            const now = new Date();
            timeSpan.textContent = now.toLocaleTimeString('ja-JP', { hour12: false });

            const textSpan = document.createElement('span');
            textSpan.className = 'comment-text';
            textSpan.textContent = text;

            row.appendChild(timeSpan);
            row.appendChild(textSpan);
            elCommentaryBox.insertBefore(row, elCommentaryBox.firstChild);

            while (elCommentaryBox.children.length > 40) {
                elCommentaryBox.removeChild(elCommentaryBox.lastChild);
            }
        }

        function buildStrikeoutGrid() {
            mainPanelCells = [];
            if (elStrikeoutGrid) {
                elStrikeoutGrid.textContent = '';
                const frag = document.createDocumentFragment();
                for (let i = 1; i <= 100; i++) {
                    const cell = document.createElement('div');
                    cell.className = 'panel';
                    cell.id = 'panel-' + i;
                    cell.textContent = String(i);
                    mainPanelCells.push(cell);
                    frag.appendChild(cell);
                }
                elStrikeoutGrid.appendChild(frag);
            }

            miniPanelGridCells = [];
            for (let g = 0; g < elMiniGrids.length; g++) {
                const gridEl = elMiniGrids[g];
                gridEl.textContent = '';
                const frag = document.createDocumentFragment();
                const cells = [];
                for (let i = 1; i <= 100; i++) {
                    const cell = document.createElement('div');
                    cell.className = 'mini-panel';
                    cell.setAttribute('data-panel', String(i));
                    cells.push(cell);
                    frag.appendChild(cell);
                }
                gridEl.appendChild(frag);
                miniPanelGridCells.push(cells);
            }
        }

        function applyStageTheme(stageInfo) {
            const rootStyle = document.documentElement.style;
            rootStyle.setProperty('--stage-accent', stageInfo.theme.accent);
            rootStyle.setProperty('--stage-accent-2', stageInfo.theme.accent2);
            rootStyle.setProperty('--stage-glow', stageInfo.theme.glow);
            if (elStageBadge) elStageBadge.textContent = 'STAGE ' + stageInfo.stage;
            if (elStageTheme) elStageTheme.textContent = stageInfo.theme.name;
        }

        function triggerStageClearCelebration(prevStage, nextStageInfo, skipEffects) {
            const calm = isCalmMode(userState);
            if (!skipEffects) {
                Sound.playStageClear();
                vibrateIfAllowed([60, 40, 60, 40, 120], userState);
                if (!calm) {
                    Confetti.mega();
                }
                showToast('🏆 STAGE ' + prevStage + ' CLEAR!! → STAGE ' + nextStageInfo.stage + 'へ！', 'gold');
            }
            const msg = '🎉 STAGE ' + prevStage + ' 全100面制覇！！次の目標 ' +
                Sim.formatJapaneseShortYen(nextStageInfo.goal) + '（STAGE ' + nextStageInfo.stage + '）へ突入！';
            addCommentary(msg, 'stage');

            if (!skipEffects && elStageClearBanner) {
                elStageClearBanner.textContent = msg;
                elStageClearBanner.hidden = false;
                clearTimeout(elStageClearBanner._hideTimer);
                elStageClearBanner._hideTimer = setTimeout(function () {
                    elStageClearBanner.hidden = true;
                }, 5500);
            }
        }

        function syncPanels(stageInfo, animateNew, isUserAction, instant) {
            if (!elStrikeoutGrid && miniPanelGridCells.length === 0) return;
            const stageChanged = currentStage !== stageInfo.stage;
            const previousStage = currentStage;

            if (stageChanged) {
                currentStage = stageInfo.stage;
                stagePanelOrder = Sim.getStagePanelOrder(currentStage);
                punchedSet = new Set();
                applyStageTheme(stageInfo);

                if (userState.myHitStage !== currentStage) {
                    const hadStoredHits = (userState.myHitPanels && userState.myHitPanels.length > 0) || userState.myHitStage > 0;
                    Store.applyMyHitPanels(userState, currentStage, []);
                    myHitSet = new Set();
                    if (hadStoredHits) {
                        scheduleSave();
                    }
                } else {
                    myHitSet = new Set(userState.myHitPanels || []);
                }

                // Reset all 100 panels (main + mini grids) for the new stage color
                for (let i = 0; i < mainPanelCells.length; i++) {
                    mainPanelCells[i].classList.remove('hit', 'just-hit', 'my-hit');
                    mainPanelCells[i].removeAttribute('aria-label');
                    mainPanelCells[i].removeAttribute('title');
                }
                for (let g = 0; g < miniPanelGridCells.length; g++) {
                    const cells = miniPanelGridCells[g];
                    for (let i = 0; i < cells.length; i++) {
                        cells[i].classList.remove('hit', 'just-hit', 'my-hit');
                    }
                }

                if (previousStage > 0) {
                    triggerStageClearCelebration(previousStage, stageInfo, Boolean(instant));
                }
            }

            const targetHits = stageInfo.hitCount;
            const calm = isCalmMode(userState);
            const shouldPop = Boolean(animateNew && !calm && !stageChanged && !instant);
            let newlyHit = 0;
            const newlyUserHits = [];

            for (let i = 0; i < targetHits; i++) {
                const panelNum = stagePanelOrder[i];
                const idx = panelNum - 1;
                const isNewPanel = !punchedSet.has(panelNum);
                if (isNewPanel) {
                    punchedSet.add(panelNum);
                    if (isUserAction) {
                        newlyUserHits.push(panelNum);
                        myHitSet.add(panelNum);
                    }
                }

                const isMyHit = myHitSet.has(panelNum);
                const cell = mainPanelCells[idx];
                if (cell) {
                    if (isNewPanel) {
                        cell.classList.add('hit');
                        if (shouldPop) {
                            if (cell.classList.contains('just-hit')) {
                                cell.classList.remove('just-hit');
                                void cell.offsetWidth;
                            }
                            cell.classList.add('just-hit');
                            newlyHit++;
                        }
                    }
                    if (isMyHit && !cell.classList.contains('my-hit')) {
                        cell.classList.add('my-hit');
                        cell.setAttribute('aria-label', panelNum + '番 MY HIT');
                        cell.title = panelNum + '番 (MY HIT)';
                    }
                }

                for (let g = 0; g < miniPanelGridCells.length; g++) {
                    const miniCell = miniPanelGridCells[g][idx];
                    if (!miniCell) continue;
                    if (isNewPanel) {
                        miniCell.classList.add('hit');
                        if (shouldPop) {
                            if (miniCell.classList.contains('just-hit')) {
                                miniCell.classList.remove('just-hit');
                                void miniCell.offsetWidth;
                            }
                            miniCell.classList.add('just-hit');
                        }
                    }
                    if (isMyHit && !miniCell.classList.contains('my-hit')) {
                        miniCell.classList.add('my-hit');
                    }
                }
            }

            if (newlyUserHits.length > 0) {
                Store.applyMyHitPanels(userState, currentStage, newlyUserHits);
                scheduleSave();
            }

            if (newlyHit > 0 && animateNew && !instant) {
                Sound.playPanelHit();
            }
            const hitText = String(targetHits);
            if (elStrikeoutCount) elStrikeoutCount.textContent = hitText;
            if (elStrikeoutPercent) elStrikeoutPercent.textContent = hitText;
            for (let i = 0; i < elMiniHitCounts.length; i++) {
                elMiniHitCounts[i].textContent = hitText;
            }
        }

        function animateAmountTo(nextTotal, instant) {
            targetDisplayAmount = nextTotal;
            if (!elCurrentAmount) return;

            if (instant || isCalmMode(userState)) {
                if (countUpRaf) {
                    root.cancelAnimationFrame(countUpRaf);
                    countUpRaf = null;
                }
                displayedAmount = targetDisplayAmount;
                elCurrentAmount.textContent = Sim.formatYen(displayedAmount);
                return;
            }

            if (countUpRaf) return;
            function step() {
                const diff = targetDisplayAmount - displayedAmount;
                if (Math.abs(diff) <= 5) {
                    displayedAmount = targetDisplayAmount;
                    elCurrentAmount.textContent = Sim.formatYen(displayedAmount);
                    countUpRaf = null;
                    return;
                }
                displayedAmount += diff * 0.22;
                elCurrentAmount.textContent = Sim.formatYen(Math.round(displayedAmount));
                countUpRaf = root.requestAnimationFrame(step);
            }
            countUpRaf = root.requestAnimationFrame(step);
        }

        function renderSupportersList() {
            if (!elSupportersList) return;
            const merged = [];

            for (let i = 0; i < userState.userSupports.length; i++) {
                merged.push(userState.userSupports[i]);
            }
            for (let i = 0; i < simState.recentSupporters.length; i++) {
                merged.push(simState.recentSupporters[i]);
            }

            merged.sort(function (a, b) { return b.ts - a.ts; });
            const top = merged.slice(0, 15);

            elSupportersList.textContent = '';
            const frag = document.createDocumentFragment();
            for (let i = 0; i < top.length; i++) {
                const item = top[i];
                const li = document.createElement('li');
                li.className = 'supporter-item';
                if (item.isUser) li.classList.add('is-user');
                if (item.type === 'oil_king' || item.type === 'user_jackpot') li.classList.add('is-oil-king');

                const left = document.createElement('div');
                left.className = 'supporter-left';

                if (item.isUser) {
                    const badge = document.createElement('span');
                    badge.className = 'supporter-badge badge-you';
                    badge.textContent = '[YOU]';
                    left.appendChild(badge);
                } else {
                    const npcBadge = document.createElement('span');
                    npcBadge.className = 'supporter-badge badge-npc';
                    npcBadge.textContent = '[NPC]';
                    left.appendChild(npcBadge);

                    if (item.type === 'oil_king') {
                        const badge = document.createElement('span');
                        badge.className = 'supporter-badge badge-oil';
                        badge.textContent = '👑 石油王';
                        left.appendChild(badge);
                    } else if (item.type === 'buzz' || item.type === 'buzz_start') {
                        const badge = document.createElement('span');
                        badge.className = 'supporter-badge badge-buzz';
                        badge.textContent = '🚀 バズ';
                        left.appendChild(badge);
                    }
                }

                const nameSpan = document.createElement('span');
                nameSpan.className = 'supporter-name';
                nameSpan.textContent = item.name;
                left.appendChild(nameSpan);

                const amtSpan = document.createElement('span');
                amtSpan.className = 'supporter-amount';
                amtSpan.textContent = Sim.formatYen(item.amount) +
                    (item.multiplier && item.multiplier > 1 ? ' (x' + item.multiplier + ')' : '');

                li.appendChild(left);
                li.appendChild(amtSpan);
                frag.appendChild(li);
            }
            elSupportersList.appendChild(frag);
        }

        function renderUserStatsAndAchievements() {
            const rank = Store.getUserRank(userState.userTotal);
            if (elUserRankIcon) elUserRankIcon.textContent = rank.current.icon;
            if (elUserRankTitle) elUserRankTitle.textContent = rank.current.title;
            if (elUserRankNext) {
                elUserRankNext.textContent = rank.next
                    ? '次の称号「' + rank.next.title + '」まであと ' + Sim.formatYen(Math.max(0, rank.next.min - userState.userTotal))
                    : '最高称号に到達しました！';
            }

            if (elStatUserTotal) elStatUserTotal.textContent = Sim.formatYen(userState.userTotal);
            if (elStatThrows) elStatThrows.textContent = userState.throwCount.toLocaleString('ja-JP') + '回';
            if (elStatMaxCombo) elStatMaxCombo.textContent = userState.maxCombo.toLocaleString('ja-JP') + ' COMBO';
            if (elStatFevers) elStatFevers.textContent = userState.feverCount.toLocaleString('ja-JP') + '回';

            const statuses = Store.getAchievementsStatus(userState);
            if (elAchievementsGrid) {
                elAchievementsGrid.textContent = '';
                const frag = document.createDocumentFragment();
                for (let i = 0; i < statuses.length; i++) {
                    const ach = statuses[i];
                    if (ach.unlocked && !unlockedIds.has(ach.id)) {
                        unlockedIds.add(ach.id);
                        showToast('🏅 実績解除：' + ach.icon + ' ' + ach.title + '！', 'gold');
                        addCommentary('🏅 実績解除「' + ach.title + '」（' + ach.desc + '）！', 'stage');
                    }
                    const card = document.createElement('div');
                    card.className = 'achievement-badge' + (ach.unlocked ? ' unlocked' : ' locked');

                    const iconEl = document.createElement('div');
                    iconEl.className = 'ach-icon';
                    iconEl.textContent = ach.unlocked ? ach.icon : '🔒';

                    const meta = document.createElement('div');
                    meta.className = 'ach-meta';

                    const titleEl = document.createElement('div');
                    titleEl.className = 'ach-title';
                    titleEl.textContent = ach.title;

                    const descEl = document.createElement('div');
                    descEl.className = 'ach-desc';
                    descEl.textContent = ach.desc;

                    meta.appendChild(titleEl);
                    meta.appendChild(descEl);
                    card.appendChild(iconEl);
                    card.appendChild(meta);
                    frag.appendChild(card);
                }
                elAchievementsGrid.appendChild(frag);
            }
        }

        function refreshDashboard(animateNewPanels, isUserAction, instant) {
            const combinedTotal = simState.totalAmount + userState.userTotal;
            const userCountContribution = userState.userSupportCount +
                (userState.throwCount > 0 && userState.userSupportCount === 0 ? 1 : 0);
            const combinedSupporters = simState.supporterCount + userCountContribution;
            const stageInfo = Sim.getStageInfo(combinedTotal);

            animateAmountTo(combinedTotal, Boolean(instant));

            if (elTargetAmount) elTargetAmount.textContent = Sim.formatYen(stageInfo.goal);
            if (elRemainingAmount) elRemainingAmount.textContent = Sim.formatYen(stageInfo.remaining);
            if (elSupporterCount) elSupporterCount.textContent = combinedSupporters.toLocaleString('ja-JP');
            if (elStagePercent) elStagePercent.textContent = stageInfo.stageProgress.toFixed(1) + '%';

            if (elProgressBar) {
                elProgressBar.style.width = stageInfo.stageProgress.toFixed(2) + '%';
                elProgressBar.setAttribute('aria-valuenow', String(Math.floor(stageInfo.stageProgress)));
            }

            if (elBuzzBanner) {
                elBuzzBanner.hidden = !simState.isBuzzActive;
            }

            syncPanels(stageInfo, animateNewPanels, Boolean(isUserAction), Boolean(instant));
            renderSupportersList();
            renderUserStatsAndAchievements();

            if (elShareBtn) {
                const rank = Store.getUserRank(userState.userTotal);
                elShareBtn.href = buildShareUrl(combinedTotal, stageInfo, rank);
            }
        }

        // Floating +¥100 pop particle
        function spawnFloatText(text, x, y, isFever, isBig) {
            if (isCalmMode(userState)) return;
            const el = document.createElement('span');
            el.className = 'float-pop' + (isFever ? ' float-fever' : '') + (isBig ? ' float-big' : '');
            el.textContent = text;
            const jitterX = (Math.random() - 0.5) * 56;
            el.style.left = (x + jitterX) + 'px';
            el.style.top = (y - 12) + 'px';
            document.body.appendChild(el);
            setTimeout(function () {
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 850);
        }

        function isFeverActive() {
            return Date.now() < feverEndMs;
        }

        function updateFeverUI() {
            const now = Date.now();
            const active = now < feverEndMs;
            if (active) {
                const rem = Math.max(0, feverEndMs - now);
                const pct = (rem / FEVER_DURATION_MS) * 100;
                if (elFeverBar) elFeverBar.style.width = pct.toFixed(1) + '%';
                if (elFeverText) elFeverText.textContent = '🔥 FEVER TIME! 残り ' + (rem / 1000).toFixed(1) + '秒（倍率 x5）';
            } else {
                if (elFeverBar) elFeverBar.style.width = Math.min(100, feverCharge).toFixed(1) + '%';
                if (elFeverText) elFeverText.textContent = 'フィーバーゲージ ' + Math.floor(feverCharge) + '%';
            }
            updateThrowButtonLabel();
        }

        function updateThrowButtonLabel() {
            const cMult = getComboMultiplier(combo);
            const fMult = isFeverActive() ? 5 : 1;
            const totalMult = cMult * fMult;
            const perClick = 100 * totalMult;
            if (elThrowSub) {
                elThrowSub.textContent = '1タップ ' + Sim.formatYen(perClick) +
                    (totalMult > 1 ? '（x' + totalMult + '倍！）' : '・連打でコンボ＆フィーバー！');
            }
            if (elComboValue) elComboValue.textContent = String(combo);
            if (elComboMult) elComboMult.textContent = 'x' + totalMult;
        }

        function startFeverTime() {
            if (isFeverActive()) return;
            feverEndMs = Date.now() + FEVER_DURATION_MS;
            feverCharge = 100;
            userState.feverCount += 1;
            scheduleSave();

            const calm = isCalmMode(userState);
            if (!calm) {
                document.body.classList.add('fever-active');
                Confetti.goldBurst();
            }
            if (elFeverBanner) elFeverBanner.hidden = false;

            Sound.playFeverStart();
            vibrateIfAllowed([40, 30, 60, 30, 80], userState);
            showToast('🔥 FEVER TIME 突入！！ 15秒間 倍率5倍！！', 'fever');
            addCommentary('🔥 フィーバータイム突入うううう！！15秒間 投球倍率5倍！！連打しろおおお！！', 'fever');

            clearInterval(feverInterval);
            feverInterval = setInterval(function () {
                if (!isFeverActive()) {
                    clearInterval(feverInterval);
                    clearInterval(feverConfettiInterval);
                    feverCharge = 0;
                    document.body.classList.remove('fever-active');
                    if (elFeverBanner) elFeverBanner.hidden = true;
                    addCommentary('🔥 フィーバータイム終了！ナイス連打お疲れさまでした！', 'normal');
                }
                updateFeverUI();
            }, 100);

            clearInterval(feverConfettiInterval);
            feverConfettiInterval = setInterval(function () {
                if (!isFeverActive() || isCalmMode(userState)) return;
                Confetti.burst(
                    (root.innerWidth || 800) * (0.2 + Math.random() * 0.6),
                    (root.innerHeight || 600) * 0.25,
                    32
                );
            }, 2600);

            updateFeverUI();
            renderUserStatsAndAchievements();
        }

        function addFeverCharge(amount) {
            if (isFeverActive()) return;
            feverCharge = Math.min(100, feverCharge + amount);
            if (feverCharge >= 100) {
                startFeverTime();
            } else {
                updateFeverUI();
            }
        }

        // ¥100 Throw button pointerdown / keyboard handler (zero double-counting)
        if (elThrowBtn) {
            function performThrow(clientX, clientY) {
                combo += 1;
                if (combo > userState.maxCombo) {
                    userState.maxCombo = combo;
                }
                clearTimeout(comboTimer);
                comboTimer = setTimeout(function () {
                    combo = 0;
                    updateThrowButtonLabel();
                }, COMBO_TIMEOUT_MS);

                const activeFever = isFeverActive();
                const cMult = getComboMultiplier(combo);
                const totalMult = cMult * (activeFever ? 5 : 1);
                const gain = 100 * totalMult;

                userState.userTotal += gain;
                userState.throwCount += 1;
                scheduleSave();

                Sound.playThrow(combo, activeFever);
                vibrateIfAllowed(12, userState);

                // Coordinates for floating +¥ text (supports keyboard activation too)
                const rect = elThrowBtn.getBoundingClientRect();
                const cx = (clientX > 0) ? clientX : (rect.left + rect.width / 2);
                const cy = (clientY > 0) ? clientY : (rect.top + rect.height * 0.35);
                const popText = '+' + Sim.formatYen(gain) + (totalMult > 1 ? ' x' + totalMult : '');
                spawnFloatText(popText, cx, cy, activeFever, totalMult >= 5);

                // Tactile flash (no positional transform so tap target never moves)
                if (!isCalmMode(userState)) {
                    elThrowBtn.classList.remove('is-pressed');
                    void elThrowBtn.offsetWidth;
                    elThrowBtn.classList.add('is-pressed');
                    clearTimeout(throwPressTimer);
                    throwPressTimer = setTimeout(function () {
                        elThrowBtn.classList.remove('is-pressed');
                    }, 90);
                }

                // Combo milestone celebrations
                if (combo === 10 || combo === 25 || combo === 50 || combo === 100) {
                    const msg = '⚡ ' + combo + ' COMBO 突破！！投球倍率 x' + cMult + ' にアップ！';
                    addCommentary(msg, 'fever');
                    if (!isCalmMode(userState)) {
                        Confetti.burst(cx, cy, combo >= 50 ? 65 : 30);
                    }
                }

                addFeverCharge(4.2);
                updateThrowButtonLabel();
                refreshDashboard(true, true, false);
            }

            const supportsPointer = typeof root.PointerEvent !== 'undefined';
            if (supportsPointer) {
                let ignoreNextClick = false;
                let ignoreClickTimer = null;

                function scheduleIgnoreClickReset() {
                    if (!ignoreNextClick) return;
                    clearTimeout(ignoreClickTimer);
                    ignoreClickTimer = setTimeout(function () {
                        ignoreNextClick = false;
                        ignoreClickTimer = null;
                    }, 400);
                }

                elThrowBtn.addEventListener('pointerdown', function (e) {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    ignoreNextClick = true;
                    clearTimeout(ignoreClickTimer);
                    performThrow(e.clientX, e.clientY);
                });

                root.addEventListener('pointerup', scheduleIgnoreClickReset, { passive: true });
                root.addEventListener('pointercancel', scheduleIgnoreClickReset, { passive: true });

                elThrowBtn.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' || e.key === ' ') {
                        ignoreNextClick = false;
                        clearTimeout(ignoreClickTimer);
                    }
                });

                elThrowBtn.addEventListener('click', function (e) {
                    if (ignoreNextClick) {
                        ignoreNextClick = false;
                        clearTimeout(ignoreClickTimer);
                        return;
                    }
                    if (e.detail > 0) return;
                    performThrow(e.clientX, e.clientY);
                });
            } else {
                elThrowBtn.addEventListener('click', function (e) {
                    performThrow(e.clientX, e.clientY);
                });
            }
        }

        // Mini Slot Machine on Top Page
        if (elMiniSlotBtn) {
            const SYMBOLS = ['⚾', '🔥', '🎯', '⚡', '💰', '👑'];
            elMiniSlotBtn.addEventListener('click', function () {
                if (miniSlotBusy) return;
                miniSlotBusy = true;
                elMiniSlotBtn.disabled = true;
                if (elMiniSlotMsg) elMiniSlotMsg.textContent = '抽選中…';

                const result = rollSlotMultiplier();
                const base = 500;
                const won = base * result.mult;
                const finalSymbol = result.mult >= 50 ? '👑'
                    : (result.mult >= 10 ? '💰'
                    : (result.mult >= 5 ? '⚡'
                    : (result.mult >= 3 ? '🔥'
                    : (result.mult >= 2 ? '🎯' : '⚾'))));

                const calm = isCalmMode(userState);
                let ticks = 0;
                const maxTicks = calm ? 1 : 14;

                const timer = setInterval(function () {
                    ticks++;
                    Sound.playSlotTick();
                    for (let i = 0; i < 3; i++) {
                        if (elMiniReels[i]) {
                            elMiniReels[i].textContent = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
                        }
                    }
                    if (ticks >= maxTicks) {
                        clearInterval(timer);
                        for (let i = 0; i < 3; i++) {
                            if (elMiniReels[i]) {
                                elMiniReels[i].textContent = finalSymbol;
                            }
                        }

                        if (saveThrottleTimer) {
                            clearTimeout(saveThrottleTimer);
                            saveThrottleTimer = null;
                            Store.saveState(userState);
                        }
                        const rec = Store.recordMiniSlot(won, result.mult, userState.userName || 'あなた（スロット）');
                        userState = rec.state;
                        Sound.playSlotWin(result.mult);

                        const msg = result.label + ' +' + Sim.formatYen(won) + '（架空）獲得！';
                        if (elMiniSlotMsg) elMiniSlotMsg.textContent = msg;
                        addCommentary('🎰 応援スロット結果：' + msg, result.mult >= 10 ? 'oil' : 'stage');

                        if (result.mult >= 10) {
                            showToast('👑 スロット大当たり！ ' + Sim.formatYen(won) + '！', 'gold');
                            if (!calm) Confetti.goldBurst();
                        } else if (result.mult >= 3) {
                            showToast('🎰 ' + msg, 'fever');
                            if (!calm) Confetti.burst((root.innerWidth || 800) / 2, (root.innerHeight || 600) * 0.4, 55);
                        }

                        addFeverCharge(28);
                        refreshDashboard(true, true, false);

                        setTimeout(function () {
                            miniSlotBusy = false;
                            elMiniSlotBtn.disabled = false;
                        }, calm ? 300 : 1200);
                    }
                }, 65);
            });
        }

        // Calm mode toggle
        if (elCalmToggle) {
            elCalmToggle.checked = Boolean(userState.seriousMode);
            document.body.classList.toggle('calm-mode', Boolean(userState.seriousMode));
            elCalmToggle.addEventListener('change', function (e) {
                userState.seriousMode = Boolean(e.target.checked);
                document.body.classList.toggle('calm-mode', userState.seriousMode);
                if (userState.seriousMode) {
                    document.body.classList.remove('fever-active');
                }
                Store.saveState(userState);
            });
        }

        // Reset local progress button
        if (elResetBtn) {
            elResetBtn.addEventListener('click', function () {
                if (!root.confirm('あなたの累計支援額・最高コンボ・実績をリセットしますか？（NPCシミュレーション総額は変わりません）')) {
                    return;
                }
                userState = Store.resetState();
                unlockedIds.clear();
                currentStage = 0;
                punchedSet = new Set();
                myHitSet.clear();
                combo = 0;
                feverCharge = 0;
                feverEndMs = 0;
                document.body.classList.remove('fever-active');
                if (elFeverBanner) elFeverBanner.hidden = true;
                updateFeverUI();
                refreshDashboard(false, false, true);
                showToast('自分の記録をリセットしました', 'normal');
            });
        }

        const elReceiptBtn = document.getElementById('open-receipt-btn');
        if (elReceiptBtn && Receipt) {
            elReceiptBtn.addEventListener('click', function () {
                const combinedTotal = simState.totalAmount + userState.userTotal;
                const stageInfo = Sim.getStageInfo(combinedTotal);
                Receipt.openReceiptModal({
                    userState: userState,
                    combinedTotal: combinedTotal,
                    stageInfo: stageInfo
                }, elReceiptBtn);
            });
        }

        // Sync fixed event banner stack top offset with sticky notice banner height
        function syncNoticeBannerHeight() {
            const noticeEl = document.querySelector('.notice-banner');
            if (!noticeEl) return;
            const h = Math.ceil(noticeEl.getBoundingClientRect().height);
            if (h > 0) {
                document.documentElement.style.setProperty('--notice-banner-height', h + 'px');
            }
        }
        syncNoticeBannerHeight();
        root.addEventListener('resize', syncNoticeBannerHeight, { passive: true });
        if (typeof root.ResizeObserver === 'function') {
            const noticeEl = document.querySelector('.notice-banner');
            if (noticeEl) {
                const noticeObserver = new root.ResizeObserver(syncNoticeBannerHeight);
                noticeObserver.observe(noticeEl);
            }
        }

        // Initial render
        buildStrikeoutGrid();
        refreshDashboard(false, false, true);
        updateFeverUI();
        addCommentary('⚾ 100面ストラックアウト疑似クラファンへようこそ！（※実際のお金は一切動きません）', 'stage');

        function handleTabReturn() {
            const nowMs = Date.now();
            const prevAmount = simState.totalAmount;
            const prevCount = simState.supporterCount;

            lastTickMs = nowMs;
            simState = Sim.getSimulationState(nowMs, 15);

            const diffAmount = Math.max(0, simState.totalAmount - prevAmount);
            const diffCount = Math.max(0, simState.supporterCount - prevCount);

            refreshDashboard(false, false, true);

            if (diffCount > 0 || diffAmount > 0) {
                addCommentary(
                    '📣 離れている間にNPC支援 +' + Sim.formatYen(diffAmount) + ' / +' + diffCount.toLocaleString('ja-JP') + '人',
                    'buzz'
                );
            }
        }

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                wasHidden = true;
            } else if (wasHidden) {
                wasHidden = false;
                handleTabReturn();
            }
        });

        // Live NPC simulation loop (checks every 1s for newly elapsed deterministic events)
        setInterval(function () {
            if (document.hidden) {
                wasHidden = true;
                return;
            }
            if (wasHidden) {
                wasHidden = false;
                handleTabReturn();
                return;
            }

            const nowMs = Date.now();
            const delta = Sim.getEventsBetween(lastTickMs, nowMs, 12);
            lastTickMs = nowMs;
            simState = Sim.getSimulationState(nowMs, 15);

            const combinedTotal = simState.totalAmount + userState.userTotal;
            const stageInfo = Sim.getStageInfo(combinedTotal);
            const calm = isCalmMode(userState);

            if (delta.skippedCount > 0) {
                addCommentary('📣 離れていた間にさらに ' + delta.skippedCount.toLocaleString('ja-JP') + ' 件の仮想支援が到着していました！', 'buzz');
            }

            if (delta.events.length > 0) {
                let playedOil = false;
                for (let i = 0; i < delta.events.length; i++) {
                    const ev = delta.events[i];
                    const comment = formatNpcCommentary(ev, combinedTotal, stageInfo, calm);
                    const badge = ev.type === 'oil_king' ? 'oil'
                        : (ev.type === 'buzz_start' || ev.type === 'buzz' ? 'buzz' : 'normal');
                    addCommentary(comment, badge);

                    if (ev.type === 'oil_king') {
                        showToast('👑 石油王降臨！ ' + ev.name + ' が ' + Sim.formatYen(ev.amount) + ' 支援！', 'gold');
                        if (!playedOil) {
                            Sound.playOilKing();
                            playedOil = true;
                        }
                        if (!calm) Confetti.goldBurst();
                    } else if (ev.type === 'buzz_start') {
                        showToast('🚀 SNSでバズ発生！NPC支援ラッシュ突入！', 'buzz');
                    } else if (i === delta.events.length - 1) {
                        showToast('⚾ ' + ev.name + ' が ' + Sim.formatYen(ev.amount) + ' を支援！', 'normal');
                        if (!playedOil) Sound.playNpcSupport();
                    }
                }
                refreshDashboard(true, false, false);
            } else if (elBuzzBanner) {
                elBuzzBanner.hidden = !simState.isBuzzActive;
            }
        }, 1000);
    }

    /* =========================================================================
       CONFIRM PAGE CONTROLLER (Name only + Multiplier Slot Machine)
       ========================================================================= */
    function initConfirmPage() {
        const userState = Store.loadState();
        const params = new URLSearchParams(root.location.search);
        let selectedPlan = parseInt(params.get('plan') || '1000', 10);
        if (VALID_PLANS.indexOf(selectedPlan) === -1) {
            selectedPlan = 1000;
        }

        const elPlanAmount = document.getElementById('selected-plan-amount');
        const elPlanDesc = document.getElementById('selected-plan-desc');
        const elPlanSwitchers = document.querySelectorAll('.plan-pill');
        const elNameInput = document.getElementById('name');
        const elForm = document.getElementById('support-form');
        const elSubmitBtn = document.getElementById('submit-btn');
        const elSlotBox = document.getElementById('confirm-slot-box');
        const elReels = [
            document.getElementById('confirm-reel-1'),
            document.getElementById('confirm-reel-2'),
            document.getElementById('confirm-reel-3')
        ];
        const elSlotResult = document.getElementById('confirm-slot-result');

        const PLAN_DESCS = {
            1000: 'お礼の架空メッセージをお送りします！',
            3000: '公式サイトの最近の支援者リストにお名前が載ります！',
            10000: '完成した100面ストラックアウトに妄想サイン権！',
            50000: '現地見学＋始球式ごっこ権（すべてネタです）！'
        };

        function updateSelectedPlan(plan) {
            selectedPlan = plan;
            if (elPlanAmount) elPlanAmount.textContent = Sim.formatYen(selectedPlan);
            if (elPlanDesc) elPlanDesc.textContent = PLAN_DESCS[selectedPlan] || '';
            for (let i = 0; i < elPlanSwitchers.length; i++) {
                const pill = elPlanSwitchers[i];
                const val = parseInt(pill.getAttribute('data-plan') || '0', 10);
                const active = val === selectedPlan;
                pill.classList.toggle('is-active', active);
                pill.setAttribute('aria-pressed', active ? 'true' : 'false');
            }
        }

        for (let i = 0; i < elPlanSwitchers.length; i++) {
            elPlanSwitchers[i].addEventListener('click', function () {
                const val = parseInt(this.getAttribute('data-plan') || '1000', 10);
                if (VALID_PLANS.indexOf(val) !== -1) {
                    updateSelectedPlan(val);
                }
            });
        }

        updateSelectedPlan(selectedPlan);
        if (elNameInput && userState.userName) {
            elNameInput.value = userState.userName;
        }

        if (!elForm) return;
        let submitting = false;

        elForm.addEventListener('submit', function (e) {
            e.preventDefault();
            if (submitting) return;
            submitting = true;

            const rawName = elNameInput ? elNameInput.value : '';
            const cleanName = Store.sanitizeName(rawName) || '名無しの剛速球';
            const calm = isCalmMode(userState);

            if (elSubmitBtn) {
                elSubmitBtn.disabled = true;
                elSubmitBtn.textContent = '🎰 倍率スロット回転中…';
            }
            if (elSlotBox) elSlotBox.classList.add('is-spinning');

            const outcome = rollSlotMultiplier();
            const reelLabels = ['x1', 'x2', 'x3', 'x5', 'x10', '👑'];
            const finalText = outcome.mult >= 50 ? '👑x50' : ('x' + outcome.mult);
            let ticks = 0;
            const maxTicks = calm ? 1 : 18;

            const interval = setInterval(function () {
                ticks++;
                Sound.playSlotTick();
                for (let i = 0; i < 3; i++) {
                    if (elReels[i]) {
                        const locked = !calm && ((i === 0 && ticks > 10) || (i === 1 && ticks > 14));
                        elReels[i].textContent = locked
                            ? finalText
                            : reelLabels[Math.floor(Math.random() * reelLabels.length)];
                    }
                }
                if (ticks >= maxTicks) {
                    clearInterval(interval);
                    if (elSlotBox) elSlotBox.classList.remove('is-spinning');
                    for (let i = 0; i < 3; i++) {
                        if (elReels[i]) elReels[i].textContent = finalText;
                    }

                    const nowTs = Date.now();
                    const prevState = Store.loadState();
                    const prevSim = Sim.getSimulationState(nowTs, 1);
                    const beforeTotal = prevSim.totalAmount + prevState.userTotal;
                    const afterTotal = beforeTotal + (selectedPlan * outcome.mult);
                    const hitInfo = computeNewlyHitPanels(beforeTotal, afterTotal);

                    const saved = Store.recordPlanSupport({
                        name: cleanName,
                        baseAmount: selectedPlan,
                        multiplier: outcome.mult,
                        ts: nowTs,
                        hitInfo: hitInfo
                    });

                    Sound.playSlotWin(outcome.mult);
                    if (!calm) {
                        if (outcome.mult >= 10) Confetti.goldBurst();
                        else Confetti.burst((root.innerWidth || 600) / 2, (root.innerHeight || 600) * 0.35, 65);
                    }

                    if (elSlotResult) {
                        elSlotResult.textContent = outcome.label + ' → ' +
                            Sim.formatYen(saved.entry.amount) + '（架空）で確定！';
                    }
                    if (elSubmitBtn) elSubmitBtn.textContent = '⚾ ナイスピッチ！結果画面へ移動中…';

                    setTimeout(function () {
                        root.location.href = 'thanks.html';
                    }, calm ? 350 : 1250);
                }
            }, 65);
        });
    }

    /* =========================================================================
       THANKS PAGE CONTROLLER
       ========================================================================= */
    function initThanksPage() {
        const userState = Store.loadState();
        const lastResult = Store.loadLastResult();
        const simState = Sim.getSimulationState(Date.now(), 5);
        const combinedTotal = simState.totalAmount + userState.userTotal;
        const combinedSupporters = simState.supporterCount + userState.userSupportCount;
        const stageInfo = Sim.getStageInfo(combinedTotal);
        const rank = Store.getUserRank(userState.userTotal);

        const elName = document.getElementById('thanks-name');
        const elAmount = document.getElementById('thanks-amount');
        const elMult = document.getElementById('thanks-mult');
        const elCurrentAmount = document.getElementById('current-amount');
        const elTargetAmount = document.getElementById('target-amount');
        const elStageBadge = document.getElementById('thanks-stage-badge');
        const elSupporterCount = document.getElementById('supporter-count');
        const elProgressBar = document.getElementById('progress-bar');
        const elRank = document.getElementById('thanks-rank');
        const elShareBtn = document.getElementById('x-share-btn');

        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--stage-accent', stageInfo.theme.accent);
        rootStyle.setProperty('--stage-accent-2', stageInfo.theme.accent2);
        rootStyle.setProperty('--stage-glow', stageInfo.theme.glow);

        if (lastResult) {
            if (elName) elName.textContent = lastResult.name;
            if (elAmount) elAmount.textContent = Sim.formatYen(lastResult.amount);
            if (elMult) {
                elMult.textContent = lastResult.multiplier > 1
                    ? '🎰 スロット倍率 x' + lastResult.multiplier + ' ヒット！'
                    : '⚾ ストレート支援！';
            }
        } else {
            if (elName) elName.textContent = userState.userName || 'サポーター';
            if (elAmount) elAmount.textContent = Sim.formatYen(userState.userTotal);
            if (elMult) elMult.textContent = '⚾ 累計自己支援（架空）';
        }

        if (elCurrentAmount) elCurrentAmount.textContent = Sim.formatYen(combinedTotal);
        if (elTargetAmount) elTargetAmount.textContent = Sim.formatYen(stageInfo.goal);
        if (elStageBadge) elStageBadge.textContent = 'STAGE ' + stageInfo.stage;
        if (elSupporterCount) elSupporterCount.textContent = combinedSupporters.toLocaleString('ja-JP');
        if (elProgressBar) elProgressBar.style.width = stageInfo.stageProgress.toFixed(2) + '%';
        if (elRank) elRank.textContent = rank.current.icon + ' ' + rank.current.title;
        if (elShareBtn) elShareBtn.href = buildShareUrl(combinedTotal, stageInfo, rank);

        const elReceiptBtn = document.getElementById('open-receipt-btn');
        if (elReceiptBtn && Receipt) {
            elReceiptBtn.addEventListener('click', function () {
                Receipt.openReceiptModal({
                    userState: userState,
                    combinedTotal: combinedTotal,
                    stageInfo: stageInfo
                }, elReceiptBtn);
            });
        }

        if (!isCalmMode(userState)) {
            setTimeout(function () {
                Confetti.mega();
            }, 180);
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        initSoundButton();
        const page = document.body.getAttribute('data-page');
        if (page === 'index') {
            initIndexPage();
        } else if (page === 'confirm') {
            initConfirmPage();
        } else if (page === 'thanks') {
            initThanksPage();
        }
    });
}(typeof window !== 'undefined' ? window : globalThis));
