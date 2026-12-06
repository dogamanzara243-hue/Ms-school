// =========================================================
// 6. KATILIM TAKİBİ, İMZALI PDF ÇİZELGESİ, BAŞVURULAR VE REKLAMLAR
// =========================================================

function getAdLayoutConfig() {
  try {
    return JSON.parse(localStorage.getItem('msa_ad_layout') || '{}');
  } catch (_) {
    return {};
  }
}

function syncAdLayoutControls() {
  const cfg = getAdLayoutConfig();
  const defaults = {
    top: { cols: '3', size: 'sm' },
    middle: { cols: '2', size: 'md' },
    bottom: { cols: '3', size: 'sm' }
  };
  ['top', 'middle', 'bottom'].forEach(pos => {
    const colsEl = document.getElementById(`adm-ad-cols-${pos}`);
    const sizeEl = document.getElementById(`adm-ad-size-${pos}`);
    if (colsEl) colsEl.value = cfg[pos]?.cols || defaults[pos].cols;
    if (sizeEl) sizeEl.value = cfg[pos]?.size || defaults[pos].size;
  });
}

function saveAdLayoutSettings() {
  const cfg = {
    top: {
      cols: document.getElementById('adm-ad-cols-top')?.value || '3',
      size: document.getElementById('adm-ad-size-top')?.value || 'sm'
    },
    middle: {
      cols: document.getElementById('adm-ad-cols-middle')?.value || '2',
      size: document.getElementById('adm-ad-size-middle')?.value || 'md'
    },
    bottom: {
      cols: document.getElementById('adm-ad-cols-bottom')?.value || '3',
      size: document.getElementById('adm-ad-size-bottom')?.value || 'sm'
    }
  };
  localStorage.setItem('msa_ad_layout', JSON.stringify(cfg));
  loadPublicAds();
  showToast('Reklam yerleşim ve boyut ayarları güncellendi.');
}

async function loadPublicAds() {
  if (!initSupabase()) return;
  const { data } = await sb.from('ads').select('*').eq('is_active', true).order('created_at', { ascending: false });
  const list = data || [];
  const cfg = getAdLayoutConfig();
  const colsMap = {
    '1': 'grid-cols-1',
    '2': 'grid-cols-1 sm:grid-cols-2',
    '3': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
  };
  const sizeMap = {
    sm: 'max-h-28',
    md: 'max-h-40',
    lg: 'max-h-56'
  };

  ['top', 'middle', 'bottom'].forEach(pos => {
    const slot = document.getElementById(`ad-slot-${pos}`);
    if (!slot) return;
    const posAds = list.filter(a => a.position === pos);
    if (!posAds.length) {
      slot.classList.add('hidden');
      slot.innerHTML = '';
      return;
    }
    const gridCls = colsMap[cfg[pos]?.cols || '3'] || colsMap['3'];
    const imgCls = sizeMap[cfg[pos]?.size || 'sm'] || sizeMap.sm;
    slot.classList.remove('hidden');
    slot.innerHTML = `
      <div class="grid ${gridCls} gap-3">
        ${posAds.map(ad => {
          const card = `
            <div class="relative bg-white border border-slate-200 rounded-2xl p-2 shadow-sm flex items-center justify-center h-full">
              <span class="absolute top-2 right-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold">${escapeHtml(ad.title || 'Sponsor / Duyuru')}</span>
              <img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.title || '')}" class="w-full ${imgCls} object-contain rounded-xl" />
            </div>`;
          return ad.target_url
            ? `<a href="${escapeHtml(ad.target_url)}" target="_blank" rel="noopener noreferrer" class="block h-full">${card}</a>`
            : `<div class="h-full">${card}</div>`;
        }).join('')}
      </div>
    `;
  });
}

async function addAdBanner(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const payload = {
    position: document.getElementById('adm-ad-pos').value,
    title: document.getElementById('adm-ad-title').value.trim(),
    image_url: document.getElementById('adm-ad-img').value.trim(),
    target_url: document.getElementById('adm-ad-link').value.trim() || null,
    is_active: true
  };
  const { error } = await sb.from('ads').insert(payload);
  if (error) return showToast('Reklam eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast('Reklam eklendi.');
  await loadAdsAdmin();
  await loadPublicAds();
}

async function deleteAdBanner(id) {
  if (!confirm('Bu reklamı silmek istiyor musunuz?')) return;
  const { error } = await sb.from('ads').delete().eq('id', id);
  if (error) return showToast('Reklam silinemedi: ' + error.message, true);
  showToast('Reklam silindi.');
  await loadAdsAdmin();
  await loadPublicAds();
}

async function loadAdsAdmin() {
  if (!initSupabase()) return;
  const { data } = await sb.from('ads').select('*').order('created_at', { ascending: false });
  const list = data || [];
  const badge = document.getElementById('admin-ads-count-badge');
  if (badge) badge.textContent = `${list.length} Reklam`;
  const posNames = { top: 'Üst Alan', middle: 'Orta Alan', bottom: 'Alt Alan' };
  const box = document.getElementById('admin-ads-list');
  if (!box) return;
  box.innerHTML = list.length
    ? list.map(a => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-purple-200">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="${escapeHtml(a.image_url)}" alt="" class="w-12 h-8 rounded object-cover border border-slate-200 shrink-0" />
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">[${posNames[a.position] || a.position}] ${escapeHtml(a.title)}</div>
              <div class="text-[11px] text-slate-500 truncate">${escapeHtml(a.target_url || 'Bağlantı yok')}</div>
            </div>
          </div>
          <button type="button" onclick="deleteAdBanner('${a.id}')" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shrink-0">
            Sil
          </button>
        </div>
      `).join('')
    : '<div class="text-slate-500">Henüz reklam eklenmemiş.</div>';
}

async function sendContactQuestion(e) {
  e.preventDefault();
  const name = document.getElementById('cnt-name').value.trim();
  const rank = document.getElementById('cnt-rank').value.trim();
  const sicil = normalizeSicil(document.getElementById('cnt-sicil').value) || null;
  const email = document.getElementById('cnt-email').value.trim() || null;
  const phone = document.getElementById('cnt-phone').value.trim() || null;
  const bio = document.getElementById('cnt-bio').value.trim() || null;
  const topic = document.getElementById('cnt-topic').value.trim() || 'Eğitim Katılım Başvurusu';
  const message = document.getElementById('cnt-message').value.trim();

  const combinedBio = [rank ? `Rütbe: ${rank}` : '', bio ? `Birim: ${bio}` : ''].filter(Boolean).join(' • ') || null;

  if (initSupabase()) {
    await sb.from('support_messages').insert({
      full_name: name,
      sicil_no: sicil,
      email,
      phone,
      bio: combinedBio,
      topic,
      message,
      status: 'Bekliyor'
    });
  }

  const text =
    `📩 Ms-Academia Yeni Başvuru / Soru\n` +
    `Sicil No: ${sicil || 'Belirtilmedi'}\n` +
    `Rütbe / Unvan: ${rank || 'Belirtilmedi'}\n` +
    `Ad Soyad: ${name}\n` +
    `Konu: ${topic}\n` +
    (bio ? `Birim: ${bio}\n` : '') +
    (email ? `E-posta: ${email}\n` : '') +
    (phone ? `Telefon: ${phone}\n` : '') +
    `Gerekçe / Mesaj: ${message}`;

  const ok = await notifyTelegram(text);
  e.target.reset();
  prefillContactFormFromStudent();

  if (!ok) {
    return showToast('Başvurunuz / sorunuz yönetim paneline kaydedildi.');
  }
  showToast('Bilgileriniz ve katılım gerekçeniz Telegram ve yönetim paneline iletildi!');
}

function formatWhatsAppUrl(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `https://wa.me/90${digits.slice(1)}`;
  if (digits.startsWith('90')) return `https://wa.me/${digits}`;
  return `https://wa.me/90${digits}`;
}

async function approveApplicantToAllowlist(sicilNo, fullName, bioText, msgId) {
  if (!initSupabase()) return;
  const cleanSicil = normalizeSicil(sicilNo);
  if (!cleanSicil) return showToast('Geçerli bir sicil numarası bulunamadı.', true);

  const rankMatch = String(bioText || '').match(/Rütbe:\s*([^•]+)/i);
  const parsedRank = rankMatch ? rankMatch[1].trim() : null;

  const { error } = await sb.from('allowed_students').upsert({
    sicil_no: cleanSicil,
    full_name: fullName || null,
    rank: parsedRank,
    is_active: true
  }, { onConflict: 'sicil_no' });

  if (error) return showToast('İzin listesine eklenemedi: ' + error.message, true);
  if (msgId) {
    await sb.from('support_messages').update({ status: 'Yanıtlandı' }).eq('id', msgId);
  }
  showToast(`${cleanSicil} sicil numarası izinli listeye eklendi!`);
  await loadAllowedStudents();
  await loadSupportMessages();
}

async function loadSupportMessages() {
  if (!initSupabase()) return;
  const box = document.getElementById('admin-support-list');
  if (!box) return;
  const { data, error } = await sb.from('support_messages').select('*').order('created_at', { ascending: false }).limit(50);
  if (error) {
    box.innerHTML = `<div class="text-red-700">Kayıtlar yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }
  const list = data || [];
  if (!list.length) {
    box.innerHTML = '<div class="text-slate-500">Henüz gelen başvuru veya soru bulunmuyor.</div>';
    return;
  }
  box.innerHTML = list.map(m => {
    const waUrl = formatWhatsAppUrl(m.phone);
    const isDone = m.status === 'Yanıtlandı';
    return `
      <div class="p-3.5 rounded-xl bg-white border ${isDone ? 'border-emerald-200' : 'border-sky-200'} space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-bold text-slate-900">
            ${escapeHtml(m.full_name)} ${m.sicil_no ? `<span class="text-slate-500 font-semibold">(Sicil: ${escapeHtml(m.sicil_no)})</span>` : ''}
            <span class="ml-2 px-2 py-0.5 rounded-full text-[11px] ${isDone ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
              ${escapeHtml(m.status)}
            </span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${m.sicil_no ? `
              <button type="button" onclick="approveApplicantToAllowlist('${escapeJs(m.sicil_no)}', '${escapeJs(m.full_name)}', '${escapeJs(m.bio || '')}', '${m.id}')"
                class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                <i class="fa-solid fa-user-check mr-1"></i>İzin Listesine Ekle
              </button>` : ''}
            ${m.email ? `<a href="mailto:${escapeHtml(m.email)}?subject=${encodeURIComponent('Ms-Academia Yanıt: ' + (m.topic || 'Başvurunuz'))}" class="px-2.5 py-1 rounded-lg bg-blue-900 text-white font-bold hover:bg-blue-800"><i class="fa-solid fa-envelope mr-1"></i>E-posta</a>` : ''}
            ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold hover:bg-teal-800"><i class="fa-brands fa-whatsapp mr-1"></i>WhatsApp</a>` : ''}
            ${!isDone ? `<button type="button" onclick="markSupportAnswered('${m.id}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold">Onaylandı / Yanıtlandı</button>` : ''}
            <button type="button" onclick="deleteSupportMessage('${m.id}')" class="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold" title="Sil"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <div class="text-[11px] text-slate-600 flex flex-wrap gap-3">
          ${m.bio ? `<span><strong>Bilgi:</strong> ${escapeHtml(m.bio)}</span>` : ''}
          <span><strong>E-posta:</strong> ${escapeHtml(m.email || '-')}</span>
          <span><strong>Telefon:</strong> ${escapeHtml(m.phone || '-')}</span>
        </div>
        <div class="text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          <strong>[${escapeHtml(m.topic || 'Genel')}]</strong> ${escapeHtml(m.message)}
        </div>
      </div>
    `;
  }).join('');
}

async function markSupportAnswered(id) {
  const { error } = await sb.from('support_messages').update({ status: 'Yanıtlandı' }).eq('id', id);
  if (error) return showToast('Güncellenemedi: ' + error.message, true);
  showToast('Kayıt yanıtlandı olarak işaretlendi.');
  loadSupportMessages();
}

async function deleteSupportMessage(id) {
  if (!confirm('Bu mesaj kaydını silmek istiyor musunuz?')) return;
  const { error } = await sb.from('support_messages').delete().eq('id', id);
  if (error) return showToast('Silinemedi: ' + error.message, true);
  showToast('Mesaj silindi.');
  loadSupportMessages();
}

async function addAllowedStudent(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const sicilNo = normalizeSicil(document.getElementById('adm-allow-sicil').value);
  const rank = document.getElementById('adm-allow-rank')?.value.trim() || null;
  const fullName = document.getElementById('adm-allow-name').value.trim() || null;
  if (!sicilNo) return showToast('Sicil numarası boş olamaz.', true);
  const { error } = await sb.from('allowed_students').upsert({
    sicil_no: sicilNo,
    rank,
    full_name: fullName,
    is_active: true
  }, { onConflict: 'sicil_no' });
  if (error) return showToast('Eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast('İzinli sicil numarası eklendi!');
  loadAllowedStudents();
}

async function addBulkAllowedStudents(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const raw = document.getElementById('adm-bulk-sicil')?.value || '';
  const rowsMap = new Map();

  raw.split(/\r?\n/).forEach(line => {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) return;
    const parts = clean.split(/\s*[-|;,]\s*|\t+/).map(p => p.trim()).filter(Boolean);
    const sicilNo = normalizeSicil(parts[0]);
    if (!sicilNo) return;
    rowsMap.set(sicilNo, {
      sicil_no: sicilNo,
      full_name: parts[1] || null,
      rank: parts[2] || null,
      is_active: true
    });
  });

  const rows = Array.from(rowsMap.values());
  if (!rows.length) return showToast('Geçerli sicil satırı bulunamadı.', true);

  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const { error } = await sb.from('allowed_students').upsert(chunk, { onConflict: 'sicil_no' });
    if (error) return showToast('Toplu ekleme hatası: ' + error.message, true);
  }

  document.getElementById('adm-bulk-sicil').value = '';
  showToast(`${rows.length} sicil izinli listeye eklendi!`);
  loadAllowedStudents();
}

async function removeAllowedStudent(id, sicilNo) {
  if (!sb) return;
  const { error } = await sb.from('allowed_students').delete().eq('id', id);
  if (error) return showToast('Kaldırılamadı: ' + error.message, true);
  showToast(`${sicilNo} izin listesinden kaldırıldı.`);
  loadAllowedStudents();
}

async function loadAllowedStudents() {
  if (!sb) return;
  const { data } = await sb.from('allowed_students').select('*').eq('is_active', true).order('created_at', { ascending: false });
  const list = data || [];
  const badge = document.getElementById('allowed-count-badge');
  if (badge) badge.textContent = `${list.length} İzinli Kişi`;
  const box = document.getElementById('allowed-students-list');
  if (!box) return;
  box.innerHTML = list.map(a => {
    const label = [a.sicil_no, a.rank, a.full_name].filter(Boolean).join(' — ');
    return `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-blue-200 font-semibold">
        <span>${escapeHtml(label)}</span>
        <button type="button" onclick="removeAllowedStudent('${a.id}', '${escapeJs(a.sicil_no)}')" title="İzni Kaldır"
          class="text-red-600 hover:text-red-800 ml-1 font-bold">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </span>
    `;
  }).join('') || '<span class="text-slate-500">Henüz izinli sicil numarası eklenmemiş.</span>';
}

async function loadAdminTracking() {
  if (!sb) return;
  const box = document.getElementById('admin-tracking-box');
  if (!box) return;

  const [{ data: prog }, { data: certs }, { data: allCourses }, { data: allowedList }] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }).limit(200),
    sb.from('certificates').select('*'),
    sb.from('courses').select('id, title'),
    sb.from('allowed_students').select('sicil_no, rank, full_name')
  ]);

  if (!prog || !prog.length) {
    latestTrackingRows = [];
    box.innerHTML = '<div class="text-slate-500">Henüz katılım kaydı yok.</div>';
    return;
  }

  const courseMap = {};
  (allCourses || []).forEach(c => { courseMap[c.id] = c.title; });

  const allowedMap = {};
  (allowedList || []).forEach(a => {
    allowedMap[normalizeSicil(a.sicil_no)] = a;
  });

  latestTrackingRows = prog.map((p, idx) => {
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
    const statusBadge = cMatch
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Belge Aldı</span>'
      : (p.completed_at
        ? '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">Sınav Aşamasında</span>'
        : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Devam Ediyor</span>');

    return {
      siraNo: idx + 1,
      rank: rankVal || '-',
      fullName: cleanFullName,
      sicilNo: cleanSicil || '-',
      startDateTR,
      courseName,
      doneCount,
      quizScore: (p.quiz_score !== null && p.quiz_score !== undefined) ? p.quiz_score : '-',
      contactInfo,
      bio: p.bio || '',
      statusBadge,
      certNumber: cMatch ? cMatch.cert_number : '-'
    };
  });

  const rowsHtml = latestTrackingRows.map(r => `
    <tr class="border-b border-slate-100">
      <td class="py-2 pr-3 font-bold text-slate-700">${r.siraNo}</td>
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
      <td class="py-2 pr-3">${r.statusBadge}</td>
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

function exportTrackingPdf() {
  if (!latestTrackingRows.length) {
    return showToast('PDF çizelgesi oluşturmak için önce katılımcı kaydı bulunmalıdır.', true);
  }

  const printWin = window.open('', '_blank', 'width=1100,height=780');
  if (!printWin) {
    return showToast('Açılır pencere engellendi. Lütfen tarayıcıda popup izni verin.', true);
  }

  const todayTR = formatDateTR(todayISO());
  const tableBody = latestTrackingRows.map(r => `
    <tr>
      <td class="center">${r.siraNo}</td>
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
      <title>Ms-Academia Eğitim Katılım ve İmza Çizelgesi</title>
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
          <p>Eğitime kayıtlı / giriş yapmış katılımcıların başlama ve imza kayıt formu</p>
        </div>
        <div class="meta">
          <div><strong>Düzenlenme Tarihi:</strong> ${todayTR}</div>
          <div><strong>Toplam Kayıt:</strong> ${latestTrackingRows.length} Kişi</div>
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
