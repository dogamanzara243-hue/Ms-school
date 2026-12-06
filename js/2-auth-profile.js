// =========================================================
// 2. KULLANICI GİRİŞİ, PROFİL, BAŞVURU VE MENÜ YÖNETİMİ
// =========================================================

function openStudentModal() {
  const modal = document.getElementById('student-modal');
  if (!modal) return;

  const currentType = student?.login_type || (student?.is_civil ? 'civil' : 'corporate') || 'civil';
  setLoginTypeSelection(currentType);

  const idInput = document.getElementById('st-sicil');
  const rankInput = document.getElementById('st-rank');
  const nameInput = document.getElementById('st-fullname');
  const emailInput = document.getElementById('st-email');
  const phoneInput = document.getElementById('st-phone');
  const bioInput = document.getElementById('st-bio');

  if (idInput) idInput.value = student?.sicil_no || '';
  if (rankInput) rankInput.value = student?.rank || '';
  if (nameInput) nameInput.value = student?.full_name || '';
  if (emailInput) emailInput.value = student?.email || '';
  if (phoneInput) phoneInput.value = student?.phone || '';
  if (bioInput) bioInput.value = student?.bio || '';

  modal.classList.remove('hidden');
}

function closeStudentModal() {
  document.getElementById('student-modal')?.classList.add('hidden');
}

function setLoginTypeSelection(type) {
  const normalized = type === 'corporate' ? 'corporate' : 'civil';
  const hiddenInput = document.getElementById('st-login-type');
  const idLabel = document.getElementById('st-id-label');
  const idInput = document.getElementById('st-sicil');
  const rankLabel = document.getElementById('st-rank-label');
  const rankInput = document.getElementById('st-rank');
  const civilBtn = document.getElementById('btn-type-civil');
  const corpBtn = document.getElementById('btn-type-corporate');

  if (hiddenInput) hiddenInput.value = normalized;

  if (normalized === 'civil') {
    if (idLabel) idLabel.textContent = '11 Haneli T.C. Kimlik No *';
    if (idInput) {
      idInput.placeholder = '11 haneli T.C. Kimlik Numaranız';
      idInput.maxLength = 11;
    }
    if (rankLabel) rankLabel.textContent = 'Unvan / Meslek (Opsiyonel)';
    if (rankInput) rankInput.placeholder = 'Örn: Öğrenci, Mühendis, Katılımcı...';
    civilBtn?.classList.add('bg-blue-900', 'text-white', 'border-blue-900');
    civilBtn?.classList.remove('bg-white', 'text-slate-700', 'border-slate-300');
    corpBtn?.classList.remove('bg-blue-900', 'text-white', 'border-blue-900');
    corpBtn?.classList.add('bg-white', 'text-slate-700', 'border-slate-300');
  } else {
    if (idLabel) idLabel.textContent = 'Kurumsal Sicil Numarası *';
    if (idInput) {
      idInput.placeholder = 'Örn: 2025-B.19';
      idInput.maxLength = 40;
    }
    if (rankLabel) rankLabel.textContent = 'Rütbe / Görev *';
    if (rankInput) rankInput.placeholder = 'Örn: Başkomiser, Uzman, Memur...';
    corpBtn?.classList.add('bg-blue-900', 'text-white', 'border-blue-900');
    corpBtn?.classList.remove('bg-white', 'text-slate-700', 'border-slate-300');
    civilBtn?.classList.remove('bg-blue-900', 'text-white', 'border-blue-900');
    civilBtn?.classList.add('bg-white', 'text-slate-700', 'border-slate-300');
  }
}

async function saveStudentProfile(event) {
  event.preventDefault();
  if (!sb && !initSupabaseClient()) {
    showToast('Supabase bağlantısı kurulmamış. Lütfen Bağlantı ayarlarını kontrol edin.', true);
    return;
  }

  const loginType = document.getElementById('st-login-type')?.value === 'corporate' ? 'corporate' : 'civil';
  const rawId = document.getElementById('st-sicil')?.value || '';
  const rank = (document.getElementById('st-rank')?.value || '').trim();
  const fullName = (document.getElementById('st-fullname')?.value || '').trim();
  const email = (document.getElementById('st-email')?.value || '').trim();
  const phone = (document.getElementById('st-phone')?.value || '').trim();
  const bio = (document.getElementById('st-bio')?.value || '').trim();

  if (!fullName) {
    showToast('Lütfen Ad Soyad bilgisini girin.', true);
    return;
  }

  if (loginType === 'corporate' && !rank) {
    showToast('Kurumsal (Sicil) girişi için Rütbe / Görev zorunludur.', true);
    return;
  }

  let identifier = '';
  if (loginType === 'civil') {
    const cleanTc = rawId.replace(/\D/g, '');
    if (!isValidTcKimlik(cleanTc)) {
      showToast('Geçerli bir 11 haneli T.C. Kimlik Numarası girin.', true);
      return;
    }
    identifier = cleanTc;
  } else {
    identifier = normalizeSicil(rawId);
    if (!identifier) {
      showToast('Geçerli bir Sicil Numarası girin.', true);
      return;
    }
  }

  try {
    let allowRecord = null;
    if (REQUIRE_ALLOWLIST) {
      const { data: allowedRows, error: allowErr } = await sb
        .from('allowed_students')
        .select('*')
        .eq('sicil_no', identifier)
        .limit(1);

      if (allowErr) throw allowErr;
      allowRecord = allowedRows?.[0] || null;

      if (!allowRecord) {
        showToast('Bu T.C. / Sicil numarası henüz izinli listede değil. İletişim / Başvuru ekranından talep gönderebilirsiniz.', true);
        return;
      }
    }

    const finalRank = rank || allowRecord?.rank || (loginType === 'civil' ? 'Sivil Katılımcı' : '');
    const finalName = fullName || allowRecord?.full_name || '';

    const payload = {
      sicil_no: identifier,
      full_name: finalName,
      rank: finalRank,
      user_type: loginType,
      email: email || allowRecord?.email || null,
      phone: phone || allowRecord?.phone || null,
      bio: bio || allowRecord?.bio || null
    };

    if (allowRecord) {
      await sb
        .from('allowed_students')
        .update({
          full_name: payload.full_name,
          rank: payload.rank,
          user_type: payload.user_type,
          email: payload.email,
          phone: payload.phone,
          bio: payload.bio
        })
        .eq('sicil_no', identifier);
    }

    student = {
      sicil_no: identifier,
      full_name: payload.full_name,
      rank: payload.rank,
      login_type: loginType,
      is_civil: loginType === 'civil',
      email: payload.email || '',
      phone: payload.phone || '',
      bio: payload.bio || ''
    };

    localStorage.setItem('msa_student', JSON.stringify(student));
    prefillSupportFormFromStudent();
    renderStudentBanner();
    closeStudentModal();
    showToast('Oturum ve profil bilgileriniz kaydedildi.');

    if (typeof renderCourses === 'function') renderCourses();
    if (typeof renderMyCertificates === 'function') renderMyCertificates();
  } catch (err) {
    console.error('Giriş/profil hatası:', err);
    showToast(err.message || 'Giriş sırasında bir hata oluştu.', true);
  }
}

function logoutStudent() {
  student = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();
  if (typeof renderMyCertificates === 'function') renderMyCertificates();
  if (typeof renderCourses === 'function') renderCourses();
  showToast('Kullanıcı oturumu kapatıldı.');
}

function prefillSupportFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('sup-name');
  const idEl = document.getElementById('sup-sicil');
  const rankEl = document.getElementById('sup-rank');
  const emailEl = document.getElementById('sup-email');
  const phoneEl = document.getElementById('sup-phone');
  const bioEl = document.getElementById('sup-bio');

  if (nameEl && !nameEl.value) nameEl.value = student.full_name || '';
  if (idEl && !idEl.value) idEl.value = student.sicil_no || '';
  if (rankEl && !rankEl.value) rankEl.value = student.rank || '';
  if (emailEl && !emailEl.value) emailEl.value = student.email || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = student.phone || '';
  if (bioEl && !bioEl.value) bioEl.value = student.bio || '';
}

function renderStudentBanner() {
  const el = document.getElementById('active-student-label');
  const sidebarEl = document.getElementById('sidebar-student-status');
  const topLoginBtn = document.getElementById('btn-student-login-top');
  const sidebarCertsBtn = document.getElementById('sidebar-my-certs-btn');
  const sidebarLogoutBtn = document.getElementById('sidebar-logout-btn');

  if (student) {
    const displayName = formatDisplayName(student);
    const idTag = student.is_civil ? `T.C.: ${student.sicil_no}` : `Sicil: ${student.sicil_no}`;
    const extra = [student.email, student.phone].filter(Boolean).join(' • ');

    if (el) {
      el.innerHTML = `<strong class="text-slate-900">${escapeHtml(displayName)}</strong> (${escapeHtml(idTag)})${extra ? ` <span class="text-slate-500">• ${escapeHtml(extra)}</span>` : ''}`;
    }
    if (sidebarEl) sidebarEl.textContent = `${displayName} • ${idTag}`;
    if (topLoginBtn) topLoginBtn.textContent = 'Profil / Bilgilerim';
    sidebarCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.remove('hidden');
  } else {
    if (el) el.textContent = 'Henüz giriş yapılmadı';
    if (sidebarEl) sidebarEl.textContent = 'Oturum kapalı';
    if (topLoginBtn) topLoginBtn.textContent = 'Kullanıcı Girişi / Profilim';
    sidebarCertsBtn?.classList.add('hidden');
    sidebarLogoutBtn?.classList.add('hidden');
  }
}

async function submitSupportMessage(event) {
  event.preventDefault();
  if (!sb && !initSupabaseClient()) {
    showToast('Supabase bağlantısı kurulmamış.', true);
    return;
  }

  const fullName = (document.getElementById('sup-name')?.value || '').trim();
  const sicilNo = normalizeSicil(document.getElementById('sup-sicil')?.value || '');
  const rank = (document.getElementById('sup-rank')?.value || '').trim();
  const email = (document.getElementById('sup-email')?.value || '').trim();
  const phone = (document.getElementById('sup-phone')?.value || '').trim();
  const bio = (document.getElementById('sup-bio')?.value || '').trim();
  const topic = (document.getElementById('sup-topic')?.value || 'Eğitim Başvurusu').trim();
  const message = (document.getElementById('sup-message')?.value || '').trim();

  if (!fullName || !message) {
    showToast('Lütfen Ad Soyad ve Mesaj / Başvuru Detayı alanlarını doldurun.', true);
    return;
  }

  try {
    const row = {
      full_name: fullName,
      sicil_no: sicilNo || null,
      rank: rank || null,
      email: email || null,
      phone: phone || null,
      bio: bio || null,
      topic,
      message,
      status: 'Bekliyor'
    };

    const { error } = await sb.from('support_messages').insert([row]);
    if (error) throw error;

    const tgText = [
      '📩 <b>Ms-school Yeni Başvuru / Mesaj</b>',
      `<b>Konu:</b> ${escapeHtml(topic)}`,
      `<b>Ad Soyad:</b> ${escapeHtml(fullName)}`,
      rank ? `<b>Rütbe / Unvan:</b> ${escapeHtml(rank)}` : '',
      sicilNo ? `<b>T.C. / Sicil:</b> ${escapeHtml(sicilNo)}` : '',
      email ? `<b>E-posta:</b> ${escapeHtml(email)}` : '',
      phone ? `<b>Telefon:</b> ${escapeHtml(phone)}` : '',
      bio ? `<b>Birim / Not:</b> ${escapeHtml(bio)}` : '',
      `<b>Mesaj / Gerekçe:</b> ${escapeHtml(message)}`
    ].filter(Boolean).join('\n');

    await notifyTelegram(tgText);

    document.getElementById('support-form')?.reset();
    prefillSupportFormFromStudent();
    showToast('Başvurunuz / mesajınız kaydedildi ve iletildi.');
  } catch (err) {
    console.error('Başvuru gönderme hatası:', err);
    showToast(err.message || 'Mesaj gönderilemedi.', true);
  }
              }
