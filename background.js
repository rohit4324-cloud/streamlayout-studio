/**
 * StreamLayout Studio - Background Service Worker (Manifest V3)
 * Handles layout file downloads, extension action clicks, and tab messaging.
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log("🎬 Streamer Shorts Studio extension installed and active.");
});

// Handle messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!request || !request.type) return false;

  if (request.type === "sls-save") {
    try {
      const dataUrl = "data:application/json;charset=utf-8," + encodeURIComponent(request.json);
      const filename = "gta6_layouts/" + (request.name || `layout_${Date.now()}.json`);

      chrome.downloads.download({
        url: dataUrl,
        filename: filename,
        saveAs: !!request.askWhere,
        conflictAction: "uniquify"
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error("Download failed:", chrome.runtime.lastError.message);
          sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          console.log("Layout saved successfully: ID", downloadId, "Path:", filename);
          sendResponse({ ok: true, path: filename, downloadId: downloadId });
        }
      });
      return true; // Keep message channel open for async sendResponse
    } catch (err) {
      console.error("Error processing sls-save:", err);
      sendResponse({ ok: false, error: err.message });
      return false;
    }
  }

  return false;
});

// Handle extension icon click (if not intercepted by popup)
chrome.action.onClicked.addListener((tab) => {
  if (tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { type: "sls-toggle" });
  }
});
