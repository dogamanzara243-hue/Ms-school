// =========================================================
// 3. KATALOG, SİVİL/KURUMSAL ERİŞİM VE DERS ODASI
// =========================================================

let selectedCategory = 'ALL';
let currentQuiz = [];
let currentLesson = null;
let lessonTimerInterval = null;
let lessonElapsedSec = 0;

function getAudienceMeta(audienceType) {
  switch (audienceType) {
    case 'civil':
      return {
        label: 'Sivil (T.C.)',
        badgeClass: 'bg-sky-100 text-sky-900 border border-sky-200'
      };
    case 'corporate':
      return {
        label: 'Kurumsal (Sicil)',
        badgeClass: 'bg-indigo-100 text-indigo-900 border border-indigo-200'
      };
    default:
      return {
        label: 'Herkese Açık',
        badgeClass: 'bg-emerald-100 text-emerald-900 border border-emerald-200'
      };
  }
}

function checkCourseAudienceAccess(course) {
  const audience = course?.audience_type || 'all';
  if (audience === 'all') {
    return { allowed: true, reason: '' };
  }
  if (!student) {
    return {
      allowed: false,
      reason: audience === 'civil'
        ? 'Bu eğitim Sivil (T.C. Kimlik No) katılımcılara özeldir. Devam etmek için lütfen giriş yapın.'
        : 'Bu eğitim Kurumsal (Sicil No) kullanıcılarına özeldir. Devam etmek için lütfen giriş yapın.'
    };
  }

  const userType = student.login_type || (student.is_civil ? 'civil' : 'corporate');
  if (audience === 'civil' && userType !== 'civil') {
    return {
      allowed: false,
      reason: 'Bu eğitim yalnızca Sivil (T.C. Kimlik No) oturumu ile açılabilir.'
    };
  }
  if (audience === 'corporate' && userType !== 'corporate') {
    return {
      allowed: false,
      reason: 'Bu eğitim yalnızca Kurumsal (Sicil No) oturumu ile açılabilir.'
    };
  }
  return { allowed: true, reason: '' };
}

async function loadCategoriesAndCourses() {
  if (!sb && !initSupabaseClient()) return;

  try {
    const [catRes, courseRes] = await Promise.all([
      sb.from('categories').select('*').order('name', { ascending: true }),
      sb.from('courses').select('*').order('created_at', { ascending: false })
    ]);

    if (catRes.error) throw catRes.error;
    if (courseRes.error) throw courseRes.error;

    categories = catRes.data || [];
    courses = courseRes.data || [];

    renderCategoryChips();
    renderCourses();
    if (typeof populateAdminCourseSelects === 'function') {
      populateAdminCourseSelects();
    }
  } catch (err) {
    console.error('Kategori ve eğitim yükleme hatası:', err);
    showToast('Eğitim kataloğu yüklenirken hata oluştu.', true);
  }
}

function renderCategoryChips() {
  const bar = document.getElementById('category-filter-bar');
  const wrap = document.getElementById('category-chips');
  if (!bar || !wrap) return;

  const uniqueNames = Array.from(new Set([
    ...categories.map(c => c.name),
    ...courses.map(c => c.category || 'Genel')
  ].filter(Boolean)));

  if (!uniqueNames.length && !courses.length) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const allBtn = `<button type="button" onclick="selectCategoryFilter('ALL')" class="px-3 py-1.5 rounded-full text-xs font-bold transition ${
    selectedCategory === 'ALL' ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
  }">Tümü (${courses.length})</button>`;

  const catBtns = uniqueNames.map(name => {
    const count = courses.filter(c => (c.category || 'Genel') === name).length;
    const active = selectedCategory === name;
    return `<button type="button" onclick="selectCategoryFilter('${escapeJs(name)}')" class="px-3 py-1.5 rounded-full text-xs font-bold transition ${
      active ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
    }">${escapeHtml(name)} (${count})</button>`;
  }).join('');

  wrap.innerHTML = allBtn + catBtns;
}

function selectCategoryFilter(catName) {
  selectedCategory = catName || 'ALL';
  renderCategoryChips();
  renderCourses();
}

function resetCategoryFilter() {
  selectCategoryFilter('ALL');
}

function renderCourses() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  const filtered = selectedCategory === 'ALL'
    ? courses
    : courses.filter(c => (c.category || 'Genel') === selectedCategory);

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
      Bu kategoride henüz yayınlanmış eğitim bulunmuyor.
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map(course => {
    const aud = getAudienceMeta(course.audience_type);
    const access = checkCourseAudienceAccess(course);
    const coverHtml = course.cover_image_url
      ? `<img src="${escapeHtml(course.cover_image_url)}" alt="${escapeHtml(course.title)}" class="w-full h-44 object-cover" />`
      : `<div class="w-full h-44 bg-gradient-to-br from-slate-800 to-blue-950 flex items-center justify-center text-white/80 text-xs font-bold tracking-wider uppercase">Ms-school Eğitim</div>`;

    return `
      <article class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between">
        <div>
          ${coverHtml}
          <div class="p-5 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold text-slate-500">${escapeHtml(course.category || 'Genel')}</span>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${aud.badgeClass}">${escapeHtml(aud.label)}</span>
            </div>
            <h3 class="font-extrabold text-base text-slate-900 line-clamp-2">${escapeHtml(course.title)}</h3>
            <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(course.description || '')}</p>
          </div>
        </div>
        <div class="px-5 pb-5 pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
          <span class="text-[11px] font-semibold text-slate-500">
            Kota: ${Number(course.daily_limit || 2)}/gün • Geçme: %${Number(course.passing_score || 70)}
          </span>
          <button type="button" onclick="openCourseDetail('${escapeJs(course.id)}')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold transition ${
            access.allowed
              ? 'bg-blue-900 hover:bg-blue-800 text-white'
              : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
          }">
            ${access.allowed ? 'İncele' : 'Kısıtlı'}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

async function fetchUserProgress(courseId) {
  if (!sb || !student?.sicil_no || !courseId) return null;
  const { data, error } = await sb
    .from('user_progress')
    .select('*')
    .eq('course_id', courseId)
    .eq('sicil_no', student.sicil_no)
    .limit(1);

  if (error) {
    console.warn('İlerleme okuma hatası:', error.message);
    return null;
  }
  return data?.[0] || null;
}

async function ensureUserProgressRow(course) {
  if (!sb || !student?.sicil_no || !course?.id) return null;
  const existing = await fetchUserProgress(course.id);
  if (existing) return existing;

  const { data, error } = await sb
    .from('user_progress')
    .insert([{
      course_id: course.id,
      sicil_no: student.sicil_no,
      full_name: student.full_name,
      rank: student.rank || null,
      email: student.email || null,
      phone: student.phone || null,
      bio: student.bio || null,
      completed_lessons: [],
      daily_date: todayISO(),
      daily_count: 0,
      attempts_used: 0,
      best_score: 0,
      passed: false,
      is_valid: true
    }])
    .select()
    .single();

  if (error) {
    console.warn('İlerleme kaydı oluşturma hatası:', error.message);
    return null;
  }
  return data;
}

async function openCourseDetail(courseId) {
  const course = courses.find(c => String(c.id) === String(courseId));
  if (!course) return;

  currentCourse = course;
  document.getElementById('courses-grid')?.classList.add('hidden');
  document.getElementById('category-filter-bar')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.remove('hidden');

  const cover = document.getElementById('detail-cover');
  if (cover) {
    if (course.cover_image_url) {
      cover.src = course.cover_image_url;
      cover.alt = course.title;
      cover.classList.remove('hidden');
    } else {
      cover.classList.add('hidden');
    }
  }

  const aud = getAudienceMeta(course.audience_type);
  const audBadge = document.getElementById('detail-audience');
  if (audBadge) {
    audBadge.textContent = aud.label;
    audBadge.className = `px-2.5 py-0.5 rounded-full text-xs font-bold ${aud.badgeClass}`;
  }

  document.getElementById('detail-title').textContent = course.title || '';
  document.getElementById('detail-desc').textContent = course.description || '';
  document.getElementById('detail-category').textContent = course.category || 'Genel';
  document.getElementById('detail-doctype').textContent = course.certificate_type || 'Katılım Belgesi';
  document.getElementById('detail-limit').textContent = `${Number(course.daily_limit || 2)} Ders / Gün`;
  document.getElementById('detail-pass').textContent = `%${Number(course.passing_score || 70)}`;
  document.getElementById('detail-attempts').textContent = `${Number(course.max_attempts || 3)} Hak`;
  document.getElementById('detail-validity').textContent = `${Number(course.validity_days || 365)} Gün`;

  const [lessonsRes, quizRes] = await Promise.all([
    sb.from('lessons').select('*').eq('course_id', course.id).order('order_no', { ascending: true }),
    sb.from('quiz_questions').select('*').eq('course_id', course.id).order('created_at', { ascending: true })
  ]);

  currentLessons = lessonsRes.data || [];
  currentQuiz = quizRes.data || [];
  currentProgress = await fetchUserProgress(course.id);

  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const todayStr = todayISO();
  const todayCount = currentProgress?.daily_date === todayStr ? Number(currentProgress?.daily_count || 0) : 0;
  const dailyLimit = Number(course.daily_limit || 2);
  const quotaReached = todayCount >= dailyLimit;

  document.getElementById('detail-completed-count').textContent = `${completedIds.length} / ${currentLessons.length}`;
  document.getElementById('detail-today-count').textContent = `${todayCount} / ${dailyLimit}`;

  const gateNotice = document.getElementById('audience-gate-notice');
  const limitNotice = document.getElementById('daily-limit-notice');
  const startBtn = document.getElementById('btn-start-classroom');
  const quizBtn = document.getElementById('btn-open-quiz');
  const certBtn = document.getElementById('btn-open-cert');

  const access = checkCourseAudienceAccess(course);
  if (!access.allowed) {
    gateNotice.textContent = access.reason;
    gateNotice.classList.remove('hidden');
  } else {
    gateNotice.classList.add('hidden');
  }

  if (quotaReached && completedIds.length < currentLessons.length) {
    limitNotice?.classList.remove('hidden');
  } else {
    limitNotice?.classList.add('hidden');
  }

  if (startBtn) {
    startBtn.disabled = !access.allowed || !currentLessons.length;
    startBtn.classList.toggle('opacity-50', startBtn.disabled);
  }

  const allLessonsDone = currentLessons.length > 0 && completedIds.length >= currentLessons.length;
  if (quizBtn) {
    if (access.allowed && allLessonsDone && currentQuiz.length > 0 && !currentProgress?.passed) {
      quizBtn.classList.remove('hidden');
    } else {
      quizBtn.classList.add('hidden');
    }
  }

  if (certBtn) {
    if (access.allowed && currentProgress?.passed && currentProgress?.certificate_no && currentProgress?.is_valid !== false) {
      certBtn.classList.remove('hidden');
    } else {
      certBtn.classList.add('hidden');
    }
  }

  renderCurriculumList(completedIds, access.allowed);
}

function renderCurriculumList(completedIds, allowed) {
  const wrap = document.getElementById('detail-lessons-list');
  if (!wrap) return;

  if (!currentLessons.length) {
    wrap.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">Bu eğitime henüz ders eklenmemiş.</div>`;
    return;
  }

  wrap.innerHTML = currentLessons.map((lesson, idx) => {
    const done = completedIds.includes(lesson.id);
    return `
      <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
            done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-800'
          }">${idx + 1}</span>
          <span class="text-xs sm:text-sm font-bold text-slate-800 truncate">${escapeHtml(lesson.title)}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-[11px] font-bold ${done ? 'text-emerald-700' : 'text-slate-500'}">
            ${done ? 'Tamamlandı' : 'Bekliyor'}
          </span>
          <button type="button" ${!allowed ? 'disabled' : ''} onclick="openLessonAt(${idx})" class="px-3 py-1 rounded-lg text-xs font-bold ${
            allowed ? 'bg-blue-900 hover:bg-blue-800 text-white' : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }">Aç</button>
        </div>
      </div>
    `;
  }).join('');
}

function backToCoursesCatalog() {
  stopLessonTimer();
  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('courses-grid')?.classList.remove('hidden');
  renderCategoryChips();
}

function startClassroom() {
  if (!currentCourse || !currentLessons.length) return;
  const access = checkCourseAudienceAccess(currentCourse);
  if (!access.allowed) {
    showToast(access.reason, true);
    return;
  }
  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const firstUndoneIdx = currentLessons.findIndex(l => !completedIds.includes(l.id));
  openLessonAt(firstUndoneIdx >= 0 ? firstUndoneIdx : 0);
}

function exitClassroom() {
  stopLessonTimer();
  document.getElementById('classroom-panel')?.classList.add('hidden');
  if (currentCourse) {
    openCourseDetail(currentCourse.id);
  } else {
    backToCoursesCatalog();
  }
}

function extractYouTubeId(url) {
  if (!url) return '';
  const match = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([A-Za-z0-9_-]{11})/);
  return match ? match[1] : '';
}

function startLessonTimer() {
  stopLessonTimer();
  lessonElapsedSec = 0;
  const badge = document.getElementById('lesson-timer-badge');
  if (badge) badge.textContent = 'Süre: 0 sn';
  lessonTimerInterval = setInterval(() => {
    lessonElapsedSec += 1;
    if (badge) badge.textContent = `Süre: ${lessonElapsedSec} sn`;
  }, 1000);
}

function stopLessonTimer() {
  if (lessonTimerInterval) {
    clearInterval(lessonTimerInterval);
    lessonTimerInterval = null;
  }
}

function openLessonAt(index) {
  if (!currentCourse || !currentLessons[index]) return;
  const access = checkCourseAudienceAccess(currentCourse);
  if (!access.allowed) {
    showToast(access.reason, true);
    return;
  }

  currentLessonIndex = index;
  currentLesson = currentLessons[index];

  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.remove('hidden');

  document.getElementById('classroom-course-title').textContent = currentCourse.title || '';
  document.getElementById('lesson-counter').textContent = `Ders ${index + 1} / ${currentLessons.length}`;
  document.getElementById('lesson-title').textContent = currentLesson.title || '';
  document.getElementById('lesson-text').textContent = currentLesson.content || '';

  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const isDone = completedIds.includes(currentLesson.id);
  const statusBadge = document.getElementById('lesson-status-badge');
  if (statusBadge) {
    statusBadge.textContent = isDone ? 'Tamamlandı' : 'İşleniyor';
    statusBadge.className = `px-3 py-1 rounded-full text-xs font-bold ${
      isDone ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
    }`;
  }

  const videoWrap = document.getElementById('lesson-video-wrap');
  if (videoWrap) {
    const vUrl = (currentLesson.video_url || '').trim();
    const ytId = extractYouTubeId(vUrl);
    if (ytId) {
      videoWrap.classList.remove('hidden');
      videoWrap.innerHTML = `<div class="aspect-video w-full rounded-2xl overflow-hidden bg-black">
        <iframe class="w-full h-full" src="https://www.youtube.com/embed/${escapeHtml(ytId)}" allowfullscreen></iframe>
      </div>`;
    } else if (vUrl) {
      videoWrap.classList.remove('hidden');
      videoWrap.innerHTML = `<video controls class="w-full max-h-[420px] rounded-2xl bg-black" src="${escapeHtml(vUrl)}"></video>`;
    } else {
      videoWrap.classList.add('hidden');
      videoWrap.innerHTML = '';
    }
  }

  document.getElementById('btn-prev-lesson').disabled = index <= 0;
  document.getElementById('btn-next-lesson').disabled = index >= currentLessons.length - 1;

  startLessonTimer();
}

function prevLesson() {
  if (currentLessonIndex > 0) {
    openLessonAt(currentLessonIndex - 1);
  }
}

function nextLesson() {
  if (currentLessonIndex < currentLessons.length - 1) {
    openLessonAt(currentLessonIndex + 1);
  }
}

async function completeCurrentLesson(silentAuto = false) {
  if (!currentCourse || !currentLesson) return;
  if (!student?.sicil_no) {
    showToast('Ders tamamlamak için önce kullanıcı girişi yapın.', true);
    openStudentModal();
    return;
  }

  const access = checkCourseAudienceAccess(currentCourse);
  if (!access.allowed) {
    showToast(access.reason, true);
    return;
  }

  try {
    let prog = currentProgress || await ensureUserProgressRow(currentCourse);
    if (!prog) throw new Error('İlerleme kaydı oluşturulamadı.');

    const completed = Array.isArray(prog.completed_lessons) ? [...prog.completed_lessons] : [];
    const alreadyDone = completed.includes(currentLesson.id);

    const todayStr = todayISO();
    const prevCount = prog.daily_date === todayStr ? Number(prog.daily_count || 0) : 0;
    const dailyLimit = Number(currentCourse.daily_limit || 2);

    if (!alreadyDone && prevCount >= dailyLimit) {
      if (!silentAuto) {
        showToast(`Bugünkü ders kotanıza (${dailyLimit} ders) ulaştınız. Kalan derslere yarın devam edebilirsiniz.`, true);
      }
      return;
    }

    if (!alreadyDone) {
      completed.push(currentLesson.id);
    }

    const nextDailyCount = alreadyDone ? prevCount : prevCount + 1;

    const { data: updated, error } = await sb
      .from('user_progress')
      .update({
        full_name: student.full_name,
        rank: student.rank || prog.rank || null,
        completed_lessons: completed,
        daily_date: todayStr,
        daily_count: nextDailyCount,
        updated_at: new Date().toISOString()
      })
      .eq('id', prog.id)
      .select()
      .single();

    if (error) throw error;
    currentProgress = updated;

    const statusBadge = document.getElementById('lesson-status-badge');
    if (statusBadge) {
      statusBadge.textContent = 'Tamamlandı';
      statusBadge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800';
    }

    if (!silentAuto) {
      showToast('Ders tamamlandı olarak kaydedildi.');
    }
  } catch (err) {
    console.error('Ders tamamlama hatası:', err);
    if (!silentAuto) {
      showToast(err.message || 'Ders kaydedilirken hata oluştu.', true);
    }
  }
                                                                              }
