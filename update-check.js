(() => {
  "use strict";

  const VERSION_URL = new URL("./version.json", document.baseURI);
  const CHECK_INTERVAL_MS = 2 * 60 * 1000;
  let loadedVersion = null;
  let notice = null;
  let updateFound = false;

  async function readVersion() {
    const url = new URL(VERSION_URL.href);
    url.searchParams.set("check", String(Date.now()));
    const response = await fetch(url.href, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" }
    });
    if (!response.ok) throw new Error("Version check failed: " + response.status);
    const data = await response.json();
    return typeof data.version === "string" ? data.version : null;
  }

  function showNotice() {
    if (notice || updateFound) return;
    updateFound = true;
    notice = document.createElement("aside");
    notice.className = "echo-update-notice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");

    const message = document.createElement("span");
    message.textContent = "A new version of Echo is ready.";

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Refresh Echo";
    button.addEventListener("click", () => window.location.reload());

    notice.append(message, button);
    document.body.appendChild(notice);
  }

  async function checkForUpdate() {
    if (document.visibilityState !== "visible" || !navigator.onLine || updateFound) return;
    try {
      const latestVersion = await readVersion();
      if (latestVersion && loadedVersion && latestVersion !== loadedVersion) showNotice();
    } catch (_) {
      // A temporary network failure must never interrupt an active Echo session.
    }
  }

  async function start() {
    try {
      loadedVersion = await readVersion();
    } catch (_) {
      return;
    }
    if (!loadedVersion) return;
    window.setInterval(checkForUpdate, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkForUpdate);
    window.addEventListener("online", checkForUpdate);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
