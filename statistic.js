(() => {
  const apiUrl = window.RELASIHUKUM_STATISTIC_API_URL || 'https://script.google.com/macros/s/AKfycbzRlUjcxPMbFzbuDAdo_mkJsT1fP4XnQOKnsr0mjGSiSUL6IS3Q9J83FfLIOZr88msW/exec';
  const articleApiUrl = window.RELASIHUKUM_ARTICLE_API_URL || 'https://script.google.com/macros/s/AKfycbzU7O-a-mb4sAySwPdbDuVMwdit2YtQAVfQG1cjBJ0nuS_FBDx-ga5nZBPbDprVgyt-/exec';
  const period = document.querySelector('#statistic-period');
  const filterFields = document.querySelector('#statistic-filter-fields');
  const status = document.querySelector('#statistic-status');
  const loading = document.querySelector('#statistic-loading');
  const chart = document.querySelector('#statistic-chart');
  const topList = document.querySelector('#statistic-top-documents');
  const topDocumentsLoading = document.querySelector('#top-documents-loading');
  const visitorsList = document.querySelector('#statistic-visitors');
  const visitorListLoading = document.querySelector('#visitor-list-loading');
  let requestNumber = 0;
  let articleTitleMapPromise;
  let regulationTitleMapPromise;

  function getArticleTitleMap() {
    if (!articleTitleMapPromise) {
      articleTitleMapPromise = fetch(`${articleApiUrl}?action=list`)
        .then((response) => response.json())
        .then((result) => {
          if (!result.ok || !Array.isArray(result.data)) return {};
          return result.data.reduce((titles, article) => {
            if (article?.id && article?.judul) titles[String(article.id)] = String(article.judul);
            return titles;
          }, {});
        })
        .catch(() => ({}));
    }
    return articleTitleMapPromise;
  }

  function getRegulationTitleMap() {
    if (!regulationTitleMapPromise) {
      regulationTitleMapPromise = fetch(`${articleApiUrl}?action=public_regulations`)
        .then((response) => response.json())
        .then((result) => {
          if (!result.ok || !Array.isArray(result.data)) return {};
          return result.data.reduce((titles, regulation) => {
            if (regulation?.id && regulation?.nama) titles[String(regulation.id)] = String(regulation.nama);
            return titles;
          }, {});
        })
        .catch(() => ({}));
    }
    return regulationTitleMapPromise;
  }

  function getTopDocumentId(item) {
    const candidates = [item?.id, item?.title].map((value) => String(value || ''));
    return candidates.find((value) => /^(article|regulation|draft):/i.test(value)) || candidates[0];
  }

  function formatActivityTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value || '')
      : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function renderVisitors(visitors) {
    if (!visitorsList) return;
    visitorsList.replaceChildren();
    if (!Array.isArray(visitors) || !visitors.length) {
      const empty = document.createElement('li');
      empty.className = 'visitor-list-empty';
      empty.textContent = 'Belum ada data pengunjung pada periode ini.';
      visitorsList.append(empty);
      return;
    }

    visitors.forEach((visitor) => {
      const item = document.createElement('li');
      item.className = 'visitor-list-item';
      const details = document.createElement('details');
      details.className = 'visitor-details';
      const summary = document.createElement('summary');
      summary.textContent = visitor.id || 'ID tidak tersedia';
      details.append(summary);

      const metadata = document.createElement('dl');
      metadata.className = 'visitor-metadata';
      [['Timezone', visitor.timezone], ['Platform', visitor.platform], ['Referrer', visitor.referrer]].forEach(([label, value]) => {
        const group = document.createElement('div');
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value || 'Tidak tersedia';
        group.append(term, description);
        metadata.append(group);
      });
      details.append(metadata);

      const activityHeading = document.createElement('h3');
      activityHeading.className = 'visitor-activity-heading';
      activityHeading.textContent = 'Detail aktivitas';
      details.append(activityHeading);
      const activities = document.createElement('ul');
      activities.className = 'visitor-activity-list';
      (Array.isArray(visitor.activities) ? visitor.activities : []).forEach((activity) => {
        const activityItem = document.createElement('li');
        const activityDetail = document.createElement('span');
        activityDetail.textContent = activity.detail || activity.event || 'Aktivitas';
        activityItem.append(activityDetail);
        if (activity.time) {
          const time = document.createElement('time');
          time.dateTime = activity.time;
          time.textContent = formatActivityTime(activity.time);
          activityItem.append(time);
        }
        activities.append(activityItem);
      });
      if (!activities.childElementCount) {
        const emptyActivity = document.createElement('li');
        emptyActivity.textContent = 'Belum ada detail aktivitas.';
        activities.append(emptyActivity);
      }
      details.append(activities);
      item.append(details);
      visitorsList.append(item);
    });
  }

  function localDateString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function createDateField(label, id, value) {
    const wrapper = document.createElement('label');
    wrapper.className = 'statistic-date-field';
    wrapper.textContent = label;
    const input = document.createElement('input');
    input.type = 'date';
    input.id = id;
    input.value = value;
    input.addEventListener('change', loadDashboard);
    wrapper.append(input);
    return wrapper;
  }

  function renderFilterFields() {
    if (!filterFields) return;
    filterFields.replaceChildren();
    const today = new Date();
    const todayValue = localDateString(today);
    if (period.value === 'date') filterFields.append(createDateField('Tanggal', 'statistic-date', todayValue));
    if (period.value === 'range') {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      filterFields.append(createDateField('Dari', 'statistic-start-date', localDateString(start)));
      filterFields.append(createDateField('Sampai', 'statistic-end-date', todayValue));
    }
    if (period.value === 'month') {
      const wrapper = document.createElement('label');
      wrapper.className = 'statistic-date-field';
      wrapper.textContent = 'Pilih bulan';
      const input = document.createElement('input');
      input.type = 'month';
      input.id = 'statistic-month';
      input.value = todayValue.slice(0, 7);
      input.addEventListener('change', loadDashboard);
      wrapper.append(input);
      filterFields.append(wrapper);
    }
    if (period.value === 'year') {
      const wrapper = document.createElement('label');
      wrapper.className = 'statistic-date-field';
      wrapper.textContent = 'Pilih tahun';
      const input = document.createElement('select');
      input.id = 'statistic-year';
      for (let year = today.getFullYear(); year >= 2018; year -= 1) {
        const option = document.createElement('option');
        option.value = String(year);
        option.textContent = String(year);
        input.append(option);
      }
      input.addEventListener('change', loadDashboard);
      wrapper.append(input);
      filterFields.append(wrapper);
    }
  }

  function renderChart(items, today, mode) {
    chart.replaceChildren();
    const chartItems = Array.isArray(items)
      ? items.map((item) => ({ ...item, count: Number(item?.count) || 0 }))
      : [];
    if (!chartItems.length) {
      chart.classList.add('is-empty');
      const note = document.createElement('span');
      note.textContent = 'Belum ada aktivitas pada periode ini.';
      chart.append(note);
      return;
    }
    chart.classList.remove('is-empty');
    const max = Math.max(1, ...chartItems.map((item) => item.count));
    chartItems.forEach((item) => {
      const column = document.createElement('div');
      column.className = 'statistic-chart-column';
      const value = document.createElement('span');
      value.className = 'statistic-chart-value';
      value.textContent = String(item.count);
      const bar = document.createElement('span');
      bar.className = 'statistic-chart-bar';
      if (item.bucket === 'month' ? item.date === today?.slice(0, 7) : item.date === today) bar.classList.add('is-today');
      bar.style.height = `${Math.max(item.count ? 6 : 2, item.count / max * 126)}px`;
      bar.setAttribute('aria-hidden', 'true');
      const date = new Date(`${item.date}${item.bucket === 'month' ? '-01' : ''}T00:00:00`);
      const label = document.createElement('span');
      label.className = 'statistic-chart-date';
      const weekday = mode === 'last7' && item.bucket !== 'month'
        ? new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(date)
        : '';
      const dateLabel = Number.isNaN(date.getTime())
        ? item.date
        : new Intl.DateTimeFormat('id-ID', item.bucket === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }).format(date);
      label.textContent = weekday ? `${weekday}, ${dateLabel}` : dateLabel;
      column.title = `${item.count} pengunjung unik, ${label.textContent}`;
      column.append(value, bar, label);
      chart.append(column);
    });
  }

  async function loadDashboard() {
    if (!apiUrl || !status || !chart || !topList) {
      if (loading) loading.hidden = true;
      if (topDocumentsLoading) topDocumentsLoading.hidden = true;
      if (visitorListLoading) visitorListLoading.hidden = true;
      if (status) status.textContent = 'URL Web App statistik belum dikonfigurasi.';
      return;
    }
    const currentRequest = ++requestNumber;
    const mode = period?.value || 'today';
    const params = new URLSearchParams({ action: 'dashboard', mode, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
    if (mode === 'date') params.set('date', document.querySelector('#statistic-date')?.value || '');
    if (mode === 'range') {
      params.set('start', document.querySelector('#statistic-start-date')?.value || '');
      params.set('end', document.querySelector('#statistic-end-date')?.value || '');
    }
    if (mode === 'month') params.set('month', document.querySelector('#statistic-month')?.value || '');
    if (mode === 'year') params.set('year', document.querySelector('#statistic-year')?.value || '');
    if (loading) loading.hidden = false;
    if (topDocumentsLoading) topDocumentsLoading.hidden = false;
    if (visitorListLoading) visitorListLoading.hidden = false;
    topList.setAttribute('aria-busy', 'true');
    visitorsList?.setAttribute('aria-busy', 'true');
    status.textContent = '';
    try {
      const response = await fetch(`${apiUrl}?${params.toString()}`);
      const result = await response.json();
      if (currentRequest !== requestNumber) return;
      if (!result.ok) throw new Error(result.error || 'Statistik gagal dimuat.');
      if (loading) loading.hidden = true;
      const data = result.data || {};
      const subtitle = document.querySelector('#statistic-subtitle');
      if (subtitle) subtitle.textContent = data.filterLabel || 'Pengunjung unik';
      renderChart(data.activity, data.today || '', mode);
      renderVisitors(data.visitors || []);
      if (visitorListLoading) visitorListLoading.hidden = true;
      visitorsList?.removeAttribute('aria-busy');
      topList.replaceChildren();
      const topDocuments = (data.topDocuments || []).slice(0, 5);
      const documentIds = topDocuments.map((item) => getTopDocumentId(item).toLowerCase());
      const needsArticleTitles = documentIds.some((id) => id.startsWith('article:'));
      const needsRegulationTitles = documentIds.some((id) => id.startsWith('regulation:'));
      const [articleTitles, regulationTitles] = await Promise.all([
        needsArticleTitles ? getArticleTitleMap() : {},
        needsRegulationTitles ? getRegulationTitleMap() : {},
      ]);
      topDocuments.forEach((topDocument, index) => {
        const row = document.createElement('li');
        const order = document.createElement('span');
        order.className = 'top-document-order';
        order.textContent = `${index + 1}.`;
        const name = document.createElement('span');
        name.className = 'top-document-name';
        const id = getTopDocumentId(topDocument);
        const prefixType = ({ article: 'Artikel', regulation: 'Regulasi', draft: 'Draft Dokumen' }[id.split(':')[0].toLowerCase()]);
        const type = !topDocument.type || topDocument.type === 'Dokumen' ? prefixType || topDocument.type || 'Dokumen' : topDocument.type;
        const articleId = /^article:/i.test(id) ? id.slice('article:'.length) : '';
        const regulationId = /^regulation:/i.test(id) ? id.slice('regulation:'.length) : '';
        const title = (articleId && articleTitles[articleId]) || (regulationId && regulationTitles[regulationId]) || (topDocument.title && !/^(article|regulation|draft):/i.test(String(topDocument.title)) && topDocument.title !== id
          ? topDocument.title
          : type === 'Artikel' ? 'Judul tidak tersedia' : id);
        const typeLabel = document.createElement('strong');
        typeLabel.className = 'top-document-type';
        typeLabel.textContent = `${type}:`;
        const titleLabel = document.createElement('span');
        titleLabel.className = 'top-document-title';
        titleLabel.textContent = title;
        name.append(typeLabel, titleLabel);
        const count = document.createElement('strong');
        count.textContent = `${topDocument.count} kali`;
        row.append(order, name, count);
        topList.append(row);
      });
      if (!topList.childElementCount) {
        const empty = document.createElement('li');
        empty.textContent = 'Belum ada dokumen yang dibuka.';
        topList.append(empty);
      }
      if (topDocumentsLoading) topDocumentsLoading.hidden = true;
      topList.removeAttribute('aria-busy');
      status.textContent = 'Data statistik berhasil diperbarui.';
    } catch (error) {
      if (currentRequest !== requestNumber) return;
      if (loading) loading.hidden = true;
      if (topDocumentsLoading) topDocumentsLoading.hidden = true;
      if (visitorListLoading) visitorListLoading.hidden = true;
      topList.removeAttribute('aria-busy');
      visitorsList?.removeAttribute('aria-busy');
      status.textContent = error.message || 'Statistik gagal dimuat.';
    }
  }

  period?.addEventListener('change', () => { renderFilterFields(); loadDashboard(); });
  renderFilterFields();
  loadDashboard();
})();
