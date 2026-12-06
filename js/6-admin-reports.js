// =========================================================
// 6. BAŞVURULAR, KATILIM TAKİBİ, PDF İMZA ÇİZELGESİ VE ÇOKLU REKLAM
// =========================================================

let allTrackingRows = [];
let filteredTrackingRows = [];

// ---------------------------------------------------------
// GELEN BAŞVURULAR & TEK TIKLA İZİN LİSTESİNE AKTARMA
// ---------------------------------------------------------
async function loadSupportMessages() {
  if (!sb) return;
  const box = document.getElementById('admin-support-list');
  if (!box) return;

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-red-700">Başvurular yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const list = data || [];
  if (!list.length) {
    box.innerHTML = '<div class="text-slate-500">Henüz gelen başvuru veya mesaj bulunmuyor.</div>';
    return;
  }

  box.innerHTML = list.map(m => {
    const canApprove = Boolean(m.sicil_no);
    const isApproved = m.status === 'Onaylandı';
    return `
      <div class="p-3.5 rounded-xl bg-white border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-extrabold text-slate-900">${escapeHtml(m.full_name)}</span>
            ${m.rank ? `<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">${escapeHtml(m.rank)}</span>` : ''}
            ${m.sicil_no ? `<span class="font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-bold">${escapeHtml(m.sicil_no)}</span>` : ''}
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${
              isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }">${escapeHtml(m.status || 'Bekliyor')}</span>
          </div>
          <div class="text-[11px] text-slate-500">
            <strong>Konu:</strong> ${escapeHtml(m.topic || '-')}
            ${m.email ? ` • <strong>E-posta:</strong> ${escapeHtml(m.email)}` : ''}
            ${m.phone ? ` • <strong>Tel:</strong> ${escapeHtml(m.phone)}` : ''}
          </div>
          <p class="text-slate-700 leading-relaxed">${escapeHtml(m.message)}</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          ${canApprove ? `
            <button type="button" onclick="approveApplicantToAllowlist('${escapeJs(m.id)}', '${escapeJs(m.sicil_no)}', '${escapeJs(m.full_name)}', '${escapeJs(m.rank || '')}', '${escapeJs(m.email || '')}', '${escapeJs(m.phone || '')}', '${escapeJs(m.bio || '')}')"
              class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
              İzin Listesine Ekle
            </button>
          ` : ''}
          <button type="button" onclick="deleteSupportMessage('${escapeJs(m.id)}')"
            class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold">
            Sil
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function approveApplicantToAllowlist(msgId, sicilNo, fullName, rank, email, phone, bio) {
  if (!sb) return;
  const cleanId = normalizeSicil(sicilNo);
  if (!cleanId) {
    showToast('Başvuruda geçerli bir T.C. veya Sicil numarası bulunmuyor.', true);
    return;
  }

  const userType = /^\d{11}$/.test(cleanId) ? 'civil' : 'corporate';
  const { error: allowErr } = await sb
    .from('allowed_students')
    .upsert([{
      sicil_no: cleanId,
      full_name: fullName || 'Katılımcı',
      rank: rank || null,
      user_type: userType,
      email: email || null,
      phone: phone || null,
      bio: bio || null
    }], { onConflict: 'sicil_no' });

  if (allowErr) {
    showToast('İzin listesine eklenemedi: ' + allowErr.message, true);
    return;
  }

  await sb.from('support_messages').update({ status: 'Onaylandı' }).eq('id', msgId);
  showToast(`${cleanId} izinli listeye eklendi ve başvuru onaylandı.`);
  await loadAllowedStudents();
  await loadSupportMessages();
}

async function deleteSupportMessage(id) {
  if (!confirm('Bu başvuruyu silmek istiyor musunuz?')) return;
  const { error } = await sb.from('support_messages').delete().eq('id', id);
  if (error) {
    showToast('Başvuru silinemedi: ' + error.message, true);
    return;
  }
  showToast('Başvuru silindi.');
  await loadSupportMessages();
}

// ---------------------------------------------------------
// KATILIM TAKİBİ, FİLTRELEME VE PDF İMZA ÇİZELGESİ
// ---------------------------------------------------------
async function loadAdminTracking() {
  if (!sb) return;
  const [progRes, lessonsRes] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }),
    sb.from('lessons').select('id, course_id')
  ]);

  if (progRes.error) {
    showToast('Katılım verileri yüklenemedi.', true);
    return;
  }

  const lessonCountMap = {};
  (lessonsRes.data || []).forEach(l => {
    lessonCountMap[l.course_id] = (lessonCountMap[l.course_id] || 0) + 1;
  });

  const courseMap = {};
  courses.forEach(c => {
    courseMap[c.id] = c;
  });

  allTrackingRows = (progRes.data || []).map(row => {
    const course = courseMap[row.course_id];
    const totalLessons = lessonCountMap[row.course_id] || 0;
    const completedCount = Array.isArray(row.completed_lessons) ? row.completed_lessons.length : 0;

    let stage = 'started'; // 'started' | 'in_progress' | 'completed'
    if (row.passed) {
      stage = 'completed';
    } else if (completedCount > 0 || Number(row.attempts_used || 0) > 0) {
      stage = 'in_progress';
    }

    return {
      ...row,
      course_title: course?.title || 'Silinmiş Eğitim',
      total_lessons: totalLessons,
      completed_count: completedCount,
      stage
    };
  });

  applyTrackingFilters();
}

function applyTrackingFilters() {
  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('adm-track-status-filter')?.value || 'ALL';
  const searchVal = (document.getElementById('adm-track-search')?.value || '').trim().toLowerCase();

  filteredTrackingRows = allTrackingRows.filter(r => {
    if (courseFilter !== 'ALL' && String(r.course_id) !== String(courseFilter)) return false;
    if (statusFilter !== 'ALL' && r.stage !== statusFilter) return false;
    if (searchVal) {
      const hay = `${r.sicil_no || ''} ${r.full_name || ''} ${r.rank || ''} ${r.course_title || ''}`.toLowerCase();
      if (!hay.includes(searchVal)) return false;
    }
    return true;
  });

  renderAdminTrackingTable();
}

function renderAdminTrackingTable() {
  const box = document.getElementById('admin-tracking-box');
  if (!box) return;

  if (!filteredTrackingRows.length) {
    box.innerHTML = '<div class="p-4 text-slate-500">Seçili filtrelere uygun katılımcı kaydı bulunmuyor.</div>';
    return;
  }

  box.innerHTML = `
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-600">
          <th class="p-2.5">Sicil / T.C.</th>
          <th class="p-2.5">Rütbe & Ad Soyad</th>
          <th class="p-2.5">Eğitim</th>
          <th class="p-2.5">İlerleme</th>
          <th class="p-2.5">Sınav / Puan</th>
          <th class="p-2.5">Belge Durumu</th>
          <th class="p-2.5 text-right">İşlemler</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${filteredTrackingRows.map(r => {
          const isValid = r.is_valid !== false;
          const statusLabel = r.stage === 'completed'
            ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Tamamladı</span>'
            : r.stage === 'in_progress'
              ? '<span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">Devam Ediyor</span>'
              : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Yeni Başladı</span>';

          return `
            <tr class="hover:bg-slate-50/70">
              <td class="p-2.5 font-mono font-bold text-slate-800">${escapeHtml(r.sicil_no)}</td>
              <td class="p-2.5 font-semibold text-slate-900">${escapeHtml(formatDisplayName({ full_name: r.full_name, rank: r.rank }))}</td>
              <td class="p-2.5 text-slate-700">${escapeHtml(r.course_title)}</td>
              <td class="p-2.5">
                ${statusLabel}
                <div class="text-[11px] text-slate-500 mt-0.5">${r.completed_count} / ${r.total_lessons} Ders</div>
              </td>
              <td class="p-2.5 text-slate-700">
                Deneme: <strong>${Number(r.attempts_used || 0)}</strong> • En İyi: <strong>%${Number(r.best_score || 0)}</strong>
              </td>
              <td class="p-2.5">
                ${r.certificate_no
                  ? `<div class="font-mono font-bold ${isValid ? 'text-blue-900' : 'text-red-600 line-through'}">${escapeHtml(r.certificate_no)}</div>`
                  : '<span class="text-slate-400">-</span>'}
              </td>
              <td class="p-2.5 text-right space-x-1 whitespace-nowrap">
                <button type="button" onclick="resetStudentQuizAttempts('${escapeJs(r.id)}')"
                  class="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold">
                  Sınav Sıfırla
                </button>
                ${r.certificate_no ? `
                  <button type="button" onclick="toggleCertificateValidity('${escapeJs(r.id)}', ${isValid ? 'false' : 'true'})"
                    class="px-2 py-1 rounded ${isValid ? 'bg-red-100 text-red-800 hover:bg-red-200' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'} font-bold">
                    ${isValid ? 'İptal Et' : 'Aktif Et'}
                  </button>
                ` : ''}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

async function resetStudentQuizAttempts(progressId) {
  if (!confirm('Bu katılımcının sınav hakkını sıfırlamak istiyor musunuz?')) return;
  const { error } = await sb
    .from('user_progress')
    .update({ attempts_used: 0 })
    .eq('id', progressId);

  if (error) {
    showToast('Sınav hakkı sıfırlanamadı: ' + error.message, true);
    return;
  }
  showToast('Sınav hakkı sıfırlandı.');
  await loadAdminTracking();
}

async function toggleCertificateValidity(progressId, nextValid) {
  const { error } = await sb
    .from('user_progress')
    .update({ is_valid: Boolean(nextValid) })
    .eq('id', progressId);

  if (error) {
    showToast('Belge durumu güncellenemedi: ' + error.message, true);
    return;
  }
  showToast(nextValid ? 'Belge tekrar aktif hale getirildi.' : 'Belge iptal edildi.');
  await loadAdminTracking();
}

function exportTrackingPdfSheet() {
  const rows = filteredTrackingRows.length ? filteredTrackingRows : allTrackingRows;
  if (!rows.length) {
    showToast('PDF çizelgesi için listelenecek katılımcı bulunmuyor.', true);
    return;
  }

  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const selectedCourseObj = courseFilter !== 'ALL'
    ? courses.find(c => String(c.id) === String(courseFilter))
    : null;
  const reportTitle = selectedCourseObj
    ? `${selectedCourseObj.title} — Katılım ve İmza Çizelgesi`
    : 'Ms-school Genel Eğitim Katılım ve İmza Çizelgesi';

  const todayTR = new Date().toLocaleDateString('tr-TR');
  const tableRowsHtml = rows.map((r, idx) => {
    const startDate = r.updated_at ? new Date(r.updated_at).toLocaleDateString('tr-TR') : todayTR;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${escapeHtml(r.rank || '-')}</td>
        <td>${escapeHtml(r.full_name || '-')}</td>
        <td>${escapeHtml(r.sicil_no || '-')}</td>
        <td style="text-align:center;">${escapeHtml(startDate)}</td>
        <td>${escapeHtml(r.course_title || '-')}</td>
        <td style="height:34px;"></td>
      </tr>
    `;
  }).join('');

  const printWin = window.open('', '_blank', 'width=1050,height=780');
  if (!printWin) {
    showToast('Açılır pencere engellendi. Lütfen tarayıcı izinlerini kontrol edin.', true);
    return;
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(reportTitle)}</title>
      <style>
        body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
        .no-print { margin-bottom: 16px; text-align: right; }
        .no-print button { background: #1e3a8a; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; font-weight: bold; cursor: pointer; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
        .header h1 { font-size: 16px; margin: 0 0 4px 0; }
        .header p { font-size: 12px; margin: 0; color: #475569; }
        .meta { font-size: 12px; text-align: right; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #334155; padding: 7px 8px; }
        th { background: #f1f5f9; font-weight: bold; text-align: left; }
        .signs { display: flex; justify-content: space-between; margin-top: 36px; gap: 40px; }
        .sign-box { flex: 1; text-align: center; font-size: 12px; }
        .sign-line { border-top: 1px solid #334155; margin-top: 42px; padding-top: 6px; font-weight: bold; }
        @media print { .no-print { display: none; } body { margin: 10mm; } }
      </style>
    </head>
    <body>
      <div class="no-print">
        <button onclick="window.print()">PDF Kaydet / Yazdır</button>
      </div>
      <div class="header">
        <div>
          <h1>${escapeHtml(reportTitle.toUpperCase())}</h1>
          <p>Eğitime katılan personelin / katılımcıların başlama ve imza takip formu</p>
        </div>
        <div class="meta">
          <div><strong>Tarih:</strong> ${todayTR}</div>
          <div><strong>Katılımcı Sayısı:</strong> ${rows.length} Kişi</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:55px; text-align:center;">Sıra No</th>
            <th style="width:115px;">Rütbe</th>
            <th>İsim Soyisim</th>
            <th style="width:120px;">Sicil / T.C.</th>
            <th style="width:130px; text-align:center;">Eğitime Başlama Tarihi</th>
            <th>Eğitim Adı</th>
            <th style="width:140px;">İmza</th>
          </tr>
        </thead>
        <tbody>${tableRowsHtml}</tbody>
      </table>
      <div class="signs">
        <div class="sign-box"><div class="sign-line">Eğitim Sorumlusu / İmza</div></div>
        <div class="sign-box"><div class="sign-line">Koordinatör / Onay & İmza</div></div>
      </div>
    </body>
    </html>
  `);
  printWin.document.close();
}

// ---------------------------------------------------------
// ÇOKLU REKLAM ALANI YÖNETİMİ (AYNI BANTTA YAN YANA + BOYUT)
// ---------------------------------------------------------
function getStoredAds() {
  try {
    return JSON.parse(localStorage.getItem('msa_ads_list') || '[]');
  } catch {
    return [];
  }
}

function saveStoredAds(list) {
  localStorage.setItem('msa_ads_list', JSON.stringify(list));
}

function getStoredAdLayouts() {
  try {
    return JSON.parse(localStorage.getItem('msa_ads_layout') || '{"top":{"cols":2,"size":"md"},"middle":{"cols":2,"size":"md"},"bottom":{"cols":2,"size":"md"}}');
  } catch {
    return { top: { cols: 2, size: 'md' }, middle: { cols: 2, size: 'md' }, bottom: { cols: 2, size: 'md' } };
  }
}

function loadAdLayoutControls() {
  const pos = document.getElementById('adm-ad-layout-pos')?.value || 'top';
  const layouts = getStoredAdLayouts();
  const cfg = layouts[pos] || { cols: 2, size: 'md' };
  const colsEl = document.getElementById('adm-ad-layout-cols');
  const sizeEl = document.getElementById('adm-ad-layout-size');
  if (colsEl) colsEl.value = String(cfg.cols || 2);
  if (sizeEl) sizeEl.value = cfg.size || 'md';
}

function saveAdLayoutSettings() {
  const pos = document.getElementById('adm-ad-layout-pos')?.value || 'top';
  const cols = parseInt(document.getElementById('adm-ad-layout-cols')?.value, 10) || 2;
  const size = document.getElementById('adm-ad-layout-size')?.value || 'md';
  const layouts = getStoredAdLayouts();
  layouts[pos] = { cols, size };
  localStorage.setItem('msa_ads_layout', JSON.stringify(layouts));
  renderPublicAds();
  showToast('Reklam yerleşim ve boyut ayarı kaydedildi.');
}

function addAdBanner(event) {
  event.preventDefault();
  const pos = document.getElementById('adm-ad-pos')?.value || 'top';
  const title = (document.getElementById('adm-ad-title')?.value || '').trim();
  const imgUrl = (document.getElementById('adm-ad-img')?.value || '').trim();
  const linkUrl = (document.getElementById('adm-ad-link')?.value || '').trim();

  if (!title || !imgUrl) return;
  const list = getStoredAds();
  list.push({
    id: `ad_${Date.now()}`,
    pos,
    title,
    imgUrl,
    linkUrl
  });
  saveStoredAds(list);
  event.target.reset();
  showToast('Reklam alanı eklendi.');
  loadAdminAds();
  renderPublicAds();
}

function deleteAdBanner(id) {
  const next = getStoredAds().filter(a => a.id !== id);
  saveStoredAds(next);
  showToast('Reklam silindi.');
  loadAdminAds();
  renderPublicAds();
}

function loadAdminAds() {
  loadAdLayoutControls();
  const list = getStoredAds();
  const badge = document.getElementById('admin-ads-count-badge');
  if (badge) badge.textContent = `${list.length} Reklam`;

  const box = document.getElementById('admin-ads-list');
  if (!box) return;

  const posNames = { top: 'Üst Bant', middle: 'Orta Bant', bottom: 'Alt Bant' };
  box.innerHTML = list.length
    ? list.map(a => `
        <div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-purple-200">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="${escapeHtml(a.imgUrl)}" alt="" class="w-12 h-8 object-cover rounded border border-slate-200" />
            <div class="truncate">
              <span class="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-bold text-[10px]">${posNames[a.pos] || a.pos}</span>
              <strong class="ml-1.5 text-slate-900">${escapeHtml(a.title)}</strong>
            </div>
          </div>
          <button type="button" onclick="deleteAdBanner('${escapeJs(a.id)}')" class="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold shrink-0">Sil</button>
        </div>
      `).join('')
    : '<div class="text-slate-500">Henüz reklam eklenmemiş.</div>';
}

function renderPublicAds() {
  const list = getStoredAds();
  const layouts = getStoredAdLayouts();

  ['top', 'middle', 'bottom'].forEach(pos => {
    const slot = document.getElementById(`ad-slot-${pos}`);
    if (!slot) return;

    const items = list.filter(a => a.pos === pos);
    if (!items.length) {
      slot.classList.add('hidden');
      slot.innerHTML = '';
      return;
    }

    const cfg = layouts[pos] || { cols: 2, size: 'md' };
    const colClass = cfg.cols === 1
      ? 'grid-cols-1'
      : cfg.cols === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : cfg.cols === 4
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          : 'grid-cols-1 sm:grid-cols-2';

    const heightClass = cfg.size === 'sm'
      ? 'max-h-24'
      : cfg.size === 'lg'
        ? 'max-h-52'
        : 'max-h-36';

    slot.className = `grid ${colClass} gap-3 no-print`;
    slot.innerHTML = items.map(ad => {
      const inner = `<img src="${escapeHtml(ad.imgUrl)}" alt="${escapeHtml(ad.title)}" class="w-full ${heightClass} object-cover rounded-xl border border-slate-200 shadow-sm" />`;
      return ad.linkUrl
        ? `<a href="${escapeHtml(ad.linkUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(ad.title)}" class="block hover:opacity-95 transition">${inner}</a>`
        : `<div title="${escapeHtml(ad.title)}">${inner}</div>`;
    }).join('');
    slot.classList.remove('hidden');
  });
               }
