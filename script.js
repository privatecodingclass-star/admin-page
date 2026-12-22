const sidebar = document.querySelector('.sidebar');
const sidebarToggle = document.querySelector('.sidebar-toggle');
const sidebarBackdrop = document.querySelector('.sidebar-backdrop');
const sidebarLinks = [...document.querySelectorAll('.sidebar-link')];
const panels = [...document.querySelectorAll('.panel')];
const currentPage = document.querySelector('#current-page');

const pageNames = {
  analisis: 'Analisis',
  artikel: 'Artikel',
  regulasi: 'Regulasi',
  draft: 'Draft Dokumen',
  pengaturan: 'Pengaturan',
};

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
  if (name === 'regulasi') loadRegulations();
  closeSidebar();
}

sidebarLinks.forEach((link) => {
  link.addEventListener('click', () => openPanel(link.dataset.panel));
});

document.querySelectorAll('[data-open-panel]').forEach((button) => {
  button.addEventListener('click', () => openPanel(button.dataset.openPanel));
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
const ARTICLE_API_URL = 'https://script.google.com/macros/s/AKfycby8OKwdTQe9axjA_D6tdBFpL73KFlvq5B2eQlqQzCIzzi2b9c8Yf7e71OiTUxdSw4aZ/exec';
let articleCache = [];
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

async function loadArticles() {
  if (!articleList) return;
  setArticleStatus('Memuat artikel...');
  try {
    const response = await fetch(`${apiUrl()}?action=list`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat artikel.');
    articleCache = result.data || [];
    renderArticles(articleCache);
    setArticleStatus(`${articleCache.length} artikel ditemukan.`);
  } catch (error) {
    setArticleStatus(error.message || 'Tidak dapat terhubung ke Apps Script.', true);
  }
}

function renderArticles(articles) {
  if (!articleList) return;
  if (!articles.length) {
    articleList.innerHTML = '<div class="module-empty"><span class="module-empty-icon">▤</span><h2>Belum ada artikel</h2><p>Tekan Tambah Artikel untuk membuat artikel pertama.</p></div>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'article-table';
  table.innerHTML = '<thead><tr><th>Artikel</th><th>Penulis</th><th>Tanggal Publish</th><th>Tags</th><th>Aksi</th></tr></thead>';
  const body = document.createElement('tbody');
  articles.forEach((article) => {
    const row = document.createElement('tr');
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
  articleList.replaceChildren(table);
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
let regulationCache = [];
let editingRegulationId = null;

function setRegulationStatus(message, isError = false) {
  const status = document.querySelector('#regulation-status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

async function loadRegulations() {
  setRegulationStatus('Memuat regulasi...');
  try {
    const response = await fetch(`${apiUrl()}?action=regulations`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Gagal memuat regulasi.');
    regulationCache = result.data || [];
    const list = document.querySelector('#regulation-list');
    list.replaceChildren();
    if (!result.data.length) {
      const empty = document.createElement('div');
      empty.className = 'module-empty';
      empty.innerHTML = '<span class="module-empty-icon">§</span><h2>Belum ada regulasi</h2><p>Tekan Tambah Regulasi untuk mengunggah dokumen PDF.</p>';
      list.append(empty);
    } else {
      const table = document.createElement('table');
      table.className = 'article-table';
      table.innerHTML = '<thead><tr><th>Dokumen</th><th>Tag</th><th>Tanggal Publish</th><th>Status Publish</th><th>Halaman 3</th><th>Aksi</th></tr></thead>';
      const tbody = document.createElement('tbody');
      regulationCache.forEach((regulation) => {
        const row = document.createElement('tr');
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
        const actionCell = document.createElement('td');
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
    setRegulationStatus(`${result.data.length} regulasi ditemukan.`);
  } catch (error) {
    setRegulationStatus(error.message || 'Tidak dapat memuat regulasi.', true);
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
    };
    if (file) {
      let dataUrl = await fileAsDataUrl(file);
      dataUrl = dataUrl.replace(/^data:[^;,]+;base64,/, 'data:application/pdf;base64,');
      regulation.pdfNama = file.name;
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
  const editButton = event.target.closest('[data-regulation-edit]');
  const publishButton = event.target.closest('[data-regulation-publish]');
  const lockButton = event.target.closest('[data-regulation-lock]');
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
