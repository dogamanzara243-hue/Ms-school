// =========================================================
// 4. SINAV, SERTİFİKA / BELGE ÜRETİMİ VE DOĞRULAMA
// =========================================================

function openQuizModal() {
  if (!currentCourse) return;
  if (!student?.sicil_no) {
    showToast('Sınava girmek için önce kullanıcı girişi yapın.', true);
    openStudentModal();
    return;
  }

  const access = checkCourseAudienceAccess(currentCourse);
  if (!access.allowed) {
    showToast(access.reason, true);
    return;
  }

  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  if (currentLessons.length > 0 && completedIds.length < currentLessons.length) {
    showToast('Sınava girebilmek için tüm dersleri tamamlamalısınız.', true);
    return;
  }

  if (!currentQuiz.length) {
    showToast('Bu eğitim için henüz sınav sorusu tanımlanmamış.', true);
    return;
  }

  const maxAttempts = Number(currentCourse.max_attempts || 3);
  const usedAttempts = Number(currentProgress?.attempts_used || 0);
  if (usedAttempts >= maxAttempts && !currentProgress?.passed) {
    showToast(`Sınav hakkınız (${maxAttempts} hak) doldu. Yönetici ile iletişime geçin.`, true);
    return;
  }

  document.getElementById('quiz-course-title').textContent = `${currentCourse.title} — Değerlendirme Sınavı`;
  document.getElementById('quiz-pass-info').textContent =
    `Geçme Notu: %${Number(currentCourse.passing_score || 70)} • Kullanılan Hak: ${usedAttempts} / ${maxAttempts}`;

  const container = document.getElementById('quiz-questions-container');
  container.innerHTML = currentQuiz.map((q, idx) => {
    const opts = [
      { key: 'A', text: q.option_a },
      { key: 'B', text: q.option_b },
      { key: 'C', text: q.option_c },
      { key: 'D', text: q.option_d }
    ].filter(o => o.text);

    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
        <div class="text-xs sm:text-sm font-extrabold text-slate-900">${idx + 1}. ${escapeHtml(q.question)}</div>
        <div class="space-y-1.5">
          ${opts.map(o => `
            <label class="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-blue-400 text-xs sm:text-sm">
              <input type="radio" name="q_${escapeHtml(q.id)}" value="${o.key}" required class="accent-blue-900" />
              <span class="font-bold text-slate-700">${o.key})</span>
              <span class="text-slate-800">${escapeHtml(o.text)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('quiz-modal')?.classList.remove('hidden');
}

function closeQuizModal() {
  document.getElementById('quiz-modal')?.classList.add('hidden');
}

function generateCertificateCode() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `MSB-${year}-${rand}`;
}

async function submitQuiz(event) {
  event.preventDefault();
  if (!currentCourse || !currentQuiz.length || !student?.sicil_no) return;

  let correctCount = 0;
  currentQuiz.forEach(q => {
    const checked = document.querySelector(`input[name="q_${CSS.escape(String(q.id))}"]:checked`);
    if (checked && checked.value === String(q.correct_option || '').trim().toUpperCase()) {
      correctCount += 1;
    }
  });

  const score = Math.round((correctCount / currentQuiz.length) * 100);
  const passingScore = Number(currentCourse.passing_score || 70);
  const passedNow = score >= passingScore;

  try {
    let prog = currentProgress || await ensureUserProgressRow(currentCourse);
    if (!prog) throw new Error('İlerleme kaydı bulunamadı.');

    const nextAttempts = Number(prog.attempts_used || 0) + 1;
    const bestScore = Math.max(Number(prog.best_score || 0), score);
    const totalPassed = Boolean(prog.passed) || passedNow;

    let certNo = prog.certificate_no || null;
    let issuedAt = prog.issued_at || null;
    let expiresAt = prog.expires_at || null;

    if (totalPassed && !certNo) {
      certNo = generateCertificateCode();
      const now = new Date();
      issuedAt = now.toISOString();
      const days = Number(currentCourse.validity_days || 365);
      expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    const { data: updated, error } = await sb
      .from('user_progress')
      .update({
        full_name: student.full_name,
        rank: student.rank || prog.rank || null,
        attempts_used: nextAttempts,
        best_score: bestScore,
        passed: totalPassed,
        certificate_no: certNo,
        issued_at: issuedAt,
        expires_at: expiresAt,
        is_valid: true,
        updated_at: new Date().toISOString()
      })
      .eq('id', prog.id)
      .select()
      .single();

    if (error) throw error;
    currentProgress = updated;
    closeQuizModal();

    if (totalPassed) {
      showToast(`Tebrikler! Sınav puanınız: %${score}. Belgeniz oluşturuldu.`);
      await openCourseDetail(currentCourse.id);
      if (certNo) openCertificateModalByProgress(updated, currentCourse);
    } else {
      const left = Math.max(0, Number(currentCourse.max_attempts || 3) - nextAttempts);
      showToast(`Puanınız: %${score} (Geçme notu: %${passingScore}). Kalan sınav hakkı: ${left}`, true);
      await openCourseDetail(currentCourse.id);
    }
  } catch (err) {
    console.error('Sınav değerlendirme hatası:', err);
    showToast(err.message || 'Sınav kaydedilirken hata oluştu.', true);
  }
}

function formatShortDate(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
  return d.toLocaleDateString('tr-TR');
}

function buildVerifyUrl(certNo) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?cert=${encodeURIComponent(certNo)}`;
}

function renderCertificateTemplate(prog, course) {
  const displayName = formatDisplayName({ full_name: prog.full_name, rank: prog.rank }) || prog.full_name || '';
  const courseTitle = course?.title || 'Eğitim Programı';
  const issueDateStr = formatShortDate(prog.issued_at || prog.updated_at);
  const validDateStr = formatShortDate(prog.expires_at);
  const scoreVal = `%${Number(prog.best_score || 0)}`;
  const certNo = prog.certificate_no || '';

  const defaultBody = '{AD_SOYAD}, "{EGITIM_ADI}" eğitim programını {PUAN} başarı puanıyla tamamlayarak bu belgeyi almaya hak kazanmıştır.';
  const rawTemplate = (course?.cert_body_template || '').trim() || defaultBody;

  const bodyText = rawTemplate
    .replace(/\{AD_SOYAD\}/g, displayName)
    .replace(/\{EGITIM_ADI\}/g, courseTitle)
    .replace(/\{TARIH\}/g, issueDateStr)
    .replace(/\{PUAN\}/g, scoreVal)
    .replace(/\{BELGE_NO\}/g, certNo);

  document.getElementById('cert-org-top').textContent = (course?.cert_header || 'Ms-school').trim();
  document.getElementById('cert-org-sub').textContent = (course?.cert_subheader || 'EĞİTİM VE BELGELENDİRME MERKEZİ').trim();
  document.getElementById('cert-doc-no').textContent = certNo;
  document.getElementById('cert-id-no').textContent = prog.sicil_no || '';
  document.getElementById('cert-issued-date').textContent = issueDateStr;
  document.getElementById('cert-valid-until').textContent = validDateStr;
  document.getElementById('cert-heading').textContent = (course?.cert_main_title || course?.certificate_type || 'EĞİTİM SERTİFİKASI').trim().toUpperCase();
  document.getElementById('cert-recipient-name').textContent = displayName;
  document.getElementById('cert-body-text').textContent = bodyText;
  document.getElementById('cert-signer-name').textContent = (course?.cert_signer_name || 'Ms-school Eğitim Kurulu').trim();
  document.getElementById('cert-authority-title').textContent = (course?.cert_signer_title || 'Eğitim Koordinatörlüğü').trim();

  const verifyUrl = buildVerifyUrl(certNo);
  const linkEl = document.getElementById('cert-verify-link');
  if (linkEl) {
    linkEl.href = verifyUrl;
    linkEl.textContent = verifyUrl;
  }

  const qrImg = document.getElementById('cert-qr-img');
  if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(verifyUrl)}`;
  }
}

function openCertificateModalByProgress(prog, course) {
  if (!prog?.certificate_no) return;
  if (prog.is_valid === false) {
    showToast('Bu belge iptal edilmiş durumdadır.', true);
    return;
  }
  renderCertificateTemplate(prog, course);
  document.getElementById('certificate-modal')?.classList.remove('hidden');
}

function closeCertificateModal() {
  document.getElementById('certificate-modal')?.classList.add('hidden');
}

async function openCourseCertificate(courseId) {
  if (!sb && !initSupabaseClient()) return;
  if (!student?.sicil_no) {
    showToast('Belgenizi görüntülemek için önce kullanıcı girişi yapın.', true);
    openStudentModal();
    return;
  }

  const prog = await fetchUserProgress(courseId);
  const course = courses.find(c => String(c.id) === String(courseId)) || currentCourse;
  if (!prog || !prog.passed || !prog.certificate_no) {
    showToast('Bu eğitime ait onaylanmış belgeniz henüz bulunmuyor.', true);
    return;
  }
  openCertificateModalByProgress(prog, course);
}

async function renderMyCertificates() {
  const wrap = document.getElementById('my-certs-list');
  if (!wrap) return;

  if (!student?.sicil_no) {
    wrap.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
      Belgelerinizi görüntülemek için önce <button type="button" onclick="openStudentModal()" class="text-blue-900 font-bold underline">Kullanıcı Girişi</button> yapın.
    </div>`;
    return;
  }

  if (!sb && !initSupabaseClient()) return;

  const { data, error } = await sb
    .from('user_progress')
    .select('*')
    .eq('sicil_no', student.sicil_no)
    .eq('passed', true)
    .order('issued_at', { ascending: false });

  if (error) {
    wrap.innerHTML = `<div class="bg-white rounded-2xl border border-red-200 p-6 text-sm text-red-700">Belgeler yüklenemedi.</div>`;
    return;
  }

  const certs = (data || []).filter(r => r.certificate_no);
  if (!certs.length) {
    wrap.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
      Henüz tamamlanmış eğitiminize ait belge bulunmuyor.
    </div>`;
    return;
  }

  wrap.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${certs.map(item => {
    const course = courses.find(c => String(c.id) === String(item.course_id));
    const isValid = item.is_valid !== false;
    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-xs font-bold text-blue-900">${escapeHtml(item.certificate_no)}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              isValid ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
            }">${isValid ? 'Geçerli' : 'İptal Edildi'}</span>
          </div>
          <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(course?.title || 'Eğitim Programı')}</h3>
          <div class="text-xs text-slate-500">
            Puan: <strong>%${Number(item.best_score || 0)}</strong> • Tarih: <strong>${escapeHtml(formatShortDate(item.issued_at))}</strong>
          </div>
        </div>
        <div class="flex justify-end">
          <button type="button" ${!isValid ? 'disabled' : ''} onclick="openCourseCertificate('${escapeJs(item.course_id)}')" class="px-4 py-2 rounded-xl text-xs font-extrabold ${
            isValid ? 'bg-blue-900 hover:bg-blue-800 text-white' : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }">Belgeyi Aç / Yazdır</button>
        </div>
      </div>
    `;
  }).join('')}</div>`;
}

async function verifyCertificate(eventOrCode) {
  if (eventOrCode && typeof eventOrCode.preventDefault === 'function') {
    eventOrCode.preventDefault();
  }
  if (!sb && !initSupabaseClient()) return;

  const rawInput = typeof eventOrCode === 'string'
    ? eventOrCode
    : (document.getElementById('verify-cert-input')?.value || '');
  const certNo = normalizeSicil(rawInput);

  const box = document.getElementById('verify-result-box');
  if (!box) return;

  if (!certNo) {
    box.className = 'p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm font-semibold text-amber-900';
    box.textContent = 'Lütfen geçerli bir belge numarası girin.';
    box.classList.remove('hidden');
    return;
  }

  const { data, error } = await sb
    .from('user_progress')
    .select('*')
    .eq('certificate_no', certNo)
    .limit(1);

  if (error || !data?.length) {
    box.className = 'p-4 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm font-semibold text-red-900';
    box.textContent = `"${certNo}" numaralı belge sistem kayıtlarında bulunamadı.`;
    box.classList.remove('hidden');
    return;
  }

  const row = data[0];
  const course = courses.find(c => String(c.id) === String(row.course_id));
  const isValid = row.is_valid !== false && Boolean(row.passed);
  const expired = row.expires_at ? new Date(row.expires_at).getTime() < Date.now() : false;
  const activeOk = isValid && !expired;

  box.className = `p-5 rounded-2xl border space-y-2 text-xs sm:text-sm ${
    activeOk ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-red-50 border-red-200 text-red-950'
  }`;

  box.innerHTML = `
    <div class="font-extrabold text-base">${activeOk ? '✓ Belge Geçerli ve Doğrulandı' : '✕ Belge Geçersiz / Süresi Dolmuş'}</div>
    <div><strong>Belge Sahibi:</strong> ${escapeHtml(formatDisplayName({ full_name: row.full_name, rank: row.rank }))} (${escapeHtml(row.sicil_no)})</div>
    <div><strong>Eğitim:</strong> ${escapeHtml(course?.title || 'Eğitim Programı')}</div>
    <div><strong>Başarı Puanı:</strong> %${Number(row.best_score || 0)}</div>
    <div><strong>Veriliş Tarihi:</strong> ${escapeHtml(formatShortDate(row.issued_at))} • <strong>Son Geçerlilik:</strong> ${escapeHtml(formatShortDate(row.expires_at))}</div>
  `;
  box.classList.remove('hidden');
    }
