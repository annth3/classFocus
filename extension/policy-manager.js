// policy-manager.js - ClassFocus Declarative Net Request Engine
// Chỉ quản lý điều hướng trang chính (main_frame) trong phiên học, không đọc nội dung DOM, mật khẩu hay biểu mẫu.

const AUTH_EXCEPTION_DOMAINS = [
  'accounts.google.com',
  'oauth2.googleapis.com',
  'login.microsoftonline.com',
  'github.com'
];

export function extractHostname(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeDomain(domain) {
  return String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split(':')[0];
}

export async function clearAllClassFocusRules() {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  if (removeRuleIds.length > 0) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
  }
}

export async function applyClassFocusPolicy(policy, serverOrigin) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  if (!policy || !policy.active || policy.mode === 'FREE') {
    if (removeRuleIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
    }
    return { applied: 0, mode: policy?.mode || 'FREE' };
  }

  // Check policy expiration
  if (policy.expiresAt && Date.now() > Number(policy.expiresAt)) {
    if (removeRuleIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
    }
    return { applied: 0, mode: 'EXPIRED' };
  }

  const addRules = [];
  let nextId = 100;
  const blockedPageUrl = chrome.runtime.getURL('blocked.html');

  // Always allow ClassFocus server & Chrome extension pages
  const serverHost = serverOrigin ? normalizeDomain(serverOrigin) : null;
  const safeAllowDomains = new Set([
    ...AUTH_EXCEPTION_DOMAINS,
    ...(serverHost ? [serverHost] : []),
    ...(Array.isArray(policy.allowlist) ? policy.allowlist.map(normalizeDomain).filter(Boolean) : [])
  ]);

  if (policy.mode === 'RESTRICTED') {
    const blocklist = Array.isArray(policy.blocklist)
      ? policy.blocklist.map(normalizeDomain).filter(Boolean)
      : [];

    for (const domain of blocklist) {
      if (safeAllowDomains.has(domain)) continue;
      addRules.push({
        id: nextId++,
        priority: 10,
        action: {
          type: 'redirect',
          redirect: { url: `${blockedPageUrl}?domain=${encodeURIComponent(domain)}` }
        },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: ['main_frame']
        }
      });
    }
  } else if (policy.mode === 'FOCUS' || policy.mode === 'ASSESSMENT') {
    // Default redirect rule for all HTTP/HTTPS main_frame navigation
    addRules.push({
      id: 1,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { url: blockedPageUrl }
      },
      condition: {
        urlFilter: '|http*',
        resourceTypes: ['main_frame']
      }
    });

    // Higher-priority allow rules for approved domains & auth endpoints
    for (const domain of safeAllowDomains) {
      addRules.push({
        id: nextId++,
        priority: 100,
        action: { type: 'allow' },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: ['main_frame']
        }
      });
    }

    // Explicit blocklist overrides allow if configured
    const blocklist = Array.isArray(policy.blocklist)
      ? policy.blocklist.map(normalizeDomain).filter(Boolean)
      : [];
    for (const domain of blocklist) {
      addRules.push({
        id: nextId++,
        priority: 200,
        action: {
          type: 'redirect',
          redirect: { url: `${blockedPageUrl}?domain=${encodeURIComponent(domain)}` }
        },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: ['main_frame']
        }
      });
    }
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });

  return { applied: addRules.length, mode: policy.mode };
}
