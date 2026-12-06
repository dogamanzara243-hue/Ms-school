// =========================================================
// 6. BAŞVURU / İLETİŞİM, KATILIM TAKİBİ VE PDF ÇİZELGESİ
// =========================================================

let latestProgressReportRows = [];

function prefillContactFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('contact-name');
  const sicilEl = document.getElementById('contact-sicil');
  const rankEl = document.getElementById('contact-rank');

  if (nameEl && !nameEl.value) nameEl.value = student.full_name || '';
  if (sicilEl && !sicilEl.value) sicilEl.value = student.sicil_no || '';
  if (rankEl && !rankEl.value) rankEl.value = student.rank || '';
}

async function submitContactForm(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const fullName = (document.getElementById('contact-name')?.value || '').trim();
  const sicilNo = normalizeSicil(document.getElementById('contact-sicil')?.value || '');
  const rank = (document.getElementById('contact-rank')?.value || '').trim();
  const topic = (document.getElementById('contact-topic')?.value || 'Genel Başvuru').trim();
  const message = (document.getElementById('contact-message')?.value || '').trim();

  if (!fullName || !message) {
    return showToast('Lütfen Ad Soyad ve mesaj/başvuru alanlarını doldurun.', true);
  }
  if (!sb) {
    return showToast('Supabase bağlantısı kurulmamış.', true);
  }

  const payload = {
    full_name: fullName,
    sicil_no: sicilNo || null,
    rank: rank || null,
    topic,
    message,
    status: 'Beklemede'
  };

  const { error } = await sb.from('support_messages').insert(payload);
  if (error) {
    return showToast('Başvuru kaydedilemedi: ' + error.message, true);
  }

  if (typeof notifyTelegram === 'function') {
    const sent = await notifyTelegram(
      `📩 Yeni Başvuru / Mesaj\n• Ad Soyad: ${fullName}\n• Sicil / T.C.: ${sicilNo || '-'}\n• Unvan / Durum: ${rank || '-'}\n• Konu: ${topic}\n• Mesaj: ${message}`
    );
    if (!sent && typeof isTelegramConfigured === 'function' && isTelegramConfigured()) {
      showToast('Başvuru kaydedildi ancak Telegram bildirimi gönderilmedi, botunuzu kontrol edin.', true);
    }
  }

  const msgInput = document.getElementById('contact-message');
  if (msgInput) msgInput.value = '';

  showToast('Başvurunuz alındı.');
  if (adminUnlocked) {
    await loadAdminApplications();
  }
}

async function loadAdminApplications() {
  const tbody = document.getElementById('admin-applications-tbody');
  if (!tbody) return;

  if (!sb) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-xs text-slate-500">Supabase bağlantısı yok.</td></tr>';
    return;
  }

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-xs text-red-700">${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-xs text-slate-500">Henüz başvuru veya mesaj kaydı yok.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const status = r.status || 'Beklemede';
    const badgeClass = status === 'Onaylandı'
      ? 'bg-emerald-100 text-emerald-900'
      : status === 'Reddedildi'
        ? 'bg-red-100 text-red-900'
        : 'bg-amber-100 text-amber-900';

    return `
      <tr class="border-b border-slate-100 text-xs">
        <td class="p-2.5 font-semibold text-slate-900">
          ${escapeHtml(r.full_name || '')}
          <div class="text-[11px] font-mono text-slate-500">${escapeHtml(r.sicil_no || '')}</div>
        </td>
        <td class="p-2.5">${escapeHtml(r.rank || '-')}</td>
        <td class="p-2.5">${escapeHtml(r.topic || '')}</td>
        <td class="p-2.5 max-w-xs whitespace-pre-line text-slate-700">${escapeHtml(r.message || '')}</td>
        <td class="p-2.5">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}">${escapeHtml(status)}</span>
        </td>
        <td class="p-2.5 text-right whitespace-nowrap space-x-1">
          <button type="button" onclick="updateApplicationStatus('${escapeJs(r.id)}', 'Onaylandı')"
            class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
            Onayla
          </button>
          <button type="button" onclick="updateApplicationStatus('${escapeJs(r.id)}', 'Reddedildi')"
            class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold">
            Reddet
          </button>
        </td>
      </tr>`;
  }).join('');
}

async function updateApplicationStatus(appId, status) {
  if (!sb || !appId) return;
  const { error } = await sb
    .from('support_messages')
    .update({ status })
    .eq('id', appId);

  if (error) {
    return showToast('Başvuru durumu güncellenemedi: ' + error.message, true);
  }
  showToast(`Başvuru "${status}" olarak güncellendi.`);
  await loadAdminApplications();
}

async function loadCourseProgressReport(courseId) {
  const tbody = document.getElementById('report-progress-tbody');
  const summaryEl = document.getElementById('report-summary-bar');
  if (!tbody) return;

  const selectedCourseId = courseId || document.getElementById('report-course-select')?.value || '';
  if (!sb) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-xs text-slate-500">Supabase bağlantısı yok.</td></tr>';
    return;
  }

  if (!selectedCourseId) {
    latestProgressReportRows = [];
    if (summaryEl) summaryEl.textContent = 'Rapor için bir eğitim seçin.';
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-xs text-slate-500">Katılım çizelgesini görmek için yukarıdan bir eğitim seçin.</td></tr>';
    return;
  }

  const course = (courses || []).find(c => String(c.id) === String(selectedCourseId));
  const [{ data: lessons, error: lesErr }, { data: progRows, error: progErr }] = await Promise.all([
    sb.from('lessons').select('id').eq('course_id', selectedCourseId),
    sb.from('user_progress').select('*').eq('course_id', selectedCourseId).order('updated_at', { ascending: false })
  ]);

  if (lesErr || progErr) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-xs text-red-700">${escapeHtml((lesErr || progErr).message)}</td></tr>`;
    return;
  }

  const totalLessons = (lessons || []).length;
  const rows = progRows || [];
  latestProgressReportRows = rows.map(r => {
    const doneCount = Array.isArray(r.completed_lessons) ? r.completed_lessons.length : 0;
    const pct = totalLessons > 0 ? Math.round((doneCount / totalLessons) * 100) : 0;
    return {
      ...r,
      doneCount,
      totalLessons,
      pct,
      courseTitle: course?.title || 'Eğitim'
    };
  });

  const passedCount = latestProgressReportRows.filter(x => x.quiz_passed).length;
  if (summaryEl) {
    summaryEl.textContent =
      `Toplam Kayıt: ${latestProgressReportRows.length} • Toplam Ders: ${totalLessons} • Belge/Sınav Başarılı: ${passedCount}`;
  }

  if (!latestProgressReportRows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-xs text-slate-500">Bu eğitime ait ilerleme kaydı bulunmuyor.</td></tr>';
    return;
  }

  tbody.innerHTML = latestProgressReportRows.map(r => `
    <tr class="border-b border-slate-100 text-xs">
      <td class="p-2.5 font-mono font-bold">${escapeHtml(r.sicil_no || '')}</td>
      <td class="p-2.5 font-semibold">${escapeHtml([r.rank, r.full_name].filter(Boolean).join(' ') || r.full_name || '')}</td>
      <td class="p-2.5">${r.doneCount} / ${r.totalLessons} (%${r.pct})</td>
      <td class="p-2.5">${Number(r.quiz_attempts || 0)}</td>
      <td class="p-2.5">
        ${r.quiz_passed
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900">Başarılı</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">Devam / Bekliyor</span>'}
      </td>
      <td class="p-2.5 font-mono text-slate-700">${escapeHtml(r.certificate_no || '-')}</td>
    </tr>
  `).join('');
}

function printAttendanceReport() {
  const selectedCourseId = document.getElementById('report-course-select')?.value || '';
  const course = (courses || []).find(c => String(c.id) === String(selectedCourseId));
  const title = course ? `${course.title} — Katılım ve İlerleme Çizelgesi` : 'Eğitim Katılım ve İlerleme Çizelgesi';

  if (!latestProgressReportRows.length) {
    return showToast('Yazdırılacak katılım verisi bulunmuyor. Önce bir eğitim seçin.', true);
  }

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    return showToast('Açılır pencere engellendi. Tarayıcıdan pencere izni verin.', true);
  }

  const rowsHtml = latestProgressReportRows.map((r, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${escapeHtml(r.sicil_no || '')}</td>
      <td>${escapeHtml([r.rank, r.full_name].filter(Boolean).join(' ') || r.full_name || '')}</td>
      <td>${r.doneCount} / ${r.totalLessons} (%${r.pct})</td>
      <td>${Number(r.quiz_attempts || 0)}</td>
      <td>${r.quiz_passed ? 'Başarılı' : 'Devam Ediyor'}</td>
      <td>${escapeHtml(r.certificate_no || '-')}</td>
    </tr>
  `).join('');

  win.document.write(`
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
        h1 { font-size: 18px; margin-bottom: 6px; }
        p { font-size: 12px; color: #475569; margin-top: 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
        th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
        th { background: #f1f5f9; font-weight: bold; }
        @media print { button { display: none; } }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(title)}</h1>
      <p>Düzenlenme Tarihi: ${escapeHtml(todayISO())} • Toplam Katılımcı: ${latestProgressReportRows.length}</p>
      <button onclick="window.print()" style="padding:8px 14px;font-weight:bold;cursor:pointer;">PDF Olarak Yazdır</button>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Sicil / T.C.</th>
            <th>Ad Soyad</th>
            <th>Ders İlerlemesi</th>
            <th>Sınav Denemesi</th>
            <th>Durum</th>
            <th>Belge No</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body>
    </html>
  `);
  win.document.close();
    }
