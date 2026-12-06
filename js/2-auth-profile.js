// =========================================================
// 2. KULLANICI GİRİŞİ, PROFİL, İZİNLİ SİCİL VE SOL MENÜ
// =========================================================

function openSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
  document.getElementById('sidebar-drawer')?.classList.remove('-translate-x-full');
}

function closeSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
  document.getElementById('sidebar-drawer')?.classList.add('-translate-x-full');
}

function formatDisplayName(st) {
  if (!st) return '';
  return [st.rank, st.full_name].filter(Boolean).join(' ').trim();
}

function renderStudentBanner() {
  const el = document.getElementById('active-student-label');
  const sidebarEl = document.getElementById('sidebar-student-status');
  const topLoginBtn = document.getElementById('btn-student-login-top');
  const topLogoutBtn = document.getElementById('btn-logout-top');
  const topCertsBtn = document.getElementById('btn-my-certs-top');
  const sidebarLogoutBtn = document.getElementById('sidebar-logout-btn');

  if (!el) return;

  if (student) {
    const displayName = formatDisplayName(student);
    const extra = [student.email, student.phone].filter(Boolean).join(' • ');
    el.innerHTML = `<strong class="text-slate-900">${escapeHtml(displayName)}</strong> (Sicil: ${escapeHtml(student.sicil_no)})${extra ? ` <span class="text-slate-500">• ${escapeHtml(extra)}</span>` : ''}`;
    if (sidebarEl) sidebarEl.textContent = `${displayName} (${student.sicil_no})`;
    if (topLoginBtn) topLoginBtn.textContent = 'Profil / Bilgilerim';
    topLogoutBtn?.classList.remove('hidden');
    topCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.remove('hidden');
  } else {
    el.textContent = 'Henüz giriş yapılmadı';
    if (sidebarEl) sidebarEl.textContent = 'Oturum kapalı';
    if (topLoginBtn) topLoginBtn.textContent = 'Kullanıcı Girişi / Profilim';
    topLogoutBtn?.classList.add('hidden');
    topCertsBtn?.classList.add('hidden');
    sidebarLogoutBtn?.classList.add('hidden');
  }
}

function logoutStudent() {
  student = null;
  currentProgress = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();
  showToast('Kullanıcı çıkışı yapıldı.');
  if (currentCourse && typeof selectCourse === 'function') {
    selectCourse(currentCourse.id);
  }
}

function openStudentModal() {
  if (student) {
    document.getElementById('st-fullname').value = student.full_name || '';
    document.getElementById('st-rank').value = student.rank || '';
    document.getElementById('st-sicil').value = student.sicil_no || '';
    document.getElementById('st-email').value = student.email || '';
    document.getElementById('st-phone').value = student.phone || '';
    document.getElementById('st-bio').value = student.bio || '';
  } else {
    document.getElementById('st-fullname').value = '';
    document.getElementById('st-rank').value = '';
    document.getElementById('st-sicil').value = '';
    document.getElementById('st-email').value = '';
    document.getElementById('st-phone').value = '';
    document.getElementById('st-bio').value = '';
  }
  document.getElementById('student-modal')?.classList.remove('hidden');
}

function closeStudentModal() {
  document.getElementById('student-modal')?.classList.add('hidden');
}

async function verifyStudentStillAllowed() {
  if (!student || !REQUIRE_ALLOWLIST || !initSupabase()) return true;
  const cleanSicil = normalizeSicil(student.sicil_no);
  const { data: allowed } = await sb.from('allowed_students')
    .select('id')
    .ilike('sicil_no', cleanSicil)
    .eq('is_active', true)
    .maybeSingle();

  if (!allowed) {
    student = null;
    localStorage.removeItem('msa_student');
    renderStudentBanner();
    showToast('Sicil erişim yetkiniz kaldırıldığı için oturum kapatıldı.', true);
    return false;
  }
  return true;
}

async function saveStudentProfile(e) {
  e.preventDefault();
  if (!initSupabase()) return showToast('Supabase bağlantısı yok.', true);

  const fullName = document.getElementById('st-fullname').value.trim();
  const rank = document.getElementById('st-rank').value.trim();
  const sicilNo = normalizeSicil(document.getElementById('st-sicil').value);
  const email = document.getElementById('st-email').value.trim() || null;
  const phone = document.getElementById('st-phone').value.trim() || null;
  const bio = document.getElementById('st-bio').value.trim() || null;
  if (!sicilNo) return showToast('Geçerli bir sicil numarası girin.', true);

  if (REQUIRE_ALLOWLIST) {
    const { data: allowed } = await sb.from('allowed_students')
      .select('*')
      .ilike('sicil_no', sicilNo)
      .eq('is_active', true)
      .maybeSingle();

    if (!allowed) {
      showToast('Bu sicil numarası henüz izin listesinde değil. İletişim / Başvuru sekmesinden talep gönderebilirsiniz.', true);
      return;
    }

    await sb.from('allowed_students').update({
      full_name: fullName,
      rank: rank || allowed.rank || null,
      email: email !== null ? email : allowed.email,
      phone: phone !== null ? phone : allowed.phone,
      bio: bio !== null ? bio : allowed.bio
    }).eq('id', allowed.id);
  }

  const existing = student && normalizeSicil(student.sicil_no) === sicilNo ? student : {};
  student = {
    full_name: fullName,
    rank: rank || existing.rank || '',
    sicil_no: sicilNo,
    email: email !== null ? email : (existing.email || null),
    phone: phone !== null ? phone : (existing.phone || null),
    bio: bio !== null ? bio : (existing.bio || null)
  };

  await sb.from('user_progress').update({
    full_name: formatDisplayName(student),
    email: student.email,
    phone: student.phone,
    bio: student.bio
  }).eq('sicil_no', sicilNo);

  localStorage.setItem('msa_student', JSON.stringify(student));
  renderStudentBanner();
  closeStudentModal();
  showToast(`Hoş geldiniz, ${formatDisplayName(student)}!`);
  notifyTelegram(
    `🎓 Katılımcı Girişi / Profil Güncelleme\nAd Soyad: ${fullName}` +
    (rank ? `\nRütbe: ${rank}` : '') +
    `\nSicil No: ${sicilNo}` +
    (student.email ? `\nE-posta: ${student.email}` : '') +
    (student.phone ? `\nTelefon: ${student.phone}` : '') +
    (student.bio ? `\nNot: ${student.bio}` : '')
  );
  if (currentCourse && typeof selectCourse === 'function') {
    selectCourse(currentCourse.id);
  }
}

function prefillContactFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('cnt-name');
  const rankEl = document.getElementById('cnt-rank');
  const sicilEl = document.getElementById('cnt-sicil');
  const emailEl = document.getElementById('cnt-email');
  const phoneEl = document.getElementById('cnt-phone');
  const bioEl = document.getElementById('cnt-bio');
  if (nameEl && !nameEl.value) nameEl.value = student.full_name || '';
  if (rankEl && !rankEl.value) rankEl.value = student.rank || '';
  if (sicilEl && !sicilEl.value) sicilEl.value = student.sicil_no || '';
  if (emailEl && !emailEl.value) emailEl.value = student.email || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = student.phone || '';
  if (bioEl && !bioEl.value) bioEl.value = student.bio || '';
}
