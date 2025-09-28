(() => {
    const btnPermission = document.getElementById('btn-permission');
    const btnRecord = document.getElementById('btn-record');
    const btnStop = document.getElementById('btn-stop');
    const btnSave = document.getElementById('btn-save');
    const timerEl = document.getElementById('timer');
    const preview = document.getElementById('preview');
    const list = document.getElementById('recordings-list');
    const themeToggle = document.getElementById('theme-toggle');
    const search = document.getElementById('search');
    const navLinks = Array.from(document.querySelectorAll('.sidebar nav a'));
    const panels = Array.from(document.querySelectorAll('.panel-view'));
    const list2 = document.getElementById('recordings-list-2');
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const btnUpload = document.getElementById('btn-upload');
    const uploadStatus = document.getElementById('upload-status');
    const themeToggle2 = document.getElementById('theme-toggle-2');

    let mediaStream = null;
    let mediaRecorder = null;
    let chunks = [];
    let lastBlob = null;
    let timerId = null;
    let startMs = 0;

    function setTimer(active) {
        clearInterval(timerId);
        if (!active) { timerEl.textContent = '00:00'; return; }
        startMs = Date.now();
        timerId = setInterval(() => {
            const s = Math.floor((Date.now() - startMs) / 1000);
            const m = String(Math.floor(s / 60)).padStart(2, '0');
            const ss = String(s % 60).padStart(2, '0');
            timerEl.textContent = `${m}:${ss}`;
        }, 250);
    }

    async function requestMic() {
        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            btnRecord.disabled = false;
            btnPermission.disabled = true;
        } catch (e) { alert('Microphone permission is required.'); }
    }

    function startRec() {
        if (!mediaStream) return;
        chunks = [];
        try { mediaRecorder = new MediaRecorder(mediaStream, { mimeType: 'audio/webm' }); }
        catch { mediaRecorder = new MediaRecorder(mediaStream); }

        mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        mediaRecorder.onstop = () => {
            lastBlob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            renderPreview();
            btnSave.disabled = false;
        };

        mediaRecorder.start(250);
        btnRecord.disabled = true;
        btnStop.disabled = false;
        btnSave.disabled = true;
        setTimer(true);
    }

    function stopRec() {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
        btnRecord.disabled = false;
        btnStop.disabled = true;
        setTimer(false);
    }

    function renderPreview() {
        preview.classList.remove('hidden');
        preview.innerHTML = '';
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = URL.createObjectURL(lastBlob);
        preview.appendChild(audio);
    }

    async function saveBlob() {
        if (!lastBlob) return;
        const form = new FormData();
        form.append('audio', lastBlob, `recording-${Date.now()}.webm`);
        const res = await fetch('/upload', { method: 'POST', body: form });
        if (!res.ok) { alert('Upload failed'); return; }
        await refreshList();
        lastBlob = null;
        btnSave.disabled = true;
    }

    function fmtBytes(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    }

    function formatDate(iso) {
        try { const d = new Date(iso); return d.toLocaleString(); } catch { return iso || '—'; }
    }

    async function refreshList() {
        const res = await fetch('/recordings');
        let items = await res.json();
        const q = (search?.value || '').toLowerCase().trim();
        if (q) items = items.filter(x => x.filename.toLowerCase().includes(q));
        list.innerHTML = '';
        if (!Array.isArray(items) || items.length === 0) {
            const empty = document.createElement('div');
            empty.style.opacity = '.7';
            empty.textContent = 'No recordings yet';
            list.appendChild(empty);
            updateStats([]);
            return;
        }
        for (const item of items) {
            const row = document.createElement('div');
            row.className = 'rec-row';
            const name = document.createElement('div');
            name.className = 'rec-name';
            name.textContent = item.filename;

            const durationCell = document.createElement('div');
            durationCell.textContent = '…';
            const tempAudio = new Audio();
            tempAudio.preload = 'metadata';
            tempAudio.src = item.url;
            tempAudio.onloadedmetadata = () => {
                const dur = tempAudio.duration || 0;
                const m = Math.floor(dur / 60);
                const s = Math.round(dur % 60);
                durationCell.textContent = `${m}:${String(s).padStart(2, '0')}`;
            };
            tempAudio.onerror = () => durationCell.textContent = '—';

            const dateCell = document.createElement('div');
            dateCell.textContent = formatDate(item.modified);

            const audio = document.createElement('audio');
            audio.controls = true;
            audio.src = item.url;
            audio.preload = 'none';

            const actions = document.createElement('div');
            actions.className = 'rec-actions';
            const del = document.createElement('button');
            del.className = 'btn danger';
            del.textContent = 'Delete';
            del.addEventListener('click', async () => {
                if (!confirm('Delete this recording?')) return;
                const r = await fetch(`/delete/${encodeURIComponent(item.filename)}`, { method: 'DELETE' });
                if (!r.ok) { alert('Delete failed'); }
                await refreshList();
            });

            actions.appendChild(del);
            row.appendChild(name);
            row.appendChild(durationCell);
            row.appendChild(dateCell);
            row.appendChild(audio);
            row.appendChild(actions);
            list.appendChild(row);
        }
        updateStats(items);
    }

    function updateStats(items) {
        const total = items.length;
        const bytes = items.reduce((s, x) => s + (x.size || 0), 0);
        const last = items[0]?.modified || '—';
        document.getElementById('stat-total').textContent = String(total);
        document.getElementById('stat-storage').textContent = fmtBytes(bytes);
        document.getElementById('stat-last').textContent = last.replace('T', ' ').replace('Z', ' UTC');
    }

    // Theme toggle with persistence
    function applyTheme(theme) {
        if (theme === 'light') document.documentElement.classList.add('light');
        else document.documentElement.classList.remove('light');
    }
    function initTheme() {
        const saved = localStorage.getItem('theme') || 'dark';
        applyTheme(saved);
    }
    function toggleTheme() {
        const isLight = document.documentElement.classList.toggle('light');
        localStorage.setItem('theme', isLight ? 'light' : 'dark');
    }

    function activatePanel(id) {
        panels.forEach(p => p.classList.toggle('active', p.id === id));
        navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('data-panel') === id.replace('panel-', '')));
        // Refresh lists when switching
        if (id === 'panel-home' || id === 'panel-recordings') refreshList();
    }

    async function uploadFiles(files) {
        if (!files || files.length === 0) return;
        uploadStatus.textContent = 'Uploading...';
        for (const f of files) {
            const form = new FormData();
            form.append('audio', f, f.name);
            const res = await fetch('/upload', { method: 'POST', body: form });
            if (!res.ok) { uploadStatus.textContent = 'Upload failed for ' + f.name; return; }
        }
        uploadStatus.textContent = 'Uploaded successfully';
        await refreshList();
    }

    // Events
    btnPermission.addEventListener('click', requestMic);
    btnRecord.addEventListener('click', startRec);
    btnStop.addEventListener('click', stopRec);
    btnSave.addEventListener('click', saveBlob);
    themeToggle.addEventListener('click', toggleTheme);
    themeToggle2?.addEventListener('click', toggleTheme);
    search?.addEventListener('input', refreshList);

    navLinks.forEach(a => a.addEventListener('click', (e) => {
        e.preventDefault();
        const panel = a.getAttribute('data-panel');
        activatePanel('panel-' + panel);
    }));

    // Upload interactions
    btnUpload?.addEventListener('click', async () => {
        if (fileInput.files.length === 0) { fileInput.click(); return; }
        await uploadFiles(fileInput.files);
        fileInput.value = '';
    });
    fileInput?.addEventListener('change', async () => {
        if (fileInput.files.length > 0) { await uploadFiles(fileInput.files); fileInput.value = ''; }
    });
    if (dropzone) {
        dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
        dropzone.addEventListener('drop', async (e) => {
            e.preventDefault(); dropzone.classList.remove('dragover');
            const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('audio/'));
            await uploadFiles(files);
        });
    }

    // Init
    initTheme();
    refreshList();
    activatePanel('panel-home');
})();


