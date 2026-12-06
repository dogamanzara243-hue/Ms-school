// =========================================================
// 7. SEKME GEÇİŞLERİ, GÖRÜNÜMLER VE UYGULAMA BAŞLATMA
// =========================================================

function switchTab(tab) {
  if (tab !== 'catalog' && typeof destroyYouTubePlayer === 'function') {
    destroyYouTubePlayer();
  }
  ['catalog', 'my-certs', 'verify', 'contact', 'admin'].forEach(t => {
    document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== tab);
  });
  if (tab === 'my-certs' && typeof loadMyCertificates === 'function') {
    loadMyCertificates();
  }
  if (tab === 'contact') {
    updateTelegramStatusLabel();
    if (typeof prefillContactFormFromStudent === 'function') {
      prefillContactFormFromStudent();
    }
  }
  if (tab === 'admin') {
    if (typeof syncAdLayoutControls === 'function') syncAdLayoutControls();
    if (typeof loadSupportMessages === 'function') loadSupportMessages();
    if (typeof loadAdsAdmin === 'function') loadAdsAdmin();
    if (typeof populateAdminCategories === 'function') populateAdminCategories();
    if (typeof populateAdminCourseSelects === 'function') populateAdminCourseSelects();
    if (typeof loadAllowedStudents === 'function') loadAllowedStudents();
    if (typeof loadAdminTracking === 'function') loadAdminTracking();
  }
}

async function navigateView(viewName) {
  const hero = document.getElementById('home-hero');
  const filterBar = document.getElementById('category-filter-bar');

  if (viewName === 'home') {
    hero?.classList.remove('hidden');
    filterBar?.classList.add('hidden');
    selectedCategory = 'ALL';
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    return;
  }

  if (viewName === 'courses') {
    hero?.classList.add('hidden');
    filterBar?.classList.add('hidden');
    selectedCategory = 'ALL';
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    return;
  }

  if (viewName === 'categories') {
    hero?.classList.add('hidden');
    filterBar?.classList.remove('hidden');
    if (typeof closeCourseDetail === 'function') closeCourseDetail();
    switchTab('catalog');
    await loadCategoriesAndCourses();
    return;
  }

  hero?.classList.add('hidden');
  switchTab(viewName);
}

function initApp() {
  initSupabase();

  const urlParams = new URLSearchParams(window.location.search);
  const belgeParam = urlParams.get('belge');

  renderStudentBanner();
  updateTelegramStatusLabel();
  if (typeof syncAdLayoutControls === 'function') syncAdLayoutControls();
  if (typeof loadPublicAds === 'function') loadPublicAds();

  loadCategoriesAndCourses().then(async () => {
    await verifyStudentStillAllowed();
    if (belgeParam && typeof verifyCertificateByCode === 'function') {
      verifyCertificateByCode(belgeParam);
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
