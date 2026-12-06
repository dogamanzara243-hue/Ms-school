// =========================================================
// 5. YÖNETİCİ ÇEKİRDEK İŞLEMLERİ, KATEGORİ, TOPLU SİCİL VE EĞİTİM YÖNETİMİ
// =========================================================

let allowedStudentsCache = [];

function openAdminLoginModal() {
  if (adminUnlocked) {
    if (typeof switchTab === 'function') switchTab('admin');
    return;
  }
  document.getElementById('admin-login-modal')?.classList.remove('hidden');
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal')?.classList.add('hidden');
}

async function handleAdminLogin(event) {
  event.preventDefault();
  if (!sb && !initSupabaseClient()) {
    showToast('Supabase bağlantısı kurulmamış.', true);
    return;
  }

  const email = (document.getElementById('adm-login-email')?.value || '').trim();
  const password = document.getElementById('adm-login-pass')?.value || '';

  if (!email || !password) {
    showToast('E-posta ve şifre alanlarını doldurun.', true);
    return;
  }

  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (data?.session) {
      adminUnlocked = true;
      closeAdminLoginModal();
      showToast('Yönetici oturumu açıldı.');
      if (typeof switchTab === 'function') switchTab('admin');
      await refreshAllAdminPanels();
    }
  } catch (err) {
    console.error('Yönetici giriş hatası:', err);
    showToast(err.message || 'Yönetici girişi başarısız.', true);
  }
}

async function checkExistingAdminSession() {
  if (!sb && !initSupabaseClient()) return false;
  try {
    const { data } = await sb.auth.getSession();
    adminUnlocked = Boolean(data?.session);
    return adminUnlocked;
  } catch {
    adminUnlocked = false;
    return false;
  }
}

async function lockAdmin() {
  adminUnlocked = false;
  if (sb) {
    await sb.auth.signOut().catch(() => {});
  }
  showToast('Yönetici paneli kilitlendi.');
  if (typeof switchTab === 'function') switchTab('home');
}

async function refreshAllAdminPanels() {
  await Promise.all([
    populateAdminCategories(),
    populateAdminCourseSelects(),
    loadAllowedStudents(),
    loadAdminFaqs(),
    typeof loadSupportMessages === 'function' ? loadSupportMessages() : Promise.resolve(),
    typeof loadAdminTracking === 'function' ? loadAdminTracking() : Promise.resolve(),
    typeof loadAdminAds === 'function' ? loadAdminAds() : Promise.resolve()
  ]);
}

// ---------------------------------------------------------
// KATEGORİ YÖNETİMİ
// ---------------------------------------------------------
async function populateAdminCategories() {
  if (!sb) return;
  const { data, error } = await sb.from('categories').select('*').order('name', { ascending: true });
  if (error) return;

  categories = data || [];
  const badge = document.getElementById('admin-cat-count-badge');
  if (badge) badge.textContent = `${categories.length} Kategori`;

  const opts = categories.length
    ? categories.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('')
    : '<option value="Genel">Genel</option>';

  document.querySelectorAll('.admin-category-select').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = opts;
    if (prev && Array.from(sel.options).some(o => o.value === prev)) {
      sel.value = prev;
    }
  });

  const listBox = document.getElementById('admin-categories-list');
  if (listBox) {
    listBox.innerHTML = categories.length
      ? categories.map(c => `
          <span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-amber-200 text-xs font-bold text-slate-800">
            ${escapeHtml(c.name)}
            <button type="button" onclick="deleteCategory('${escapeJs(c.id)}', '${escapeJs(c.name)}')" class="text-red-600 hover:text-red-800 font-extrabold" title="Sil">×</button>
          </span>
        `).join('')
      : '<span class="text-xs text-slate-500">Henüz kategori eklenmemiş.</span>';
  }
}

async function addCategory(event) {
  event.preventDefault();
  if (!sb) return;
  const input = document.getElementById('adm-cat-name');
  const name = (input?.value || '').trim();
  if (!name) return;

  const { error } = await sb.from('categories').insert([{ name }]);
  if (error) {
    showToast('Kategori eklenemedi: ' + error.message, true);
    return;
  }
  input.value = '';
  showToast('Kategori eklendi.');
  await populateAdminCategories();
  await loadCategoriesAndCourses();
}

async function deleteCategory(id, name) {
  if (!confirm(`"${name}" kategorisini silmek istiyor musunuz?`)) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) {
    showToast('Kategori silinemedi: ' + error.message, true);
    return;
  }
  showToast('Kategori silindi.');
  await populateAdminCategories();
  await loadCategoriesAndCourses();
}

// ---------------------------------------------------------
// İZİNLİ KULLANICILAR (TEKİL + 100+ TOPLU EKLEME + TXT DIŞA AKTAR)
// ---------------------------------------------------------
async function loadAllowedStudents() {
  if (!sb) return;
  const { data, error } = await sb
    .from('allowed_students')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('İzinli liste okuma hatası:', error.message);
    return;
  }

  allowedStudentsCache = data || [];
  const badge = document.getElementById('allowed-count-badge');
  if (badge) badge.textContent = `${allowedStudentsCache.length} İzinli Kişi`;

  const listBox = document.getElementById('allowed-students-list');
  if (!listBox) return;

  if (!allowedStudentsCache.length) {
    listBox.innerHTML = '<div class="text-xs text-slate-500">Henüz izinli kullanıcı eklenmemiş.</div>';
    return;
  }

  listBox.innerHTML = allowedStudentsCache.map(u => {
    const typeTag = u.user_type === 'corporate' ? 'Kurumsal' : 'Sivil';
    const label = [u.sicil_no, u.rank, u.full_name].filter(Boolean).join(' • ');
    return `
      <span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-semibold text-slate-800">
        <span class="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-600">${typeTag}</span>
        <span>${escapeHtml(label)}</span>
        <button type="button" onclick="removeAllowedStudent('${escapeJs(u.id)}', '${escapeJs(u.sicil_no)}')" class="text-red-600 hover:text-red-800 font-extrabold ml-1" title="Listeden Çıkar">×</button>
      </span>
    `;
  }).join('');
}

async function addAllowedStudent(event) {
  event.preventDefault();
  if (!sb) return;

  const sicilNo = normalizeSicil(document.getElementById('adm-allow-sicil')?.value || '');
  const rank = (document.getElementById('adm-allow-rank')?.value || '').trim();
  const fullName = (document.getElementById('adm-allow-name')?.value || '').trim() || 'Katılımcı';
  const typeSelect = document.getElementById('adm-allow-type')?.value || 'auto';

  if (!sicilNo) {
    showToast('Lütfen T.C. Kimlik No veya Sicil No girin.', true);
    return;
  }

  const userType = typeSelect === 'auto'
    ? (/^\d{11}$/.test(sicilNo) ? 'civil' : 'corporate')
    : typeSelect;

  const { error } = await sb
    .from('allowed_students')
    .upsert([{
      sicil_no: sicilNo,
      full_name: fullName,
      rank: rank || null,
      user_type: userType
    }], { onConflict: 'sicil_no' });

  if (error) {
    showToast('Kayıt eklenemedi: ' + error.message, true);
    return;
  }

  event.target.reset();
  showToast(`${sicilNo} izinli listeye kaydedildi.`);
  await loadAllowedStudents();
}

async function addBulkAllowedStudents(event) {
  event.preventDefault();
  if (!sb) return;

  const rawText = document.getElementById('adm-bulk-sicil')?.value || '';
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) {
    showToast('Toplu ekleme için en az bir satır girin.', true);
    return;
  }

  const mapBySicil = new Map();
  lines.forEach(line => {
    const parts = line.split(/\s*[-;|,]\s*/).map(p => p.trim()).filter(Boolean);
    const sicilNo = normalizeSicil(parts[0] || '');
    if (!sicilNo) return;

    const fullName = parts[1] || 'Katılımcı';
    const rank = parts[2] || null;
    const userType = /^\d{11}$/.test(sicilNo) ? 'civil' : 'corporate';

    mapBySicil.set(sicilNo, {
      sicil_no: sicilNo,
      full_name: fullName,
      rank,
      user_type: userType
    });
  });

  const records = Array.from(mapBySicil.values());
  if (!records.length) {
    showToast('Geçerli bir T.C. veya Sicil satırı bulunamadı.', true);
    return;
  }

  try {
    const chunkSize = 100;
    for (let i = 0; i < records.length; i += chunkSize) {
      const chunk = records.slice(i, i + chunkSize);
      const { error } = await sb
        .from('allowed_students')
        .upsert(chunk, { onConflict: 'sicil_no' });
      if (error) throw error;
    }

    document.getElementById('adm-bulk-sicil').value = '';
    showToast(`${records.length} kişi toplu olarak izin listesine eklendi.`);
    await loadAllowedStudents();
  } catch (err) {
    console.error('Toplu sicil ekleme hatası:', err);
    showToast('Toplu ekleme sırasında hata: ' + (err.message || ''), true);
  }
}

async function removeAllowedStudent(id, sicilNo) {
  if (!confirm(`${sicilNo} kaydını izinli listeden çıkarmak istiyor musunuz?`)) return;
  const { error } = await sb.from('allowed_students').delete().eq('id', id);
  if (error) {
    showToast('Kayıt silinemedi: ' + error.message, true);
    return;
  }
  showToast(`${sicilNo} izinli listeden çıkarıldı.`);
  await loadAllowedStudents();
}

function exportAllowedStudentsTxt() {
  if (!allowedStudentsCache.length) {
    showToast('Dışa aktarılacak izinli kullanıcı bulunmuyor.', true);
    return;
  }
  const content = allowedStudentsCache
    .map(u => [u.sicil_no, u.full_name, u.rank].filter(Boolean).join(' - '))
    .join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ms-school-izinli-liste-${todayISO()}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------
// EĞİTİM, DERS, SINAV SORUSU VE SSS YÖNETİMİ
// ---------------------------------------------------------
async function populateAdminCourseSelects() {
  if (!sb) return;
  const { data } = await sb.from('courses').select('id, title').order('created_at', { ascending: false });
  const list = data || [];
  const opts = list.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('');

  document.querySelectorAll('.admin-course-select').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = opts;
    if (prev && Array.from(sel.options).some(o => o.value === prev)) {
      sel.value = prev;
    }
  });

  const reportFilter = document.getElementById('adm-track-course-filter');
  if (reportFilter) {
    const prev = reportFilter.value;
    reportFilter.innerHTML = `<option value="ALL">Tüm Eğitimler</option>${opts}`;
    if (prev && Array.from(reportFilter.options).some(o => o.value === prev)) {
      reportFilter.value = prev;
    }
  }

  refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
}

async function refreshQuizCountForSelectedCourse() {
  if (!sb) return;
  const courseId = document.getElementById('adm-quiz-course')?.value;
  const badge = document.getElementById('adm-quiz-count-badge');
  if (!courseId || !badge) return;
  const { count } = await sb
    .from('quiz_questions')
    .select('*', { count: 'exact', head: true })
    .eq('course_id', courseId);
  badge.textContent = `Seçili Kursta: ${count || 0} Soru`;
}

async function loadAdminCourseItems() {
  if (!sb) return;

  const { data: allCourses } = await sb
    .from('courses')
    .select('*')
    .order('created_at', { ascending: false });

  const coursesList = allCourses || [];
  window.__adminCoursesCache = coursesList;

  const coursesBox = document.getElementById('adm-courses-manage-list');
  if (coursesBox) {
    coursesBox.innerHTML = coursesList.length
      ? coursesList.map(c => {
          const aud = typeof getAudienceMeta === 'function' ? getAudienceMeta(c.audience_type) : { label: c.audience_type || 'Herkese Açık' };
          return `
            <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div class="flex items-center gap-3">
                ${c.cover_image_url ? `<img src="${escapeHtml(c.cover_image_url)}" alt="" class="w-12 h-10 rounded-lg object-cover border border-slate-200" />` : ''}
                <div>
                  <div class="font-bold text-slate-900">${escapeHtml(c.title)}</div>
                  <div class="text-xs text-slate-500">${escapeHtml(c.category || 'Genel')} • ${escapeHtml(aud.label)} • ${escapeHtml(c.certificate_type || 'Katılım Belgesi')}</div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" onclick="openEditCourseModal('${escapeJs(c.id)}')"
                  class="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shrink-0">
                  Düzenle
                </button>
                <button type="button" onclick="deleteCourse('${escapeJs(c.id)}', '${escapeJs(c.title)}')"
                  class="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0">
                  Sil
                </button>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="text-xs text-slate-500">Kayıtlı eğitim bulunmuyor.</div>';
  }

  const manageSelect = document.getElementById('adm-manage-course');
  const selectedId = manageSelect?.value || coursesList[0]?.id;
  const lessonsBox = document.getElementById('adm-lessons-manage-list');
  const questionsBox = document.getElementById('adm-questions-manage-list');

  if (!selectedId) {
    if (lessonsBox) lessonsBox.innerHTML = '<div class="text-xs text-slate-500">Önce bir eğitim ekleyin.</div>';
    if (questionsBox) questionsBox.innerHTML = '<div class="text-xs text-slate-500">Önce bir eğitim ekleyin.</div>';
    return;
  }

  const [{ data: lessonsData }, { data: questionsData }] = await Promise.all([
    sb.from('lessons').select('id, title, order_no, video_url').eq('course_id', selectedId).order('order_no', { ascending: true }),
    sb.from('quiz_questions').select('id, question, correct_option').eq('course_id', selectedId)
  ]);

  if (lessonsBox) {
    lessonsBox.innerHTML = lessonsData?.length
      ? lessonsData.map(ls => `
          <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${ls.order_no}. ${escapeHtml(ls.title)}</div>
              <div class="text-[11px] text-slate-500 truncate">
                ${ls.video_url ? 'Video: ' + escapeHtml(ls.video_url) : 'Sadece metin dersi'}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${ls.video_url ? `<button type="button" onclick="clearLessonVideo('${escapeJs(ls.id)}')" class="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold">Videoyu Sil</button>` : ''}
              <button type="button" onclick="deleteLesson('${escapeJs(ls.id)}', '${escapeJs(ls.title)}')" class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">Sil</button>
            </div>
          </div>
        `).join('')
      : '<div class="text-xs text-slate-500">Bu eğitime ait ders bulunmuyor.</div>';
  }

  if (questionsBox) {
    questionsBox.innerHTML = questionsData?.length
      ? questionsData.map((q, idx) => `
          <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${idx + 1}. ${escapeHtml(q.question)}</div>
              <div class="text-[11px] text-emerald-700 font-semibold">Doğru Şık: ${escapeHtml(q.correct_option)}</div>
            </div>
            <button type="button" onclick="deleteQuizQuestion('${escapeJs(q.id)}')" class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0">Sil</button>
          </div>
        `).join('')
      : '<div class="text-xs text-slate-500">Bu eğitime ait sınav sorusu bulunmuyor.</div>';
  }
}

async function createCourse(event) {
  event.preventDefault();
  if (!sb) return;

  const payload = {
    title: (document.getElementById('adm-course-title')?.value || '').trim(),
    category: document.getElementById('adm-course-category')?.value || 'Genel',
    audience_type: document.getElementById('adm-course-audience')?.value || 'all',
    cover_image_url: (document.getElementById('adm-course-cover')?.value || '').trim() || null,
    certificate_type: document.getElementById('adm-course-doctype')?.value || 'Katılım Belgesi',
    daily_limit: parseInt(document.getElementById('adm-course-limit')?.value, 10) || 2,
    passing_score: parseInt(document.getElementById('adm-course-pass')?.value, 10) || 70,
    max_attempts: parseInt(document.getElementById('adm-course-attempts')?.value, 10) || 3,
    validity_days: parseInt(document.getElementById('adm-course-validity')?.value, 10) || 365,
    cert_header: (document.getElementById('adm-course-orgtop')?.value || '').trim() || 'Ms-school',
    cert_subheader: (document.getElementById('adm-course-orgsub')?.value || '').trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_main_title: (document.getElementById('adm-course-certheading')?.value || '').trim() || null,
    cert_signer_name: (document.getElementById('adm-course-signer')?.value || '').trim() || 'Ms-school Eğitim Kurulu',
    cert_signer_title: (document.getElementById('adm-course-auth')?.value || '').trim() || 'Eğitim Koordinatörlüğü',
    cert_body_template: (document.getElementById('adm-course-certbody')?.value || '').trim() || null,
    description: (document.getElementById('adm-course-desc')?.value || '').trim()
  };

  const { error } = await sb.from('courses').insert([payload]);
  if (error) {
    showToast('Eğitim kaydedilemedi: ' + error.message, true);
    return;
  }

  event.target.reset();
  showToast('Yeni eğitim oluşturuldu.');
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

function openEditCourseModal(courseId) {
  const c = (window.__adminCoursesCache || []).find(item => String(item.id) === String(courseId));
  if (!c) return;

  document.getElementById('edit-c-id').value = c.id;
  document.getElementById('edit-c-title').value = c.title || '';
  document.getElementById('edit-c-category').value = c.category || 'Genel';
  if (document.getElementById('edit-c-audience')) {
    document.getElementById('edit-c-audience').value = c.audience_type || 'all';
  }
  document.getElementById('edit-c-cover').value = c.cover_image_url || '';
  document.getElementById('edit-c-doctype').value = c.certificate_type || 'Katılım Belgesi';
  document.getElementById('edit-c-limit').value = c.daily_limit || 2;
  document.getElementById('edit-c-pass').value = c.passing_score || 70;
  document.getElementById('edit-c-attempts').value = c.max_attempts || 3;
  document.getElementById('edit-c-validity').value = c.validity_days || 365;
  document.getElementById('edit-c-orgtop').value = c.cert_header || 'Ms-school';
  document.getElementById('edit-c-orgsub').value = c.cert_subheader || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  document.getElementById('edit-c-certheading').value = c.cert_main_title || '';
  document.getElementById('edit-c-signer').value = c.cert_signer_name || 'Ms-school Eğitim Kurulu';
  document.getElementById('edit-c-auth').value = c.cert_signer_title || 'Eğitim Koordinatörlüğü';
  document.getElementById('edit-c-certbody').value = c.cert_body_template || '';
  document.getElementById('edit-c-desc').value = c.description || '';

  document.getElementById('edit-course-modal')?.classList.remove('hidden');
}

function closeEditCourseModal() {
  document.getElementById('edit-course-modal')?.classList.add('hidden');
}

async function saveEditedCourse(event) {
  event.preventDefault();
  if (!sb) return;

  const id = document.getElementById('edit-c-id').value;
  const payload = {
    title: (document.getElementById('edit-c-title')?.value || '').trim(),
    category: document.getElementById('edit-c-category')?.value || 'Genel',
    audience_type: document.getElementById('edit-c-audience')?.value || 'all',
    cover_image_url: (document.getElementById('edit-c-cover')?.value || '').trim() || null,
    certificate_type: document.getElementById('edit-c-doctype')?.value || 'Katılım Belgesi',
    daily_limit: parseInt(document.getElementById('edit-c-limit')?.value, 10) || 2,
    passing_score: parseInt(document.getElementById('edit-c-pass')?.value, 10) || 70,
    max_attempts: parseInt(document.getElementById('edit-c-attempts')?.value, 10) || 3,
    validity_days: parseInt(document.getElementById('edit-c-validity')?.value, 10) || 365,
    cert_header: (document.getElementById('edit-c-orgtop')?.value || '').trim() || 'Ms-school',
    cert_subheader: (document.getElementById('edit-c-orgsub')?.value || '').trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_main_title: (document.getElementById('edit-c-certheading')?.value || '').trim() || null,
    cert_signer_name: (document.getElementById('edit-c-signer')?.value || '').trim() || 'Ms-school Eğitim Kurulu',
    cert_signer_title: (document.getElementById('edit-c-auth')?.value || '').trim() || 'Eğitim Koordinatörlüğü',
    cert_body_template: (document.getElementById('edit-c-certbody')?.value || '').trim() || null,
    description: (document.getElementById('edit-c-desc')?.value || '').trim()
  };

  const { error } = await sb.from('courses').update(payload).eq('id', id);
  if (error) {
    showToast('Güncellenemedi: ' + error.message, true);
    return;
  }

  closeEditCourseModal();
  showToast('Eğitim ve belge ayarları güncellendi.');
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

async function deleteCourse(courseId, title) {
  if (!confirm(`"${title}" eğitimini silmek istediğinize emin misiniz?`)) return;
  const { error } = await sb.from('courses').delete().eq('id', courseId);
  if (error) {
    showToast('Eğitim silinemedi: ' + error.message, true);
    return;
  }
  showToast('Eğitim silindi.');
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

async function createLesson(event) {
  event.preventDefault();
  if (!sb) return;

  const courseId = document.getElementById('adm-lesson-course')?.value;
  const orderNo = parseInt(document.getElementById('adm-lesson-order')?.value, 10) || 1;
  const payload = {
    course_id: courseId,
    title: (document.getElementById('adm-lesson-title')?.value || '').trim(),
    order_no: orderNo,
    video_url: (document.getElementById('adm-lesson-video')?.value || '').trim() || null,
    content: (document.getElementById('adm-lesson-text')?.value || '').trim()
  };

  const { error } = await sb.from('lessons').insert([payload]);
  if (error) {
    showToast('Ders eklenemedi: ' + error.message, true);
    return;
  }

  event.target.reset();
  document.getElementById('adm-lesson-course').value = courseId;
  document.getElementById('adm-lesson-order').value = orderNo + 1;
  showToast('Ders eklendi.');
  await loadAdminCourseItems();
}

async function clearLessonVideo(lessonId) {
  if (!confirm('Bu dersin video bağlantısını kaldırmak istiyor musunuz?')) return;
  const { error } = await sb.from('lessons').update({ video_url: null }).eq('id', lessonId);
  if (error) {
    showToast('Video kaldırılamadı: ' + error.message, true);
    return;
  }
  showToast('Video bağlantısı kaldırıldı.');
  await loadAdminCourseItems();
}

async function deleteLesson(lessonId, title) {
  if (!confirm(`"${title}" dersini silmek istiyor musunuz?`)) return;
  const { error } = await sb.from('lessons').delete().eq('id', lessonId);
  if (error) {
    showToast('Ders silinemedi: ' + error.message, true);
    return;
  }
  showToast('Ders silindi.');
  await loadAdminCourseItems();
}

async function createQuizQuestion(event) {
  event.preventDefault();
  if (!sb) return;

  const courseId = document.getElementById('adm-quiz-course')?.value;
  const correctOption = document.getElementById('adm-quiz-correct')?.value || 'A';

  const payload = {
    course_id: courseId,
    question: (document.getElementById('adm-quiz-q')?.value || '').trim(),
    option_a: (document.getElementById('adm-opt-a')?.value || '').trim(),
    option_b: (document.getElementById('adm-opt-b')?.value || '').trim(),
    option_c: (document.getElementById('adm-opt-c')?.value || '').trim(),
    option_d: (document.getElementById('adm-opt-d')?.value || '').trim(),
    correct_option: correctOption
  };

  const { error } = await sb.from('quiz_questions').insert([payload]);
  if (error) {
    showToast('Soru eklenemedi: ' + error.message, true);
    return;
  }

  document.getElementById('adm-quiz-q').value = '';
  document.getElementById('adm-opt-a').value = '';
  document.getElementById('adm-opt-b').value = '';
  document.getElementById('adm-opt-c').value = '';
  document.getElementById('adm-opt-d').value = '';

  showToast('Sınav sorusu kaydedildi.');
  await refreshQuizCountForSelectedCourse();
  await loadAdminCourseItems();
}

async function deleteQuizQuestion(questionId) {
  if (!confirm('Bu sınav sorusunu silmek istiyor musunuz?')) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', questionId);
  if (error) {
    showToast('Soru silinemedi: ' + error.message, true);
    return;
  }
  showToast('Soru silindi.');
  await refreshQuizCountForSelectedCourse();
  await loadAdminCourseItems();
}

// ---------------------------------------------------------
// SIKÇA SORULAN SORULAR (SSS) YÖNETİMİ
// ---------------------------------------------------------
async function loadPublicFaqs() {
  if (!sb && !initSupabaseClient()) return;
  const { data, error } = await sb.from('faqs').select('*').order('created_at', { ascending: true });
  if (error) return;
  faqs = data || [];

  const pubBox = document.getElementById('public-faq-list');
  if (pubBox) {
    pubBox.innerHTML = faqs.length
      ? faqs.map(item => `
          <details class="group rounded-xl border border-slate-200 bg-slate-50 p-4">
            <summary class="cursor-pointer font-bold text-slate-900 select-none">${escapeHtml(item.question)}</summary>
            <p class="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">${escapeHtml(item.answer)}</p>
          </details>
        `).join('')
      : '<div class="text-xs text-slate-500">Henüz SSS kaydı eklenmemiş.</div>';
  }
}

async function loadAdminFaqs() {
  await loadPublicFaqs();
  const admBox = document.getElementById('admin-faq-list');
  if (!admBox) return;

  admBox.innerHTML = faqs.length
    ? faqs.map(item => `
        <div class="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div>
            <div class="font-bold text-slate-900">${escapeHtml(item.question)}</div>
            <div class="text-slate-600 mt-1">${escapeHtml(item.answer)}</div>
          </div>
          <button type="button" onclick="deleteFaqItem('${escapeJs(item.id)}')" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shrink-0">Sil</button>
        </div>
      `).join('')
    : '<div class="text-xs text-slate-500">Kayıtlı SSS bulunmuyor.</div>';
}

async function createFaqItem(event) {
  event.preventDefault();
  if (!sb) return;
  const question = (document.getElementById('adm-faq-q')?.value || '').trim();
  const answer = (document.getElementById('adm-faq-a')?.value || '').trim();
  if (!question || !answer) return;

  const { error } = await sb.from('faqs').insert([{ question, answer }]);
  if (error) {
    showToast('SSS eklenemedi: ' + error.message, true);
    return;
  }
  event.target.reset();
  showToast('SSS kaydı eklendi.');
  await loadAdminFaqs();
}

async function deleteFaqItem(id) {
  if (!confirm('Bu SSS kaydını silmek istiyor musunuz?')) return;
  const { error } = await sb.from('faqs').delete().eq('id', id);
  if (error) {
    showToast('SSS silinemedi: ' + error.message, true);
    return;
  }
  showToast('SSS kaydı silindi.');
  await loadAdminFaqs();
                                    }
