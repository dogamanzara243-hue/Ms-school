// =========================================================
// 6. YÖNETİCİ PANELİ: BAŞVURULAR, KATILIM TAKİBİ VE İMZALI PDF
// =========================================================

const TRACKING_BATCH_SIZE = 20;
let trackingBatches = [];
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

function getTrackingBatches(rows, batchSize = TRACKING_BATCH_SIZE) {
  const batches = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    const batchIndex = Math.floor(i / batchSize) + 1;
    const chunk = rows.slice(i, i + batchSize).map((item, idx) => ({
      ...item,
      batchIndex,
      batchNoLabel: `${batchIndex}. ${batchSize}`,
      batchRowNo: idx + 1,
      overallFilteredNo: i + idx + 1
    }));
    batches.push({
      batchIndex,
      label: `${batchIndex}. ${batchSize}`,
      count: chunk.length,
      rows: chunk
    });
  }
  return batches;
}

function syncTrackingBatchSelect(batches) {
  const sel = document.getElementById('adm-track-batch-filter');
  if (!sel) return;
  const prev = sel.value || 'ALL';
  const opts = ['<option value="ALL">Tüm 20\'lik Gruplar</option>'].concat(
    batches.map(b => `<option value="${b.batchIndex}">${b.label} (${b.count} kişi)</option>`)
  );
  sel.innerHTML = opts.join('');
  if (Array.from(sel.options).some(o => o.value === prev)) {
    sel.value = prev;
  } else {
    sel.value = 'ALL';
  }
}

function onTrackingFilterChange(keepBatch = false) {
  if (!keepBatch) {
    const batchSel = document.getElementById('adm-track-batch-filter');
    if (batchSel) batchSel.value = 'ALL';
  }
  renderTrackingTableAndSummary();
}

function renderTrackingTableAndSummary() {
  const box = document.getElementById('admin-tracking-box');
  const summaryEl = document.getElementById('adm-track-filter-summary');
  if (!box) return;

  const searchQuery = (document.getElementById('adm-track-search')?.value || '').trim().toLowerCase();
  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('adm-track-status-filter')?.value || 'ALL';

  const matched = latestTrackingRows.filter(r => {
    const courseOk = courseFilter === 'ALL' || r.courseId === courseFilter;
    const statusOk = statusFilter === 'ALL' || r.stageKey === statusFilter;
    const searchOk = !searchQuery ||
      String(r.sicilNo || '').toLowerCase().includes(searchQuery) ||
      String(r.fullName || '').toLowerCase().includes(searchQuery) ||
      String(r.rank || '').toLowerCase().includes(searchQuery);
    return courseOk && statusOk && searchOk;
  });

  trackingBatches = getTrackingBatches(matched, TRACKING_BATCH_SIZE);
  syncTrackingBatchSelect(trackingBatches);

  const selectedBatchVal = document.getElementById('adm-track-batch-filter')?.value || 'ALL';
  const activeBatches = selectedBatchVal === 'ALL'
    ? trackingBatches
    : trackingBatches.filter(b => String(b.batchIndex) === String(selectedBatchVal));

  filteredTrackingRows = activeBatches.flatMap(b => b.rows);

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
  const batchSummaryText = selectedBatchVal === 'ALL'
    ? `${trackingBatches.length} grup`
    : `${selectedBatchVal}. ${TRACKING_BATCH_SIZE} grubu`;

  if (summaryEl) {
    summaryEl.textContent = `${courseText} • ${statusText} • ${batchSummaryText} (${filteredTrackingRows.length} Kişi)`;
  }

  if (!activeBatches.length) {
    box.innerHTML = '<div class="text-slate-500">Seçilen filtre kriterlerine uygun kayıt bulunamadı.</div>';
    return;
  }

  box.innerHTML = activeBatches.map(batch => {
    const rowsHtml = batch.rows.map(r => {
      const certBadge = r.certNumber !== '-'
        ? `<div class="font-semibold ${r.certValid === false ? 'text-red-700 line-through' : 'text-emerald-800'}">${escapeHtml(r.certNumber)}</div>`
        : '<span class="text-slate-400">-</span>';

      const certToggleBtn = r.certId
        ? `<button type="button" onclick="toggleCertificateValidity('${escapeJs(r.certId)}', ${r.certValid === false})"
            class="px-2 py-0.5 rounded text-[11px] font-bold ${r.certValid === false ? 'bg-emerald-700 hover:bg-emerald-800 text-white' : 'bg-amber-100 hover:bg-amber-200 text-amber-950'}">
            ${r.certValid === false ? 'Aktif Et' : 'İptal Et'}
          </button>`
        : '';

      return `
        <tr class="border-b border-slate-100">
          <td class="py-2 pr-3 font-bold text-slate-700">${r.batchRowNo}</td>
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
          <td class="py-2 pr-3">
            ${certBadge}
            <div class="flex flex-wrap gap-1 mt-1">
              <button type="button" onclick="resetStudentQuizAttempts('${escapeJs(r.progressId)}', '${escapeJs(r.sicilNo)}')"
                class="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">
                Sınav Sıfırla
              </button>
              ${certToggleBtn}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="mb-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-100 border-b border-slate-200">
          <div class="font-extrabold text-slate-900 text-xs sm:text-sm">
            ${escapeHtml(batch.label)} <span class="text-slate-500 font-semibold">(Kayıt #${(batch.batchIndex - 1) * TRACKING_BATCH_SIZE + 1} - ${(batch.batchIndex - 1) * TRACKING_BATCH_SIZE + batch.count})</span>
          </div>
          <button type="button" onclick="exportTrackingPdf(${batch.batchIndex})"
            class="px-3 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold">
            <i class="fa-solid fa-file-pdf mr-1"></i>${escapeHtml(batch.label)} Grubunu PDF Al
          </button>
        </div>

        <div class="overflow-x-auto px-3 py-2">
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
                <th class="py-1.5 pr-3">Belge & İşlem</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div class="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
          <span>Grup Sırası: ${escapeHtml(batch.label)}</span>
          <span>Bu Gruba Giren Kişi Sayısı: <strong class="text-blue-950">${batch.count} Kişi</strong></span>
        </div>
      </div>
    `;
  }).join('');
}

async function resetStudentQuizAttempts(progressId, sicilNo) {
  if (!sb || !progressId) return;
  if (!confirm(`${sicilNo} sicilli katılımcının sınav hakkını sıfırlamak istediğinize emin misiniz?`)) return;

  const { error } = await sb
    .from('user_progress')
    .update({ quiz_attempts: 0, passed: false })
    .eq('id', progressId);

  if (error) return showToast('Sınav hakkı sıfırlanamadı: ' + error.message, true);
  showToast(`${sicilNo} için sınav hakkı sıfırlandı.`);
  loadAdminTracking();
}

async function toggleCertificateValidity(certId, makeValid) {
  if (!sb || !certId) return;
  const actionText = makeValid ? 'aktif hale getirmek' : 'iptal etmek';
  if (!confirm(`Bu belgeyi ${actionText} istediğinize emin misiniz?`)) return;

  const { error } = await sb
    .from('certificates')
    .update({ is_valid: Boolean(makeValid) })
    .eq('id', certId);

  if (error) return showToast('Belge durumu güncellenemedi: ' + error.message, true);
  showToast(makeValid ? 'Belge tekrar aktif edildi.' : 'Belge iptal edildi.');
  loadAdminTracking();
}

async function loadSupportMessages() {
  if (!sb) return;
  const listEl = document.getElementById('admin-support-list');
  if (!listEl) return;

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    listEl.innerHTML = `<div class="text-red-700">Başvurular yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  if (!data || !data.length) {
    listEl.innerHTML = '<div class="text-slate-500">Henüz gelen katılım başvurusu veya soru bulunmuyor.</div>';
    return;
  }

  listEl.innerHTML = data.map(m => {
    const dt = m.created_at ? new Date(m.created_at).toLocaleString('tr-TR') : '';
    const sicilClean = normalizeSicil(m.sicil_no);
    const rankVal = (m.rank || '').trim();
    const bioVal = (m.bio || '').trim();
    const emailVal = (m.email || '').trim();
    const phoneVal = (m.phone || '').trim();

    return `
      <div class="p-3.5 rounded-xl bg-white border border-sky-200 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-bold text-slate-900">
            ${rankVal ? `<span class="text-blue-900">${escapeHtml(rankVal)}</span> ` : ''}${escapeHtml(m.sender_name || '-')}
            ${sicilClean ? `<span class="ml-1.5 px-2 py-0.5 rounded bg-blue-100 text-blue-950 font-mono">Sicil: ${escapeHtml(sicilClean)}</span>` : ''}
            <span class="text-slate-600 font-semibold">• Konu: ${escapeHtml(m.topic || '-')}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] text-slate-400">${escapeHtml(dt)}</span>
            ${sicilClean ? `
              <button type="button" onclick="approveSicilFromMessage('${escapeJs(sicilClean)}', '${escapeJs(m.sender_name || '')}', '${escapeJs(rankVal)}')"
                class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px]">
                <i class="fa-solid fa-user-plus mr-1"></i>İzin Listesine Ekle
              </button>
            ` : ''}
            <button type="button" onclick="deleteSupportMessage('${escapeJs(m.id)}')"
              class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px]">
              Sil
            </button>
          </div>
        </div>
        <div class="flex flex-wrap gap-3 text-[11px] text-slate-600">
          ${bioVal ? `<span><strong>Birim / Görev:</strong> ${escapeHtml(bioVal)}</span>` : ''}
          ${emailVal ? `<span><strong>E-posta:</strong> ${escapeHtml(emailVal)}</span>` : ''}
          ${phoneVal ? `<span><strong>Telefon:</strong> ${escapeHtml(phoneVal)}</span>` : ''}
        </div>
        <div class="text-slate-700 whitespace-pre-line bg-sky-50/60 p-2.5 rounded-lg border border-sky-100">${escapeHtml(m.message || '')}</div>
      </div>
    `;
  }).join('');
}

async function approveSicilFromMessage(sicilNo, fullName, rank = '') {
  if (!sb) return;
  const clean = normalizeSicil(sicilNo);
  if (!clean) return;
  const { error } = await sb.from('allowed_students').upsert({
    sicil_no: clean,
    rank: (rank || '').trim() || null,
    full_name: (fullName || '').trim() || null
  }, { onConflict: 'sicil_no' });
  if (error) return showToast('İzin listesine eklenemedi: ' + error.message, true);
  showToast(`${clean} sicil numarası izin listesine eklendi.`);
  loadAllowedStudents();
}

async function deleteSupportMessage(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('support_messages').delete().eq('id', id);
  if (error) return showToast('Kayıt silinemedi: ' + error.message, true);
  showToast('Başvuru / mesaj silindi.');
  loadSupportMessages();
}

async function loadAdminTracking() {
  if (!sb) return;
  const box = document.getElementById('admin-tracking-box');
  if (!box) return;

  const [{ data: prog }, { data: certs }, { data: allCourses }, { data: allowedList }] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }).limit(1000),
    sb.from('certificates').select('*'),
    sb.from('courses').select('id, title').order('title', { ascending: true }),
    sb.from('allowed_students').select('sicil_no, rank, full_name')
  ]);

  syncTrackingCourseFilterOptions(allCourses || []);

  if (!prog || !prog.length) {
    latestTrackingRows = [];
    filteredTrackingRows = [];
    trackingBatches = [];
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
      progressId: p.id,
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
      certId: cMatch ? cMatch.id : null,
      certValid: cMatch ? cMatch.is_valid !== false : true,
      certNumber: cMatch ? cMatch.cert_number : '-'
    };
  });

  renderTrackingTableAndSummary();
}

function exportTrackingPdf(specificBatchIndex = null) {
  const targetRows = specificBatchIndex
    ? ((trackingBatches.find(b => b.batchIndex === Number(specificBatchIndex))?.rows) || [])
    : filteredTrackingRows;

  if (!targetRows.length) {
    return showToast('Seçili filtre veya grup için PDF çizelgesi oluşturulacak kayıt bulunamadı.', true);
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
  const batchSelectVal = document.getElementById('adm-track-batch-filter')?.value || 'ALL';
  const groupLabel = specificBatchIndex
    ? `${Number(specificBatchIndex)}. ${TRACKING_BATCH_SIZE} Grubu`
    : (batchSelectVal === 'ALL'
      ? 'Tüm 20\'lik Gruplar'
      : `${batchSelectVal}. ${TRACKING_BATCH_SIZE} Grubu`);

  const todayTR = formatDateTR(todayISO());
  const tableBody = targetRows.map((r, idx) => `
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
      <title>Ms-Academia - ${escapeHtml(courseLabel)} - ${escapeHtml(groupLabel)}</title>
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
          <p><strong>Eğitim:</strong> ${escapeHtml(courseLabel)} &nbsp;|&nbsp; <strong>Durum:</strong> ${escapeHtml(statusLabel)} &nbsp;|&nbsp; <strong>Grup:</strong> ${escapeHtml(groupLabel)}</p>
        </div>
        <div class="meta">
          <div><strong>Düzenlenme Tarihi:</strong> ${todayTR}</div>
          <div><strong>Gruptaki Kişi Sayısı:</strong> ${targetRows.length} Kişi</div>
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
