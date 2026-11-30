// content-bridge.js - Bridges ClassFocus web portal with ClassFocus Student Connect MV3 Extension
(function () {
  function postToPage(type, payload) {
    window.postMessage(
      {
        source: 'classfocus-extension',
        type,
        payload,
      },
      window.location.origin
    );
  }

  function queryExtensionStatus(replyType = 'CLASSFOCUS_EXTENSION_STATUS') {
    try {
      chrome.runtime.sendMessage({ type: 'GET_EXTENSION_STATUS' }, (res) => {
        if (chrome.runtime.lastError) return;
        postToPage(replyType, {
          installed: true,
          version: chrome.runtime.getManifest().version,
          ...(res?.status || {}),
        });
      });
    } catch {
      // Extension context invalidated
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.source !== 'classfocus-web') return;

    if (data.type === 'CLASSFOCUS_PING_EXTENSION') {
      queryExtensionStatus('CLASSFOCUS_PONG');
    } else if (data.type === 'CLASSFOCUS_PAIR_SESSION' && data.payload) {
      chrome.runtime.sendMessage(
        {
          type: 'PAIR_SESSION',
          payload: {
            serverUrl: window.location.origin,
            ...data.payload,
          },
        },
        (res) => {
          if (chrome.runtime.lastError) {
            postToPage('CLASSFOCUS_EXTENSION_STATUS', {
              installed: true,
              paired: false,
              error: chrome.runtime.lastError.message,
            });
            return;
          }
          postToPage('CLASSFOCUS_EXTENSION_STATUS', {
            installed: true,
            version: chrome.runtime.getManifest().version,
            paired: Boolean(res?.ok),
            error: res?.ok ? null : res?.error,
            ...(res?.status || {}),
          });
        }
      );
    } else if (data.type === 'CLASSFOCUS_DISCONNECT_SESSION') {
      chrome.runtime.sendMessage({ type: 'DISCONNECT_SESSION' }, () => {
        queryExtensionStatus('CLASSFOCUS_EXTENSION_STATUS');
      });
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (
      changes.connectionStatus ||
      changes.policyApplied ||
      changes.approvalStatus ||
      changes.sessionCode ||
      changes.policy
    ) {
      queryExtensionStatus('CLASSFOCUS_EXTENSION_STATUS');
    }
  });

  // Announce presence immediately on load
  queryExtensionStatus('CLASSFOCUS_PONG');
})();
