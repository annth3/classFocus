// connection-manager.js - Manages resilient communication with ClassFocus backend

export async function getStoredConfig() {
  const data = await chrome.storage.local.get([
    'serverUrl',
    'sessionCode',
    'deviceId',
    'deviceName',
    'studentName',
    'deviceToken',
    'approvalStatus',
    'sessionInfo',
    'policy',
    'policyApplied',
    'connectionStatus',
    'lastDomain',
    'lastSyncedAt',
    'notifications'
  ]);
  return data;
}

export async function setStoredConfig(patch) {
  await chrome.storage.local.set(patch);
}

export async function apiRequest(serverUrl, path, options = {}) {
  const base = String(serverUrl || '').replace(/\/+$/, '');
  if (!base) {
    throw new Error('Chưa cấu hình địa chỉ máy chủ ClassFocus.');
  }
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || `HTTP ${res.status}`);
  }
  return payload;
}
