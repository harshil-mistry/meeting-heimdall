// Demo UI script wired to Flask endpoints
(function () {
    const threadsGroupId = 'animated-threads';
    const threadsGroup = document.getElementById(threadsGroupId);
    if (threadsGroup) {
        for (let i = 0; i < 12; i++) {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const y = 100 + i * 50;
            path.setAttribute('d', `M-100 ${y} C 200 ${y - 40}, 400 ${y + 40}, 700 ${y} S 1100 ${y - 40}, 1300 ${y}`);
            path.setAttribute('stroke', i % 3 === 0 ? 'url(#neonPulse1)' : (i % 3 === 1 ? 'url(#neonPulse2)' : 'url(#neonPulse3)'));
            path.setAttribute('stroke-width', String(0.8 + (i % 3) * 0.3));
            path.setAttribute('fill', 'none');
            path.setAttribute('filter', 'url(#neonGlow)');
            path.style.opacity = String(0.25 + (i % 3) * 0.1);
            path.style.animation = `flow${i % 3} ${18 + i * 0.8}s ease-in-out ${i * 0.3}s infinite alternate`;
            threadsGroup.appendChild(path);
        }
    }

    // Mobile menu
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    mobileBtn?.addEventListener('click', () => mobileMenu?.classList.toggle('hidden'));

    // Profile dropdown
    const profileButton = document.getElementById('profile-button');
    const profileMenu = document.getElementById('profile-menu');

    profileButton?.addEventListener('click', (e) => {
        e.stopPropagation();
        profileMenu?.classList.toggle('hidden');
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#profile-dropdown')) {
            profileMenu?.classList.add('hidden');
        }
    });

    // Cursor Glow Effect
    const cursorGlow = document.getElementById('cursor-glow');
    let mouseX = 0;
    let mouseY = 0;
    let glowX = 0;
    let glowY = 0;
    let isMouseMoving = false;
    let mouseTimeout;

    // Smooth animation variables
    const ease = 0.15; // Lower = smoother, higher = more responsive
    let isGlowVisible = false;

    function initCursorGlow() {
        if (!cursorGlow) return;

        // Show glow on mouse move
        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;

            if (!isGlowVisible) {
                cursorGlow.classList.remove('hidden');
                isGlowVisible = true;
            }

            isMouseMoving = true;
            clearTimeout(mouseTimeout);

            // Hide glow after mouse stops moving
            mouseTimeout = setTimeout(() => {
                isMouseMoving = false;
                cursorGlow.classList.add('hidden');
                isGlowVisible = false;
            }, 1000);
        });

        // Enhanced glow for interactive elements
        document.addEventListener('mouseover', (e) => {
            const interactiveElements = ['button', 'a', 'input', 'select', 'textarea', '[role="button"]'];
            const isInteractive = interactiveElements.some(selector =>
                e.target.matches(selector) || e.target.closest(selector)
            );

            if (isInteractive) {
                cursorGlow.classList.add('interactive');
            } else {
                cursorGlow.classList.remove('interactive');
            }
        });

        // Smooth animation loop
        function animateGlow() {
            // Smooth interpolation
            glowX += (mouseX - glowX) * ease;
            glowY += (mouseY - glowY) * ease;

            // Update glow position
            cursorGlow.style.left = glowX + 'px';
            cursorGlow.style.top = glowY + 'px';

            requestAnimationFrame(animateGlow);
        }

        // Start animation loop
        animateGlow();

        // Hide glow when mouse leaves window
        document.addEventListener('mouseleave', () => {
            cursorGlow.classList.add('hidden');
            isGlowVisible = false;
        });

        // Show glow when mouse enters window
        document.addEventListener('mouseenter', () => {
            if (isMouseMoving) {
                cursorGlow.classList.remove('hidden');
                isGlowVisible = true;
            }
        });
    }

    // Initialize cursor glow
    initCursorGlow();

    // Theme toggle with proper CSS variables
    const themeToggle = document.getElementById('theme-toggle');
    const themeIcon = document.getElementById('theme-icon');

    function applyTheme(isLight) {
        if (isLight) {
            document.documentElement.style.setProperty('--bg', '#f7f8ff');
            document.documentElement.style.setProperty('--panel', 'rgba(255, 255, 255, 0.9)');
            document.documentElement.style.setProperty('--border', 'rgba(10, 10, 40, 0.08)');
            document.documentElement.style.setProperty('--text', '#0b0e1a');
            document.documentElement.style.setProperty('--muted', '#4b4f6b');
            document.body.classList.add('light');
        } else {
            document.documentElement.style.setProperty('--bg', '#0f1226');
            document.documentElement.style.setProperty('--panel', 'rgba(255, 255, 255, 0.06)');
            document.documentElement.style.setProperty('--border', 'rgba(255, 255, 255, 0.12)');
            document.documentElement.style.setProperty('--text', '#eaf1ff');
            document.documentElement.style.setProperty('--muted', '#b8c1ff');
            document.body.classList.remove('light');
        }
    }

    themeToggle?.addEventListener('click', () => {
        const isLight = !document.body.classList.contains('light');
        applyTheme(isLight);
        localStorage.setItem('theme', isLight ? 'light' : 'dark');
        if (themeIcon) themeIcon.textContent = isLight ? '☀️' : '🌙';
    });

    (function initTheme() {
        const saved = localStorage.getItem('theme');
        const isLight = saved === 'light';
        applyTheme(isLight);
        if (themeIcon) themeIcon.textContent = isLight ? '☀️' : '🌙';
    })();

    // Navigate Home <-> Dashboard
    window.showDashboard = function () {
        document.getElementById('home')?.classList.add('hidden');
        document.getElementById('dashboard')?.classList.remove('hidden');
        refreshList();
    }
    window.showHome = function () {
        document.getElementById('dashboard')?.classList.add('hidden');
        document.getElementById('home')?.classList.remove('hidden');
    }

    // Recording logic wired to Flask
    const recordBtn = document.getElementById('record-btn');
    const stopBtn = document.getElementById('stop-btn');
    const saveBtn = document.getElementById('save-btn');
    const statusEl = document.getElementById('recording-status');
    const previewAudio = document.getElementById('preview-audio');
    const listEl = document.getElementById('recordings-list');
    const statTotal = document.getElementById('total-recordings');
    const statStorage = document.getElementById('storage-used');
    const statLast = document.getElementById('last-recording');

    let mediaStream = null;
    let mediaRecorder = null;
    let chunks = [];

    async function ensureMic() {
        if (mediaStream) return true;
        try { mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true }); return true; }
        catch { statusEl.textContent = 'Microphone permission denied'; return false; }
    }

    recordBtn?.addEventListener('click', async () => {
        const ok = await ensureMic(); if (!ok) return;
        chunks = [];
        try { mediaRecorder = new MediaRecorder(mediaStream, { mimeType: 'audio/webm' }); }
        catch { mediaRecorder = new MediaRecorder(mediaStream); }
        mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        mediaRecorder.onstop = () => {
            const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            previewAudio.src = URL.createObjectURL(blob);
            previewAudio.classList.remove('hidden');
            saveBtn.disabled = false;
            saveBtn._blob = blob;
            statusEl.textContent = 'Recording ready to save';
        };
        mediaRecorder.start(250);
        recordBtn.disabled = true;
        stopBtn.disabled = false;
        saveBtn.disabled = true;
        statusEl.textContent = 'Recording...';
    });

    stopBtn?.addEventListener('click', () => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
        recordBtn.disabled = false;
        stopBtn.disabled = true;
    });

    saveBtn?.addEventListener('click', async () => {
        const blob = saveBtn._blob; if (!blob) return;
        const form = new FormData();
        form.append('audio', blob, `recording-${Date.now()}.webm`);
        const res = await fetch('/upload', { method: 'POST', body: form });
        if (!res.ok) { statusEl.textContent = 'Upload failed'; return; }
        statusEl.textContent = 'Uploaded';
        saveBtn.disabled = true;
        await refreshList();
    });

    function fmtBytes(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    }

    function formatDate(iso) { try { const d = new Date(iso); return d.toLocaleString(); } catch { return iso || '—'; } }

    async function refreshList() {
        const res = await fetch('/recordings');
        const items = await res.json();
        listEl.innerHTML = '';
        if (!Array.isArray(items) || items.length === 0) {
            listEl.innerHTML = '<p class="text-white/70 text-center py-8">No recordings yet. Start recording to see them here!</p>';
            statTotal.textContent = '0';
            statStorage.textContent = '0 MB';
            statLast.textContent = 'Never';
            return;
        }
        // Build cards
        for (const item of items) {
            const card = document.createElement('div');
            card.className = 'bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-4 flex flex-col gap-2';
            const head = document.createElement('div');
            head.className = 'flex items-center justify-between';
            const name = document.createElement('div');
            name.className = 'text-white font-medium break-all';
            name.textContent = item.filename;
            const date = document.createElement('div');
            date.className = 'text-white/60 text-sm';
            date.textContent = formatDate(item.modified);
            head.appendChild(name); head.appendChild(date);
            const audio = document.createElement('audio');
            audio.controls = true; audio.src = item.url; audio.preload = 'none';
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between';
            const size = document.createElement('div');
            size.className = 'text-white/60 text-sm'; size.textContent = fmtBytes(item.size || 0);
            const delBtn = document.createElement('button');
            delBtn.className = 'bg-red-500 hover:bg-red-600 text-white px-3 py-1.5 rounded-md text-sm';
            delBtn.textContent = 'Delete';
            delBtn.addEventListener('click', async () => {
                if (!confirm('Delete this recording?')) return;
                const r = await fetch(`/delete/${encodeURIComponent(item.filename)}`, { method: 'DELETE' });
                if (!r.ok) { alert('Delete failed'); return; }
                await refreshList();
            });
            row.appendChild(size); row.appendChild(delBtn);
            card.appendChild(head); card.appendChild(audio); card.appendChild(row);
            listEl.appendChild(card);
        }

        // Stats
        const bytes = items.reduce((s, x) => s + (x.size || 0), 0);
        statTotal.textContent = String(items.length);
        statStorage.textContent = fmtBytes(bytes);
        statLast.textContent = (items[0]?.modified ? formatDate(items[0].modified) : 'Never');
    }

    // Initial
    refreshList();
})();


