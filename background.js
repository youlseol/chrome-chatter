// Background Service Worker - Extension Lifecycle Management

/**
 * Tab-specific side panel management
 * Each tab can have its own independent side panel state
 */

// Track which tabs have the side panel enabled
const tabsWithPanel = new Set();
let lastActiveTabId = null;

// Open side panel for specific tab when extension icon is clicked
chrome.action.onClicked.addListener(async (tab) => {
  try {
    const activeTab = tab?.id
      ? tab
      : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    const tabId = activeTab?.id;
    if (!tabId) {
      console.warn('[Page Context Chat] No active tab found for side panel');
      return;
    }
    if (activeTab?.url && /^(chrome|edge|about|file):/i.test(activeTab.url)) {
      console.warn('[Page Context Chat] Side panel not available on special pages:', activeTab.url);
      return;
    }

    if (tabsWithPanel.has(tabId)) {
      // Panel is open for this tab, close it by disabling
      await chrome.sidePanel.setOptions({
        tabId,
        enabled: false,
      });
      tabsWithPanel.delete(tabId);
      console.log(`[Page Context Chat] Side panel closed for tab ${tabId}`);
    } else {
      // Enable and open panel for this specific tab
      await chrome.sidePanel.setOptions({
        tabId,
        path: 'sidepanel.html',
        enabled: true,
      });
      if (activeTab?.windowId != null) {
        await chrome.sidePanel.open({ windowId: activeTab.windowId });
      } else {
        await chrome.sidePanel.open({ tabId });
      }
      tabsWithPanel.add(tabId);
      console.log(`[Page Context Chat] Side panel opened for tab ${tabId}`);
    }
  } catch (error) {
    console.error('Failed to toggle side panel:', error);
  }
});

// Keep default action click behavior enabled, but we still toggle per-tab state
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error('Failed to set panel behavior:', error));

// Hide side panel when switching tabs unless that tab is enabled
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const newTabId = activeInfo.tabId;
    if (lastActiveTabId && lastActiveTabId !== newTabId) {
      await chrome.sidePanel.setOptions({
        tabId: lastActiveTabId,
        enabled: false,
      });
    }

    const enabled = tabsWithPanel.has(newTabId);
    await chrome.sidePanel.setOptions({
      tabId: newTabId,
      path: 'sidepanel.html',
      enabled,
    });

    if (enabled) {
      await chrome.sidePanel.open({ tabId: newTabId });
    }
    lastActiveTabId = newTabId;
  } catch (error) {
    console.error('Failed to handle tab activation for side panel:', error);
  }
});

// Clean up when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabsWithPanel.has(tabId)) {
    tabsWithPanel.delete(tabId);
    console.log(`[Page Context Chat] Cleaned up panel state for closed tab ${tabId}`);
  }
});

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[Page Context Chat] Extension installed');
    
    // Set default settings
    chrome.storage.local.set({
      serverUrl: 'http://localhost:3000',
      autoContext: true,
      streamResponse: true,
    });
    
  } else if (details.reason === 'update') {
    console.log('[Page Context Chat] Extension updated');
  }
});

// Handle messages from content scripts or side panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getActiveTab') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ tab: tabs[0] || null });
    });
    return true; // Keep message channel open for async response
  }

  if (request.action === 'injectContentScript') {
    const tabId = request.tabId;
    chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    })
    .then(() => sendResponse({ success: true }))
    .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// Keep service worker alive (for long-running connections)
const keepAlive = () => setInterval(chrome.runtime.getPlatformInfo, 20000);
chrome.runtime.onStartup.addListener(keepAlive);
keepAlive();

console.log('[Page Context Chat] Background service worker started');
