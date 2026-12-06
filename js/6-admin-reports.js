let filteredTrackingRows = [];

function getTrackingStageKey(p, doneCount, hasCert) {
  if (hasCert || Boolean(p.completed_at)) return 'completed';
  if (doneCount > 0) return 'in_progress';
  return 'new';
}

function getTrackingStageLabel(stageKey) {
  if (stageKey === 'completed') {
    return '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Eğitimi Bitirdi</span>';
  }
  if (stageKey === 'in_progress') {
    return '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">Devam Ediyor</span>';
  }
  return '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">İlk Defa Başladı</span>';
}

function syncTrackingCourseFilterOptions(allCourses) {
  const sel = document.getElementById('adm-track-course-filter');
  if (!sel) return;
  const prevValue = sel.value || 'ALL';
  const optionsHtml = ['<option value="ALL">Tüm Eğitimler</option>']
    .concat((allCourses || []).map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`));
  sel.innerHTML = optionsHtml.join('');
  if (Array.from(sel.options).some(o => o.value === prevValue)) {
    sel.value = prevValue;
  } else {
    sel.value = 'ALL';
  }
}

function renderTrackingTableAndSummary() {
  const box = document.getElementById('admin-tracking-box');
  const summaryEl = document.getElementById('adm-track-filter-summary');
  if (!box) return;

  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('adm-track-status-filter')?.value || 'ALL';

  const matched = latestTrackingRows.filter(r => {
    const courseOk = courseFilter === 'ALL' || r.courseId === courseFilter;
    const statusOk = statusFilter === 'ALL' || r.stageKey === statusFilter;
    return courseOk && statusOk;
  });

  filteredTrackingRows = matched.map((r, i) => ({
    ...r,
    filteredSiraNo: i + 1
  }));

  const courseSelect = document.getElementById('adm-track-course-filter');
  const courseText = courseFilter === 'ALL'
    ? 'Tüm Eğitimler'
    : (courseSelect?.selectedOptions?.[0]?.textContent || 'Seçili Eğitim');
  const statusTextMap = {
    ALL: 'Tüm Durumlar',
    new: 'İlk Defa Başlayanlar',
    in_progress: 'Devam Edenler',
    completed: 'Eğitimi Bitirenler'
  };
  const statusText = statusTextMap[statusFilter] || 'Tüm Durumlar';

  if (summaryEl) {
    summaryEl.textContent = `${courseText} • ${statusText} (${filteredTrackingRows.length} Kişi)`;
  }

  if (!filteredTrackingRows.length) {
    box.innerHTML = '<div class="text-slate-500">Seçilen filtre kriterlerine uygun kayıt bulunamadı.</div>';
    return;
  }

  const rowsHtml = filteredTrackingRows.map(r => `
    <tr class="border-b border-slate-100">
      <td class="py-2 pr-3 font-bold text-slate-700">${r.filteredSiraNo}</td>
      <td class="py-2 pr-3 font-semibold text-slate-800">${escapeHtml(r.rank)}</td>
      <td class="py-2 pr-3 font-bold text-slate-900">
        ${escapeHtml(r.fullName)}
        ${r.bio ? `<div class="text-[10px] font-normal text-slate-500">${escapeHtml(r.bio)}</div>` : ''}
      </td>
      <td class="py-2 pr-3 font-semibold">${escapeHtml(r.sicilNo)}</td>
      <td class="py-2 pr-3 font-medium text-slate-700">${escapeHtml(r.startDateTR)}</td>
      <td class="py-2 pr-3 font-semibold text-blue-950">${escapeHtml(r.courseName)}</td>
      <td class="py-2 pr-3">${r.doneCount} ders</td>
      <td class="py-2 pr-3">${r.quizScore}</td>
      <td class="py-2 pr-3 text-slate-600">${escapeHtml(r.contactInfo)}</td>
      <td class="py-2 pr-3">${getTrackingStageLabel(r.stageKey)}</td>
      <td class="py-2 pr-3 font-semibold text-emerald-800">${escapeHtml(r.certNumber)}</td>
    </tr>
  `).join('');

  box.innerHTML = `
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="border-b border-slate-200 text-slate-500">
          <th class="py-1.5 pr-3">Sıra No</th>
          <th class="py-1.5 pr-3">Rütbe</th>
          <th class="py-1.5 pr-3">İsim Soyisim</th>
          <th class="py-1.5 pr-3">Sicil</th>
          <th class="py-1.5 pr-3">Başlama Tarihi</th>
          <th class="py-1.5 pr-3">Katıldığı Eğitim</th>
          <th class="py-1.5 pr-3">Tamamlanan</th>
          <th class="py-1.5 pr-3">Sınav</th>
          <th class="py-1.5 pr-3">E-posta / Telefon</th>
          <th class="py-1.5 pr-3">Durum</th>
          <th class="py-1.5 pr-3">Belge No</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

async function loadAdminTracking() {
  if (!sb) return;
  const box = document.getElementById('admin-tracking-box');
  if (!box) return;

  const [{ data: prog }, { data: certs }, { data: allCourses }, { data: allowedList }] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }).limit(300),
    sb.from('certificates').select('*'),
    sb.from('courses').select('id, title').order('title', { ascending: true }),
    sb.from('allowed_students').select('sicil_no, rank, full_name')
  ]);

  syncTrackingCourseFilterOptions(allCourses || []);

  if (!prog || !prog.length) {
    latestTrackingRows = [];
    filteredTrackingRows = [];
    renderTrackingTableAndSummary();
    return;
  }

  const courseMap = {};
  (allCourses || []).forEach(c => { courseMap[c.id] = c.title; });

  const allowedMap = {};
  (allowedList || []).forEach(a => {
    allowedMap[normalizeSicil(a.sicil_no)] = a;
  });

  latestTrackingRows = prog.map(p => {
    const cleanSicil = normalizeSicil(p.sicil_no);
    const allowedRec = allowedMap[cleanSicil] || {};
    const rawName = (p.full_name || allowedRec.full_name || '-').trim();
    let rankVal = (allowedRec.rank || '').trim();
    let cleanFullName = rawName;

    if (!rankVal && rawName.includes(' ')) {
      const firstSpace = rawName.indexOf(' ');
      const possibleRank = rawName.slice(0, firstSpace).trim();
      if (possibleRank.length <= 20) {
        rankVal = possibleRank;
        cleanFullName = rawName.slice(firstSpace + 1).trim() || rawName;
      }
    }

    const cMatch = (certs || []).find(c => normalizeSicil(c.sicil_no) === cleanSicil && c.course_id === p.course_id);
    const doneCount = Array.isArray(p.completed_lesson_ids) ? p.completed_lesson_ids.length : 0;
    const courseName = courseMap[p.course_id] || 'Silinmiş Kurs';
    const contactInfo = [p.email, p.phone].filter(Boolean).join(' / ') || '-';
    const startDateTR = formatDateTR(p.started_at || p.created_at) || '-';
    const stageKey = getTrackingStageKey(p, doneCount, Boolean(cMatch));

    return {
      courseId: p.course_id,
      rank: rankVal || '-',
      fullName: cleanFullName,
      sicilNo: cleanSicil || '-',
      startDateTR,
      courseName,
      doneCount,
      quizScore: (p.quiz_score !== null && p.quiz_score !== undefined) ? p.quiz_score : '-',
      contactInfo,
      bio: p.bio || '',
      stageKey,
      certNumber: cMatch ? cMatch.cert_number : '-'
    };
  });

  renderTrackingTableAndSummary();
}

function exportTrackingPdf() {
  const rowsToExport = filteredTrackingRows.length ? filteredTrackingRows : [];
  if (!rowsToExport.length) {
    return showToast('Seçili filtre için PDF çizelgesi oluşturulacak kayıt bulunamadı.', true);
  }

  const printWin = window.open('', '_blank', 'width=1100,height=780');
  if (!printWin) {
    return showToast('Açılır pencere engellendi. Lütfen tarayıcıda popup izni verin.', true);
  }

  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('adm-track-status-filter')?.value || 'ALL';
  const courseSelect = document.getElementById('adm-track-course-filter');
  const courseLabel = courseFilter === 'ALL'
    ? 'Tüm Eğitimler'
    : (courseSelect?.selectedOptions?.[0]?.textContent || 'Seçili Eğitim');
  const statusLabelMap = {
    ALL: 'Tüm Katılımcılar',
    new: 'Eğitime İlk Defa Başlayanlar',
    in_progress: 'Eğitime Devam Edenler',
    completed: 'Eğitimi Bitirenler'
  };
  const statusLabel = statusLabelMap[statusFilter] || 'Tüm Katılımcılar';

  const todayTR = formatDateTR(todayISO());
  const tableBody = rowsToExport.map((r, idx) => `
    <tr>
      <td class="center">${idx + 1}</td>
      <td>${escapeHtml(r.rank)}</td>
      <td><strong>${escapeHtml(r.fullName)}</strong></td>
      <td>${escapeHtml(r.sicilNo)}</td>
      <td class="center">${escapeHtml(r.startDateTR)}</td>
      <td>${escapeHtml(r.courseName)}</td>
      <td class="sig-cell"></td>
    </tr>
  `).join('');

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8" />
      <title>Ms-Academia - ${escapeHtml(courseLabel)} (${escapeHtml(statusLabel)})</title>
      <style>
        @page { size: A4 landscape; margin: 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
        .header h1 { margin: 0; font-size: 18px; letter-spacing: 0.4px; }
        .header p { margin: 3px 0 0; font-size: 12px; color: #475569; }
        .meta { text-align: right; font-size: 12px; color: #334155; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #334155; padding: 7px 9px; text-align: left; vertical-align: middle; }
        th { background: #f1f5f9; font-weight: 700; text-align: center; }
        .center { text-align: center; }
        .sig-cell { width: 150px; height: 28px; }
        .footer-signs { margin-top: 26px; display: flex; justify-content: space-between; gap: 24px; font-size: 12px; }
        .sign-box { width: 220px; text-align: center; }
        .sign-line { border-top: 1px solid #334155; margin-top: 38px; padding-top: 5px; font-weight: 700; }
        .no-print-bar { margin-bottom: 12px; text-align: right; }
        .no-print-bar button { padding: 8px 14px; background: #0f172a; color: #fff; border: none; border-radius: 6px; font-weight: 700; cursor: pointer; }
        @media print { .no-print-bar { display: none; } }
      </style>
    </head>
    <body>
      <div class="no-print-bar">
        <button onclick="window.print()">PDF Kaydet / Yazdır</button>
      </div>
      <div class="header">
        <div>
          <h1>MS-ACADEMIA EĞİTİM KATILIM VE İMZA ÇİZELGESİ</h1>
          <p><strong>Eğitim:</strong> ${escapeHtml(courseLabel)} &nbsp;|&nbsp; <strong>Durum Grubu:</strong> ${escapeHtml(statusLabel)}</p>
        </div>
        <div class="meta">
          <div><strong>Düzenlenme Tarihi:</strong> ${todayTR}</div>
          <div><strong>Listelenen Kayıt:</strong> ${rowsToExport.length} Kişi</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 65px;">Sıra No</th>
            <th style="width: 120px;">Rütbe</th>
            <th>İsim Soyisim</th>
            <th style="width: 125px;">Sicil</th>
            <th style="width: 135px;">Eğitime Başlama Tarihi</th>
            <th>Eğitim Adı</th>
            <th style="width: 155px;">İmza</th>
          </tr>
        </thead>
        <tbody>${tableBody}</tbody>
      </table>
      <div class="footer-signs">
        <div class="sign-box">
          <div class="sign-line">Eğitim Sorumlusu / İmza</div>
        </div>
        <div class="sign-box">
          <div class="sign-line">Koordinatör / Onay & İmza</div>
        </div>
      </div>
    </body>
    </html>
  `);
  printWin.document.close();
      }
