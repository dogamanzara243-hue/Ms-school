// =========================================================
// 4. SINAV, SERTİFİKA / KATILIM BELGESİ VE DOĞRULAMA
// =========================================================

function openQuizModal() {
  if (!currentQuiz.length) return showToast('Sınav sorusu bulunamadı.', true);
  const usedAttempts = currentProgress?.quiz_attempts || 0;
  const maxAttempts = currentCourse.max_quiz_attempts || 3;
  if (!currentProgress?.passed && usedAttempts >= maxAttempts) {
    return showToast(`Maksimum sınav hakkınıza (${maxAttempts}) ulaştınız.`, true);
  }
  const form = document.getElementById('quiz-form');
  form.innerHTML = currentQuiz.map((q, i) => `
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
      <div class="font-bold text-sm text-slate-900">${i + 1}. ${escapeHtml(q.question_text)}</div>
      ${['A', 'B', 'C', 'D'].map(opt => `
        <label class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input type="radio" name="q_${q.id}" value="${opt}" required />
          <span><strong>${opt})</strong> ${escapeHtml(q['option_' + opt.toLowerCase()])}</span>
        </label>
      `).join('')}
    </div>
  `).join('');
  document.getElementById('quiz-modal')?.classList.remove('hidden');
}

function closeQuizModal() {
  document.getElementById('quiz-modal')?.classList.add('hidden');
}

async function submitQuiz(e) {
  e.preventDefault();
  let correctCount = 0;
  currentQuiz.forEach(q => {
    const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
    if (checked && checked.value === q.correct_option) correctCount++;
  });
  const score = Math.round((correctCount / currentQuiz.length) * 100);
  const passed = score >= currentCourse.pass_score;
  const nextAttempt = (currentProgress?.quiz_attempts || 0) + 1;
  const displayName = formatDisplayName(student);

  await sb.from('user_progress').update({
    quiz_score: score,
    quiz_attempts: nextAttempt,
    passed,
    updated_at: new Date().toISOString()
  }).eq('id', currentProgress.id);

  closeQuizModal();

  if (!passed) {
    showToast(`Sınav puanınız: ${score}. Geçme notu (${currentCourse.pass_score}) sağlanamadı.`, true);
    notifyTelegram(`❌ Sınav Geçilemedi\nKatılımcı: ${displayName} (${student.sicil_no})\nKurs: ${currentCourse.title}\nPuan: ${score} (Deneme: ${nextAttempt})`);
    selectCourse(currentCourse.id);
    return;
  }

  const certNo = `MSA/${new Date().getFullYear()}-${Math.floor(10000000 + Math.random() * 90000000)}`;
  const today = todayISO();
  const startDate = currentProgress.started_at || today;
  const docType = currentCourse.document_type || 'Eğitim Sertifikası';
  const cleanSicil = normalizeSicil(student.sicil_no);

  const { data: certRow, error } = await sb.from('certificates').upsert({
    cert_number: certNo,
    sicil_no: cleanSicil,
    full_name: displayName,
    course_id: currentCourse.id,
    course_title: `${currentCourse.title} (${docType})`,
    start_date: startDate,
    end_date: today,
    issue_date: today,
    validity_period: currentCourse.validity_period || '3 Yıl',
    signatory_name: currentCourse.signatory_name || 'Ms-Academia Yönetimi',
    authority_title: currentCourse.authority_title || 'Eğitim Koordinatörlüğü',
    is_valid: true
  }, { onConflict: 'cert_number' }).select().single();

  if (error) return showToast('Belge oluşturulamadı: ' + error.message, true);
  showToast(`Tebrikler! ${score} puan ile ${docType} oluşturuldu.`);
  notifyTelegram(`🏆 Belge Oluşturuldu!\nKatılımcı: ${displayName} (Sicil: ${cleanSicil})\nKurs: ${currentCourse.title}\nBelge Türü: ${docType}\nBelge No: ${certNo}\nPuan: ${score}`);
  renderCertModal(certRow, currentCourse);
  selectCourse(currentCourse.id);
}

async function openCertificateForCurrentCourse() {
  const cleanSicil = normalizeSicil(student.sicil_no);
  const { data } = await sb.from('certificates')
    .select('*')
    .eq('sicil_no', cleanSicil)
    .eq('course_id', currentCourse.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return showToast('Belge bulunamadı.', true);
  renderCertModal(data, currentCourse);
}

async function loadMyCertificates() {
  const box = document.getElementById('my-certs-list');
  if (!box) return;
  if (!student) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
      Belgelerinizi görüntülemek için önce <button onclick="openStudentModal()" class="underline font-bold">Kullanıcı Girişi</button> yapmalısınız.
    </div>`;
    return;
  }
  if (!initSupabase()) return;
  const cleanSicil = normalizeSicil(student.sicil_no);
  const { data, error } = await sb.from('certificates')
    .select('*')
    .eq('sicil_no', cleanSicil)
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-red-700">Belgeler yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }
  const list = data || [];
  if (!list.length) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
      Henüz adınıza düzenlenmiş bir sertifika veya katılım belgesi bulunmuyor.
    </div>`;
    return;
  }
  box.innerHTML = list.map(cert => `
    <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div>
        <div class="font-bold text-slate-900">${escapeHtml(cert.course_title)}</div>
        <div class="text-xs text-slate-600">Belge No: <strong>${escapeHtml(cert.cert_number)}</strong> • Tarih: ${formatDateTR(cert.issue_date)}</div>
      </div>
      <button onclick="openCertById('${cert.id}')" class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
        <i class="fa-solid fa-eye mr-1"></i>Görüntüle / Yazdır
      </button>
    </div>
  `).join('');
}

async function openCertById(certId) {
  const { data: cert } = await sb.from('certificates').select('*').eq('id', certId).maybeSingle();
  if (!cert) return showToast('Belge bulunamadı.', true);
  const matchedCourse = courses.find(c => c.id === cert.course_id) || null;
  renderCertModal(cert, matchedCourse);
}

function buildVerifyUrl(certNumber) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?belge=${encodeURIComponent(certNumber)}`;
}

function renderCertModal(cert, courseObj = null) {
  const docType = courseObj?.document_type || 'Eğitim Sertifikası';
  const isParticipation = docType.toLowerCase().includes('katılım');
  const heading = (courseObj?.cert_heading && courseObj.cert_heading.trim())
    ? courseObj.cert_heading.trim().toUpperCase()
    : (isParticipation ? 'KATILIM BELGESİ' : 'EĞİTİM SERTİFİKASI');

  const cleanTitle = courseObj?.title || cert.course_title;
  const dateRange = `${formatDateTR(cert.start_date)} - ${formatDateTR(cert.end_date)}`;

  let statement = '';
  if (courseObj?.cert_body_template && courseObj.cert_body_template.trim()) {
    statement = escapeHtml(courseObj.cert_body_template.trim())
      .replace(/\{TARIH\}/g, `<strong>${dateRange}</strong>`)
      .replace(/\{EGITIM_ADI\}/g, `<strong>${escapeHtml(cleanTitle)}</strong>`)
      .replace(/\{AD_SOYAD\}/g, `<strong>${escapeHtml(cert.full_name)}</strong>`);
  } else {
    statement = isParticipation
      ? `<span class="font-semibold">${dateRange}</span> tarihleri arasında Ms-Academia bünyesinde düzenlenen <strong>${escapeHtml(cleanTitle)}</strong> programına katılarak ders ve değerlendirme sürecini tamamlamıştır.`
      : `<span class="font-semibold">${dateRange}</span> tarihleri arasında Ms-Academia bünyesinde düzenlenen <strong>${escapeHtml(cleanTitle)}</strong> Eğitimini başarı ile tamamlayarak sertifika almaya hak kazanmıştır.`;
  }

  document.getElementById('cert-org-top-val').textContent = courseObj?.cert_org_top || 'Ms-Academia';
  document.getElementById('cert-org-sub-val').textContent = courseObj?.cert_org_sub || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  document.getElementById('cert-modal-header-title').textContent = `${courseObj?.cert_org_top || 'Ms-Academia'} — ${heading}`;
  document.getElementById('cert-doc-heading').textContent = heading;
  document.getElementById('cert-no-val').textContent = cert.cert_number;
  document.getElementById('cert-sicil-val').textContent = cert.sicil_no || '';
  document.getElementById('cert-issue-val').textContent = formatDateTR(cert.issue_date);
  document.getElementById('cert-validity-val').textContent = courseObj?.validity_period || cert.validity_period || '3 Yıl';
  document.getElementById('cert-name-val').textContent = cert.full_name;
  document.getElementById('cert-statement-text').innerHTML = statement;
  document.getElementById('cert-signer-val').textContent = courseObj?.signatory_name || cert.signatory_name || 'Ms-Academia Yönetimi';
  document.getElementById('cert-auth-val').textContent = courseObj?.authority_title || cert.authority_title || 'Eğitim Koordinatörlüğü';
  document.getElementById('cert-sig-script').textContent = courseObj?.signatory_name || cert.signatory_name || 'Ms-Academia';

  const verifyUrl = buildVerifyUrl(cert.cert_number);
  document.getElementById('cert-qr-img').src =
    `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(verifyUrl)}`;
  document.getElementById('cert-qr-code-label').textContent = cert.cert_number;

  document.getElementById('cert-modal')?.classList.remove('hidden');
}

function closeCertModal() {
  document.getElementById('cert-modal')?.classList.add('hidden');
}

async function verifyCertificateByCode(code) {
  if (!initSupabase()) return;
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;
  document.getElementById('verify-cert-input').value = cleanCode;
  document.getElementById('home-hero')?.classList.add('hidden');
  switchTab('verify');

  const box = document.getElementById('verify-result-box');
  const { data } = await sb.from('certificates').select('*').ilike('cert_number', cleanCode).maybeSingle();

  box.classList.remove('hidden');
  if (!data || !data.is_valid) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
      Bu belge numarasına ait geçerli bir Ms-Academia belgesi bulunamadı.
    </div>`;
    return;
  }
  box.innerHTML = `
    <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm space-y-1.5">
      <div class="font-extrabold text-emerald-800"><i class="fa-solid fa-circle-check mr-1"></i>Ms-Academia BELGESİ GEÇERLİDİR</div>
      <div><strong>Belge No:</strong> ${escapeHtml(data.cert_number)}</div>
      <div><strong>Katılımcı:</strong> ${escapeHtml(data.full_name)}${data.sicil_no ? ' (Sicil: ' + escapeHtml(data.sicil_no) + ')' : ''}</div>
      <div><strong>Program:</strong> ${escapeHtml(data.course_title)}</div>
      <div><strong>Tarih Aralığı:</strong> ${formatDateTR(data.start_date)} - ${formatDateTR(data.end_date)}</div>
      <div><strong>Veriliş / Geçerlilik:</strong> ${formatDateTR(data.issue_date)} (${escapeHtml(data.validity_period)})</div>
    </div>
  `;
}

async function verifyCertificate(e) {
  e.preventDefault();
  await verifyCertificateByCode(document.getElementById('verify-cert-input').value);
    }
