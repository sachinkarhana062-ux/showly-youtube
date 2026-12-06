chrome.storage.local.get(
  ["showlyAuth", "syncCount", "lastSynced"],
  (data) => {
    const statusEl = document.getElementById("status-card");
    const lastEl = document.getElementById("last-card");

    if (data.showlyAuth?.uid) {
      const count = Number(data.syncCount || 0);
      statusEl.innerHTML = `<span class="pill ok">Connected</span><div style="margin-top:6px;">Synced <strong>${count}</strong> desktop watches automatically.</div>`;
    } else {
      statusEl.innerHTML = `<span class="pill warn">Not Linked</span><div style="margin-top:6px;">Open Showly Profile while signed in and click <strong>Link Desktop Extension</strong>.</div>`;
    }

    if (data.lastSynced?.title) {
      lastEl.style.display = "block";
      lastEl.innerHTML = `<div style="color:#a1a1aa;font-size:10px;margin-bottom:3px;">LAST SYNCED</div><div style="font-weight:600;">${escapeHtml(data.lastSynced.title)}</div>`;
    }
  }
);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
