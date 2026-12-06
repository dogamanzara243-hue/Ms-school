// =========================================================
// 5. YÖNETİCİ PANELİ ÇEKİRDEK İŞLEMLERİ (EĞİTİM, DERS, SINAV, İZİN)
// =========================================================

let adminCoursesCache = [];
let adminSelectedCourseId = '';

function openAdminAccess() {
  if (adminUnlocked) {
    navigateView('admin');
    return;
  }
  document.getElementById('admin-auth-modal')?.classList.remove('hidden');
}

function closeAdminAuthModal() {
  document.getElementById('admin-auth-modal')?.classList.add('hidden');
}

async function submitAdminLogin(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const email = (document.getElementById('admin-email')?.value || '').trim();
  const password = document.getElementById('admin-password')?.value || '';

  if (!email || !password) {
    return showToast('E-posta ve şifre zorunludur.', true);
  }
  if (!sb?.auth?.signInWithPassword) {
    return showToast('Supabase bağlantısı kurulmamış.', true);
  }

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    return showToast('Yönetici girişi başarısız: ' + (error?.message || 'Geçersiz bilgiler'), true);
  }

  adminUnlocked = true;
  closeAdminAuthModal();
  showToast('Yönetici oturumu açıldı.');
  navigateView('admin');
}

async function logoutAdmin() {
  if (sb?.auth?.signOut) {
    await sb.auth.signOut().catch(() => null);
  }
  adminUnlocked = false;
  showToast('Yönetici oturumu kapatıldı.');
  navigateView('home');
}

function populateAdminCategories() {
  const select = document.getElementById('course-category-select');
  if (!select) return;

  const set = new Set(['Genel']);
  (categories || []).forEach(c => { if (c.name) set.add(c.name); });
  (courses || []).forEach(c => { if (c.category) set.add(c.category); });

  const currentVal = select.value;
  select.innerHTML = Array.from(set)
    .map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join('');

  if (currentVal && Array.from(set).includes(currentVal)) {
    select.value = currentVal;
  }
}

async function createCategory(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı yok.', true);

  const input = document.getElementById('new-category-name');
  const name = (input?.value || '').trim();
  if (!name) return showToast('Kategori adı girin.', true);

  const { error } = await sb.from('categories').insert({ name });
  if (error) return showToast('Kategori eklenemedi: ' + error.message, true);

  if (input) input.value = '';
  showToast('Kategori eklendi.');
  await loadCategoriesAndCourses();
  populateAdminCategories();
}

function populateAdminCourseSelects() {
  const list = courses || [];
  adminCoursesCache = list;

  const selectors = [
    'admin-edit-course-select',
    'lesson-course-select',
    'quiz-course-select',
    'report-course-select'
  ];

  selectors.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = `<option value="">-- Eğitim Seçin --</option>` + list.map(c =>
      `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)} (${escapeHtml(String(c.audience_type || 'all').toUpperCase())})</option>`
    ).join('');
    if (prev && list.some(c => String(c.id) === String(prev))) {
      el.value = prev;
    }
  });

  const editSelect = document.getElementById('admin-edit-course-select');
  if (editSelect && editSelect.value) {
    loadCourseIntoForm(editSelect.value);
  }
}

function resetCourseForm() {
  adminSelectedCourseId = '';
  const editSel = document.getElementById('admin-edit-course-select');
  if (editSel) editSel.value = '';

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };

  setVal('course-title', '');
  setVal('course-description', '');
  setVal('course-cover-url', '');
  setVal('course-audience', 'all');
  setVal('course-doctype', 'Eğitim Sertifikası');
  setVal('course-daily-limit', '2');
  setVal('course-pass-score', '70');
  setVal('course-max-attempts', '3');
  setVal('course-validity', '3 Yıl');
  setVal('course-org-top', 'Ms-Academia');
  setVal('course-org-sub', 'EĞİTİM VE BELGELENDİRME MERKEZİ');
  setVal('course-cert-heading', '');
  setVal('course-signer-name', 'Ms-Academia Yönetimi');
  setVal('course-authority-title', 'Eğitim Koordinatörlüğü');
  setVal('course-cert-body', '');

  populateAdminCategories();
}

function loadCourseIntoForm(courseId) {
  const c = (courses || []).find(item => String(item.id) === String(courseId));
  if (!c) {
    resetCourseForm();
    return;
  }

  adminSelectedCourseId = c.id;
  populateAdminCategories();

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };

  setVal('course-title', c.title || '');
  setVal('course-category-select', c.category || 'Genel');
  setVal('course-description', c.description || '');
  setVal('course-cover-url', c.cover_image_url || '');
  setVal('course-audience', c.audience_type || 'all');
  setVal('course-doctype', c.doc_type || 'Eğitim Sertifikası');
  setVal('course-daily-limit', String(c.daily_lesson_limit ?? 2));
  setVal('course-pass-score', String(c.pass_score ?? 70));
  setVal('course-max-attempts', String(c.max_quiz_attempts ?? 3));
  setVal('course-validity', c.validity_period || '3 Yıl');
  setVal('course-org-top', c.org_top_title || 'Ms-Academia');
  setVal('course-org-sub', c.org_sub_title || 'EĞİTİM VE BELGELENDİRME MERKEZİ');
  setVal('course-cert-heading', c.cert_heading || '');
  setVal('course-signer-name', c.signer_name || 'Ms-Academia Yönetimi');
  setVal('course-authority-title', c.authority_title || 'Eğitim Koordinatörlüğü');
  setVal('course-cert-body', c.cert_body_template || '');
}

async function saveCourse(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const title = (document.getElementById('course-title')?.value || '').trim();
  const category = (document.getElementById('course-category-select')?.value || 'Genel').trim();
  const description = (document.getElementById('course-description')?.value || '').trim();
  const coverImageUrl = (document.getElementById('course-cover-url')?.value || '').trim() || null;
  const audienceType = (document.getElementById('course-audience')?.value || 'all').trim();
  const docType = (document.getElementById('course-doctype')?.value || 'Eğitim Sertifikası').trim();
  const dailyLessonLimit = Math.max(1, Number(document.getElementById('course-daily-limit')?.value || 2));
  const passScore = Math.min(100, Math.max(1, Number(document.getElementById('course-pass-score')?.value || 70)));
  const maxQuizAttempts = Math.max(1, Number(document.getElementById('course-max-attempts')?.value || 3));
  const validityPeriod = (document.getElementById('course-validity')?.value || '3 Yıl').trim();
  const orgTopTitle = (document.getElementById('course-org-top')?.value || 'Ms-Academia').trim();
  const orgSubTitle = (document.getElementById('course-org-sub')?.value || 'EĞİTİM VE BELGELENDİRME MERKEZİ').trim();
  const certHeading = (document.getElementById('course-cert-heading')?.value || '').trim() || null;
  const signerName = (document.getElementById('course-signer-name')?.value || 'Ms-Academia Yönetimi').trim();
  const authorityTitle = (document.getElementById('course-authority-title')?.value || 'Eğitim Koordinatörlüğü').trim();
  const certBodyTemplate = (document.getElementById('course-cert-body')?.value || '').trim() || null;

  if (!title) {
    return showToast('Eğitim başlığı zorunludur.', true);
  }

  const payload = {
    title,
    category,
    description,
    cover_image_url: coverImageUrl,
    audience_type: audienceType,
    doc_type: docType,
    daily_lesson_limit: dailyLessonLimit,
    pass_score: passScore,
    max_quiz_attempts: maxQuizAttempts,
    validity_period: validityPeriod,
    org_top_title: orgTopTitle,
    org_sub_title: orgSubTitle,
    cert_heading: certHeading,
    signer_name: signerName,
    authority_title: authorityTitle,
    cert_body_template: certBodyTemplate
  };

  const selectedId = adminSelectedCourseId || document.getElementById('admin-edit-course-select')?.value || '';
  let res;
  if (selectedId) {
    res = await sb.from('courses').update(payload).eq('id', selectedId).select().maybeSingle();
  } else {
    res = await sb.from('courses').insert(payload).select().maybeSingle();
  }

  if (res.error) {
    return showToast('Eğitim kaydedilemedi: ' + res.error.message, true);
  }

  showToast(selectedId ? 'Eğitim güncellendi.' : 'Yeni eğitim oluşturuldu.');
  await loadCategoriesAndCourses();
  populateAdminCourseSelects();
  if (res.data?.id) {
    adminSelectedCourseId = res.data.id;
    const sel = document.getElementById('admin-edit-course-select');
    if (sel) sel.value = res.data.id;
  }
}

async function deleteSelectedCourse() {
  if (!sb) return showToast('Supabase bağlantısı yok.', true);
  const id = adminSelectedCourseId || document.getElementById('admin-edit-course-select')?.value || '';
  if (!id) return showToast('Silmek için önce bir eğitim seçin.', true);

  const { error } = await sb.from('courses').delete().eq('id', id);
  if (error) return showToast('Eğitim silinemedi: ' + error.message, true);

  showToast('Eğitim silindi.');
  resetCourseForm();
  await loadCategoriesAndCourses();
  populateAdminCourseSelects();
}

async function loadAdminLessons(courseId) {
  const container = document.getElementById('admin-lessons-list');
  if (!container) return;
  if (!sb || !courseId) {
    container.innerHTML = '<div class="text-xs text-slate-500">Dersleri görmek için bir eğitim seçin.</div>';
    return;
  }

  const { data, error } = await sb
    .from('lessons')
    .select('*')
    .eq('course_id', courseId)
    .order('lesson_order', { ascending: true });

  if (error) {
    container.innerHTML = `<div class="text-xs text-red-700">Dersler yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const list = data || [];
  if (!list.length) {
    container.innerHTML = '<div class="text-xs text-slate-500">Bu eğitime henüz ders eklenmemiş.</div>';
    return;
  }

  container.innerHTML = list.map((l, i) => `
    <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
      <div>
        <strong>#${l.lesson_order ?? (i + 1)}</strong> — ${escapeHtml(l.title)}
        ${l.video_url ? '<span class="ml-2 text-blue-800 font-semibold">[Video]</span>' : ''}
      </div>
      <button type="button" onclick="deleteLesson('${escapeJs(l.id)}', '${escapeJs(courseId)}')"
        class="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-900 font-bold">
        Sil
      </button>
    </div>
  `).join('');
}

async function addLesson(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı yok.', true);

  const courseId = document.getElementById('lesson-course-select')?.value || '';
  const title = (document.getElementById('lesson-title-input')?.value || '').trim();
  const lessonOrder = Number(document.getElementById('lesson-order-input')?.value || 1);
  const videoUrl = (document.getElementById('lesson-video-input')?.value || '').trim() || null;
  const content = (document.getElementById('lesson-content-input')?.value || '').trim();

  if (!courseId) return showToast('Önce bir eğitim seçin.', true);
  if (!title || !content) return showToast('Ders başlığı ve içeriği zorunludur.', true);

  const { error } = await sb.from('lessons').insert({
    course_id: courseId,
    title,
    lesson_order: lessonOrder,
    video_url: videoUrl,
    content
  });

  if (error) return showToast('Ders eklenemedi: ' + error.message, true);

  document.getElementById('lesson-title-input').value = '';
  document.getElementById('lesson-video-input').value = '';
  document.getElementById('lesson-content-input').value = '';
  showToast('Ders eklendi.');
  await loadAdminLessons(courseId);
}

async function deleteLesson(lessonId, courseId) {
  if (!sb || !lessonId) return;
  const { error } = await sb.from('lessons').delete().eq('id', lessonId);
  if (error) return showToast('Ders silinemedi: ' + error.message, true);
  showToast('Ders silindi.');
  await loadAdminLessons(courseId);
}

async function loadAdminQuizQuestions(courseId) {
  const container = document.getElementById('admin-quiz-list');
  if (!container) return;
  if (!sb || !courseId) {
    container.innerHTML = '<div class="text-xs text-slate-500">Soruları görmek için bir eğitim seçin.</div>';
    return;
  }

  const { data, error } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: true });

  if (error) {
    container.innerHTML = `<div class="text-xs text-red-700">Sorular yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const list = data || [];
  if (!list.length) {
    container.innerHTML = '<div class="text-xs text-slate-500">Bu eğitime henüz sınav sorusu eklenmemiş.</div>';
    return;
  }

  container.innerHTML = list.map((q, idx) => `
    <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-2 text-xs">
      <div class="space-y-1">
        <div class="font-bold text-slate-900">${idx + 1}. ${escapeHtml(q.question)}</div>
        <div class="text-emerald-800 font-semibold">Doğru Seçenek: ${escapeHtml(q.correct_option)}</div>
      </div>
      <button type="button" onclick="deleteQuizQuestion('${escapeJs(q.id)}', '${escapeJs(courseId)}')"
        class="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-900 font-bold shrink-0">
        Sil
      </button>
    </div>
  `).join('');
}

async function addQuizQuestion(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı yok.', true);

  const courseId = document.getElementById('quiz-course-select')?.value || '';
  const question = (document.getElementById('quiz-question-input')?.value || '').trim();
  const optA = (document.getElementById('quiz-opt-a')?.value || '').trim();
  const optB = (document.getElementById('quiz-opt-b')?.value || '').trim();
  const optC = (document.getElementById('quiz-opt-c')?.value || '').trim();
  const optD = (document.getElementById('quiz-opt-d')?.value || '').trim();
  const correctOption = (document.getElementById('quiz-correct-option')?.value || 'A').trim().toUpperCase();

  if (!courseId) return showToast('Önce bir eğitim seçin.', true);
  if (!question || !optA || !optB) return showToast('Soru ve en az A/B seçenekleri zorunludur.', true);

  const options = { A: optA, B: optB };
  if (optC) options.C = optC;
  if (optD) options.D = optD;

  const { error } = await sb.from('quiz_questions').insert({
    course_id: courseId,
    question,
    options,
    correct_option: correctOption
  });

  if (error) return showToast('Soru eklenemedi: ' + error.message, true);

  ['quiz-question-input', 'quiz-opt-a', 'quiz-opt-b', 'quiz-opt-c', 'quiz-opt-d'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  showToast('Sınav sorusu eklendi.');
  await loadAdminQuizQuestions(courseId);
}

async function deleteQuizQuestion(questionId, courseId) {
  if (!sb || !questionId) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', questionId);
  if (error) return showToast('Soru silinemedi: ' + error.message, true);
  showToast('Soru silindi.');
  await loadAdminQuizQuestions(courseId);
}

async function loadAllowedStudents() {
  const tbody = document.getElementById('allowed-students-tbody');
  if (!tbody) return;
  if (!sb) {
    tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-xs text-slate-500">Supabase bağlantısı yok.</td></tr>';
    return;
  }

  const { data, error } = await sb
    .from('allowed_students')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-4 text-xs text-red-700">${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-xs text-slate-500">İzinli kullanıcı kaydı bulunmuyor.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const t = String(r.login_type || (/^\d{11}$/.test(String(r.sicil_no || '')) ? 'civil' : 'corporate')).toLowerCase();
    return `
      <tr class="border-b border-slate-100 text-xs">
        <td class="p-2.5 font-mono font-bold">${escapeHtml(r.sicil_no)}</td>
        <td class="p-2.5">${escapeHtml(r.full_name || '')}</td>
        <td class="p-2.5">${escapeHtml(r.rank || '')}</td>
        <td class="p-2.5">${t === 'civil' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)'}</td>
        <td class="p-2.5 text-right">
          <button type="button" onclick="deleteAllowedStudent('${escapeJs(r.id || r.sicil_no)}')"
            class="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-900 font-bold">
            Sil
          </button>
        </td>
      </tr>`;
  }).join('');
}

async function addAllowedStudent(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı yok.', true);

  const rawId = (document.getElementById('allow-sicil-input')?.value || '').trim();
  const fullName = (document.getElementById('allow-name-input')?.value || '').trim();
  const rank = (document.getElementById('allow-rank-input')?.value || '').trim();
  const selectedType = (document.getElementById('allow-type-select')?.value || '').trim();

  const isElevenDigits = /^\d{11}$/.test(rawId.replace(/\D/g, '')) && /^\d+$/.test(rawId);
  const sicilNo = isElevenDigits ? rawId.replace(/\D/g, '') : normalizeSicil(rawId);
  const loginType = selectedType || (isElevenDigits ? 'civil' : 'corporate');

  if (!sicilNo) return showToast('T.C. veya Sicil numarası girin.', true);

  const { error } = await sb
    .from('allowed_students')
    .upsert({
      sicil_no: sicilNo,
      full_name: fullName,
      rank,
      login_type: loginType
    }, { onConflict: 'sicil_no' });

  if (error) return showToast('İzinli kullanıcı eklenemedi: ' + error.message, true);

  document.getElementById('allow-sicil-input').value = '';
  document.getElementById('allow-name-input').value = '';
  document.getElementById('allow-rank-input').value = '';
  showToast('İzinli kullanıcı kaydedildi.');
  await loadAllowedStudents();
}

async function deleteAllowedStudent(idOrSicil) {
  if (!sb || !idOrSicil) return;
  const query = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(idOrSicil))
    ? sb.from('allowed_students').delete().eq('id', idOrSicil)
    : sb.from('allowed_students').delete().eq('sicil_no', normalizeSicil(idOrSicil));

  const { error } = await query;
  if (error) return showToast('Kayıt silinemedi: ' + error.message, true);
  showToast('İzinli kullanıcı silindi.');
  await loadAllowedStudents();
}

async function loadFaqs() {
  const box = document.getElementById('faq-list') || document.getElementById('admin-faq-list');
  if (!box || !sb) return;

  const { data, error } = await sb.from('faqs').select('*').order('created_at', { ascending: true });
  if (error) return;

  const items = data || [];
  box.innerHTML = items.length
    ? items.map(f => `
        <div class="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
          <div class="font-bold text-sm text-slate-900">${escapeHtml(f.question)}</div>
          <div class="text-xs text-slate-600">${escapeHtml(f.answer)}</div>
        </div>`).join('')
    : '<div class="text-xs text-slate-500">Henüz SSS kaydı bulunmuyor.</div>';
}

async function addFaq(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı yok.', true);

  const qEl = document.getElementById('faq-question-input');
  const aEl = document.getElementById('faq-answer-input');
  const question = (qEl?.value || '').trim();
  const answer = (aEl?.value || '').trim();

  if (!question || !answer) return showToast('Soru ve cevap alanları zorunludur.', true);

  const { error } = await sb.from('faqs').insert({ question, answer });
  if (error) return showToast('SSS eklenemedi: ' + error.message, true);

  if (qEl) qEl.value = '';
  if (aEl) aEl.value = '';
  showToast('SSS eklendi.');
  await loadFaqs();
}
