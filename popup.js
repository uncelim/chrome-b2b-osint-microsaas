const FREE_LIMIT = 10;
let lastExtraction = null;
let isPro = false;

const outputEl = document.getElementById("output");
const badgeEl = document.getElementById("planBadge");
const csvBtn = document.getElementById("csvBtn");
const jsonBtn = document.getElementById("jsonBtn");

function updateBadge() {
  if (isPro) {
    badgeEl.textContent = "Pro Licensed (Unlimited Export)";
    badgeEl.className = "badge pro";
  } else {
    badgeEl.textContent = "Free Plan (10 items / export)";
    badgeEl.className = "badge";
  }
}

if (typeof chrome !== "undefined" && chrome.storage) {
  chrome.storage.local.get(["pagepulse_pro"], (res) => {
    isPro = Boolean(res.pagepulse_pro);
    updateBadge();
  });
}

function extractInPage() {
  const text = document.body ? document.body.innerText || "" : "";
  const emails = Array.from(new Set(text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []));
  const prices = Array.from(new Set(text.match(/(?:\$|€|£|₺)\s?\d[\d.,]{0,12}/g) || []));
  const anchors = Array.from(document.querySelectorAll("a[href]")).map((a) => a.href);
  const socials = Array.from(
    new Set(anchors.filter((h) => /linkedin\.com|twitter\.com|x\.com|instagram\.com|github\.com/i.test(h)))
  );
  return {
    url: location.href,
    title: document.title,
    scannedAtUtc: new Date().toISOString(),
    emails,
    prices,
    socials,
  };
}

document.getElementById("scanBtn").addEventListener("click", async () => {
  outputEl.textContent = "Scanning active tab...";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractInPage,
    });
    lastExtraction = result;
    const cap = isPro ? 500 : FREE_LIMIT;
    outputEl.textContent =
      `Page: ${result.title}\n` +
      `Prices (${result.prices.length}): ${result.prices.slice(0, cap).join(", ") || "none"}\n` +
      `Emails (${result.emails.length}): ${result.emails.slice(0, cap).join(", ") || "none"}\n` +
      `Socials (${result.socials.length}): ${result.socials.slice(0, cap).join(", ") || "none"}`;
    csvBtn.disabled = false;
    jsonBtn.disabled = false;
  } catch (err) {
    outputEl.textContent = "Scan error: " + String(err);
  }
});

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

csvBtn.addEventListener("click", () => {
  if (!lastExtraction) return;
  const cap = isPro ? 500 : FREE_LIMIT;
  const rows = [["type", "value", "source_url"]];
  lastExtraction.prices.slice(0, cap).forEach((v) => rows.push(["price", v, lastExtraction.url]));
  lastExtraction.emails.slice(0, cap).forEach((v) => rows.push(["email", v, lastExtraction.url]));
  lastExtraction.socials.slice(0, cap).forEach((v) => rows.push(["social", v, lastExtraction.url]));
  const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(",")).join("\n");
  downloadBlob("pagepulse-export.csv", csv, "text/csv;charset=utf-8");
});

jsonBtn.addEventListener("click", () => {
  if (!lastExtraction) return;
  const cap = isPro ? 500 : FREE_LIMIT;
  const payload = {
    ...lastExtraction,
    prices: lastExtraction.prices.slice(0, cap),
    emails: lastExtraction.emails.slice(0, cap),
    socials: lastExtraction.socials.slice(0, cap),
  };
  downloadBlob("pagepulse-export.json", JSON.stringify(payload, null, 2), "application/json");
});

document.getElementById("activateBtn").addEventListener("click", async () => {
  const key = document.getElementById("licenseInput").value.trim();
  if (!key) return;
  outputEl.textContent = "Verifying Lemon Squeezy license...";
  try {
    const resp = await fetch("https://api.lemonsqueezy.com/v1/licenses/validate", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ license_key: key }),
    });
    const data = await resp.json();
    if (data && data.valid) {
      isPro = true;
      chrome.storage.local.set({ pagepulse_pro: true, pagepulse_key: key });
      updateBadge();
      outputEl.textContent = "Pro license activated! Unlimited CSV/JSON export unlocked.";
    } else {
      outputEl.textContent = "Invalid license key.";
    }
  } catch (err) {
    outputEl.textContent = "License verification failed: " + String(err);
  }
});
