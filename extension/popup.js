document.addEventListener('DOMContentLoaded', async () => {
  const connectView = document.getElementById('connectView');
  const connectedView = document.getElementById('connectedView');
  const statusBadge = document.getElementById('statusBadge');

  const serverUrlInput = document.getElementById('serverUrlInput');
  const sessionCodeInput = document.getElementById('sessionCodeInput');
  const deviceCodeInput = document.getElementById('deviceCodeInput');
  const studentNameInput = document.getElementById('studentNameInput');
  const connectBtn = document.getElementById('connectBtn');
  const connectError = document.getElementById('connectError');

  const infoSessionCode = document.getElementById('infoSessionCode');
  const infoDevice = document.getElementById('infoDevice');
  const infoTeacher = document.getElementById('infoTeacher');
  const infoMode = document.getElementById('infoMode');
  const infoDomain = document.getElementById('infoDomain');

  const reqDomainInput = document.getElementById('reqDomainInput');
  const reqReasonInput = document.getElementById('reqReasonInput');
  const reqAccessBtn = document.getElementById('reqAccessBtn');
  const reqFeedback = document.getElementById('reqFeedback');
  const notifList = document.getElementById('notifList');

  const syncBtn = document.getElementById('syncBtn');
  const disconnectBtn = document.getElementById('disconnectBtn');

  async function renderState() {
    const cfg = await chrome.storage.local.get([
      'serverUrl',
      'sessionCode',
      'deviceName',
      'studentName',
      'sessionInfo',
      'policy',
      'lastDomain',
      'connectionStatus',
      'notifications'
    ]);

    if (cfg.serverUrl) serverUrlInput.value = cfg.serverUrl;
    if (cfg.deviceName) deviceCodeInput.value = cfg.deviceName;
    if (cfg.studentName) studentNameInput.value = cfg.studentName;

    if (cfg.sessionCode && cfg.sessionInfo && cfg.connectionStatus !== 'DISCONNECTED' && cfg.connectionStatus !== 'ENDED' && cfg.connectionStatus !== 'REJECTED') {
      connectView.classList.add('hidden');
      connectedView.classList.remove('hidden');
      statusBadge.textContent =
        cfg.connectionStatus === 'WAITING_APPROVAL'
          ? 'Chờ giáo viên duyệt'
          : cfg.connectionStatus === 'RECONNECTING'
          ? 'Đang kết nối lại'
          : 'Đã kết nối';
      statusBadge.classList.add('connected');

      infoSessionCode.textContent = cfg.sessionCode;
      infoDevice.textContent = cfg.deviceName || 'Laptop học sinh';
      infoTeacher.textContent = cfg.sessionInfo.teacherName || 'Giáo viên';
      infoMode.textContent = cfg.policy?.mode || 'FREE';
      infoDomain.textContent = cfg.lastDomain || '—';

      const notifs = Array.isArray(cfg.notifications) ? cfg.notifications : [];
      notifList.innerHTML = '';
      if (notifs.length === 0) {
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = 'Chưa có thông báo mới.';
        notifList.appendChild(li);
      } else {
        notifs.forEach((n) => {
          const li = document.createElement('li');
          li.textContent = n.message;
          notifList.appendChild(li);
        });
      }
    } else {
      connectView.classList.remove('hidden');
      connectedView.classList.add('hidden');
      statusBadge.textContent =
        cfg.connectionStatus === 'ENDED'
          ? 'Phiên đã kết thúc'
          : cfg.connectionStatus === 'REJECTED'
          ? 'Đã bị từ chối'
          : 'Chưa kết nối';
      statusBadge.classList.remove('connected');
    }
  }

  connectBtn.addEventListener('click', () => {
    connectError.classList.add('hidden');
    const serverUrl = serverUrlInput.value.trim();
    const sessionCode = sessionCodeInput.value.trim().toUpperCase();
    const deviceCode = deviceCodeInput.value.trim();
    const studentName = studentNameInput.value.trim();

    if (!serverUrl || !sessionCode || !deviceCode) {
      connectError.textContent = 'Vui lòng nhập đầy đủ địa chỉ máy chủ, mã phiên và mã laptop.';
      connectError.classList.remove('hidden');
      return;
    }

    connectBtn.disabled = true;
    connectBtn.textContent = 'Đang kết nối...';

    chrome.runtime.sendMessage(
      { type: 'CONNECT_SESSION', payload: { serverUrl, sessionCode, deviceCode, studentName } },
      (res) => {
        connectBtn.disabled = false;
        connectBtn.textContent = 'Kết nối phiên học';
        if (!res?.ok) {
          connectError.textContent = res?.error || 'Không thể kết nối phiên học.';
          connectError.classList.remove('hidden');
          return;
        }
        renderState();
      }
    );
  });

  reqAccessBtn.addEventListener('click', () => {
    const domain = reqDomainInput.value.trim();
    const reason = reqReasonInput.value.trim();
    if (!domain || !reason) {
      reqFeedback.textContent = 'Vui lòng nhập tên miền và lý do sử dụng.';
      reqFeedback.classList.remove('hidden');
      return;
    }
    chrome.runtime.sendMessage({ type: 'REQUEST_ACCESS', payload: { domain, reason } }, (res) => {
      if (res?.ok) {
        reqFeedback.textContent = 'Đã gửi yêu cầu truy cập tới giáo viên.';
        reqDomainInput.value = '';
        reqReasonInput.value = '';
      } else {
        reqFeedback.textContent = res?.error || 'Gửi yêu cầu thất bại.';
      }
      reqFeedback.classList.remove('hidden');
    });
  });

  syncBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'SYNC_NOW' }, () => renderState());
  });

  disconnectBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'DISCONNECT_SESSION' }, () => renderState());
  });

  await renderState();
});
