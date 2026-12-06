// =========================================================
// 1. TEMEL AYARLAR, GLOBAL DURUM VE ORTAK YARDIMCILAR
// =========================================================

const DEFAULT_SB_URL = 'https://ihcsdndxmxafafdqkpap.supabase.co';
const DEFAULT_SB_KEY = 'sb_publishable_yOYQ53T5tj9mY9ScnpHCGQ_6Pv-m0tV';
const DEFAULT_ADMIN_PASS = '194639bbb';
const REQUIRE_ALLOWLIST = true;

const TG_BOT_TOKEN = '9238868792:AAEpLAt6GUgBhkQazWEnjKyo_Ews1bcnchY';
const TG_CHAT_ID = '6080654699';

// Global uygulama durumları
let sb = null;
let courses = [];
let categories = [];
let selectedCategory = 'ALL';
let currentCourse = null;
let currentLessons = [];
let currentQuiz = [];
let currentLesson = null;
let currentProgress = null;
let adminUnlocked = sessionStorage.getItem('msa_admin_ok') === '1';
let student = JSON.parse(localStorage.getItem('msa_student') || 'null');
let latestTrackingRows = [];

// YouTube oynatıcı durumları
let ytPlayer = null;
let ytApiReady = false;
let pendingYtVideoId = null;
let ytMonitorTimer = null;
let maxWatchedSec = 0;
let videoFinished = false;
let currentLessonAlreadyDone = false;
let currentQuotaLeft = 0;
let autoCompletingLesson = false;

function getSbCredentials() {
  return {
    url: (DEFAULT_SB_URL || localStorage.getItem('sb_url') || '').trim(),
    key: (DEFAULT_SB_KEY || localStorage.getItem('sb_key') || '').trim()
  };
}

function initSupabase() {
  const { url, key } = getSbCredentials();
  if (url && key && window.supabase) {
    sb = window.supabase.createClient(url, key);
    if (DEFAULT_SB_URL && DEFAULT_SB_KEY) {
      document.getElementById('btn-sb-config')?.classList.add('hidden');
    }
    return true;
  }
  return false;
}

function openConfigModal() {
  document.getElementById('cfg-url').value = localStorage.getItem('sb_url') || '';
  document.getElementById('cfg-key').value = localStorage.getItem('sb_key') || '';
  document.getElementById('config-modal').classList.remove('hidden');
}

function closeConfigModal() {
  document.getElementById('config-modal').classList.add('hidden');
}

function saveSupabaseConfig(e) {
  e.preventDefault();
  localStorage.setItem('sb_url', document.getElementById('cfg-url').value.trim());
  localStorage.setItem('sb_key', document.getElementById('cfg-key').value.trim());
  closeConfigModal();
  if (initSupabase()) {
    showToast('Bağlantı kaydedildi!');
    if (typeof loadPublicAds === 'function') loadPublicAds();
    if (typeof loadCategoriesAndCourses === 'function') loadCategoriesAndCourses();
  }
}

function updateTelegramStatusLabel() {
  const el = document.getElementById('tg-status-label');
  if (!el) return;
  if (TG_BOT_TOKEN && TG_CHAT_ID) {
    el.textContent = 'Aktif (Telegram Botuna Bağlı)';
    el.className = 'font-bold text-emerald-700';
  } else {
    el.textContent = 'Yapılandırılmamış (TG_BOT_TOKEN / TG_CHAT_ID girin)';
    el.className = 'font-bold text-amber-700';
  }
}

async function notifyTelegram(message) {
  if (!TG_BOT_TOKEN || !TG_CHAT_ID) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT_ID, text: message })
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = msg;
  box.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl text-sm font-semibold border ${
    isError ? 'bg-red-900 text-white border-red-700' : 'bg-slate-900 text-white border-slate-700'
  }`;
  box.classList.remove('hidden');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => box.classList.add('hidden'), 3500);
}

function normalizeSicil(val) {
  return String(val || '').trim().toUpperCase();
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateTR(d) {
  if (!d) return '';
  const parts = String(d).slice(0, 10).split('-');
  if (parts.length !== 3) return d;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function escapeJs(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
