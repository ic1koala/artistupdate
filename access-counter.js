// Takuto Teranishi Update - アクセスカウンター＆日別履歴スクリプト
// Abacus API (https://abacus.jasoncameron.dev) を使用して累計・本日・昨日・直近7日間のアクセス数を記録・表示します

(function () {
    const NAMESPACE = 'ic1koala-artistupdate';
    const API_BASE = 'https://abacus.jasoncameron.dev';

    const container = document.getElementById('access-counter-widget');
    if (!container) return;

    const pageKey = container.dataset.page || 'home';

    // 日本時間 (JST) での日付文字列 (YYYY-MM-DD) を取得
    function getJstDateInfo(daysAgo = 0) {
        const now = new Date();
        const jstMs = now.getTime() + (9 * 60 * 60 * 1000) - (daysAgo * 24 * 60 * 60 * 1000);
        const d = new Date(jstMs);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
        const w = weekdays[d.getUTCDay()];
        return {
            key: `day-${y}-${m}-${day}`,
            label: `${Number(m)}/${Number(day)}(${w})`,
            shortLabel: `${Number(m)}/${Number(day)}`
        };
    }

    async function callCounter(action, key) {
        try {
            const res = await fetch(`${API_BASE}/${action}/${NAMESPACE}/${key}`);
            if (!res.ok) {
                // Key not found (404) の場合はまだアクセス0件として扱う
                if (res.status === 404) return 0;
                throw new Error(`HTTP ${res.status}`);
            }
            const data = await res.json();
            return typeof data.value === 'number' ? data.value : 0;
        } catch (err) {
            console.warn(`Counter API error (${action}/${key}):`, err);
            return null;
        }
    }

    function formatNum(val) {
        if (val === null || val === undefined) return '---';
        return val.toLocaleString('ja-JP');
    }

    // ウィジェットのHTML構造を生成
    container.innerHTML = `
        <div class="counter-card">
            <div class="counter-header">
                <span class="counter-title">👀 アクセスカウンター</span>
                <span class="counter-sub">2026/12/4〜 計測中</span>
            </div>
            <div class="counter-stats">
                <div class="counter-stat-item total">
                    <span class="counter-label">累計アクセス</span>
                    <span class="counter-value" id="ac-total">...</span>
                </div>
                <div class="counter-stat-item today">
                    <span class="counter-label">本日 (JST)</span>
                    <span class="counter-value" id="ac-today">...</span>
                </div>
                <div class="counter-stat-item yesterday">
                    <span class="counter-label">昨日</span>
                    <span class="counter-value" id="ac-yesterday">...</span>
                </div>
            </div>
            <details class="counter-history-details" id="ac-history-details">
                <summary class="counter-history-toggle">📈 直近7日間のアクセス履歴・内訳を見る</summary>
                <div class="counter-history-body" id="ac-history-body">
                    <p class="counter-loading">履歴を読み込み中...</p>
                </div>
            </details>
        </div>
    `;

    const elTotal = document.getElementById('ac-total');
    const elToday = document.getElementById('ac-today');
    const elYesterday = document.getElementById('ac-yesterday');
    const historyDetails = document.getElementById('ac-history-details');
    const historyBody = document.getElementById('ac-history-body');

    const todayInfo = getJstDateInfo(0);
    const yesterdayInfo = getJstDateInfo(1);

    let todayCountCache = null;
    let yesterdayCountCache = null;
    let currentPageCountCache = null;
    let historyLoaded = false;

    // 初期カウントアップ＆取得
    async function initCounter() {
        const [total, today, yesterday, currentPageCount] = await Promise.all([
            callCounter('hit', 'total'),
            callCounter('hit', todayInfo.key),
            callCounter('get', yesterdayInfo.key),
            callCounter('hit', `page-${pageKey}`)
        ]);

        todayCountCache = today;
        yesterdayCountCache = yesterday;
        currentPageCountCache = currentPageCount;

        elTotal.textContent = formatNum(total);
        elToday.textContent = formatNum(today);
        elYesterday.textContent = formatNum(yesterday);
    }

    // 直近7日間の履歴とページ別内訳を読み込み
    async function loadHistory() {
        if (historyLoaded) return;
        historyLoaded = true;

        const days = [];
        for (let i = 6; i >= 0; i--) {
            days.push(getJstDateInfo(i));
        }

        const otherPageKey = pageKey === 'home' ? 'yorisoi' : 'home';

        const fetchPromises = days.map((d, idx) => {
            if (idx === 6 && todayCountCache !== null) return Promise.resolve(todayCountCache);
            if (idx === 5 && yesterdayCountCache !== null) return Promise.resolve(yesterdayCountCache);
            return callCounter('get', d.key);
        });

        const [dayValues, otherPageCount] = await Promise.all([
            Promise.all(fetchPromises),
            callCounter('get', `page-${otherPageKey}`)
        ]);

        const safeValues = dayValues.map(v => (typeof v === 'number' ? v : 0));
        const maxVal = Math.max(...safeValues, 1);

        const homeCount = pageKey === 'home' ? currentPageCountCache : otherPageCount;
        const yorisoiCount = pageKey === 'yorisoi' ? currentPageCountCache : otherPageCount;

        const barsHtml = days.map((d, idx) => {
            const val = safeValues[idx];
            const pct = Math.max(Math.round((val / maxVal) * 100), val > 0 ? 8 : 2);
            const isToday = idx === 6;
            return `
                <div class="history-bar-col ${isToday ? 'is-today' : ''}">
                    <span class="history-bar-val">${val}</span>
                    <div class="history-bar-track">
                        <div class="history-bar-fill" style="height: ${pct}%;"></div>
                    </div>
                    <span class="history-bar-date">${d.shortLabel}</span>
                </div>
            `;
        }).join('');

        historyBody.innerHTML = `
            <div class="history-chart" aria-label="直近7日間のアクセス数グラフ">
                ${barsHtml}
            </div>
            <div class="history-page-breakdown">
                <span>🏠 トップページ累計: <strong>${formatNum(homeCount)}</strong></span>
                <span>🥛 よりそいマップ累計: <strong>${formatNum(yorisoiCount)}</strong></span>
            </div>
            <p class="history-note">※ページ表示ごとにカウント（日本時間0時切替）</p>
        `;
    }

    historyDetails.addEventListener('toggle', () => {
        if (historyDetails.open) {
            loadHistory();
        }
    });

    initCounter();
})();
