// =========================================================
// 7. SEKME GEÇİŞLERİ, BAŞLANGIÇ YÜKLEMESİ VE YÖNLENDİRME
// =========================================================

let activeView = 'home';

function navigateView(viewName) {
  const target = String(viewName || 'home').trim();
  activeView = target;

  if (target === 'admin' && !adminUnlocked) {
    document.getElementById('admin-auth-modal')?.classList.remove('hidden');
    return;
  }

  const views = [
    'home',
    'catalog',
    'my-certs',
    'verify',
    'faq',
    'contact',
    'admin'
  ];

  views.forEach(name => {
    const el = document.getElementById(`view-${name}`) || document.getElementById(`tab-${name}`);
    if (el) {
      el.classList.toggle('hidden', name !== target);
    }
  });

  document.querySelectorAll('[data-nav-view]').forEach(btn => {
    const isCurrent = btn.getAttribute('data-nav-view') === target;
    btn.classList.toggle('bg-blue-900', isCurrent);
    btn.classList.toggle('text-white', isCurrent);
  });

  if (target === 'home' || target === 'catalog') {
    if (typeof renderCategoryChips === 'function') renderCategoryChips();
    if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
  } else if (target === 'my-certs') {
    if (typeof loadMyCertificates === 'function') loadMyCertificates();
  } else if (target === 'faq') {
    if (typeof loadFaqs === 'function') loadFaqs();
  } else if (target === 'contact') {
    if (typeof prefillContactFormFromStudent === 'function') prefillContactFormFromStudent();
    if (typeof renderTelegramStatus === 'function') renderTelegramStatus();
  } else if (target === 'admin') {
    if (typeof populateAdminCategories === 'function') populateAdminCategories();
    if (typeof populateAdminCourseSelects === 'function') populateAdminCourseSelects();
    if (typeof loadAllowedStudents === 'function') loadAllowedStudents();
    if (typeof loadAdminApplications === 'function') loadAdminApplications();
    if (typeof loadFaqs === 'function') loadFaqs();
    const lesSel = document.getElementById('lesson-course-select');
    if (lesSel?.value && typeof loadAdminLessons === 'function') loadAdminLessons(lesSel.value);
    const quizSel = document.getElementById('quiz-course-select');
    if (quizSel?.value && typeof loadAdminQuizQuestions === 'function') loadAdminQuizQuestions(quizSel.value);
    const repSel = document.getElementById('report-course-select');
    if (repSel?.value && typeof loadCourseProgressReport === 'function') loadCourseProgressReport(repSel.value);
  }
}

function openSupabaseConfigModal() {
  const { url, key } = typeof getSavedSupabaseConfig === 'function'
    ? getSavedSupabaseConfig()
    : { url: '', key: '' };

  const urlInput = document.getElementById('sb-url-input');
  const keyInput = document.getElementById('sb-key-input');
  if (urlInput) urlInput.value = url;
  if (keyInput) keyInput.value = key;

  document.getElementById('supabase-config-modal')?.classList.remove('hidden');
}

function closeSupabaseConfigModal() {
  document.getElementById('supabase-config-modal')?.classList.add('hidden');
}

async function saveSupabaseConfig(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const url = (document.getElementById('sb-url-input')?.value || '').trim();
  const key = (document.getElementById('sb-key-input')?.value || '').trim();

  if (!url || !key) {
    return showToast('Supabase URL ve anon anahtar zorunludur.', true);
  }

  localStorage.setItem('msa_sb_url', url);
  localStorage.setItem('msa_sb_key', key);

  if (typeof initSupabaseClient === 'function') {
    initSupabaseClient();
  }

  closeSupabaseConfigModal();
  showToast('Supabase bağlantı ayarları kaydedildi.');
  await bootstrapAppData();
}

function checkUrlCertificateParam() {
  const params = new URLSearchParams(window.location.search);
  const certNo = (params.get('cert') || '').trim().toUpperCase();
  if (!certNo) return;

  navigateView('verify');
  if (typeof verifyCertificate === 'function') {
    verifyCertificate(null, certNo);
  }
}

async function bootstrapAppData() {
  if (typeof initSupabaseClient === 'function') {
    initSupabaseClient();
  }
  if (typeof renderStudentBanner === 'function') {
    renderStudentBanner();
  }
  if (typeof renderTelegramStatus === 'function') {
    renderTelegramStatus();
  }
  if (typeof verifyStudentStillAllowed === 'function') {
    await verifyStudentStillAllowed();
  }
  if (typeof loadCategoriesAndCourses === 'function') {
    await loadCategoriesAndCourses();
  }
  if (typeof populateAdminCategories === 'function') {
    populateAdminCategories();
  }
  if (typeof populateAdminCourseSelects === 'function') {
    populateAdminCourseSelects();
  }
  if (typeof loadFaqs === 'function') {
    await loadFaqs();
  }
  if (typeof prefillContactFormFromStudent === 'function') {
    prefillContactFormFromStudent();
  }

  checkUrlCertificateParam();
}

document.addEventListener('DOMContentLoaded', () => {
  bootstrapAppData();
});
