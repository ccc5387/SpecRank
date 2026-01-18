const STATE_KEY = "batchState";
const RESULTS_KEY = "batchResults";

const state = {
  running: false,
  queue: [],
  progress: { total: 0, done: 0, failed: 0 },
  delayMs: 1500
};

chrome.runtime.onInstalled.addListener(() => {
  console.log("SpecRank extension installed");
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === "start_batch") {
    startBatch(msg.tabId, msg.maxItems, msg.delayMs)
      .then((resp) => sendResponse(resp))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === "get_progress") {
    sendResponse({ ok: true, running: state.running, progress: state.progress });
    return true;
  }

  if (msg.type === "clear_results") {
    chrome.storage.local.set({ [RESULTS_KEY]: [] }).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  return true;
});

async function startBatch(tabId, maxItems, delayMs) {
  if (state.running) return { ok: false, error: "批量采集进行中" };
  if (!tabId) return { ok: false, error: "未找到当前列表页" };

  const resp = await chrome.tabs.sendMessage(tabId, {
    type: "collect_list_links",
    maxItems
  });

  if (!resp || !resp.ok || !resp.links?.length) {
    return { ok: false, error: "未在列表页找到商品链接" };
  }

  state.running = true;
  state.queue = resp.links;
  state.progress = { total: resp.links.length, done: 0, failed: 0 };
  state.delayMs = Number(delayMs) || 1500;

  await chrome.storage.local.set({ [RESULTS_KEY]: [] });

  runQueue();
  return { ok: true, total: resp.links.length };
}

async function runQueue() {
  for (const url of state.queue) {
    if (!state.running) break;
    const result = await collectFromUrl(url);
    if (result.ok) {
      await pushResult(result.data);
      state.progress.done += 1;
    } else {
      state.progress.failed += 1;
    }
    await sleep(state.delayMs);
  }

  state.running = false;
}

async function collectFromUrl(url) {
  let tab;
  try {
    tab = await chrome.tabs.create({ url, active: false });
    await waitForTabComplete(tab.id, 15000);

    const resp = await chrome.tabs.sendMessage(tab.id, { type: "collect_detail" });
    if (!resp || !resp.ok) {
      return { ok: false, error: resp?.error || "采集失败" };
    }
    return { ok: true, data: resp.data };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    if (tab?.id) {
      await chrome.tabs.remove(tab.id);
    }
  }
}

function waitForTabComplete(tabId, timeoutMs) {
  return new Promise((resolve, reject) => {
    let done = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error("加载超时"));
    }, timeoutMs);

    function listener(updatedTabId, info) {
      if (updatedTabId !== tabId) return;
      if (info.status === "complete" && !done) {
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function pushResult(data) {
  const stored = await chrome.storage.local.get(RESULTS_KEY);
  const results = stored[RESULTS_KEY] || [];
  results.push(data);
  await chrome.storage.local.set({ [RESULTS_KEY]: results });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
