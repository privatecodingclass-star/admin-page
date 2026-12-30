const sidebar = document.querySelector('.sidebar');
const sidebarToggle = document.querySelector('.sidebar-toggle');
const sidebarBackdrop = document.querySelector('.sidebar-backdrop');
const sidebarLinks = [...document.querySelectorAll('.sidebar-link')];
const panels = [...document.querySelectorAll('.panel')];
const currentPage = document.querySelector('#current-page');

try {
  const adminSession = JSON.parse(sessionStorage.getItem('relasihukum.admin.session') || 'null');
  const username = String(adminSession?.username || 'Administrator').trim() || 'Administrator';
  const usernameDisplay = document.querySelector('#admin-profile-username');
  const avatar = document.querySelector('#admin-profile-avatar');
  if (usernameDisplay) usernameDisplay.textContent = username;
  if (avatar) avatar.textContent = Array.from(username)[0]?.toUpperCase() || 'A';
} catch (_) {
  // The page-level session check redirects invalid sessions to login.
}

document.querySelector('#admin-logout')?.addEventListener('click', () => {
  sessionStorage.removeItem('relasihukum.admin.session');
  window.location.replace('login.html');
});

const pageNames = {
  analisis: 'Analisis',
  pesan: 'Pesan Masuk',
  artikel: 'Artikel',
  regulasi: 'Regulasi',
  draft: 'Draft Dokumen',
  pengaturan: 'Pengaturan',
};

function isDraftShown(value) {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  return normalized !== 'false' && normalized !== '0' && normalized !== 'no';
}

function closeSidebar() {
  sidebar?.classList.remove('open');
  sidebarBackdrop?.classList.remove('open');
  sidebarToggle?.setAttribute('aria-expanded', 'false');
  sidebarToggle?.setAttribute('aria-label', 'Buka navigasi');
}

function openPanel(name) {
  sidebarLinks.forEach((link) => {
    const active = link.dataset.panel === name;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  panels.forEach((panel) => {
    panel.hidden = panel.id !== `panel-${name}`;
    panel.classList.toggle('active-panel', !panel.hidden);
  });

  if (currentPage) currentPage.textContent = pageNames[name] || 'Analisis';
  if (name === 'pesan') loadMessages();
  if (name === 'pengaturan') loadSettings();
  if (name === 'regulasi') loadRegulations();
  if (name === 'draft') loadDraftDocuments();
  closeSidebar();
}

sidebarLinks.forEach((link) => {
  link.addEventListener('click', () => openPanel(link.dataset.panel));
});

document.querySelectorAll('[data-open-panel]').forEach((button) => {
  button.addEventListener('click', () => openPanel(button.dataset.openPanel));
});

let messagesCache = [];
let messagesLoadingPromise = null;
let pendingMessageDeleteId = null;
const pendingImportantMessageIds = new Set();

function updateMessagesBadge() {
  const badge = document.querySelector('#messages-unread-badge');
  if (!badge) return;
  const unread = messagesCache.filter((message) => !message.isRead).length;
  badge.hidden = unread === 0;
  badge.textContent = unread > 99 ? '99+' : String(unread);
  badge.setAttribute('aria-label', `${unread} pesan belum dibaca`);
  badge.title = `${unread} pesan belum dibaca`;
}

function renderMessages() {
  const panel = document.querySelector('#panel-pesan');
  if (!panel) return;
  let status = panel.querySelector('#messages-status');
  let list = panel.querySelector('#messages-list');
  if (!status || !list) {
    panel.querySelector('.module-empty')?.remove();
    status = document.createElement('div');
    status.id = 'messages-status';
    status.className = 'article-status';
    status.setAttribute('role', 'status');
    list = document.createElement('div');
    list.id = 'messages-list';
    list.className = 'article-list';
    panel.append(status, list);
  }
  list.removeAttribute('aria-busy');
  list.classList.remove('is-loading');
  list.replaceChildren();
  if (!messagesCache.length) {
    const empty = document.createElement('div');
    empty.className = 'module-empty';
    empty.innerHTML = '<span class="module-empty-icon">&#9679;</span><h2>Belum ada pesan masuk</h2><p>Pesan dari pengunjung akan ditampilkan di sini.</p>';
    list.append(empty);
    return;
  }
  const table = document.createElement('table');
  table.className = 'article-table messages-table';
  table.innerHTML = '<thead><tr><th>Dikirim</th><th>Pengirim</th><th>Pesan</th><th>Status</th><th>Aksi</th></tr></thead>';
  const body = document.createElement('tbody');
  messagesCache.forEach((message) => {
    const row = document.createElement('tr');
    row.dataset.messageOpen = message.id;
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `Buka pesan dari ${message.nama || 'pengunjung'}`);
    if (!message.isRead) row.classList.add('message-unread');
    const sentCell = document.createElement('td');
    const sentDate = new Date(message.dikirimPada);
    sentCell.textContent = Number.isNaN(sentDate.getTime()) ? message.dikirimPada : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(sentDate);
    const senderCell = document.createElement('td');
    const senderName = document.createElement('strong');
    senderName.textContent = message.nama || 'Tanpa nama';
    const senderEmail = document.createElement('a');
    senderEmail.href = `mailto:${message.email}`;
    senderEmail.textContent = message.email || '—';
    const visitorId = document.createElement('small');
    visitorId.className = 'message-visitor-id';
    visitorId.textContent = `ID pengunjung: ${message.visitorId || '—'}`;
    senderCell.append(senderName, document.createElement('br'), senderEmail, document.createElement('br'), visitorId);
    const messageCell = document.createElement('td');
    messageCell.className = 'messages-copy';
    const preview = String(message.pesan || '').trim();
    messageCell.textContent = preview.length > 140 ? `${preview.slice(0, 140)}…` : preview;
    const readCell = document.createElement('td');
    const readStatus = document.createElement('span');
    readStatus.className = `publish-status ${message.isRead ? 'unpublished' : 'published'}`;
    readStatus.textContent = message.isRead ? 'Dibaca' : 'Belum dibaca';
    readCell.append(readStatus);
    const actionCell = document.createElement('td');
    actionCell.className = 'message-actions';
    const actionButtons = document.createElement('div');
    actionButtons.className = 'message-action-buttons';
    const importantButton = document.createElement('button');
    importantButton.type = 'button';
    importantButton.className = `message-icon-button message-star-button${message.important ? ' is-important' : ''}`;
    importantButton.disabled = pendingImportantMessageIds.has(message.id);
    importantButton.dataset.messageImportant = message.id;
    importantButton.setAttribute('aria-label', message.important ? 'Hapus tanda penting' : 'Tandai penting');
    importantButton.title = message.important ? 'Hapus tanda penting' : 'Tandai penting';
    importantButton.textContent = message.important ? '★' : '☆';
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'message-icon-button message-delete-button';
    deleteButton.dataset.messageDelete = message.id;
    deleteButton.setAttribute('aria-label', 'Hapus pesan');
    deleteButton.title = 'Hapus pesan';
    deleteButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 3v6m4-6v6"/></svg>';
    actionButtons.append(importantButton, deleteButton);
    actionCell.append(actionButtons);
    row.append(sentCell, senderCell, messageCell, readCell, actionCell);
    body.append(row);
  });
  table.append(body);
  list.append(table);
}

function showMessagesSkeleton() {
  renderMessages();
  const status = document.querySelector('#messages-status');
  const list = document.querySelector('#messages-list');
  if (!list) return;
  if (status) {
    status.textContent = '';
    status.removeAttribute('aria-busy');
    status.classList.remove('is-error');
  }
  list.classList.add('is-loading');
  list.setAttribute('aria-busy', 'true');
  const skeleton = document.createElement('div');
  skeleton.className = 'messages-skeleton';
  skeleton.setAttribute('role', 'status');
  skeleton.setAttribute('aria-label', 'Memuat pesan');
  for (let index = 0; index < 4; index += 1) {
    const row = document.createElement('div');
    row.className = 'messages-skeleton-row';
    for (let cell = 0; cell < 5; cell += 1) {
      const line = document.createElement('span');
      line.className = `message-skeleton-line line-${cell + 1}`;
      row.append(line);
    }
    skeleton.append(row);
  }
  list.replaceChildren(skeleton);
}

async function finishMessagesSkeletonHandoff() {
  const list = document.querySelector('#messages-list');
  const skeleton = list?.querySelector('.messages-skeleton');
  if (!skeleton) return;
  skeleton.classList.add('is-leaving');
  await new Promise((resolve) => window.setTimeout(resolve, 200));
}

async function loadMessages() {
  showMessagesSkeleton();
  const status = document.querySelector('#messages-status');
  try {
    if (!messagesLoadingPromise) {
      messagesLoadingPromise = fetch(`${apiUrl()}?action=messages`).then((response) => response.json()).finally(() => { messagesLoadingPromise = null; });
    }
    const result = await messagesLoadingPromise;
    if (!result.ok) throw new Error(result.error || 'Gagal memuat pesan.');
    await finishMessagesSkeletonHandoff();
    messagesCache = result.data || [];
    updateMessagesBadge();
    renderMessages();
    const latestStatus = document.querySelector('#messages-status');
    if (latestStatus) latestStatus.textContent = `${messagesCache.length} pesan masuk.`;
  } catch (error) {
    await finishMessagesSkeletonHandoff();
    const latestStatus = document.querySelector('#messages-status');
    if (latestStatus) {
      latestStatus.textContent = error.message || 'Pesan belum dapat dimuat.';
      latestStatus.classList.add('is-error');
    }
    const list = document.querySelector('#messages-list');
    if (list) {
      list.removeAttribute('aria-busy');
      list.classList.remove('is-loading');
      const errorState = document.createElement('div');
      errorState.className = 'module-empty';
      errorState.innerHTML = '<span class="module-empty-icon">!</span><h2>Pesan belum dapat dimuat</h2><p>Buka tab Pesan kembali untuk mencoba lagi.</p>';
      list.replaceChildren(errorState);
    }
  }
}

async function openMessageDetail(messageId) {
  const message = messagesCache.find((item) => item.id === messageId);
  if (!message) return;
  document.querySelector('#message-detail-title').textContent = message.nama || 'Pesan pengunjung';
  document.querySelector('#message-detail-email').textContent = message.email || '—';
  document.querySelector('#message-detail-email').href = `mailto:${message.email || ''}`;
  document.querySelector('#message-detail-visitor').textContent = message.visitorId || '—';
  const sentDate = new Date(message.dikirimPada);
  document.querySelector('#message-detail-date').textContent = Number.isNaN(sentDate.getTime()) ? message.dikirimPada : new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short' }).format(sentDate);
  document.querySelector('#message-detail-body').textContent = message.pesan || '';
  const detailStatus = document.querySelector('#message-detail-status');
  detailStatus.textContent = message.isRead ? 'Dibaca' : 'Belum dibaca';
  detailStatus.classList.toggle('is-unread', !message.isRead);
  detailStatus.classList.remove('is-error');
  const modal = document.querySelector('#message-detail-modal');
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const closeButton = modal.querySelector('.modal-close');
  if (closeButton) {
    closeButton.textContent = '×';
    closeButton.focus();
  }
  if (message.isRead) return;
  const previousReadAt = message.dibacaPada;
  message.isRead = true;
  message.dibacaPada = new Date().toISOString();
  detailStatus.textContent = 'Dibaca';
  detailStatus.classList.remove('is-unread');
  detailStatus.setAttribute('aria-busy', 'true');
  updateMessagesBadge();
  renderMessages();
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'messages_mark_read', id: message.id }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Status baca belum tersimpan.');
    message.dibacaPada = result.data?.dibacaPada || new Date().toISOString();
    detailStatus.textContent = 'Dibaca';
    detailStatus.classList.remove('is-unread');
    detailStatus.removeAttribute('aria-busy');
    updateMessagesBadge();
  } catch (error) {
    message.isRead = false;
    message.dibacaPada = previousReadAt;
    detailStatus.classList.add('is-unread');
    detailStatus.removeAttribute('aria-busy');
    detailStatus.textContent = error.message || 'Status baca belum tersimpan.';
    detailStatus.classList.add('is-error');
    updateMessagesBadge();
    renderMessages();
  }
}

async function updateMessageImportant(messageId) {
  const message = messagesCache.find((item) => item.id === messageId);
  if (!message || pendingImportantMessageIds.has(messageId)) return;
  const previousValue = Boolean(message.important);
  const nextValue = !message.important;
  pendingImportantMessageIds.add(messageId);
  message.important = nextValue;
  messagesCache.sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important)) || String(b.dikirimPada).localeCompare(String(a.dikirimPada)));
  renderMessages();
  const status = document.querySelector('#messages-status');
  if (status) {
    status.textContent = 'Memperbarui tanda penting...';
    status.classList.remove('is-error');
  }
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'message_important', id: messageId, important: nextValue }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal mengubah status penting pesan.');
    if (status) status.textContent = nextValue ? 'Pesan ditandai penting dan dipindahkan ke urutan teratas.' : 'Tanda penting pesan dihapus.';
  } catch (error) {
    message.important = previousValue;
    messagesCache.sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important)) || String(b.dikirimPada).localeCompare(String(a.dikirimPada)));
    if (status) {
      status.textContent = error.message || 'Gagal mengubah status penting pesan.';
      status.classList.add('is-error');
    }
  } finally {
    pendingImportantMessageIds.delete(messageId);
    renderMessages();
  }
}

async function deleteAdminMessage(messageId) {
  const message = messagesCache.find((item) => item.id === messageId);
  if (!message) return;
  pendingMessageDeleteId = messageId;
  document.querySelector('#message-delete-description').textContent = `Pesan dari ${message.nama || 'pengguna'} akan dihapus dari inbox!`;
  document.querySelector('#message-delete-error').textContent = '';
  const modal = document.querySelector('#message-delete-modal');
  modal.hidden = false;
  document.body.classList.add('modal-open');
  modal.querySelector('[data-close-modal="message-delete-modal"]')?.focus();
}

async function confirmDeleteAdminMessage() {
  const messageId = pendingMessageDeleteId;
  if (!messageId) return;
  const confirmButton = document.querySelector('#confirm-delete-message');
  const errorBox = document.querySelector('#message-delete-error');
  confirmButton.disabled = true;
  confirmButton.textContent = 'Menghapus...';
  errorBox.textContent = '';
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'message_delete', id: messageId }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memindahkan pesan.');
    messagesCache = messagesCache.filter((item) => item.id !== messageId);
    updateMessagesBadge();
    renderMessages();
    closeModal('message-delete-modal');
  } catch (error) {
    errorBox.textContent = error.message || 'Gagal memindahkan pesan.';
  } finally {
    confirmButton.disabled = false;
    confirmButton.textContent = 'Hapus Pesan';
  }
}

document.querySelector('#confirm-delete-message')?.addEventListener('click', confirmDeleteAdminMessage);

document.querySelector('#panel-pesan')?.addEventListener('click', (event) => {
  const importantButton = event.target.closest('[data-message-important]');
  const deleteButton = event.target.closest('[data-message-delete]');
  if (importantButton) {
    updateMessageImportant(importantButton.dataset.messageImportant);
    return;
  }
  if (deleteButton) {
    deleteAdminMessage(deleteButton.dataset.messageDelete);
    return;
  }
  const row = event.target.closest('[data-message-open]');
  if (row && !event.target.closest('a,button')) openMessageDetail(row.dataset.messageOpen);
});
document.querySelector('#panel-pesan')?.addEventListener('keydown', (event) => {
  const row = event.target.closest('[data-message-open]');
  if (row && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    openMessageDetail(row.dataset.messageOpen);
  }
});

sidebarToggle?.addEventListener('click', () => {
  const isOpen = sidebar?.classList.toggle('open') || false;
  sidebarBackdrop?.classList.toggle('open', isOpen);
  sidebarToggle.setAttribute('aria-expanded', String(isOpen));
  sidebarToggle.setAttribute('aria-label', isOpen ? 'Tutup navigasi' : 'Buka navigasi');
});

sidebarBackdrop?.addEventListener('click', closeSidebar);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    const visibleModal = [...document.querySelectorAll('.modal-backdrop')].find((modal) => !modal.hidden);
    if (visibleModal) closeModal(visibleModal.id);
    else closeSidebar();
  }
});

const articleModal = document.querySelector('#article-modal');
const articleForm = document.querySelector('#article-form');
const articleEditor = document.querySelector('#article-body');
const articleStatus = document.querySelector('#article-status');
const articleList = document.querySelector('#article-list');
const formError = document.querySelector('#article-form-error');
const saveArticleButton = document.querySelector('#save-article');
const ARTICLE_API_URL = 'https://script.google.com/macros/s/AKfycbwD1kSobZBrUMFMnx8UL7cmCqfg2IfCMsWrNlL0OzlXEZ10XbKkJlXnENcXqmr4j1fu/exec';
let articleCache = [];
let articlesInitialized = false;
let editingArticleId = null;
let deletingArticleId = null;
let tagCache = [];
let deletingTagId = null;
let selectedArticleTags = [];

function closeArticleModal() {
  closeModal('article-modal');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  if (id === 'message-delete-modal') pendingMessageDeleteId = null;
  if (id === 'draft-preview-modal') {
    if (document.fullscreenElement === modal) document.exitFullscreen?.().catch(() => {});
    modal.classList.remove('is-fullscreen');
    document.querySelector('#draft-preview-frame').src = 'about:blank';
  }
  if (id === 'regulation-preview-modal') document.querySelector('#regulation-preview-frame').src = 'about:blank';
  modal.hidden = true;
  if (![...document.querySelectorAll('.modal-backdrop')].some((item) => !item.hidden)) {
    document.body.classList.remove('modal-open');
  }
}

function setArticleStatus(message, isError = false) {
  if (!articleStatus) return;
  articleStatus.textContent = message;
  articleStatus.classList.toggle('is-error', isError);
}

function apiUrl() {
  return ARTICLE_API_URL;
}

let settingsLoadingPromise = null;
async function loadSettings() {
  if (settingsLoadingPromise) return settingsLoadingPromise;
  const form = document.querySelector('#settings-form');
  const status = document.querySelector('#settings-status');
  if (!form || !status) return;
  status.classList.remove('is-error');
  status.textContent = 'Memuat pengaturan...';
  settingsLoadingPromise = (async () => {
    try {
      const response = await fetch(`${apiUrl()}?action=settings`);
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Pengaturan gagal dimuat.');
      Object.entries(result.data || {}).forEach(([key, value]) => {
        const field = form.elements.namedItem(key);
        if (field) field.value = value || '';
      });
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message || 'Pengaturan gagal dimuat.';
      status.classList.add('is-error');
    } finally {
      settingsLoadingPromise = null;
    }
  })();
  return settingsLoadingPromise;
}

document.querySelector('#settings-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.querySelector('#settings-status');
  const button = form.querySelector('#save-settings');
  status.textContent = '';
  status.classList.remove('is-error');
  button.disabled = true;
  button.textContent = 'Menyimpan...';
  const settings = Object.fromEntries([...form.elements].filter((field) => field.name).map((field) => [field.name, field.value.trim()]));
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'settings_update', settings }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Pengaturan gagal disimpan.');
    status.textContent = 'Pengaturan berhasil disimpan.';
  } catch (error) {
    status.textContent = error.message || 'Pengaturan gagal disimpan.';
    status.classList.add('is-error');
  } finally {
    button.disabled = false;
    button.textContent = 'Simpan Pengaturan';
  }
});

function startPercentLoading(list, label) {
  const loader = document.createElement('div');
  loader.className = 'draft-initial-loading';
  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-label', `Memuat ${label}`);
  const progress = document.createElement('div');
  progress.className = 'draft-loading-progress';
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.setAttribute('aria-valuenow', '0');
  const bar = document.createElement('span');
  progress.append(bar);
  const percentage = document.createElement('strong');
  percentage.textContent = '0%';
  loader.append(progress, percentage);
  list.replaceChildren(loader);

  let value = 0;
  const timer = window.setInterval(() => {
    value = Math.min(90, value + Math.max(1, Math.ceil((90 - value) * 0.12)));
    bar.style.width = `${value}%`;
    percentage.textContent = `${value}%`;
    progress.setAttribute('aria-valuenow', String(value));
  }, 120);

  return () => {
    window.clearInterval(timer);
    bar.style.width = '100%';
    percentage.textContent = '100%';
    progress.setAttribute('aria-valuenow', '100');
  };
}

function showInitialLoadError(list, title, message) {
  const empty = document.createElement('div');
  empty.className = 'module-empty';
  const heading = document.createElement('h2');
  heading.textContent = title;
  const detail = document.createElement('p');
  detail.textContent = message;
  empty.append(heading, detail);
  list.replaceChildren(empty);
}

function readLocalSnapshot(key) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? null : JSON.parse(value);
  } catch (_) {
    return null;
  }
}

function saveLocalSnapshot(key, records) {
  try {
    localStorage.setItem(key, JSON.stringify(records));
  } catch (_) {
    // Keep the in-memory cache when browser storage is unavailable.
  }
}

function reconcileById(localRecords, spreadsheetRecords) {
  const localById = new Map((localRecords || []).map((record) => [String(record.id), record]));
  const spreadsheetIds = new Set((spreadsheetRecords || []).map((record) => String(record.id)));
  const changedIds = new Set();

  (spreadsheetRecords || []).forEach((record) => {
    const id = String(record.id);
    const previous = localById.get(id);
    if (!previous || JSON.stringify(previous) !== JSON.stringify(record)) changedIds.add(id);
    localById.set(id, record);
  });
  localById.forEach((_, id) => {
    if (!spreadsheetIds.has(id)) {
      changedIds.add(id);
      localById.delete(id);
    }
  });

  return {
    records: (spreadsheetRecords || []).map((record) => localById.get(String(record.id))),
    changedIds,
  };
}

function patchRenderedRows(list, records, changedIds, render, rowSelector, idAttribute) {
  const liveTable = list.querySelector('table');
  if (!liveTable || !records.length) {
    render(records, list);
    return;
  }
  const stagedList = document.createElement('div');
  render(records, stagedList);
  const stagedTable = stagedList.querySelector('table');
  if (!stagedTable) {
    render(records, list);
    return;
  }
  const liveBody = liveTable.tBodies[0];
  const stagedRows = new Map([...stagedTable.querySelectorAll(rowSelector)].map((row) => [row.dataset[idAttribute], row]));
  const liveRows = new Map([...liveTable.querySelectorAll(rowSelector)].map((row) => [row.dataset[idAttribute], row]));
  changedIds.forEach((id) => {
    const key = String(id);
    const existing = liveRows.get(key);
    const replacement = stagedRows.get(key);
    if (!replacement) {
      existing?.remove();
      return;
    }
    const itemIndex = records.findIndex((record) => String(record.id) === key);
    const nextRow = records.slice(itemIndex + 1)
      .map((record) => liveRows.get(String(record.id)))
      .find((row) => row && row.isConnected);
    existing?.remove();
    liveBody.insertBefore(replacement, nextRow || null);
  });
}

async function loadArticles() {
  if (!articleList) return;
  const localSnapshot = articlesInitialized ? null : readLocalSnapshot('relasihukum.admin.articles');
  const hasLocal = articlesInitialized || Array.isArray(localSnapshot);
  const needsInitialRender = !hasLocal && articleCache.length === 0 && !articleList.querySelector('table');
  if (Array.isArray(localSnapshot)) {
    articleCache = localSnapshot;
    renderArticles(articleCache);
  }
  articlesInitialized = true;
  const finishLoading = needsInitialRender ? startPercentLoading(articleList, 'artikel') : () => {};
  if (needsInitialRender) setArticleStatus('Memuat artikel...');
  try {
    const response = await fetch(`${apiUrl()}?action=list`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat artikel.');
    const incoming = result.data || [];
    const { records, changedIds } = reconcileById(articleCache, incoming);
    articleCache = records;
    if (!hasLocal || changedIds.size) {
      if (hasLocal) patchRenderedRows(articleList, articleCache, changedIds, renderArticles, '[data-article-row-id]', 'articleRowId');
      else renderArticles(articleCache);
    }
    saveLocalSnapshot('relasihukum.admin.articles', articleCache);
    finishLoading();
    setArticleStatus(`${articleCache.length} artikel ditemukan.`);
  } catch (error) {
    finishLoading();
    if (needsInitialRender) {
      articlesInitialized = false;
      showInitialLoadError(articleList, 'Daftar artikel gagal dimuat', 'Buka tab ini lagi untuk mencoba memuat ulang.');
    }
    setArticleStatus(error.message || 'Tidak dapat terhubung ke Apps Script.', true);
  }
}

function renderArticles(articles, target = articleList) {
  if (!target) return;
  if (!articles.length) {
    target.innerHTML = '<div class="module-empty"><span class="module-empty-icon">▤</span><h2>Belum ada artikel</h2><p>Tekan Tambah Artikel untuk membuat artikel pertama.</p></div>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'article-table';
  table.innerHTML = '<thead><tr><th>Artikel</th><th>Penulis</th><th>Tanggal Publish</th><th>Tags</th><th>Aksi</th></tr></thead>';
  const body = document.createElement('tbody');
  articles.forEach((article) => {
    const row = document.createElement('tr');
    row.dataset.articleRowId = article.id;
    const title = document.createElement('strong');
    title.textContent = article.judul || '(Tanpa judul)';
    const imageCell = document.createElement('td');
    if (article.gambar) {
      const image = document.createElement('img');
      image.src = article.gambar;
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => {
        const driveId = extractDriveFileId(image.src);
        if (driveId && !image.dataset.fallbackUsed) {
          image.dataset.fallbackUsed = 'true';
          image.src = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w480`;
        } else {
          image.hidden = true;
        }
      });
      imageCell.append(image);
    }
    imageCell.append(title);
    [imageCell, article.penulis || '—', article.tanggalPublish ? article.tanggalPublish.slice(0, 10) : '—', article.tags || '—'].forEach((value) => {
      const cell = value instanceof HTMLElement ? value : document.createElement('td');
      if (!(value instanceof HTMLElement)) cell.textContent = value;
      row.append(cell);
    });
    const actions = document.createElement('td');
    actions.className = 'article-actions';
    [['preview', 'Preview'], ['edit', 'Edit'], ['delete', 'Hapus'], [article.statusPublish ? 'unpublish' : 'publish', article.statusPublish ? 'Unpublish' : 'Publish']].forEach(([action, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `row-action row-action-${action}`;
      button.dataset.articleAction = action;
      button.dataset.articleId = article.id;
      button.textContent = label;
      actions.append(button);
    });
    row.append(actions);
    body.append(row);
  });
  table.append(body);
  target.replaceChildren(table);
}

document.querySelector('#add-article-button')?.addEventListener('click', () => {
  openArticleForm();
});
document.querySelector('#close-article-modal')?.addEventListener('click', closeArticleModal);
document.querySelector('#cancel-article')?.addEventListener('click', closeArticleModal);
document.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', () => closeModal(button.dataset.closeModal)));

async function loadTags() {
  const list = document.querySelector('#tag-list');
  const count = document.querySelector('#tag-count');
  try {
    const response = await fetch(`${apiUrl()}?action=tags`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat tag.');
    tagCache = result.data || [];
    count.textContent = `${tagCache.length} tag`;
    renderArticleTagPicker();
    list.replaceChildren();
    if (!tagCache.length) {
      const empty = document.createElement('p');
      empty.className = 'tag-empty';
      empty.textContent = 'Belum ada tag. Tambahkan tag pertama di atas.';
      list.append(empty);
      return;
    }
    tagCache.forEach((tag) => {
      const row = document.createElement('div');
      row.className = 'tag-row';
      const name = document.createElement('strong');
      name.textContent = tag.nama;
      const actions = document.createElement('div');
      actions.className = 'tag-row-actions';
      [['edit', 'Edit'], ['delete', 'Hapus']].forEach(([action, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = action === 'delete' ? 'row-action row-action-delete' : 'row-action';
        button.dataset.tagAction = action;
        button.dataset.tagId = tag.id;
        button.textContent = label;
        actions.append(button);
      });
      row.append(name, actions);
      list.append(row);
    });
  } catch (error) {
    document.querySelector('#tag-error').textContent = error.message || 'Tidak dapat memuat tag.';
  }
}

document.querySelector('#manage-article-tags')?.addEventListener('click', () => {
  resetTagForm();
  document.querySelector('#tag-error').textContent = '';
  document.querySelector('#tag-delete-confirm').hidden = true;
  document.querySelector('#article-tags-modal').hidden = false;
  document.body.classList.add('modal-open');
  loadTags();
  document.querySelector('#tag-name').focus();
});

function resetTagForm() {
  document.querySelector('#tag-form').reset();
  document.querySelector('#tag-id').value = '';
  document.querySelector('#save-tag').textContent = 'Tambah Tag';
  document.querySelector('#cancel-tag-edit').hidden = true;
}

document.querySelector('#cancel-tag-edit')?.addEventListener('click', resetTagForm);
document.querySelector('#tag-list')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-tag-action]');
  if (!button) return;
  const tag = tagCache.find((item) => String(item.id) === button.dataset.tagId);
  if (!tag) return;
  if (button.dataset.tagAction === 'edit') {
    document.querySelector('#tag-id').value = tag.id;
    document.querySelector('#tag-name').value = tag.nama;
    document.querySelector('#save-tag').textContent = 'Simpan Perubahan';
    document.querySelector('#cancel-tag-edit').hidden = false;
    document.querySelector('#tag-error').textContent = '';
    document.querySelector('#tag-name').focus();
  } else {
    deletingTagId = tag.id;
    document.querySelector('#tag-delete-name').textContent = tag.nama;
    document.querySelector('#tag-delete-confirm').hidden = false;
  }
});

document.querySelector('#cancel-tag-delete')?.addEventListener('click', () => {
  document.querySelector('#tag-delete-confirm').hidden = true;
});

document.querySelector('#tag-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = document.querySelector('#tag-error');
  const saveButton = document.querySelector('#save-tag');
  const id = document.querySelector('#tag-id').value;
  error.textContent = '';
  saveButton.disabled = true;
  try {
    const response = await fetch(apiUrl(), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: id ? 'tag_update' : 'tag_create', tag: { id, nama: document.querySelector('#tag-name').value.trim() } }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan tag.');
    resetTagForm();
    await loadTags();
  } catch (err) {
    error.textContent = err.message || 'Terjadi kesalahan saat menyimpan tag.';
  } finally {
    saveButton.disabled = false;
  }
});

document.querySelector('#confirm-tag-delete')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const error = document.querySelector('#tag-error');
  button.disabled = true;
  error.textContent = '';
  try {
    const response = await fetch(apiUrl(), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'tag_delete', id: deletingTagId }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus tag.');
    document.querySelector('#tag-delete-confirm').hidden = true;
    await loadTags();
  } catch (err) {
    error.textContent = err.message || 'Terjadi kesalahan saat menghapus tag.';
  } finally {
    button.disabled = false;
  }
});

function openArticleForm(article = null) {
  selectedArticleTags = String(article?.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean);
  renderArticleTagPicker();
  loadTags();
  articleForm.reset();
  formError.textContent = '';
  editingArticleId = article?.id || null;
  if (articleEditor) articleEditor.innerHTML = article?.isi || '';
  document.querySelector('#article-modal-title').textContent = article ? 'Edit Artikel' : 'Tambah Artikel';
  saveArticleButton.textContent = article ? 'Simpan Perubahan' : 'Simpan Artikel';
  const fields = articleForm.elements;
  fields.judul.value = article?.judul || '';
  fields.penulis.value = article?.penulis || '';
  fields.tanggalPublish.value = article?.tanggalPublish ? article.tanggalPublish.slice(0, 10) : new Date().toISOString().slice(0, 10);
  fields.durasiBaca.value = article?.durasiBaca || '';
  fields.referensi.value = article?.referensi || '';
  fields.lokasi.value = article?.lokasi || '';
  articleModal.hidden = false;
  document.body.classList.add('modal-open');
  fields.judul.focus();
}

function renderArticleTagPicker() {
  const picker = document.querySelector('#article-tag-picker');
  if (!picker) return;
  const names = [...tagCache.map((tag) => tag.nama)];
  selectedArticleTags.forEach((name) => {
    if (!names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name);
  });
  picker.replaceChildren();
  if (!names.length) {
    const empty = document.createElement('span');
    empty.className = 'tag-picker-empty';
    empty.textContent = 'Belum ada tag. Tambahkan melalui Pengaturan Tag Artikel.';
    picker.append(empty);
    return;
  }
  names.forEach((name) => {
    const label = document.createElement('label');
    label.className = 'tag-choice';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = name;
    input.checked = selectedArticleTags.some((selected) => selected.toLowerCase() === name.toLowerCase());
    input.addEventListener('change', () => {
      selectedArticleTags = [...picker.querySelectorAll('input:checked')].map((checkbox) => checkbox.value);
    });
    const text = document.createElement('span');
    text.textContent = name;
    label.append(input, text);
    picker.append(label);
  });
  const select = document.querySelector('#article-tag-select');
  if (select) {
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Pilih tag…';
    select.append(placeholder);
    names.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      select.append(option);
    });
    const other = document.createElement('option');
    other.value = '__other__';
    other.textContent = 'Other (tambah tag baru)…';
    select.append(other);
  }
}

document.querySelector('#article-tag-select')?.addEventListener('change', (event) => {
  const value = event.target.value;
  const otherEntry = document.querySelector('#other-tag-entry');
  if (value === '__other__') {
    otherEntry.hidden = false;
    document.querySelector('#other-tag-name').focus();
  } else if (value) {
    const checkbox = [...document.querySelectorAll('#article-tag-picker input')].find((item) => item.value === value);
    if (checkbox) checkbox.checked = true;
    selectedArticleTags = [...document.querySelectorAll('#article-tag-picker input:checked')].map((item) => item.value);
    event.target.value = '';
  }
});

document.querySelector('#add-other-tag')?.addEventListener('click', async () => {
  const input = document.querySelector('#other-tag-name');
  const errorBox = document.querySelector('#other-tag-error');
  errorBox.textContent = '';
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (!name) { errorBox.textContent = 'Masukkan nama tag.'; input.focus(); return; }
  if (name.length > 60) { errorBox.textContent = 'Nama tag maksimal 60 karakter.'; return; }
  const existing = tagCache.find((tag) => tag.nama.toLowerCase() === name.toLowerCase());
  try {
    let tag = existing;
    if (!tag) {
      const response = await fetch(apiUrl(), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'tag_create', tag: { nama: name } }),
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal menyimpan tag baru.');
      tag = result.data;
      tagCache.push(tag);
    }
    if (!selectedArticleTags.some((selected) => selected.toLowerCase() === tag.nama.toLowerCase())) selectedArticleTags.push(tag.nama);
    renderArticleTagPicker();
    document.querySelector('#other-tag-entry').hidden = true;
    document.querySelector('#article-tag-select').value = '';
    input.value = '';
    setArticleStatus(`Tag “${tag.nama}” ditambahkan dan dipilih.`);
  } catch (error) {
    errorBox.textContent = error.message || 'Tidak dapat menambahkan tag.';
  }
});

function showPreview(article) {
  document.querySelector('#preview-title').textContent = article.judul || '(Tanpa judul)';
  const content = document.querySelector('#preview-content');
  content.replaceChildren();
  const meta = document.createElement('div');
  meta.className = 'preview-meta';
  meta.textContent = [article.penulis, article.tanggalPublish?.slice(0, 10), article.durasiBaca ? `${article.durasiBaca} menit baca` : '', article.lokasi].filter(Boolean).join(' · ');
  content.append(meta);
  if (article.gambar) {
    const image = document.createElement('img');
    image.className = 'preview-image';
    image.src = article.gambar;
    image.alt = article.judul || '';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => {
      const driveId = extractDriveFileId(image.src);
      if (driveId && !image.dataset.fallbackUsed) {
        image.dataset.fallbackUsed = 'true';
        image.src = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1600`;
      } else {
        image.alt = 'Gambar tidak dapat dimuat. Periksa izin akses file Drive.';
        image.classList.add('image-load-error');
      }
    });
    content.append(image);
  }
  const body = document.createElement('div');
  body.className = 'preview-body';
  body.innerHTML = article.isi || '<p>Belum ada isi artikel.</p>';
  content.append(body);
  if (article.tags) {
    const tags = document.createElement('p');
    tags.className = 'preview-tags';
    tags.textContent = `Tags: ${article.tags}`;
    content.append(tags);
  }
  if (article.referensi) {
    const ref = document.createElement('p');
    ref.className = 'preview-reference';
    ref.textContent = `Referensi: ${article.referensi}`;
    content.append(ref);
  }
  document.querySelector('#article-preview-modal').hidden = false;
  document.body.classList.add('modal-open');
}

function extractDriveFileId(value) {
  try {
    const url = new URL(value);
    return url.searchParams.get('id') || url.pathname.match(/\/d\/([^/]+)/)?.[1] || null;
  } catch (_) {
    return null;
  }
}

articleList?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-article-action]');
  if (!button) return;
  const article = articleCache.find((item) => String(item.id) === button.dataset.articleId);
  if (!article) return;
  if (button.dataset.articleAction === 'preview') showPreview(article);
  if (button.dataset.articleAction === 'edit') openArticleForm(article);
  if (button.dataset.articleAction === 'publish' || button.dataset.articleAction === 'unpublish') publishArticle(article, button);
  if (button.dataset.articleAction === 'delete') {
    deletingArticleId = article.id;
    document.querySelector('#delete-article-name').textContent = article.judul;
    document.querySelector('#delete-error').textContent = '';
    document.querySelector('#article-delete-modal').hidden = false;
    document.body.classList.add('modal-open');
  }
});

async function publishArticle(article, button) {
  button.disabled = true;
  const originalLabel = button.textContent;
  const nextStatus = !article.statusPublish;
  button.textContent = nextStatus ? 'Publishing...' : 'Unpublishing...';
  try {
    const published = { ...article, statusPublish: nextStatus };
    const response = await fetch(apiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'update', article: published }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memublikasikan artikel.');
    setArticleStatus(nextStatus ? `Artikel “${article.judul}” berhasil dipublikasikan.` : `Artikel “${article.judul}” berhasil di-unpublish.`);
    await loadArticles();
  } catch (error) {
    setArticleStatus(error.message || 'Terjadi kesalahan saat memublikasikan artikel.', true);
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

document.querySelector('#confirm-delete-article')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const errorBox = document.querySelector('#delete-error');
  button.disabled = true;
  button.textContent = 'Menghapus...';
  errorBox.textContent = '';
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'delete', id: deletingArticleId }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus artikel.');
    closeModal('article-delete-modal');
    setArticleStatus('Artikel berhasil dihapus.');
    await loadArticles();
  } catch (error) {
    errorBox.textContent = error.message || 'Terjadi kesalahan saat menghapus artikel.';
  } finally {
    button.disabled = false;
    button.textContent = 'Ya, Hapus Artikel';
  }
});
document.querySelectorAll('.editor-toolbar [data-command]').forEach((button) => {
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    articleEditor?.focus();
    document.execCommand(button.dataset.command, false);
  });
});
document.querySelector('#article-format')?.addEventListener('change', (event) => {
  articleEditor?.focus();
  document.execCommand('formatBlock', false, event.target.value);
});

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

articleForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.textContent = '';
  saveArticleButton.disabled = true;
  saveArticleButton.textContent = 'Menyimpan...';
  const wasEditing = Boolean(editingArticleId);
  try {
    const url = apiUrl();
    const values = new FormData(articleForm);
    const article = {
      judul: values.get('judul').trim(), penulis: values.get('penulis').trim(),
      tanggalPublish: values.get('tanggalPublish'), tags: [...document.querySelectorAll('#article-tag-picker input:checked')].map((input) => input.value),
      durasiBaca: values.get('durasiBaca'), referensi: values.get('referensi').trim(),
      lokasi: values.get('lokasi').trim(), isi: articleEditor.innerHTML,
    };
    if (editingArticleId) article.id = editingArticleId;
    const image = document.querySelector('#article-image').files[0];
    if (image) {
      if (image.size > 8 * 1024 * 1024) throw new Error('Ukuran gambar maksimal 8 MB.');
      article.gambarBase64 = await fileAsDataUrl(image);
      article.gambarNama = image.name;
      article.gambarMimeType = image.type;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: editingArticleId ? 'update' : 'create', article }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan artikel.');
    closeArticleModal();
    editingArticleId = null;
    setArticleStatus(wasEditing ? 'Perubahan artikel berhasil disimpan.' : 'Artikel berhasil disimpan.');
    await loadArticles();
  } catch (error) {
    formError.textContent = error.message || 'Terjadi kesalahan saat menyimpan artikel.';
  } finally {
    saveArticleButton.disabled = false;
    saveArticleButton.textContent = editingArticleId ? 'Simpan Perubahan' : 'Simpan Artikel';
  }
});

loadArticles();

let regulationTagCache = [];
let deletingRegulationTagId = null;
let draftSectionCache = [];
let draftCategoryCache = [];
let deletingDraftSectionId = null;
let draftDocumentCache = [];
let draftSectionSortModes = new Map();
const DRAFT_ADMIN_BATCH_SIZE = 10;
let draftAdminLazyObservers = [];
let editingDraftId = null;
let deletingDraftId = null;
let regulationCache = [];
let regulationsInitialized = false;
let draftsInitialized = false;
let editingRegulationId = null;

function setRegulationStatus(message, isError = false) {
  const status = document.querySelector('#regulation-status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

async function loadRegulations() {
  const list = document.querySelector('#regulation-list');
  if (!list) return;
  const localSnapshot = regulationsInitialized ? null : readLocalSnapshot('relasihukum.admin.regulations');
  const hasLocal = regulationsInitialized || Array.isArray(localSnapshot);
  const needsInitialRender = !hasLocal;
  if (Array.isArray(localSnapshot)) {
    regulationCache = localSnapshot;
    renderRegulations(regulationCache, list);
  }
  regulationsInitialized = true;
  const finishLoading = needsInitialRender ? startPercentLoading(list, 'regulasi') : () => {};
  if (needsInitialRender) setRegulationStatus('Memuat regulasi...');
  try {
    const response = await fetch(`${apiUrl()}?action=regulations`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat regulasi.');
    const incoming = result.data || [];
    const { records, changedIds } = reconcileById(regulationCache, incoming);
    regulationCache = records;
    if (!hasLocal || changedIds.size) {
      if (hasLocal) patchRenderedRows(list, regulationCache, changedIds, renderRegulations, '[data-regulation-row-id]', 'regulationRowId');
      else renderRegulations(regulationCache, list);
    }
    saveLocalSnapshot('relasihukum.admin.regulations', regulationCache);
    finishLoading();
    setRegulationStatus(`${regulationCache.length} regulasi ditemukan.`);
  } catch (error) {
    finishLoading();
    if (needsInitialRender) {
      regulationsInitialized = false;
      showInitialLoadError(list, 'Daftar regulasi gagal dimuat', 'Buka tab ini lagi untuk mencoba memuat ulang.');
    }
    setRegulationStatus(error.message || 'Tidak dapat memuat regulasi.', true);
  }
}

function renderRegulations(regulations, list = document.querySelector('#regulation-list')) {
    if (!list) return;
    list.replaceChildren();
    if (!regulations.length) {
      const empty = document.createElement('div');
      empty.className = 'module-empty';
      empty.innerHTML = '<span class="module-empty-icon">&#9679;</span><h2>Belum ada regulasi</h2><p>Tekan Tambah Regulasi untuk mengunggah dokumen PDF.</p>';
      list.append(empty);
    } else {
      const table = document.createElement('table');
      table.className = 'article-table';
      table.innerHTML = '<thead><tr><th>Dokumen</th><th>Tag</th><th>Tanggal Publish</th><th>Status Publish</th><th>Lock</th><th>free_page</th><th>Aksi</th></tr></thead>';
      const tbody = document.createElement('tbody');
      regulations.forEach((regulation) => {
        const row = document.createElement('tr');
        row.dataset.regulationRowId = regulation.id;
        const docCell = document.createElement('td');
        const link = document.createElement('a');
        link.href = regulation.filePdf;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = regulation.nama;
        docCell.append(link);
        [docCell, regulation.tags || '—', regulation.tanggalPublish ? regulation.tanggalPublish.slice(0, 10) : '—'].forEach((value) => {
          const cell = value instanceof HTMLElement ? value : document.createElement('td');
          if (!(value instanceof HTMLElement)) cell.textContent = value;
          row.append(cell);
        });
        const statusCell = document.createElement('td');
        const status = document.createElement('span');
        status.className = `publish-status ${regulation.statusPublish ? 'published' : 'unpublished'}`;
        status.textContent = regulation.statusPublish ? 'Published' : 'Unpublished';
        statusCell.append(status);
        row.append(statusCell);
        const lockCell = document.createElement('td');
        const lockButton = document.createElement('button');
        lockButton.type = 'button';
        lockButton.className = `row-action ${regulation.lockPage3 ? 'row-action-delete' : 'row-action-publish'}`;
        lockButton.dataset.regulationLock = regulation.id;
        lockButton.dataset.locked = String(regulation.lockPage3);
        lockButton.textContent = regulation.lockPage3 ? '🔒 Locked' : '🔓 Unlocked';
        lockCell.append(lockButton);
        row.append(lockCell);
        const freePageCell = document.createElement('td');
        freePageCell.textContent = String(Math.max(0, Number(regulation.freePage) || 0));
        row.append(freePageCell);
        const actionCell = document.createElement('td');
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'row-action';
        previewButton.dataset.regulationPreview = regulation.id;
        previewButton.textContent = 'Preview';
        actionCell.append(previewButton);
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'row-action';
        editButton.dataset.regulationEdit = regulation.id;
        editButton.textContent = 'Edit';
        actionCell.append(editButton);
        const publishButton = document.createElement('button');
        publishButton.type = 'button';
        publishButton.className = `row-action ${regulation.statusPublish ? 'row-action-unpublish' : 'row-action-publish'}`;
        publishButton.dataset.regulationPublish = regulation.id;
        publishButton.dataset.status = String(regulation.statusPublish);
        publishButton.dataset.date = regulation.tanggalPublish || '';
        publishButton.textContent = regulation.statusPublish ? 'Unpublish' : 'Publish';
        actionCell.append(publishButton);
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'row-action row-action-delete';
        deleteButton.dataset.regulationDelete = regulation.id;
        deleteButton.dataset.fileId = regulation.fileId;
        deleteButton.textContent = 'Hapus';
        actionCell.append(deleteButton);
        row.append(actionCell);
        tbody.append(row);
      });
      table.append(tbody);
      list.append(table);
    }
}

async function loadRegulationTags() {
  try {
    const response = await fetch(`${apiUrl()}?action=regulation_tags`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat tag regulasi.');
    regulationTagCache = result.data || [];
    renderRegulationTagPicker();
    const list = document.querySelector('#regulation-tag-list');
    list.replaceChildren();
    document.querySelector('#regulation-tag-count').textContent = `${regulationTagCache.length} tag`;
    if (!regulationTagCache.length) {
      const empty = document.createElement('p');
      empty.className = 'tag-empty';
      empty.textContent = 'Belum ada tag regulasi.';
      list.append(empty);
      return;
    }
    regulationTagCache.forEach((tag) => {
      const row = document.createElement('div');
      row.className = 'tag-row';
      const name = document.createElement('strong');
      name.textContent = tag.nama;
      const actions = document.createElement('div');
      actions.className = 'tag-row-actions';
      [['edit', 'Edit'], ['delete', 'Hapus']].forEach(([action, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = action === 'delete' ? 'row-action row-action-delete' : 'row-action';
        button.dataset.regulationTagAction = action;
        button.dataset.tagId = tag.id;
        button.textContent = label;
        actions.append(button);
      });
      row.append(name, actions);
      list.append(row);
    });
  } catch (error) {
    document.querySelector('#regulation-tag-error').textContent = error.message || 'Tidak dapat memuat tag regulasi.';
  }
}

function renderRegulationTagPicker() {
  const picker = document.querySelector('#regulation-tag-picker');
  if (!picker) return;
  picker.replaceChildren();
  if (!regulationTagCache.length) {
    const empty = document.createElement('span');
    empty.className = 'tag-picker-empty';
    empty.textContent = 'Belum ada tag. Tambahkan melalui Pengaturan Tag Regulasi.';
    picker.append(empty);
    return;
  }
  regulationTagCache.forEach((tag) => {
    const label = document.createElement('label');
    label.className = 'tag-choice';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = tag.nama;
    const name = document.createElement('span');
    name.textContent = tag.nama;
    label.append(checkbox, name);
    picker.append(label);
  });
}

document.querySelector('#add-regulation-button')?.addEventListener('click', async () => {
  editingRegulationId = null;
  document.querySelector('#regulation-form').reset();
  document.querySelector('#regulation-modal-title').textContent = 'Tambah Regulasi';
  document.querySelector('#save-regulation').textContent = 'Simpan Regulasi';
  document.querySelector('#regulation-pdf').required = true;
  document.querySelector('.regulation-file-field small').textContent = 'PDF maksimal 20 MB.';
  document.querySelector('#regulation-publish-date').value = new Date().toISOString().slice(0, 10);
  document.querySelector('#regulation-form-error').textContent = '';
  document.querySelector('#regulation-modal').hidden = false;
  document.body.classList.add('modal-open');
  await loadRegulationTags();
});

document.querySelector('#manage-regulation-tags')?.addEventListener('click', () => {
  document.querySelector('#regulation-tag-form').reset();
  document.querySelector('#regulation-tag-id').value = '';
  document.querySelector('#save-regulation-tag').textContent = 'Tambah Tag';
  document.querySelector('#cancel-regulation-tag-edit').hidden = true;
  document.querySelector('#regulation-tag-error').textContent = '';
  document.querySelector('#regulation-tag-delete-confirm').hidden = true;
  document.querySelector('#regulation-tags-modal').hidden = false;
  document.body.classList.add('modal-open');
  loadRegulationTags();
});

document.querySelector('#regulation-tag-list')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-regulation-tag-action]');
  if (!button) return;
  const tag = regulationTagCache.find((item) => item.id === button.dataset.tagId);
  if (!tag) return;
  if (button.dataset.regulationTagAction === 'edit') {
    document.querySelector('#regulation-tag-id').value = tag.id;
    document.querySelector('#regulation-tag-name').value = tag.nama;
    document.querySelector('#save-regulation-tag').textContent = 'Simpan Perubahan';
    document.querySelector('#cancel-regulation-tag-edit').hidden = false;
  } else {
    deletingRegulationTagId = tag.id;
    document.querySelector('#regulation-tag-delete-name').textContent = tag.nama;
    document.querySelector('#regulation-tag-delete-confirm').hidden = false;
  }
});

document.querySelector('#cancel-regulation-tag-edit')?.addEventListener('click', () => {
  document.querySelector('#regulation-tag-form').reset();
  document.querySelector('#regulation-tag-id').value = '';
  document.querySelector('#save-regulation-tag').textContent = 'Tambah Tag';
  document.querySelector('#cancel-regulation-tag-edit').hidden = true;
});
document.querySelector('#cancel-regulation-tag-delete')?.addEventListener('click', () => { document.querySelector('#regulation-tag-delete-confirm').hidden = true; });

document.querySelector('#regulation-tag-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#regulation-tag-id').value;
  const save = document.querySelector('#save-regulation-tag');
  const error = document.querySelector('#regulation-tag-error');
  save.disabled = true;
  error.textContent = '';
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: id ? 'regulation_tag_update' : 'regulation_tag_create', tag: { id, nama: document.querySelector('#regulation-tag-name').value.trim() } }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan tag regulasi.');
    document.querySelector('#regulation-tag-form').reset();
    document.querySelector('#regulation-tag-id').value = '';
    save.textContent = 'Tambah Tag';
    document.querySelector('#cancel-regulation-tag-edit').hidden = true;
    await loadRegulationTags();
  } catch (err) { error.textContent = err.message || 'Gagal menyimpan tag regulasi.'; }
  finally { save.disabled = false; }
});

document.querySelector('#confirm-regulation-tag-delete')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'regulation_tag_delete', id: deletingRegulationTagId }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus tag regulasi.');
    document.querySelector('#regulation-tag-delete-confirm').hidden = true;
    await loadRegulationTags();
  } catch (err) { document.querySelector('#regulation-tag-error').textContent = err.message || 'Gagal menghapus tag regulasi.'; }
  finally { button.disabled = false; }
});

async function loadDraftSections() {
  const list = document.querySelector('#draft-section-list');
  const error = document.querySelector('#draft-section-error');
  try {
    const response = await fetch(`${apiUrl()}?action=draft_sections`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat section draft.');
    draftSectionCache = result.data || [];
    renderDraftSectionPicker();
    list.replaceChildren();
    document.querySelector('#draft-section-count').textContent = `${draftSectionCache.length} section`;
    if (!draftSectionCache.length) {
      const empty = document.createElement('p');
      empty.className = 'tag-empty';
      empty.textContent = 'Belum ada section draft.';
      list.append(empty);
      return;
    }
    const header = document.createElement('div');
    header.className = 'draft-section-grid-header';
    header.innerHTML = '<span>Section</span><span>Status</span><span>Aksi</span>';
    list.append(header);
    draftSectionCache.forEach((section) => {
      const row = document.createElement('div');
      row.className = 'draft-section-grid-row';
      const name = document.createElement('strong');
      name.textContent = section.nama;
      const shown = isDraftShown(section.statusShow);
      const visibility = document.createElement('button');
      visibility.type = 'button';
      visibility.className = `draft-section-visibility ${shown ? 'is-shown' : 'is-hidden'}`;
      visibility.dataset.draftSectionAction = 'visibility';
      visibility.dataset.sectionId = section.id;
      visibility.setAttribute('role', 'switch');
      visibility.setAttribute('aria-checked', String(shown));
      visibility.setAttribute('aria-label', `${shown ? 'Sembunyikan' : 'Tampilkan'} section ${section.nama}`);
      const track = document.createElement('span');
      track.className = 'draft-section-switch-track';
      track.setAttribute('aria-hidden', 'true');
      visibility.append(track);
      const visibilityLabel = document.createElement('span');
      visibilityLabel.textContent = shown ? 'Show' : 'Hide';
      visibility.append(visibilityLabel);
      const actions = document.createElement('div');
      actions.className = 'tag-row-actions';
      [['edit', 'Edit'], ['delete', 'Hapus']].forEach(([action, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = action === 'delete' ? 'row-action row-action-delete' : 'row-action';
        button.dataset.draftSectionAction = action;
        button.dataset.sectionId = section.id;
        button.textContent = label;
        actions.append(button);
      });
      row.append(name, visibility, actions);
      list.append(row);
    });
  } catch (err) {
    error.textContent = err.message || 'Tidak dapat memuat section draft.';
  }
}

function fillDraftSectionSelect(select, selectedId = '') {
  if (!select) return;
  select.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Pilih section...';
  select.append(placeholder);
  draftSectionCache.forEach((section) => {
    const option = document.createElement('option');
    option.value = section.id;
    option.textContent = section.nama;
    select.append(option);
  });
  select.value = selectedId || '';
}

function renderDraftCategoryOptions(selectedId = '') {
  const sectionSelect = document.querySelector('#draft-document-section');
  const categorySelect = document.querySelector('#draft-document-category');
  if (!sectionSelect || !categorySelect) return;
  const available = draftCategoryCache.filter((category) => category.sectionId === sectionSelect.value);
  categorySelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = !sectionSelect.value ? 'Pilih section terlebih dahulu...' : available.length ? 'Pilih kategori...' : 'Belum ada kategori di section ini';
  categorySelect.append(placeholder);
  available.forEach((category) => {
    const option = document.createElement('option');
    option.value = category.id;
    option.textContent = category.nama;
    categorySelect.append(option);
  });
  categorySelect.disabled = !sectionSelect.value || !available.length;
  categorySelect.value = available.some((category) => category.id === selectedId) ? selectedId : '';
}

function renderDraftCategoryList() {
  const list = document.querySelector('#draft-category-list');
  if (!list) return;
  list.replaceChildren();
  document.querySelector('#draft-category-count').textContent = `${draftCategoryCache.length} kategori`;
  if (!draftCategoryCache.length) {
    const empty = document.createElement('p');
    empty.className = 'tag-empty';
    empty.textContent = 'Belum ada kategori draft.';
    list.append(empty);
    return;
  }
  const table = document.createElement('table');
  table.className = 'article-table draft-category-table';
  table.innerHTML = '<thead><tr><th>Kategori</th><th>Section</th><th>Aksi</th></tr></thead>';
  const body = document.createElement('tbody');
  draftCategoryCache.forEach((category) => {
    const row = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = category.nama;
    const section = document.createElement('td');
    section.textContent = category.sectionNama || 'Section tidak ditemukan';
    const shown = isDraftShown(category.statusShow);
    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = `draft-section-visibility ${shown ? 'is-shown' : 'is-hidden'}`;
    visibility.dataset.draftCategoryAction = 'visibility';
    visibility.dataset.categoryId = category.id;
    visibility.setAttribute('role', 'switch');
    visibility.setAttribute('aria-checked', String(shown));
    visibility.setAttribute('aria-label', `${shown ? 'Sembunyikan' : 'Tampilkan'} kategori ${category.nama}`);
    const track = document.createElement('span');
    track.className = 'draft-section-switch-track';
    track.setAttribute('aria-hidden', 'true');
    const visibilityLabel = document.createElement('span');
    visibilityLabel.textContent = shown ? 'Show' : 'Hide';
    visibility.append(track, visibilityLabel);
    const actions = document.createElement('td');
    const actionGroup = document.createElement('div');
    actionGroup.className = 'draft-category-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'row-action';
    edit.dataset.draftCategoryAction = 'edit';
    edit.dataset.categoryId = category.id;
    edit.textContent = 'Edit';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'row-action row-action-delete';
    remove.dataset.draftCategoryAction = 'delete';
    remove.dataset.categoryId = category.id;
    remove.textContent = 'Hapus';
    actionGroup.append(visibility, edit, remove);
    actions.append(actionGroup);
    row.append(name, section, actions);
    body.append(row);
  });
  table.append(body);
  list.append(table);
}

async function loadDraftCategories() {
  const response = await fetch(`${apiUrl()}?action=draft_categories`);
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || 'Gagal memuat kategori draft.');
  draftCategoryCache = result.data || [];
  renderDraftCategoryOptions();
  renderDraftCategoryList();
}

document.querySelector('#draft-document-section')?.addEventListener('change', () => renderDraftCategoryOptions());

document.querySelector('#manage-draft-categories')?.addEventListener('click', async () => {
  const form = document.querySelector('#draft-category-form');
  form.reset();
  document.querySelector('#draft-category-id').value = '';
  document.querySelector('#draft-category-error').textContent = '';
  document.querySelector('#save-draft-category').textContent = 'Tambah Kategori';
  document.querySelector('#cancel-draft-category-edit').hidden = true;
  document.querySelector('#draft-categories-modal').hidden = false;
  document.body.classList.add('modal-open');
  try {
    await loadDraftSections();
    fillDraftSectionSelect(document.querySelector('#draft-category-section'));
    await loadDraftCategories();
  } catch (err) {
    document.querySelector('#draft-category-error').textContent = err.message || 'Gagal memuat kategori draft.';
  }
  document.querySelector('#draft-category-name').focus();
});

document.querySelector('#draft-category-list')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-draft-category-action]');
  if (!button) return;
  const category = draftCategoryCache.find((item) => item.id === button.dataset.categoryId);
  if (!category) return;
  if (button.dataset.draftCategoryAction === 'visibility') {
    const requestedStatus = !isDraftShown(category.statusShow);
    button.disabled = true;
    try {
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_category_visibility', id: category.id, statusShow: requestedStatus }) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal mengubah status kategori.');
      category.statusShow = result.data && Object.prototype.hasOwnProperty.call(result.data, 'statusShow')
        ? isDraftShown(result.data.statusShow)
        : requestedStatus;
      await loadDraftCategories();
      await loadDraftDocuments();
    } catch (err) {
      document.querySelector('#draft-category-error').textContent = err.message || 'Gagal mengubah status kategori.';
    } finally { button.disabled = false; }
    return;
  }
  if (button.dataset.draftCategoryAction === 'edit') {
    document.querySelector('#draft-category-id').value = category.id;
    document.querySelector('#draft-category-section').value = category.sectionId;
    document.querySelector('#draft-category-name').value = category.nama;
    document.querySelector('#save-draft-category').textContent = 'Simpan Perubahan';
    document.querySelector('#cancel-draft-category-edit').hidden = false;
    document.querySelector('#draft-category-name').focus();
    return;
  }
  if (!window.confirm(`Hapus kategori "${category.nama}"? Pastikan dokumen sudah dipindahkan dari kategori ini.`)) return;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_category_delete', id: category.id }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus kategori.');
    await loadDraftCategories();
    await loadDraftDocuments();
  } catch (err) {
    document.querySelector('#draft-category-error').textContent = err.message || 'Gagal menghapus kategori.';
  } finally { button.disabled = false; }
});

document.querySelector('#cancel-draft-category-edit')?.addEventListener('click', () => {
  document.querySelector('#draft-category-form').reset();
  document.querySelector('#draft-category-id').value = '';
  document.querySelector('#save-draft-category').textContent = 'Tambah Kategori';
  document.querySelector('#cancel-draft-category-edit').hidden = true;
});

document.querySelector('#draft-category-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#draft-category-id').value;
  const button = document.querySelector('#save-draft-category');
  const error = document.querySelector('#draft-category-error');
  button.disabled = true;
  error.textContent = '';
  try {
    const category = { id, nama: document.querySelector('#draft-category-name').value.trim(), sectionId: document.querySelector('#draft-category-section').value };
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: id ? 'draft_category_update' : 'draft_category_create', category }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan kategori.');
    document.querySelector('#draft-category-form').reset();
    document.querySelector('#draft-category-id').value = '';
    button.textContent = 'Tambah Kategori';
    document.querySelector('#cancel-draft-category-edit').hidden = true;
    await loadDraftCategories();
    await loadDraftDocuments();
  } catch (err) { error.textContent = err.message || 'Gagal menyimpan kategori.'; }
  finally { button.disabled = false; }
});

function renderDraftSectionPicker() {
  const picker = document.querySelector('#draft-section-picker');
  if (!picker) return;
  picker.replaceChildren();
  if (!draftSectionCache.length) {
    const empty = document.createElement('span');
    empty.className = 'tag-picker-empty';
    empty.textContent = 'Tambahkan section melalui Pengaturan Grup Draft Dokumen terlebih dahulu.';
    picker.append(empty);
    return;
  }
  draftSectionCache.forEach((section) => {
    const label = document.createElement('label');
    label.className = 'tag-choice';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = section.id;
    checkbox.name = 'sectionIds';
    const name = document.createElement('span');
    name.textContent = section.nama;
    label.append(checkbox, name);
    picker.append(label);
  });
}

document.querySelector('#add-draft-group')?.addEventListener('click', () => {
  document.querySelector('#draft-section-form').reset();
  document.querySelector('#draft-section-id').value = '';
  document.querySelector('#save-draft-section').textContent = 'Tambah Section';
  document.querySelector('#cancel-draft-section-edit').hidden = true;
  document.querySelector('#draft-section-error').textContent = '';
  document.querySelector('#draft-section-delete-confirm').hidden = true;
  document.querySelector('#draft-sections-modal').hidden = false;
  document.body.classList.add('modal-open');
  loadDraftSections();
  document.querySelector('#draft-section-name').focus();
});

document.querySelector('#draft-section-list')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-draft-section-action]');
  if (!button) return;
  const section = draftSectionCache.find((item) => item.id === button.dataset.sectionId);
  if (!section) return;
  if (button.dataset.draftSectionAction === 'visibility') {
    const currentlyShown = isDraftShown(section.statusShow);
    button.disabled = true;
    try {
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_section_visibility', id: section.id, statusShow: !currentlyShown }) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal mengubah status section.');
      await loadDraftSections();
    } catch (err) {
      document.querySelector('#draft-section-error').textContent = err.message || 'Gagal mengubah status section.';
    } finally { button.disabled = false; }
    return;
  }
  if (button.dataset.draftSectionAction === 'edit') {
    document.querySelector('#draft-section-id').value = section.id;
    document.querySelector('#draft-section-name').value = section.nama;
    document.querySelector('#save-draft-section').textContent = 'Simpan Perubahan';
    document.querySelector('#cancel-draft-section-edit').hidden = false;
    document.querySelector('#draft-section-name').focus();
  } else {
    deletingDraftSectionId = section.id;
    document.querySelector('#draft-section-delete-name').textContent = section.nama;
    document.querySelector('#draft-section-delete-confirm').hidden = false;
  }
});

document.querySelector('#cancel-draft-section-edit')?.addEventListener('click', () => {
  document.querySelector('#draft-section-form').reset();
  document.querySelector('#draft-section-id').value = '';
  document.querySelector('#save-draft-section').textContent = 'Tambah Section';
  document.querySelector('#cancel-draft-section-edit').hidden = true;
});
document.querySelector('#cancel-draft-section-delete')?.addEventListener('click', () => {
  document.querySelector('#draft-section-delete-confirm').hidden = true;
});

document.querySelector('#draft-section-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#draft-section-id').value;
  const save = document.querySelector('#save-draft-section');
  const error = document.querySelector('#draft-section-error');
  save.disabled = true;
  error.textContent = '';
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: id ? 'draft_section_update' : 'draft_section_create', section: { id, nama: document.querySelector('#draft-section-name').value.trim() } }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan section draft.');
    document.querySelector('#draft-section-form').reset();
    document.querySelector('#draft-section-id').value = '';
    save.textContent = 'Tambah Section';
    document.querySelector('#cancel-draft-section-edit').hidden = true;
    await loadDraftSections();
  } catch (err) {
    error.textContent = err.message || 'Gagal menyimpan section draft.';
  } finally { save.disabled = false; }
});

document.querySelector('#confirm-draft-section-delete')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_section_delete', id: deletingDraftSectionId }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus section draft.');
    document.querySelector('#draft-section-delete-confirm').hidden = true;
    await loadDraftSections();
  } catch (err) {
    document.querySelector('#draft-section-error').textContent = err.message || 'Gagal menghapus section draft.';
  } finally { button.disabled = false; }
});

function setDraftStatus(message, isError = false) {
  const status = document.querySelector('#draft-status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-error', isError);
  status.classList.toggle('is-success', Boolean(message) && !isError);
}

function draftGroupValue(draft, type) {
  if (type === 'section') {
    const section = draft.section || (draft.sections || [])[0];
    return { id: String(draft.sectionId || section?.id || '__no_section__'), name: section?.nama || 'Belum ada section', statusShow: isDraftShown(section?.statusShow) };
  }
  const category = draft.category;
  return { id: String(draft.categoryId || category?.id || '__uncategorized__'), name: category?.nama || 'Belum dikategorikan', statusShow: isDraftShown(category?.statusShow) };
}

function createDraftVisibilitySwitch(kind, id, name, shown) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `draft-section-visibility ${shown ? 'is-shown' : 'is-hidden'}`;
  if (kind === 'section') button.dataset.draftSectionVisibility = id;
  else button.dataset.draftCategoryVisibility = id;
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(shown));
  button.setAttribute('aria-label', `${shown ? 'Sembunyikan' : 'Tampilkan'} ${kind === 'section' ? 'section' : 'kategori'} ${name}`);
  const track = document.createElement('span');
  track.className = 'draft-section-switch-track';
  track.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.textContent = shown ? 'Show' : 'Hide';
  button.append(track, label);
  return button;
}

function sortDraftCategories(categories, sectionId) {
  const mode = draftSectionSortModes.get(String(sectionId)) || 'terbaru';
  const latestDate = (category) => category.drafts.reduce((latest, draft) => Math.max(latest, new Date(draft.tanggalUpload || 0).getTime() || 0), 0);
  return [...categories].sort((a, b) => {
    if (mode === 'az') return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    if (mode === 'za') return b.name.localeCompare(a.name, 'id', { sensitivity: 'base' });
    return latestDate(b) - latestDate(a);
  });
}

function sortDraftsByNewest(items) {
  return [...items].sort((a, b) => (new Date(b.tanggalUpload || 0).getTime() || 0) - (new Date(a.tanggalUpload || 0).getTime() || 0));
}
function createDraftDocumentRow(draft) {
  const row = document.createElement('tr');
  row.dataset.draftId = draft.id;
  const title = document.createElement('td');
  const titleText = document.createElement('strong');
  titleText.textContent = draft.judul || '(Tanpa judul)';
  title.append(titleText);
  const uploaded = document.createElement('td');
  const date = draft.tanggalUpload ? new Date(draft.tanggalUpload) : null;
  uploaded.textContent = date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date) : '-';
  const actions = document.createElement('td');
  actions.className = 'draft-row-actions-cell';
  const actionButtons = document.createElement('div');
  actionButtons.className = 'draft-row-actions';
  [['preview', 'Preview'], ['edit', 'Edit'], ['publish', draft.statusPublish ? 'Unpublish' : 'Publish'], ['delete', 'Hapus']].forEach(([action, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (action === 'preview') { button.className = 'row-action'; button.dataset.previewDraftId = draft.id; }
    if (action === 'edit') { button.className = 'row-action'; button.dataset.editDraftId = draft.id; }
    if (action === 'publish') {
      button.className = `row-action ${draft.statusPublish ? 'row-action-unpublish' : 'row-action-publish'}`;
      button.dataset.toggleDraftId = draft.id;
      button.dataset.publish = String(!draft.statusPublish);
    }
    if (action === 'delete') { button.className = 'row-action row-action-delete'; button.dataset.deleteDraftId = draft.id; }
    actionButtons.append(button);
  });
  actions.append(actionButtons);
  const statusCell = document.createElement('td');
  const status = document.createElement('span');
  status.className = `publish-status ${draft.statusPublish ? 'published' : 'unpublished'}`;
  status.textContent = draft.statusPublish ? 'Published' : 'Unpublished';
  statusCell.append(status);
  row.append(title, uploaded, actions, statusCell);
  return row;
}

function renderDraftDocumentGroups(list) {
  draftAdminLazyObservers.forEach((observer) => observer.disconnect());
  draftAdminLazyObservers = [];
  list.replaceChildren();
  if (!draftDocumentCache.length) {
    const empty = document.createElement('div');
    empty.className = 'module-empty';
    empty.innerHTML = '<span class="module-empty-icon">&#9679;</span><h2>Daftar draft dokumen</h2><p>Draft yang tersedia akan ditampilkan di sini.</p>';
    list.append(empty);
    return;
  }
  const sectionMap = new Map();
  draftDocumentCache.forEach((draft) => {
    const sectionInfo = draftGroupValue(draft, 'section');
    if (!sectionMap.has(sectionInfo.id)) sectionMap.set(sectionInfo.id, { ...sectionInfo, categories: new Map() });
    const section = sectionMap.get(sectionInfo.id);
    const categoryInfo = draftGroupValue(draft, 'category');
    if (!section.categories.has(categoryInfo.id)) section.categories.set(categoryInfo.id, { ...categoryInfo, drafts: [] });
    section.categories.get(categoryInfo.id).drafts.push(draft);
  });
  const groups = document.createElement('div');
  groups.className = 'admin-draft-section-groups';
  sectionMap.values().forEach((section) => {
    const sectionGroup = document.createElement('section');
    sectionGroup.className = 'admin-draft-section-group';
    const sectionHeading = document.createElement('header');
    sectionHeading.className = 'admin-draft-section-heading';
    const sectionTitle = document.createElement('h2');
    sectionTitle.textContent = section.name.toLocaleUpperCase('id-ID');
    const sectionVisibility = createDraftVisibilitySwitch('section', section.id, section.name, section.statusShow);
    const sectionSort = document.createElement('select');
    sectionSort.className = 'draft-section-sort-select';
    sectionSort.dataset.draftSectionSort = section.id;
    sectionSort.setAttribute('aria-label', `Urutkan dokumen pada ${section.name}`);
    sectionSort.innerHTML = '<option value="terbaru">Terbaru</option><option value="az">A-Z</option><option value="za">Z-A</option>';
    sectionSort.value = draftSectionSortModes.get(String(section.id)) || 'terbaru';
    sectionHeading.append(sectionVisibility, sectionTitle, sectionSort);
    sectionGroup.append(sectionHeading);
    const categoryGroups = document.createElement('div');
    categoryGroups.className = 'admin-draft-category-groups';
    sortDraftCategories([...section.categories.values()], section.id).forEach((category) => {
      const categoryGroup = document.createElement('div');
      categoryGroup.className = 'admin-draft-category-group';
      const categoryVisibility = createDraftVisibilitySwitch('category', category.id, category.name, category.statusShow);
      const categoryDetails = document.createElement('details');
      categoryDetails.className = 'admin-draft-category-details';
      categoryDetails.open = false;
      const categoryHeading = document.createElement('summary');
      categoryHeading.className = 'admin-draft-category-heading';
      const categoryTitle = document.createElement('span');
      categoryTitle.textContent = category.name.toLocaleUpperCase('id-ID');
      categoryHeading.append(categoryTitle);
      const categoryCount = document.createElement('span');
      categoryCount.className = 'admin-draft-category-count';
      categoryCount.textContent = `(${category.drafts.length} dokumen)`;
      categoryHeading.append(categoryCount);
      const tableWrap = document.createElement('div');
      tableWrap.className = 'admin-draft-table-wrap';
      const table = document.createElement('table');
      table.className = 'article-table admin-draft-table';
      const head = document.createElement('thead');
      const headRow = document.createElement('tr');
      headRow.innerHTML = '<th>Judul</th><th>Tanggal Upload</th><th>Aksi</th><th>Status</th>';
      head.append(headRow);
      const body = document.createElement('tbody');
      const items = sortDraftsByNewest(category.drafts);
      let renderedCount = 0;
      let sentinel = null;
      let observer = null;
      const appendNextBatch = () => {
        if (sentinel) {
          observer?.unobserve(sentinel);
          sentinel.remove();
          sentinel = null;
        }
        const nextCount = Math.min(renderedCount + DRAFT_ADMIN_BATCH_SIZE, items.length);
        while (renderedCount < nextCount) body.append(createDraftDocumentRow(items[renderedCount++]));
        if (renderedCount >= items.length) {
          observer?.disconnect();
          return;
        }
        sentinel = document.createElement('tr');
        sentinel.className = 'admin-draft-lazy-sentinel';
        const sentinelCell = document.createElement('td');
        sentinelCell.colSpan = 4;
        if ('IntersectionObserver' in window) {
          sentinelCell.textContent = 'Dokumen berikutnya dimuat saat digulir';
          sentinel = document.createElement('tr');
          sentinel.className = 'admin-draft-lazy-sentinel';
          sentinel.append(sentinelCell);
          body.append(sentinel);
          observer ||= new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) appendNextBatch();
          }, { rootMargin: '220px 0px' });
          if (!draftAdminLazyObservers.includes(observer)) draftAdminLazyObservers.push(observer);
          observer.observe(sentinel);
        } else {
          const more = document.createElement('button');
          more.type = 'button';
          more.className = 'draft-show-more-admin';
          more.textContent = `Muat 10 lagi (${items.length - renderedCount} tersisa)`;
          more.addEventListener('click', appendNextBatch, { once: true });
          sentinelCell.append(more);
          sentinel.append(sentinelCell);
          body.append(sentinel);
        }
      };
      appendNextBatch();
      table.append(head, body);
      tableWrap.append(table);
      categoryDetails.append(categoryHeading, tableWrap);
      categoryGroup.append(categoryVisibility, categoryDetails);
      categoryGroups.append(categoryGroup);
    });
    sectionGroup.append(categoryGroups);
    groups.append(sectionGroup);
  });
  list.append(groups);
}

async function loadDraftDocuments() {
  const list = document.querySelector('#draft-list');
  if (!list) return;
  const localSnapshot = draftsInitialized ? null : readLocalSnapshot('relasihukum.admin.drafts');
  const hasLocal = draftsInitialized || Array.isArray(localSnapshot);
  const needsInitialRender = !hasLocal;
  if (Array.isArray(localSnapshot)) {
    draftDocumentCache = localSnapshot;
    renderDraftDocumentGroups(list);
  }
  draftsInitialized = true;
  const finishLoading = needsInitialRender ? startPercentLoading(list, 'draft dokumen') : () => {};
  try {
    const response = await fetch(`${apiUrl()}?action=drafts`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat draft dokumen.');
    const incoming = result.data || [];
    const previousById = new Map(draftDocumentCache.map((draft) => [String(draft.id), draft]));
    const { records, changedIds } = reconcileById(draftDocumentCache, incoming);
    draftDocumentCache = records;
    if (!hasLocal) {
      renderDraftDocumentGroups(list);
    } else if (changedIds.size) {
      const incomingById = new Map(incoming.map((draft) => [String(draft.id), draft]));
      const canPatchRows = [...changedIds].every((id) => {
        const previous = previousById.get(String(id));
        const current = incomingById.get(String(id));
        return previous && current
          && [...list.querySelectorAll('[data-draft-id]')].some((row) => row.dataset.draftId === String(id))
          && String(previous.sectionId || '') === String(current.sectionId || '')
          && String(previous.categoryId || '') === String(current.categoryId || '')
          && String(previous.tanggalUpload || '') === String(current.tanggalUpload || '')
          && JSON.stringify(previous.section || previous.sections || null) === JSON.stringify(current.section || current.sections || null)
          && JSON.stringify(previous.category || null) === JSON.stringify(current.category || null);
      });
      if (canPatchRows) {
        changedIds.forEach((id) => {
          const row = [...list.querySelectorAll('[data-draft-id]')].find((item) => item.dataset.draftId === String(id));
          const current = incomingById.get(String(id));
          if (row && current) row.replaceWith(createDraftDocumentRow(current));
        });
      } else {
        renderDraftDocumentGroups(list);
      }
    }
    saveLocalSnapshot('relasihukum.admin.drafts', draftDocumentCache);
    finishLoading();
  } catch (err) {
    finishLoading();
    if (needsInitialRender) {
      draftsInitialized = false;
      showInitialLoadError(list, 'Daftar draft gagal dimuat', 'Buka tab ini lagi untuk mencoba memuat ulang.');
    }
    setDraftStatus(err.message || 'Tidak dapat memuat draft dokumen.', true);
  }
}
document.querySelector('#add-draft-button')?.addEventListener('click', async () => {
  editingDraftId = null;
  document.querySelector('#draft-document-form').reset();
  document.querySelector('#draft-document-error').textContent = '';
  document.querySelector('#draft-document-modal-title').textContent = 'Tambah Dokumen';
  document.querySelector('#save-draft-document').textContent = 'Upload Dokumen';
  document.querySelector('#draft-document-file').required = true;
  document.querySelector('#draft-document-file-hint').textContent = 'PDF maksimal 20 MB. Nama file akan mengikuti judul.';
  document.querySelector('#draft-document-modal').hidden = false;
  document.body.classList.add('modal-open');
  try {
    await loadDraftSections();
    fillDraftSectionSelect(document.querySelector('#draft-document-section'));
    await loadDraftCategories();
    renderDraftCategoryOptions();
  } catch (err) { document.querySelector('#draft-document-error').textContent = err.message || 'Gagal memuat section dan kategori.'; }
  document.querySelector('#draft-document-title').focus();
});

async function openDraftEditor(draft) {
  editingDraftId = draft.id;
  document.querySelector('#draft-document-form').reset();
  document.querySelector('#draft-document-error').textContent = '';
  document.querySelector('#draft-document-modal-title').textContent = 'Edit Draft';
  document.querySelector('#save-draft-document').textContent = 'Simpan Perubahan';
  document.querySelector('#draft-document-file').required = false;
  document.querySelector('#draft-document-file-hint').textContent = 'Kosongkan jika PDF tidak ingin diganti. PDF baru akan dinamai sesuai judul.';
  document.querySelector('#draft-document-title').value = draft.judul;
  document.querySelector('#draft-document-modal').hidden = false;
  document.body.classList.add('modal-open');
  try {
    await loadDraftSections();
    fillDraftSectionSelect(document.querySelector('#draft-document-section'), draft.sectionId || (draft.sectionIds || [])[0] || '');
    await loadDraftCategories();
    renderDraftCategoryOptions(draft.categoryId || '');
  } catch (err) { document.querySelector('#draft-document-error').textContent = err.message || 'Gagal memuat section dan kategori.'; }
  document.querySelector('#draft-document-title').focus();
}

function openDraftPreview(draft) {
  const previewUrl = String(draft.filePdf || '').replace(/\/view(?:\?.*)?$/, '/preview');
  document.querySelector('#draft-preview-title').textContent = draft.judul || 'Preview Draft';
  document.querySelector('#draft-preview-frame').src = previewUrl;
  document.querySelector('#draft-preview-modal').hidden = false;
  document.body.classList.add('modal-open');
}

function updateDraftPreviewFullscreenState() {
  const modal = document.querySelector('#draft-preview-modal');
  const active = document.fullscreenElement === modal || modal.classList.contains('is-fullscreen');
  document.querySelector('#draft-preview-close-fullscreen').hidden = !active;
  document.querySelector('#draft-preview-fullscreen').hidden = active;
  modal.classList.toggle('is-fullscreen', active && document.fullscreenElement !== modal);
}

document.querySelector('#draft-preview-fullscreen')?.addEventListener('click', async () => {
  const modal = document.querySelector('#draft-preview-modal');
  try {
    if (modal.requestFullscreen) await modal.requestFullscreen();
    else modal.classList.add('is-fullscreen');
  } catch (_) { modal.classList.add('is-fullscreen'); }
  updateDraftPreviewFullscreenState();
});

document.querySelector('#draft-preview-close-fullscreen')?.addEventListener('click', async () => {
  const modal = document.querySelector('#draft-preview-modal');
  if (document.fullscreenElement === modal) await document.exitFullscreen();
  else modal.classList.remove('is-fullscreen');
  updateDraftPreviewFullscreenState();
});

document.addEventListener('fullscreenchange', () => {
  if (!document.querySelector('#draft-preview-modal').hidden) updateDraftPreviewFullscreenState();
});

document.querySelector('#draft-document-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = document.querySelector('#draft-document-title').value.trim();
  const file = document.querySelector('#draft-document-file').files[0];
  const sectionId = document.querySelector('#draft-document-section').value;
  const categoryId = document.querySelector('#draft-document-category').value;
  const save = document.querySelector('#save-draft-document');
  const error = document.querySelector('#draft-document-error');
  error.textContent = '';
  if (!file && !editingDraftId) { error.textContent = 'Pilih file PDF terlebih dahulu.'; return; }
  if (file && file.size > 20 * 1024 * 1024) { error.textContent = 'Ukuran PDF maksimal 20 MB.'; return; }
  if (file && file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) { error.textContent = 'File yang dipilih harus PDF.'; return; }
  if (!sectionId) { error.textContent = 'Pilih section draft.'; return; }
  if (!categoryId) { error.textContent = 'Pilih kategori di section tersebut.'; return; }
  save.disabled = true;
  save.textContent = editingDraftId ? 'Menyimpan...' : 'Mengunggah...';
  try {
    let pdfBase64;
    if (file) {
      pdfBase64 = await fileAsDataUrl(file);
      pdfBase64 = pdfBase64.replace(/^data:[^;,]+;base64,/, 'data:application/pdf;base64,');
    }
    const draft = { id: editingDraftId, judul: title, sectionId, categoryId, ...(pdfBase64 ? { pdfBase64 } : {}) };
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: editingDraftId ? 'draft_update' : 'draft_create', draft }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal mengunggah draft.');
    closeModal('draft-document-modal');
    document.querySelector('#draft-document-form').reset();
    setDraftStatus(editingDraftId ? 'Dokumen draft berhasil diperbarui.' : 'Dokumen draft berhasil diunggah.', false);
    editingDraftId = null;
    await loadDraftDocuments();
  } catch (err) {
    error.textContent = err.message || 'Gagal mengunggah draft.';
  } finally {
    save.disabled = false;
    save.textContent = editingDraftId ? 'Simpan Perubahan' : 'Upload Dokumen';
  }
});

document.querySelector('#draft-list')?.addEventListener('change', (event) => {
  const select = event.target.closest('[data-draft-section-sort]');
  if (!select) return;
  const sectionId = String(select.dataset.draftSectionSort);
  draftSectionSortModes.set(sectionId, select.value);
  const scrollTop = window.scrollY;
  renderDraftDocumentGroups(document.querySelector('#draft-list'));
  window.scrollTo({ top: scrollTop, behavior: 'auto' });
});
document.querySelector('#draft-list')?.addEventListener('click', async (event) => {
  const visibilityToggle = event.target.closest('[data-draft-section-visibility], [data-draft-category-visibility]');
  if (visibilityToggle) {
    const sectionId = visibilityToggle.dataset.draftSectionVisibility;
    const categoryId = visibilityToggle.dataset.draftCategoryVisibility;
    const currentlyShown = visibilityToggle.getAttribute('aria-checked') === 'true';
    visibilityToggle.disabled = true;
    try {
      const payload = sectionId
        ? { action: 'draft_section_visibility', id: sectionId, statusShow: !currentlyShown }
        : { action: 'draft_category_visibility', id: categoryId, statusShow: !currentlyShown };
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal mengubah status section atau kategori.');
      const savedStatus = result.data && Object.prototype.hasOwnProperty.call(result.data, 'statusShow')
        ? isDraftShown(result.data.statusShow)
        : !currentlyShown;
      draftDocumentCache.forEach((draft) => {
        if (sectionId && String(draft.sectionId) === String(sectionId) && draft.section) draft.section.statusShow = savedStatus;
        if (categoryId && String(draft.categoryId) === String(categoryId) && draft.category) draft.category.statusShow = savedStatus;
      });
      renderDraftDocumentGroups(document.querySelector('#draft-list'));
      saveLocalSnapshot('relasihukum.admin.drafts', draftDocumentCache);
      setDraftStatus('Status berhasil diperbarui.', false);
      await loadDraftDocuments();
    } catch (err) {
      setDraftStatus(err.message || 'Gagal mengubah status section atau kategori.', true);
    } finally { visibilityToggle.disabled = false; }
    return;
  }
  const button = event.target.closest('[data-delete-draft-id], [data-edit-draft-id], [data-toggle-draft-id], [data-preview-draft-id]');
  if (!button) return;
  const id = button.dataset.deleteDraftId || button.dataset.editDraftId || button.dataset.toggleDraftId || button.dataset.previewDraftId;
  const draft = draftDocumentCache.find((item) => item.id === id);
  if (!draft) return;
  if (button.dataset.previewDraftId) { openDraftPreview(draft); return; }
  if (button.dataset.editDraftId) { await openDraftEditor(draft); return; }
  if (button.dataset.toggleDraftId) {
    const publish = button.dataset.publish === 'true';
    button.disabled = true;
    try {
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_publish', id: draft.id, publish }) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal mengubah status draft.');
      setDraftStatus(publish ? 'Draft berhasil dipublikasikan.' : 'Draft berhasil di-unpublish.', false);
      await loadDraftDocuments();
    } catch (err) { setDraftStatus(err.message || 'Gagal mengubah status draft.', true); }
    finally { button.disabled = false; }
    return;
  }
  deletingDraftId = draft.id;
  document.querySelector('#draft-delete-name').textContent = draft.judul;
  document.querySelector('#draft-delete-error').textContent = '';
  document.querySelector('#confirm-delete-draft').disabled = false;
  document.querySelector('#confirm-delete-draft').textContent = 'Ya, Hapus Draft';
  document.querySelector('#draft-delete-modal').hidden = false;
  document.body.classList.add('modal-open');
});

document.querySelector('#confirm-delete-draft')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const error = document.querySelector('#draft-delete-error');
  button.disabled = true;
  button.textContent = 'Menghapus...';
  error.textContent = '';
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'draft_delete', id: deletingDraftId }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus draft.');
    closeModal('draft-delete-modal');
    setDraftStatus('Draft berhasil dihapus.', false);
    deletingDraftId = null;
    await loadDraftDocuments();
  } catch (err) {
    error.textContent = err.message || 'Gagal menghapus draft.';
  } finally {
    button.disabled = false;
    button.textContent = 'Ya, Hapus Draft';
  }
});

document.querySelector('#regulation-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const file = document.querySelector('#regulation-pdf').files[0];
  const error = document.querySelector('#regulation-form-error');
  const save = document.querySelector('#save-regulation');
  error.textContent = '';
  if (!file && !editingRegulationId) { error.textContent = 'Pilih file PDF terlebih dahulu.'; return; }
  if (file && file.size > 20 * 1024 * 1024) { error.textContent = 'Ukuran PDF maksimal 20 MB.'; return; }
  if (file && file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) { error.textContent = 'File yang dipilih harus PDF.'; return; }
  save.disabled = true;
  save.textContent = editingRegulationId ? 'Menyimpan...' : 'Mengunggah...';
  try {
    const regulation = {
      id: editingRegulationId || undefined,
      nama: document.querySelector('#regulation-form [name="nama"]').value.trim(),
      tags: [...document.querySelectorAll('#regulation-tag-picker input:checked')].map((checkbox) => checkbox.value),
      tanggalPublish: document.querySelector('#regulation-publish-date').value,
      statusPublish: document.querySelector('#regulation-publish-status').checked,
      freePage: Number(document.querySelector('#regulation-free-page').value),
    };
    if (file) {
      let dataUrl = await fileAsDataUrl(file);
      dataUrl = dataUrl.replace(/^data:[^;,]+;base64,/, 'data:application/pdf;base64,');
      regulation.pdfNama = `${regulation.nama}.pdf`;
      regulation.pdfBase64 = dataUrl;
    }
    const wasEditing = Boolean(editingRegulationId);
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: wasEditing ? 'regulation_update' : 'regulation_create', regulation }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menyimpan regulasi.');
    closeModal('regulation-modal');
    editingRegulationId = null;
    setRegulationStatus(wasEditing ? 'Regulasi berhasil diperbarui.' : 'Regulasi berhasil diunggah.');
    await loadRegulations();
  } catch (err) { error.textContent = err.message || 'Terjadi kesalahan saat menyimpan regulasi.'; }
  finally { save.disabled = false; save.textContent = editingRegulationId ? 'Simpan Perubahan' : 'Simpan Regulasi'; }
});

document.querySelector('#regulation-list')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-regulation-delete]');
  const previewButton = event.target.closest('[data-regulation-preview]');
  const editButton = event.target.closest('[data-regulation-edit]');
  const publishButton = event.target.closest('[data-regulation-publish]');
  const lockButton = event.target.closest('[data-regulation-lock]');
  if (previewButton) {
    const regulation = regulationCache.find((item) => item.id === previewButton.dataset.regulationPreview);
    if (!regulation) return;
    document.querySelector('#regulation-preview-title').textContent = regulation.nama || 'Preview Regulasi';
    document.querySelector('#regulation-preview-frame').src = `https://drive.google.com/file/d/${encodeURIComponent(regulation.fileId)}/preview`;
    document.querySelector('#regulation-preview-modal').hidden = false;
    document.body.classList.add('modal-open');
    return;
  }
  if (editButton) {
    const regulation = regulationCache.find((item) => item.id === editButton.dataset.regulationEdit);
    if (!regulation) return;
    editingRegulationId = regulation.id;
    const form = document.querySelector('#regulation-form');
    form.reset();
    document.querySelector('#regulation-modal-title').textContent = 'Edit Regulasi';
    document.querySelector('#save-regulation').textContent = 'Simpan Perubahan';
    document.querySelector('#regulation-pdf').required = false;
    document.querySelector('.regulation-file-field small').textContent = 'PDF opsional. Kosongkan jika tidak ingin mengganti file saat ini.';
    form.querySelector('[name="nama"]').value = regulation.nama;
    document.querySelector('#regulation-publish-date').value = regulation.tanggalPublish ? regulation.tanggalPublish.slice(0, 10) : new Date().toISOString().slice(0, 10);
    document.querySelector('#regulation-publish-status').checked = Boolean(regulation.statusPublish);
    document.querySelector('#regulation-free-page').value = String(Math.max(0, Number(regulation.freePage) || 0));
    document.querySelector('#regulation-form-error').textContent = '';
    document.querySelector('#regulation-modal').hidden = false;
    document.body.classList.add('modal-open');
    await loadRegulationTags();
    const selected = String(regulation.tags || '').split(',').map((tag) => tag.trim().toLowerCase());
    document.querySelectorAll('#regulation-tag-picker input').forEach((checkbox) => { checkbox.checked = selected.includes(checkbox.value.toLowerCase()); });
    form.querySelector('[name="nama"]').focus();
    return;
  }
  if (publishButton) {
    publishButton.disabled = true;
    try {
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'regulation_update', regulation: { id: publishButton.dataset.regulationPublish, tanggalPublish: publishButton.dataset.date, statusPublish: publishButton.dataset.status !== 'true' } }) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal memperbarui status regulasi.');
      await loadRegulations();
    } catch (err) { setRegulationStatus(err.message || 'Gagal memperbarui status regulasi.', true); publishButton.disabled = false; }
    return;
  }
  if (lockButton) {
    lockButton.disabled = true;
    try {
      const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'regulation_update', regulation: { id: lockButton.dataset.regulationLock, lockPage3: lockButton.dataset.locked !== 'true' } }) });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Gagal mengubah lock halaman 3.');
      await loadRegulations();
    } catch (err) { setRegulationStatus(err.message || 'Gagal mengubah lock halaman 3.', true); lockButton.disabled = false; }
    return;
  }
  if (!button || !window.confirm('Hapus regulasi ini beserta file PDF dari Drive?')) return;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'regulation_delete', id: button.dataset.regulationDelete }) });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal menghapus regulasi.');
    await loadRegulations();
  } catch (err) { setRegulationStatus(err.message || 'Gagal menghapus regulasi.', true); button.disabled = false; }
});

loadMessages();
