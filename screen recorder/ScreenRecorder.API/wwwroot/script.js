// Elements
const toggleMicBtn = document.getElementById('toggle-mic');
const toggleAudioBtn = document.getElementById('toggle-audio');
const toggleWebcamBtn = document.getElementById('toggle-webcam');
// const themeToggleBtn = document.getElementById('theme-toggle');

const btnStart = document.getElementById('btn-start');
const btnStop = document.getElementById('btn-stop');
const btnPause = document.getElementById('btn-pause');
const btnResume = document.getElementById('btn-resume');
const btnRestart = document.getElementById('btn-restart');

const previewVideo = document.getElementById('preview-video');
const webcamVideo = document.getElementById('webcam-video');
const webcamOverlay = document.getElementById('webcam-overlay');
const timerDisplay = document.getElementById('timer');
const appTitle = document.getElementById('app-title');
const startOverlay = document.getElementById('start-overlay');
const recordingControls = document.getElementById('recording-controls');
const recordingsGrid = document.querySelector('.recordings-grid'); // Keep for logic context if needed

// State
let mediaRecorder;
let recordedChunks = [];
let screenStream;
let webcamStream;
let micStream;
let mixedStream;
let timerInterval;
let startTime;
let pauseTime;
let totalPausedTime = 0;
let isRecording = false;
let isPaused = false;

// Config
let config = {
    audio: false,
    mic: false,
    webcam: false
};

// Toggle Handlers
toggleMicBtn.addEventListener('click', () => {
    config.mic = !config.mic;
    updateButtonVisuals(toggleMicBtn, config.mic);
});

// Theme Toggle - Removed in design refresh
// themeToggleBtn.addEventListener('click', ...);

toggleAudioBtn.addEventListener('click', () => {
    config.audio = !config.audio;
    updateButtonVisuals(toggleAudioBtn, config.audio);
});

toggleWebcamBtn.addEventListener('click', async () => {
    config.webcam = !config.webcam;
    updateButtonVisuals(toggleWebcamBtn, config.webcam);

    if (config.webcam) {
        try {
            webcamStream = await navigator.mediaDevices.getUserMedia({ video: true });
            webcamVideo.srcObject = webcamStream;
            webcamOverlay.classList.remove('hidden');
        } catch (err) {
            console.error("Webcam error:", err);
            config.webcam = false;
            updateButtonVisuals(toggleWebcamBtn, false);
        }
    } else {
        if (webcamStream) webcamStream.getTracks().forEach(t => t.stop());
        webcamOverlay.classList.add('hidden');
    }
});

function updateButtonVisuals(btn, isActive) {
    const iconSpan = btn.querySelector('span');
    const iconText = iconSpan.textContent;

    if (isActive) {
        btn.classList.add('active');
        if (iconText.includes('_off')) {
            iconSpan.textContent = iconText.replace('_off', '');
        }
    } else {
        btn.classList.remove('active');
        if (!iconText.includes('_off')) {
            iconSpan.textContent = iconText + '_off';
        }
    }
}

// Logic: Start
btnStart.addEventListener('click', async () => {
    try {
        const displayMediaOptions = {
            video: { cursor: "always" },
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                sampleRate: 44100
            }
        };

        screenStream = await navigator.mediaDevices.getDisplayMedia(displayMediaOptions);

        let videoTracks = screenStream.getVideoTracks();
        let audioTracks = screenStream.getAudioTracks();

        if (config.mic) {
            try {
                micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
            } catch (e) {
                console.warn("Mic fail", e);
            }
        }

        // Mix Audio
        let finalAudioTrack = null;
        // Simple check: do we have any audio to mix?
        const hasScreenAudio = audioTracks.length > 0;
        const hasMicAudio = micStream && micStream.getAudioTracks().length > 0;

        if (hasScreenAudio || hasMicAudio) {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const dest = ctx.createMediaStreamDestination();

            if (hasScreenAudio) {
                const src = ctx.createMediaStreamSource(screenStream);
                src.connect(dest);
            }
            if (hasMicAudio) {
                const src = ctx.createMediaStreamSource(micStream);
                src.connect(dest);
            }
            finalAudioTrack = dest.stream.getAudioTracks()[0];
        }

        let tracks = [...videoTracks];
        if (finalAudioTrack) tracks.push(finalAudioTrack);

        mixedStream = new MediaStream(tracks);
        previewVideo.srcObject = mixedStream;
        previewVideo.muted = true; // Mute preview locally

        mediaRecorder = new MediaRecorder(mixedStream, { mimeType: 'video/webm; codecs=vp9' });
        mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
        mediaRecorder.onstop = stopRecordingProcess;

        // Handling Stop from browser Native UI
        screenStream.getVideoTracks()[0].onended = () => { if (isRecording) stopRecording(); };

        mediaRecorder.start();
        isRecording = true;

        startTimer();
        updateUIState('recording');

    } catch (err) {
        console.error("Start failed", err);
    }
});

// Logic: Stop, Pause, Resume, Restart
btnStop.addEventListener('click', stopRecording);
btnPause.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.pause();
        clearInterval(timerInterval);
        pauseTime = Date.now();
        isPaused = true;
        updateUIState('paused');
    }
});
btnResume.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'paused') {
        mediaRecorder.resume();
        totalPausedTime += Date.now() - pauseTime;
        startTimer(false);
        isPaused = false;
        updateUIState('recording');
    }
});
btnRestart.addEventListener('click', () => {
    if (confirm("Discard current recording and restart?")) {
        recordedChunks = [];
        stopRecording();
    }
});

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
}

function stopRecordingProcess() {
    [screenStream, micStream, mixedStream].forEach(s => s && s.getTracks().forEach(t => t.stop()));

    // Process File
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);

    // Create download link automatically
    const a = document.createElement('a');
    a.href = url;
    a.download = `recording-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    // Upload prompt or logic could go here
    // For now, we auto-download as per simple flow

    // Clean up
    recordedChunks = [];
    isRecording = false;
    isPaused = false;
    stopTimer();
    updateUIState('idle');
    previewVideo.srcObject = null;
}

function updateUIState(state) {
    if (state === 'recording') {
        appTitle.classList.add('hidden');
        startOverlay.classList.add('hidden');
        previewVideo.classList.add('visible');
        timerDisplay.classList.remove('hidden');

        recordingControls.classList.remove('hidden');
        btnStop.classList.remove('hidden');

        // Disable source toggles during recording
        [toggleMicBtn, toggleAudioBtn, toggleWebcamBtn].forEach(b => b.disabled = true);

        btnPause.classList.remove('hidden');
        btnResume.classList.add('hidden');
    } else if (state === 'paused') {
        btnPause.classList.add('hidden');
        btnResume.classList.remove('hidden');
    } else {
        // Idle
        appTitle.classList.remove('hidden');
        startOverlay.classList.remove('hidden');
        previewVideo.classList.remove('visible');
        timerDisplay.classList.add('hidden');

        recordingControls.classList.add('hidden');
        btnStop.classList.add('hidden');

        [toggleMicBtn, toggleAudioBtn, toggleWebcamBtn].forEach(b => b.disabled = false);
    }
}

// Timer Logic
function startTimer(reset = true) {
    if (reset) {
        startTime = Date.now();
        totalPausedTime = 0;
    }
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        const elapsed = Date.now() - startTime - totalPausedTime;
        timerDisplay.textContent = new Date(elapsed).toISOString().substr(11, 8);
    }, 1000);
}
function stopTimer() { clearInterval(timerInterval); timerDisplay.textContent = "00:00:00"; }

// Draggable Webcam
let isDragging = false;
let currentX;
let currentY;
let initialX;
let initialY;
let xOffset = 0;
let yOffset = 0;

webcamOverlay.addEventListener("mousedown", dragStart);
document.addEventListener("mouseup", dragEnd);
document.addEventListener("mousemove", drag);

function dragStart(e) {
    initialX = e.clientX - xOffset;
    initialY = e.clientY - yOffset;

    if (e.target === webcamOverlay || webcamOverlay.contains(e.target)) {
        isDragging = true;
    }
}

function dragEnd(e) {
    initialX = currentX;
    initialY = currentY;
    isDragging = false;
}

function drag(e) {
    if (isDragging) {
        e.preventDefault();
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;

        xOffset = currentX;
        yOffset = currentY;

        setTranslate(currentX, currentY, webcamOverlay);
    }
}

function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
}

// Resize Webcam Overlay
webcamOverlay.addEventListener('wheel', (e) => {
    e.preventDefault();
    const currentWidth = webcamOverlay.offsetWidth;
    const newWidth = currentWidth + (e.deltaY > 0 ? -10 : 10);
    if (newWidth >= 100 && newWidth <= 500) {
        webcamOverlay.style.width = `${newWidth}px`;
        webcamOverlay.style.height = `${newWidth * (9 / 16)}px`; // Maintain aspect ratio
    }
});
