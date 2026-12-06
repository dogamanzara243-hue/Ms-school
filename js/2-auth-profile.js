// =========================================================
// 2. KULLANICI GİRİŞİ (T.C. / SİCİL), PROFİL VE İZİN KONTROLÜ
// =========================================================

function isValidTurkishId(tcRaw) {
  const tc = String(tcRaw ?? '').replace(/\D/g, '');
  if (!/^[1-9]\d{10}$/.test(tc)) return false;

  const digits = tc.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];

  const tenthDigit = ((oddSum * 7) - evenSum) % 10;
  const normalizedTenth = tenthDigit < 0 ? tenthDigit + 10 : tenthDigit;
  if (normalizedTenth !== digits[9]) return false;

  const firstTenSum = digits.slice(0, 10).reduce((acc, n) => acc + n, 0);
  const eleventhDigit = firstTenSum % 10;
  return eleventhDigit === digits[10];
}

function detectLoginMode(rawIdentifier) {
  const trimmed = String(rawIdentifier ?? '').trim();
  const digitsOnly = trimmed.replace(/\D/g, '');

  if (/^\d{11}$/.test(trimmed) || (/^\d+$/.test(trimmed) && digitsOnly.length === 11)) {
    return {
      isCivilCandidate: true,
      loginType: 'civil',
      normalizedId: digitsOnly
    };
  }

  return {
    isCivilCandidate: false,
    loginType: 'corporate',
    normalizedId: normalizeSicil(trimmed)
  };
}

function openStudentLoginModal() {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;

  const idInput = document.getElementById('login-sicil');
  const nameInput = document.getElementById('login-fullname');
  const rankInput = document.getElementById('login-rank');

  if (student && idInput) {
    idInput.value = student.sicil_no || '';
  }
  if (student && nameInput) {
    nameInput.value = student.full_name || '';
  }
  if (student && rankInput) {
    rankInput.value = student.rank || '';
  }

  modal.classList.remove('hidden');
}

function closeStudentLoginModal() {
  document.getElementById('student-login-modal')?.classList.add('hidden');
}

async function submitStudentLogin(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const rawId = document.getElementById('login-sicil')?.value || '';
  const rawName = document.getElementById('login-fullname')?.value || '';
  const rawRank = document.getElementById('login-rank')?.value || '';

  const fullName = String(rawName).trim();
  const rank = String(rawRank).trim();
  const mode = detectLoginMode(rawId);

  if (!mode.normalizedId) {
    return showToast('Lütfen 11 haneli T.C. Kimlik Numaranızı veya Sicil Numaranızı girin.', true);
  }
  if (!fullName) {
    return showToast('Lütfen Ad Soyad bilgisini girin.', true);
  }

  if (mode.isCivilCandidate && !isValidTurkishId(mode.normalizedId)) {
    return showToast('Girilen 11 haneli T.C. Kimlik Numarası algoritma doğrulamasından geçemedi.', true);
  }

  let allowedRecord = null;
  if (typeof REQUIRE_ALLOWLIST !== 'undefined' && REQUIRE_ALLOWLIST) {
    if (!sb) {
      return showToast('İzin listesi kontrolü için Supabase bağlantısı gereklidir.', true);
    }

    const { data, error } = await sb
      .from('allowed_students')
      .select('*')
      .eq('sicil_no', mode.normalizedId)
      .maybeSingle();

    if (error) {
      return showToast('İzin listesi sorgulanamadı: ' + error.message, true);
    }
    if (!data) {
      return showToast(
        mode.loginType === 'civil'
          ? 'Bu T.C. Kimlik Numarası yetkili/izinli katılımcı listesinde bulunamadı.'
          : 'Bu Sicil Numarası izinli kullanıcı listesinde bulunamadı.',
        true
      );
    }
    allowedRecord = data;
  }

  const finalLoginType = allowedRecord?.login_type
    || (mode.loginType === 'civil' ? 'civil' : 'corporate');
  const isCivil = finalLoginType === 'civil';

  student = {
    sicil_no: mode.normalizedId,
    full_name: allowedRecord?.full_name || fullName,
    rank: allowedRecord?.rank || rank || (isCivil ? 'Sivil Katılımcı' : 'Kurumsal Personel'),
    login_type: finalLoginType,
    is_civil: isCivil,
    logged_in_at: new Date().toISOString()
  };

  localStorage.setItem('msa_student', JSON.stringify(student));
  closeStudentLoginModal();
  renderStudentBanner();

  if (typeof prefillContactFormFromStudent === 'function') {
    prefillContactFormFromStudent();
  }
  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  if (typeof currentCourse !== 'undefined' && currentCourse && typeof openCourseDetail === 'function') {
    await openCourseDetail(currentCourse.id);
  }
  if (typeof activeView !== 'undefined' && activeView === 'my-certs' && typeof loadMyCertificates === 'function') {
    await loadMyCertificates();
  }

  showToast(
    isCivil
      ? `Sivil giriş yapıldı: ${student.full_name} (T.C. doğrulandı)`
      : `Kurumsal giriş yapıldı: ${student.full_name} (${student.sicil_no})`
  );
}

function logoutStudent() {
  student = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();

  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  if (typeof currentCourse !== 'undefined' && currentCourse && typeof refreshCourseProgressState === 'function') {
    refreshCourseProgressState();
  }
  if (typeof activeView !== 'undefined' && activeView === 'my-certs' && typeof loadMyCertificates === 'function') {
    loadMyCertificates();
  }

  showToast('Oturum kapatıldı.');
}

function renderStudentBanner() {
  const banner = document.getElementById('student-session-banner');
  const nameEl = document.getElementById('student-banner-name');
  const metaEl = document.getElementById('student-banner-meta');
  const badgeEl = document.getElementById('student-type-badge');
  const loginBtn = document.getElementById('btn-open-student-login');
  const logoutBtn = document.getElementById('btn-logout-student');

  if (!student) {
    banner?.classList.add('hidden');
    loginBtn?.classList.remove('hidden');
    logoutBtn?.classList.add('hidden');
    return;
  }

  const isCivil = (student.login_type || (student.is_civil ? 'civil' : 'corporate')) === 'civil';
  banner?.classList.remove('hidden');
  loginBtn?.classList.add('hidden');
  logoutBtn?.classList.remove('hidden');

  if (nameEl) {
    nameEl.textContent = [student.rank, student.full_name].filter(Boolean).join(' ').trim() || student.full_name;
  }
  if (metaEl) {
    metaEl.textContent = isCivil
      ? `T.C. Kimlik No: ${student.sicil_no}`
      : `Sicil No: ${student.sicil_no}`;
  }
  if (badgeEl) {
    badgeEl.textContent = isCivil ? 'SİVİL (T.C.)' : 'KURUMSAL (SİCİL)';
    badgeEl.className = isCivil
      ? 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200'
      : 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200';
  }
}

async function verifyStudentStillAllowed() {
  if (!sb || !student || !student.sicil_no) return;
  if (typeof REQUIRE_ALLOWLIST !== 'undefined' && !REQUIRE_ALLOWLIST) return;

  const { data, error } = await sb
    .from('allowed_students')
    .select('sicil_no, full_name, rank, login_type')
    .eq('sicil_no', normalizeSicil(student.sicil_no))
    .maybeSingle();

  if (error) return;
  if (!data) {
    student = null;
    localStorage.removeItem('msa_student');
    renderStudentBanner();
    showToast('İzin listeniz güncellendiği için oturumunuz sonlandırıldı.', true);
  }
}
