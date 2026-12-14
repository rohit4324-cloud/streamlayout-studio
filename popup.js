document.getElementById("btn-launch")?.addEventListener("click", async () => {
  const status = document.getElementById("status-text");
  status.textContent = "Connecting to player...";

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      status.textContent = "❌ No active tab found.";
      return;
    }

    // Try messaging the tab directly
    chrome.tabs.sendMessage(tab.id, { type: "sls-toggle" }, async (response) => {
      if (chrome.runtime.lastError) {
        // If content script was not injected yet, inject it manually
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ["content.js"]
          });
          // Wait a tick and toggle
          setTimeout(() => {
            chrome.tabs.sendMessage(tab.id, { type: "sls-toggle" });
            status.textContent = "✓ Studio opened!";
            setTimeout(() => window.close(), 1000);
          }, 300);
        } catch (injectErr) {
          status.textContent = "Please open YouTube or Twitch first!";
        }
      } else {
        status.textContent = "✓ Studio opened!";
        setTimeout(() => window.close(), 1000);
      }
    });
  } catch (err) {
    status.textContent = "Error: " + err.message;
  }
});
