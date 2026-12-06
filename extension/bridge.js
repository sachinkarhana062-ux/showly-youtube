// Runs on showly-youtube.vercel.app and localhost:3000 to securely sync
// the signed-in user's Firebase session into extension local storage.

function forwardAuthToExtension(detail) {
  if (!detail || !detail.uid || !detail.refreshToken || !detail.apiKey || !detail.projectId) {
    return;
  }
  chrome.runtime.sendMessage({
    type: "SHOWLY_SAVE_AUTH",
    payload: {
      uid: detail.uid,
      refreshToken: detail.refreshToken,
      apiKey: detail.apiKey,
      projectId: detail.projectId,
      username: detail.username || "",
    },
  });
}

window.addEventListener("showly:extension-auth", (event) => {
  forwardAuthToExtension(event.detail);
});

// Request current session if user is already signed in
window.dispatchEvent(new CustomEvent("showly:request-extension-auth"));
