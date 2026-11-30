// background.js - ClassFocus Student Connect Service Worker (Manifest V3)
import { applyClassFocusPolicy, clearAllClassFocusRules, extractHostname } from './policy-manager.js';
import { apiRequest, getStoredConfig, setStoredConfig } from './connection-manager.js';

const HEARTBEAT_ALARM = 'classfocus_heartbeat';
const CLEANUP_ALARM = 'classfocus_policy_expiry_check';

chrome.runtime.onInstalled.addListener(async () => {
  await setupAlarms();
  await syncFromServer();
});

chrome.runtime.onStartup.addListener(async () => {
  await setupAlarms();
  await syncFromServer();
});

async function setupAlarms() {
  await chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 0.25 }); // ~15s heartbeat
  await chrome.alarms.create(CLEANUP_ALARM, { periodInMinutes: 0.5 });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === HEARTBEAT_ALARM) {
    await sendHeartbeatAndPullCommands();
  } else if (alarm.name === CLEANUP_ALARM) {
    await verifyPolicyExpiration();
  }
});

// Track active tab domain changes even when ClassFocus web tab is in background
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab?.url) {
      await reportActiveDomain(tab.url);
    }
  } catch {
    // Tab might be closed
  }
});

chrome.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (tab.active && changeInfo.url) {
    await reportActiveDomain(changeInfo.url);
  }
});

async function getCurrentTabDomain() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs[0]?.url) {
      return extractHostname(tabs[0].url);
    }
  } catch {
    // Ignore
  }
  return null;
}

async function reportActiveDomain(rawUrl) {
  const domain = extractHostname(rawUrl);
  if (!domain) return;

  const cfg = await getStoredConfig();
  if (
    !cfg.serverUrl ||
    !cfg.sessionCode ||
    !cfg.deviceId ||
    !cfg.deviceToken ||
    cfg.approvalStatus !== 'APPROVED' ||
    cfg.connectionStatus === 'ENDED'
  ) {
    return;
  }

  await setStoredConfig({ lastDomain: domain });

  try {
    await apiRequest(cfg.serverUrl, '/api/extension/event', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.deviceToken}` },
      body: JSON.stringify({
        sessionCode: cfg.sessionCode,
        deviceId: cfg.deviceId,
        domain
      })
    });
  } catch {
    // Will retry on next heartbeat
  }
}

async function verifyPolicyExpiration() {
  const cfg = await getStoredConfig();
  if (cfg.policy?.expiresAt && Date.now() > Number(cfg.policy.expiresAt)) {
    await clearAllClassFocusRules();
    await setStoredConfig({
      policy: { ...cfg.policy, active: false, mode: 'FREE' },
      policyApplied: false,
      connectionStatus: 'ENDED',
      sessionInfo: null
    });
  }
}

async function syncFromServer() {
  const cfg = await getStoredConfig();
  if (!cfg.serverUrl || !cfg.sessionCode || !cfg.deviceId || !cfg.deviceToken) {
    await clearAllClassFocusRules();
    await setStoredConfig({ policyApplied: false });
    return;
  }
  await sendHeartbeatAndPullCommands();
}

async function applyAndAckPolicy(serverUrl, deviceToken, approvalStatus, policy) {
  if (approvalStatus !== 'APPROVED' || !policy) {
    await clearAllClassFocusRules();
    return false;
  }
  const result = await applyClassFocusPolicy(policy, serverUrl);
  const applied = result.mode !== 'EXPIRED';
  try {
    await apiRequest(serverUrl, '/api/extension/policy-ack', {
      method: 'POST',
      headers: { Authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({
        applied,
        version: policy.version || 1,
        mode: result.mode
      })
    });
  } catch {
    // Retry on next heartbeat
  }
  return applied;
}

async function sendHeartbeatAndPullCommands() {
  const cfg = await getStoredConfig();
  if (!cfg.serverUrl || !cfg.sessionCode || !cfg.deviceId || !cfg.deviceToken) return;

  const currentDomain = await getCurrentTabDomain();
  try {
    const res = await apiRequest(cfg.serverUrl, '/api/extension/heartbeat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.deviceToken}` },
      body: JSON.stringify({
        sessionCode: cfg.sessionCode,
        deviceId: cfg.deviceId,
        currentDomain: currentDomain || cfg.lastDomain || null
      })
    });

    if (res.sessionEnded) {
      await clearAllClassFocusRules();
      await setStoredConfig({
        sessionInfo: null,
        policy: { active: false, mode: 'FREE', allowlist: [], blocklist: [] },
        policyApplied: false,
        approvalStatus: res.rejected ? 'REJECTED' : cfg.approvalStatus,
        connectionStatus: res.rejected ? 'REJECTED' : 'ENDED'
      });
      return;
    }

    const approvalStatus = res.approvalStatus || cfg.approvalStatus || 'PENDING_APPROVAL';
    let policyApplied = false;
    if (res.policy) {
      policyApplied = await applyAndAckPolicy(cfg.serverUrl, cfg.deviceToken, approvalStatus, res.policy);
    }

    await setStoredConfig({
      approvalStatus,
      policy: res.policy || cfg.policy,
      policyApplied,
      sessionInfo: res.sessionInfo || cfg.sessionInfo,
      connectionStatus: approvalStatus === 'APPROVED' ? 'CONNECTED' : 'WAITING_APPROVAL',
      lastSyncedAt: Date.now()
    });

    if (approvalStatus === 'APPROVED' && Array.isArray(res.pendingCommands) && res.pendingCommands.length > 0) {
      for (const cmd of res.pendingCommands) {
        await executeVerifiedCommand(cfg, cmd);
      }
    }

    if (Array.isArray(res.notifications) && res.notifications.length > 0) {
      const existing = Array.isArray(cfg.notifications) ? cfg.notifications : [];
      const merged = [...res.notifications, ...existing].slice(0, 15);
      await setStoredConfig({ notifications: merged });
    }
  } catch {
    await setStoredConfig({ connectionStatus: 'RECONNECTING' });
  }
}

async function executeVerifiedCommand(cfg, cmd) {
  let status = 'Executed';
  let detail = 'Đã thực thi thành công';

  try {
    if (cmd.commandType === 'OPEN_URL' && cmd.payload?.url) {
      const targetUrl = String(cmd.payload.url);
      if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
        await chrome.tabs.create({ url: targetUrl, active: true });
      } else {
        status = 'Failed';
        detail = 'URL không hợp lệ';
      }
    } else if (cmd.commandType === 'REFRESH_POLICY' && cmd.payload?.policy) {
      const applied = await applyAndAckPolicy(cfg.serverUrl, cfg.deviceToken, 'APPROVED', cmd.payload.policy);
      await setStoredConfig({ policy: cmd.payload.policy, policyApplied: applied });
    } else if (cmd.commandType === 'SEND_MESSAGE' && cmd.payload?.message) {
      const existing = Array.isArray(cfg.notifications) ? cfg.notifications : [];
      await setStoredConfig({
        notifications: [
          { id: cmd.id, message: cmd.payload.message, createdAt: Date.now() },
          ...existing
        ].slice(0, 15)
      });
    } else {
      status = 'Failed';
      detail = 'Extension trình duyệt không hỗ trợ lệnh cấp hệ điều hành.';
    }
  } catch (err) {
    status = 'Failed';
    detail = err?.message || 'Lỗi thực thi trong trình duyệt';
  }

  try {
    await apiRequest(cfg.serverUrl, '/api/extension/command-ack', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.deviceToken}` },
      body: JSON.stringify({
        commandId: cmd.id,
        deviceId: cfg.deviceId,
        status,
        detail
      })
    });
  } catch {
    // Ignore ack error
  }
}

async function buildExtensionStatusSummary() {
  const cfg = await getStoredConfig();
  return {
    paired: Boolean(
      cfg.sessionCode &&
      cfg.deviceToken &&
      cfg.connectionStatus !== 'DISCONNECTED' &&
      cfg.connectionStatus !== 'ENDED' &&
      cfg.connectionStatus !== 'REJECTED'
    ),
    sessionCode: cfg.sessionCode || null,
    deviceId: cfg.deviceId || null,
    approvalStatus: cfg.approvalStatus || null,
    connectionStatus: cfg.connectionStatus || 'DISCONNECTED',
    policyApplied: Boolean(cfg.policyApplied),
    lastDomain: cfg.lastDomain || null,
    lastSyncedAt: cfg.lastSyncedAt || null
  };
}

// Handle messages from popup.js, blocked.js, and content-bridge.js
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === 'GET_EXTENSION_STATUS') {
        const status = await buildExtensionStatusSummary();
        sendResponse({ ok: true, status });
      } else if (message.type === 'PAIR_SESSION') {
        const { serverUrl, sessionCode, deviceId, deviceCode, studentName, deviceToken } = message.payload;
        const result = await apiRequest(serverUrl, '/api/extension/pair', {
          method: 'POST',
          headers: { Authorization: `Bearer ${deviceToken}` },
          body: JSON.stringify({ sessionCode, deviceId, deviceToken })
        });
        if (result.sessionEnded) {
          await clearAllClassFocusRules();
          await setStoredConfig({
            sessionInfo: null,
            policyApplied: false,
            connectionStatus: 'ENDED'
          });
          sendResponse({ ok: false, error: 'Phiên học đã kết thúc.', status: await buildExtensionStatusSummary() });
          return;
        }
        const approvalStatus = result.approvalStatus || 'PENDING_APPROVAL';
        const policyApplied = await applyAndAckPolicy(serverUrl, deviceToken, approvalStatus, result.policy);
        await setStoredConfig({
          serverUrl,
          sessionCode: result.sessionInfo.code,
          deviceId: result.deviceId,
          deviceName: deviceCode || result.device?.deviceCode || 'Laptop',
          studentName: studentName || result.device?.studentName || '',
          deviceToken,
          approvalStatus,
          sessionInfo: result.sessionInfo,
          policy: result.policy,
          policyApplied,
          connectionStatus: approvalStatus === 'APPROVED' ? 'CONNECTED' : 'WAITING_APPROVAL',
          lastSyncedAt: Date.now()
        });
        await setupAlarms();
        sendResponse({ ok: true, result, status: await buildExtensionStatusSummary() });
      } else if (message.type === 'CONNECT_SESSION') {
        const { serverUrl, sessionCode, deviceCode, studentName } = message.payload;
        const result = await apiRequest(serverUrl, '/api/extension/connect', {
          method: 'POST',
          body: JSON.stringify({ sessionCode, deviceCode, studentName })
        });
        const approvalStatus = result.approvalStatus || 'PENDING_APPROVAL';
        const policyApplied = await applyAndAckPolicy(serverUrl, result.token, approvalStatus, result.policy);
        await setStoredConfig({
          serverUrl,
          sessionCode: result.sessionInfo.code,
          deviceId: result.deviceId,
          deviceName: deviceCode,
          studentName,
          deviceToken: result.token,
          approvalStatus,
          sessionInfo: result.sessionInfo,
          policy: result.policy,
          policyApplied,
          connectionStatus: approvalStatus === 'APPROVED' ? 'CONNECTED' : 'WAITING_APPROVAL',
          notifications: []
        });
        await setupAlarms();
        sendResponse({ ok: true, result });
      } else if (message.type === 'DISCONNECT_SESSION') {
        await clearAllClassFocusRules();
        await setStoredConfig({
          sessionCode: null,
          deviceToken: null,
          sessionInfo: null,
          approvalStatus: null,
          policyApplied: false,
          policy: { active: false, mode: 'FREE', allowlist: [], blocklist: [] },
          connectionStatus: 'DISCONNECTED'
        });
        sendResponse({ ok: true });
      } else if (message.type === 'REQUEST_ACCESS') {
        const cfg = await getStoredConfig();
        const result = await apiRequest(cfg.serverUrl, '/api/extension/access-request', {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfg.deviceToken}` },
          body: JSON.stringify({
            sessionCode: cfg.sessionCode,
            deviceId: cfg.deviceId,
            domain: message.payload.domain,
            reason: message.payload.reason
          })
        });
        sendResponse({ ok: true, result });
      } else if (message.type === 'SYNC_NOW') {
        await sendHeartbeatAndPullCommands();
        const cfg = await getStoredConfig();
        sendResponse({ ok: true, cfg });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Lỗi kết nối' });
    }
  })();
  return true;
});
