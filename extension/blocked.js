document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const domainFromQuery = params.get('domain');

  const cfg = await chrome.storage.local.get(['sessionInfo', 'policy', 'lastDomain']);
  const allowlist = Array.isArray(cfg.policy?.allowlist) ? cfg.policy.allowlist : [];

  const targetDomain = domainFromQuery || cfg.lastDomain || 'Website ngoài danh sách';
  document.getElementById('blockedDomain').textContent = targetDomain;
  document.getElementById('lessonTopic').textContent = cfg.sessionInfo?.topic || 'Đang trong giờ học';
  document.getElementById('teacherName').textContent = cfg.sessionInfo?.teacherName || 'Giáo viên phụ trách';
  document.getElementById('policyMode').textContent = cfg.policy?.mode || 'FOCUS';

  if (cfg.sessionInfo?.endsAt) {
    const mins = Math.max(0, Math.round((cfg.sessionInfo.endsAt - Date.now()) / 60000));
    document.getElementById('remainingTime').textContent = `${mins} phút`;
  }

  document.getElementById('reqDomain').value = domainFromQuery || '';

  const allowedList = document.getElementById('allowedList');
  if (allowlist.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Chưa có danh sách cụ thể.';
    allowedList.appendChild(li);
  } else {
    allowlist.forEach((d) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `https://${d}`;
      a.textContent = d;
      li.appendChild(a);
      allowedList.appendChild(li);
    });
  }

  document.getElementById('backBtn').addEventListener('click', () => {
    if (allowlist.length > 0) {
      window.location.href = `https://${allowlist[0]}`;
    } else {
      window.history.back();
    }
  });

  document.getElementById('showAllowedBtn').addEventListener('click', () => {
    document.getElementById('allowedPanel').classList.toggle('open');
  });

  document.getElementById('toggleRequestBtn').addEventListener('click', () => {
    document.getElementById('requestPanel').classList.toggle('open');
  });

  document.getElementById('submitReqBtn').addEventListener('click', () => {
    const domain = document.getElementById('reqDomain').value.trim();
    const reason = document.getElementById('reqReason').value.trim();
    const statusEl = document.getElementById('reqStatus');

    if (!domain || !reason) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'Vui lòng nhập đầy đủ tên miền và lý do.';
      return;
    }

    chrome.runtime.sendMessage({ type: 'REQUEST_ACCESS', payload: { domain, reason } }, (res) => {
      if (res?.ok) {
        statusEl.style.color = '#059669';
        statusEl.textContent = 'Đã gửi yêu cầu truy cập tới giáo viên. Vui lòng chờ phê duyệt.';
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = res?.error || 'Không thể gửi yêu cầu.';
      }
    });
  });
});
