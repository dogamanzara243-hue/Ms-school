// =========================================================
// 2. KULLANICI GİRİŞİ, PROFİL, İZİN KONTROLÜ VE İLETİŞİM
// =========================================================

function openSidebar() {
  document.getElementById('sidebar-drawer')?.classList.remove('-translate-x-full');
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
}

function closeSidebar() {
  document.getElementById('sidebar-drawer')?.classList.add('-translate-x-full');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
}

function formatDisplayName(s) {
  if (!s) return '';
  const rank = (s.rank || '').trim();
  const name = (s.full_name || '').trim();
  return [rank, name].filter(Boolean).join(' ').trim();
}

function renderStudentBanner() {
  const el = document.getElementById('active-student-label');
  const sidebarEl = document.getElementById('sidebar-student-status');
  const topLoginBtn = document.getElementById('btn-student-login-top');
  const sidebarCertsBtn = document.getElementById('sidebar-my-certs-btn');
  const sidebarLogoutBtn = document.getElementById('sidebar-logout-btn');

  if (!el) return;

  if (student) {
    const displayName = formatDisplayName(student);
    const extra = [student.email, student.phone].filter(Boolean).join(' • ');
    el.innerHTML = `<strong class="text-slate-900">${escapeHtml(displayName)}</strong> (Sicil: ${escapeHtml(student.sicil_no)})${extra ? ` <span class="text-slate-500">• ${escapeHtml(extra)}</span>` : ''}`;
    if (sidebarEl) sidebarEl.textContent = `${displayName} (${student.sicil_no})`;
    if (topLoginBtn) topLoginBtn.textContent = 'Profil / Bilgilerim';
    sidebarCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.remove('hidden');
  } else {
    el.textContent = 'Henüz giriş yapılmadı';
    if (sidebarEl) sidebarEl.textContent = 'Oturum kapalı';
    if (topLoginBtn) topLoginBtn.textContent = 'Kullanıcı Girişi / Profilim';
    sidebarCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.add('hidden');
  }
}

function prefillContactFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('cnt-name');
  const rankEl = document.getElementById('cnt-rank');
  const sicilEl = document.getElementById('cnt-sicil');
  const bioEl = document.getElementById('cnt-bio');
  const emailEl = document.getElementById('cnt-email');
  const phoneEl = document.getElementById('cnt-phone');

  if (nameEl && !nameEl.value) nameEl.value = student.full_name || '';
  if (rankEl && !rankEl.value) rankEl.value = student.rank || '';
  if (sicilEl && !sicilEl.value) sicilEl.value = student.sicil_no || '';
  if (bioEl && !bioEl.value) bioEl.value = student.bio || '';
  if (emailEl && !emailEl.value) emailEl.value = student.email || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = student.phone || '';
}

function openStudentModal() {
  document.getElementById('st-sicil').value = student?.sicil_no || '';
  document.getElementById('st-rank').value = student?.rank || '';
  document.getElementById('st-fullname').value = student?.full_name || '';
  document.getElementById('st-email').value = student?.email || '';
  document.getElementById('st-phone').value = student?.phone || '';
  document.getElementById('st-bio').value = student?.bio || '';
  document.getElementById('student-modal').classList.remove('hidden');
}

function closeStudentModal() {
  document.getElementById('student-modal').classList.add('hidden');
}

function logoutStudent() {
  student = null;
  currentProgress = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();
  if (currentCourse && typeof renderCourseDetail === 'function') {
    renderCourseDetail();
  }
  showToast('Çıkış yapıldı.');
}

async function isSicilAllowed(sicilNo) {
  const clean = normalizeSicil(sicilNo);
  if (!clean) return { allowed: false, record: null };
  if (!REQUIRE_ALLOWLIST || !sb) return { allowed: true, record: null };

  const { data, error } = await sb
    .from('allowed_students')
    .select('sicil_no, rank, full_name')
    .eq('sicil_no', clean)
    .maybeSingle();

  if (error) {
    return { allowed: false, record: null, error };
  }
  return { allowed: Boolean(data), record: data || null };
}

async function verifyStudentStillAllowed() {
  if (!student || !REQUIRE_ALLOWLIST || !sb) return true;
  const check = await isSicilAllowed(student.sicil_no);
  if (!check.allowed) {
    student = null;
    currentProgress = null;
    localStorage.removeItem('msa_student');
    renderStudentBanner();
    showToast('Sicil numaranız izinli listede bulunmadığı için oturum kapatıldı.', true);
    return false;
  }
  return true;
}

async function saveStudentProfile(e) {
  e.preventDefault();
  const sicil_no = normalizeSicil(document.getElementById('st-sicil').value);
  const rank = document.getElementById('st-rank').value.trim();
  const full_name = document.getElementById('st-fullname').value.trim();
  const email = document.getElementById('st-email').value.trim();
  const phone = document.getElementById('st-phone').value.trim();
  const bio = document.getElementById('st-bio').value.trim();

  if (!sicil_no || !rank || !full_name) {
    return showToast('Lütfen Sicil Numarası, Rütbe / Unvan ve Ad Soyad alanlarını doldurun.', true);
  }

  const check = await isSicilAllowed(sicil_no);
  if (check.error) {
    return showToast('İzin listesi kontrol edilemedi: ' + check.error.message, true);
  }
  if (REQUIRE_ALLOWLIST && !check.allowed) {
    return showToast('Bu sicil numarası sisteme giriş için izinli değil. Yönetici ile görüşün.', true);
  }

  const isFirstLogin = !student || normalizeSicil(student.sicil_no) !== sicil_no;
  const finalRank = rank || (check.record?.rank || '').trim();
  const finalName = full_name || (check.record?.full_name || '').trim();

  student = { sicil_no, rank: finalRank, full_name: finalName, email, phone, bio };
  localStorage.setItem('msa_student', JSON.stringify(student));
  renderStudentBanner();
  prefillContactFormFromStudent();
  closeStudentModal();

  if (sb && currentCourse && typeof loadCourseProgress === 'function') {
    await loadCourseProgress();
    if (typeof renderCourseDetail === 'function') renderCourseDetail();
    if (typeof renderLessonList === 'function') renderLessonList();
  }

  const fullLabel = [finalRank, finalName].filter(Boolean).join(' ');
  const tgMsg = isFirstLogin
    ? `🆕 Ms-Academia Yeni Katılımcı Girişi\nAd Soyad: ${fullLabel}\nSicil No: ${sicil_no}${email ? `\nE-posta: ${email}` : ''}${phone ? `\nTelefon: ${phone}` : ''}`
    : `✏️ Ms-Academia Katılımcı Profil Güncellemesi\nAd Soyad: ${fullLabel}\nSicil No: ${sicil_no}${email ? `\nE-posta: ${email}` : ''}${phone ? `\nTelefon: ${phone}` : ''}${bio ? `\nNot: ${bio}` : ''}`;

  await notifyTelegram(tgMsg);
  showToast('Katılımcı bilgileri kaydedildi.');
}

async function sendContactQuestion(e) {
  e.preventDefault();

  const senderName = (document.getElementById('cnt-name')?.value || '').trim();
  const rank = (document.getElementById('cnt-rank')?.value || '').trim();
  const sicilNo = normalizeSicil(document.getElementById('cnt-sicil')?.value || '');
  const bio = (document.getElementById('cnt-bio')?.value || '').trim();
  const email = (document.getElementById('cnt-email')?.value || '').trim();
  const phone = (document.getElementById('cnt-phone')?.value || '').trim();
  const topic = (document.getElementById('cnt-topic')?.value || '').trim();
  const message = (document.getElementById('cnt-message')?.value || '').trim();

  if (!senderName || !topic || !message) {
    return showToast('Lütfen zorunlu alanları (Ad Soyad, Konu, Mesaj) doldurun.', true);
  }

  if (sb) {
    const payload = {
      sender_name: senderName,
      rank: rank || null,
      sicil_no: sicilNo || null,
      bio: bio || null,
      email: email || null,
      phone: phone || null,
      topic,
      message
    };
    const { error } = await sb.from('support_messages').insert(payload);
    if (error) {
      console.warn('support_messages kayıt uyarısı:', error.message);
    }
  }

  const tgText = [
    '📩 Ms-Academia İletişim / Başvuru Mesajı',
    `Ad Soyad: ${senderName}`,
    rank ? `Rütbe: ${rank}` : null,
    sicilNo ? `Sicil: ${sicilNo}` : null,
    bio ? `Birim/Görev: ${bio}` : null,
    email ? `E-posta: ${email}` : null,
    phone ? `Telefon: ${phone}` : null,
    `Konu: ${topic}`,
    `Mesaj: ${message}`
  ].filter(Boolean).join('\n');

  const sent = await notifyTelegram(tgText);
  if (sent) {
    showToast('Mesajınız / başvurunuz Telegram ile iletildi.');
    e.target.reset();
    prefillContactFormFromStudent();
    if (adminUnlocked && typeof loadSupportMessages === 'function') {
      loadSupportMessages();
    }
  } else {
    showToast('Telegram bildirimi gönderilemedi. Bot ayarlarını kontrol edin.', true);
  }
    }
