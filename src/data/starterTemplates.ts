import type { AppTarget, StarterTemplate } from '../types/studio';

export const QUICK_PROMPTS: Record<AppTarget, string[]> = {
  web: [
    'SaaS billing & usage analytics portal with interactive plan switcher',
    'Minimalist architecture studio portfolio with project filter grid',
    'Team sprint board with draggable or status-switchable task columns',
  ],
  mobile: [
    'Pomodoro focus timer mobile app with presets and session log',
    'Personal expense splitter app with group balances and quick add',
    'Coffee brew recipe companion with ratio calculator and step timer',
  ],
};

export const QUICK_PROMPTS_BY_LANG: Record<'ar' | 'en', Record<AppTarget, string[]>> = {
  ar: {
    web: [
      'متجر إلكتروني متكامل لبيع العطور الفاخرة باللغة العربية RTL مع بحث فوري وتصفية حسب الفئة وسلة تسوق جانبية وحساب الإجمالي والخصم بكود VIP10',
      'لوحة تحكم مالية للشركات مع مؤشرات أرباح، رسم بياني تفاعلي للأشهر، وإضافة فواتير جديدة مع حفظ تلقائي في localStorage',
      'منصة حجز مواعيد عيادة طبية تشمل اختيار التخصص والطبيب واليوم والساعة وتأكيد الحجز داخل قائمة الحجوزات',
    ],
    mobile: [
      'تطبيق موبايل لإدارة المصروفات اليومية بالعربية مع تصنيف المصروف، ميزانية شهرية، ونسبة الاستهلاك وحفظ البيانات',
      'تطبيق موبايل لمتابعة العادات اليومية مع شريط تبويب سفلي، عداد أيام متتالية، وإضافة وحذف العادات',
      'تطبيق طلب قهوة مختصة للموبايل مع تخصيص الحجم والسكر والحليب وإضافة للسلة وحساب السعر الفوري',
    ],
  },
  en: QUICK_PROMPTS,
};

const WEB_REVENUE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LedgerPulse — Revenue Operations</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
      --green: #16a34a;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .shell { display: grid; grid-template-columns: 220px 1fr; min-height: 100vh; }
    aside {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 24px 16px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .brand { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; padding: 0 10px; }
    nav { display: flex; flex-direction: column; gap: 4px; }
    .nav-btn {
      text-align: left;
      background: transparent;
      border: 0;
      padding: 9px 12px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
    }
    .nav-btn.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
    main { padding: 28px 32px; max-width: 1120px; width: 100%; }
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { font-size: 13px; color: var(--muted); margin-top: 2px; }
    .segmented {
      display: inline-flex;
      background: #e2e8f0;
      padding: 3px;
      border-radius: 8px;
      gap: 2px;
    }
    .seg-btn {
      border: 0;
      background: transparent;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 6px;
      color: #475569;
      cursor: pointer;
    }
    .seg-btn.active { background: var(--surface); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
    }
    .kpi-label { font-size: 12px; font-weight: 500; color: var(--muted); }
    .kpi-value { font-size: 26px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .kpi-delta { font-size: 12px; color: var(--green); font-weight: 600; margin-top: 4px; }
    .chart-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
    }
    .bars {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 14px;
      align-items: end;
      height: 180px;
      padding-top: 12px;
      border-bottom: 1px solid var(--border);
    }
    .bar-col { display: flex; flex-direction: column; align-items: center; gap: 8px; height: 100%; justify-content: flex-end; }
    .bar {
      width: 100%;
      max-width: 48px;
      background: var(--accent);
      border-radius: 6px 6px 0 0;
      transition: height 200ms ease, opacity 150ms ease;
    }
    .bar-label { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid var(--border); font-size: 13px; }
    th { color: var(--muted); font-weight: 600; font-size: 12px; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    @media (max-width: 760px) {
      .shell { grid-template-columns: 1fr; }
      aside { border-right: 0; border-bottom: 1px solid var(--border); padding: 14px 16px; }
      nav { flex-direction: row; overflow-x: auto; }
      .kpis { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside>
      <div class="brand">LedgerPulse</div>
      <nav>
        <button class="nav-btn active" onclick="switchTab('overview', this)">Overview</button>
        <button class="nav-btn" onclick="switchTab('accounts', this)">Accounts</button>
        <button class="nav-btn" onclick="switchTab('payouts', this)">Payouts</button>
      </nav>
    </aside>
    <main>
      <div class="topbar">
        <div>
          <h1 id="page-title">Revenue Overview</h1>
          <p class="subtitle">Recurring net volume across active billing cohorts</p>
        </div>
        <div class="segmented" role="group" aria-label="Time range">
          <button class="seg-btn active" onclick="setRange('30d', this)">30 Days</button>
          <button class="seg-btn" onclick="setRange('90d', this)">90 Days</button>
          <button class="seg-btn" onclick="setRange('12m', this)">12 Months</button>
        </div>
      </div>

      <section class="kpis">
        <div class="card">
          <div class="kpi-label">Net Monthly Revenue</div>
          <div class="kpi-value" id="kpi-mrr">$142,800</div>
          <div class="kpi-delta" id="kpi-mrr-delta">+14.2% vs prior period</div>
        </div>
        <div class="card">
          <div class="kpi-label">Active Subscriptions</div>
          <div class="kpi-value" id="kpi-subs">1,842</div>
          <div class="kpi-delta">+96 net new accounts</div>
        </div>
        <div class="card">
          <div class="kpi-label">Net Dollar Retention</div>
          <div class="kpi-value" id="kpi-ndr">112.4%</div>
          <div class="kpi-delta">+1.8 pts improvement</div>
        </div>
      </section>

      <section class="card" style="margin-bottom: 20px;">
        <div class="chart-header">
          <h2 style="font-size: 15px; font-weight: 600;">Collection Velocity</h2>
          <span style="font-size: 12px; color: var(--muted);" id="chart-caption">Last 6 billing intervals</span>
        </div>
        <div class="bars" id="bars"></div>
      </section>

      <section class="card">
        <h2 style="font-size: 15px; font-weight: 600; margin-bottom: 8px;">Recent Enterprise Invoices</h2>
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Plan</th>
              <th>Status</th>
              <th class="num">Amount</th>
            </tr>
          </thead>
          <tbody id="invoice-rows">
            <tr><td>Northstar Logistics</td><td>Scale Annual</td><td>Paid</td><td class="num">$14,400.00</td></tr>
            <tr><td>Kestrel BioLabs</td><td>Growth Monthly</td><td>Paid</td><td class="num">$3,250.00</td></tr>
            <tr><td>Harborline Freight</td><td>Scale Annual</td><td>Scheduled</td><td class="num">$18,900.00</td></tr>
          </tbody>
        </table>
      </section>
    </main>
  </div>

  <script>
    const datasets = {
      '30d': { mrr: '$142,800', delta: '+14.2% vs prior period', subs: '1,842', ndr: '112.4%', bars: [52, 68, 61, 78, 86, 94], labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'] },
      '90d': { mrr: '$418,650', delta: '+19.6% vs prior quarter', subs: '1,910', ndr: '114.1%', bars: [45, 58, 70, 74, 88, 96], labels: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'] },
      '12m': { mrr: '$1,640,200', delta: '+38.4% year over year', subs: '2,140', ndr: '116.8%', bars: [38, 49, 56, 69, 82, 98], labels: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'] }
    };

    function renderBars(heights, labels) {
      const container = document.getElementById('bars');
      container.innerHTML = heights.map((h, i) =>
        '<div class="bar-col"><div class="bar" style="height:' + h + '%"></div><span class="bar-label">' + labels[i] + '</span></div>'
      ).join('');
    }

    function setRange(key, btn) {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const d = datasets[key];
      document.getElementById('kpi-mrr').textContent = d.mrr;
      document.getElementById('kpi-mrr-delta').textContent = d.delta;
      document.getElementById('kpi-subs').textContent = d.subs;
      document.getElementById('kpi-ndr').textContent = d.ndr;
      renderBars(d.bars, d.labels);
    }

    function switchTab(tab, btn) {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const titles = { overview: 'Revenue Overview', accounts: 'Customer Accounts', payouts: 'Settlement Payouts' };
      document.getElementById('page-title').textContent = titles[tab];
    }

    renderBars(datasets['30d'].bars, datasets['30d'].labels);
  </script>
</body>
</html>`;

const MOBILE_HABIT_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cadence — Daily Habit Companion</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --accent: #2563eb;
      --green: #16a34a;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      padding-bottom: 84px;
    }
    header {
      padding: 20px 20px 14px;
      background: var(--card);
      border-bottom: 1px solid var(--border);
    }
    .date-line { font-size: 12px; color: var(--muted); font-weight: 500; }
    h1 { font-size: 22px; font-weight: 700; margin-top: 2px; letter-spacing: -0.02em; }
    .container { padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; }
    .summary-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .progress-num { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .progress-sub { font-size: 13px; color: var(--muted); }
    .ring-track {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: conic-gradient(var(--accent) calc(var(--pct) * 1%), #e2e8f0 0);
      display: grid;
      place-items: center;
    }
    .ring-inner {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: var(--card);
      display: grid;
      place-items: center;
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .add-row { display: flex; gap: 8px; }
    input[type="text"] {
      flex: 1;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 11px 12px;
      font-size: 14px;
      background: var(--card);
      color: var(--text);
    }
    .add-btn {
      border: 0;
      background: var(--accent);
      color: #fff;
      font-weight: 600;
      font-size: 14px;
      padding: 0 16px;
      border-radius: 10px;
      cursor: pointer;
    }
    .habit-list { display: flex; flex-direction: column; gap: 10px; }
    .habit-item {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .habit-left { display: flex; align-items: center; gap: 12px; }
    .check-btn {
      width: 26px;
      height: 26px;
      border-radius: 8px;
      border: 2px solid #cbd5e1;
      background: transparent;
      cursor: pointer;
      display: grid;
      place-items: center;
      font-size: 14px;
      color: #fff;
      flex-shrink: 0;
    }
    .check-btn.done { background: var(--green); border-color: var(--green); }
    .habit-name { font-size: 15px; font-weight: 600; }
    .habit-name.done { text-decoration: line-through; color: var(--muted); }
    .habit-meta { font-size: 12px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
    .tab-bar {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      background: var(--card);
      border-top: 1px solid var(--border);
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      padding: 10px 12px 14px;
      gap: 6px;
    }
    .tab-btn {
      border: 0;
      background: transparent;
      padding: 8px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      color: var(--muted);
      cursor: pointer;
    }
    .tab-btn.active { background: #eff6ff; color: var(--accent); }
  </style>
</head>
<body>
  <header>
    <div class="date-line">Friday · Morning Routine</div>
    <h1 id="screen-heading">Today's Cadence</h1>
  </header>

  <main class="container" id="today-view">
    <section class="summary-card">
      <div>
        <div class="progress-num" id="done-count">2 / 4</div>
        <div class="progress-sub">Completed habits today</div>
      </div>
      <div class="ring-track" id="ring" style="--pct: 50">
        <div class="ring-inner" id="ring-pct">50%</div>
      </div>
    </section>

    <form class="add-row" onsubmit="addHabit(event)">
      <input id="new-habit" type="text" placeholder="Add a daily habit..." aria-label="New habit name" />
      <button type="submit" class="add-btn">Add</button>
    </form>

    <section class="habit-list" id="habit-list"></section>
  </main>

  <main class="container" id="stats-view" style="display: none;">
    <section class="summary-card">
      <div>
        <div class="progress-num">14 days</div>
        <div class="progress-sub">Longest unbroken streak</div>
      </div>
    </section>
    <section class="summary-card">
      <div>
        <div class="progress-num">88%</div>
        <div class="progress-sub">30-day completion consistency</div>
      </div>
    </section>
  </main>

  <nav class="tab-bar" aria-label="Primary navigation">
    <button class="tab-btn active" onclick="showScreen('today', this)">Today</button>
    <button class="tab-btn" onclick="showScreen('stats', this)">Streaks</button>
    <button class="tab-btn" onclick="resetCompleted()">Reset Day</button>
  </nav>

  <script>
    let habits = [
      { id: 1, title: 'Hydrate 500ml water', schedule: '07:30 · 9 day streak', done: true },
      { id: 2, title: '20 min brisk walk', schedule: '08:00 · 5 day streak', done: true },
      { id: 3, title: 'Deep work block (90m)', schedule: '09:30 · 14 day streak', done: false },
      { id: 4, title: 'Evening journal note', schedule: '21:00 · 4 day streak', done: false }
    ];

    function render() {
      const done = habits.filter(h => h.done).length;
      const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
      document.getElementById('done-count').textContent = done + ' / ' + habits.length;
      document.getElementById('ring').style.setProperty('--pct', pct);
      document.getElementById('ring-pct').textContent = pct + '%';

      document.getElementById('habit-list').innerHTML = habits.map(h =>
        '<div class="habit-item">' +
          '<div class="habit-left">' +
            '<button class="check-btn ' + (h.done ? 'done' : '') + '" onclick="toggleHabit(' + h.id + ')" aria-label="Toggle ' + h.title + '">' +
              (h.done ? '&#10003;' : '') +
            '</button>' +
            '<div>' +
              '<div class="habit-name ' + (h.done ? 'done' : '') + '">' + h.title + '</div>' +
              '<div class="habit-meta">' + h.schedule + '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      ).join('');
    }

    function toggleHabit(id) {
      habits = habits.map(h => h.id === id ? { ...h, done: !h.done } : h);
      render();
    }

    function addHabit(e) {
      e.preventDefault();
      const input = document.getElementById('new-habit');
      const val = input.value.trim();
      if (!val) return;
      habits.unshift({ id: Date.now(), title: val, schedule: 'Custom · 1 day streak', done: false });
      input.value = '';
      render();
    }

    function resetCompleted() {
      habits = habits.map(h => ({ ...h, done: false }));
      render();
    }

    function showScreen(view, btn) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('today-view').style.display = view === 'today' ? 'flex' : 'none';
      document.getElementById('stats-view').style.display = view === 'stats' ? 'flex' : 'none';
      document.getElementById('screen-heading').textContent = view === 'today' ? "Today's Cadence" : 'Streak History';
    }

    render();
  </script>
</body>
</html>`;

const WEB_ATELIER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kanso Atelier — Architectural Objects</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Georgia, serif; background: #fafaf9; color: #1c1917; line-height: 1.6; }
    header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 20px 36px; border-bottom: 1px solid #e7e5e4;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .logo { font-weight: 700; font-size: 18px; letter-spacing: -0.02em; }
    .cart-btn {
      border: 1px solid #1c1917; background: #1c1917; color: #fff;
      padding: 8px 16px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .hero { max-width: 1080px; margin: 48px auto 36px; padding: 0 24px; }
    .hero h1 { font-size: clamp(32px, 5vw, 52px); line-height: 1.1; font-weight: 400; max-width: 16ch; }
    .hero p { font-family: -apple-system, sans-serif; color: #57534e; margin-top: 14px; max-width: 48ch; font-size: 15px; }
    .filters {
      max-width: 1080px; margin: 0 auto 24px; padding: 0 24px;
      display: flex; gap: 8px; font-family: -apple-system, sans-serif;
    }
    .filter-btn {
      border: 1px solid #d6d3d1; background: #fff; color: #44403c;
      padding: 7px 14px; border-radius: 8px; font-size: 13px; cursor: pointer;
    }
    .filter-btn.active { background: #1c1917; color: #fff; border-color: #1c1917; }
    .grid {
      max-width: 1080px; margin: 0 auto 60px; padding: 0 24px;
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px;
      font-family: -apple-system, sans-serif;
    }
    .item { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .swatch { height: 150px; border-radius: 8px; display: grid; place-items: center; font-size: 13px; color: #44403c; font-weight: 600; }
    .item-title { font-size: 16px; font-weight: 600; }
    .item-meta { font-size: 13px; color: #78716c; }
    .item-foot { display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 8px; }
    .price { font-weight: 700; font-variant-numeric: tabular-nums; }
    .add { border: 1px solid #d6d3d1; background: #fff; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .add:hover { background: #f5f5f4; }
    @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <div class="logo">Kanso Atelier</div>
    <button class="cart-btn" onclick="toggleBagSummary()">Bag (<span id="bag-count">0</span>)</button>
  </header>
  <div id="bag-banner" style="display:none;max-width:1080px;margin:16px auto 0;padding:12px 20px;background:#ffffff;border:1px solid #d6d3d1;border-radius:10px;font-family:-apple-system,sans-serif;font-size:13px;justify-content:space-between;align-items:center;">
    <span id="bag-banner-text">Your bag currently holds 0 object(s).</span>
    <button onclick="document.getElementById('bag-banner').style.display='none'" style="border:0;background:transparent;font-weight:600;cursor:pointer;">Close</button>
  </div>
  <section class="hero">
    <h1>Tactile timber and stone objects for quiet workspaces.</h1>
    <p>Small-batch desk lamps, turned ash trays, and cast brass organizers crafted in Kyoto and Copenhagen.</p>
  </section>
  <div class="filters">
    <button class="filter-btn active" onclick="filterItems('all', this)">All Objects</button>
    <button class="filter-btn" onclick="filterItems('lighting', this)">Lighting</button>
    <button class="filter-btn" onclick="filterItems('desk', this)">Deskware</button>
  </div>
  <section class="grid" id="catalog"></section>
  <script>
    const products = [
      { id: 1, name: 'Sora Task Lamp', cat: 'lighting', material: 'Brushed aluminum · 2700K', price: '$280', tint: '#e7e5e4' },
      { id: 2, name: 'Hinoki Pen Tray', cat: 'desk', material: 'Kiln-dried cypress', price: '$68', tint: '#f5f5f4' },
      { id: 3, name: 'Basalt Bookends', cat: 'desk', material: 'Honed volcanic stone', price: '$145', tint: '#d6d3d1' }
    ];
    let bagCount = 0;
    function render(filter) {
      const list = filter === 'all' ? products : products.filter(p => p.cat === filter);
      document.getElementById('catalog').innerHTML = list.map(p =>
        '<article class="item">' +
          '<div class="swatch" style="background:' + p.tint + '">' + p.cat.toUpperCase() + '</div>' +
          '<div><div class="item-title">' + p.name + '</div><div class="item-meta">' + p.material + '</div></div>' +
          '<div class="item-foot"><span class="price">' + p.price + '</span><button class="add" onclick="addToBag()">Add to bag</button></div>' +
        '</article>'
      ).join('');
    }
    function addToBag() {
      bagCount++;
      document.getElementById('bag-count').textContent = bagCount;
      document.getElementById('bag-banner-text').textContent = 'Your bag currently holds ' + bagCount + ' object(s).';
    }
    function toggleBagSummary() {
      const banner = document.getElementById('bag-banner');
      document.getElementById('bag-banner-text').textContent = 'Your bag currently holds ' + bagCount + ' object(s).';
      banner.style.display = banner.style.display === 'flex' ? 'none' : 'flex';
    }
    function filterItems(cat, btn) {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      render(cat);
    }
    render('all');
  </script>
</body>
</html>`;

const MOBILE_POMODORO_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tempo — Focus Timer</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #0f172a;
      color: #f8fafc;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 28px 20px;
    }
    .top { display: flex; justify-content: space-between; align-items: center; }
    .title { font-size: 18px; font-weight: 700; }
    .presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 20px; }
    .preset {
      border: 1px solid #334155; background: #1e293b; color: #cbd5e1;
      padding: 10px 8px; border-radius: 10px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .preset.active { background: #2563eb; border-color: #2563eb; color: #fff; }
    .dial {
      margin: 24px auto;
      width: 220px; height: 220px; border-radius: 50%;
      border: 6px solid #1e293b;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: #1e293b;
    }
    .clock { font-size: 48px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
    .mode-label { font-size: 13px; color: #94a3b8; margin-top: 6px; }
    .controls { display: flex; gap: 10px; }
    .btn {
      flex: 1; padding: 14px; border-radius: 12px; font-size: 15px; font-weight: 600; cursor: pointer; border: 0;
    }
    .primary { background: #2563eb; color: #fff; }
    .secondary { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .log { margin-top: 20px; border-top: 1px solid #1e293b; padding-top: 14px; font-size: 13px; color: #94a3b8; }
  </style>
</head>
<body>
  <div>
    <div class="top">
      <div class="title">Tempo Focus</div>
      <span style="font-size: 13px; color: #94a3b8;" id="sessions-count">2 sessions today</span>
    </div>
    <div class="presets">
      <button class="preset active" onclick="setMode(25, 'Deep Focus', this)">25 min</button>
      <button class="preset" onclick="setMode(50, 'Sprint Block', this)">50 min</button>
      <button class="preset" onclick="setMode(5, 'Short Break', this)">5 min</button>
    </div>
  </div>

  <div class="dial">
    <div class="clock" id="clock">25:00</div>
    <div class="mode-label" id="mode-label">Deep Focus</div>
  </div>

  <div>
    <div class="controls">
      <button class="btn primary" id="toggle-btn" onclick="toggleTimer()">Start</button>
      <button class="btn secondary" onclick="resetTimer()">Reset</button>
    </div>
    <div class="log">Next milestone: 45 min total focus remaining</div>
  </div>

  <script>
    let baseMinutes = 25;
    let remainingSec = 25 * 60;
    let timer = null;

    function formatClock(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return m + ':' + s;
    }

    function updateDisplay() {
      document.getElementById('clock').textContent = formatClock(remainingSec);
    }

    function setMode(mins, label, btn) {
      clearInterval(timer); timer = null;
      document.getElementById('toggle-btn').textContent = 'Start';
      document.querySelectorAll('.preset').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      baseMinutes = mins;
      remainingSec = mins * 60;
      document.getElementById('mode-label').textContent = label;
      updateDisplay();
    }

    function toggleTimer() {
      const btn = document.getElementById('toggle-btn');
      if (timer) {
        clearInterval(timer);
        timer = null;
        btn.textContent = 'Resume';
        return;
      }
      btn.textContent = 'Pause';
      timer = setInterval(() => {
        if (remainingSec > 0) {
          remainingSec--;
          updateDisplay();
        } else {
          clearInterval(timer);
          timer = null;
          btn.textContent = 'Start';
        }
      }, 1000);
    }

    function resetTimer() {
      clearInterval(timer);
      timer = null;
      remainingSec = baseMinutes * 60;
      document.getElementById('toggle-btn').textContent = 'Start';
      updateDisplay();
    }
  </script>
</body>
</html>`;

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'tpl_ledger_web',
    name: 'LedgerPulse Revenue',
    target: 'web',
    category: 'SaaS Dashboard',
    summary: 'Interactive SaaS revenue analytics dashboard with time-range switching and invoice ledger.',
    prompt: 'Build a clean SaaS revenue operations web dashboard with 30d/90d/12m time range toggles, KPI metrics, bar chart, and customer invoice table.',
    screens: 3,
    html: WEB_REVENUE_HTML,
  },
  {
    id: 'tpl_cadence_mobile',
    name: 'Cadence Habit Tracker',
    target: 'mobile',
    category: 'Productivity Mobile',
    summary: 'Mobile-first daily habit tracker with live completion ring, quick-add input, and bottom tab navigation.',
    prompt: 'Build a mobile habit tracker app with progress ring, interactive checklists, add-habit form, and bottom tabs for Today and Streaks.',
    screens: 2,
    html: MOBILE_HABIT_HTML,
  },
  {
    id: 'tpl_kanso_web',
    name: 'Kanso Atelier Store',
    target: 'web',
    category: 'Editorial Commerce',
    summary: 'Minimalist architectural objects storefront with category filters and interactive shopping bag.',
    prompt: 'Create an editorial storefront web app for minimalist deskware and lighting with category filters and live bag counter.',
    screens: 2,
    html: WEB_ATELIER_HTML,
  },
  {
    id: 'tpl_tempo_mobile',
    name: 'Tempo Focus Timer',
    target: 'mobile',
    category: 'Utility Mobile',
    summary: 'Dark-surface mobile Pomodoro timer with 25/50/5 minute presets and live countdown controls.',
    prompt: 'Build a dark-mode mobile Pomodoro focus timer app with duration presets and start, pause, and reset controls.',
    screens: 1,
    html: MOBILE_POMODORO_HTML,
  },
];
