const statusEl = document.getElementById("status");
const resultCountEl = document.getElementById("resultCount");
const progressTextEl = document.getElementById("progressText");
const maxItemsEl = document.getElementById("maxItems");
const delayMsEl = document.getElementById("delayMs");

const batchBtn = document.getElementById("batchBtn");
const downloadBtn = document.getElementById("downloadBtn");
const collectCurrentBtn = document.getElementById("collectCurrentBtn");
const clearBtn = document.getElementById("clearBtn");

const RESULTS_KEY = "batchResults";
const CONFIG_KEY = "batchConfig";

let progressTimer = null;

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.className = isError ? "status error" : "status";
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function loadConfig() {
  const stored = await chrome.storage.local.get(CONFIG_KEY);
  const cfg = stored[CONFIG_KEY] || { maxItems: 30, delayMs: 1500 };
  maxItemsEl.value = cfg.maxItems;
  delayMsEl.value = cfg.delayMs;
}

async function saveConfig() {
  const cfg = {
    maxItems: Number(maxItemsEl.value) || 30,
    delayMs: Number(delayMsEl.value) || 1500
  };
  await chrome.storage.local.set({ [CONFIG_KEY]: cfg });
  return cfg;
}

async function updateResultCount() {
  const stored = await chrome.storage.local.get(RESULTS_KEY);
  const results = stored[RESULTS_KEY] || [];
  resultCountEl.textContent = results.length;
}

async function updateProgress() {
  const resp = await chrome.runtime.sendMessage({ type: "get_progress" });
  if (!resp?.ok) return;

  const { total, done, failed } = resp.progress || {};
  if (resp.running) {
    progressTextEl.textContent = `采集中: ${done}/${total} (失败 ${failed})`;
  } else if (total) {
    progressTextEl.textContent = `已完成: ${done}/${total} (失败 ${failed})`;
  } else {
    progressTextEl.textContent = "等待采集...";
  }
}

async function startBatch() {
  setStatus("开始批量采集...");
  const tab = await getActiveTab();
  if (!tab?.id) {
    setStatus("未找到当前列表页", true);
    return;
  }

  const cfg = await saveConfig();
  const resp = await chrome.runtime.sendMessage({
    type: "start_batch",
    tabId: tab.id,
    maxItems: cfg.maxItems,
    delayMs: cfg.delayMs
  });

  if (!resp?.ok) {
    setStatus(resp?.error || "批量采集失败", true);
    return;
  }

  setStatus(`开始采集，目标 ${resp.total} 条`);
  if (progressTimer) clearInterval(progressTimer);
  progressTimer = setInterval(async () => {
    await updateProgress();
    await updateResultCount();
  }, 1000);
}

async function collectCurrent() {
  setStatus("采集中...");
  const tab = await getActiveTab();
  if (!tab?.id) {
    setStatus("未找到当前标签页", true);
    return;
  }

  let payload;
  try {
    payload = await chrome.tabs.sendMessage(tab.id, { type: "collect_detail" });
  } catch (err) {
    setStatus("无法读取页面内容: 请刷新页面后重试", true);
    return;
  }

  if (!payload || !payload.ok) {
    setStatus(payload?.error || "采集失败", true);
    return;
  }

  const stored = await chrome.storage.local.get(RESULTS_KEY);
  const results = stored[RESULTS_KEY] || [];
  results.push(payload.data);
  await chrome.storage.local.set({ [RESULTS_KEY]: results });

  await updateResultCount();
  setStatus("已保存当前详情页数据");
}

function csvEscape(value) {
  const v = value === null || value === undefined ? "" : String(value);
  return `"${v.replace(/"/g, '""')}"`;
}

async function downloadCsv() {
  const stored = await chrome.storage.local.get(RESULTS_KEY);
  const results = stored[RESULTS_KEY] || [];
  if (!results.length) {
    setStatus("暂无可下载的数据", true);
    return;
  }

  const header = [
    "title",
    "price",
    "shopName",
    "platform",
    "url",
    "salesText",
    "serviceText",
    "specText",
    "timestamp"
  ];

  const lines = [header.join(",")];
  for (const row of results) {
    const line = header
      .map((key) => csvEscape(row[key]))
      .join(",");
    lines.push(line);
  }

  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const filename = `specrank_${Date.now()}.csv`;
  await chrome.downloads.download({ url, filename, saveAs: true });
  URL.revokeObjectURL(url);
  setStatus("已生成CSV文件");
}

async function clearResults() {
  await chrome.runtime.sendMessage({ type: "clear_results" });
  await updateResultCount();
  progressTextEl.textContent = "等待采集...";
  setStatus("已清空结果");
}

batchBtn.addEventListener("click", startBatch);
downloadBtn.addEventListener("click", downloadCsv);
collectCurrentBtn.addEventListener("click", collectCurrent);
clearBtn.addEventListener("click", clearResults);

loadConfig();
updateResultCount();
updateProgress();
