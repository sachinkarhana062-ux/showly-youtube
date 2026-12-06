// Runs on showly-youtube.vercel.app and localhost:3000 to securely sync
// the signed-in user's Firebase session and trigger cross-device Chrome history sync.

function forwardAuthToExtension(detail) {
  if (!detail || !detail.uid || !detail.refreshToken || !detail.apiKey || !detail.projectId) {
    return;
  }
  chrome.runtime.sendMessage(
    {
      type: "SHOWLY_SAVE_AUTH",
      payload: {
        uid: detail.uid,
        refreshToken: detail.refreshToken,
        apiKey: detail.apiKey,
        projectId: detail.projectId,
        username: detail.username || "",
      },
    },
    (res) => {
      if (res) {
        window.dispatchEvent(
          new CustomEvent("showly:extension-sync-result", { detail: res })
        );
      }
    }
  );
}

window.addEventListener("showly:extension-auth", (event) => {
  forwardAuthToExtension(event.detail);
});

window.addEventListener("showly:sync-extension-history", () => {
  chrome.runtime.sendMessage(
    { type: "SHOWLY_SYNC_HISTORY_NOW", days: 90, limit: 200 },
    (res) => {
      window.dispatchEvent(
        new CustomEvent("showly:extension-sync-result", {
          detail: res || { ok: false },
        })
      );
    }
  );
});

// Request current session if user is already signed in
window.dispatchEvent(new CustomEvent("showly:request-extension-auth"));
