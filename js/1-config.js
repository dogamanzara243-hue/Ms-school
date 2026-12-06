// =========================================================
// 1. TEMEL YAPILANDIRMA VE YARDIMCI FONKSİYONLAR
// =========================================================

// 1. SUPABASE AYARLARI
    const DEFAULT_SB_URL = 'https://ihcsdndxmxafafdqkpap.supabase.co';
    const DEFAULT_SB_KEY = 'sb_publishable_yOYQ53T5tj9mY9ScnpHCGQ_6Pv-m0tV';
    

// Sadece izinli sicil/T.C. numaralarının girişine izin vermek için true yapın
const REQUIRE_ALLOWLIST = true;

let sb = null;
let courses = [];
let categories = [];
let currentCourse = null;
let currentLessons = [];
let currentLessonIndex = 0;
let currentProgress = null;
let adminUnlocked = false;

let student = JSON.parse(localStorage.getItem('msa_student') || 'null');

function getSavedSupabaseConfig() {
  const url = (localStorage.getItem('msa_sb_url') || DEFAULT_SUPABASE_URL || '').trim();
  const key = (localStorage.getItem('msa_sb_key') || DEFAULT_SUPABASE_ANON_KEY || '').trim();
  return { url, key };
}

function initSupabaseClient() {
  const { url, key } = getSavedSupabaseConfig();
  if (window.supabase && url && key && !url.includes('YOUR-PROJECT')) {
    sb = window.supabase.createClient(url, key);
  } else {
    sb = null;
  }
}

function normalizeSicil(val) {
  return String(val ?? '').trim().toUpperCase();
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJs(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

function showToast(message, isError = false) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = message;
  box.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl text-sm font-semibold ${
    isError ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
  }`;
  box.classList.remove('hidden');

  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    box.classList.add('hidden');
  }, 4000);
}

function isTelegramConfigured() {
  return Boolean(sb);
}

function renderTelegramStatus() {
  const el = document.getElementById('tg-status-label');
  if (!el) return;
  if (sb) {
    el.textContent = 'Aktif (Supabase Edge Function)';
    el.className = 'font-bold text-emerald-700';
  } else {
    el.textContent = 'Bağlantı Bekleniyor';
    el.className = 'font-bold text-amber-700';
  }
}

async function notifyTelegram(text) {
  if (!sb || !text) return false;
  try {
    const { data, error } = await sb.functions.invoke('notify-telegram', {
      body: { text }
    });
    if (error) {
      console.warn('Telegram Edge Function hatası:', error.message);
      return false;
    }
    return Boolean(data?.ok);
  } catch (err) {
    console.warn('Telegram bildirimi gönderilemedi:', err);
    return false;
  }
}
