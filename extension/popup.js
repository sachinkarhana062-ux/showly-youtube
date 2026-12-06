function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderPopup() {
  chrome.storage.local.get(
    ["showlyAuth", "syncCount", "lastSynced", "lastHistorySyncAt"],
    (data) => {
      const statusEl = document.getElementById("status-card");
      const lastEl = document.getElementById("last-card");
      const syncBtn = document.getElementById("sync-now-btn");

      if (data.showlyAuth?.uid) {
        const count = Number(data.syncCount || 0);
        const lastCheck = data.lastHistorySyncAt
          ? new Date(data.lastHistorySyncAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Pending";
        statusEl.innerHTML = `<span class="pill ok">Google Sync Connected</span><div style="margin-top:6px;">Synced <strong>${count}</strong> watches across your linked Chrome history (checked ${escapeHtml(lastCheck)}).</div>`;
        syncBtn.style.display = "block";
      } else {
        statusEl.innerHTML = `<span class="pill warn">Not Linked</span><div style="margin-top:6px;">Open Showly Profile while signed in and click <strong>Link Desktop Extension</strong>.</div>`;
        syncBtn.style.display = "none";
      }

      if (data.lastSynced?.title) {
        lastEl.style.display = "block";
        lastEl.innerHTML = `<div style="color:#a1a1aa;font-size:10px;margin-bottom:3px;">LAST SYNCED</div><div style="font-weight:600;">${escapeHtml(data.lastSynced.title)}</div>`;
      }
    }
  );
}

document.getElementById("sync-now-btn").addEventListener("click", () => {
  const btn = document.getElementById("sync-now-btn");
  const fb = document.getElementById("sync-feedback");
  btn.disabled = true;
  btn.textContent = "Syncing Chrome History...";
  fb.style.display = "none";

  chrome.runtime.sendMessage(
    { type: "SHOWLY_SYNC_HISTORY_NOW", days: 90, limit: 200 },
    (res) => {
      btn.disabled = false;
      btn.textContent = "Sync Google Chrome History Now";
      fb.style.display = "block";
      if (res?.ok) {
        fb.textContent = `Imported ${res.imported} watches from your Chrome history.`;
      } else {
        fb.textContent = res?.error || "Sync failed. Re-link from Showly Profile.";
      }
      renderPopup();
    }
  );
});

renderPopup();
