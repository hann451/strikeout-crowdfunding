const API_BASE = '/api'; // Use relative path for SWA
const TARGET_AMOUNT = 500000;

let lastSeenLogsCount = -1;
let hitPanels = new Set();
// 画面上のハッタリ用総支援額（ローカルで盛った分を蓄積）
let fakeTotalAmount = 0;

// 真面目モードをONにすると、演出がかなりおとなしくなります。撮影・配信など「それっぽく見せたい」場面向けです。
const isSeriousMode = () => localStorage.getItem('seriousMode') === 'true';

// Format number to JPY currency
const formatCurrency = (num) => {
    return '¥' + parseInt(num).toLocaleString('ja-JP');
};

// Toast notification
const showToast = (message) => {
    const container = document.getElementById('toasts');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    
    container.appendChild(toast);
    
    // Remove after 4s
    setTimeout(() => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    }, 4000);
};

// Generate 100 panels for the strikeout grid
const initStrikeoutGrid = () => {
    const grid = document.getElementById('strikeout-grid');
    if (!grid) return;
    
    grid.innerHTML = '';
    for (let i = 1; i <= 100; i++) {
        const panel = document.createElement('div');
        panel.className = 'panel';
        panel.id = `panel-${i}`;
        panel.textContent = i;
        grid.appendChild(panel);
    }
};

// Add commentary text with line limit
const addCommentary = (text) => {
    const box = document.getElementById('commentary-box');
    if (!box) return;
    
    const p = document.createElement('p');
    const timeStr = new Date().toLocaleTimeString('ja-JP');
    p.textContent = `[${timeStr}] ${text}`;
    p.className = 'comment-new'; // 強調アニメーション用クラスを追加
    
    box.appendChild(p);
    
    // Limit to 30 lines
    while (box.children.length > 30) {
        box.removeChild(box.firstChild);
    }
    
    box.scrollTop = box.scrollHeight;

    // アニメーションが終わる頃にクラスを外す
    setTimeout(() => {
        p.classList.remove('comment-new');
    }, 1000);
};

// 実況コメントのテンプレ一覧。ニコ動コメントっぽくしたい場合はここを編集。
const generateCommentary = (log, currentFakeTotal) => {
    const remaining = Math.max(0, TARGET_AMOUNT - currentFakeTotal);
    
    if (isSeriousMode()) {
        const seriousTemplates = [
            `{name}さんが {amount} のご支援を行いました。`,
            `{name}さん、ご支援ありがとうございます。({amount})`,
            `新たなご支援がありました: {name}さん ({amount})`
        ];
        let tmpl = seriousTemplates[Math.floor(Math.random() * seriousTemplates.length)];
        return tmpl.replace(/{name}/g, log.name)
                   .replace(/{amount}/g, formatCurrency(log.amount));
    }
    
    const jokeLvl = parseInt(localStorage.getItem('jokeLevel') || '0');

    let templates = [
        `{name}ナイスピッチｗ {amount}入りました`,
        `こんなん笑うわｗｗ 合計{fakeTotal}は草`,
        `まだいくのかよｗ 残り{remaining}で目標とか熱すぎ`,
        `無課金勢どこいったｗ`,
        `謎の大口支援者あらわるｗｗ`,
        `ここすき → {amount}投げるやついて草`,
        `{amount}はガチ勢 乙`,
        `{name}の口座残高が火を吹く！強烈なスマッシュヒット！`,
        `ピッチャー{name}、見事な剛速球！`,
        `{name}「金ならある」。伝説のピッチング！`
    ];
    
    // 10〜20%くらいの確率で真面目っぽい短文を混ぜる
    if (Math.random() < 0.15) {
        templates = [
            `{name}さん、支援ありがとうございます`,
            `じわじわと的が埋まっていく…`,
            `目標達成まであともう少し！`
        ];
    }

    if (jokeLvl >= 3) {
        templates.push(
            `スコアボードがバグってるｗｗｗ 運営も困惑の{fakeTotal}！`,
            `審判「こんな試合聞いてない」`,
            `放送席「視聴者の皆さん、これは夢です。安心してください。」`,
            `スタジアムの屋根が吹き飛んだ！！{amount}の超次元ショット！`,
            `{amount}は草超えて森`
        );
    }
    
    let tmpl = templates[Math.floor(Math.random() * templates.length)];
    tmpl = tmpl.replace(/{name}/g, log.name)
               .replace(/{amount}/g, formatCurrency(log.amount))
               .replace(/{fakeTotal}/g, formatCurrency(currentFakeTotal))
               .replace(/{remaining}/g, formatCurrency(remaining));
               
    // 30〜50%の確率でランダムな語尾をつける
    if (Math.random() < 0.4) {
        const suffixes = ['ｗ', 'ｗｗ', 'ｗｗｗ', '草', 'ｗ（褒めてる）', '（歓喜）'];
        tmpl += ' ' + suffixes[Math.floor(Math.random() * suffixes.length)];
    }
    
    return tmpl;
};

// Serious Mode & Joke Slider
const initSettings = () => {
    const seriousToggle = document.getElementById('serious-mode-toggle');
    const sliderContainer = document.getElementById('joke-slider-container');
    const slider = document.getElementById('joke-level');
    const display = document.getElementById('joke-level-display');

    if (seriousToggle) {
        seriousToggle.checked = isSeriousMode();
        
        seriousToggle.addEventListener('change', (e) => {
            localStorage.setItem('seriousMode', e.target.checked);
            if (sliderContainer) {
                sliderContainer.style.opacity = e.target.checked ? '0.5' : '1';
                sliderContainer.style.pointerEvents = e.target.checked ? 'none' : 'auto';
            }
        });

        // Initialize slider state based on serious mode
        if (sliderContainer) {
            sliderContainer.style.opacity = seriousToggle.checked ? '0.5' : '1';
            sliderContainer.style.pointerEvents = seriousToggle.checked ? 'none' : 'auto';
        }
    }

    if (slider && display) {
        const savedLevel = localStorage.getItem('jokeLevel') || '0';
        slider.value = savedLevel;
        
        const updateDisplay = (val) => {
            const labels = ["0 (真面目)", "1 (ちょい盛り)", "2 (だいぶ盛り)", "3 (限界突破)"];
            display.textContent = labels[val] || labels[0];
        };
        
        updateDisplay(savedLevel);
        
        slider.addEventListener('input', (e) => {
            updateDisplay(e.target.value);
            localStorage.setItem('jokeLevel', e.target.value);
        });
    }
};

// Update UI with status data
const updateStatusUI = (data) => {
    const targetAmount = data.goal_amount || TARGET_AMOUNT;
    let raisedAmount = data.raised_amount || 0;
    const supporterCount = data.supporter_count || 0;
    
    if (fakeTotalAmount < raisedAmount) {
        fakeTotalAmount = raisedAmount; 
    }

    const targetEl = document.getElementById('target-amount');
    if (targetEl) targetEl.textContent = formatCurrency(targetAmount);

    const amtEl = document.getElementById('current-amount');
    // 真面目モード時はDBの値をそのまま出す
    if (amtEl) amtEl.textContent = isSeriousMode() ? formatCurrency(raisedAmount) : formatCurrency(fakeTotalAmount);
    
    const countEl = document.getElementById('supporter-count');
    if (countEl) countEl.textContent = supporterCount;

    const displayAmount = isSeriousMode() ? raisedAmount : fakeTotalAmount;
    const percent = Math.min((displayAmount / targetAmount) * 100, 100);
    const bar = document.getElementById('progress-bar');
    if (bar) bar.style.width = `${percent}%`;

    const percentEl = document.getElementById('strikeout-percent');
    if (percentEl) percentEl.textContent = Math.floor(percent);

    const grid = document.getElementById('strikeout-grid');
    if (grid) {
        const targetHitCount = Math.floor(percent);
        
        let unhitPanels = [];
        for (let i = 1; i <= 100; i++) {
            if (!hitPanels.has(i)) unhitPanels.push(i);
        }

        while (hitPanels.size < targetHitCount && unhitPanels.length > 0) {
            const rIdx = Math.floor(Math.random() * unhitPanels.length);
            const pId = unhitPanels.splice(rIdx, 1)[0];
            hitPanels.add(pId);
            
            const panel = document.getElementById(`panel-${pId}`);
            if (panel) {
                setTimeout(() => {
                    panel.classList.add('hit', 'flash');
                    setTimeout(() => panel.classList.remove('flash'), 500);
                }, Math.random() * 1000); 
            }
        }
    }

    const listEl = document.getElementById('supporters-list');
    if (listEl && data.recent_supports) {
        listEl.innerHTML = '';
        
        if (data.recent_supports.length === 0) {
            listEl.innerHTML = '<li>まだ支援はありません。最初の支援者になりましょう！</li>';
        } else {
            if (lastSeenLogsCount !== -1) {
                const newSupports = supporterCount - lastSeenLogsCount;
                if (newSupports > 0) {
                    const toShow = Math.min(newSupports, data.recent_supports.length);
                    for (let i = toShow - 1; i >= 0; i--) {
                        addCommentary(generateCommentary(data.recent_supports[i], displayAmount));
                    }
                }
            }
            lastSeenLogsCount = supporterCount;

            data.recent_supports.forEach(log => {
                const li = document.createElement('li');
                const nameSpan = document.createElement('span');
                nameSpan.textContent = log.name;
                const amtSpan = document.createElement('span');
                amtSpan.textContent = formatCurrency(log.amount);
                li.appendChild(nameSpan);
                li.appendChild(amtSpan);
                listEl.appendChild(li);
            });
        }
    }
};

const fetchStatus = async () => {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); 
        
        const res = await fetch(`${API_BASE}/status`, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (res.ok) {
            try {
                const data = await res.json();
                updateStatusUI(data);
            } catch (e) {
                console.error('JSON parse error on status response:', e);
            }
        }
    } catch (err) {
        console.error('Fetch status error or timeout:', err);
    }
};

// Confirm Page Submission
const initConfirmPage = () => {
    const urlParams = new URLSearchParams(window.location.search);
    let basePlan = parseInt(urlParams.get('plan') || 0);
    
    document.getElementById('selected-plan-amount').textContent = formatCurrency(basePlan);

    const form = document.getElementById('support-form');
    if (form) {
        if (!document.getElementById('toasts')) {
            const tc = document.createElement('div');
            tc.id = 'toasts';
            document.body.appendChild(tc);
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('submit-btn');
            const name = document.getElementById('name').value || '匿名希望';
            
            // ふざけレベルに応じたブースト計算
            // ここで”ふざけレベル”に応じて表示上の金額とAPIへ送る金額を盛っています
            const serious = isSeriousMode();
            const jokeLevel = serious ? 0 : parseInt(localStorage.getItem('jokeLevel') || '0');
            
            let apiAmount = basePlan;
            let fakeDisplayAmount = basePlan;
            
            // 倍率テーブル
            // level 0: 1.0
            // level 1: 1.1〜1.5
            // level 2: 2.0〜3.5
            // level 3: 5.0〜20.0
            if (jokeLevel === 1) {
                apiAmount = basePlan;
                fakeDisplayAmount = Math.floor(basePlan * (1.1 + Math.random() * 0.4));
            } else if (jokeLevel === 2) {
                apiAmount = Math.floor(basePlan * 1.5);
                fakeDisplayAmount = Math.floor(basePlan * (2.0 + Math.random() * 1.5));
            } else if (jokeLevel === 3) {
                apiAmount = basePlan * 2;
                fakeDisplayAmount = Math.floor(basePlan * (5.0 + Math.random() * 15.0));
            }

            btn.disabled = true;
            
            if (!serious && jokeLevel > 0) {
                if (jokeLevel === 3) {
                    btn.classList.add('shake-strong');
                } else {
                    btn.classList.add('shake-animation');
                }
                
                const btnPhrases = ["渾身のストレート！", "豪速球が指から離れた！", "大暴投！？？", "魔球が発動！", "札束の雨を降らせる！"];
                btn.textContent = btnPhrases[Math.floor(Math.random() * btnPhrases.length)];
                
                if (jokeLevel === 3) {
                    const l3Toasts = [
                        `⚠️異常発生：${formatCurrency(fakeDisplayAmount)} はヤバすぎｗｗ`,
                        `石油王降臨ｗｗｗ ${formatCurrency(fakeDisplayAmount)}とか草超えて森`,
                        `運営「ファッ！？ ${formatCurrency(fakeDisplayAmount)}！？」`
                    ];
                    showToast(l3Toasts[Math.floor(Math.random() * l3Toasts.length)]);
                } else {
                    const l1Toasts = [
                        `${formatCurrency(fakeDisplayAmount)}支援乙ｗｗ`,
                        `なぞの ${formatCurrency(fakeDisplayAmount)} 課金たすかる`,
                        `妄想資金 ${formatCurrency(fakeDisplayAmount)} を受け取りました（嘘）`
                    ];
                    showToast(l1Toasts[Math.floor(Math.random() * l1Toasts.length)]);
                }
            } else {
                btn.textContent = '処理中...';
                showToast(`ご支援を受け付けました（※架空です）`);
            }
            
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 15000);

                if (!serious && jokeLevel > 0) {
                    await new Promise(r => setTimeout(r, 1500));
                }

                const res = await fetch(`${API_BASE}/support`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ plan_amount: apiAmount, name: name }),
                    signal: controller.signal
                });
                
                clearTimeout(timeoutId);

                if (res.ok) {
                    if (!serious && jokeLevel > 0) {
                        btn.textContent = 'ナイスピッチ！';
                    } else {
                        btn.textContent = '完了しました';
                    }
                    btn.classList.remove('shake-animation', 'shake-strong');
                    setTimeout(() => {
                        window.location.href = 'thanks.html';
                    }, 500);
                } else {
                    let errMsg = 'エラーが発生しました。';
                    try {
                        const errData = await res.json();
                        if (errData.error) errMsg += ` (${errData.error})`;
                    } catch(e) {}
                    alert(errMsg + ' 再度お試しください。');
                    btn.disabled = false;
                    btn.textContent = '支援を確定する';
                    btn.classList.remove('shake-animation', 'shake-strong');
                }
            } catch (err) {
                console.error('Support API error:', err);
                btn.classList.remove('shake-animation', 'shake-strong');
                window.location.href = 'thanks.html';
            }
        });
    }
};

document.addEventListener('DOMContentLoaded', () => {
    initSettings();
    initStrikeoutGrid();
    if (document.getElementById('current-amount')) {
        fetchStatus();
        if (document.getElementById('strikeout-grid')) {
            setInterval(fetchStatus, 5000);
        }
    }
    
    if (document.getElementById('support-form')) {
        initConfirmPage();
    }
});
