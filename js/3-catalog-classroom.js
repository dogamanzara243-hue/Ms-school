// =========================================================
// 3. KATALOG, DERS DETAYLARI, SINIF EKRANI VE YOUTUBE OYNATICI
// =========================================================

window.onYouTubeIframeAPIReady = function () {
  ytApiReady = true;
  if (pendingYtVideoId) {
    mountYouTubePlayer(pendingYtVideoId);
    pendingYtVideoId = null;
  }
};

function extractYouTubeId(url) {
  if (!url) return null;
  const match = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return match ? match[1] : null;
}

function clearYouTubeMonitor() {
  if (ytMonitorTimer) {
    clearInterval(ytMonitorTimer);
    ytMonitorTimer = null;
  }
}

function destroyYouTubePlayer() {
  clearYouTubeMonitor();
  if (ytPlayer && typeof ytPlayer.destroy === 'function') {
    try { ytPlayer.destroy(); } catch (_) {}
  }
  ytPlayer = null;
  pendingYtVideoId = null;
  const container = document.getElementById('classroom-video-container');
  if (container) {
    container.innerHTML = '<div id="yt-player-target" class="w-full h-full"></div>';
  }
}

function updateCompleteButtonState() {
  const btn = document.getElementById('btn-complete-lesson');
  const statusBadge = document.getElementById('video-watch-status');
  if (!btn) return;

  if (currentLessonAlreadyDone) {
    btn.disabled = true;
    btn.className = 'px-5 py-3 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-sm transition';
    btn.innerHTML = '<i class="fa-solid fa-circle-check mr-1.5"></i>Bu Ders Tamamlandı';
    if (statusBadge) {
      statusBadge.textContent = 'Tamamlandı';
      statusBadge.className = 'text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full';
    }
    return;
  }

  if (currentQuotaLeft <= 0) {
    btn.disabled = true;
    btn.className = 'px-5 py-3 rounded-xl bg-slate-300 text-slate-600 font-bold text-sm transition';
    btn.textContent = 'Günlük Ders Limitine Ulaşıldı (Yarın Açılır)';
    return;
  }

  if (!videoFinished) {
    btn.disabled = true;
    btn.className = 'px-5 py-3 rounded-xl bg-slate-300 text-slate-600 font-bold text-sm transition';
    btn.innerHTML = '<i class="fa-solid fa-lock mr-1.5"></i>Video Bitince Otomatik Tamamlanır';
    if (statusBadge) {
      statusBadge.textContent = 'İleri sarma kapalı • Video bitince otomatik tamamlanır';
      statusBadge.className = 'text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full';
    }
  } else {
    btn.disabled = false;
    btn.className = 'px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 ring-4 ring-emerald-200 text-white font-bold text-sm transition';
    btn.innerHTML = '<i class="fa-solid fa-check-circle mr-1.5"></i>Dersi Tamamlandı Olarak İşaretle';
    if (statusBadge) {
      statusBadge.textContent = 'Video tamamlandı';
      statusBadge.className = 'text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full';
    }
  }
}

async function handleVideoFinished() {
  if (videoFinished) return;
  videoFinished = true;
  clearYouTubeMonitor();
  updateCompleteButtonState();

  if (!currentLessonAlreadyDone && currentQuotaLeft > 0) {
    await completeCurrentLesson(true);
  }
}

function mountYouTubePlayer(videoId) {
  destroyYouTubePlayer();
  maxWatchedSec = 0;
  videoFinished = false;
  autoCompletingLesson = false;
  updateCompleteButtonState();

  if (!ytApiReady || !window.YT || !window.YT.Player) {
    pendingYtVideoId = videoId;
    return;
  }

  ytPlayer = new window.YT.Player('yt-player-target', {
    videoId,
    playerVars: {
      rel: 0,
      modestbranding: 1,
      playsinline: 1,
      disablekb: 1
    },
    events: {
      onReady: () => {
        startYouTubeAntiSeekLoop();
      },
      onStateChange: (event) => {
        if (event.data === window.YT.PlayerState.PLAYING) {
          try {
            if (typeof event.target.setPlaybackRate === 'function') {
              event.target.setPlaybackRate(1);
            }
          } catch (_) {}
          startYouTubeAntiSeekLoop();
        }
        if (event.data === window.YT.PlayerState.ENDED) {
          handleVideoFinished();
        }
      }
    }
  });
}

function startYouTubeAntiSeekLoop() {
  clearYouTubeMonitor();
  ytMonitorTimer = setInterval(() => {
    if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
    try {
      if (typeof ytPlayer.getPlaybackRate === 'function' && ytPlayer.getPlaybackRate() !== 1) {
        ytPlayer.setPlaybackRate(1);
      }
      const nowSec = ytPlayer.getCurrentTime() || 0;
      const duration = typeof ytPlayer.getDuration === 'function' ? (ytPlayer.getDuration() || 0) : 0;

      if (nowSec > maxWatchedSec + 2.5) {
        ytPlayer.seekTo(maxWatchedSec, true);
        showToast('Ders videolarında ileri sarma kapalıdır.', true);
        return;
      }

      if (nowSec > maxWatchedSec) {
        maxWatchedSec = nowSec;
      }

      if (duration > 1 && maxWatchedSec >= duration - 1.2) {
        handleVideoFinished();
      }
    } catch (_) {}
  }, 500);
}

function updateLessonNavButtons() {
  const idx = currentLessons.findIndex(l => l.id === currentLesson?.id);
  const isFirst = idx <= 0;
  const isLast = idx < 0 || idx >= currentLessons.length - 1;

  const counter = document.getElementById('classroom-lesson-counter');
  if (counter) counter.textContent = idx >= 0 ? `Ders ${idx + 1} / ${currentLessons.length}` : '';

  ['btn-prev-lesson', 'btn-prev-lesson-bottom'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = isFirst;
  });
  ['btn-next-lesson', 'btn-next-lesson-bottom'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = isLast;
  });
}

function goToAdjacentLesson(delta) {
  const idx = currentLessons.findIndex(l => l.id === currentLesson?.id);
  const target = currentLessons[idx + delta];
  if (target) {
    openClassroom(target.id);
  }
}

function updateSeoCourseSchema(courseList) {
  const schemaEl = document.getElementById('seo-jsonld');
  if (!schemaEl) return;
  const itemList = (courseList || []).slice(0, 20).map((c, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    item: {
      '@type': 'Course',
      name: c.title,
      description: c.description || c.title,
      provider: {
        '@type': 'EducationalOrganization',
        name: 'Ms-Academia',
        url: 'https://dogamanzara243-hue.github.io/Ms-academi/'
      }
    }
  }));
  schemaEl.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: itemList
  });
}

async function loadCategoriesAndCourses() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  if (!initSupabase()) {
    grid.innerHTML = `<div class="col-span-full bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-6 text-sm">
      Supabase bağlantısı tanımlanmamış.
    </div>`;
    return;
  }

  const [{ data: catData }, { data: courseData, error }] = await Promise.all([
    sb.from('categories').select('*').order('name', { ascending: true }),
    sb.from('courses').select('*').eq('is_published', true).order('created_at', { ascending: false })
  ]);

  categories = (catData || []).map(c => c.name);
  courses = courseData || [];
  updateSeoCourseSchema(courses);

  const courseCats = courses.map(c => c.category).filter(Boolean);
  const allCats = Array.from(new Set([...categories, ...courseCats]));
  renderCategoryChips(allCats);

  if (error) {
    grid.innerHTML = `<div class="col-span-full text-red-700 text-sm">Kurslar yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const filtered = selectedCategory === 'ALL'
    ? courses
    : courses.filter(c => (c.category || 'Kişisel Gelişim') === selectedCategory);

  const labelEl = document.getElementById('selected-category-label');
  if (labelEl) labelEl.textContent = selectedCategory === 'ALL' ? 'Tüm Kategoriler' : selectedCategory;

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-600 text-sm">
      Bu kategoride henüz kurs bulunmuyor.
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => `
    <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between">
      <div>
        ${c.cover_url
          ? `<img src="${escapeHtml(c.cover_url)}" alt="${escapeHtml(c.title)}" class="w-full h-44 object-cover border-b border-slate-100" />`
          : `<div class="w-full h-32 bg-gradient-to-r from-slate-900 to-blue-900 flex items-center justify-center text-amber-300 text-3xl">
               <i class="fa-solid fa-graduation-cap"></i>
             </div>`
        }
        <div class="p-5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${escapeHtml(c.category || 'Kişisel Gelişim')}</span>
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900">Günlük Limit: ${c.daily_lesson_limit} Ders</span>
          </div>
          <div class="text-[11px] font-bold text-blue-900">${escapeHtml(c.document_type || 'Eğitim Sertifikası')}</div>
          <h3 class="font-extrabold text-slate-900 text-lg leading-snug">${escapeHtml(c.title)}</h3>
          <p class="text-xs sm:text-sm text-slate-600 line-clamp-3">${escapeHtml(c.description || '')}</p>
        </div>
      </div>
      <div class="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between">
        <span class="text-xs text-slate-500 font-semibold">Geçme Notu: ${c.pass_score}</span>
        <button onclick="selectCourse('${c.id}')" class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          İncele & Başla
        </button>
      </div>
    </div>
  `).join('');
}

function renderCategoryChips(allCats) {
  const box = document.getElementById('category-chips-box');
  if (!box) return;
  const items = ['ALL', ...allCats];
  box.innerHTML = items.map(cat => {
    const active = selectedCategory === cat;
    const text = cat === 'ALL' ? 'Tümü' : cat;
    return `
      <button type="button" onclick="filterByCategory('${escapeJs(cat)}')"
        class="px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
          active ? 'bg-blue-900 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
        }">
        ${escapeHtml(text)}
      </button>
    `;
  }).join('');
}

function filterByCategory(cat) {
  selectedCategory = cat;
  loadCategoriesAndCourses();
}

async function getOrCreateProgress(courseId) {
  if (!student) return null;
  const cleanSicil = normalizeSicil(student.sicil_no);
  const displayName = formatDisplayName(student);
  const { data } = await sb.from('user_progress')
    .select('*')
    .eq('sicil_no', cleanSicil)
    .eq('course_id', courseId)
    .maybeSingle();

  const today = todayISO();
  if (!data) {
    const { data: created } = await sb.from('user_progress').insert({
      sicil_no: cleanSicil,
      full_name: displayName,
      email: student.email || null,
      phone: student.phone || null,
      bio: student.bio || null,
      course_id: courseId,
      completed_lesson_ids: [],
      daily_completed_count: 0,
      quiz_attempts: 0,
      last_activity_date: today,
      started_at: today
    }).select().single();
    notifyTelegram(`📌 Yeni Kurs Başlangıcı\nKatılımcı: ${displayName} (Sicil: ${cleanSicil})\nKurs: ${currentCourse?.title || courseId}`);
    return created;
  }

  if (data.last_activity_date !== today) {
    const { data: resetRow } = await sb.from('user_progress').update({
      daily_completed_count: 0,
      last_activity_date: today,
      updated_at: new Date().toISOString()
    }).eq('id', data.id).select().single();
    return resetRow;
  }
  return data;
}

async function selectCourse(courseId) {
  currentCourse = courses.find(c => c.id === courseId);
  if (!currentCourse) return;

  await verifyStudentStillAllowed();

  const { data: lessonsData } = await sb.from('lessons').select('*').eq('course_id', courseId).order('order_no', { ascending: true });
  const { data: quizData } = await sb.from('quiz_questions').select('*').eq('course_id', courseId);

  currentLessons = lessonsData || [];
  currentQuiz = quizData || [];
  currentProgress = student ? await getOrCreateProgress(courseId) : null;

  const completedIds = Array.isArray(currentProgress?.completed_lesson_ids) ? currentProgress.completed_lesson_ids : [];
  const todayCount = currentProgress?.last_activity_date === todayISO() ? (currentProgress?.daily_completed_count || 0) : 0;
  const quotaReached = todayCount >= currentCourse.daily_lesson_limit;
  const usedAttempts = currentProgress?.quiz_attempts || 0;
  const maxAttempts = currentCourse.max_quiz_attempts || 3;

  const coverEl = document.getElementById('detail-cover-img');
  if (coverEl) {
    if (currentCourse.cover_url) {
      coverEl.src = currentCourse.cover_url;
      coverEl.classList.remove('hidden');
    } else {
      coverEl.classList.add('hidden');
    }
  }

  document.getElementById('detail-category').textContent = currentCourse.category || 'Kişisel Gelişim';
  document.getElementById('detail-category-val').textContent = currentCourse.category || 'Kişisel Gelişim';
  document.getElementById('detail-title').textContent = currentCourse.title;
  document.getElementById('detail-subtitle').textContent = currentCourse.document_type || 'Eğitim Sertifikası';
  document.getElementById('detail-description').textContent = currentCourse.description || '';
  document.getElementById('detail-doc-type').textContent = currentCourse.document_type || 'Eğitim Sertifikası';
  document.getElementById('detail-daily-limit').textContent = `Günde en fazla ${currentCourse.daily_lesson_limit} ders`;
  document.getElementById('detail-today-count').textContent = `${todayCount} / ${currentCourse.daily_lesson_limit}`;
  document.getElementById('detail-pass-score').textContent = `${currentCourse.pass_score} / 100`;
  document.getElementById('detail-quiz-attempts').textContent = `${usedAttempts} / ${maxAttempts}`;
  document.getElementById('detail-validity').textContent = currentCourse.validity_period || '3 Yıl';
  document.getElementById('detail-progress-badge').textContent = `${completedIds.length} / ${currentLessons.length} Ders Tamamlandı`;
  document.getElementById('daily-limit-warning').classList.toggle('hidden', !quotaReached);

  const allLessonsDone = currentLessons.length > 0 && completedIds.length >= currentLessons.length;
  const noAttemptsLeft = !currentProgress?.passed && usedAttempts >= maxAttempts;
  document.getElementById('btn-open-quiz').disabled = !allLessonsDone || currentQuiz.length === 0 || noAttemptsLeft;
  document.getElementById('btn-view-cert').classList.toggle('hidden', !currentProgress?.passed);

  document.getElementById('detail-lessons-list').innerHTML = currentLessons.length ? currentLessons.map((ls, idx) => {
    const isDone = completedIds.includes(ls.id);
    return `
      <div class="flex items-center justify-between p-3.5 rounded-xl border ${isDone ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200'}">
        <div class="flex items-center gap-3">
          <span class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${isDone ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}">
            ${isDone ? '<i class="fa-solid fa-check"></i>' : (idx + 1)}
          </span>
          <div>
            <div class="font-bold text-sm text-slate-900">${escapeHtml(ls.title)}</div>
            <div class="text-[11px] text-slate-500">
              ${ls.video_url ? '<i class="fa-solid fa-play-circle mr-1"></i>YouTube Video' : ''}
              <i class="fa-solid fa-file-lines ml-1 mr-1"></i>Metin
            </div>
          </div>
        </div>
        <button onclick="openClassroom('${ls.id}')" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-800">
          Aç
        </button>
      </div>
    `;
  }).join('') : `<div class="text-sm text-slate-500">Bu kursa henüz ders eklenmemiş.</div>`;

  document.getElementById('home-hero')?.classList.add('hidden');
  document.getElementById('category-filter-bar')?.classList.add('hidden');
  document.getElementById('courses-grid')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.remove('hidden');
}

function closeCourseDetail() {
  destroyYouTubePlayer();
  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('courses-grid')?.classList.remove('hidden');
}

async function openClassroom(lessonId = null) {
  if (!(await verifyStudentStillAllowed()) || !student) {
    openStudentModal();
    showToast('Önce yetkili sicil girişi yapın.', true);
    return;
  }
  if (!currentLessons.length) return showToast('Bu kursta ders yok.', true);

  currentProgress = await getOrCreateProgress(currentCourse.id);
  const completedIds = Array.isArray(currentProgress.completed_lesson_ids) ? currentProgress.completed_lesson_ids : [];

  currentLesson = currentLessons.find(l => l.id === lessonId)
    || currentLessons.find(l => !completedIds.includes(l.id))
    || currentLessons[0];

  document.getElementById('classroom-lesson-title').textContent = `${currentCourse.title} — ${currentLesson.title}`;
  document.getElementById('classroom-text-content').textContent = currentLesson.content_text;

  currentLessonAlreadyDone = completedIds.includes(currentLesson.id);
  const todayCount = currentProgress.last_activity_date === todayISO() ? currentProgress.daily_completed_count : 0;
  currentQuotaLeft = Math.max(0, currentCourse.daily_lesson_limit - todayCount);
  document.getElementById('classroom-quota-info').textContent = `Bugün kalan ders hakkı: ${currentQuotaLeft} / ${currentCourse.daily_lesson_limit}`;

  const videoBox = document.getElementById('classroom-video-box');
  const ytId = extractYouTubeId(currentLesson.video_url);

  if (ytId) {
    videoBox.classList.remove('hidden');
    videoFinished = currentLessonAlreadyDone;
    mountYouTubePlayer(ytId);
  } else {
    destroyYouTubePlayer();
    videoBox.classList.add('hidden');
    videoFinished = true;
  }

  updateLessonNavButtons();
  updateCompleteButtonState();

  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.remove('hidden');
}

function closeClassroom() {
  destroyYouTubePlayer();
  document.getElementById('classroom-panel')?.classList.add('hidden');
  selectCourse(currentCourse.id);
}

async function completeCurrentLesson(isAuto = false) {
  if (!student || !currentCourse || !currentLesson || autoCompletingLesson) return;
  if (extractYouTubeId(currentLesson.video_url) && !videoFinished && !currentLessonAlreadyDone) {
    return showToast('Lütfen önce videoyu sonuna kadar izleyin.', true);
  }

  autoCompletingLesson = true;
  try {
    currentProgress = await getOrCreateProgress(currentCourse.id);
    const today = todayISO();
    const todayCount = currentProgress.last_activity_date === today ? currentProgress.daily_completed_count : 0;

    if (todayCount >= currentCourse.daily_lesson_limit) {
      showToast('Günlük ders limitiniz doldu! Yarın devam edebilirsiniz.', true);
      return;
    }

    const completedIds = Array.isArray(currentProgress.completed_lesson_ids) ? [...currentProgress.completed_lesson_ids] : [];
    if (!completedIds.includes(currentLesson.id)) completedIds.push(currentLesson.id);

    const allDone = completedIds.length >= currentLessons.length;
    const { error } = await sb.from('user_progress').update({
      completed_lesson_ids: completedIds,
      daily_completed_count: todayCount + 1,
      last_activity_date: today,
      completed_at: allDone ? today : null,
      updated_at: new Date().toISOString()
    }).eq('id', currentProgress.id);

    if (error) {
      showToast('Kaydedilemedi: ' + error.message, true);
      return;
    }

    currentLessonAlreadyDone = true;
    currentQuotaLeft = Math.max(0, currentCourse.daily_lesson_limit - (todayCount + 1));
    document.getElementById('classroom-quota-info').textContent = `Bugün kalan ders hakkı: ${currentQuotaLeft} / ${currentCourse.daily_lesson_limit}`;
    updateCompleteButtonState();

    const displayName = formatDisplayName(student);
    showToast(isAuto ? 'Video tamamlandı ve ders otomatik işaretlendi!' : 'Ders başarı ile tamamlandı!');
    notifyTelegram(`✅ Ders Tamamlandı\nKatılımcı: ${displayName} (${student.sicil_no})\nKurs: ${currentCourse.title}\nDers: ${currentLesson.title}\nİlerleme: ${completedIds.length}/${currentLessons.length}`);

    if (!isAuto) {
      closeClassroom();
    }
  } finally {
    autoCompletingLesson = false;
  }
}
