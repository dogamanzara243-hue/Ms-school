// =========================================================
// 7. UYGULAMA BAŞLATMA, NAVİGASYON VE YARDIMCI FONKSİYONLAR
// =========================================================

function switchTab(tabName) {
  if (tabName === 'admin' && !adminUnlocked) {
    openAdminAccess();
    return;
  }

  ['catalog', 'my-certs', 'verify', 'contact', 'admin'].forEach(t => {
    document.getElementById(`tab-${t}`)?.classList.add('hidden');
  });
  document.getElementById(`tab-${tabName}`)?.classList.remove('hidden');

  if (tabName === 'my-certs' && typeof loadMyCertificates === 'function') loadMyCertificates();
  if (tabName === 'contact' && typeof prefillContactFormFromStudent === 'function') prefillContactFormFromStudent();
  if (tabName === 'admin') {
    if (typeof populateAdminCategories === 'function') populateAdminCategories();
    if (typeof loadSupportMessages === 'function') loadSupportMessages();
    if (typeof loadAdsAdmin === 'function') loadAdsAdmin();
    if (typeof loadFaqs === 'function') loadFaqs();
    if (typeof loadAllowedStudents === 'function') loadAllowedStudents();
    if (typeof populateAdminCourseSelects === 'function') populateAdminCourseSelects();
    if (typeof loadAdminTracking === 'function') loadAdminTracking();
  }
}

async function navigateView(viewName) {
  const hero = document.getElementById('home-hero');
  const seoInfo = document.getElementById('home-seo-info');
  const filterBar = document.getElementById('category-filter-bar');

  if (viewName === 'home') {
    hero?.classList.remove('hidden');
    seoInfo?.classList.remove('hidden');
    filterBar?.classList.add('hidden');
    selectedCategory = 'ALL';
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    if (typeof renderPublicCustomFaqs === 'function') renderPublicCustomFaqs();
    return;
  }

  hero?.classList.add('hidden');
  seoInfo?.classList.add('hidden');

  if (viewName === 'courses') {
    filterBar?.classList.add('hidden');
    selectedCategory = 'ALL';
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    return;
  }

  if (viewName === 'categories') {
    filterBar?.classList.remove('hidden');
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    return;
  }

  switchTab(viewName);
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = msg;
  box.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl text-sm font-semibold ${
    isError ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
  }`;
  box.classList.remove('hidden');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => box.classList.add('hidden'), 3600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeJs(str) {
  return String(str ?? '').replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

function initApp() {
  initSupabase();

  const urlParams = new URLSearchParams(window.location.search);
  const belgeParam = urlParams.get('belge');

  renderStudentBanner();
  updateTelegramStatusLabel();
  if (typeof syncAdLayoutControls === 'function') syncAdLayoutControls();
  if (typeof loadPublicAds === 'function') loadPublicAds();
  if (typeof loadFaqs === 'function') loadFaqs();

  loadCategoriesAndCourses().then(async () => {
    await verifyStudentStillAllowed();
    if (belgeParam && typeof verifyCertificateByCode === 'function') {
      verifyCertificateByCode(belgeParam);
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
