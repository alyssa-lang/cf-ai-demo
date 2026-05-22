/* CF AI Demo · 前端逻辑 · v3
 * 双下拉 + catalog 驱动 · 删除 5/day 配额 · 5 路径计费联动
 *
 * CDN 依赖：Chart.js 4.4.1 · CountUp.js 2.8.0
 */

import {
  OR_MODELS, CF_MODELS, OR_GROUPS, CF_GROUPS,
  calcBillingPaths, cfStackToBillingKey, FREE_REQ_PER_MONTH,
  BILLING_GROUPS, BILLING_PATH_INFO,
} from "/catalog.js?v=12";

// d3-geo + topojson 真实世界地图（Natural Earth 投影）
import * as d3geo from "https://esm.sh/d3-geo@3";
import { feature as topojsonFeature } from "https://esm.sh/topojson-client@3";

// ═══════ 全局状态 ═══════
const state = {
  currentPrompt: "",
  orModel: "deepseek/deepseek-v4-flash:free",
  cfStack: "aig-wai",
  cfModel: "@cf/meta/llama-3.1-8b-instruct",
  monthlyReq: 500_000,
  totalSaved: 0,
  cacheHits: 0,
  totalRequests: 0,
  sessionId: crypto.randomUUID(),
};

// catalog 查询助手
const findOrModel = (id) => OR_MODELS.find((m) => m.id === id) || OR_MODELS[0];
const findCfEntry = (id) => CF_MODELS.find((m) => m.id === id) || CF_MODELS[0];

// ═══════ 工具 ═══════
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const fmtUSD = (n) => n == null ? "—" : `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
const fmtUSDLarge = (n) => n == null ? "—" : (n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${n.toFixed(2)}`);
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
    if (tab === "edge") renderEdgeMapDecoration();   // 切到 edge tab 就画 CF 节点底图（懒渲染）
    if (tab === "byok") maybeForcePaidOrForBilling();
  });
});

// ═══════ chips + 双下拉 ═══════
$$(".chip").forEach((c) =>
  c.addEventListener("click", () => {
    $("#prompt-input").value = c.dataset.prompt;
    state.currentPrompt = c.dataset.prompt;
  }),
);
$("#prompt-input").addEventListener("input", (e) => (state.currentPrompt = e.target.value));

// ② 计费 tab 兜底：进入时如果 OR 是 free 模型，自动切到付费让滑块能算出真账单
function maybeForcePaidOrForBilling() {
  if (!state.orModel || !state.orModel.endsWith(":free")) return;
  const fallback = "openai/gpt-5";  // 付费默认 · 与 catalog 一致
  const target = OR_MODELS.find((m) => m.id === fallback);
  if (!target) return;
  state.orModel = fallback;
  const sel = $("#or-model-select");
  if (sel) sel.value = fallback;
  updateCardSpecs();
  renderBillingChart();
  showBillingToast(`💡 已自动切到 <code>${fallback}</code> 用作计费对比（free 模型 token 单价 $0 算不出账单差）· 其他 tab 仍然不影响`);
}

function showBillingToast(html) {
  let t = $("#billing-toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "billing-toast";
    t.className = "billing-toast";
    document.body.appendChild(t);
  }
  t.innerHTML = html;
  t.classList.add("is-visible");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("is-visible"), 5500);
}

function populateSelect(selectEl, models, groups, defaultId) {
  const byGroup = {};
  models.forEach((m) => {
    (byGroup[m.group] ||= []).push(m);
  });
  selectEl.innerHTML = "";
  Object.keys(groups).forEach((g) => {
    if (!byGroup[g]) return;
    const og = document.createElement("optgroup");
    og.label = `▌ ${groups[g]}`;   // ▌ 加在前面让 group title 视觉上更突出
    byGroup[g].forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      // real=true 加 ✅，real=false 加 ❌（"路径示意"已通过 label 自带 "(mock)" 或 banner 表达）
      const mark = m.real === false ? " ❌" : " ✅";
      opt.textContent = m.label + mark;
      if (m.id === defaultId) opt.selected = true;
      og.appendChild(opt);
    });
    selectEl.appendChild(og);
  });
}

const orSelect = $("#or-model-select");
const cfSelect = $("#cf-model-select");
populateSelect(orSelect, OR_MODELS, OR_GROUPS, state.orModel);
populateSelect(cfSelect, CF_MODELS, CF_GROUPS, state.cfModel);

orSelect.addEventListener("change", (e) => {
  state.orModel = e.target.value;
  updateCardSpecs();
  renderBillingChart();
  log("info", `· OR 侧切到 ${state.orModel}`);
});

cfSelect.addEventListener("change", (e) => {
  const id = e.target.value;
  const entry = findCfEntry(id);
  state.cfModel = id;
  state.cfStack = entry.stack;
  updateCardSpecs();
  renderBillingChart();
  log("info", `· CF 侧切到 ${entry.label}（stack=${entry.stack}）`);
});

function updateCardSpecs() {
  const or = findOrModel(state.orModel);
  const cf = findCfEntry(state.cfModel);

  // Cache tab CF 卡片 spec 行
  const cfStackEl = $("#cf-card-stack");
  const cfModelEl = $("#cf-card-model");
  const cfRouteEl = $("#cf-card-route");
  const cfTaglineEl = $("#cf-card-tagline");
  if (cfStackEl) {
    cfStackEl.textContent = ({
      "aig-wai":     "AI Gateway → Workers AI（托管模型）",
      "aig-mimo":    "AI Gateway → BYOK · Custom Provider",
      "aig-ds":      "AI Gateway → BYOK · Built-in (DeepSeek)",
      "aig-builtin": "AI Gateway → BYOK · Built-in（key 未配 · mock）",
    })[cf.stack];
  }
  if (cfModelEl) cfModelEl.textContent = cf.id;
  if (cfRouteEl) {
    cfRouteEl.textContent = ({
      "aig-wai":     "/{acc}/cf-ai-demo-main/compat/chat/completions",
      "aig-mimo":    "/{acc}/cf-ai-demo-main/custom-mimo/v1/chat/completions",
      "aig-ds":      "/{acc}/cf-ai-demo-main/deepseek/v1/chat/completions",
      "aig-builtin": "/{acc}/cf-ai-demo-main/<vendor>/v1/...",
    })[cf.stack];
  }
  if (cfTaglineEl) {
    cfTaglineEl.textContent = cf.real ? "CF 全栈 · 真调用" : "AIG 路径示意 · 未真调用";
  }

  // Cache tab OR 卡片 spec 行
  const orCardModel = $("#or-card-model");
  if (orCardModel) orCardModel.textContent = or.id;

  // Banner（如还存在）
  const banner = $("#vs-banner-model");
  if (banner) banner.textContent = `${cf.label} ｜ ${or.label}`;

  // Edge tab 不联动 cache 下拉 —— Edge tab 固化跑 70b 双边对照，
  // 不被 cache tab 选择覆盖（避免后端实际跑 70b、前端 label 显示其他模型的串台）
}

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

// 累计延迟散点已删（v=12）· 保留 noop addScatter 兼容旧调用点
function addScatter() {}

// ═══════ Chart.js · observe dashboard 真数据（M5） ═══════
const observeCharts = {};   // { timeline, scatter, endpoint, model } → Chart instance
let observeLoaded = false;

const ENDPOINT_COLOR = {
  "cache-demo":    "#6b7280",
  "choice-b":      "#374151",
  "edge-demo":     "#047857",
  "routing-demo":  "#c2410c",
  "advanced-ds":   "#b91c1c",
  "advanced-mimo": "#374151",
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
        { label: "总请求", data: timeline.map((r) => r.requests),  borderColor: "#6b7280", backgroundColor: "rgba(14,116,144,0.1)", fill: true, tension: 0.35, pointRadius: 2 },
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
        { label: "请求数", data: rows.map((r) => r.count), backgroundColor: "#6b7280" },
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
    const warn = $("#prompt-warning");
    const input = $("#prompt-input");
    if (warn) warn.hidden = false;
    if (input) {
      input.classList.add("is-error");
      input.focus();
      setTimeout(() => input.classList.remove("is-error"), 1200);
    }
    log("down", "✗ 请先输入 prompt 或选一个预设场景");
    return;
  }
  $("#prompt-warning")?.setAttribute("hidden", "");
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

  log("info", `→ 提交 prompt："${prompt.slice(0, 40)}${prompt.length > 40 ? "…" : ""}" · CF=${state.cfStack}/${state.cfModel} · OR=${state.orModel}`);

  const cfAbort = { done: false };
  const orAbort = { done: false };
  runProgressBar($("#cf-card"), $("#cf-card .progress-bar"), 1500, cfAbort);
  runProgressBar($("#or-card"), $("#or-card .progress-bar"), 3500, orAbort);

  // OR 侧短路：付费闭源 / 开源 demo 不真调用（无 OR 余额），客户端直接 mock 防止 404 / 余额错误糊到客户脸上
  const orInfo = findOrModel(state.orModel);
  const orRequest = orInfo.real === false
    ? Promise.resolve(buildOrMockResponse(orInfo))
    : fetchJson("/api/cache-demo", {
        prompt,
        side: "or",
        session_id: state.sessionId,
        or_model: state.orModel,
      });

  const [cfRes, orRes] = await Promise.all([
    fetchJson("/api/cache-demo", {
      prompt,
      side: "cf",
      session_id: state.sessionId,
      cf_stack: state.cfStack,
      cf_model: state.cfModel,
    }),
    orRequest,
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
    if (/429|rate.?limit/i.test(orRes.error || "")) {
      openRateLimitModal();
    }
  }

  // mock 路径 banner（未配 key 的 vendor 走 aig-builtin · 路径示意）
  if (cfRes.ok && cfRes.mock) {
    const tpl = $("#preview-banner-tpl").content.cloneNode(true);
    $("#cf-card").prepend(tpl);
  }

  // 散点
  if (cfRes.ok) addScatter("cf", cfRes.latency_ms);
  if (orRes.ok) addScatter("or", orRes.latency_ms);

  submitBtn.disabled = false;
  submitBtn.textContent = "再提交一次（看缓存）▶";
}

// ═══════ 首次访问 4 步引导 ═══════
const ONBOARDING_KEY = "cf-ai-demo-onboarding-seen-v1";
function openOnboarding(forceShow = false) {
  if (!forceShow && localStorage.getItem(ONBOARDING_KEY) === "1") return;
  const m = $("#onboarding-modal");
  if (!m) return;
  let step = 1;
  const totalSteps = 4;
  const renderStep = () => {
    $$(".ob-step").forEach((el) => el.classList.toggle("is-active", parseInt(el.dataset.obStep, 10) === step));
    $$(".ob-dot").forEach((d) => d.classList.toggle("is-active", parseInt(d.dataset.step, 10) === step));
    $("#ob-prev").hidden = step === 1;
    $("#ob-next").textContent = step === totalSteps ? "开始体验 ▶" : "下一步 →";
  };
  step = 1;
  renderStep();
  m.hidden = false;
  const close = () => { m.hidden = true; localStorage.setItem(ONBOARDING_KEY, "1"); };
  $("#ob-prev").onclick = () => { if (step > 1) { step--; renderStep(); } };
  $("#ob-next").onclick = () => { if (step < totalSteps) { step++; renderStep(); } else { close(); } };
  $("#ob-skip").onclick = close;
  m.onclick = (e) => { if (e.target === m) close(); };
}
$("#onboarding-restart")?.addEventListener("click", () => openOnboarding(true));
window.addEventListener("load", () => setTimeout(() => openOnboarding(false), 400), { once: true });

function openRateLimitModal() {
  const m = $("#rate-limit-modal");
  if (!m) return;
  m.hidden = false;
  const close = () => { m.hidden = true; $("#rate-limit-close")?.removeEventListener("click", close); m.removeEventListener("click", backdropClose); };
  const backdropClose = (e) => { if (e.target === m) close(); };
  $("#rate-limit-close")?.addEventListener("click", close);
  m.addEventListener("click", backdropClose);
}

function buildOrMockResponse(orInfo) {
  const avgPriceUSD = ((orInfo.priceIn + orInfo.priceOut) / 2).toFixed(2);
  return {
    ok: true,
    text: `[OR PAYG 路径示意 · 未真调用]\n您选了 ${orInfo.id}（OR 付费闭源/开源） · demo 未充值 OR Credits 故不真打。\n\n真实计费：~$${avgPriceUSD}/M tokens · PAYG 充值 +5.5%（信用卡）/ +5%（加密币）\n如需真演：openrouter.ai 充值 $5 → 自动可调。`,
    latency_ms: 0,
    cost_usd: 0,
    cache_hit: false,
    model: orInfo.id,
    side: "or",
    stack: "or-direct",
    mock: true,
  };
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

// ═══════ ② 计费对比 · 7 路径按 4 组分类联动 ═══════
const reqSlider = $("#req-slider");

function renderBillingChart() {
  const or = findOrModel(state.orModel);
  const cf = findCfEntry(state.cfModel);
  const reqs = state.monthlyReq;

  const paths = calcBillingPaths(or, cf, reqs);

  // 顶部 label 联动
  $("#req-count-label").textContent = reqs.toLocaleString("en-US");
  $("#billing-or-model").textContent = or.id;
  const tokenCost = paths.vendor_direct.total;
  $("#billing-token-cost").textContent = fmtUSDLarge(tokenCost);

  // 状态 banner（A/B/C · 中文化）
  const banner = $("#billing-state-banner");
  banner.classList.remove("billing-state-green", "billing-state-yellow", "billing-state-red");
  if (or.priceIn === 0 && or.priceOut === 0) {
    banner.classList.add("billing-state-green");
    banner.textContent = "🟢 您选的是 OR 免费模型 · token 单价 $0 · 拖滑块也都是 $0（没账单可算）· 想看真实差额，把上面 OR 下拉切到 GPT-5 / Claude / DeepSeek 等付费模型";
  } else if (reqs <= FREE_REQ_PER_MONTH) {
    banner.classList.add("billing-state-green");
    banner.textContent = `🟢 月请求 ${reqs.toLocaleString()} 次在 OR BYOK 免费额度内（≤ 100 万次/月） · OR BYOK / CF AIG BYOK 并列 0 手续费 · 走充值代付路径会多付 5%–5.5%`;
  } else if (reqs <= 5_000_000) {
    const savings = paths.or_byok.platformFee;
    banner.classList.add("billing-state-yellow");
    banner.textContent = `🟡 已超 OR 100 万次免费额度 · CF AIG BYOK 仍 0%，OR BYOK 开始按 5% 抽成 · 月省 ${fmtUSDLarge(savings)} / 一年省 ${fmtUSDLarge(savings * 12)}`;
  } else {
    const savings = paths.or_byok.platformFee;
    banner.classList.add("billing-state-red");
    banner.textContent = `🔴 高流量场景 · CF AIG BYOK 比 OR BYOK 一年省 ${fmtUSDLarge(savings * 12)} · 比 OR PAYG 充值省更多（不需先充值）`;
  }

  // CF WAI 卡（置顶突出）
  const waiTotal = paths.cf_wai?.total;
  const waiEl = $("#billing-wai-total");
  if (waiEl) {
    waiEl.textContent = waiTotal == null
      ? "N/A · 仅开源 WAI 模型适用"
      : (waiTotal === 0 ? "$0 · 免费层内（≤ 10K neurons/day）" : fmtUSDLarge(waiTotal));
  }

  // 2x2 配对表
  // —— 充值代付配对：max(OR PAYG 信用卡, OR PAYG 加密币) vs CF UB
  const orTopupMax = Math.max(paths.or_payg_card.total, paths.or_payg_crypto.total);
  const topupDiff = orTopupMax - paths.cf_aig_ub.total;   // OR 多花多少
  $("#bc-or-card").textContent = fmtUSDLarge(paths.or_payg_card.total);
  $("#bc-or-crypto").textContent = fmtUSDLarge(paths.or_payg_crypto.total);
  $("#bc-cf-ub").textContent = fmtUSDLarge(paths.cf_aig_ub.total);
  renderDiff("#bc-diff-topup", topupDiff, "信用卡比 UB 多", "充值差额相同");

  // —— BYOK 配对：OR BYOK vs CF AIG BYOK
  const byokDiff = paths.or_byok.total - paths.cf_aig_byok.total;
  $("#bc-or-byok").textContent = fmtUSDLarge(paths.or_byok.total);
  $("#bc-cf-byok").textContent = fmtUSDLarge(paths.cf_aig_byok.total);
  renderDiff("#bc-diff-byok", byokDiff, "切到 CF 省", "BYOK 此流量段持平");

  // —— Baseline
  $("#bc-baseline").textContent = fmtUSDLarge(paths.vendor_direct.total);
}

function renderDiff(selector, diff, savingLabel, equalLabel) {
  const el = $(selector);
  if (!el) return;
  el.classList.remove("bc-diff-save", "bc-diff-equal", "bc-diff-loss");
  if (Math.abs(diff) < 0.005) {
    el.classList.add("bc-diff-equal");
    el.innerHTML = `<span class="muted">${equalLabel}</span>`;
  } else if (diff > 0) {
    el.classList.add("bc-diff-save");
    el.innerHTML = `
      <div class="bc-diff-amount mono">−${fmtUSDLarge(diff)}/月</div>
      <div class="bc-diff-sub muted">${savingLabel} · 一年差 ${fmtUSDLarge(diff * 12)}</div>
    `;
  } else {
    el.classList.add("bc-diff-loss");
    el.innerHTML = `<div class="bc-diff-amount mono">+${fmtUSDLarge(-diff)}/月</div>`;
  }
}

reqSlider.addEventListener("input", (e) => {
  state.monthlyReq = parseInt(e.target.value, 10);
  renderBillingChart();
});

// ═══════ ③ Dynamic Routing v2 · 真 dashboard routes 演示 ═══════
$$(".routing-subtab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.routetab;
    $$(".routing-subtab").forEach((b) => b.classList.toggle("is-active", b === btn));
    $$(".routing-subpanel").forEach((p) => p.classList.toggle("is-active", p.dataset.routesubpanel === tab));
  });
});

function shortModel(m) {
  if (!m) return "—";
  return m.replace(/^@cf\/meta\//, "WAI · ").replace(/^anthropic\//, "Anthropic · ").replace(/^openai\//, "OpenAI · ");
}

function renderRoutingResult(elId, items) {
  const el = $(elId);
  if (!el) return;
  el.classList.remove("muted");
  el.innerHTML = items.map((it, i) => {
    if (it.error) {
      return `<div class="rr-row rr-err">第 ${i + 1} 次 · <strong>✗ ${it.error}</strong></div>`;
    }
    return `
      <div class="rr-row">
        <span class="rr-idx">第 ${i + 1} 次</span>
        <span class="rr-model"><strong>${shortModel(it.cf_aig_model)}</strong></span>
        <span class="rr-meta">${fmtMs(it.latency_ms)} · provider=<code>${it.cf_aig_provider}</code></span>
        ${it.metadata_sent ? `<span class="rr-meta">metadata: <code>${JSON.stringify(it.metadata_sent)}</code></span>` : ""}
        ${it.text ? `<div class="rr-text">${escapeHtml(it.text.slice(0, 100))}${it.text.length > 100 ? "…" : ""}</div>` : ""}
      </div>`;
  }).join("");
}

// ① failover
$("#rt-failover-btn")?.addEventListener("click", async () => {
  const btn = $("#rt-failover-btn");
  btn.disabled = true;
  const prompt = $("#rt-failover-prompt").value.trim() || "用一句话解释什么是 RAG";
  $("#rt-failover-result").classList.remove("muted");
  $("#rt-failover-result").innerHTML = "<div class='rr-row'>🔄 调用中 · failover-demo · 主走 Anthropic Claude (无 key 必失败 → 触发 fallback)…</div>";
  log("info", `→ routing/failover · ${prompt.slice(0, 40)}`);
  const res = await fetchJson("/api/routing/v2/failover", { prompt, session_id: state.sessionId });
  if (!res.ok) {
    $("#rt-failover-result").innerHTML = `<div class="rr-row rr-err">✗ ${res.error}</div>`;
    log("down", `✗ routing/failover · ${res.error}`);
  } else {
    renderRoutingResult("#rt-failover-result", [res]);
    log("ok", `✓ routing/failover · ${shortModel(res.cf_aig_model)} · ${fmtMs(res.latency_ms)}`);
  }
  btn.disabled = false;
});

// ② ab-test 10 次随机 70/30
$("#rt-ab-btn")?.addEventListener("click", async () => {
  const btn = $("#rt-ab-btn");
  btn.disabled = true;
  const prompt = $("#rt-ab-prompt").value.trim() || "介绍你自己";
  $("#rt-ab-result").innerHTML = "<div class='rr-row'>🔄 10 次并发触发中…</div>";
  log("info", `→ routing/ab × 10`);
  const calls = Array.from({ length: 10 }, () => {
    const variant = Math.random() < 0.7 ? "new" : "old";
    return fetchJson("/api/routing/v2/ab", { prompt, session_id: state.sessionId, variant });
  });
  const results = await Promise.all(calls);
  const okResults = results.filter((r) => r.ok);
  const stat = okResults.reduce((acc, r) => {
    const k = r.cf_aig_model;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  const statHtml = Object.entries(stat).map(([k, v]) => `<strong>${shortModel(k)}</strong>: ${v}/${okResults.length} (${Math.round(v / okResults.length * 100)}%)`).join(" · ");
  $("#rt-ab-result").innerHTML = `
    <div class="rr-row rr-summary">📊 10 次分布：${statHtml || "(全部失败)"}</div>
    ${results.map((r, i) => r.ok
      ? `<div class="rr-row rr-mini">第 ${i + 1} 次 · variant=<code>${r.variant_sent}</code> · ${shortModel(r.cf_aig_model)}</div>`
      : `<div class="rr-row rr-mini rr-err">第 ${i + 1} 次 · ✗ ${r.error}</div>`).join("")}
  `;
  log("ok", `✓ routing/ab × 10 · ${statHtml}`);
  btn.disabled = false;
});

// ③ conditional · 单次触发 + radio user_plan
$("#rt-cond-btn")?.addEventListener("click", async () => {
  const btn = $("#rt-cond-btn");
  btn.disabled = true;
  const prompt = $("#rt-cond-prompt").value.trim() || "用一句话解释什么是 RAG";
  const plan = $$('input[name="rt-cond-plan"]:checked')[0]?.value || "paid";
  $("#rt-cond-result").innerHTML = `<div class='rr-row'>🔄 调用中 · conditional-demo · user_plan=<code>${plan}</code>…</div>`;
  log("info", `→ routing/conditional · user_plan=${plan}`);
  const res = await fetchJson("/api/routing/v2/conditional", { prompt, session_id: state.sessionId, user_plan: plan });
  if (!res.ok) {
    $("#rt-cond-result").innerHTML = `<div class="rr-row rr-err">✗ ${res.error}</div>`;
    log("down", `✗ routing/conditional · ${res.error}`);
  } else {
    renderRoutingResult("#rt-cond-result", [res]);
    log("ok", `✓ routing/conditional · plan=${plan} → ${shortModel(res.cf_aig_model)}`);
  }
  btn.disabled = false;
});

// ④ budget · 连续 6 次同 budget_session
$("#rt-bud-btn")?.addEventListener("click", async () => {
  const btn = $("#rt-bud-btn");
  btn.disabled = true;
  const prompt = $("#rt-bud-prompt").value.trim() || "介绍你自己";
  const budgetSession = `bud-${Date.now()}`;
  $("#rt-bud-result").innerHTML = "<div class='rr-row'>🔄 连续 6 次串行触发中（限 3 次/60s，4-6 次应降级）…</div>";
  log("info", `→ routing/budget × 6 · budget_session=${budgetSession}`);
  const results = [];
  for (let i = 0; i < 6; i++) {
    const r = await fetchJson("/api/routing/v2/budget", { prompt, session_id: state.sessionId, budget_session: budgetSession });
    results.push(r);
  }
  $("#rt-bud-result").innerHTML = results.map((r, i) => r.ok
    ? `<div class="rr-row rr-mini">第 ${i + 1} 次 · <strong>${shortModel(r.cf_aig_model)}</strong> · ${fmtMs(r.latency_ms)}</div>`
    : `<div class="rr-row rr-mini rr-err">第 ${i + 1} 次 · ✗ ${r.error}</div>`).join("");
  log("ok", `✓ routing/budget × 6 完成`);
  btn.disabled = false;
});

// ═══════ 观测 ③ GraphQL 真打 demo ═══════
let obsGraphqlPie = null;
const OBS_PIE_COLORS = [
  "#f97316", "#6b7280", "#047857", "#6b7280", "#c2410c",
  "#6b7280", "#6b7280", "#9ca3af", "#9ca3af", "#6b7280",
];
function renderGraphqlModelPie(byModel) {
  if (typeof Chart === "undefined") return;
  const wrap = $("#obs-graphql-pie-wrap");
  const canvas = $("#obs-graphql-pie");
  const legend = $("#obs-graphql-pie-legend");
  if (!wrap || !canvas) return;

  const entries = Object.entries(byModel || {}).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) { wrap.hidden = true; return; }
  wrap.hidden = false;

  const labels = entries.map(([k]) => shortModel(k));
  const values = entries.map(([, v]) => v);
  const total = values.reduce((a, b) => a + b, 0);
  const colors = entries.map((_, i) => OBS_PIE_COLORS[i % OBS_PIE_COLORS.length]);

  if (obsGraphqlPie) obsGraphqlPie.destroy();
  obsGraphqlPie = new Chart(canvas.getContext("2d"), {
    type: "doughnut",
    data: { labels, datasets: [{
      data: values, backgroundColor: colors,
      borderColor: "#fff", borderWidth: 2, hoverOffset: 14,
    }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: "62%",
      animation: { animateRotate: true, animateScale: true, duration: 900 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const v = ctx.parsed;
              const pct = Math.round(v / total * 100);
              return `${ctx.label}: ${v} 次 (${pct}%)`;
            },
          },
        },
      },
    },
  });
  // 自建 legend（带颜色块 + 百分比）
  legend.innerHTML = entries.map(([k, v], i) => {
    const pct = Math.round(v / total * 100);
    return `<div class="obs-pie-legend-item">
      <span class="obs-pie-swatch" style="background:${colors[i]}"></span>
      <code>${escapeHtml(k)}</code>
      <span class="obs-pie-val">${v} 次 · ${pct}%</span>
    </div>`;
  }).join("");
}

$("#obs-graphql-btn")?.addEventListener("click", async () => {
  const btn = $("#obs-graphql-btn");
  const out = $("#obs-graphql-result");
  btn.disabled = true;
  out.classList.remove("muted");
  out.innerHTML = "🔄 调 CF GraphQL Analytics API · 查 cf-ai-demo-main 过去 24h 流量…";
  log("info", "→ /api/observe/graphql-demo");
  try {
    const resp = await fetch("/api/observe/graphql-demo");
    const data = await resp.json();
    if (!data.ok) {
      if (data.error === "missing_token") {
        out.innerHTML = `
          <div class="obs-live-err">
            <strong>⚠ 未配 CF_API_TOKEN secret</strong>
            <p class="muted">${escapeHtml(data.message)}</p>
            <pre class="obs-curl">wrangler secret put CF_API_TOKEN
# 粘贴一个 Account Analytics: Read 权限的 token</pre>
          </div>`;
      } else {
        out.innerHTML = `<div class="obs-live-err"><strong>✗ ${escapeHtml(data.error || "error")}</strong>: ${escapeHtml(data.message || "")}</div>`;
      }
      log("down", `✗ graphql · ${data.error}`);
      return;
    }
    // 渲染真返回的统计
    const m = data.query_meta;
    const s = data.stats;
    const byModelRows = Object.entries(s.by_model).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<tr><td><code>${escapeHtml(k)}</code></td><td class="mono">${v}</td></tr>`).join("");
    const byProviderRows = Object.entries(s.by_provider).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<tr><td><code>${escapeHtml(k)}</code></td><td class="mono">${v}</td></tr>`).join("");
    const byHourPoints = Object.entries(s.by_hour).sort();
    const maxHour = Math.max(1, ...byHourPoints.map(([, v]) => v));
    const hourBars = byHourPoints.slice(-12).map(([h, v]) => {
      const pct = Math.max(2, Math.round(v / maxHour * 100));
      const hh = h.slice(11, 16);
      return `<div class="obs-hour-bar"><span class="obs-hour-label">${hh}</span><div class="obs-hour-track"><div class="obs-hour-fill" style="width:${pct}%"></div></div><span class="obs-hour-val mono">${v}</span></div>`;
    }).join("");

    out.innerHTML = `
      <div class="obs-live-ok">
        <div class="obs-live-meta">
          ✓ 真打成功 · gateway=<code>${m.gateway}</code> · 拉到 <strong>${m.raw_row_count}</strong> 行 · ${fmtMs(m.latency_ms)}<br>
          窗口：<code>${m.window.since}</code> → <code>${m.window.until}</code>
        </div>

        <div class="obs-live-grid">
          <div class="obs-live-block">
            <h4>📊 总请求数</h4>
            <div class="obs-live-big mono">${s.total_requests}</div>
          </div>
          <div class="obs-live-block">
            <h4>🏢 按 provider 拆分</h4>
            <table class="obs-mini-tbl">${byProviderRows || "<tr><td class=\"muted\">无数据</td></tr>"}</table>
          </div>
        </div>

        <h4 class="obs-live-h4">⏱ 按小时时序（最近 12h）</h4>
        <div class="obs-hour-bars">${hourBars || "<div class='muted'>无数据</div>"}</div>

        <details class="obs-live-raw">
          <summary>📜 看 GraphQL 真返回的前 20 行原始数据（客户看到的就是这个 JSON）</summary>
          <pre class="obs-curl">${escapeHtml(JSON.stringify(data.raw_rows, null, 2))}</pre>
        </details>
      </div>`;
    // 渲染饼图（按 model 拆分）
    renderGraphqlModelPie(s.by_model);
    log("ok", `✓ graphql · ${s.total_requests} req · ${fmtMs(m.latency_ms)}`);
  } catch (err) {
    out.innerHTML = `<div class="obs-live-err">✗ ${escapeHtml(err.message)}</div>`;
    log("down", `✗ graphql · ${err.message}`);
  } finally {
    btn.disabled = false;
  }
});

// ═══════ ④ 边缘推理 v18 · 真世界地图 (d3-geo) + 同城智能处理 + 橙/灰配色 ═══════
const MAP_W = 700, MAP_H = 360;
const SAME_CITY_THRESHOLD_KM = 50;

let mapProjection = null;     // d3 projection function (lon,lat) → [x,y]
let mapLoaded = false;
let mapLoading = null;

const CF_COLO_DECORATIVE = [
  [1.35, 103.82], [22.31, 113.91], [35.77, 140.39], [37.46, 126.44], [25.07, 121.23],
  [13.69, 100.75], [-6.12, 106.65], [19.09, 72.86], [-33.93, 151.18], [-37.01, 174.79],
  [38.95, -77.46], [40.69, -74.17], [41.98, -87.90], [33.64, -84.43], [29.98, -95.34],
  [33.94, -118.41], [37.36, -121.93], [47.45, -122.31], [43.68, -79.63], [19.44, -99.07],
  [51.47, -0.45], [50.04, 8.56], [52.31, 4.76], [49.01, 2.55], [40.47, -3.56], [45.63, 8.72],
  [-23.43, -46.48], [-34.82, -58.54], [25.25, 55.36], [32.01, 34.89], [-26.13, 28.24],
  [40.08, 116.58], [31.14, 121.81], [22.64, 113.81], [6.58, 3.32], [30.11, 31.40],
];

async function ensureWorldMap() {
  if (mapLoaded) return mapProjection;
  if (mapLoading) return mapLoading;
  mapLoading = (async () => {
    const r = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json");
    const topo = await r.json();
    const countries = topojsonFeature(topo, topo.objects.countries);
    mapProjection = d3geo.geoNaturalEarth1().fitSize([MAP_W, MAP_H], countries);
    const path = d3geo.geoPath(mapProjection);
    const land = $("#edge-map-land");
    if (land) {
      land.innerHTML = countries.features
        .map((f) => `<path d="${path(f) || ""}"/>`)
        .join("");
    }
    $("#edge-map-loading")?.remove();
    // 装饰小点
    const bg = $("#edge-map-colos-bg");
    if (bg && bg.childElementCount === 0) {
      const ns = "http://www.w3.org/2000/svg";
      CF_COLO_DECORATIVE.forEach(([lat, lon]) => {
        const xy = mapProjection([lon, lat]);
        if (!xy) return;
        const c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", xy[0]); c.setAttribute("cy", xy[1]);
        c.setAttribute("r", 2.5); c.setAttribute("fill", "#fafafa"); c.setAttribute("opacity", "0.55");
        bg.appendChild(c);
      });
    }
    mapLoaded = true;
    return mapProjection;
  })();
  return mapLoading;
}

function projectXY(lat, lon) {
  if (!mapProjection) return null;
  const xy = mapProjection([lon, lat]);
  return xy ? { x: xy[0], y: xy[1] } : null;
}

function haversineKmFront(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function renderEdgeMapDecoration() { ensureWorldMap(); }

async function renderEdgeNodesAndFlights(client, cfEdge, orProvider, cfTiming, orTiming) {
  await ensureWorldMap();
  const nodesG = $("#edge-map-nodes");
  const flightsG = $("#edge-map-flights");
  if (!nodesG || !flightsG) return;
  nodesG.innerHTML = "";
  flightsG.innerHTML = "";

  const ns = "http://www.w3.org/2000/svg";
  const c2 = projectXY(client.lat, client.lon);
  const cf2 = projectXY(cfEdge.lat, cfEdge.lon);
  const or2 = projectXY(orProvider.lat, orProvider.lon);
  if (!c2 || !cf2 || !or2) return;

  // 同城判断：client 与 CF colo 距离 < 50km
  const sameCity = haversineKmFront(client.lat, client.lon, cfEdge.lat, cfEdge.lon) < SAME_CITY_THRESHOLD_KM;

  // ─── 飞线（quadratic bezier 上凸弧） ───
  const drawFlight = (from, to, color, durMs, klass) => {
    const midX = (from.x + to.x) / 2;
    const dx = Math.abs(to.x - from.x);
    const arcHeight = Math.min(70, Math.max(20, dx * 0.28));
    const midY = (from.y + to.y) / 2 - arcHeight;
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    if (klass) path.classList.add(klass);
    flightsG.appendChild(path);
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len} ${len}`;
    path.style.strokeDashoffset = `${len}`;
    path.style.transition = `stroke-dashoffset ${durMs}ms ease-out`;
    void path.getBoundingClientRect();
    requestAnimationFrame(() => { path.style.strokeDashoffset = "0"; });
  };

  // OR 灰色长弧（始终画）
  drawFlight(c2, or2, "#9ca3af", Math.max(600, orTiming.rtt_estimate_ms * 5), "flight-or");
  // CF 橙色短弧（仅在非同城时画）
  if (!sameCity) {
    drawFlight(c2, cf2, "#f97316", Math.max(500, cfTiming.rtt_estimate_ms * 5), "flight-cf");
  }

  // ─── 节点标记 ───
  // 客户端蓝 pulse
  const clientPulse = document.createElementNS(ns, "circle");
  clientPulse.setAttribute("cx", c2.x); clientPulse.setAttribute("cy", c2.y);
  clientPulse.setAttribute("r", 7); clientPulse.setAttribute("fill", "#3b82f6");
  clientPulse.classList.add("node-pulse-blue");
  nodesG.appendChild(clientPulse);
  const clientDot = document.createElementNS(ns, "circle");
  clientDot.setAttribute("cx", c2.x); clientDot.setAttribute("cy", c2.y);
  clientDot.setAttribute("r", 4); clientDot.setAttribute("fill", "#1d4ed8");
  nodesG.appendChild(clientDot);
  const clientLabel = document.createElementNS(ns, "text");
  clientLabel.setAttribute("x", c2.x + 9); clientLabel.setAttribute("y", c2.y - 8);
  clientLabel.setAttribute("font-size", "10"); clientLabel.setAttribute("fill", "#1e3a8a");
  clientLabel.textContent = `📱 ${client.city}`;
  nodesG.appendChild(clientLabel);

  if (sameCity) {
    // 同城：在 client 点上叠一个橙色 ⚡ pulse 光圈 + "模型与你同城"文案
    const ringPulse = document.createElementNS(ns, "circle");
    ringPulse.setAttribute("cx", c2.x); ringPulse.setAttribute("cy", c2.y);
    ringPulse.setAttribute("r", 16); ringPulse.setAttribute("fill", "none");
    ringPulse.setAttribute("stroke", "#f97316"); ringPulse.setAttribute("stroke-width", "2");
    ringPulse.classList.add("same-city-ring");
    nodesG.appendChild(ringPulse);
    const sameLabel = document.createElementNS(ns, "text");
    sameLabel.setAttribute("x", c2.x); sameLabel.setAttribute("y", c2.y + 30);
    sameLabel.setAttribute("font-size", "10"); sameLabel.setAttribute("fill", "#9a3412");
    sameLabel.setAttribute("font-weight", "700");
    sameLabel.setAttribute("text-anchor", "middle");
    sameLabel.textContent = `⚡ ${cfEdge.colo} · 模型与你同城`;
    nodesG.appendChild(sameLabel);
  } else {
    // CF colo 橙发光
    const cfGlow = document.createElementNS(ns, "circle");
    cfGlow.setAttribute("cx", cf2.x); cfGlow.setAttribute("cy", cf2.y);
    cfGlow.setAttribute("r", 10); cfGlow.setAttribute("fill", "#f97316"); cfGlow.setAttribute("opacity", "0.3");
    nodesG.appendChild(cfGlow);
    const cfDot = document.createElementNS(ns, "circle");
    cfDot.setAttribute("cx", cf2.x); cfDot.setAttribute("cy", cf2.y);
    cfDot.setAttribute("r", 5); cfDot.setAttribute("fill", "#ea580c");
    cfDot.setAttribute("stroke", "#fff"); cfDot.setAttribute("stroke-width", "1.5");
    nodesG.appendChild(cfDot);
    const cfLabel = document.createElementNS(ns, "text");
    cfLabel.setAttribute("x", cf2.x + 9); cfLabel.setAttribute("y", cf2.y + 14);
    cfLabel.setAttribute("font-size", "10"); cfLabel.setAttribute("fill", "#9a3412");
    cfLabel.setAttribute("font-weight", "600");
    cfLabel.textContent = `🟧 ${cfEdge.colo}`;
    nodesG.appendChild(cfLabel);
  }

  // OR provider 灰方块（配色降级，删黄色）
  const orRect = document.createElementNS(ns, "rect");
  orRect.setAttribute("x", or2.x - 5); orRect.setAttribute("y", or2.y - 5);
  orRect.setAttribute("width", "10"); orRect.setAttribute("height", "10");
  orRect.setAttribute("fill", "#9ca3af"); orRect.setAttribute("stroke", "#4b5563"); orRect.setAttribute("stroke-width", "1");
  nodesG.appendChild(orRect);
  const orLabel = document.createElementNS(ns, "text");
  orLabel.setAttribute("x", or2.x + 9); orLabel.setAttribute("y", or2.y + 14);
  orLabel.setAttribute("font-size", "10"); orLabel.setAttribute("fill", "#374151");
  orLabel.setAttribute("font-weight", "600");
  orLabel.textContent = `▪ ${orProvider.name}`;
  nodesG.appendChild(orLabel);
}

function renderEdgeMetaCard(res) {
  const card = $("#edge-map-meta");
  if (!card) return;
  card.classList.remove("edge-meta-empty");
  const cfKm = res.cf_timing.distance_km;
  const orKm = res.or_timing.distance_km;
  const cfRtt = res.cf_timing.rtt_estimate_ms;
  const orRtt = res.or_timing.rtt_estimate_ms;
  const pctShorter = orKm > 0 ? Math.round((1 - cfKm / orKm) * 100) : 0;
  const rttDiff = orRtt - cfRtt;
  card.innerHTML = `
    <div class="edge-meta-row"><span class="edge-meta-ico">📍</span>
      <div><strong>你的位置</strong><br>
        <span class="muted">${escapeHtml(res.client.city)} · ${escapeHtml(res.client.country)}</span><br>
        <code class="mono">${res.client.lat.toFixed(2)}° · ${res.client.lon.toFixed(2)}° · IP ${escapeHtml(res.client.ip_masked)}</code>
      </div>
    </div>
    <div class="edge-meta-row edge-meta-cf"><span class="edge-meta-ico">🟧</span>
      <div><strong>CF 边缘节点</strong><br>
        <code class="mono">${escapeHtml(res.cf_edge.colo)}</code> · <span class="muted">${escapeHtml(res.cf_edge.city)}</span><br>
        <span class="muted">~${cfKm.toLocaleString()} km · RTT ~${cfRtt}ms</span>
      </div>
    </div>
    <div class="edge-meta-row edge-meta-or"><span class="edge-meta-ico">▪</span>
      <div><strong>OR Provider</strong><br>
        <code class="mono">${escapeHtml(res.or_provider.name)}</code> → <span class="muted">${escapeHtml(res.or_provider.datacenter)}</span><br>
        <span class="muted">~${orKm.toLocaleString()} km · RTT ~${orRtt}ms</span>
      </div>
    </div>
    ${pctShorter > 0 || rttDiff > 0 ? `
      <div class="edge-meta-pitch">
        ⚡ 边缘优势：距离短 <strong>${pctShorter}%</strong> · 网络延迟省 <strong>${Math.max(0, rttDiff)}ms</strong>
      </div>` : ""}
  `;
}

function renderEdgeTimingBars(res) {
  // 用 OR.total 当 100% 基准
  const maxMs = Math.max(res.cf_timing.total_ms, res.or_timing.total_ms, 1);
  const set = (side, t) => {
    $(`#edge-${side}-distance`).textContent = `${t.distance_km.toLocaleString()} km`;
    $(`#edge-${side}-rtt`).textContent = `${t.rtt_estimate_ms}ms`;
    $(`#edge-${side}-inf`).textContent = `${t.inference_ms}ms`;
    $(`#edge-${side}-latency`).textContent = fmtMs(t.total_ms);
    $(`#edge-${side}-rtt-bar`).style.width = `${Math.max(2, Math.round(t.rtt_estimate_ms / maxMs * 100))}%`;
    $(`#edge-${side}-inf-bar`).style.width = `${Math.max(2, Math.round(t.inference_ms / maxMs * 100))}%`;
  };
  set("cf", res.cf_timing);
  set("or", res.or_timing);
}

async function runEdgeDemo() {
  const prompt = ($("#prompt-input").value || "用一句话说边缘推理").trim();
  ["cf", "or"].forEach((r) => {
    $(`#edge-${r}-latency`).textContent = "—";
    $(`#edge-${r}-text`).textContent = "—";
    $(`#edge-${r}-distance`).textContent = "—";
    $(`#edge-${r}-rtt`).textContent = "—";
    $(`#edge-${r}-inf`).textContent = "—";
    $(`#edge-${r}-rtt-bar`).style.width = "0%";
    $(`#edge-${r}-inf-bar`).style.width = "0%";
    const status = $(`.${r}-card .route-status`);
    if (status) { status.dataset.status = "live"; status.textContent = "🔄 LIVE"; }
  });
  $("#edge-winner").classList.add("muted");
  $("#edge-winner").textContent = "🔄 同时跑两路 …";
  $("#edge-map-meta").classList.add("edge-meta-empty");
  $("#edge-map-meta").innerHTML = '<div class="edge-meta-empty-msg">🔄 正在拉地理元数据 + 跑两路推理…</div>';

  renderEdgeMapDecoration();

  const res = await fetchJson("/api/edge-demo", { prompt, session_id: state.sessionId });

  if (!res.ok) {
    $("#edge-winner").textContent = `✗ ${res.error}`;
    $("#edge-map-meta").innerHTML = `<div class="edge-meta-empty-msg">✗ ${escapeHtml(res.error)}</div>`;
    log("down", `✗ edge-demo · ${res.error}`);
    return;
  }

  // 三段延迟双卡
  renderEdgeTimingBars(res);
  $("#edge-cf-text").textContent = res.cf.text;
  $("#edge-or-text").textContent = res.or.text;
  $("#edge-cf-region").textContent = res.cf_edge.colo;
  $("#edge-or-provider").textContent = res.or.provider || res.or_provider.name;

  // 浮卡 + 地图节点 + 飞线
  renderEdgeMetaCard(res);
  renderEdgeNodesAndFlights(res.client, res.cf_edge, res.or_provider, res.cf_timing, res.or_timing);

  // route status
  ["cf", "or"].forEach((r) => {
    const status = $(`.${r}-card .route-status`);
    if (status) { status.dataset.status = "ok"; status.textContent = "✓ 完成"; }
  });

  // winner
  const diff = res.or_timing.total_ms - res.cf_timing.total_ms;
  const absDiff = Math.abs(diff);
  if (absDiff < 200) {
    $("#edge-winner").classList.add("muted");
    $("#edge-winner").textContent = `两路相当（CF ${fmtMs(res.cf_timing.total_ms)} · OR ${fmtMs(res.or_timing.total_ms)} · 差距 ${fmtMs(absDiff)} 在抖动范围内）`;
  } else if (diff > 0) {
    const pct = Math.round(diff / res.or_timing.total_ms * 100);
    $("#edge-winner").classList.remove("muted");
    $("#edge-winner").textContent = `✅ CF Workers AI 比 OR 快 ${fmtMs(diff)} · 减少 ${pct}% 延迟`;
  } else {
    const pct = Math.round(absDiff / res.cf_timing.total_ms * 100);
    $("#edge-winner").classList.add("muted");
    $("#edge-winner").textContent = `本次 OR 比 CF 快 ${fmtMs(absDiff)} (${pct}%) · OR Provider Routing 可能命中了近 provider · 再点一次看`;
  }

  log("ok", `✓ Edge CF · ${fmtMs(res.cf_timing.total_ms)} (RTT ~${res.cf_timing.rtt_estimate_ms}ms · 推理 ${res.cf_timing.inference_ms}ms) @ ${res.cf_edge.colo}`);
  log("info", `· Edge OR · ${fmtMs(res.or_timing.total_ms)} via ${res.or.provider} @ ${res.or_provider.datacenter}`);
}

// Edge tab 提交按钮（取代旧 tab 切换时自动跑）
$("#edge-submit-btn")?.addEventListener("click", runEdgeDemo);

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// observe tab 刷新按钮
$("#observe-refresh")?.addEventListener("click", () => loadObservability(true));

// ═══════ 启动 ═══════
window.addEventListener("DOMContentLoaded", async () => {
  // 等 CDN（Chart.js + CountUp.js）defer 脚本加载完
  // 用 requestIdleCallback fallback 到 setTimeout
  const start = () => {
    // scatter chart removed in v=12
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });

  // v3 双下拉初始化 + 计费图
  updateCardSpecs();
  renderBillingChart();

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
