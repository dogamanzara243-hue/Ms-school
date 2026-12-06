// =========================================================
// 7. SEKME YÖNLENDİRME, BAĞLANTI AYARLARI VE UYGULAMA BAŞLANGICI
// =========================================================

const MAIN_TABS = ['home', 'catalog', 'my-certs', 'verify', 'contact', 'admin'];

function switchTab(tabName) {
  const target = MAIN_TABS.includes(tabName) ? tabName : 'home';

  if (target === 'admin' && !adminUnlocked) {
    openAdminLoginModal();
    return;
  }

  MAIN_TABS.forEach(name => {
    const sec = document.getElementById(`tab-${name}`);
    if (sec) sec.classList.toggle('hidden', name !== target);
  });

  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    const isCurrent = btn.dataset.tab === target;
    btn.classList.toggle('bg-blue-900', isCurrent);
    btn.classList.toggle('text-white', isCurrent);
    btn.classList.toggle('bg-white', !isCurrent);
    btn.classList.toggle('text-slate-700', !isCurrent);
  });

  const seoSection = document.getElementById('home-seo-info');
  if (seoSection) {
    seoSection.classList.toggle('hidden', target !== 'home' && target !== 'catalog');
  }

  if (target === 'catalog' || target === 'home') {
    if (typeof renderCourses === 'function') renderCourses();
    if (typeof renderCategoryChips === 'function') renderCategoryChips();
  } else if (target === 'my-certs') {
    if (typeof renderMyCertificates === 'function') renderMyCertificates();
  } else if (target === 'contact') {
    if (typeof prefillSupportFormFromStudent === 'function') prefillSupportFormFromStudent();
    if (typeof renderTelegramStatus === 'function') renderTelegramStatus();
  } else if (target === 'admin') {
    if (typeof refreshAllAdminPanels === 'function') refreshAllAdminPanels();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openConfigModal() {
  const { url, key } = getSavedSupabaseConfig();
  const urlEl = document.getElementById('cfg-sb-url');
  const keyEl = document.getElementById('cfg-sb-key');
  if (urlEl) urlEl.value = url;
  if (keyEl) keyEl.value = key;
  document.getElementById('config-modal')?.classList.remove('hidden');
}

function closeConfigModal() {
  document.getElementById('config-modal')?.classList.add('hidden');
}

async function saveSupabaseConfig(event) {
  event.preventDefault();
  const url = (document.getElementById('cfg-sb-url')?.value || '').trim();
  const key = (document.getElementById('cfg-sb-key')?.value || '').trim();

  if (!url || !key) {
    showToast('Supabase URL ve Anon Key alanları zorunludur.', true);
    return;
  }

  localStorage.setItem('msa_sb_url', url);
  localStorage.setItem('msa_sb_key', key);
  initSupabaseClient();
  closeConfigModal();
  showToast('Supabase bağlantı ayarları güncellendi.');

  await Promise.all([
    typeof loadCategoriesAndCourses === 'function' ? loadCategoriesAndCourses() : Promise.resolve(),
    typeof loadPublicFaqs === 'function' ? loadPublicFaqs() : Promise.resolve()
  ]);
  renderTelegramStatus();
}

async function resetSupabaseConfig() {
  localStorage.removeItem('msa_sb_url');
  localStorage.removeItem('msa_sb_key');
  initSupabaseClient();
  const urlEl = document.getElementById('cfg-sb-url');
  const keyEl = document.getElementById('cfg-sb-key');
  if (urlEl) urlEl.value = DEFAULT_SUPABASE_URL;
  if (keyEl) keyEl.value = DEFAULT_SUPABASE_ANON_KEY;
  showToast('Varsayılan bağlantı ayarlarına dönüldü.');
  await loadCategoriesAndCourses();
}

async function initPortal() {
  initSupabaseClient();
  renderStudentBanner();
  prefillSupportFormFromStudent();
  renderTelegramStatus();

  if (typeof renderPublicAds === 'function') {
    renderPublicAds();
  }

  await checkExistingAdminSession();

  await Promise.all([
    typeof loadCategoriesAndCourses === 'function' ? loadCategoriesAndCourses() : Promise.resolve(),
    typeof loadPublicFaqs === 'function' ? loadPublicFaqs() : Promise.resolve()
  ]);

  const params = new URLSearchParams(window.location.search);
  const certParam = params.get('cert');
  if (certParam) {
    switchTab('verify');
    const inp = document.getElementById('verify-cert-input');
    if (inp) inp.value = certParam;
    if (typeof verifyCertificate === 'function') {
      await verifyCertificate(certParam);
    }
  } else {
    switchTab('home');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initPortal();
});
