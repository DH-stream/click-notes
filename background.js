chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "CLICK_NOTES_CAPTURE_FULLPAGE") return;

  (async () => {
    try {
      const tabId = sender.tab.id;

      if (!tabId) {
        sendResponse({ error: "No tabId" });
        return;
      }

      // 1. ta screenshot av aktuell viewport
      const image = await chrome.tabs.captureVisibleTab(null, {
        format: "png"
      });

      sendResponse({ image });
    } catch (e) {
      sendResponse({ error: e.message });
    }
  })();

  return true;
});