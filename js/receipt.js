(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(root);
    } else {
        root.StrikeoutReceipt = factory(root);
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    const RECEIPT_WIDTH = 1200;
    const RECEIPT_HEIGHT = 630;
    const SITE_URL = 'https://hann451.github.io/strikeout-crowdfunding/';
    const DEFAULT_RECIPIENT = '匿名の剛速球さん';
    const MAX_DISPLAY_NAME_CHARS = 18;
    const FONT_SANS = '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "BIZ UDPGothic", "Noto Sans CJK JP", "Yu Gothic UI", "Meiryo", system-ui, -apple-system, sans-serif';
    const FONT_MONO = 'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace';

    let modalEl = null;
    let previewImgEl = null;
    let statusEl = null;
    let downloadBtnEl = null;
    let shareBtnEl = null;
    let closeBtnEl = null;
    let lastTriggerEl = null;
    let currentCanvas = null;
    let currentDataUrl = '';
    let currentBlob = null;
    let currentBlobPromise = null;
    let currentPayload = null;
    let fallbackLinkEl = null;
    let busy = false;

    function sanitizeAndTruncateName(rawName, maxChars) {
        const limit = typeof maxChars === 'number' && maxChars > 0 ? maxChars : MAX_DISPLAY_NAME_CHARS;
        if (typeof rawName !== 'string') return '';
        const cleaned = rawName.replace(/[\r\n\t\u0000-\u001f]+/g, ' ').trim();
        if (!cleaned) return '';
        const chars = Array.from(cleaned);
        if (chars.length <= limit) return cleaned;
        return chars.slice(0, Math.max(1, limit - 1)).join('') + '…';
    }

    function formatRecipientLine(rawName) {
        const name = sanitizeAndTruncateName(rawName, MAX_DISPLAY_NAME_CHARS);
        if (!name) return DEFAULT_RECIPIENT;
        return name + ' 様';
    }

    function formatIssuedAt(dateInput) {
        const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return d.getFullYear() + '/' +
            pad(d.getMonth() + 1) + '/' +
            pad(d.getDate()) + ' ' +
            pad(d.getHours()) + ':' +
            pad(d.getMinutes()) + ':' +
            pad(d.getSeconds());
    }

    function formatYenFallback(num) {
        const n = Math.max(0, Math.floor(Number(num) || 0));
        return '¥' + n.toLocaleString('ja-JP');
    }

    function buildReceiptShareText(data) {
        const fmtYen = (root.StrikeoutSim && root.StrikeoutSim.formatYen) || formatYenFallback;
        const pct = Number(data.stageProgress || 0).toFixed(1);
        return '🧾【架空領収書】100面ストラックアウトを作りたい！\n' +
            '累計支援(仮)：' + fmtYen(data.userTotal) + ' / 称号：' + data.rankIcon + ' ' + data.rankTitle + '\n' +
            '最高コンボ：' + data.maxCombo + ' / フィーバー：' + data.feverCount + '回\n' +
            '現在 STAGE ' + data.stage + '（仮想総額 ' + fmtYen(data.combinedTotal) + ' / ' + pct + '%）\n' +
            '※ネタ・0円・実際のお金は一切動いていません #100面ストラックアウト';
    }

    function buildXIntentUrl(data) {
        const text = buildReceiptShareText(data);
        return 'https://x.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(SITE_URL);
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function fitTextToWidth(ctx, text, maxWidth) {
        if (ctx.measureText(text).width <= maxWidth) return text;
        const chars = Array.from(text);
        while (chars.length > 1) {
            chars.pop();
            const candidate = chars.join('') + '…';
            if (ctx.measureText(candidate).width <= maxWidth) {
                return candidate;
            }
        }
        return '…';
    }

    function drawHankoStamp(ctx, cx, cy, radius) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.18);

        ctx.strokeStyle = 'rgba(220, 38, 38, 0.78)';
        ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius - 6, 0, Math.PI * 2);
        ctx.stroke();

        // Horizontal divider lines inside stamp
        ctx.beginPath();
        ctx.moveTo(-radius + 10, -14);
        ctx.lineTo(radius - 10, -14);
        ctx.moveTo(-radius + 10, 16);
        ctx.lineTo(radius - 10, 16);
        ctx.stroke();

        ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 14px ' + FONT_SANS;
        ctx.fillText('架空済', 0, -25);
        ctx.font = '900 22px ' + FONT_SANS;
        ctx.fillText('0円', 0, 2);
        ctx.font = '900 13px ' + FONT_SANS;
        ctx.fillText('ネタ証明書', 0, 27);
        ctx.restore();
    }

    function renderReceiptCanvas(data, existingCanvas) {
        if (typeof document === 'undefined') {
            throw new Error('Canvas rendering requires a browser document');
        }
        const canvas = existingCanvas || document.createElement('canvas');
        canvas.width = RECEIPT_WIDTH;
        canvas.height = RECEIPT_HEIGHT;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('2D context unavailable');
        }

        const fmtYen = (root.StrikeoutSim && root.StrikeoutSim.formatYen) || formatYenFallback;
        const stageAccent = data.stageAccent || '#ff5a36';
        const stageAccent2 = data.stageAccent2 || '#ff9248';
        const issuedAtStr = formatIssuedAt(data.issuedAt);
        const recipientLine = formatRecipientLine(data.userName);

        // 1. Dark stadium navy outer frame
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);

        // Subtle warm glow corners on outer frame
        const bgGrad = ctx.createRadialGradient(180, 60, 20, 180, 60, 520);
        bgGrad.addColorStop(0, 'rgba(255, 90, 54, 0.22)');
        bgGrad.addColorStop(1, 'rgba(11, 17, 32, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);

        // Outer neon trim border
        drawRoundedRect(ctx, 12, 12, RECEIPT_WIDTH - 24, RECEIPT_HEIGHT - 24, 18);
        ctx.strokeStyle = 'rgba(255, 90, 54, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 2. Inner cream receipt paper card
        const cardX = 28;
        const cardY = 26;
        const cardW = RECEIPT_WIDTH - 56;
        const cardH = RECEIPT_HEIGHT - 52;

        ctx.save();
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
        ctx.fillStyle = '#fffdf7';
        ctx.fill();
        ctx.clip();

        // Subtle receipt paper grid lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        for (let gy = cardY + 116; gy < cardY + cardH - 54; gy += 28) {
            ctx.beginPath();
            ctx.moveTo(cardX, gy);
            ctx.lineTo(cardX + cardW, gy);
            ctx.stroke();
        }

        // 3. Receipt Header Band (dark stadium scoreboard navy)
        const hdrH = 88;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cardX, cardY, cardW, hdrH);

        // Accent bar under header
        const barGrad = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
        barGrad.addColorStop(0, stageAccent);
        barGrad.addColorStop(0.55, stageAccent2);
        barGrad.addColorStop(1, '#fbbf24');
        ctx.fillStyle = barGrad;
        ctx.fillRect(cardX, cardY + hdrH - 6, cardW, 6);

        // Large Heading: 架空領収書
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '900 44px ' + FONT_SANS;
        ctx.fillText('架空領収書', cardX + 32, cardY + 42);

        // Badge next to title
        drawRoundedRect(ctx, cardX + 272, cardY + 24, 164, 34, 17);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 17px ' + FONT_SANS;
        ctx.textAlign = 'center';
        ctx.fillText('JOKE・実決済0円', cardX + 272 + 82, cardY + 42);

        // Right side of header: project name + issued date
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd4c9';
        ctx.font = '800 19px ' + FONT_SANS;
        ctx.fillText('100面ストラックアウトを作りたい！（疑似クラファン）', cardX + cardW - 28, cardY + 28);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 16px ' + FONT_MONO;
        ctx.fillText('発行日時: ' + issuedAtStr, cardX + cardW - 28, cardY + 58);

        // 4. Left Main Column (Recipient + Huge Amount + Purpose)
        const leftX = cardX + 34;
        const leftW = 636;
        let curY = cardY + hdrH + 26;

        // Recipient block
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#64748b';
        ctx.font = '800 15px ' + FONT_SANS;
        ctx.fillText('宛名（架空サポーター）', leftX, curY);

        curY += 22;
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 32px ' + FONT_SANS;
        const fittedRecipient = fitTextToWidth(ctx, recipientLine, leftW - 12);
        ctx.fillText(fittedRecipient, leftX, curY);

        // Underline under recipient
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(leftX, curY + 44);
        ctx.lineTo(leftX + leftW, curY + 44);
        ctx.stroke();

        // Huge Amount Panel (stadium scoreboard inset)
        curY += 60;
        const amtBoxH = 148;
        drawRoundedRect(ctx, leftX, curY, leftW, amtBoxH, 12);
        ctx.fillStyle = '#141e33';
        ctx.fill();
        ctx.strokeStyle = stageAccent;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '800 17px ' + FONT_SANS;
        ctx.fillText('あなたの累計支援額（架空・自己記録）', leftX + 22, curY + 18);

        // Auto-fit amount font size so huge numbers never overflow
        const amountStr = fmtYen(data.userTotal) + ' -';
        let amtFontSize = 68;
        ctx.font = '900 ' + amtFontSize + 'px ' + FONT_MONO;
        while (ctx.measureText(amountStr).width > leftW - 44 && amtFontSize > 30) {
            amtFontSize -= 2;
            ctx.font = '900 ' + amtFontSize + 'px ' + FONT_MONO;
        }
        ctx.fillStyle = '#fbbf24';
        ctx.textBaseline = 'middle';
        ctx.fillText(amountStr, leftX + 22, curY + 94);

        // Purpose / disclaimer lines below amount
        curY += amtBoxH + 18;
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#334155';
        ctx.font = '800 19px ' + FONT_SANS;
        ctx.fillText('但し 100面ストラックアウト架空支援代として（実決済 0円）', leftX, curY);

        curY += 32;
        ctx.fillStyle = '#475569';
        ctx.font = '700 16px ' + FONT_SANS;
        ctx.fillText('上記、エンタメ・ジョークとして正に架空領収いたしました。', leftX, curY);

        // Small stamp line
        curY += 30;
        ctx.fillStyle = '#64748b';
        const issuerText = '発行元：100面ストラックアウト疑似クラファン事務局（架空）';
        let issuerFontSize = 15;
        ctx.font = '700 ' + issuerFontSize + 'px ' + FONT_SANS;
        while (ctx.measureText(issuerText).width > leftW - 112 && issuerFontSize > 11) {
            issuerFontSize -= 1;
            ctx.font = '700 ' + issuerFontSize + 'px ' + FONT_SANS;
        }
        ctx.fillText(
            fitTextToWidth(ctx, issuerText, leftW - 112),
            leftX,
            curY
        );

        // 5. Right Column (Rank, Combo, Fever, Current Stage + Total + Rate)
        const rightX = leftX + leftW + 26;
        const rightW = cardX + cardW - rightX - 28;
        let ry = cardY + hdrH + 24;

        // Rank Card
        drawRoundedRect(ctx, rightX, ry, rightW, 92, 10);
        ctx.fillStyle = '#fffbeb';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#92400e';
        ctx.font = '800 14px ' + FONT_SANS;
        ctx.fillText('現在の称号', rightX + 16, ry + 13);

        ctx.fillStyle = '#0f172a';
        ctx.font = '900 26px ' + FONT_SANS;
        const rankLabel = (data.rankIcon ? data.rankIcon + ' ' : '') + (data.rankTitle || '見習いボールボーイ');
        ctx.fillText(fitTextToWidth(ctx, rankLabel, rightW - 32), rightX + 16, ry + 42);

        // Combo & Fever pair
        ry += 106;
        const halfGap = 12;
        const statW = (rightW - halfGap) / 2;
        const statH = 88;

        // Max Combo box
        drawRoundedRect(ctx, rightX, ry, statW, statH, 10);
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = '800 14px ' + FONT_SANS;
        ctx.fillText('最高コンボ', rightX + 14, ry + 13);

        ctx.fillStyle = '#0f172a';
        ctx.font = '900 28px ' + FONT_MONO;
        ctx.fillText(fitTextToWidth(ctx, String(data.maxCombo || 0) + ' COMBO', statW - 24), rightX + 14, ry + 42);

        // Fever Count box
        const rx2 = rightX + statW + halfGap;
        drawRoundedRect(ctx, rx2, ry, statW, statH, 10);
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = '800 14px ' + FONT_SANS;
        ctx.fillText('フィーバー回数', rx2 + 14, ry + 13);

        ctx.fillStyle = '#ea580c';
        ctx.font = '900 28px ' + FONT_MONO;
        ctx.fillText(fitTextToWidth(ctx, String(data.feverCount || 0) + ' 回', statW - 24), rx2 + 14, ry + 42);

        // Current Stage + Virtual Total + Progress Rate box
        ry += statH + 14;
        const stageH = 166;
        drawRoundedRect(ctx, rightX, ry, rightW, stageH, 10);
        ctx.fillStyle = '#141e33';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Stage badge pill
        drawRoundedRect(ctx, rightX + 14, ry + 14, 108, 28, 14);
        ctx.fillStyle = stageAccent;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 15px ' + FONT_MONO;
        ctx.fillText('STAGE ' + (data.stage || 1), rightX + 14 + 54, ry + 28);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 15px ' + FONT_SANS;
        ctx.fillText(fitTextToWidth(ctx, data.stageThemeName || '', rightW - 142), rightX + 132, ry + 28);

        // Combined Virtual Total
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 13px ' + FONT_SANS;
        ctx.fillText('現在の仮想支援総額', rightX + 16, ry + 54);

        const totalStr = fmtYen(data.combinedTotal);
        let totFontSize = 27;
        ctx.font = '900 ' + totFontSize + 'px ' + FONT_MONO;
        while (ctx.measureText(totalStr).width > rightW - 32 && totFontSize > 16) {
            totFontSize -= 1;
            ctx.font = '900 ' + totFontSize + 'px ' + FONT_MONO;
        }
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(totalStr, rightX + 16, ry + 73);

        // Progress rate + mini bar
        const pctNum = Math.min(100, Math.max(0, Number(data.stageProgress) || 0));
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '800 14px ' + FONT_SANS;
        ctx.fillText('ステージ達成率', rightX + 16, ry + 114);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#fbbf24';
        ctx.font = '900 17px ' + FONT_MONO;
        ctx.fillText(pctNum.toFixed(1) + '%', rightX + rightW - 16, ry + 112);

        // Progress bar track & fill
        const barX = rightX + 16;
        const barY = ry + 138;
        const barW = rightW - 32;
        const barH = 12;
        drawRoundedRect(ctx, barX, barY, barW, barH, 6);
        ctx.fillStyle = '#0b1120';
        ctx.fill();
        if (pctNum > 0) {
            drawRoundedRect(ctx, barX, barY, Math.max(10, barW * (pctNum / 100)), barH, 6);
            ctx.fillStyle = stageAccent2;
            ctx.fill();
        }

        // Red Hanko stamp (bottom-right of left column, classic receipt look)
        drawHankoStamp(ctx, leftX + leftW - 58, cardY + cardH - 116, 46);

        // 6. Diagonal Watermark across the receipt card
        // "ネタ・0円・実際のお金は動いていません"
        ctx.save();
        ctx.translate(cardX + cardW / 2, cardY + cardH / 2 + 12);
        ctx.rotate(-0.24);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 44px ' + FONT_SANS;
        const wmText = 'ネタ・0円・実際のお金は動いていません';

        // Secondary subtle offset repeats for crop-proof watermark coverage
        ctx.fillStyle = 'rgba(220, 38, 38, 0.10)';
        ctx.fillText(wmText, -20, -148);
        ctx.fillText(wmText, 20, 148);

        // Main prominent diagonal watermark
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255, 253, 247, 0.45)';
        ctx.strokeText(wmText, 0, 0);
        ctx.fillStyle = 'rgba(220, 38, 38, 0.24)';
        ctx.fillText(wmText, 0, 0);
        ctx.restore();

        // 7. Bottom Footer Disclaimer + Site URL strip inside receipt card
        const footH = 50;
        const footY = cardY + cardH - footH;
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(cardX, footY, cardW, footH);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cardX, footY, cardW, 3);

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#78350f';
        ctx.font = '900 18px ' + FONT_SANS;
        ctx.fillText('⚠ ネタ・0円・実際のお金は動いていません', cardX + 26, footY + footH / 2 + 1);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#475569';
        ctx.font = '700 16px ' + FONT_MONO;
        ctx.fillText(SITE_URL, cardX + cardW - 26, footY + footH / 2 + 1);

        ctx.restore(); // End clip to receipt paper card

        return canvas;
    }

    // Fallback dataURL -> Blob conversion for iOS Safari / browsers where canvas.toBlob fails
    function dataUrlToBlob(dataUrl) {
        const parts = dataUrl.split(',');
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/png';
        const binary = root.atob(parts[1]);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
    }

    function canvasToBlobAsync(canvas) {
        return new Promise(function (resolve, reject) {
            try {
                if (typeof canvas.toBlob === 'function') {
                    canvas.toBlob(function (blob) {
                        if (blob) {
                            resolve(blob);
                            return;
                        }
                        try {
                            resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
                        } catch (fallbackErr) {
                            reject(fallbackErr);
                        }
                    }, 'image/png');
                    return;
                }
                resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
            } catch (err) {
                try {
                    resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
                } catch (fallbackErr) {
                    reject(fallbackErr || err);
                }
            }
        });
    }

    function makeFilename(dateInput) {
        const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return 'strikeout-fake-receipt-' +
            d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
            pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.png';
    }

    function triggerDownloadBlob(blob, dataUrl, filename) {
        const a = document.createElement('a');
        a.download = filename;
        let objectUrl = '';

        try {
            if (blob && root.URL && typeof root.URL.createObjectURL === 'function') {
                objectUrl = root.URL.createObjectURL(blob);
                a.href = objectUrl;
            } else {
                a.href = dataUrl;
            }
        } catch (_e) {
            a.href = dataUrl;
        }

        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        try {
            a.click();
        } finally {
            document.body.removeChild(a);
            if (objectUrl && root.URL && typeof root.URL.revokeObjectURL === 'function') {
                setTimeout(function () {
                    try {
                        root.URL.revokeObjectURL(objectUrl);
                    } catch (_e) {
                        // Ignore revoke errors
                    }
                }, 10000);
            }
        }
    }

    function setStatus(msg) {
        if (statusEl) {
            statusEl.textContent = msg || '';
        }
    }

    function ensureModal() {
        if (modalEl) return modalEl;

        const backdrop = document.createElement('div');
        backdrop.id = 'receipt-modal';
        backdrop.className = 'receipt-modal';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.setAttribute('aria-labelledby', 'receipt-modal-title');
        backdrop.hidden = true;

        const dialog = document.createElement('div');
        dialog.className = 'receipt-modal-dialog';

        const header = document.createElement('div');
        header.className = 'receipt-modal-header';

        const title = document.createElement('h2');
        title.id = 'receipt-modal-title';
        title.textContent = '🧾 架空領収書（0円・ネタ）';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'receipt-close-btn';
        closeBtn.setAttribute('aria-label', 'モーダルを閉じる');
        closeBtn.textContent = '✕';

        header.appendChild(title);
        header.appendChild(closeBtn);

        const previewWrap = document.createElement('div');
        previewWrap.className = 'receipt-preview-wrap';

        // Use data: URL on <img> (compatible with CSP img-src 'self' data: and iOS Safari long-press save)
        const previewImg = document.createElement('img');
        previewImg.className = 'receipt-preview-img';
        previewImg.alt = '架空領収書のプレビュー画像（実際のお金は動いていません）';
        previewWrap.appendChild(previewImg);

        const hint = document.createElement('p');
        hint.className = 'receipt-modal-hint';
        hint.textContent = '※実際のお金は一切動いていません。スマホでは画像を長押しして保存することもできます。';

        const status = document.createElement('p');
        status.className = 'receipt-modal-status';
        status.setAttribute('aria-live', 'polite');

        const actions = document.createElement('div');
        actions.className = 'receipt-modal-actions';

        const downloadBtn = document.createElement('button');
        downloadBtn.type = 'button';
        downloadBtn.className = 'btn btn-secondary';
        downloadBtn.textContent = '💾 画像を保存';

        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'btn btn-primary';
        shareBtn.textContent = '📤 シェアする';

        const fallbackLink = document.createElement('a');
        fallbackLink.className = 'btn btn-share receipt-x-fallback';
        fallbackLink.target = '_blank';
        fallbackLink.rel = 'noopener noreferrer';
        fallbackLink.textContent = '𝕏 X投稿画面を開く';
        fallbackLink.hidden = true;

        actions.appendChild(downloadBtn);
        actions.appendChild(shareBtn);
        actions.appendChild(fallbackLink);

        dialog.appendChild(header);
        dialog.appendChild(previewWrap);
        dialog.appendChild(hint);
        dialog.appendChild(status);
        dialog.appendChild(actions);
        backdrop.appendChild(dialog);
        document.body.appendChild(backdrop);

        closeBtn.addEventListener('click', closeModal);
        backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) {
                closeModal();
            }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && modalEl && !modalEl.hidden) {
                closeModal();
            }
        });

        downloadBtn.addEventListener('click', handleDownloadClick);
        shareBtn.addEventListener('click', handleShareClick);

        modalEl = backdrop;
        previewImgEl = previewImg;
        statusEl = status;
        downloadBtnEl = downloadBtn;
        shareBtnEl = shareBtn;
        fallbackLinkEl = fallbackLink;
        closeBtnEl = closeBtn;
        return modalEl;
    }

    function closeModal() {
        if (!modalEl) return;
        modalEl.hidden = true;
        document.body.classList.remove('receipt-modal-open');
        if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
            lastTriggerEl.focus();
        }
        lastTriggerEl = null;
    }

    function handleDownloadClick() {
        if (!currentCanvas || busy) return;
        const filename = makeFilename(currentPayload ? currentPayload.issuedAt : Date.now());

        if (currentBlob) {
            triggerDownloadBlob(currentBlob, currentDataUrl, filename);
            setStatus('架空領収書画像を保存しました！（ネタ・0円）');
            return;
        }

        busy = true;
        if (downloadBtnEl) downloadBtnEl.disabled = true;
        (currentBlobPromise || canvasToBlobAsync(currentCanvas)).then(function (blob) {
            currentBlob = blob;
            triggerDownloadBlob(blob, currentDataUrl, filename);
            setStatus('架空領収書画像を保存しました！（ネタ・0円）');
        }).catch(function () {
            if (currentDataUrl) {
                triggerDownloadBlob(null, currentDataUrl, filename);
                setStatus('画像を保存しました！（保存できない場合は画像を長押ししてください）');
            } else {
                setStatus('画像の保存に失敗しました。画像を長押しして保存してください。');
            }
        }).finally(function () {
            busy = false;
            if (downloadBtnEl) downloadBtnEl.disabled = false;
        });
    }

    function fallbackDownloadAndOpenX(blob, filename) {
        triggerDownloadBlob(blob, currentDataUrl, filename);
        const intentUrl = buildXIntentUrl(currentPayload || {});
        if (fallbackLinkEl) {
            fallbackLinkEl.href = intentUrl;
        }
        const opened = root.open ? root.open(intentUrl, '_blank', 'noopener,noreferrer') : null;
        if (opened) {
            setStatus('画像を保存し、Xの投稿画面を開きました！保存した画像を添付してシェアできます。');
        } else {
            if (fallbackLinkEl) fallbackLinkEl.hidden = false;
            setStatus('画像を保存しました！下のボタンからX投稿画面を開いて画像を添付できます。');
        }
    }

    function executeShareWithBlob(blob, filename) {
        let canNativeFileShare = false;
        let file = null;
        if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
            try {
                file = new File([blob], filename, { type: 'image/png' });
                if (typeof navigator.canShare === 'function') {
                    canNativeFileShare = Boolean(navigator.canShare({ files: [file] }));
                }
            } catch (_e) {
                canNativeFileShare = false;
            }
        }

        if (canNativeFileShare && file) {
            const shareText = buildReceiptShareText(currentPayload || {}) + '\n' + SITE_URL;
            return navigator.share({
                files: [file],
                title: '100面ストラックアウト 架空領収書（0円・ネタ）',
                text: shareText
            }).then(function () {
                setStatus('架空領収書をシェアしました！');
            }).catch(function (err) {
                if (err && err.name === 'AbortError') {
                    setStatus('シェアをキャンセルしました。');
                    return;
                }
                fallbackDownloadAndOpenX(blob, filename);
            });
        }

        fallbackDownloadAndOpenX(blob, filename);
        return Promise.resolve();
    }

    function handleShareClick() {
        if (!currentCanvas || busy) return;
        busy = true;
        if (shareBtnEl) shareBtnEl.disabled = true;
        const filename = makeFilename(currentPayload ? currentPayload.issuedAt : Date.now());

        // Use cached Blob synchronously when available to preserve iOS Safari user activation
        const sharePromise = currentBlob
            ? executeShareWithBlob(currentBlob, filename)
            : (currentBlobPromise || canvasToBlobAsync(currentCanvas)).then(function (blob) {
                currentBlob = blob;
                return executeShareWithBlob(blob, filename);
            }).catch(function () {
                fallbackDownloadAndOpenX(null, filename);
            });

        Promise.resolve(sharePromise).finally(function () {
            busy = false;
            if (shareBtnEl) shareBtnEl.disabled = false;
        });
    }

    function collectReceiptData(overrideData) {
        const Sim = root.StrikeoutSim;
        const Store = root.StrikeoutStorage;
        const now = new Date();
        const userState = (overrideData && overrideData.userState) || (Store ? Store.loadState() : {});
        const simState = Sim ? Sim.getSimulationState(now.getTime(), 1) : { totalAmount: 0 };
        const userTotal = Number(userState.userTotal) || 0;
        const combinedTotal = (overrideData && typeof overrideData.combinedTotal === 'number')
            ? overrideData.combinedTotal
            : (simState.totalAmount + userTotal);
        const stageInfo = (overrideData && overrideData.stageInfo) || (Sim ? Sim.getStageInfo(combinedTotal) : {
            stage: 1,
            stageProgress: 0,
            theme: { name: 'スタジアム・ブレイズ', accent: '#ff5a36', accent2: '#ff9248' }
        });
        const rank = Store ? Store.getUserRank(userTotal) : { current: { icon: '🧢', title: '見習いボールボーイ' } };

        return {
            userName: userState.userName || '',
            userTotal: userTotal,
            rankIcon: rank.current.icon,
            rankTitle: rank.current.title,
            maxCombo: Number(userState.maxCombo) || 0,
            feverCount: Number(userState.feverCount) || 0,
            stage: stageInfo.stage,
            stageThemeName: stageInfo.theme ? stageInfo.theme.name : '',
            stageAccent: stageInfo.theme ? stageInfo.theme.accent : '#ff5a36',
            stageAccent2: stageInfo.theme ? stageInfo.theme.accent2 : '#ff9248',
            combinedTotal: combinedTotal,
            stageProgress: stageInfo.stageProgress,
            issuedAt: now
        };
    }

    function openReceiptModal(overrideData, triggerEl) {
        const modal = ensureModal();
        lastTriggerEl = triggerEl || (document.activeElement || null);
        currentPayload = collectReceiptData(overrideData);
        currentBlob = null;
        currentBlobPromise = null;
        if (fallbackLinkEl) {
            fallbackLinkEl.hidden = true;
            fallbackLinkEl.href = buildXIntentUrl(currentPayload);
        }

        try {
            currentCanvas = renderReceiptCanvas(currentPayload);
            currentDataUrl = currentCanvas.toDataURL('image/png');
            if (previewImgEl) {
                previewImgEl.src = currentDataUrl;
            }
            // Pre-convert to Blob immediately so click handlers keep iOS Safari user activation
            currentBlobPromise = canvasToBlobAsync(currentCanvas).then(function (blob) {
                currentBlob = blob;
                return blob;
            }).catch(function () {
                return null;
            });
            setStatus('');
        } catch (_e) {
            setStatus('領収書画像の生成に失敗しました。');
        }

        modal.hidden = false;
        document.body.classList.add('receipt-modal-open');
        if (closeBtnEl && typeof closeBtnEl.focus === 'function') {
            closeBtnEl.focus();
        }
    }

    return {
        RECEIPT_WIDTH: RECEIPT_WIDTH,
        RECEIPT_HEIGHT: RECEIPT_HEIGHT,
        SITE_URL: SITE_URL,
        DEFAULT_RECIPIENT: DEFAULT_RECIPIENT,
        sanitizeAndTruncateName: sanitizeAndTruncateName,
        formatRecipientLine: formatRecipientLine,
        formatIssuedAt: formatIssuedAt,
        buildReceiptShareText: buildReceiptShareText,
        buildXIntentUrl: buildXIntentUrl,
        renderReceiptCanvas: renderReceiptCanvas,
        collectReceiptData: collectReceiptData,
        openReceiptModal: openReceiptModal,
        closeModal: closeModal
    };
}));
