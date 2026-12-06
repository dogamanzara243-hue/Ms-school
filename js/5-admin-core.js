// =========================================================
// 5. YÖNETİCİ GİRİŞİ, KATEGORİ, EĞİTİM, DERS VE SORU YÖNETİMİ
// =========================================================

function openAdminAccess() {
  if (adminUnlocked) {
    document.getElementById('home-hero')?.classList.add('hidden');
    return switchTab('admin');
  }
  document.getElementById('adm-pass-input').value = '';
  document.getElementById('admin-login-modal')?.classList.remove('hidden');
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal')?.classList.add('hidden');
}

function verifyAdminPassword(e) {
  e.preventDefault();
  if (document.getElementById('adm-pass-input').value.trim() === DEFAULT_ADMIN_PASS) {
    adminUnlocked = true;
    sessionStorage.setItem('msa_admin_ok', '1');
    closeAdminLoginModal();
    document.getElementById('home-hero')?.classList.add('hidden');
    switchTab('admin');
    showToast('Yönetici modülü açıldı.');
  } else {
    showToast('Yönetici şifresi hatalı!', true);
  }
}

function lockAdmin() {
  adminUnlocked = false;
  sessionStorage.removeItem('msa_admin_ok');
  navigateView('home');
  showToast('Yönetici oturumu kilitlendi.');
}

async function addCategory(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const name = document.getElementById('adm-cat-name').value.trim();
  if (!name) return;
  const { error } = await sb.from('categories').upsert({ name }, { onConflict: 'name' });
  if (error) return showToast('Kategori eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast('Kategori eklendi.');
  await populateAdminCategories();
  await loadCategoriesAndCourses();
}

async function removeOrDeleteCategory(catName) {
  if (!confirm(`"${catName}" kategorisini silmek istiyor musunuz? Bu kategorideki kurslar "Genel Eğitim" olarak güncellenir.`)) return;
  await sb.from('courses').update({ category: 'Genel Eğitim' }).eq('category', catName);
  const { error } = await sb.from('categories').delete().eq('name', catName);
  if (error) return showToast('Kategori silinemedi: ' + error.message, true);
  if (selectedCategory === catName) selectedCategory = 'ALL';
  showToast('Kategori silindi.');
  await populateAdminCategories();
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

async function populateAdminCategories() {
  if (!initSupabase()) return;
  const { data } = await sb.from('categories').select('*').order('name', { ascending: true });
  const list = data || [];
  const badge = document.getElementById('admin-cat-count-badge');
  if (badge) badge.textContent = `${list.length} Kategori`;

  const opts = list.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  document.querySelectorAll('.admin-category-select').forEach(sel => {
    if (sel) sel.innerHTML = opts || '<option value="Kişisel Gelişim">Kişisel Gelişim</option>';
  });

  const box = document.getElementById('admin-categories-list');
  if (box) {
    box.innerHTML = list.length
      ? list.map(c => `
          <span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-slate-900">
            <span>${escapeHtml(c.name)}</span>
            <button type="button" onclick="removeOrDeleteCategory('${escapeJs(c.name)}')" title="Kategoriyi Sil"
              class="text-red-600 hover:text-red-800">
              <i class="fa-solid fa-trash"></i>
            </button>
          </span>
        `).join('')
      : '<span class="text-xs text-slate-500">Henüz kategori eklenmemiş.</span>';
  }
}

async function populateAdminCourseSelects() {
  if (!initSupabase()) return;
  const { data } = await sb.from('courses').select('id, title').order('created_at', { ascending: false });
  const opts = (data || []).map(c => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
  document.querySelectorAll('.admin-course-select').forEach(sel => { sel.innerHTML = opts; });
  refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
}

async function refreshQuizCountForSelectedCourse() {
  if (!sb) return;
  const courseId = document.getElementById('adm-quiz-course')?.value;
  const badge = document.getElementById('adm-quiz-count-badge');
  if (!courseId || !badge) return;
  const { count } = await sb.from('quiz_questions').select('*', { count: 'exact', head: true }).eq('course_id', courseId);
  badge.textContent = `Seçili Kursta: ${count || 0} Soru`;
}

async function loadAdminCourseItems() {
  if (!initSupabase()) return;

  const { data: allCourses } = await sb
    .from('courses')
    .select('*')
    .order('created_at', { ascending: false });

  const coursesList = allCourses || [];
  window.__adminCoursesCache = coursesList;

  const coursesBox = document.getElementById('adm-courses-manage-list');
  if (coursesBox) {
    coursesBox.innerHTML = coursesList.length
      ? coursesList.map(c => `
          <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div class="flex items-center gap-3">
              ${c.cover_url ? `<img src="${escapeHtml(c.cover_url)}" alt="" class="w-12 h-10 rounded-lg object-cover border border-slate-200" />` : ''}
              <div>
                <div class="font-bold text-slate-900">${escapeHtml(c.title)}</div>
                <div class="text-xs text-slate-500">${escapeHtml(c.category || 'Kişisel Gelişim')} • ${escapeHtml(c.document_type || 'Eğitim Sertifikası')}</div>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="openEditCourseModal('${c.id}')"
                class="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shrink-0">
                <i class="fa-solid fa-pen-to-square mr-1"></i>Belge & Ayar Düzenle
              </button>
              <button type="button" onclick="deleteCourse('${c.id}', '${escapeJs(c.title)}')"
                class="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0">
                <i class="fa-solid fa-trash mr-1"></i>Sil
              </button>
            </div>
          </div>
        `).join('')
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
    sb.from('quiz_questions').select('id, question_text, correct_option').eq('course_id', selectedId)
  ]);

  if (lessonsBox) {
    lessonsBox.innerHTML = (lessonsData && lessonsData.length)
      ? lessonsData.map(ls => `
          <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${ls.order_no}. ${escapeHtml(ls.title)}</div>
              <div class="text-[11px] text-slate-500 truncate">
                ${ls.video_url ? 'Video linki: ' + escapeHtml(ls.video_url) : 'Sadece metin dersi'}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${ls.video_url ? `
                <button type="button" onclick="clearLessonVideo('${ls.id}')"
                  class="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold"
                  title="Sadece video bağlantısını kaldır">
                  Videoyu Sil
                </button>
              ` : ''}
              <button type="button" onclick="deleteLesson('${ls.id}', '${escapeJs(ls.title)}')"
                class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">
                Dersi Sil
              </button>
            </div>
          </div>
        `).join('')
      : '<div class="text-xs text-slate-500">Bu eğitime ait ders bulunmuyor.</div>';
  }

  if (questionsBox) {
    questionsBox.innerHTML = (questionsData && questionsData.length)
      ? questionsData.map((q, idx) => `
          <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${idx + 1}. ${escapeHtml(q.question_text)}</div>
              <div class="text-[11px] text-emerald-700 font-semibold">Doğru Şık: ${escapeHtml(q.correct_option)}</div>
            </div>
            <button type="button" onclick="deleteQuizQuestion('${q.id}')"
              class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0">
              Soruyu Sil
            </button>
          </div>
        `).join('')
      : '<div class="text-xs text-slate-500">Bu eğitime ait sınav sorusu bulunmuyor.</div>';
  }
}

function openEditCourseModal(courseId) {
  const c = (window.__adminCoursesCache || []).find(item => item.id === courseId);
  if (!c) return;
  document.getElementById('edit-c-id').value = c.id;
  document.getElementById('edit-c-title').value = c.title || '';
  document.getElementById('edit-c-category').value = c.category || 'Kişisel Gelişim';
  document.getElementById('edit-c-cover').value = c.cover_url || '';
  document.getElementById('edit-c-doctype').value = c.document_type || 'Eğitim Sertifikası';
  document.getElementById('edit-c-limit').value = c.daily_lesson_limit || 2;
  document.getElementById('edit-c-pass').value = c.pass_score || 70;
  document.getElementById('edit-c-attempts').value = c.max_quiz_attempts || 3;
  document.getElementById('edit-c-validity').value = c.validity_period || '3 Yıl';
  document.getElementById('edit-c-orgtop').value = c.cert_org_top || 'Ms-Academia';
  document.getElementById('edit-c-orgsub').value = c.cert_org_sub || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  document.getElementById('edit-c-certheading').value = c.cert_heading || '';
  document.getElementById('edit-c-signer').value = c.signatory_name || 'Ms-Academia Yönetimi';
  document.getElementById('edit-c-auth').value = c.authority_title || 'Eğitim Koordinatörlüğü';
  document.getElementById('edit-c-certbody').value = c.cert_body_template || '';
  document.getElementById('edit-c-desc').value = c.description || '';
  document.getElementById('edit-course-modal')?.classList.remove('hidden');
}

function closeEditCourseModal() {
  document.getElementById('edit-course-modal')?.classList.add('hidden');
}

async function saveEditedCourse(e) {
  e.preventDefault();
  if (!sb) return;
  const id = document.getElementById('edit-c-id').value;
  const payload = {
    title: document.getElementById('edit-c-title').value.trim(),
    category: document.getElementById('edit-c-category').value,
    cover_url: document.getElementById('edit-c-cover').value.trim() || null,
    document_type: document.getElementById('edit-c-doctype').value,
    daily_lesson_limit: parseInt(document.getElementById('edit-c-limit').value, 10) || 2,
    pass_score: parseInt(document.getElementById('edit-c-pass').value, 10) || 70,
    max_quiz_attempts: parseInt(document.getElementById('edit-c-attempts').value, 10) || 3,
    validity_period: document.getElementById('edit-c-validity').value.trim() || '3 Yıl',
    cert_org_top: document.getElementById('edit-c-orgtop').value.trim() || 'Ms-Academia',
    cert_org_sub: document.getElementById('edit-c-orgsub').value.trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_heading: document.getElementById('edit-c-certheading').value.trim() || null,
    signatory_name: document.getElementById('edit-c-signer').value.trim(),
    authority_title: document.getElementById('edit-c-auth').value.trim(),
    cert_body_template: document.getElementById('edit-c-certbody').value.trim() || null,
    description: document.getElementById('edit-c-desc').value.trim()
  };
  const { error } = await sb.from('courses').update(payload).eq('id', id);
  if (error) return showToast('Güncellenemedi: ' + error.message, true);
  closeEditCourseModal();
  showToast('Eğitim ve belge ayarları güncellendi!');
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

async function deleteCourse(courseId, title) {
  if (!confirm(`"${title}" eğitimini ve bağlı ders/sorularını silmek istediğinize emin misiniz?`)) return;
  await sb.from('quiz_questions').delete().eq('course_id', courseId);
  await sb.from('lessons').delete().eq('course_id', courseId);
  const { error } = await sb.from('courses').delete().eq('id', courseId);
  if (error) return showToast('Eğitim silinemedi: ' + error.message, true);
  showToast('Eğitim silindi.');
  populateAdminCourseSelects();
  loadCategoriesAndCourses();
}

async function clearLessonVideo(lessonId) {
  if (!confirm('Bu dersin video bağlantısını kaldırmak istiyor musunuz?')) return;
  const { error } = await sb.from('lessons').update({ video_url: null }).eq('id', lessonId);
  if (error) return showToast('Video kaldırılamadı: ' + error.message, true);
  showToast('Ders video bağlantısı silindi.');
  loadAdminCourseItems();
}

async function deleteLesson(lessonId, title) {
  if (!confirm(`"${title}" dersini silmek istiyor musunuz?`)) return;
  const { error } = await sb.from('lessons').delete().eq('id', lessonId);
  if (error) return showToast('Ders silinemedi: ' + error.message, true);
  showToast('Ders silindi.');
  loadAdminCourseItems();
}

async function deleteQuizQuestion(questionId) {
  if (!confirm('Bu sınav sorusunu silmek istiyor musunuz?')) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', questionId);
  if (error) return showToast('Soru silinemedi: ' + error.message, true);
  showToast('Soru silindi.');
  loadAdminCourseItems();
  refreshQuizCountForSelectedCourse();
}

async function createCourse(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const payload = {
    title: document.getElementById('adm-course-title').value.trim(),
    category: document.getElementById('adm-course-category').value || 'Kişisel Gelişim',
    cover_url: document.getElementById('adm-course-cover').value.trim() || null,
    document_type: document.getElementById('adm-course-doctype').value,
    daily_lesson_limit: parseInt(document.getElementById('adm-course-limit').value, 10) || 2,
    pass_score: parseInt(document.getElementById('adm-course-pass').value, 10) || 70,
    max_quiz_attempts: parseInt(document.getElementById('adm-course-attempts').value, 10) || 3,
    validity_period: document.getElementById('adm-course-validity').value.trim() || '3 Yıl',
    cert_org_top: document.getElementById('adm-course-orgtop').value.trim() || 'Ms-Academia',
    cert_org_sub: document.getElementById('adm-course-orgsub').value.trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_heading: document.getElementById('adm-course-certheading').value.trim() || null,
    signatory_name: document.getElementById('adm-course-signer').value.trim(),
    authority_title: document.getElementById('adm-course-auth').value.trim(),
    cert_body_template: document.getElementById('adm-course-certbody').value.trim() || null,
    description: document.getElementById('adm-course-desc').value.trim()
  };
  const { error } = await sb.from('courses').insert(payload);
  if (error) return showToast('Kurs eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast('Kurs eklendi!');
  await populateAdminCategories();
  await populateAdminCourseSelects();
  await loadCategoriesAndCourses();
}

async function createLesson(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const selectedCourseId = document.getElementById('adm-lesson-course').value;
  const currentOrder = parseInt(document.getElementById('adm-lesson-order').value, 10) || 1;
  const payload = {
    course_id: selectedCourseId,
    title: document.getElementById('adm-lesson-title').value.trim(),
    order_no: currentOrder,
    video_url: document.getElementById('adm-lesson-video').value.trim() || null,
    content_text: document.getElementById('adm-lesson-text').value.trim()
  };
  const { error } = await sb.from('lessons').insert(payload);
  if (error) return showToast('Ders eklenemedi: ' + error.message, true);
  e.target.reset();
  document.getElementById('adm-lesson-course').value = selectedCourseId;
  document.getElementById('adm-lesson-order').value = currentOrder + 1;
  showToast('Ders eklendi!');
  loadAdminCourseItems();
}

async function createQuizQuestion(e) {
  e.preventDefault();
  if (!initSupabase()) return;
  const selectedCourseId = document.getElementById('adm-quiz-course').value;
  const selectedCorrect = document.getElementById('adm-quiz-correct').value;
  const payload = {
    course_id: selectedCourseId,
    question_text: document.getElementById('adm-quiz-q').value.trim(),
    option_a: document.getElementById('adm-opt-a').value.trim(),
    option_b: document.getElementById('adm-opt-b').value.trim(),
    option_c: document.getElementById('adm-opt-c').value.trim(),
    option_d: document.getElementById('adm-opt-d').value.trim(),
    correct_option: selectedCorrect
  };
  const { error } = await sb.from('quiz_questions').insert(payload);
  if (error) return showToast('Soru eklenemedi: ' + error.message, true);

  document.getElementById('adm-quiz-q').value = '';
  document.getElementById('adm-opt-a').value = '';
  document.getElementById('adm-opt-b').value = '';
  document.getElementById('adm-opt-c').value = '';
  document.getElementById('adm-opt-d').value = '';
  document.getElementById('adm-quiz-course').value = selectedCourseId;
  document.getElementById('adm-quiz-correct').value = selectedCorrect;

  await refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
  showToast('Soru kaydedildi! Yeni soruyu girebilirsin.');
}
