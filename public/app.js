/* CF AI Demo · 前端逻辑 · M3 升级版
 * 5 大震撼手法接 CDN 依赖：
 *   - Chart.js 4.4.1（scatter + observe dashboard）
 *   - CountUp.js 2.8.0（累计省钱仪表数字滚动）
 * 新增：
 *   - "思考中…" 5s 后自动出现，progress bar 变速
 *   - 代码对比折叠面板（HTML 已有，无 JS）
 *   - 高级模式 KV 计数 + confirm modal + 真演 placeholder
 */

// ═══════ 全局状态 ═══════
const state = {
  currentPrompt: "",
  selectedModel: "deepseek/deepseek-v4-flash:free",
  totalSaved: 0,
  cacheHits: 0,
  totalRequests: 0,
  sessionId: crypto.randomUUID(),
};

const PREVIEW_MODELS = new Set(["anthropic/claude-sonnet-4.6", "openai/gpt-5"]);

// ═══════ 工具 ═══════
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const fmtUSD = (n) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
const fmtMs = (n) => `${Math.round(n)}ms`;
const fmtPct = (n) => `${Math.round(n * 100)}%`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();

// ═══════ console log ═══════
const consoleLog = $("#console-log");
function log(level, text) {
  const div = document.createElement("div");
  div.className = `console-line ${level}`;
  const ts = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  div.innerHTML = `<span class="ts">[${ts}]</span>${text}`;
  consoleLog.appendChild(div);
  consoleLog.scrollTop = consoleLog.scrollHeight;
}
$("#console-clear").addEventListener("click", () => (consoleLog.innerHTML = ""));

// ═══════ tab 切换 ═══════
$$(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    $$(".tab").forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    $$(".panel").forEach((p) => p.classList.toggle("is-active", p.dataset.panel === tab));
    if (tab === "observe") loadObservability();
    if (tab === "edge" && $("#edge-cf-latency").textContent === "—") runEdgeDemo();
  });
});

// ═══════ chips + model picker ═══════
$$(".chip").forEach((c) =>
  c.addEventListener("click", () => {
    $("#prompt-input").value = c.dataset.prompt;
    state.currentPrompt = c.dataset.prompt;
  }),
);
$("#prompt-input").addEventListener("input", (e) => (state.currentPrompt = e.target.value));
$("#model-select").addEventListener("change", (e) => {
  state.selectedModel = e.target.value;
  if (PREVIEW_MODELS.has(state.selectedModel)) {
    log("info", `选 [预览模式] ${state.selectedModel} · 底层实际打 deepseek-v4-flash:free`);
  }
});

// ═══════ CountUp.js 仪表数字滚动 ═══════
let savedCountUp = null;
function initSavedCountUp(initial) {
  if (typeof CountUp === "undefined" || !CountUp.CountUp) {
    // CDN 还没加载完，fallback 直接写
    $("#saved").textContent = initial.toFixed(2);
    return;
  }
  savedCountUp = new CountUp.CountUp("saved", initial, {
    decimalPlaces: 2,
    duration: 1.0,
    useEasing: true,
    easingFn: (t, b, c, d) => {
      const p = t / d;
      return c * (1 - Math.pow(1 - p, 3)) + b;
    },
  });
  if (!savedCountUp.error) savedCountUp.start();
  else $("#saved").textContent = initial.toFixed(2);
}
function updateSaved(toValue) {
  if (savedCountUp && !savedCountUp.error) {
    savedCountUp.update(toValue);
  } else {
    $("#saved").textContent = toValue.toFixed(2);
  }
  $("#saved").parentElement.classList.add("flash");
  setTimeout(() => $("#saved").parentElement.classList.remove("flash"), 800);
}

function updateMeters({ savedDelta = 0, cacheHit = false } = {}) {
  state.totalRequests += 1;
  if (cacheHit) state.cacheHits += 1;
  if (savedDelta > 0) {
    state.totalSaved += savedDelta;
    updateSaved(state.totalSaved);
  }
  $("#hit-rate").textContent =
    state.totalRequests > 0 ? fmtPct(state.cacheHits / state.totalRequests) : "0%";
  $("#req-count").textContent = String(state.totalRequests);
}

// ═══════ Chart.js · scatter（延迟散点） ═══════
let scatterChart = null;
function initScatterChart() {
  if (typeof Chart === "undefined") return;
  const ctx = $("#scatter-chart")?.getContext("2d");
  if (!ctx) return;
  scatterChart = new Chart(ctx, {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "CF AI Gateway",
          data: [],
          backgroundColor: "rgba(4,120,87,0.7)",
          borderColor: "#047857",
          pointRadius: 5,
          pointHoverRadius: 7,
        },
        {
          label: "OpenRouter 直连",
          data: [],
          backgroundColor: "rgba(194,65,12,0.7)",
          borderColor: "#c2410c",
          pointRadius: 5,
          pointHoverRadius: 7,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: {
          title: { display: true, text: "延迟 (ms)" },
          min: 0,
          suggestedMax: 1500,
          grid: { color: "rgba(0,0,0,0.04)" },
        },
        y: {
          title: { display: true, text: "请求序号" },
          beginAtZero: true,
          grid: { color: "rgba(0,0,0,0.04)" },
        },
      },
      plugins: {
        legend: { position: "top", labels: { boxWidth: 8, padding: 12 } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.x}ms`,
          },
        },
      },
    },
  });
}
function addScatter(route, latencyMs) {
  if (!scatterChart) return;
  const datasetIdx = route === "cf" ? 0 : 1;
  const seriesLen = scatterChart.data.datasets[datasetIdx].data.length + 1;
  scatterChart.data.datasets[datasetIdx].data.push({ x: latencyMs, y: seriesLen });
  scatterChart.update("none");
}

// ═══════ Chart.js · observe dashboard 真数据（M5） ═══════
const observeCharts = {};   // { timeline, scatter, endpoint, model } → Chart instance
let observeLoaded = false;

const ENDPOINT_COLOR = {
  "cache-demo":    "#0e7490",
  "choice-b":      "#6d28d9",
  "edge-demo":     "#047857",
  "routing-demo":  "#c2410c",
  "advanced-ds":   "#b91c1c",
  "advanced-mimo": "#a16207",
};

async function loadObservability(force = false) {
  if (!force && observeLoaded) return;     // 第一次切 tab 触发；用户点刷新 force=true
  observeLoaded = true;
  try {
    const res = await fetch("/api/observability");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderObservability(data);
  } catch (e) {
    log("down", `✗ observability 加载失败：${e.message}`);
    $("#observe-empty").hidden = false;
    $("#observe-empty").querySelector("h3").textContent = "❗ 加载失败";
    $("#observe-empty").querySelector("p").textContent = e.message;
    $("#observe-charts").hidden = true;
  }
}

function renderObservability(data) {
  const empty = data.is_empty;
  $("#observe-empty").hidden = !empty;
  $("#observe-charts").hidden = empty;

  // KPI 4 联
  const o = data.last_24h;
  $("#kpi-total").textContent = String(o.total_requests);
  $("#kpi-cache-rate").textContent = empty ? "—" : fmtPct(o.cache_hit_rate);
  $("#kpi-error-rate").textContent = empty ? "—" : fmtPct(o.error_rate);
  $("#kpi-avg-latency").textContent = empty ? "—" : `${o.avg_latency_ms}ms`;

  if (empty) return;

  buildObserveTimeline(data.timeline);
  buildObserveScatter(data.latency_scatter);
  buildObserveEndpoint(o.by_endpoint);
  buildObserveModel(o.by_model);
}

function destroyChart(name) {
  if (observeCharts[name]) {
    observeCharts[name].destroy();
    delete observeCharts[name];
  }
}

function buildObserveTimeline(timeline) {
  const ctx = $("#observe-chart-timeline")?.getContext("2d");
  if (!ctx) return;
  destroyChart("timeline");
  const labels = timeline.map((r) => r.hour.slice(11));   // "HH"
  observeCharts.timeline = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        { label: "总请求", data: timeline.map((r) => r.requests),  borderColor: "#0e7490", backgroundColor: "rgba(14,116,144,0.1)", fill: true, tension: 0.35, pointRadius: 2 },
        { label: "缓存命中", data: timeline.map((r) => r.cache_hits), borderColor: "#047857", backgroundColor: "rgba(4,120,87,0.1)",  fill: true, tension: 0.35, pointRadius: 2 },
        { label: "错误",   data: timeline.map((r) => r.errors),     borderColor: "#b91c1c", backgroundColor: "rgba(185,28,28,0.08)",  fill: true, tension: 0.35, pointRadius: 2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 8, padding: 10, font: { size: 11 } } } },
      scales: { x: { ticks: { font: { size: 10 } } }, y: { beginAtZero: true, ticks: { font: { size: 10 } } } },
    },
  });
}

function buildObserveScatter(points) {
  const ctx = $("#observe-chart-scatter")?.getContext("2d");
  if (!ctx) return;
  destroyChart("scatter");

  // 按 endpoint 拆 dataset，颜色映射用 ENDPOINT_COLOR
  const byEp = {};
  for (const p of points) {
    if (!byEp[p.endpoint]) byEp[p.endpoint] = [];
    byEp[p.endpoint].push({ x: p.ts, y: p.latency_ms, cache_hit: p.cache_hit, status: p.status });
  }
  const datasets = Object.entries(byEp).map(([ep, data]) => ({
    label: ep,
    data,
    backgroundColor: ENDPOINT_COLOR[ep] || "#6b7280",
    pointRadius: 4,
    pointHoverRadius: 6,
  }));

  observeCharts.scatter = new Chart(ctx, {
    type: "scatter",
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: "时间（最近 24h）" },
          ticks: {
            font: { size: 10 },
            callback: (v) => new Date(v).toLocaleTimeString("zh-CN", { hour12: false, hour: "2-digit", minute: "2-digit" }),
          },
        },
        y: { title: { display: true, text: "延迟 ms" }, beginAtZero: true, ticks: { font: { size: 10 } } },
      },
      plugins: {
        legend: { position: "top", labels: { boxWidth: 8, padding: 8, font: { size: 10 } } },
        tooltip: {
          callbacks: {
            label: (c) => {
              const p = c.raw;
              const d = new Date(p.x).toLocaleTimeString("zh-CN", { hour12: false });
              return `${c.dataset.label}@${d} · ${p.y}ms · ${p.status}${p.cache_hit ? " ⚡HIT" : ""}`;
            },
          },
        },
      },
    },
  });
}

function buildObserveEndpoint(rows) {
  const ctx = $("#observe-chart-endpoint")?.getContext("2d");
  if (!ctx) return;
  destroyChart("endpoint");
  const labels = rows.map((r) => r.endpoint);
  observeCharts.endpoint = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "请求数",
          data: rows.map((r) => r.count),
          backgroundColor: labels.map((l) => ENDPOINT_COLOR[l] || "#6b7280"),
        },
        {
          label: "平均延迟 (ms)",
          data: rows.map((r) => r.avg_latency_ms),
          backgroundColor: "rgba(107,114,128,0.4)",
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { position: "top", labels: { boxWidth: 8, padding: 8, font: { size: 10 } } } },
      scales: {
        x: { beginAtZero: true, ticks: { font: { size: 10 } } },
        y: { ticks: { font: { size: 11 } } },
        y1: { display: false },
      },
    },
  });
}

function buildObserveModel(rows) {
  const ctx = $("#observe-chart-model")?.getContext("2d");
  if (!ctx) return;
  destroyChart("model");
  observeCharts.model = new Chart(ctx, {
    type: "bar",
    data: {
      labels: rows.map((r) => r.model),
      datasets: [
        { label: "请求数", data: rows.map((r) => r.count), backgroundColor: "#0e7490" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { font: { size: 10 } } },
        y: { ticks: { font: { size: 10 }, callback: function (v) {
          const lbl = this.getLabelForValue(v);
          return lbl.length > 28 ? lbl.slice(0, 25) + "…" : lbl;
        } } },
      },
    },
  });
}

// ═══════ progress bar（含"思考中"5s 升级） ═══════
function runProgressBar(card, barEl, estimateMs, abort) {
  return new Promise((resolve) => {
    barEl.style.width = "0";
    card.classList.remove("thinking");
    const start = now();
    const tick = setInterval(() => {
      if (abort.done) {
        clearInterval(tick);
        barEl.style.width = "100%";
        card.classList.remove("thinking");
        resolve();
        return;
      }
      const elapsed = now() - start;
      // 0-5s 按 estimate 走；超过 5s 进入"思考中"，进度变速 + 状态切换
      if (elapsed >= 5000 && !card.classList.contains("thinking")) {
        card.classList.add("thinking");
        const statusEl = card.querySelector(".route-status");
        if (statusEl) {
          statusEl.dataset.status = "thinking";
          statusEl.textContent = "🧠 思考中…";
        }
      }
      const pct =
        elapsed < estimateMs
          ? (elapsed / estimateMs) * 88   // 88% 前正常推进
          : 88 + Math.min(11, (elapsed - estimateMs) / 1000); // 之后慢爬到 99%
      barEl.style.width = `${Math.min(99, pct)}%`;
    }, 50);
  });
}

// ═══════ ① Response Cache demo ═══════
async function runCacheDemo() {
  const prompt = ($("#prompt-input").value || "").trim();
  if (!prompt) {
    log("down", "✗ 请先输入 prompt 或选一个预设场景");
    return;
  }
  state.currentPrompt = prompt;
  const submitBtn = $("#submit");
  submitBtn.disabled = true;

  // reset UI
  ["cf", "or"].forEach((r) => {
    $(`[data-field="${r}-latency"]`).textContent = "—";
    $(`[data-field="${r}-cost"]`).textContent = "—";
    $(`[data-field="${r}-cache"]`).textContent = "—";
    $(`[data-field="${r}-text"]`).textContent = "—";
    const status = $(`#${r}-card .route-status`);
    status.dataset.status = "live";
    status.textContent = "🔄 LIVE";
    $(`#${r}-card`).classList.remove("cache-hit", "thinking");
  });
  $$(".preview-banner").forEach((b) => b.remove());

  log("info", `→ 提交 prompt："${prompt.slice(0, 40)}${prompt.length > 40 ? "…" : ""}" · model=${state.selectedModel}`);

  const isPreview = PREVIEW_MODELS.has(state.selectedModel);
  const cfAbort = { done: false };
  const orAbort = { done: false };
  runProgressBar($("#cf-card"), $("#cf-card .progress-bar"), 1500, cfAbort);
  runProgressBar($("#or-card"), $("#or-card .progress-bar"), 3500, orAbort);

  const [cfRes, orRes] = await Promise.all([
    fetchJson("/api/cache-demo", {
      prompt,
      route: "cf",
      session_id: state.sessionId,
      model: state.selectedModel,
      preview: isPreview,
    }),
    fetchJson("/api/cache-demo", {
      prompt,
      route: "or",
      session_id: state.sessionId,
      model: state.selectedModel,
      preview: isPreview,
    }),
  ]);

  cfAbort.done = true;
  orAbort.done = true;

  renderRouteCard("cf", cfRes);
  renderRouteCard("or", orRes);

  // 缓存命中光晕 + 累计省钱
  if (cfRes.ok && cfRes.cache_hit) {
    $("#cf-card").classList.add("cache-hit");
    log("ok", `⚡ CF 缓存命中 · ${fmtMs(cfRes.latency_ms)} · $0.00 · 0 token`);
    const saved = orRes.ok ? orRes.cost_usd : 0.012;
    updateMeters({ savedDelta: saved, cacheHit: true });
  } else if (cfRes.ok) {
    log("ok", `✓ CF · ${fmtMs(cfRes.latency_ms)} · ${fmtUSD(cfRes.cost_usd)}`);
    updateMeters({ cacheHit: false });
  } else {
    log("down", `✗ CF · ${cfRes.error}`);
  }
  if (orRes.ok) {
    log("info", `· OR · ${fmtMs(orRes.latency_ms)} · ${fmtUSD(orRes.cost_usd)}`);
  } else {
    log("down", `✗ OR · ${orRes.error}`);
  }

  // Choice B banner
  if (cfRes.ok && cfRes.preview_mode) {
    const tpl = $("#preview-banner-tpl").content.cloneNode(true);
    $("#cf-card").prepend(tpl);
  }

  // 散点
  if (cfRes.ok) addScatter("cf", cfRes.latency_ms);
  if (orRes.ok) addScatter("or", orRes.latency_ms);

  submitBtn.disabled = false;
  submitBtn.textContent = "再提交一次（看缓存）▶";
}

async function fetchJson(url, body) {
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!resp.ok) return { ok: false, error: data?.error?.message || `HTTP ${resp.status}` };
    return { ok: true, ...data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function renderRouteCard(route, res) {
  if (!res.ok) {
    $(`[data-field="${route}-text"]`).textContent = `❗ ${res.error}`;
    const status = $(`#${route}-card .route-status`);
    status.dataset.status = "error";
    status.textContent = "⚠ 上游错误";
    return;
  }
  $(`[data-field="${route}-latency"]`).textContent = fmtMs(res.latency_ms);
  $(`[data-field="${route}-cost"]`).textContent = fmtUSD(res.cost_usd);
  $(`[data-field="${route}-cache"]`).textContent = res.cache_hit ? "⚡ HIT" : "MISS";
  $(`[data-field="${route}-text"]`).textContent = res.text;
  const status = $(`#${route}-card .route-status`);
  if (res.cache_hit) {
    status.dataset.status = "hit";
    status.textContent = "⚡ HIT · $0.00";
  } else {
    status.dataset.status = "done";
    status.textContent = "✓ 完成";
  }
}

$("#submit").addEventListener("click", runCacheDemo);

// ═══════ ② BYOK 计算器 ═══════
const slider = $("#byok-slider");
const OR_FEE_RATE = 0.055;
function updateByok(budget) {
  $("#byok-budget").textContent = `$${budget.toLocaleString("en-US")}`;
  $("#byok-vendor").textContent = `$${budget.toLocaleString("en-US")}`;
  $("#byok-cf").textContent = `$${budget.toLocaleString("en-US")}`;
  const orTotal = Math.round(budget * (1 + OR_FEE_RATE));
  $("#byok-or").textContent = `$${orTotal.toLocaleString("en-US")}`;

  const maxBudget = 1_000_000;
  const baselinePct = Math.min(95, (budget / maxBudget) * 95);
  const orPct = Math.min(99, (orTotal / maxBudget) * 95);
  $$(".byok-bar.baseline")[0].style.width = `${baselinePct}%`;
  $$(".byok-bar.cf-fill")[0].style.width = `${baselinePct}%`;
  $$(".byok-bar.or-fill")[0].style.width = `${orPct}%`;

  const saved = orTotal - budget;
  $("#byok-saved").textContent = `$${saved.toLocaleString("en-US")}`;
  $("#byok-saved-yearly").textContent = `≈ 一年省 $${(saved * 12).toLocaleString("en-US")}`;
}
slider.addEventListener("input", (e) => updateByok(parseInt(e.target.value, 10)));
updateByok(10000);

// ═══════ ③ Dynamic Routing simulate ═══════
$("#routing-simulate").addEventListener("click", async () => {
  const btn = $("#routing-simulate");
  btn.disabled = true;

  ["cf", "or"].forEach((r) => {
    $(`#${r}-routing-pill`).dataset.status = "ok";
    $(`#${r}-routing-pill`).textContent = "就绪";
  });

  const res = await fetchJson("/api/routing-demo/simulate", { session_id: state.sessionId });
  if (!res.ok) {
    log("down", `✗ routing simulate · ${res.error}`);
    btn.disabled = false;
    return;
  }

  const t0 = res.events[0].ts;
  for (const ev of res.events) {
    const delay = ev.ts - t0 - (now() - performance.timeOrigin);
    await sleep(Math.max(0, delay));
    applyRoutingEvent(ev);
  }
  btn.disabled = false;
});

function applyRoutingEvent(ev) {
  const pill = ev.route === "cf" ? $("#cf-routing-pill") : $("#or-routing-pill");
  pill.dataset.status = ev.status;
  const labelMap = {
    ok: `✓ ${ev.vendor} ${ev.latency_ms ? fmtMs(ev.latency_ms) : ""}`,
    down: `⚠ ${ev.vendor} 不可用`,
    fallback: `↳ → ${ev.vendor} ${ev.latency_ms ? fmtMs(ev.latency_ms) : ""}`,
    "5xx": `✗ 5xx · ${ev.vendor}`,
  };
  pill.textContent = labelMap[ev.status] || ev.status;

  const logLevel = ev.status === "ok" ? "ok" : ev.status === "fallback" ? "fallback" : "down";
  const sym = { ok: "✓", down: "⚠", fallback: "↳", "5xx": "✗" }[ev.status];
  const ltext = ev.latency_ms ? ` · ${fmtMs(ev.latency_ms)}` : "";
  const etext = ev.error ? ` · ${ev.error}` : "";
  log(logLevel, `${sym} ${ev.route.toUpperCase()} · ${ev.vendor}${ltext}${etext}`);

  if (ev.latency_ms && (ev.status === "ok" || ev.status === "fallback")) {
    addScatter(ev.route, ev.latency_ms);
  }
}

// ═══════ ④ 边缘推理 ═══════
async function runEdgeDemo() {
  const prompt = ($("#prompt-input").value || "用一句话说边缘推理").trim();
  ["cf", "or"].forEach((r) => {
    $(`#edge-${r}-latency`).textContent = "—";
    $(`#edge-${r}-text`).textContent = "—";
  });
  $("#edge-winner").classList.add("muted");
  $("#edge-winner").textContent = "🔄 同时跑两路 …";

  const cfAbort = { done: false };
  const orAbort = { done: false };
  // edge tab 用各自独立卡的 progress（这里直接用 progress-bar）
  const cfBar = $("#edge-cf-bar");
  const orBar = $("#edge-or-bar");
  const cfCard = cfBar.closest(".route-card");
  const orCard = orBar.closest(".route-card");
  runProgressBar(cfCard, cfBar, 1200, cfAbort);
  runProgressBar(orCard, orBar, 3200, orAbort);

  const res = await fetchJson("/api/edge-demo", { prompt, session_id: state.sessionId });
  cfAbort.done = true;
  orAbort.done = true;

  if (!res.ok) {
    $("#edge-winner").textContent = `✗ ${res.error}`;
    log("down", `✗ edge-demo · ${res.error}`);
    return;
  }

  $("#edge-cf-latency").textContent = fmtMs(res.cf.latency_ms);
  $("#edge-cf-text").textContent = res.cf.text;
  $("#edge-cf-region").textContent = res.cf.edge_region;
  $("#edge-or-latency").textContent = fmtMs(res.or.latency_ms);
  $("#edge-or-text").textContent = res.or.text;
  $("#edge-or-provider").textContent = res.or.provider;
  $("#edge-region").textContent = `边缘节点：${res.cf.edge_region}`;

  const diff = res.or.latency_ms - res.cf.latency_ms;
  if (diff > 0) {
    const pct = Math.round((diff / res.or.latency_ms) * 100);
    $("#edge-winner").classList.remove("muted");
    $("#edge-winner").textContent = `CF 比 OR 快 ${fmtMs(diff)} · 减少 ${pct}% 延迟`;
  } else {
    $("#edge-winner").textContent = `两路相当（CF ${fmtMs(res.cf.latency_ms)} · OR ${fmtMs(res.or.latency_ms)}）`;
  }

  addScatter("cf", res.cf.latency_ms);
  addScatter("or", res.or.latency_ms);

  log("ok", `✓ Edge CF · ${fmtMs(res.cf.latency_ms)} @ ${res.cf.edge_region}`);
  log("info", `· Edge OR · ${fmtMs(res.or.latency_ms)} via ${res.or.provider}`);
}

// ═══════ 高级模式 · KV 计数 + confirm modal ═══════
const modal = {
  el: $("#modal-backdrop"),
  vendor: $("#modal-vendor"),
  remaining: $("#modal-remaining"),
  open(vendor, remaining) {
    this.vendor.textContent = vendor === "ds" ? "DeepSeek" : "MiMo";
    this.remaining.textContent = String(remaining);
    this.el.hidden = false;
    return new Promise((resolve) => {
      const onConfirm = () => {
        cleanup();
        resolve(true);
      };
      const onCancel = () => {
        cleanup();
        resolve(false);
      };
      const cleanup = () => {
        this.el.hidden = true;
        $("#modal-confirm").removeEventListener("click", onConfirm);
        $("#modal-cancel").removeEventListener("click", onCancel);
      };
      $("#modal-confirm").addEventListener("click", onConfirm);
      $("#modal-cancel").addEventListener("click", onCancel);
    });
  },
};

async function refreshAdvancedQuota() {
  const res = await fetch("/api/advanced/quota").then((r) => r.json()).catch(() => null);
  if (!res) return;
  $("#advanced-ds-remaining").textContent = String(res.ds.remaining);
  $("#advanced-ds-limit").textContent = String(res.ds.limit);
  $("#advanced-mimo-remaining").textContent = String(res.mimo.remaining);
  $("#advanced-mimo-limit").textContent = String(res.mimo.limit);
  $("#advanced-ds-btn").disabled = res.ds.remaining <= 0;
  $("#advanced-mimo-btn").disabled = res.mimo.remaining <= 0;
}

async function runAdvancedDemo(vendor) {
  const remainingEl = vendor === "ds" ? $("#advanced-ds-remaining") : $("#advanced-mimo-remaining");
  const remaining = parseInt(remainingEl.textContent, 10) || 0;
  if (remaining <= 0) return;

  const confirmed = await modal.open(vendor, remaining);
  if (!confirmed) {
    log("info", `· 高级模式 · ${vendor} 真演已取消`);
    return;
  }

  const prompt = $("#prompt-input").value || "用一句话介绍你自己";
  const res = await fetchJson(`/api/advanced/${vendor}`, { prompt, session_id: state.sessionId });
  await refreshAdvancedQuota();

  const result = $("#advanced-result");
  result.hidden = false;
  if (!res.ok) {
    result.classList.add("simulated");
    result.textContent = `✗ ${res.error}`;
    log("down", `✗ 高级模式 ${vendor} · ${res.error}`);
    return;
  }
  result.classList.toggle("simulated", res.simulated);
  const tag = res.simulated ? "🟣 模拟（key 未配置）" : "✓ 真演";
  result.textContent = `${tag} · ${fmtMs(res.latency_ms)} · 今日剩余 ${res.remaining}/${res.limit}\n\n${res.text}`;
  log(res.simulated ? "info" : "ok", `${res.simulated ? "·" : "✓"} 高级模式 ${vendor} · ${res.simulated ? "模拟" : "真演"} · 剩余 ${res.remaining}/${res.limit}`);
}

$$(".btn-advanced").forEach((btn) => {
  btn.addEventListener("click", () => runAdvancedDemo(btn.dataset.vendor));
});

// observe tab 刷新按钮
$("#observe-refresh")?.addEventListener("click", () => loadObservability(true));

// ═══════ 启动 ═══════
window.addEventListener("DOMContentLoaded", async () => {
  // 等 CDN（Chart.js + CountUp.js）defer 脚本加载完
  // 用 requestIdleCallback fallback 到 setTimeout
  const start = () => {
    try { initScatterChart(); } catch (e) { console.warn("scatter init failed:", e); }
    refreshAdvancedQuota();
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });

  // 拉初始 stats
  try {
    const stats = await fetch("/api/stats").then((r) => r.json());
    state.totalSaved = stats.total_saved_usd ?? 0;
    state.cacheHits = stats.cache_hits ?? 0;
    state.totalRequests = stats.total_requests ?? 0;
    initSavedCountUp(state.totalSaved);
    if (typeof stats.cache_hit_rate === "number") $("#hit-rate").textContent = fmtPct(stats.cache_hit_rate);
    if (typeof stats.total_requests === "number") $("#req-count").textContent = String(stats.total_requests);
    log("info", `· session 启动 · sessionId=${state.sessionId.slice(0, 8)}…`);
  } catch (err) {
    log("down", `✗ stats 加载失败：${err.message}`);
  }
});
