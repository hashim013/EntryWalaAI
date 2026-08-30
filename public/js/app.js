// =========================================================================
// SPLASH SCREEN - Move to top so it always runs even if errors occur
// =========================================================================
(function initSplash() {
    if (sessionStorage.getItem('ew_splash')) {
        const el = document.getElementById('splash-screen');
        if (el) el.style.display = 'none';
        return;
    }
    sessionStorage.setItem('ew_splash', '1');

    const counters = [
        { id: 'counter-students', target: 400, delay: 1100 },
        { id: 'counter-tracks', target: 3, delay: 1250 },
        { id: 'counter-unis', target: 20, delay: 1400 },
    ];

    function animateCounter(id, target, startDelay) {
        setTimeout(() => {
            const el = document.getElementById(id);
            if (!el) return;
            const dur = 1400;
            const t0 = performance.now();
            const tick = (now) => {
                const prog = Math.min((now - t0) / dur, 1);
                const eased = 1 - Math.pow(1 - prog, 3);
                el.textContent = Math.round(eased * target);
                if (prog < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }, startDelay);
    }

    document.addEventListener('DOMContentLoaded', () => {
        counters.forEach(c => animateCounter(c.id, c.target, c.delay));
    });

    setTimeout(() => {
        const s = document.getElementById('splash-screen');
        if (!s) return;
        s.classList.add('splash-exit');
        setTimeout(() => { s.style.display = 'none'; }, 650);
    }, 3000);
})();

// =========================================================================
// STATE
// =========================================================================
let activeTrack = '';
let currentMCQs = [];
let userStats = {};
try { userStats = JSON.parse(localStorage.getItem('entrywala_stats') || '{}'); } catch (e) { }
let appLanguage = 'en';
let currentTheme = localStorage.getItem('entrywala_theme') || 'dark';
let chatHistory = {};
try { chatHistory = JSON.parse(localStorage.getItem('entrywala_chat_history') || '{}'); } catch (e) { }
let mockHistory = [];
try { mockHistory = JSON.parse(localStorage.getItem('entrywala_mock_history') || '[]'); } catch (e) { }
let _keyIdx = 0;

// Mock state
let mockQuestions = [];
let mockIndex = 0;
let mockScore = 0;
let mockTimer = null;
let mockTimeLeft = 300;
let mockTotalCount = 5;
let mcqStartTime = 0;

// Gamification State
let gameData = { xp: 0, streak: 0, lastLogin: '', totalMCQs: 0, correctMCQs: 0 };
try { Object.assign(gameData, JSON.parse(localStorage.getItem('entrywala_game') || '{}')); } catch (e) { }

function updateXP(amount, reason) {
    const oldLevel = getLevel(gameData.xp).name;
    gameData.xp += amount;
    localStorage.setItem('entrywala_game', JSON.stringify(gameData));
    showToast(`+${amount} XP: ${reason}`, 'success');

    const newLevel = getLevel(gameData.xp).name;
    if (newLevel !== oldLevel) {
        setTimeout(() => showToast(`🎉 Level Up! You are now ${newLevel}`, 'success'), 2000);
    }
    renderProgressCard();
}

function renderProgressCard() {
    const dash = document.getElementById('gamification-dashboard');
    if (!dash) return;

    const lvl = getLevel(gameData.xp);
    const acc = gameData.totalMCQs ? Math.round((gameData.correctMCQs / gameData.totalMCQs) * 100) : 0;

    dash.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
            <h3 style="margin:0"><i class="fas fa-trophy" style="color:hsl(var(--primary))"></i> My Progress</h3>
            <div class="badge" style="background:hsl(15 90% 60% / 0.15); color:hsl(15 90% 60%); font-weight:bold; font-size:1rem;">
                🔥 Streak: ${gameData.streak} Day${gameData.streak !== 1 ? 's' : ''}
            </div>
        </div>
        
        <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
            <strong style="color:hsl(var(--secondary))">Level: ${lvl.name}</strong>
            <span>${gameData.xp} / ${lvl.max} XP</span>
        </div>
        <div style="height:12px; background:hsl(var(--border)); border-radius:6px; overflow:hidden; margin-bottom:20px;">
            <div style="height:100%; width:${lvl.pct}%; background:var(--gradient-primary); transition:width 0.5s ease;"></div>
        </div>
        
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px;">
            <div style="background:hsl(var(--muted)); padding:12px; border-radius:8px; text-align:center;">
                <div style="font-size:1.5rem; font-weight:bold; color:hsl(var(--foreground))">${gameData.totalMCQs}</div>
                <div style="font-size:0.8rem; color:hsl(var(--muted-foreground))">MCQs Attempted</div>
            </div>
            <div style="background:hsl(var(--muted)); padding:12px; border-radius:8px; text-align:center;">
                <div style="font-size:1.5rem; font-weight:bold; color:hsl(var(--foreground))">${acc}%</div>
                <div style="font-size:0.8rem; color:hsl(var(--muted-foreground))">Accuracy</div>
            </div>
        </div>
    `;
}

function getLevel(xp) {
    if (xp < 100) return { name: 'Beginner', min: 0, max: 100, pct: (xp / 100) * 100 };
    if (xp < 300) return { name: 'Intermediate', min: 100, max: 300, pct: ((xp - 100) / 200) * 100 };
    if (xp < 600) return { name: 'Advanced', min: 300, max: 600, pct: ((xp - 300) / 300) * 100 };
    return { name: 'Expert', min: 600, max: xp, pct: 100 };
}

function updateStreak() {
    const today = new Date().toDateString();
    if (gameData.lastLogin === today) return;

    if (!gameData.lastLogin) {
        gameData.streak = 1;
    } else {
        const lastDate = new Date(gameData.lastLogin);
        const diff = Math.floor((new Date() - lastDate) / (1000 * 60 * 60 * 24));
        if (diff === 1) gameData.streak++;
        else gameData.streak = 1;
    }
    gameData.lastLogin = today;
    localStorage.setItem('entrywala_game', JSON.stringify(gameData));
}
updateStreak();
document.addEventListener('DOMContentLoaded', renderProgressCard);

// =========================================================================
// CACHE + RATE LIMITER (Enhanced)
// =========================================================================
const _cache = new Map();
let _lastCall = 0;
let _apiQueue = Promise.resolve();

async function _rateWait() {
    if (_lastCall === 0) { _lastCall = Date.now(); return; } // No wait on first call
    return new Promise(resolve => {
        _apiQueue = _apiQueue.then(() => {
            // 5s gap = safe under 15 RPM (60s / 15 = 4s per req minimum)
            const wait = Math.max(0, 5000 - (Date.now() - _lastCall));
            return new Promise(r => setTimeout(() => {
                _lastCall = Date.now();
                r();
                resolve();
            }, wait));
        });
    });
}

async function getHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
    return 'ew_v2_' + Math.abs(hash).toString(36);
}

// =========================================================================
// GEMINI API — Cache + Client-Side Auto-Retry on Quota Errors
// =========================================================================
async function callGemini(prompt, isJson = false, skipCache = false, taskType = 'chat', _isRetry = false) {
    const cKey = await getHash(prompt + isJson + taskType);

    // Check in-memory cache first (fastest)
    if (!skipCache && _cache.has(cKey)) {
        showToast('⚡ From cache', 'info');
        return _cache.get(cKey);
    }
    // Then check localStorage cache
    if (!skipCache) {
        try {
            const cached = localStorage.getItem(cKey);
            if (cached) {
                _cache.set(cKey, cached);
                showToast('⚡ From cache', 'info');
                return cached;
            }
        } catch (e) { }
    }

    let lastError = 'API Error: Unhandled scenario.';

    try {
        await _rateWait();
        const res = await fetch('/api/gemini', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, isJson, taskType })
        });
        const data = await res.json().catch(() => ({ error: { message: 'Bad response' } }));

        if (data.error) {
            const errMsg = typeof data.error === 'object' ? (data.error.message || JSON.stringify(data.error)) : String(data.error);
            const isQuotaErr = errMsg.toLowerCase().includes('quota') || errMsg.includes('429') || errMsg.toLowerCase().includes('retrying') || errMsg.toLowerCase().includes('cooling');

            if (isQuotaErr && !_isRetry) {
                showToast('🔄 Key busy — switching & retrying in 5s...', 'warn');
                await new Promise(r => setTimeout(r, 5000));
                return callGemini(prompt, isJson, true, taskType, true);
            }

            if (isQuotaErr && _isRetry) {
                showToast('⏳ All keys busy. Wait ~60s then try again.', 'warn');
                return `API Error: All API keys are currently busy. Please wait a moment and try again.`;
            }

            lastError = `API Error: ${errMsg}`;
            return lastError;
        }

        let result = data.text || '';

        if (isJson) {
            try {
                if (!result || result.trim() === '') throw new Error('Empty response');

                // Attempt to parse. If it fails, try to "heal" truncated JSON
                try {
                    JSON.parse(result);
                } catch (e) {
                    console.warn("Truncated JSON detected, attempting repair...");
                    result = repairTruncatedJSON(result);
                }

                extractJSON(result); // Final validation
            } catch (e) {
                lastError = `API Error: Model returned malformed data. (JSON was truncated or invalid)`;
                throw new Error('Invalid JSON');
            }
        }

        if (!skipCache && result) {
            _cache.set(cKey, result);
            try { localStorage.setItem(cKey, result); } catch (e) { }
        }
        return result;

    } catch (err) {
        if (!lastError.includes('JSON')) {
            lastError = `API Error: Network or fetch failed - ${err.message}`;
        }
    }
    return lastError;
}

/**
 * Self-Healing JSON: Automatically closes open strings and braces
 * Essential for handling long responses that hit token limits.
 */
function repairTruncatedJSON(jsonString) {
    let s = jsonString.trim();

    // 1. If it ends inside a string, close the string
    // Count quotes that aren't escaped
    let quoteCount = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '"' && s[i - 1] !== '\\') quoteCount++;
    }
    if (quoteCount % 2 !== 0) s += '"';

    // 2. Add missing closing braces/brackets
    const stack = [];
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '"' && s[i - 1] !== '\\') {
            i++;
            while (i < s.length && (s[i] !== '"' || s[i - 1] === '\\')) i++;
            continue;
        }
        if (s[i] === '{' || s[i] === '[') stack.push(s[i]);
        if (s[i] === '}') stack.pop();
        if (s[i] === ']') stack.pop();
    }

    while (stack.length > 0) {
        const last = stack.pop();
        if (last === '{') s += '}';
        if (last === '[') s += ']';
    }

    return s;
}

function extractJSON(text) {
    if (!text) throw new Error("Empty input");

    // DEBUG: Logs exactly what Gemini sent back to your F12 Console
    console.log("Raw Gemini Output:", text);

    // 1. Strip markdown code fences if they exist
    let clean = text.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '').trim();

    // 2. Aggressively find the absolute first and last brackets 
    // This ignores any conversational filler like "Here is your answer:"
    const startObj = clean.indexOf('{');
    const startArr = clean.indexOf('[');
    const endObj = clean.lastIndexOf('}');
    const endArr = clean.lastIndexOf(']');

    let start = -1;
    let end = -1;

    // Determine if it is an array or object
    if (startObj !== -1 && (startArr === -1 || startObj < startArr)) {
        start = startObj;
        end = endObj;
    } else if (startArr !== -1) {
        start = startArr;
        end = endArr;
    }

    if (start === -1) {
        throw new Error(`No JSON brackets found. See console for raw output.`);
    }
    if (end === -1 || end < start) {
        throw new Error(`JSON was truncated. The response exceeded the token limit.`);
    }

    // 3. Slice out ONLY the valid JSON data
    clean = clean.substring(start, end + 1);

    // 4. Strip control chars that break JSON.parse
    clean = clean.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

    // 5. Advanced JSON Repair
    // Fix trailing commas
    clean = clean.replace(/,\s*([}\]])/g, '$1');

    // Fix unescaped or over-escaped backslashes (common in AI LaTeX output)
    // This replaces a backslash with a double backslash ONLY if it's not already 
    // part of a valid escape sequence (", \, /, b, f, n, r, t, u)
    clean = clean.replace(/\\+(?=[^"\\\/bfnrtu])/g, (match) => {
        // If we have an odd number of backslashes, add one to make it even (escaped)
        return match.length % 2 !== 0 ? match + '\\' : match;
    });

    // 6. Try to parse it!
    try {
        return JSON.parse(clean);
    } catch (err) {
        console.error("JSON Parsing Failed! The cleaned string was:", clean);
        // Return a semi-structured object so the UI can still show SOMETHING
        return {
            english: clean,
            urdu: "Parsing error. See console.",
            youtubeQuery: ""
        };
    }
}

// =========================================================================
// CHAT
// =========================================================================
async function fetchYouTubeVideos(query, language = 'Urdu Hindi') {
    const q = language === 'Urdu Hindi'
        ? `${query} ${activeTrack} Urdu Hindi`
        : `${query} ${activeTrack} English explained`;
    const url = `/api/youtube?q=${encodeURIComponent(q)}`;
    try {
        const r = await fetch(url);
        const d = await r.json();
        if (d.error) return [];
        return (d.items || []).map(v => ({
            id: v.id.videoId,
            title: v.snippet.title,
            channel: v.snippet.channelTitle,
            thumbnail: v.snippet.thumbnails.high.url
        }));
    } catch (e) {
        return [];
    }
}

async function refreshVideos(query, lang, cid) {
    const grid = document.getElementById(`grid-${cid}`);
    if (!grid) return;
    grid.style.opacity = '0.3';
    const videos = await fetchYouTubeVideos(query, lang);
    grid.style.opacity = '1';
    grid.innerHTML = videos.length
        ? videos.map(v => videoCard(v)).join('')
        : '<p style="grid-column:1/-1;text-align:center;padding:20px;opacity:0.5;">No videos found.</p>';

    grid.closest('.youtube-section')?.querySelectorAll('.video-lang-tab').forEach(t => {
        t.classList.toggle('active', t.getAttribute('onclick')?.includes(`'${lang}'`));
    });
}

function openVideoModal(id, title) {
    let modal = document.getElementById('yt-video-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'yt-video-modal';
        modal.style.cssText = `
            position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,0.92);
            display:flex; flex-direction:column; align-items:center; justify-content:center;
            animation: fadeIn 0.2s ease;
        `;
        modal.innerHTML = `
            <div style="width:100%;max-width:960px;padding:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <span id="yt-modal-title" style="color:#fff;font-size:15px;font-weight:600;max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
                    <button onclick="closeVideoModal()" style="background:#ef4444;border:none;color:#fff;border-radius:50%;width:36px;height:36px;cursor:pointer;font-size:18px;font-weight:bold;display:flex;align-items:center;justify-content:center;">✕</button>
                </div>
                <div style="position:relative;padding-bottom:56.25%;height:0;border-radius:12px;overflow:hidden;background:#000;">
                    <iframe id="yt-modal-iframe" style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;" allowfullscreen allow="autoplay; fullscreen"></iframe>
                </div>
            </div>
        `;
        modal.addEventListener('click', e => { if (e.target === modal) closeVideoModal(); });
        document.body.appendChild(modal);
    }
    document.getElementById('yt-modal-title').textContent = title;
    document.getElementById('yt-modal-iframe').src = `https://www.youtube.com/embed/${id}?autoplay=1`;
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
}

function closeVideoModal() {
    const modal = document.getElementById('yt-video-modal');
    if (modal) {
        modal.style.display = 'none';
        document.getElementById('yt-modal-iframe').src = '';
        document.body.style.overflow = '';
    }
}

function videoCard(v) {
    const safeTitle = v.title.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    return `<div class="video-card" onclick="openVideoModal('${v.id}', '${safeTitle}')" style="cursor:pointer;">
        <div style="position:relative;">
            <img src="${v.thumbnail}" class="video-thumbnail" loading="lazy" alt="">
            <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.2s;background:rgba(0,0,0,0.4);border-radius:8px 8px 0 0;" class="play-overlay">
                <div style="width:50px;height:50px;background:rgba(255,0,0,0.9);border-radius:50%;display:flex;align-items:center;justify-content:center;">
                    <div style="width:0;height:0;border-top:10px solid transparent;border-bottom:10px solid transparent;border-left:18px solid white;margin-left:4px;"></div>
                </div>
            </div>
        </div>
        <div class="video-info">
            <div class="video-title">${v.title}</div>
            <div class="video-channel"><i class="fas fa-user-circle"></i> ${v.channel}</div>
        </div>
    </div>`;
}

function ytSection(query, videos, cid) {
    if (!videos.length) {
        return `<div style="margin-top:12px"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' ' + activeTrack)}" target="_blank" class="youtube-btn"><i class="fab fa-youtube"></i> Search: ${query}</a></div>`;
    }
    const q2 = query.replace(/'/g, "\\'");
    return `<div class="youtube-section animate-slide-up">
        <div class="youtube-section-title"><i class="fab fa-youtube"></i> Recommended Videos</div>
        <div class="video-lang-tabs">
            <button class="video-lang-tab active" data-lang="Urdu Hindi" onclick="refreshVideos('${q2}','Urdu Hindi','${cid}')">🇵🇰 Urdu / Hindi</button>
            <button class="video-lang-tab" data-lang="English" onclick="refreshVideos('${q2}','English','${cid}')">🌐 English</button>
        </div>
        <div id="grid-${cid}" class="video-grid">${videos.map(v => videoCard(v)).join('')}</div>
    </div>`;
}

// =========================================================================
// MARKDOWN
// =========================================================================
function md(text) {
    if (!text) return '';
    if (typeof text !== 'string') {
        text = Array.isArray(text) ? text.join('\n\n') : Object.values(text).join('\n\n');
    }

    let cleanText = text.replace(/\\n/g, '\n');

    const lines = cleanText.split('\n').map(line => {
        let processed = line.trim();
        if (!processed) return '';

        if (/^SECTION: (.*)$/i.test(processed)) {
            return `<span class="content-header" style="direction:ltr; text-align:left;">${processed.replace(/^SECTION: /i, '')}</span>`;
        }

        if (/^[\*\-] (.*)$/.test(processed)) {
            processed = `<div style="display:flex; gap:10px; margin-bottom:6px; padding-left:5px; direction:ltr; text-align:left;"><span style="color:hsl(var(--primary)); font-weight:bold;">•</span><span>${processed.replace(/^[\*\-] /, '')}</span></div>`;
        }

        // IMPROVED: Only trigger Urdu mode if there are at least 3 Urdu characters 
        // This prevents false positives from stray symbols or invisible characters.
        const urduChars = processed.match(/[\u0600-\u06FF]/g);
        if (urduChars && urduChars.length >= 3) {
            return `<div class="font-urdu" style="direction:rtl; text-align:right;">${processed}</div>`;
        }

        // Default to LTR for English/Math
        return `<div style="direction:ltr; text-align:left;">${processed}</div>`;
    });

    return lines.join('\n')
        .replace(/[#\*_\[\]]/g, '')
        .replace(/\\\\/g, '\\')
        .replace(/\n/g, '<br>');
}

// =========================================================================
// UI STRINGS
// =========================================================================
const UI = {
    en: {
        app_title: 'EntryWala AI', subtitle: 'Your Smart Study Companion',
        select_exam: 'Select Your Exam', coach_tag: "Pakistan's first AI-powered coach.",
        btn_ecat: 'ECAT (Engineering)', btn_mdcat: 'MDCAT (Medical)', btn_bcat: 'BCAT (Business/CS)',
        tab_understand: 'UNDERSTAND', tab_practice: 'PRACTICE', tab_tracker: 'TRACKER',
        tab_roadmap: 'ROADMAP', tab_mindmap: 'MIND MAP', tab_quiz: 'MOCK TEST', tab_switch: 'SWITCH',
        h_understand: 'AI Concept Explainer', d_understand: 'Expert bilingual explanations with video support.',
        h_practice: 'Smart MCQ Generator', d_practice: 'Generate targeted MCQs for any topic.',
        h_tracker: 'Preparation Tracker', d_tracker: 'Monitor your progress across all subjects.',
        h_roadmap: 'Admission Roadmap', d_roadmap: 'University eligibility, formulas, merit targets.',
        h_mindmap: 'AI Mind Map', d_mindmap: 'Visualize any complex topic instantly.',
        h_quiz: 'EntryWala Mock Test', d_quiz: 'Test speed and accuracy with a simulated test.',
        ph_ask: "Ask a concept... e.g., 'Newton ka qanoon samjha do'",
        ph_mcq: "Topic for MCQs... e.g., 'Projectile Motion'",
        ph_mm: "Topic for Mind Map... e.g., 'Photosynthesis'",
        btn_gen: 'Generate', btn_quiz: 'Start Mock Test', lang_lbl: 'UR / EN'
    },
    ur: {
        app_title: 'انٹری والا AI', subtitle: 'آپ کا سمارٹ اسٹڈی پارٹنر',
        select_exam: 'اپنے امتحان کا انتخاب کریں', coach_tag: 'پاکستان کا پہلا AI پاورڈ کوچ۔',
        btn_ecat: 'ECAT (انجینئرنگ)', btn_mdcat: 'MDCAT (میڈیکل)', btn_bcat: 'BCAT (بزنس/CS)',
        tab_understand: 'سمجھیں', tab_practice: 'مشق', tab_tracker: 'ٹریکر',
        tab_roadmap: 'روڈ میپ', tab_mindmap: 'ذہنی نقشہ', tab_quiz: 'موک ٹیسٹ', tab_switch: 'تبدیل',
        h_understand: 'AI کانسیپٹ ایکسپلینر', d_understand: 'اردو اور انگلش وضاحت ویڈیوز کے ساتھ۔',
        h_practice: 'اسمارٹ MCQ جنریٹر', d_practice: 'کسی بھی ٹاپک پر MCQs بنائیں۔',
        h_tracker: 'تیاری کا ٹریکر', d_tracker: 'تمام مضامین میں اپنی کارکردگی چیک کریں۔',
        h_roadmap: 'ایڈمیشن روڈ میپ', d_roadmap: 'یونیورسٹی کی اہلیت اور میرٹ گائیڈز۔',
        h_mindmap: 'AI ذہنی نقشہ', d_mindmap: 'پیچیدہ ٹاپکس کو گراف میں دیکھیں۔',
        h_quiz: 'انٹری والا موک ٹیسٹ', d_quiz: 'مکمل موک ٹیسٹ سے اپنی رفتار چیک کریں۔',
        ph_ask: "سوال پوچھیں... جیسے 'ڈوپلر ایفیکٹ سمجھا دو'",
        ph_mcq: "ٹاپک لکھیں... جیسے 'پروجیکٹائل موشن'",
        ph_mm: "ٹاپک لکھیں... جیسے 'فوٹوسینتھسس'",
        btn_gen: 'بنائیں', btn_quiz: 'موک ٹیسٹ شروع کریں', lang_lbl: 'EN / اردو'
    }
};

function updateUILanguage() {
    const s = UI[appLanguage];
    const q = (id) => document.getElementById(id);
    const qs = (sel) => document.querySelector(sel);

    q('app-title') && (q('app-title').innerText = s.app_title);
    qs('.subtitle') && (qs('.subtitle').innerText = s.subtitle);
    q('lang-label') && (q('lang-label').innerText = s.lang_lbl);

    if (q('track-selector')) {
        qs('#track-selector h2') && (qs('#track-selector h2').innerText = s.select_exam);
        qs('#track-selector .text-muted-foreground') && (qs('#track-selector .text-muted-foreground').innerText = s.coach_tag);
        qs('.track-btn[onclick*="ECAT"] span') && (qs('.track-btn[onclick*="ECAT"] span').innerText = s.btn_ecat);
        qs('.track-btn[onclick*="MDCAT"] span') && (qs('.track-btn[onclick*="MDCAT"] span').innerText = s.btn_mdcat);
        qs('.track-btn[onclick*="BCAT"] span') && (qs('.track-btn[onclick*="BCAT"] span').innerText = s.btn_bcat);
    }

    const navBtns = document.querySelectorAll('.nav-btn');
    const navKeys = ['tab_understand', 'tab_practice', 'tab_tracker', 'tab_roadmap', 'tab_mindmap', 'tab_quiz', 'tab_switch'];
    navBtns.forEach((btn, i) => {
        const el = btn.querySelector('.nav-eng');
        if (el && navKeys[i]) el.innerText = s[navKeys[i]];
    });
    // FIX: tab-mocktest not tab-quiz
    const tabMap = {
        'tab-explainer': ['h_understand', 'd_understand'],
        'tab-practice': ['h_practice', 'd_practice'],
        'tab-tracker': ['h_tracker', 'd_tracker'],
        'tab-roadmap': ['h_roadmap', 'd_roadmap'],
        'tab-mindmap': ['h_mindmap', 'd_mindmap'],
        'tab-mocktest': ['h_quiz', 'd_quiz']   // FIXED: was tab-quiz
    };
    for (const [id, keys] of Object.entries(tabMap)) {
        const el = q(id);
        if (el) {
            const h = el.querySelector('h3');
            const p = el.querySelector('p');
            if (h) h.innerText = s[keys[0]];
            if (p) p.innerText = s[keys[1]];
        }
    }

    q('chat-input') && (q('chat-input').placeholder = s.ph_ask);
    q('mcq-topic') && (q('mcq-topic').placeholder = s.ph_mcq);
    q('mindmap-topic') && (q('mindmap-topic').placeholder = s.ph_mm);
    document.querySelectorAll('.btn-generate').forEach(b => { b.innerText = s.btn_gen; });
    const sb = qs('button[onclick="startMockTest()"]');
    if (sb) sb.innerText = s.btn_quiz;
}

// =========================================================================
// DOMContentLoaded
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
    // Theme
    if (currentTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        const ti = document.querySelector('#theme-toggle i');
        if (ti) ti.className = 'fas fa-sun';
    }

    appLanguage = 'en';
    updateUILanguage();
    updateTitle();

    // Enter key bindings
    [['chat-input', sendMessage], ['mcq-topic', generateMCQ], ['mindmap-topic', generateMindMap]]
        .forEach(([id, fn]) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fn(); } });
        });

    // ✅ FIX 1: Always start fresh — never restore last session on new window
    // Users see the track selector every time they open a new tab/window
    // (track is only remembered within the SAME session, not across new windows)

    // ✅ FIX 2: Dynamic nav offset for mobile
    // Measures the ACTUAL height of fixed header + nav and applies it as padding-top
    function applyNavOffset() {
        const header = document.querySelector('.sticky-header');
        const nav = document.querySelector('.sticky-nav');
        const wrapper = document.querySelector('.app-content-wrapper');
        if (!header || !nav || !wrapper) return;
        const totalOffset = header.getBoundingClientRect().height + nav.getBoundingClientRect().height + 16;
        wrapper.style.paddingTop = totalOffset + 'px';
    }

    // Run on load and on every resize (e.g. when keyboard opens/closes on mobile)
    window.addEventListener('resize', applyNavOffset);
    // Also run whenever a track is selected (nav becomes visible then)
    const _origSelectTrack = window.selectTrack;
    if (typeof selectTrack === 'function') {
        window.selectTrack = function (track) {
            selectTrack(track);
            setTimeout(applyNavOffset, 50);
        };
    }
});

// =========================================================================
// THEME
// =========================================================================
function toggleTheme() {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    if (currentTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
    const i = document.querySelector('#theme-toggle i');
    if (i) i.className = currentTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    localStorage.setItem('entrywala_theme', currentTheme);
}

// =========================================================================
// TRACK / TAB
// =========================================================================
function selectTrack(track) {
    activeTrack = track;
    localStorage.setItem('entrywala_active_track', track);
    document.getElementById('track-selector').style.display = 'none';
    document.getElementById('main-app').style.display = 'flex';

    // Measure actual nav height and apply correct top padding
    setTimeout(() => {
        const header = document.querySelector('.sticky-header');
        const nav = document.querySelector('.sticky-nav');
        const wrapper = document.querySelector('.app-content-wrapper');
        if (header && nav && wrapper) {
            wrapper.style.paddingTop = (header.getBoundingClientRect().height + nav.getBoundingClientRect().height + 16) + 'px';
        }
    }, 50);

    const ml = document.getElementById('mock-track-label');
    const mSubj = document.getElementById('mock-subject');
    if (ml) ml.innerText = track;

    if (mSubj) {
        mSubj.innerHTML = '';
        const ti = TRACK_DATA[track];
        if (ti) {
            ti.subjects.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.name;
                opt.innerText = s.name;
                mSubj.appendChild(opt);
            });
        }
    }

    if (track === 'MDCAT') {
        const b = document.getElementById('subject-bio');
        if (b) b.style.display = 'block';
        document.getElementById('mcq-subject').value = 'Biology';
    } else if (track === 'ECAT') {
        const m = document.getElementById('subject-math');
        if (m) m.style.display = 'block';
        document.getElementById('mcq-subject').value = 'Physics';
    }

    updateTrackerUI();
    loadChatHistory();
    renderRoadmap();
    updateTitle(localStorage.getItem('entrywala_active_tab') || 'explainer');
}

const TAB_TITLES = {
    explainer: 'Concept Explainer',
    practice: 'MCQ Generator',
    tracker: 'Progress Tracker',
    roadmap: 'Admission Roadmap',
    mindmap: 'AI Mind Map',
    mocktest: 'Smart Mock Test',
};

function switchTab(tabName, btnEl) {
    localStorage.setItem('entrywala_active_tab', tabName);
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const tab = document.getElementById(`tab-${tabName}`);
    if (tab) tab.classList.add('active');
    if (btnEl) btnEl.classList.add('active');
    if (tabName === 'tracker') updateTrackerUI();
    if (tabName === 'roadmap') renderRoadmap();
    updateTitle(tabName);

    // Close mobile menu if open
    const wrapper = document.getElementById('nav-list-wrapper');
    if (wrapper) wrapper.classList.remove('open');
    const chevron = document.getElementById('mobile-chevron');
    if (chevron) chevron.classList.remove('rotate-180');

    updateMobileActiveInfo(tabName);
}

function toggleMobileNavMenu() {
    const wrapper = document.getElementById('nav-list-wrapper');
    const chevron = document.getElementById('mobile-chevron');
    if (!wrapper) return;
    wrapper.classList.toggle('open');
    if (chevron) chevron.classList.toggle('rotate-180');
}

function updateMobileActiveInfo(tabName) {
    const textEl = document.getElementById('mobile-active-text');
    const iconEl = document.getElementById('mobile-active-icon');
    if (!textEl || !iconEl) return;

    const tabMap = {
        'explainer': { text: 'Understand / سمجھیں', icon: 'fa-lightbulb' },
        'practice': { text: 'Practice / مشق', icon: 'fa-tasks' },
        'tracker': { text: 'Tracker / ٹریکر', icon: 'fa-chart-line' },
        'roadmap': { text: 'Roadmap / روڈ میپ', icon: 'fa-map-signs' },
        'mindmap': { text: 'Mind Map / ذہنی نقشہ', icon: 'fa-project-diagram' },
        'mocktest': { text: 'Mock Test / کوئز', icon: 'fa-stopwatch' }
    };

    const info = tabMap[tabName] || { text: 'Menu', icon: 'fa-th-list' };
    textEl.textContent = info.text;
    iconEl.innerHTML = `<i class="fas ${info.icon}"></i>`;
}

function updateTitle(tabName) {
    const section = TAB_TITLES[tabName] || 'Your Smart Study Companion';
    document.title = activeTrack ? `EntryWala — ${activeTrack}` : 'EntryWala AI';
    const title = document.getElementById('app-title');
    if (title) title.textContent = activeTrack ? `EntryWala — ${activeTrack}` : 'EntryWala AI';
    const sub = document.getElementById('app-subtitle');
    if (sub) sub.textContent = section;
}

function resetTrack() {
    activeTrack = '';
    localStorage.removeItem('entrywala_active_track');
    localStorage.removeItem('entrywala_active_tab');
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('track-selector').style.display = 'flex';
    updateTitle();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =========================================================================
// FEATURE 1: CONCEPT EXPLAINER
// =========================================================================
// Debounce lock: prevents double-sends within 1.5s (main cause of back-to-back 429s)
let _sendLock = false;

async function sendMessage() {
    if (_sendLock) return; // Ignore rapid double-taps
    const inp = document.getElementById('chat-input');
    const text = inp.value.trim();
    if (!text) return;

    _sendLock = true;
    setTimeout(() => { _sendLock = false; }, 1500); // Unlock after 1.5s

    const box = document.getElementById('chat-box');
    box.innerHTML += `<div class="msg user">${text}</div>`;
    inp.value = '';
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });

    if (!chatHistory[activeTrack]) chatHistory[activeTrack] = [];
    chatHistory[activeTrack].push({ role: 'user', content: text });
    saveChatHistory();

    document.getElementById('chat-loader').style.display = 'flex';

    const ti = TRACK_DATA[activeTrack];
    const subj = ti ? ti.subjects.map(s => s.name).join('/') : '';

    const prompt = `Explain the specific topic: "${text}" in the context of ${activeTrack}.
    
    TASK: Provide a laser-focused, COMPREHENSIVE BILINGUAL explanation for this TOPIC ONLY.
    CRITICAL: Do NOT include generic info about ${activeTrack} or other exams. Focus strictly on explaining "${text}".
    
    STRUCTURE (English + Urdu required for each):
    1. Core Concept & Overview
    2. Key Properties, Laws, or Formulas
    3. Specialized Entry Test Tricks & Shortcuts
    4. Common Pitfalls & Mistakes to Avoid
    
    STYLE: 1. NO Markdown (#, *). 2. Use 'SECTION: Title' for headings. 3. Use LaTeX strictly ($) for all math.
    JSON Template: { "english": "SECTION: Concept Overview\\n...", "urdu": "SECTION: تصور کا جائزہ\\n...", "youtubeQuery": "3-5 topic keywords" }`;

    const raw = await callGemini(prompt, true, false, 'chat');
    document.getElementById('chat-loader').style.display = 'none';

    if (raw.startsWith('API Error')) {
        box.innerHTML += `<div class="msg model" style="color:#ef4444;">${raw}</div>`;
        return;
    }

    try {
        let json = null;
        try {
            json = extractJSON(raw);
            if (Array.isArray(json)) json = json[0];
        } catch (e) {
            console.warn("Final JSON extraction failed, using raw text fallback.");
        }

        const engText = json?.english || json?.English || json?.en || (typeof json === 'string' ? json : raw);
        const urdText = json?.urdu || json?.Urdu || json?.ur || '';
        const ytQuery = json?.youtubeQuery || json?.youtube_query || json?.query || text;

        let ytHtml = '';
        if (ytQuery) {
            const cid = 'c' + Date.now();
            const videos = await fetchYouTubeVideos(ytQuery);
            ytHtml = ytSection(ytQuery, videos, cid);
        }

        const msgHtml = `
            <div class="msg model">
                <div class="dual-response-card">
                    <div class="lang-block en-block">
                        <div class="lang-badge">🇬🇧 English</div>
                        <div class="lang-content">${md(engText)}</div>
                    </div>
                    <div class="lang-divider"></div>
                    <div class="lang-block ur-block font-urdu" dir="rtl">
                        <div class="lang-badge" style="text-align:right">🇵🇰 اردو</div>
                        <div class="lang-content">${md(urdText)}</div>
                    </div>
                </div>
                <div style="margin-top: 15px; text-align: right; display: flex; justify-content: flex-end; gap: 10px;">
                    <button class="btn-generate bg-gradient-secondary shadow-soft hover-scale" style="padding: 6px 12px; font-size: 0.85rem;" onclick="downloadNotes(this, '${text.replace(/'/g, "\\'")}')">
                        📄 Download as PDF
                    </button>
                    <button class="btn-generate bg-gradient-primary shadow-soft hover-scale" style="padding: 6px 12px; font-size: 0.85rem;" onclick="this.style.display='none'; updateXP(5, 'Topic Marked Learned')">
                        <i class="fas fa-check-circle"></i> Mark as Learned (+5 XP)
                    </button>
                </div>
                ${ytHtml}
            </div>`;

        box.innerHTML += msgHtml;
        chatHistory[activeTrack].push({ role: 'model', json, ytHtml });
        saveChatHistory();
        if (window.MathJax) MathJax.typesetPromise([box]).catch(() => { });
        box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    } catch (e) {
        console.error("Chat Rendering Error:", e, "RAW:", raw);
        box.innerHTML += `<div class="msg model" style="color:#ef4444;">Render Error: ${e.message}</div>`;
    }
}

function saveChatHistory() {
    localStorage.setItem('entrywala_chat_history', JSON.stringify(chatHistory));
}

function loadChatHistory() {
    const box = document.getElementById('chat-box');
    const hist = chatHistory[activeTrack] || [];
    if (!hist.length) {
        box.innerHTML = `
            <div class="msg bot" dir="auto">
                <p>Assalam o Alaikum! I am your <strong>${activeTrack}</strong> AI coach. Which concept are you struggling with?</p>
                <div class="lang-divider" style="margin:10px 0"></div>
                <p class="font-urdu" style="font-size:1.2rem;text-align:right" dir="rtl">السلام علیکم! میں آپ کا <strong>${activeTrack}</strong> AI کوچ ہوں۔ کس کانسیپٹ میں مشکل ہے؟</p>
            </div>`;
        return;
    }
    box.innerHTML = '';
    hist.forEach(m => {
        if (m.role === 'user') {
            box.innerHTML += `<div class="msg user">${m.content}</div>`;
        } else if (m.role === 'model' && m.json) {
            box.innerHTML += `
                <div class="msg model">
                    <div class="dual-response-card">
                        <div class="lang-block en-block"><div class="lang-badge">🇬🇧 English</div><div class="lang-content">${md(m.json.english)}</div></div>
                        <div class="lang-divider"></div>
                        <div class="lang-block ur-block font-urdu" dir="rtl"><div class="lang-badge" style="text-align:right">🇵🇰 اردو</div><div class="lang-content">${md(m.json.urdu)}</div></div>
                    </div>
                    ${m.ytHtml || ''}
                </div>`;
        }
    });
    // Replace your MathJax calls with this safe version
    if (window.MathJax && window.MathJax.typesetPromise) {
        MathJax.typesetPromise([box]).catch((err) => console.log('MathJax error:', err));
    }
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
}

function clearChat() {
    if (!confirm(`Clear chat for ${activeTrack}?`)) return;
    chatHistory[activeTrack] = [];
    saveChatHistory();
    loadChatHistory();
}

// =========================================================================
// FEATURE 2: MCQ GENERATOR
// =========================================================================
async function generateMCQ() {
    const subj = document.getElementById('mcq-subject').value;
    const top = document.getElementById('mcq-topic').value.trim() || 'General Overview';
    const diff = document.getElementById('mcq-diff').value;
    const count = document.getElementById('mcq-count').value;

    const resArea = document.getElementById('mcq-results');
    resArea.innerHTML = '';
    document.getElementById('mcq-loader').style.display = 'block';

    // Fixed MCQ prompt
    const prompt = `Generate exactly ${count} ${diff} MCQs for ${activeTrack}. Subject: ${subj}, Topic: ${top}.
    
    CRITICAL: You MUST return a JSON ARRAY containing exactly ${count} objects.
    RULES: 1. Use PLAIN TEXT (NO markdown like # or *). 2. Use LaTeX strictly ($...$) for all math/science. 3. Detailed explanations.
    
    JSON Array Template:
    [
      {"question":"Q1 text","options":{"A":"","B":"","C":"","D":""},"answer":"A","explanation":"..."},
      {"question":"Q2 text","options":{"A":"","B":"","C":"","D":""},"answer":"B","explanation":"..."}
    ]`;

    const raw = await callGemini(prompt, true, true, 'mcq');
    document.getElementById('mcq-loader').style.display = 'none';

    if (raw.startsWith('API Error')) { showToast(raw, 'error'); return; }

    try {
        const data = extractJSON(raw);
        currentMCQs = Array.isArray(data) ? data : [data];
        mcqStartTime = Date.now();
        renderMCQs(subj, top);
    } catch (e) {
        showToast('Parse error — try again.', 'error');
    }
}

function renderMCQs(subj, topic) {
    const resArea = document.getElementById('mcq-results');
    resArea.innerHTML = '';

    currentMCQs.forEach((mcq, idx) => {
        const card = document.createElement('div');
        card.className = 'card shadow-elegant animate-scale-in';
        card.style.marginBottom = '20px';
        card.innerHTML = `
                    <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
                <span style="font-weight:700; color:hsl(var(--primary))">Question ${idx + 1}</span>
                <span class="badge" style="background:hsl(var(--secondary)/0.1); color:hsl(var(--secondary))">${subj}</span>
            </div>
            <h4 style="margin-bottom:15px;" dir="auto">${mcq.question}</h4>
            <div id="opts-${idx}" class="options-grid" dir="auto"></div>
            <div id="exp-${idx}" class="mcq-explanation shadow-inner" style="display:none; margin-top:15px;" dir="auto"></div>
            `;
        resArea.appendChild(card);

        const optsDiv = card.querySelector(`#opts-${idx}`);
        Object.entries(mcq.options).forEach(([k, v]) => {
            const btn = document.createElement('button');
            btn.className = 'mcq-option';
            btn.innerHTML = `<span class="opt-key">${k})</span> ${v}`;
            btn.onclick = () => evalAnswer(k, btn, idx, subj, topic);
            optsDiv.appendChild(btn);
        });
    });

    // Trigger MathJax rendering for new MCQs
    if (window.MathJax) MathJax.typesetPromise([resArea]).catch(() => { });
}

function evalAnswer(chosen, btnEl, idx, subj, topic) {
    const mcq = currentMCQs[idx];
    const optsDiv = document.getElementById(`opts-${idx}`);
    const all = optsDiv.querySelectorAll('.mcq-option');

    all.forEach(b => b.style.pointerEvents = 'none');

    const correct = mcq.answer;
    const ok = chosen === correct;

    gameData.totalMCQs++;
    if (ok) {
        btnEl.classList.add('correct');
        gameData.correctMCQs++;
        updateXP(10, 'Correct MCQ');
    } else {
        btnEl.classList.add('wrong');
        all.forEach(b => {
            if (b.querySelector('.opt-key')?.innerText === correct) b.classList.add('correct');
        });
    }

    const timeTaken = Math.round((Date.now() - mcqStartTime) / 1000);
    const exp = document.getElementById(`exp-${idx}`);
    exp.style.display = 'block';
    exp.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <div class="exp-badge ${ok ? 'exp-ok' : 'exp-fail'}">${ok ? '✅ Correct!' : '❌ Wrong'}</div>
            <span style="font-size:0.8rem; opacity:0.7;"><i class="fas fa-clock"></i> ${timeTaken}s</span>
        </div>
        <div style="margin-top:8px">${mcq.explanation}</div>
    `;

    saveStats(subj, topic, ok, timeTaken);

    // Trigger MathJax for the newly shown explanation
    if (window.MathJax) MathJax.typesetPromise([exp]).catch(() => { });
}

// =========================================================================
// FEATURE 3: TRACKER
// =========================================================================
function saveStats(subj, topic, ok, timeTaken) {
    if (!userStats[activeTrack]) userStats[activeTrack] = {};
    if (!userStats[activeTrack][subj]) userStats[activeTrack][subj] = { correct: 0, total: 0, bestTime: 999, topics: {} };
    userStats[activeTrack][subj].total++;
    if (ok) {
        userStats[activeTrack][subj].correct++;
        if (timeTaken < (userStats[activeTrack][subj].bestTime || 999)) {
            userStats[activeTrack][subj].bestTime = timeTaken;
        }
    }
    if (!userStats[activeTrack][subj].topics[topic]) userStats[activeTrack][subj].topics[topic] = { correct: 0, total: 0 };
    userStats[activeTrack][subj].topics[topic].total++;
    if (ok) userStats[activeTrack][subj].topics[topic].correct++;
    localStorage.setItem('entrywala_stats', JSON.stringify(userStats));
}

function updateTrackerUI() {
    const c = document.getElementById('stats-container');
    if (!c) return;
    const ts = userStats[activeTrack] || {};
    const subs = Object.keys(ts);

    if (!subs.length) {
        c.innerHTML = '<p style="color:hsl(var(--muted-foreground));padding:20px 0">No practice data yet. Generate MCQs first!</p>';
        return;
    }

    c.innerHTML = subs.map(sub => {
        const d = ts[sub];
        const pct = Math.round(d.correct / d.total * 100);
        const weak = pct < 50;
        const best = d.bestTime && d.bestTime < 999 ? `${d.bestTime}s` : '--';
        return `<div class="stat-card">
            <div>
                <strong>${sub}</strong>${weak ? ' <span class="weak-badge">Weak</span>' : ''}<br>
                <small style="color:hsl(var(--muted-foreground))">${d.correct}/${d.total} correct · Best: ${best}</small>
            </div>
            <div class="stat-pct" style="color:${weak ? '#ef4444' : 'hsl(var(--secondary))'}">${pct}%</div>
        </div>`;
    }).join('');

    const mocks = mockHistory.filter(m => m.track === activeTrack);
    if (mocks.length) {
        c.innerHTML += `<div style="grid-column:1/-1;margin-top:8px"><h4 style="color:hsl(var(--primary));margin-bottom:12px"><i class="fas fa-history"></i> Past Mock Tests</h4></div>`;
        [...mocks].reverse().forEach(m => {
            c.innerHTML += `<div class="stat-card" style="background:hsl(var(--primary)/0.05);border:1px dashed hsl(var(--primary)/0.25)">
                <div><strong>${m.topic}</strong><br><small style="color:hsl(var(--muted-foreground))">${m.date}</small></div>
                <div class="stat-pct">${m.score}/${m.total} <small>(${m.percent}%)</small></div>
            </div>`;
        });
    }
}

async function generateRevisionPlan() {
    const ts = userStats[activeTrack] || {};
    if (!Object.keys(ts).length) { showToast('Practice MCQs first to get a personalized plan!', 'warn'); return; }

    const btn = document.querySelector('#tab-tracker .btn-generate');
    const ld = document.getElementById('plan-loader');
    const rc = document.getElementById('revision-plan-container');
    if (btn) btn.style.display = 'none';
    if (ld) ld.style.display = 'block';

    const prompt = `Student Stats for ${activeTrack}: ${JSON.stringify(ts)}.
    TASK: Create a 4-DAY INTENSIVE REVISION PLAN based on these stats.
    FORMAT: For each day:
    SECTION: Day [Number] - [Focus Topic]
    - English: Specific focus points and shortcuts.
    - Urdu: اہم نکات اور شارٹ ٹرکس.
    RULES: 1. NO Markdown. 2. Bilingual required for every day. 3. Compact but detailed.`;

    const res = await callGemini(prompt, false, false, 'chat');
    if (ld) ld.style.display = 'none';
    if (rc) {
        rc.style.display = 'block';
        rc.innerHTML = `
            <div class="card shadow-elegant animate-scale-in" style="margin-top:25px; border-top: 4px solid hsl(var(--secondary));">
                <div style="display:flex; align-items:center; gap:12px; margin-bottom:20px; border-bottom:1px solid hsl(var(--border)); padding-bottom:15px;">
                    <div class="subject-card-icon" style="background:hsl(var(--secondary)/0.1); color:hsl(var(--secondary)); width:45px; height:45px; font-size:1.3rem;"><i class="fas fa-calendar-alt"></i></div>
                    <h3 style="margin:0; font-weight:800; font-size:1.3rem;">Your 4-Day AI Revision Plan</h3>
                </div>
                <div class="revision-plan-content" style="line-height:1.8; font-size:1.05rem;">${md(res)}</div>
            </div>`;
        // Trigger MathJax for the new plan
        if (window.MathJax) MathJax.typesetPromise([rc]).catch(() => { });
    }
    if (btn) btn.style.display = 'block';
}

async function estimateMerit() {
    const fsc = document.getElementById('fsc-score')?.value;
    const mock = document.getElementById('mock-avg-score')?.value;
    if (!fsc || !mock) { showToast('Fill both score fields to see your estimate.', 'warn'); return; }

    const ld = document.getElementById('merit-loader');
    const rc = document.getElementById('merit-result');
    if (ld) ld.style.display = 'block';
    if (rc) rc.style.display = 'none';

    const prompt = `Student Stats: FSc ${fsc}%, mock test ${mock}% for ${activeTrack}. 
    TASK: Estimate aggregate percentage and suggest 3 matching universities. 
    FORMAT: 
    SECTION: Predicted Aggregate
    SECTION: Recommended Universities
    SECTION: Action Plan
    RULES: 1. NO Markdown. 2. Provide content in both English and Urdu (باکس میں اردو بھی لکھیں).`;

    const res = await callGemini(prompt, false, false, 'chat');

    if (ld) ld.style.display = 'none';
    if (rc) {
        rc.style.display = 'block';
        rc.innerHTML = `
            <div class="card shadow-elegant animate-scale-in" style="margin-top:25px; border-top: 4px solid hsl(var(--primary));">
                <div style="display:flex; align-items:center; gap:12px; margin-bottom:20px; border-bottom:1px solid hsl(var(--border)); padding-bottom:15px;">
                    <div class="subject-card-icon" style="background:hsl(var(--primary)/0.1); color:hsl(var(--primary)); width:45px; height:45px; font-size:1.3rem;"><i class="fas fa-chart-line"></i></div>
                    <h3 style="margin:0; font-weight:800; font-size:1.3rem;">Merit Estimate & Guidance</h3>
                </div>
                <div class="merit-result-content" style="line-height:1.8; font-size:1.05rem;">${md(res)}</div>
            </div>`;
        // Trigger MathJax for any formulas in merit estimate
        if (window.MathJax) MathJax.typesetPromise([rc]).catch(() => { });
    }
}

// =========================================================================
// TRACK DATA
// =========================================================================
const TRACK_DATA = {
    ECAT: {
        label: 'Engineering Track', background: 'FSc Pre-Engineering', totalMCQs: 100,
        universities: ['MUET', 'NUST', 'PIEAS', 'GIKI', 'FAST', 'UET Lahore', 'UET Taxila', 'NED', 'COMSATS', 'ITU'],
        subjects: [
            { name: 'Physics', mcqs: 30, icon: 'fas fa-atom' },
            { name: 'Chemistry', mcqs: 30, icon: 'fas fa-flask' },
            { name: 'Math', mcqs: 30, icon: 'fas fa-square-root-alt' },
            { name: 'English', mcqs: 10, icon: 'fas fa-book-open' }
        ]
    },
    MDCAT: {
        label: 'Medical Track', background: 'FSc Pre-Medical · PMDC', totalMCQs: 180,
        universities: ['LUMHS', 'NUMS', 'DOW', 'JSMU', 'KEMU', 'SZABMU', 'UHS Punjab', 'KMU', 'BMC'],
        subjects: [
            { name: 'Biology', mcqs: 68, icon: 'fas fa-dna' },
            { name: 'Chemistry', mcqs: 54, icon: 'fas fa-flask' },
            { name: 'Physics', mcqs: 36, icon: 'fas fa-atom' },
            { name: 'English', mcqs: 18, icon: 'fas fa-book-open' },
            { name: 'Logical Reasoning', mcqs: 4, icon: 'fas fa-brain' }
        ]
    },
    BCAT: {
        label: 'Business Track', background: 'Commerce / Pre-Engineering', totalMCQs: null,
        universities: ['IBA', 'IBA Karachi', 'LUMS', 'NUST Business', 'CBM', 'IMSciences'],
        subjects: [
            { name: 'English / Verbal', mcqs: null, icon: 'fas fa-book-open' },
            { name: 'Math / Quant', mcqs: null, icon: 'fas fa-calculator' },
            { name: 'Analytical Reasoning', mcqs: null, icon: 'fas fa-brain' },
            { name: 'General Knowledge', mcqs: null, icon: 'fas fa-globe-asia' }
        ]
    }
};

let selectedUniversity = '';

function selectUniversity(name, el) {
    selectedUniversity = name;
    document.querySelectorAll('.uni-tag').forEach(t => t.classList.remove('uni-tag-active'));
    if (el) el.classList.add('uni-tag-active');

    const lb = document.getElementById('roadmap-uni-label');
    const sb = document.getElementById('roadmap-strategy-btn');
    if (lb) lb.innerText = name;
    if (sb) sb.style.display = 'block';

    // Check for cached strategy
    const cacheKey = `roadmap_${activeTrack}_${name}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
        try {
            const data = JSON.parse(cached);
            renderRoadmapResult(data, name);
            if (sb) sb.innerText = "🔄 Update Strategy";
        } catch (e) { localStorage.removeItem(cacheKey); }
    } else {
        if (sb) sb.innerText = "🚀 Generate Strategy & Materials";
        document.getElementById('roadmap-strategy-result').style.display = 'none';
        document.getElementById('roadmap-videos-result').style.display = 'none';
    }

    if (sb) {
        sb.classList.add('animate-pulse');
        setTimeout(() => sb.classList.remove('animate-pulse'), 2000);
    }
}

function preSelectUniversity(name) {
    // If no track selected, assume based on university
    if (!activeTrack) {
        if (['AKU', 'KE', 'UHS', 'DUHS', 'SZABMU'].includes(name)) selectTrack('MDCAT');
        else if (['NUST', 'FAST', 'GIKI', 'UET', 'PIEAS', 'MUET'].includes(name)) selectTrack('ECAT');
        else if (['LUMS', 'IBA', 'LSE', 'CBM'].includes(name)) selectTrack('BCAT');
        else selectTrack('ECAT'); // Default
    }

    selectedUniversity = name;
    switchTab('roadmap', document.querySelector('[onclick*="roadmap"]'));

    // Give DOM time to render tags
    setTimeout(() => {
        const tag = Array.from(document.querySelectorAll('.uni-tag')).find(t => t.innerText.includes(name));
        if (tag) selectUniversity(name, tag);
        else {
            // If the uni isn't in current track, just update label
            const lb = document.getElementById('roadmap-uni-label');
            if (lb) lb.innerText = name;
            const sb = document.getElementById('roadmap-strategy-btn');
            if (sb) sb.style.display = 'block';
        }
    }, 200);
}

function renderRoadmap() {
    const c = document.getElementById('roadmap-container');
    if (!c || !activeTrack) return;
    const d = TRACK_DATA[activeTrack];
    if (!d) return;
    // Don't clear selectedUniversity if it was set via deep-link

    const uniTags = d.universities.map(u =>
        `<span class="uni-tag" onclick="selectUniversity('${u}',this)"><i class="fas fa-university"></i> ${u}</span>`
    ).join('');

    const cards = d.subjects.map(s => {
        const pct = (s.mcqs && d.totalMCQs) ? Math.round(s.mcqs / d.totalMCQs * 100) : null;
        return `<div class="subject-card hover-scale">
            <div class="subject-card-icon"><i class="${s.icon}"></i></div>
            <div style="flex:1">
                <div class="subject-card-name">${s.name}</div>
                <div class="subject-card-mcqs">${s.mcqs !== null ? s.mcqs + ' MCQs' : '—'}</div>
                ${pct !== null ? `<div class="subject-card-bar"><div class="subject-card-bar-fill" style="width:${pct}%"></div></div>` : ''}
            </div>
            ${pct !== null ? `<div class="subject-card-pct-badge">${pct}%</div>` : ''}
        </div>`;
    }).join('');

    c.innerHTML = `
        <div class="roadmap-header">
            <div class="roadmap-track-badge">${activeTrack}</div>
            <div>
                <h3 class="roadmap-track-title">${d.label}</h3>
                <p class="roadmap-track-sub">${d.background}${d.totalMCQs ? ' · ' + d.totalMCQs + ' MCQs Total' : ''}</p>
            </div>
        </div>
        <div class="roadmap-section">
            <h4 class="roadmap-section-title"><i class="fas fa-university"></i> Target Universities</h4>
            <p style="font-size:.9rem;color:hsl(var(--muted-foreground));margin-bottom:14px">👆 Click to get personalized strategy.</p>
            <div class="uni-tags-grid">${uniTags}</div>
        </div>
        <div class="roadmap-section">
            <h4 class="roadmap-section-title"><i class="fas fa-book"></i> Subject Breakdown</h4>
            <div class="subject-cards-grid">${cards}</div>
        </div>
        <div class="roadmap-section">
            <h4 class="roadmap-section-title"><i class="fas fa-magic"></i> AI Strategy for <span id="roadmap-uni-label" style="color:hsl(var(--secondary))">—</span></h4>
            <p style="color:hsl(var(--muted-foreground));margin-bottom:15px;font-size:.95rem">Select university above → get tailored study plan + YouTube resources.</p>
            <button class="btn-generate bg-gradient-secondary shadow-soft hover-scale" id="roadmap-strategy-btn" style="display:none" onclick="generateRoadmapStrategy()">
                <i class="fas fa-rocket"></i> Generate Strategy & Materials
            </button>
            <div class="loader animate-pulse" id="roadmap-loader" style="display:none">Building your strategy…</div>
            <div id="roadmap-strategy-result" style="display:none"></div>
            <div id="roadmap-videos-result"   style="display:none"></div>
        </div>`;
}

async function generateRoadmapStrategy() {
    if (!selectedUniversity) { showToast('Select a university first.', 'warn'); return; }
    const d = TRACK_DATA[activeTrack];
    const btn = document.getElementById('roadmap-strategy-btn');
    document.getElementById('roadmap-loader').style.display = 'block';
    if (btn) btn.disabled = true;

    const subjs = d.subjects.map(s => s.name).join(', ');
    const prompt = `Comprehensive Admission Strategy for ${activeTrack} to ${selectedUniversity}. Subjects: ${subjs}.
    
    INCLUDE:
    1. SECTION: Admission Criteria (Aggregate formula, required marks, weightage).
    2. SECTION: Important Dates (Expected test dates, registration).
    3. SECTION: Week-by-Week Study Plan (Specific topics to cover).
    4. SECTION: Study Materials (Recommended books/resources).
    5. SECTION: Entry Test Shortcuts (University specific patterns).
    
    RULES: 1. NO Markdown (#, *). 2. Use 'SECTION: Title Name' for headings.
    Return JSON: {"strategy":"content here","youtubeQueries":["query1","query2"]}`;

    const raw = await callGemini(prompt, true, false, 'roadmap');
    document.getElementById('roadmap-loader').style.display = 'none';
    if (btn) btn.disabled = false;

    if (raw.startsWith('API Error')) {
        showToast(raw, 'error');
        return;
    }

    try {
        const json = extractJSON(raw);
        // Cache the result
        localStorage.setItem(`roadmap_${activeTrack}_${selectedUniversity}`, JSON.stringify(json));
        renderRoadmapResult(json, selectedUniversity);
    } catch (e) {
        showToast('Error building roadmap.', 'error');
    }
}

async function renderRoadmapResult(json, uniName) {
    const resDiv = document.getElementById('roadmap-strategy-result');
    resDiv.style.display = 'block';
    resDiv.innerHTML = `
        <div class="card shadow-elegant roadmap-strategy-card animate-scale-in" style="margin-top:25px; border-left: 4px solid hsl(var(--primary));">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:20px;">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div class="subject-card-icon" style="background:hsl(var(--primary)/0.1); color:hsl(var(--primary)); width:50px; height:50px; font-size:1.5rem;"><i class="fas fa-route"></i></div>
                    <div>
                        <h3 style="margin:0; font-weight:800; font-size:1.4rem;">${uniName} Strategy</h3>
                        <p style="margin:0; opacity:0.7; font-size:0.9rem;">Personalized for ${activeTrack}</p>
                    </div>
                </div>
                <button class="btn-generate bg-gradient-secondary shadow-soft hover-scale" style="padding: 6px 12px; font-size: 0.85rem;" onclick="downloadNotes(this, '${uniName} Roadmap')">
                    📄 Download PDF
                </button>
            </div>
            <div class="strategy-content" style="line-height:1.7; font-size:1.05rem;">${md(json.strategy)}</div>
        </div>`;

    if (json.youtubeQueries?.length) {
        const vd = document.getElementById('roadmap-videos-result');
        vd.style.display = 'block';
        vd.innerHTML = `<div class="youtube-section" style="margin-top:15px">
            <div class="youtube-section-title"><i class="fab fa-youtube"></i> Recommended Materials for ${uniName}</div>
            <div id="rv-grid" class="video-grid"></div></div>`;

        const all = [], seen = new Set();
        for (const q of json.youtubeQueries) {
            (await fetchYouTubeVideos(q + ' ' + activeTrack)).forEach(v => { if (!seen.has(v.id)) { seen.add(v.id); all.push(v); } });
        }
        const pid = 'rp' + Date.now();
        vd.querySelector('.youtube-section').insertAdjacentHTML('afterbegin', `<div id="player-${pid}" style="margin-bottom:15px"></div>`);
        document.getElementById('rv-grid').innerHTML = all.slice(0, 9).map(v => videoCard(v, pid)).join('');
    }

    if (window.MathJax) MathJax.typesetPromise([resDiv]).catch(() => { });
}

// =========================================================================
// FEATURE 5: MIND MAP (Fixed for [object Object] bug)
// =========================================================================
async function generateMindMap() {
    const topic = document.getElementById('mindmap-topic').value.trim();
    if (!topic) return;

    document.getElementById('mindmap-loader').style.display = 'block';
    document.getElementById('mindmap-container').style.display = 'none';

    const ti = TRACK_DATA[activeTrack];
    const subjs = ti ? ti.subjects.map(s => s.name).join(', ') : '';

    // Tighter prompt focusing ONLY on the specific topic and its technical details
    const prompt = `Create a laser-focused Mind Map for the specific topic: "${topic}" in the context of ${activeTrack}.
    CONTENT: Include ONLY concepts and facts directly related to "${topic}". Do NOT include generic ${activeTrack} info.
    STRUCTURE: Root is "${topic}". Branches are sub-topics. Leaves are key facts/laws/formulas.
    STRICT JSON ONLY: { "topic": "${topic}", "children": [{ "name": "Branch", "children": ["Leaf 1", "Leaf 2"] }] }`;

    try {
        const timeout = new Promise((_, r) => setTimeout(() => r(new Error('Timeout — try simpler topic.')), 60000));
        const gen = (async () => {
            const raw = await callGemini(prompt, true, true, 'mindmap');
            if (raw.startsWith('API Error')) throw new Error(raw);

            const modal = document.getElementById('mindmap-modal');
            modal.style.display = 'flex';

            const data = extractJSON(raw); // Use our bulletproof extractor

            // Bulletproof trimmer that handles strings AND objects safely
            const trim = (t, n = 58) => {
                let str = typeof t === 'string' ? t : (t.name || t.topic || 'Detail');
                // CLEAN FOR MERMAID: Remove parentheses and brackets as they break Mermaid syntax
                str = str.replace(/[\(\)\[\]\{\}]/g, '');
                return str.length > n ? str.slice(0, n - 2) + '…' : str;
            };

            let code = `mindmap\n  root(("${trim(data.topic)}")) \n`;

            (data.children || []).forEach(c => {
                code += `    ("${trim(c, 52)}") \n`;
                (c.children || []).forEach(l => {
                    code += `      ("${trim(l, 46)}") \n`;
                });
            });

            document.getElementById('modal-topic-title').innerText = `🧠 ${data.topic}`;
            modal.querySelector('.btn-export').style.display = 'flex';

            const out = document.getElementById('mermaid-output-full');
            out.removeAttribute('data-processed');
            out.innerHTML = code;

            await Promise.race([
                mermaid.run({ nodes: [out] }),
                new Promise((_, r) => setTimeout(() => r(new Error('Render timeout')), 9000))
            ]);
        })();
        await Promise.race([gen, timeout]);
    } catch (e) {
        const modal = document.getElementById('mindmap-modal');
        modal.style.display = 'flex';
        document.getElementById('modal-topic-title').innerText = 'Error';
        modal.querySelector('.btn-export').style.display = 'none';
        document.getElementById('mermaid-output-full').innerHTML = `
            <div class="card animate-scale-in" style="text-align:center;padding:40px;max-width:560px;margin:auto;border:1px solid rgba(239,68,68,.3)">
                <div style="font-size:3rem;margin-bottom:18px">⚠️</div>
                <p style="font-size:1.1rem;line-height:1.7">${e.message || 'Error generating mind map. Try a different topic.'}</p>
                <button class="btn-generate bg-gradient-primary shadow-soft" style="margin-top:18px;width:auto;padding:10px 24px" onclick="generateMindMap()">Try Again</button>
            </div>`;
    } finally {
        document.getElementById('mindmap-loader').style.display = 'none';
    }
}

// =========================================================================
// FEATURE: EXPORT MIND MAP (FIXED FOR MERMAID SVGs)
// =========================================================================
function exportMindMap() {
    const svg = document.querySelector('#mermaid-output-full svg');
    if (!svg) { showToast('Generate a mind map first.', 'warn'); return; }

    // 1. Get exact dimensions and add padding
    const bbox = svg.getBoundingClientRect();
    const padding = 40;
    const width = bbox.width + padding * 2;
    const height = bbox.height + padding * 2;

    // 2. Clone the SVG so we don't mess up the live one on the screen
    const clonedSvg = svg.cloneNode(true);

    // Ensure strict XML namespaces (Browsers reject SVGs without these)
    clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clonedSvg.setAttribute('width', width);
    clonedSvg.setAttribute('height', height);

    // 3. Inject a solid background color based on the current theme
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const bgColor = isDark ? '#0f172a' : '#ffffff';

    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', bgColor);
    clonedSvg.insertBefore(bgRect, clonedSvg.firstChild);

    // 4. Adjust the viewBox to account for our new padding
    const currentViewBox = clonedSvg.getAttribute('viewBox');
    if (currentViewBox) {
        const [x, y, w, h] = currentViewBox.split(' ').map(Number);
        clonedSvg.setAttribute('viewBox', `${x - padding} ${y - padding} ${w + padding * 2} ${h + padding * 2}`);
    }

    // 5. Serialize and safely encode to a Data URI (Bypasses Canvas security blocks)
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clonedSvg);
    const encodedData = encodeURIComponent(svgString).replace(/'/g, '%27').replace(/"/g, '%22');
    const imgSrc = `data:image/svg+xml;charset=utf-8,${encodedData}`;

    // 6. Draw to Canvas and Export
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const img = new Image();
    img.crossOrigin = "Anonymous";

    img.onload = function () {
        ctx.drawImage(img, 0, 0);
        try {
            const pngUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `EntryWala_MindMap_${Date.now()}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            showToast('🎨 Mind map downloaded as PNG', 'success');
        } catch (err) {
            console.error("Canvas export failed:", err);
            showToast('Export failed. Downloading as SVG instead.', 'warn');
            triggerFallbackSvg(imgSrc);
        }
    };

    img.onerror = () => {
        console.error("Image loading failed - likely due to foreignObject security limits.");
        showToast('PNG export blocked by browser. Downloading as SVG instead.', 'warn');
        triggerFallbackSvg(imgSrc);
    };

    img.src = imgSrc;

    // Fallback: If PNG fails, download the raw SVG
    function triggerFallbackSvg(url) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `EntryWala_MindMap_${Date.now()}.svg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }
}

// =========================================================================
// FEATURE 6: MOCK TEST — FIXED
// =========================================================================
async function startMockTest() {
    const subjVal = document.getElementById('mock-subject')?.value || 'General';
    const topicVal = document.getElementById('mock-topic')?.value.trim() || 'Whole Syllabus';
    const countEl = document.getElementById('mock-count');
    const timeEl = document.getElementById('mock-time');

    mockTotalCount = parseInt(countEl?.value || '10');
    if (isNaN(mockTotalCount) || mockTotalCount < 1) mockTotalCount = 10;
    if (mockTotalCount > 100) mockTotalCount = 100;

    const selectedTimeMinutes = parseInt(timeEl?.value || '60');

    const setup = document.getElementById('mock-setup');
    const active = document.getElementById('mock-active');
    const results = document.getElementById('mock-results');
    const loader = document.getElementById('mock-loader');

    if (setup) setup.style.display = 'none';
    if (results) results.style.display = 'none';
    if (loader) loader.style.display = 'block';
    if (active) active.style.display = 'none';

    const prompt = `Generate exactly ${mockTotalCount} unique ${activeTrack} MCQs.
    Subject: ${subjVal}, Topic: ${topicVal}.
    
    CRITICAL: Return a JSON ARRAY of exactly ${mockTotalCount} objects.
    RULES: 1. NO Markdown (#, *). 2. Use LaTeX strictly ($...$) for math/science. 
    Template: [{"question":"...","options":{"A":"...","B":"...","C":"...","D":"..."},"answer":"A", "explanation":"Detailed logic and tips"}]`;

    const raw = await callGemini(prompt, true, true, 'mcq');
    if (loader) loader.style.display = 'none';

    if (raw.startsWith('API Error')) {
        if (setup) setup.style.display = 'block';
        showToast(raw, 'error');
        return;
    }

    try {
        mockQuestions = extractJSON(raw);
        mockIndex = 0;
        mockScore = 0;
        mockTimeLeft = selectedTimeMinutes * 60;

        if (active) {
            active.style.display = 'block';
            active.innerHTML = `
        <div class="mock-header-bar">
                    <div class="mock-info"><span id="mock-track-label">${activeTrack}</span> · Q<span id="mock-q-num">1</span>/${mockQuestions.length}</div>
                    <div id="mock-timer" class="mock-timer-disp">--:--</div>
                </div>
                <div class="mock-q-card">
                    <p id="mock-q-text" style="font-size:1.1rem;line-height:1.7;margin-bottom:18px;font-weight:500"></p>
                    <div id="mock-options"></div>
                </div>
                <button id="mock-next-btn" class="btn-generate bg-gradient-primary hover-scale" style="display:none;margin-top:16px" onclick="nextMockQuestion()">Next →</button>`;
        }

        renderMockQuestion();

        if (mockTimer) clearInterval(mockTimer);
        const tick = () => {
            const el = document.getElementById('mock-timer');
            if (el) {
                const m = Math.floor(mockTimeLeft / 60).toString().padStart(2, '0');
                const s = (mockTimeLeft % 60).toString().padStart(2, '0');
                el.textContent = `${m}:${s} `;
                el.style.color = mockTimeLeft < 60 ? '#ef4444' : mockTimeLeft < 120 ? '#f59e0b' : '';
            }
            if (mockTimeLeft <= 0) finishMockTest();
            else mockTimeLeft--;
        };
        tick();
        mockTimer = setInterval(tick, 1000);

    } catch (e) {
        if (setup) setup.style.display = 'block';
        showToast('Parse error — try again.', 'error');
    }
}

function renderMockQuestion() {
    if (mockIndex >= mockQuestions.length) { finishMockTest(); return; }
    const q = mockQuestions[mockIndex];
    const get = (id) => document.getElementById(id);
    if (get('mock-q-num')) get('mock-q-num').innerText = mockIndex + 1;

    // FIXED: Use innerHTML to support LaTeX/Markdown in mock questions
    const qText = get('mock-q-text');
    if (qText) {
        qText.innerHTML = q.question;
        // Trigger MathJax for the question
        if (window.MathJax) MathJax.typesetPromise([qText]).catch(() => { });
    }

    if (get('mock-next-btn')) get('mock-next-btn').style.display = 'none';
    const opts = get('mock-options');
    if (opts) {
        opts.innerHTML = '';
        for (const [k, v] of Object.entries(q.options)) {
            const btn = document.createElement('button');
            btn.className = 'mcq-option';
            btn.innerHTML = `<span class="opt-key">${k})</span> ${v}`;
            btn.onclick = () => selectMockAnswer(k, btn);
            opts.appendChild(btn);
        }
        // Trigger MathJax for options
        if (window.MathJax) MathJax.typesetPromise([opts]).catch(() => { });
    }
}

function selectMockAnswer(chosen, btnEl) {
    document.querySelectorAll('#mock-options .mcq-option').forEach(b => b.style.pointerEvents = 'none');
    const q = mockQuestions[mockIndex];
    q.userAnswer = chosen; // Store user choice for review

    if (chosen === q.answer) {
        btnEl.classList.add('correct');
        mockScore++;
    } else {
        btnEl.classList.add('wrong');
        document.querySelectorAll('#mock-options .mcq-option').forEach(b => {
            if (b.querySelector('.opt-key')?.innerText.includes(q.answer)) b.classList.add('correct');
        });
    }
    const nb = document.getElementById('mock-next-btn');
    if (nb) nb.style.display = 'block';
}

function nextMockQuestion() { mockIndex++; renderMockQuestion(); }

async function finishMockTest() {
    if (mockTimer) clearInterval(mockTimer);
    const active = document.getElementById('mock-active');
    const results = document.getElementById('mock-results');
    if (active) active.style.display = 'none';
    if (results) results.style.display = 'block';

    const total = mockQuestions.length || 1;
    const pct = Math.round(mockScore / total * 100);
    const color = pct >= 70 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
    const msg = pct >= 70 ? '🎉 Shabaash! Excellent performance!' : pct >= 50 ? '💪 Good effort! Keep pushing.' : '📚 Needs improvement. More practice!';

    const sc = document.getElementById('mock-final-score');
    if (sc) sc.innerHTML = `<span style="color:${color}">${mockScore}/${total}</span><small style="font-size:1.5rem;color:hsl(var(--muted-foreground))">(${pct}%)</small>`;

    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const top = document.getElementById('mock-topic')?.value.trim() || 'Mixed';
    mockHistory.push({ track: activeTrack, topic: top, score: mockScore, total, percent: pct, date });
    localStorage.setItem('entrywala_mock_history', JSON.stringify(mockHistory));

    updateXP(50, 'Mock Test Completed');

    const sum = document.getElementById('mock-ai-summary');
    if (sum) {
        sum.innerHTML = `<div style="color:hsl(var(--primary));margin-bottom:8px;font-size:1.1rem">${msg}</div><span class="loader animate-pulse" style="display:block">AI is evaluating…</span>`;
        const prompt = `${activeTrack} student scored ${mockScore}/${total} (${pct}%) on mock test. 2 encouraging sentences evaluating this. ${appLanguage === 'ur' ? 'Urdu Script (اردو)' : 'English'}.`;
        const ev = await callGemini(prompt, false, true);
        sum.innerHTML = `
            <div style="color:hsl(var(--primary));margin-bottom:8px;font-size:1.1rem;font-weight:600;">${msg}</div>
            <p style="line-height:1.7; margin-bottom:20px; text-align: justify;">${ev}</p>
            
            <div style="border-top:1px solid hsl(var(--border)); padding-top:20px;">
                <h4 style="margin-bottom:15px;"><i class="fas fa-check-circle"></i> Answer Key & Explanations</h4>
                <div class="mock-review-list">
                    ${mockQuestions.map((q, i) => `
                        <div class="card shadow-soft" style="margin-bottom:15px; border-left: 4px solid ${q.userAnswer === q.answer ? '#10b981' : '#ef4444'}">
                            <div style="font-weight:600; margin-bottom:12px;">Q${i + 1}: ${md(q.question)}</div>
                            <div style="font-size:0.95rem; margin-bottom:12px; padding: 8px; background: hsl(var(--background)); border-radius: 6px; border: 1px solid hsl(var(--border));">
                                <span style="color:#10b981; font-weight:800;">Correct: ${q.answer}</span>
                                <span style="margin: 0 10px; color: hsl(var(--muted-foreground)); opacity: 0.5;">|</span>
                                <span style="color:${q.userAnswer === q.answer ? '#10b981' : '#ef4444'}; font-weight:800;">
                                    Your Answer: ${q.userAnswer || 'Skipped'}
                                </span>
                            </div>
                            <div class="mock-explanation-box" style="background:hsl(var(--primary)/0.05); padding:15px; border-radius:8px; font-size:0.95rem; line-height:1.8; border-left: 3px solid hsl(var(--primary)/0.3);">
                                <strong style="color:hsl(var(--primary)); display:block; margin-bottom:8px; font-size:1rem;"><i class="fas fa-lightbulb"></i> Explanation:</strong>
                                <div class="explanation-text" style="text-align: justify;">${md(q.explanation)}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        // Trigger MathJax for the results
        if (window.MathJax) MathJax.typesetPromise([sum]).catch(() => { });
    }

    // Add restart button
    if (results) {
        results.insertAdjacentHTML('beforeend', `
            <button class="btn-generate bg-gradient-primary hover-scale" style="margin-top:20px" onclick="document.getElementById('mock-setup').style.display='block';document.getElementById('mock-results').style.display='none'">
                <i class="fas fa-redo"></i> Take Another Test
            </button>`);
    }
}

// =========================================================================
// TOAST NOTIFICATIONS
// =========================================================================
function showToast(msg, type = 'info') {
    const colors = { info: '#3b82f6', warn: '#f59e0b', error: '#ef4444' };
    const t = document.createElement('div');
    t.style.cssText = `position:fixed;top:16px;right:16px;background:hsl(var(--card));border:1px solid ${colors[type] || colors.info};color:hsl(var(--foreground));padding:12px 18px;border-radius:12px;font-size:13px;z-index:99999;max-width:300px;box-shadow:0 8px 24px rgba(0,0,0,.2);animation:slideInToast .2s ease;font-family:inherit`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => {
        t.style.animation = 'slideInToast .2s ease reverse';
        setTimeout(() => t.remove(), 200);
    }, 3500);
}

// =========================================================================
// GLOBAL EXPORTS FOR INLINE HTML EVENT HANDLERS
// =========================================================================
window.toggleTheme = toggleTheme;
window.selectTrack = selectTrack;
window.switchTab = switchTab;
window.resetTrack = resetTrack;
window.toggleMobileNavMenu = toggleMobileNavMenu;
window.sendMessage = sendMessage;
window.generateMCQ = generateMCQ;
window.generateRevisionPlan = generateRevisionPlan;
window.estimateMerit = estimateMerit;
window.generateMindMap = generateMindMap;
window.startMockTest = startMockTest;
window.nextMockQuestion = nextMockQuestion;
window.exportMindMap = exportMindMap;
window.closeMindMapModal = closeMindMapModal;
window.selectUniversity = selectUniversity;
window.refreshVideos = refreshVideos;
window.openVideoModal = openVideoModal;
window.closeVideoModal = closeVideoModal;
window.generateRoadmapStrategy = generateRoadmapStrategy;

// =========================================================================
// CLEAR CACHE
// =========================================================================
function clearAppCache() {
    if (confirm('Are you sure you want to clear all saved data and cache?')) {
        localStorage.clear();
        sessionStorage.clear();
        window.location.reload();
    }
}
window.clearAppCache = clearAppCache;

// =========================================================================
// BULLETPROOF MODAL CLOSER
// =========================================================================
function closeMindMapModal() {
    const modal = document.getElementById('mindmap-modal');
    if (modal) {
        modal.style.display = 'none';
        // Restore background scrolling just in case it got locked
        document.body.style.overflow = '';
    }
}

// Attach it to the X button manually as a failsafe
document.addEventListener('DOMContentLoaded', () => {
    const closeBtn = document.querySelector('.btn-close-modal');
    if (closeBtn) closeBtn.addEventListener('click', closeMindMapModal);
});

// =========================================================================
// DOWNLOAD NOTES (PDF)
// =========================================================================
function downloadNotes(btn, topic) {
    // 1. Identify the container (Chat Message, Roadmap, or Generic Card)
    const container = btn.closest('.msg.model') || btn.closest('.roadmap-strategy-card') || btn.closest('.card');
    if (!container) return;

    // Create a clone to manipulate without affecting live UI
    const clone = container.cloneNode(true);

    // Remove interactive buttons from the clone so they don't show in PDF
    clone.querySelectorAll('button, .btn-generate').forEach(b => b.remove());

    let printArea = document.getElementById('print-area');
    if (!printArea) {
        printArea = document.createElement('div');
        printArea.id = 'print-area';
        document.body.appendChild(printArea);
    }

    // 2. Build the print-ready HTML
    printArea.innerHTML = `
        <div class="print-header" style="text-align:center; margin-bottom: 30px; border-bottom: 2px solid #111; padding-bottom: 15px;">
            <h1 style="margin:0; font-family: 'Cambria', serif; color: #000; font-size: 28pt;">EntryWala AI</h1>
            <p style="margin:5px 0 0 0; color:#333; font-size:12pt; font-weight: bold;">
                Study Notes: ${topic || activeTrack}
            </p>
            <p style="margin:2px 0 0 0; color:#777; font-size:10pt;">Generated on ${new Date().toLocaleDateString()}</p>
        </div>
        <div class="print-content">
            ${clone.innerHTML}
        </div>
        <div style="margin-top: 50px; text-align: center; font-size: 10pt; color: #999; border-top: 1px solid #eee; padding-top: 10px;">
            © ${new Date().getFullYear()} EntryWala AI - Preparation for MDCAT, ECAT, BCAT
        </div>
    `;

    // 3. Trigger Print (which saves as PDF in most modern browsers)
    window.onafterprint = () => { printArea.innerHTML = ''; };
    window.print();
}
window.downloadNotes = downloadNotes;
