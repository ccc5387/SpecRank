function pickText(selectors) {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.textContent) {
      const text = el.textContent.trim();
      if (text) return text;
    }
  }
  return null;
}

function cleanText(text) {
  return (text || "").replace(/\s+/g, " ").trim();
}

function limitText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen);
}

function getPlatform() {
  const host = location.hostname;
  if (host.includes("tmall")) return "tmall";
  if (host.includes("taobao")) return "taobao";
  return "unknown";
}

function parsePrice(text) {
  if (!text) return null;
  const priceRegex = /(到手价|券后价|活动价|售价|价格|¥|￥)\s*([0-9]+(?:\.[0-9]{1,2})?)/i;
  const match = text.match(priceRegex);
  if (match) return Number(match[2]);
  return null;
}

function collectSpecText() {
  const sections = [
    "#J_AttrUL",
    "#attributes",
    ".attributes-list",
    ".tb-attr",
    ".tm-attrs",
    "#J_DivItemDesc",
    "#description",
    ".tb-detail-bd",
    ".tm-detail-bd",
    ".descV8-container",
    ".content"
  ];

  const parts = [];
  for (const sel of sections) {
    const el = document.querySelector(sel);
    if (el && el.innerText) {
      parts.push(el.innerText);
    }
  }

  if (document.body && document.body.innerText) {
    parts.push(document.body.innerText);
  }

  const scripts = Array.from(document.scripts || []);
  for (const s of scripts) {
    const t = s.textContent || "";
    if (t.length > 200000) continue;
    if (/sku|spec|attrs|item|props/i.test(t)) {
      parts.push(t);
    }
  }

  const merged = cleanText(parts.join(" \n "));
  return limitText(merged, 80000);
}

function collectServiceText() {
  const selectors = [
    "#J_Services",
    ".tb-serPromise",
    ".tmall-serivce",
    ".tb-service",
    ".service-info"
  ];
  const base = pickText(selectors) || "";

  const bodyText = document.body ? document.body.innerText : "";
  const keywords = ["7天无理由", "运费险", "发票", "质保", "保修", "全国联保"];
  const extras = keywords.filter((k) => bodyText.includes(k)).join(" ");

  return cleanText([base, extras].filter(Boolean).join(" ")) || null;
}

function collectSalesText() {
  const selectors = [
    "#J_SellCounter",
    ".tm-ind-item .tm-label",
    ".tm-ind-item .tm-count",
    ".tb-sold-out",
    ".tb-sell-counter"
  ];
  const text = pickText(selectors);
  if (text && /月销|销量/.test(text)) return cleanText(text);

  const bodyText = document.body ? document.body.innerText : "";
  const match = bodyText.match(/月销\s*\d+\+?[^\n]*/);
  return match ? cleanText(match[0]) : null;
}

function collectPrice() {
  const selectors = [
    "#J_StrPrice .tm-price",
    "#J_PromoPrice .tm-price",
    ".tb-promo-price .tb-rmb-num",
    ".tm-price",
    ".tb-rmb-num",
    ".price"
  ];
  const text = pickText(selectors) || "";
  let price = parsePrice(text);
  if (price) return price;

  const bodyText = document.body ? document.body.innerText : "";
  price = parsePrice(bodyText);
  return price;
}

function collectTitle() {
  const selectors = [
    "#J_Title h3",
    ".tb-main-title",
    ".tb-detail-hd h1",
    ".tbt-title",
    "h1"
  ];
  const meta = document.querySelector('meta[property="og:title"]');
  return pickText(selectors) || (meta ? meta.content : null) || document.title;
}

function collectShopName() {
  const selectors = [
    ".shop-name-link",
    ".tb-shop-name a",
    ".shop-name",
    ".slogo-shopname",
    ".slogo-shopname strong"
  ];
  return pickText(selectors);
}

function collectData() {
  const specText = collectSpecText();
  const serviceText = collectServiceText();
  const title = collectTitle();
  const salesText = collectSalesText();

  return {
    title: cleanText(title),
    price: collectPrice(),
    shopName: collectShopName(),
    platform: getPlatform(),
    url: location.href,
    salesText,
    serviceText,
    specText: cleanText([title, serviceText, salesText, specText].filter(Boolean).join(" \n ")),
    timestamp: Date.now()
  };
}

function collectListLinks(maxItems) {
  const anchors = Array.from(document.querySelectorAll("a[href]"));
  const urls = [];
  for (const a of anchors) {
    const href = a.getAttribute("href");
    if (!href) continue;
    const url = new URL(href, location.href).href;
    if (!/taobao\.com|tmall\.com/.test(url)) continue;
    if (!/(item\.htm|detail\.tmall\.com\/item\.htm)/i.test(url)) continue;
    urls.push(url);
  }
  const uniq = Array.from(new Set(urls));
  return uniq.slice(0, maxItems);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && (msg.type === "collect" || msg.type === "collect_detail")) {
    try {
      const data = collectData();
      sendResponse({ ok: true, data });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  } else if (msg && msg.type === "collect_list_links") {
    try {
      const maxItems = Number(msg.maxItems) || 30;
      const links = collectListLinks(maxItems);
      sendResponse({ ok: true, links });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  }
  return true;
});
