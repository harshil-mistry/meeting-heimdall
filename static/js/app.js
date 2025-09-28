// Global state
let currentMeetingId = null;
let mediaRecorder = null;
let recordedChunks = [];
let meetings = [];
let isRecording = false;

// Initialize app
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

async function initializeApp() {
    setupEventListeners();
    setupAnimations();
    await loadMeetings();
    updateUI();
}

function setupEventListeners() {
    // Meeting creation
    document.getElementById('create-first-meeting-btn').addEventListener('click', showCreateMeetingModal);
    document.getElementById('create-meeting-btn').addEventListener('click', showCreateMeetingModal);
    document.getElementById('create-meeting-form').addEventListener('submit', handleCreateMeeting);
    
    // Navigation
    document.getElementById('back-to-meetings').addEventListener('click', showMeetingsList);
    
    // Recording controls
    document.getElementById('record-btn').addEventListener('click', startRecording);
    document.getElementById('stop-btn').addEventListener('click', stopRecording);
    document.getElementById('save-btn').addEventListener('click', saveRecording);
    
    // Refresh insights button
    document.getElementById('refresh-insights-btn').addEventListener('click', function() {
        if (currentMeetingId) {
            refreshInsights(currentMeetingId);
        }
    });
    
    // Theme toggle
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
    
    // Modal backdrop clicks
    document.addEventListener('click', function(e) {
        if (e.target.classList.contains('modal-backdrop')) {
            closeCreateMeetingModal();
        }
    });
    
    // Escape key to close modals
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeCreateMeetingModal();
        }
    });
}

// Meeting Management
async function loadMeetings() {
    try {
        const response = await fetch('/api/meetings');
        if (response.ok) {
            meetings = await response.json();
        } else {
            console.error('Failed to load meetings');
            meetings = [];
        }
    } catch (error) {
        console.error('Error loading meetings:', error);
        meetings = [];
    }
}

async function createMeeting(name, description = '') {
    try {
        const response = await fetch('/api/meetings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name, description })
        });
        
        if (response.ok) {
            const newMeeting = await response.json();
            meetings.push(newMeeting);
            updateUI();
            return newMeeting;
        } else {
            throw new Error('Failed to create meeting');
        }
    } catch (error) {
        console.error('Error creating meeting:', error);
        alert('Failed to create meeting. Please try again.');
        return null;
    }
}

async function deleteMeeting(meetingId) {
    if (!confirm('Are you sure you want to delete this meeting? This will also delete all recordings.')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/meetings/${meetingId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            meetings = meetings.filter(m => m.id !== meetingId);
            if (currentMeetingId === meetingId) {
                currentMeetingId = null;
            }
            updateUI();
        } else {
            throw new Error('Failed to delete meeting');
        }
    } catch (error) {
        console.error('Error deleting meeting:', error);
        alert('Failed to delete meeting. Please try again.');
    }
}

// UI Management
function updateUI() {
    const heroSection = document.getElementById('hero-section');
    const dashboardSection = document.getElementById('dashboard-section');
    const meetingDetailSection = document.getElementById('meeting-detail-section');
    
    if (currentMeetingId) {
        // Show meeting detail
        heroSection.classList.add('hidden');
        dashboardSection.classList.add('hidden');
        meetingDetailSection.classList.remove('hidden');
        showMeetingDetail(currentMeetingId);
    } else if (meetings.length === 0) {
        // Show hero section
        heroSection.classList.remove('hidden');
        dashboardSection.classList.add('hidden');
        meetingDetailSection.classList.add('hidden');
    } else {
        // Show meetings dashboard
        heroSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        meetingDetailSection.classList.add('hidden');
        renderMeetingsGrid();
    }
}

function renderMeetingsGrid() {
    const grid = document.getElementById('meetings-grid');
    grid.innerHTML = '';
    
    meetings.forEach(meeting => {
        const meetingCard = createMeetingCard(meeting);
        grid.appendChild(meetingCard);
    });
}

function createMeetingCard(meeting) {
    const card = document.createElement('div');
    card.className = 'bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-6 hover:bg-white/15 transition-all cursor-pointer group';
    
    const hasRecording = meeting.recording ? 'Has Recording' : 'No Recording';
    const processingStatus = getProcessingStatusText(meeting.processing_status);
    const statusColor = getProcessingStatusColor(meeting.processing_status);
    
    card.innerHTML = `
        <div class="flex items-start justify-between mb-4">
            <div class="flex-1">
                <h3 class="text-white text-xl font-semibold mb-2 group-hover:text-orange-300 transition-colors">${meeting.name}</h3>
                ${meeting.description ? `<p class="text-white/70 text-sm mb-3">${meeting.description}</p>` : ''}
            </div>
            <button class="delete-meeting-btn p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-400 hover:text-red-300 transition-colors opacity-0 group-hover:opacity-100" data-meeting-id="${meeting.id}">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
            </button>
        </div>
        <div class="grid grid-cols-2 gap-4 text-sm">
            <div>
                <p class="text-white/50 mb-1">Status</p>
                <p class="text-white font-medium">${hasRecording}</p>
            </div>
            <div>
                <p class="text-white/50 mb-1">Processing</p>
                <p class="text-white font-medium ${statusColor}">${processingStatus}</p>
            </div>
        </div>
        <div class="mt-4 pt-4 border-t border-white/10">
            <div class="flex items-center text-orange-400 text-sm font-medium">
                Open Meeting
                <svg class="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path>
                </svg>
            </div>
        </div>
    `;
    
    // Add click handlers
    card.addEventListener('click', function(e) {
        if (!e.target.closest('.delete-meeting-btn')) {
            openMeeting(meeting.id);
        }
    });
    
    const deleteBtn = card.querySelector('.delete-meeting-btn');
    deleteBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        deleteMeeting(meeting.id);
    });
    
    return card;
}

function getProcessingStatusText(status) {
    switch(status) {
        case 'none': return 'Not Started';
        case 'uploaded': return 'Ready';
        case 'processing': return 'Processing...';
        case 'completed': return 'Completed';
        case 'error': return 'Error';
        default: return 'Unknown';
    }
}

function getProcessingStatusColor(status) {
    switch(status) {
        case 'none': return 'text-gray-400';
        case 'uploaded': return 'text-yellow-400';
        case 'processing': return 'text-blue-400';
        case 'completed': return 'text-green-400';
        case 'error': return 'text-red-400';
        default: return 'text-gray-400';
    }
}

function openMeeting(meetingId) {
    currentMeetingId = meetingId;
    updateUI();
}

function showMeetingsList() {
    currentMeetingId = null;
    updateUI();
}

async function showMeetingDetail(meetingId) {
    const meeting = meetings.find(m => m.id === meetingId);
    if (!meeting) return;
    
    document.getElementById('meeting-detail-title').textContent = meeting.name;
    document.getElementById('meeting-detail-description').textContent = meeting.description || 'No description';
    
    // Load and display meeting data
    await loadMeetingData(meetingId);
}

async function loadMeetingData(meetingId) {
    try {
        const response = await fetch(`/api/meetings/${meetingId}`);
        if (response.ok) {
            const meetingData = await response.json();
            renderMeetingRecording(meetingData);
            renderMeetingInsights(meetingData);
            
            // If processing is completed but no segments yet, try to refresh insights
            if (meetingData.processing_status === 'completed' && 
                meetingData.insights && 
                (!meetingData.insights.segments || meetingData.insights.segments.length === 0)) {
                
                console.log('Completed meeting missing segments, refreshing insights...');
                await refreshInsights(meetingId);
            }
        }
    } catch (error) {
        console.error('Error loading meeting data:', error);
    }
}



function renderMeetingRecording(meetingData) {
    const recordingPanel = document.getElementById('recording-panel');
    
    if (!meetingData.recording) {
        recordingPanel.innerHTML = '<p class="text-white/70 text-center py-8">No recording yet. Start recording your meeting!</p>';
        return;
    }
    
    const recording = meetingData.recording;
    recordingPanel.innerHTML = `
        <div class="space-y-4">
            <div class="flex items-center justify-between p-4 bg-white/5 rounded-lg border border-white/10">
                <div class="flex-1">
                    <h4 class="text-white font-medium">${recording.original_name || recording.filename}</h4>
                    <p class="text-white/60 text-sm">Uploaded: ${new Date(recording.uploaded_at).toLocaleString()}</p>
                    <p class="text-white/60 text-sm">Size: ${formatFileSize(recording.size)}</p>
                </div>
                <div class="flex items-center gap-2">
                    <button id="process-recording-btn" 
                            class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors ${meetingData.processing_status === 'processing' ? 'opacity-50 cursor-not-allowed' : ''}"
                            ${meetingData.processing_status === 'processing' ? 'disabled' : ''}>
                        ${meetingData.processing_status === 'processing' ? 'Processing...' : 'Process Audio'}
                    </button>
                    <button onclick="deleteRecording()" 
                            class="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-400 hover:text-red-300 transition-colors">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                        </svg>
                    </button>
                </div>
            </div>
            <audio controls class="w-full">
                <source src="${recording.url}" type="audio/wav">
                Your browser does not support the audio element.
            </audio>
        </div>
    `;
    
    // Add process button event listener
    const processBtn = document.getElementById('process-recording-btn');
    processBtn.addEventListener('click', () => processRecording(meetingData.id));
}

function renderMeetingInsights(meetingData) {
    const statusDiv = document.getElementById('processing-status');
    const insightsContent = document.getElementById('insights-content');
    const refreshBtn = document.getElementById('refresh-insights-btn');
    
    const statusText = getProcessingStatusText(meetingData.processing_status);
    const statusColor = getProcessingStatusColor(meetingData.processing_status);
    
    // Update status indicator
    statusDiv.innerHTML = `
        <div class="inline-flex items-center gap-2">
            <div class="w-3 h-3 ${getStatusDotColor(meetingData.processing_status)} rounded-full ${meetingData.processing_status === 'processing' ? 'animate-pulse' : ''}"></div>
            <span class="${statusColor}">${statusText}</span>
        </div>
    `;
    
    // Show refresh button if processing is completed
    if (meetingData.processing_status === 'completed') {
        refreshBtn.classList.remove('hidden');
    } else {
        refreshBtn.classList.add('hidden');
    }
    
    // Show insights if completed
    if (meetingData.processing_status === 'completed' && meetingData.insights && Object.keys(meetingData.insights).length > 0) {
        insightsContent.classList.remove('hidden');
        renderInsightsData(meetingData.insights);
        
        // If no segments are available, show a message
        if (!meetingData.insights.segments || meetingData.insights.segments.length === 0) {
            const noSegmentsMessage = document.createElement('div');
            noSegmentsMessage.className = 'text-yellow-400 text-sm mb-4 p-3 bg-yellow-500/10 rounded-lg border border-yellow-500/20';
            noSegmentsMessage.innerHTML = `
                <div class="flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16c-.77.833.192 2.5 1.732 2.5z"></path>
                    </svg>
                    <span>Detailed timeline not available. Click refresh to load speaker segments.</span>
                </div>
            `;
            insightsContent.prepend(noSegmentsMessage);
        }
    } else {
        insightsContent.classList.add('hidden');
    }
}

function renderInsightsData(insights) {
    const insightsContent = document.getElementById('insights-content');
    
    let html = '<div class="space-y-6 text-left">';
    
    // Speaker Summary
    if (insights.speakers) {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path>
                    </svg>
                    Speakers Overview (${Object.keys(insights.speakers).length} detected)
                </h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    ${Object.entries(insights.speakers).map(([speaker, data]) => `
                        <div class="p-4 bg-white/5 rounded-lg border border-white/10">
                            <div class="flex items-center justify-between">
                                <span class="text-orange-400 font-semibold text-base">${speaker}</span>
                                <span class="text-sm text-white/60">${data.segments_count || 0} segments</span>
                            </div>
                            <div class="text-base text-white/80 mt-2 font-medium">${data.speaking_time || 'N/A'}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    // Detailed Speaker Timeline with Emotions
    if (insights.segments && insights.segments.length > 0) {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    Meeting Timeline & Transcript
                </h4>
                <div class="max-h-96 overflow-y-auto space-y-3 bg-white/5 rounded-lg p-4 border border-white/10">
                    ${insights.segments.map((segment, index) => {
                        const startTime = formatTime(segment.start);
                        const endTime = formatTime(segment.end);
                        const emotionColor = getEmotionColor(segment.emotion);
                        const emotionIcon = getEmotionIcon(segment.emotion);
                        
                        return `
                            <div class="p-3 bg-white/5 rounded-lg border-l-4 ${getSpeakerBorderColor(segment.speaker)}">
                                <div class="flex items-start justify-between mb-2">
                                    <div class="flex items-center gap-2">
                                        <span class="text-orange-400 font-medium text-base">${segment.speaker}</span>
                                        <span class="text-white/50 text-sm">${startTime} - ${endTime}</span>
                                    </div>
                                    <div class="flex items-center gap-1">
                                        <span class="text-sm ${emotionColor}">${emotionIcon}</span>
                                        <span class="text-sm ${emotionColor} capitalize font-medium">${segment.emotion}</span>
                                        <span class="text-sm text-white/50">${Math.round((segment.emotion_confidence || 0) * 100)}%</span>
                                    </div>
                                </div>
                                <p class="text-white/80 text-base leading-relaxed">${segment.text}</p>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }
    
    // Emotion Analysis Summary
    if (insights.emotions) {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    Emotion Distribution
                </h4>
                <div class="space-y-2">
                    ${Object.entries(insights.emotions).map(([emotion, percentage]) => `
                        <div class="flex justify-between items-center p-3 bg-white/5 rounded">
                            <div class="flex items-center gap-3">
                                <span class="${getEmotionColor(emotion)} text-lg">${getEmotionIcon(emotion)}</span>
                                <span class="text-white/80 capitalize text-base font-medium">${emotion}</span>
                            </div>
                            <div class="flex items-center gap-3">
                                <div class="w-24 h-3 bg-white/10 rounded-full overflow-hidden">
                                    <div class="h-full ${getEmotionBarColor(emotion)} rounded-full" style="width: ${percentage}%"></div>
                                </div>
                                <span class="text-white text-base font-semibold">${percentage}%</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    // Key Phrases Extraction
    if (insights.keyphrases && insights.keyphrases.length > 0) {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"></path>
                    </svg>
                    Key Phrases (${insights.keyphrase_count || insights.keyphrases.length})
                </h4>
                <div class="flex flex-wrap gap-2">
                    ${insights.keyphrases.map((phrase, index) => `
                        <span class="px-4 py-2 bg-orange-500/20 text-orange-300 rounded-full text-base font-medium border border-orange-500/30 hover:bg-orange-500/30 transition-colors">
                            ${phrase}
                        </span>
                    `).join('')}
                </div>
                ${insights.keyphrases.length > 10 ? `
                    <p class="text-white/50 text-sm mt-3">
                        📝 Extracted using AI keyphrase detection model optimized for technical content
                    </p>
                ` : ''}
            </div>
        `;
    }
    
    // Meeting Summary
    if (insights.meeting_summary && insights.meeting_summary.trim() !== '') {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                    </svg>
                    Meeting Summary
                    ${insights.summary_metrics ? `
                        <span class="text-xs bg-blue-500/20 text-blue-400 px-2 py-1 rounded-full">
                            ${insights.summary_metrics.compression_ratio ? Math.round(insights.summary_metrics.compression_ratio * 100) + '% of original' : ''}
                        </span>
                    ` : ''}
                </h4>
                <div class="p-5 bg-gradient-to-r from-blue-500/10 to-purple-500/10 rounded-lg border border-blue-500/20">
                    <p class="text-white/90 leading-relaxed text-base font-medium">${insights.meeting_summary}</p>
                    ${insights.summary_metrics ? `
                        <div class="flex flex-wrap gap-4 mt-4 pt-3 border-t border-white/10 text-sm text-white/70 font-medium">
                            <span>📝 ${insights.summary_metrics.summary_length || 0} words</span>
                            <span>📄 ${insights.summary_metrics.original_length || 0} original words</span>
                            ${insights.summary_metrics.chunks_processed > 1 ? `<span>🔗 ${insights.summary_metrics.chunks_processed} sections processed</span>` : ''}
                            <span>🤖 AI-generated with BART-large-CNN</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }
    
    // Full Transcript (if available and different from segments)
    if (insights.transcript && insights.transcript.trim() !== '') {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                    </svg>
                    Full Transcript
                </h4>
                <div class="p-4 bg-white/5 rounded-lg max-h-60 overflow-y-auto border border-white/10">
                    <p class="text-white/80 text-sm leading-relaxed whitespace-pre-wrap">${insights.transcript}</p>
                </div>
            </div>
        `;
    }
    
    // Processing Summary
    if (insights.summary) {
        html += `
            <div>
                <h4 class="text-white font-semibold mb-3 flex items-center gap-2">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
                    </svg>
                    Meeting Summary
                </h4>
                <div class="grid grid-cols-2 sm:grid-cols-6 gap-4">
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-orange-400 text-xl font-bold">${insights.summary.total_speakers || 0}</div>
                        <div class="text-white/60 text-sm font-medium">Speakers</div>
                    </div>
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-blue-400 text-xl font-bold">${insights.summary.total_segments || 0}</div>
                        <div class="text-white/60 text-sm font-medium">Segments</div>
                    </div>
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-yellow-400 text-xl font-bold">${insights.summary.total_keyphrases || insights.keyphrase_count || 0}</div>
                        <div class="text-white/60 text-sm font-medium">Key Phrases</div>
                    </div>
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-cyan-400 text-xl font-bold">${insights.summary_metrics ? insights.summary_metrics.summary_length || 0 : 0}</div>
                        <div class="text-white/60 text-sm font-medium">Summary Words</div>
                    </div>
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-green-400 text-xl font-bold">${formatDuration(insights.summary.total_duration || 0)}</div>
                        <div class="text-white/60 text-sm font-medium">Duration</div>
                    </div>
                    <div class="p-4 bg-white/5 rounded-lg text-center">
                        <div class="text-purple-400 text-xl font-bold">${insights.processing_metadata ? insights.processing_metadata.processing_time_seconds : 'N/A'}s</div>
                        <div class="text-white/60 text-sm font-medium">Process Time</div>
                    </div>
                </div>
            </div>
        `;
    }
    
    html += '</div>';
    insightsContent.innerHTML = html;
}

// Helper functions for the enhanced insights display
function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    if (minutes > 0) {
        return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
}

function getEmotionColor(emotion) {
    const colors = {
        'positive': 'text-green-400',
        'joy': 'text-yellow-400',
        'happy': 'text-yellow-400',
        'excitement': 'text-orange-400',
        'neutral': 'text-gray-400',
        'negative': 'text-red-400',
        'sadness': 'text-blue-400',
        'anger': 'text-red-500',
        'fear': 'text-purple-400',
        'disgust': 'text-indigo-400',
        'surprise': 'text-pink-400'
    };
    return colors[emotion.toLowerCase()] || 'text-gray-400';
}

function getEmotionIcon(emotion) {
    const icons = {
        'positive': '😊',
        'joy': '😄',
        'happy': '😊',
        'excitement': '🤩',
        'neutral': '😐',
        'negative': '😞',
        'sadness': '😢',
        'anger': '😠',
        'fear': '😨',
        'disgust': '🤢',
        'surprise': '😲'
    };
    return icons[emotion.toLowerCase()] || '😐';
}

function getEmotionBarColor(emotion) {
    const colors = {
        'positive': 'bg-green-400',
        'joy': 'bg-yellow-400',
        'happy': 'bg-yellow-400',
        'excitement': 'bg-orange-400',
        'neutral': 'bg-gray-400',
        'negative': 'bg-red-400',
        'sadness': 'bg-blue-400',
        'anger': 'bg-red-500',
        'fear': 'bg-purple-400',
        'disgust': 'bg-indigo-400',
        'surprise': 'bg-pink-400'
    };
    return colors[emotion.toLowerCase()] || 'bg-gray-400';
}

function getSpeakerBorderColor(speaker) {
    // Generate consistent colors for speakers
    const colors = [
        'border-l-orange-400',
        'border-l-blue-400', 
        'border-l-green-400',
        'border-l-purple-400',
        'border-l-pink-400',
        'border-l-yellow-400',
        'border-l-red-400',
        'border-l-indigo-400'
    ];
    
    // Use speaker name hash to get consistent color
    let hash = 0;
    for (let i = 0; i < speaker.length; i++) {
        const char = speaker.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
    }
    
    const index = Math.abs(hash) % colors.length;
    return colors[index];
}

function getStatusDotColor(status) {
    switch(status) {
        case 'none': return 'bg-gray-400';
        case 'uploaded': return 'bg-yellow-400';
        case 'processing': return 'bg-blue-400';
        case 'completed': return 'bg-green-400';
        case 'error': return 'bg-red-400';
        default: return 'bg-gray-400';
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Recording Functions
async function startRecording() {
    // Check if meeting already has a recording
    try {
        const response = await fetch(`/api/meetings/${currentMeetingId}`);
        if (response.ok) {
            const meetingData = await response.json();
            if (meetingData.recording) {
                alert('This meeting already has a recording. Please delete it first to record a new one.');
                return;
            }
        }
    } catch (error) {
        console.error('Error checking meeting status:', error);
    }
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        console.log("Stream started", stream)
        mediaRecorder = new MediaRecorder(stream);
        recordedChunks = [];
        
        mediaRecorder.ondataavailable = function(event) {
            if (event.data.size > 0) {
                recordedChunks.push(event.data);
            }
        };
        
        mediaRecorder.onstop = function() {
            const blob = new Blob(recordedChunks, { type: 'audio/wav' });
            const audioURL = URL.createObjectURL(blob);
            
            const previewAudio = document.getElementById('preview-audio');
            previewAudio.src = audioURL;
            previewAudio.classList.remove('hidden');
            
            document.getElementById('save-btn').disabled = false;
        };
        
        mediaRecorder.start();
        isRecording = true;
        updateRecordingUI();
        
        // Auto-start live transcript when recording begins
        if (window.liveTranscript && !window.liveTranscript.isActive) {
            setTimeout(async () => {
                try {
                    const success = await window.liveTranscript.startWithRecording();
                    if (success) {
                        console.log('Live transcript auto-started with recording');
                        updateLiveTranscriptStatus('recording');
                    } else {
                        console.warn('Live transcript could not be started - continuing with audio recording only');
                        const statusDiv = document.getElementById('recording-status');
                        if (statusDiv) {
                            statusDiv.innerHTML = '⚠️ Live transcript unavailable - recording audio only';
                            statusDiv.className = 'text-yellow-400 text-sm mb-4';
                        }
                    }
                } catch (error) {
                    console.error('Error starting live transcript:', error);
                }
            }, 2000); // Even longer delay to ensure recording is established first
        }
        
    } catch (error) {
        console.error('Error starting recording:', error);
        alert('Failed to start recording. Please check your microphone permissions.');
    }
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        isRecording = false;
        updateRecordingUI();
        
        // Auto-stop live transcript when recording ends
        if (window.liveTranscript && window.liveTranscript.isActive) {
            window.liveTranscript.addSessionEnd();
            window.liveTranscript.stop();
            console.log('Live transcript auto-stopped with recording');
            updateLiveTranscriptStatus('stopped');
        }
    }
}

async function saveRecording() {
    if (recordedChunks.length === 0 || !currentMeetingId) return;
    
    const blob = new Blob(recordedChunks, { type: 'audio/wav' });
    const formData = new FormData();
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `meeting_recording_${timestamp}.wav`;
    
    formData.append('audio', blob, filename);
    
    try {
        const response = await fetch(`/api/meetings/${currentMeetingId}/upload`, {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            document.getElementById('preview-audio').classList.add('hidden');
            document.getElementById('save-btn').disabled = true;
            recordedChunks = [];
            
            // Reload meeting data
            await loadMeetingData(currentMeetingId);
            
            document.getElementById('recording-status').textContent = 'Recording saved successfully!';
            setTimeout(() => {
                document.getElementById('recording-status').textContent = '';
            }, 3000);
        } else {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to save recording');
        }
    } catch (error) {
        console.error('Error saving recording:', error);
        alert('Failed to save recording: ' + error.message);
    }
}

async function deleteRecording() {
    if (!confirm('Are you sure you want to delete this recording? This will also clear any processing results.')) return;
    
    try {
        const response = await fetch(`/api/meetings/${currentMeetingId}/recording`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            await loadMeetingData(currentMeetingId);
        } else {
            throw new Error('Failed to delete recording');
        }
    } catch (error) {
        console.error('Error deleting recording:', error);
        alert('Failed to delete recording. Please try again.');
    }
}

async function processRecording(meetingId) {
    try {
        const response = await fetch(`/api/meetings/${meetingId}/processing`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status: 'processing' })
        });
        
        if (response.ok) {
            // Start polling for status updates
            pollProcessingStatus(meetingId);
            await loadMeetingData(meetingId);
        } else {
            throw new Error('Failed to start processing');
        }
    } catch (error) {
        console.error('Error processing recording:', error);
        alert('Failed to start processing. Please try again.');
    }
}

let statusPollingInterval = null;

async function pollProcessingStatus(meetingId) {
    // Clear any existing polling
    if (statusPollingInterval) {
        clearInterval(statusPollingInterval);
    }
    
    statusPollingInterval = setInterval(async () => {
        try {
            const response = await fetch(`/api/meetings/${meetingId}/insights`);
            if (response.ok) {
                const data = await response.json();
                
                // Update the UI with current status
                renderMeetingInsights(data);
                
                // Stop polling if processing is complete or errored
                if (data.processing_status === 'completed' || data.processing_status === 'error') {
                    clearInterval(statusPollingInterval);
                    statusPollingInterval = null;
                    
                    // Reload full meeting data to get updated insights
                    await loadMeetingData(meetingId);
                }
            }
        } catch (error) {
            console.error('Error polling status:', error);
        }
    }, 2000); // Poll every 2 seconds
}

async function refreshInsights(meetingId) {
    try {
        // Show loading state
        const refreshBtn = document.getElementById('refresh-insights-btn');
        const originalContent = refreshBtn.innerHTML;
        refreshBtn.innerHTML = `
            <svg class="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
            </svg>
        `;
        refreshBtn.disabled = true;
        
        // Reload meeting data
        await loadMeetingData(meetingId);
        
        // Restore button
        refreshBtn.innerHTML = originalContent;
        refreshBtn.disabled = false;
        
    } catch (error) {
        console.error('Error refreshing insights:', error);
        
        // Restore button on error
        const refreshBtn = document.getElementById('refresh-insights-btn');
        refreshBtn.innerHTML = `
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
            </svg>
        `;
        refreshBtn.disabled = false;
    }
}

function updateRecordingUI() {
    const recordBtn = document.getElementById('record-btn');
    const stopBtn = document.getElementById('stop-btn');
    const statusDiv = document.getElementById('recording-status');
    
    if (isRecording) {
        recordBtn.disabled = true;
        recordBtn.classList.add('opacity-50');
        stopBtn.disabled = false;
        stopBtn.classList.remove('opacity-50');
        statusDiv.textContent = '🔴 Recording in progress...';
        statusDiv.className = 'text-red-400 text-sm mb-4';
    } else {
        recordBtn.disabled = false;
        recordBtn.classList.remove('opacity-50');
        stopBtn.disabled = true;
        stopBtn.classList.add('opacity-50');
        
        if (recordedChunks.length > 0) {
            statusDiv.textContent = '✅ Recording ready to save';
            statusDiv.className = 'text-green-400 text-sm mb-4';
        } else {
            statusDiv.textContent = '';
        }
    }
}

// Modal Functions
function showCreateMeetingModal() {
    document.getElementById('create-meeting-modal').classList.remove('hidden');
    document.getElementById('meeting-name').focus();
}

function closeCreateMeetingModal() {
    document.getElementById('create-meeting-modal').classList.add('hidden');
    document.getElementById('create-meeting-form').reset();
}

async function handleCreateMeeting(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const name = formData.get('name').trim();
    const description = formData.get('description').trim();
    
    if (!name) {
        alert('Please enter a meeting name');
        return;
    }
    
    const meeting = await createMeeting(name, description);
    if (meeting) {
        closeCreateMeetingModal();
        openMeeting(meeting.id);
    }
}

// Theme Functions
function toggleTheme() {
    const body = document.body;
    const themeIcon = document.getElementById('theme-icon');
    
    if (body.classList.contains('light-theme')) {
        body.classList.remove('light-theme');
        themeIcon.textContent = '🌙';
        localStorage.setItem('theme', 'dark');
    } else {
        body.classList.add('light-theme');
        themeIcon.textContent = '☀️';
        localStorage.setItem('theme', 'light');
    }
}

// Load saved theme
function loadTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        document.getElementById('theme-icon').textContent = '☀️';
    }
}

// Animation Functions
function setupAnimations() {
    // Cursor glow effect
    const cursorGlow = document.getElementById('cursor-glow');
    let isDesktop = window.innerWidth > 1024;
    
    if (isDesktop) {
        document.addEventListener('mousemove', (e) => {
            cursorGlow.classList.remove('hidden');
            cursorGlow.style.left = e.clientX + 'px';
            cursorGlow.style.top = e.clientY + 'px';
        });
        
        document.addEventListener('mouseleave', () => {
            cursorGlow.classList.add('hidden');
        });
    }
    
    // Animated threads (same as original)
    createAnimatedThreads();
    
    // Load theme
    loadTheme();
}

function createAnimatedThreads() {
    const threadsContainer = document.getElementById('animated-threads');
    const numThreads = Math.min(8, Math.max(3, Math.floor(window.innerWidth / 200)));
    
    for (let i = 0; i < numThreads; i++) {
        const thread = document.createElementNS("http://www.w3.org/2000/svg", "g");
        thread.classList.add('animated-thread');
        
        const gradientId = `neonPulse${(i % 3) + 1}`;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        
        const startX = (i / (numThreads - 1)) * 1200;
        const controlX1 = startX + (Math.random() - 0.5) * 300;
        const controlY1 = 200 + (Math.random() - 0.5) * 200;
        const controlX2 = startX + (Math.random() - 0.5) * 300;
        const controlY2 = 600 + (Math.random() - 0.5) * 200;
        const endX = startX + (Math.random() - 0.5) * 200;
        const endY = 800;
        
        const pathData = `M ${startX} 0 C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${endX} ${endY}`;
        
        path.setAttribute('d', pathData);
        path.setAttribute('stroke', `url(#${gradientId})`);
        path.setAttribute('stroke-width', Math.random() * 1.5 + 0.5);
        path.setAttribute('fill', 'none');
        path.setAttribute('filter', 'url(#neonGlow)');
        path.style.opacity = '0';
        
        thread.appendChild(path);
        threadsContainer.appendChild(thread);
        
        // Animate the thread
        setTimeout(() => {
            path.style.opacity = '1';
            path.style.transition = `opacity ${2 + Math.random() * 2}s ease-in-out`;
            
            setInterval(() => {
                const currentOpacity = parseFloat(path.style.opacity);
                const targetOpacity = Math.random() * 0.8 + 0.2;
                path.style.opacity = targetOpacity;
            }, 3000 + Math.random() * 2000);
        }, i * 200);
    }
}

// Initialize on load
loadTheme();

// ==========================================
// Live Transcript Functionality - Clean Implementation
// ==========================================

class LiveTranscript {
    constructor() {
        this.recognition = null;
        this.isActive = false;
        this.transcript = '';
        this.wordCount = 0;
        this.isSupported = false;
        this.errorCount = 0;
        this.lastErrorTime = 0;
        this.setupRecognition();
        this.setupEventListeners();
    }

    setupRecognition() {
        // Check browser support
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            this.isSupported = true;
            
            // Configure recognition
            this.recognition.continuous = true;
            this.recognition.interimResults = true;
            this.recognition.lang = 'en-US';
            
            // Setup event handlers
            this.recognition.onstart = () => this.onStart();
            this.recognition.onend = () => this.onEnd();
            this.recognition.onerror = (event) => this.onError(event);
            this.recognition.onresult = (event) => this.onResult(event);
            
        } else {
            this.showUnsupported();
        }
    }

    setupEventListeners() {
        // Manual controls
        document.getElementById('start-live-transcript')?.addEventListener('click', () => {
            this.start();
        });
        
        document.getElementById('stop-live-transcript')?.addEventListener('click', () => {
            this.stop();
        });
        
        document.getElementById('clear-transcript')?.addEventListener('click', () => {
            this.clear();
        });
    }

    // Event handlers
    onStart() {
        console.log('Speech recognition started');
        this.updateUI(true);
        this.showStatus('Listening for speech...');
    }

    onEnd() {
        console.log('Speech recognition ended, isActive:', this.isActive);
        
        if (this.isActive) {
            // Auto-restart with a longer delay to avoid conflicts
            setTimeout(() => {
                if (this.isActive && this.isSupported) {
                    console.log('Attempting to restart speech recognition...');
                    try {
                        this.recognition.start();
                    } catch (error) {
                        console.warn('Could not restart recognition:', error.message);
                        this.isActive = false;
                        this.updateUI(false);
                        this.showMessage('Live transcript stopped due to connection issues', 'warning');
                    }
                }
            }, 1000); // Longer delay to avoid rapid restarts
        } else {
            this.updateUI(false);
        }
    }

    onError(event) {
        console.log('Speech recognition error details:', {
            error: event.error,
            message: event.message,
            timeStamp: event.timeStamp,
            isActive: this.isActive
        });
        
        switch (event.error) {
            case 'not-allowed':
                this.handleError('Microphone access denied. Please allow microphone access.');
                this.stop();
                break;
            case 'network':
                const now = Date.now();
                this.errorCount++;
                
                console.warn(`Network error in speech recognition (${this.errorCount} total)`, {
                    timeSinceLastError: now - this.lastErrorTime,
                    totalErrors: this.errorCount
                });
                
                this.lastErrorTime = now;
                
                // If too many errors in short time, disable completely
                if (this.errorCount >= 3) {
                    console.error('Too many network errors - disabling live transcript');
                    this.disable('Frequent network errors detected');
                } else {
                    this.isActive = false;
                    this.showMessage(`Live transcript temporarily disabled (error ${this.errorCount}/3)`, 'warning');
                }
                break;
            case 'audio-capture':
                console.warn('Audio capture error - likely microphone conflict with recording');
                this.isActive = false;
                this.showMessage('Live transcript disabled - microphone in use by recording', 'warning');
                break;
            case 'no-speech':
                // Normal - continue listening
                break;
            case 'aborted':
                // Normal when stopping
                break;
            default:
                console.log('Other speech error:', event.error);
                break;
        }
    }

    onResult(event) {
        let interimTranscript = '';
        let finalTranscript = '';
        
        // Process results
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const text = result[0].transcript;
            
            if (result.isFinal) {
                finalTranscript += text + ' ';
            } else {
                interimTranscript = text;
            }
        }
        
        // Update display
        if (finalTranscript) {
            this.addToTranscript(finalTranscript);
        }
        
        this.showInterim(interimTranscript);
    }

    // Public methods
    start() {
        if (!this.isSupported) {
            this.showUnsupported();
            return false;
        }
        
        // Don't start if already active
        if (this.isActive) {
            console.log('Speech recognition already active');
            return true;
        }
        
        try {
            console.log('Attempting to start speech recognition...');
            this.isActive = true;
            this.recognition.start();
            return true;
        } catch (error) {
            console.error('Failed to start speech recognition:', error);
            this.isActive = false;
            
            // Handle specific error types
            if (error.name === 'InvalidStateError') {
                console.warn('Speech recognition already running or microphone busy');
                this.showMessage('Microphone is busy or already in use', 'warning');
            } else {
                this.handleError('Could not start speech recognition: ' + error.message);
            }
            return false;
        }
    }

    stop() {
        this.isActive = false;
        if (this.recognition) {
            try {
                this.recognition.stop();
            } catch (error) {
                // Ignore errors when stopping
            }
        }
        this.updateUI(false);
        this.clearInterim();
    }

    async startWithRecording() {
        if (!this.isSupported) {
            this.showMessage('Live transcript not available in this browser', 'warning');
            return false;
        }
        
        console.log('Starting live transcript with recording...');
        
        // Clear previous session
        this.clear();
        
        // Add session header
        const timestamp = new Date().toLocaleString();
        this.transcript = `=== Meeting Started: ${timestamp} ===\n\n`;
        this.updateDisplay();
        
        // Wait a moment to avoid microphone conflicts with recording
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Start listening
        const success = this.start();
        if (!success) {
            this.showMessage('Could not start live transcript - microphone may be busy with recording', 'warning');
        }
        return success;
    }

    // Helper methods
    addToTranscript(text) {
        this.transcript += text;
        this.wordCount = this.transcript.trim().split(/\s+/).filter(w => w.length > 0).length;
        this.updateDisplay();
        this.updateWordCount();
        this.scrollToBottom();
    }

    clear() {
        this.transcript = '';
        this.wordCount = 0;
        this.updateDisplay();
        this.updateWordCount();
        this.clearInterim();
    }

    addSessionEnd() {
        if (this.transcript) {
            const timestamp = new Date().toLocaleString();
            this.transcript += `\n\n=== Meeting Ended: ${timestamp} ===`;
            this.updateDisplay();
        }
    }

    // UI methods
    updateUI(isActive) {
        const startBtn = document.getElementById('start-live-transcript');
        const stopBtn = document.getElementById('stop-live-transcript');
        const statusBadge = document.getElementById('live-transcript-status');
        
        if (isActive) {
            startBtn?.classList.add('hidden');
            stopBtn?.classList.remove('hidden');
            statusBadge?.classList.remove('hidden');
        } else {
            startBtn?.classList.remove('hidden');
            stopBtn?.classList.add('hidden');
            statusBadge?.classList.add('hidden');
        }
    }

    updateDisplay() {
        const contentDiv = document.getElementById('live-transcript-content');
        if (!contentDiv) return;
        
        if (!this.transcript.trim()) {
            contentDiv.innerHTML = '<p class="text-center py-4 italic text-white/50">Live captions will automatically start when you begin recording</p>';
            return;
        }
        
        // Format transcript with timestamps
        const lines = this.transcript.split('\n').filter(line => line.trim());
        const formatted = lines.map(line => {
            if (line.startsWith('===')) {
                return `<div class="text-center py-2 text-blue-400 font-semibold">${line}</div>`;
            }
            
            const now = new Date();
            const timeStr = now.toLocaleTimeString('en-US', { 
                hour12: false, 
                hour: '2-digit', 
                minute: '2-digit', 
                second: '2-digit' 
            });
            
            return `
                <div class="mb-2 p-2 rounded bg-white/5">
                    <span class="text-blue-400 text-xs font-mono">[${timeStr}]</span>
                    <span class="ml-2">${line}</span>
                </div>
            `;
        }).join('');
        
        contentDiv.innerHTML = formatted;
    }

    showInterim(text) {
        const interimDiv = document.getElementById('live-transcript-interim');
        if (interimDiv) {
            interimDiv.textContent = text;
        }
    }

    clearInterim() {
        const interimDiv = document.getElementById('live-transcript-interim');
        if (interimDiv) {
            interimDiv.textContent = '';
        }
    }

    showStatus(message) {
        const contentDiv = document.getElementById('live-transcript-content');
        if (contentDiv && !this.transcript.trim()) {
            contentDiv.innerHTML = `<p class="text-center py-4 italic text-white/50">${message}</p>`;
        }
    }

    showMessage(message, type = 'info') {
        const contentDiv = document.getElementById('live-transcript-content');
        if (!contentDiv) return;
        
        const colors = {
            error: 'text-red-400',
            warning: 'text-yellow-400', 
            info: 'text-blue-400'
        };
        
        contentDiv.innerHTML = `
            <div class="text-center py-4">
                <div class="${colors[type]} mb-2">⚠️ ${message}</div>
                <p class="text-white/50 text-sm">Your meeting recording continues normally.</p>
            </div>
        `;
    }

    showUnsupported() {
        const contentDiv = document.getElementById('live-transcript-content');
        if (contentDiv) {
            contentDiv.innerHTML = `
                <div class="text-center py-4">
                    <div class="text-yellow-400 mb-2">🚫 Speech Recognition Not Available</div>
                    <p class="text-white/50 text-sm">Try using Chrome, Edge, or Safari for live transcription.</p>
                </div>
            `;
        }
        
        // Hide controls
        document.getElementById('start-live-transcript')?.classList.add('hidden');
        document.getElementById('stop-live-transcript')?.classList.add('hidden');
        document.getElementById('clear-transcript')?.classList.add('hidden');
    }

    handleError(message) {
        this.showMessage(message, 'error');
        // Also disable the feature temporarily
        this.isActive = false;
        this.updateUI(false);
    }

    // Method to completely disable live transcript for problematic environments
    disable(reason = 'Technical issues detected') {
        console.log('Disabling live transcript:', reason);
        this.isActive = false;
        this.isSupported = false;
        
        this.showMessage(`Live transcript disabled: ${reason}`, 'warning');
        
        // Hide all controls
        const startBtn = document.getElementById('start-live-transcript');
        const stopBtn = document.getElementById('stop-live-transcript');
        const clearBtn = document.getElementById('clear-transcript');
        
        startBtn?.classList.add('hidden');
        stopBtn?.classList.add('hidden');
        clearBtn?.classList.add('hidden');
    }

    updateWordCount() {
        const countSpan = document.getElementById('transcript-word-count');
        if (countSpan) {
            countSpan.textContent = `Words: ${this.wordCount}`;
        }
    }

    scrollToBottom() {
        const panel = document.getElementById('live-transcript-panel');
        if (panel) {
            panel.scrollTop = panel.scrollHeight;
        }
    }
}

// Status update function for recording integration
function updateLiveTranscriptStatus(status) {
    const statusBadge = document.getElementById('live-transcript-status');
    const startBtn = document.getElementById('start-live-transcript');
    const stopBtn = document.getElementById('stop-live-transcript');
    
    if (status === 'recording') {
        if (statusBadge) {
            statusBadge.textContent = '🔴 RECORDING + LIVE';
            statusBadge.classList.remove('hidden', 'bg-red-500/20', 'text-red-400');
            statusBadge.classList.add('bg-green-500/20', 'text-green-400');
        }
        // Disable manual controls during recording
        startBtn?.classList.add('opacity-50', 'pointer-events-none');
        stopBtn?.classList.add('opacity-50', 'pointer-events-none');
        
    } else if (status === 'stopped') {
        if (statusBadge) {
            statusBadge.classList.add('hidden');
            statusBadge.classList.remove('bg-green-500/20', 'text-green-400');
            statusBadge.classList.add('bg-red-500/20', 'text-red-400');
        }
        // Re-enable manual controls
        startBtn?.classList.remove('opacity-50', 'pointer-events-none');
        stopBtn?.classList.remove('opacity-50', 'pointer-events-none');
    }
}

// Initialize when DOM loaded
document.addEventListener('DOMContentLoaded', () => {
    window.liveTranscript = new LiveTranscript();
});


