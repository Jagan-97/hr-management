let currentUser = null;
let cameraStream = null;
let capturedSelfie = null;

document.addEventListener('DOMContentLoaded', async () => {
  currentUser = await checkAuth();
  if (!currentUser) return;

  buildSidebar(currentUser.role, 'attendance');
  document.getElementById('userDisplay').textContent = currentUser.username;

  if (currentUser.role === 'admin') {
    document.getElementById('adminView').classList.remove('d-none');
    document.getElementById('employeeView').classList.add('d-none');
    loadAdminAttendance();
    document.getElementById('dateFilter').value = new Date().toISOString().split('T')[0];
    document.getElementById('dateFilter').addEventListener('change', loadAdminAttendance);

    // Set export defaults to current month/year
    const now = new Date();
    document.getElementById('exportMonth').value = now.getMonth() + 1;
    document.getElementById('exportYear').value = now.getFullYear();
  } else {
    document.getElementById('employeeView').classList.remove('d-none');
    document.getElementById('adminView').classList.add('d-none');
    loadTodayStatus();
    loadMyHistory();
  }
});

// Camera functions
async function startCamera() {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } });
    const video = document.getElementById('selfieVideo');
    if (video) {
      video.srcObject = cameraStream;
    }
  } catch (err) {
    showToast('Camera access denied. Please allow camera to proceed.', 'danger');
  }
}

function capturePhoto() {
  const video = document.getElementById('selfieVideo');
  if (!video) return;

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  capturedSelfie = canvas.toDataURL('image/jpeg', 0.7);

  // Show preview
  const preview = document.getElementById('selfiePreview');
  const previewImg = document.getElementById('selfiePreviewImg');
  if (preview && previewImg) {
    previewImg.src = capturedSelfie;
    preview.classList.remove('d-none');
    video.parentElement.classList.add('d-none');
  }

  // Enable check-in/out button
  const actionBtn = document.getElementById('attendanceActionBtn');
  if (actionBtn) actionBtn.disabled = false;

  stopCamera();
}

function retakePhoto() {
  capturedSelfie = null;
  const preview = document.getElementById('selfiePreview');
  const videoContainer = document.getElementById('videoContainer');
  if (preview) preview.classList.add('d-none');
  if (videoContainer) videoContainer.classList.remove('d-none');

  const actionBtn = document.getElementById('attendanceActionBtn');
  if (actionBtn) actionBtn.disabled = true;

  startCamera();
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
}

// Employee functions
async function loadTodayStatus() {
  const data = await API.get('/api/attendance/today');
  if (!data) return;

  const statusDiv = document.getElementById('todayStatus');
  capturedSelfie = null;
  stopCamera();

  if (data.status === 'not_checked_in') {
    statusDiv.innerHTML = `
      <div class="attendance-status">
        <div class="status-icon text-muted"><i class="bi bi-clock"></i></div>
        <div class="status-text">You haven't checked in today</div>
        <div class="mt-3 mb-2" style="max-width:400px;margin:0 auto;">
          <input type="text" class="form-control mb-2" id="locationInput" placeholder="Enter location (optional)">
          <div id="videoContainer">
            <video id="selfieVideo" autoplay playsinline style="width:100%;max-width:320px;border-radius:8px;border:2px solid #dee2e6;"></video>
            <div class="mt-2">
              <button class="btn btn-outline-primary btn-sm" onclick="capturePhoto()"><i class="bi bi-camera me-1"></i>Capture Selfie</button>
            </div>
          </div>
          <div id="selfiePreview" class="d-none mt-2">
            <img id="selfiePreviewImg" src="" alt="Selfie preview" style="width:100%;max-width:320px;border-radius:8px;border:2px solid #28a745;">
            <div class="mt-2">
              <button class="btn btn-outline-secondary btn-sm" onclick="retakePhoto()"><i class="bi bi-arrow-repeat me-1"></i>Retake</button>
            </div>
          </div>
        </div>
        <button class="btn btn-success check-btn mt-2" id="attendanceActionBtn" disabled onclick="checkIn()"><i class="bi bi-box-arrow-in-right me-2"></i>Check In</button>
      </div>`;
    startCamera();
  } else if (!data.check_out) {
    statusDiv.innerHTML = `
      <div class="attendance-status">
        <div class="status-icon text-success"><i class="bi bi-check-circle-fill"></i></div>
        <div class="status-text">Checked in at ${formatTime(data.check_in)}</div>
        <div class="mt-3 mb-2" style="max-width:400px;margin:0 auto;">
          <input type="text" class="form-control mb-2" id="locationInput" placeholder="Enter location (optional)">
          <div id="videoContainer">
            <video id="selfieVideo" autoplay playsinline style="width:100%;max-width:320px;border-radius:8px;border:2px solid #dee2e6;"></video>
            <div class="mt-2">
              <button class="btn btn-outline-primary btn-sm" onclick="capturePhoto()"><i class="bi bi-camera me-1"></i>Capture Selfie</button>
            </div>
          </div>
          <div id="selfiePreview" class="d-none mt-2">
            <img id="selfiePreviewImg" src="" alt="Selfie preview" style="width:100%;max-width:320px;border-radius:8px;border:2px solid #28a745;">
            <div class="mt-2">
              <button class="btn btn-outline-secondary btn-sm" onclick="retakePhoto()"><i class="bi bi-arrow-repeat me-1"></i>Retake</button>
            </div>
          </div>
        </div>
        <button class="btn btn-danger check-btn mt-2" id="attendanceActionBtn" disabled onclick="checkOut()"><i class="bi bi-box-arrow-right me-2"></i>Check Out</button>
      </div>`;
    startCamera();
  } else {
    statusDiv.innerHTML = `
      <div class="attendance-status">
        <div class="status-icon text-primary"><i class="bi bi-check-circle-fill"></i></div>
        <div class="status-text">Completed for today</div>
        <div class="mt-2">In: ${formatTime(data.check_in)} | Out: ${formatTime(data.check_out)} | Hours: ${data.work_hours || 0}</div>
      </div>`;
  }
}

async function checkIn() {
  if (!capturedSelfie) {
    showToast('Please capture a selfie before checking in', 'danger');
    return;
  }
  const locationEl = document.getElementById('locationInput');
  const location = locationEl ? locationEl.value : '';
  const result = await API.post('/api/attendance/check-in', { location, selfie: capturedSelfie });
  if (result && !result.error) {
    showToast('Checked in successfully!');
    stopCamera();
    capturedSelfie = null;
    loadTodayStatus();
  } else {
    showToast(result?.error || 'Check-in failed', 'danger');
  }
}

async function checkOut() {
  if (!capturedSelfie) {
    showToast('Please capture a selfie before checking out', 'danger');
    return;
  }
  const locationEl = document.getElementById('locationInput');
  const location = locationEl ? locationEl.value : '';
  const result = await API.post('/api/attendance/check-out', { location, selfie: capturedSelfie });
  if (result && !result.error) {
    showToast(`Checked out! Work hours: ${result.work_hours}`);
    stopCamera();
    capturedSelfie = null;
    loadTodayStatus();
    loadMyHistory();
  } else {
    showToast(result?.error || 'Check-out failed', 'danger');
  }
}

async function loadMyHistory() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const records = await API.get(`/api/attendance/my-history?month=${month}&year=${year}`);
  if (!records) return;

  const tbody = document.getElementById('myAttendance');
  if (records.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No records this month</td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => `
    <tr>
      <td>${formatDate(r.date)}</td>
      <td>${formatTime(r.check_in)}</td>
      <td>${r.check_out ? formatTime(r.check_out) : '-'}</td>
      <td>${r.location || '-'}</td>
      <td>${r.work_hours || '-'}</td>
      <td><span class="status-${r.status}">${r.status}</span></td>
      <td>${r.selfie_checkin ? '<i class="bi bi-camera-fill text-success" title="Selfie taken"></i>' : '-'}</td>
    </tr>
  `).join('');
}

// Admin functions
async function loadAdminAttendance() {
  const date = document.getElementById('dateFilter').value || new Date().toISOString().split('T')[0];
  const records = await API.get(`/api/attendance/all?date=${date}`);
  if (!records) return;

  const summary = await API.get('/api/attendance/summary');
  if (summary) {
    document.getElementById('presentCount').textContent = summary.present;
    document.getElementById('absentCount').textContent = summary.absent;
    document.getElementById('totalCount').textContent = summary.total;
  }

  const tbody = document.getElementById('allAttendance');
  if (records.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No attendance records for this date</td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => {
    let selfieHtml = '-';
    if (r.selfie_checkin) {
      selfieHtml = `<img src="${r.selfie_checkin}" alt="Check-in selfie" style="width:40px;height:40px;object-fit:cover;border-radius:4px;cursor:pointer;" onclick="showSelfie('${r.selfie_checkin}')" title="Check-in selfie">`;
      if (r.selfie_checkout) {
        selfieHtml += ` <img src="${r.selfie_checkout}" alt="Check-out selfie" style="width:40px;height:40px;object-fit:cover;border-radius:4px;cursor:pointer;" onclick="showSelfie('${r.selfie_checkout}')" title="Check-out selfie">`;
      }
    }
    return `
      <tr>
        <td>${r.emp_id}</td>
        <td>${r.first_name} ${r.last_name}</td>
        <td>${formatTime(r.check_in)}</td>
        <td>${r.check_out ? formatTime(r.check_out) : '<span class="text-warning">Active</span>'}</td>
        <td>${r.location || '-'}</td>
        <td>${r.work_hours || '-'}</td>
        <td><span class="status-${r.status}">${r.status}</span></td>
        <td>${selfieHtml}</td>
      </tr>`;
  }).join('');
}

function showSelfie(src) {
  document.getElementById('selfieModalImg').src = src;
  new bootstrap.Modal(document.getElementById('selfieModal')).show();
}

function exportAttendance() {
  const month = document.getElementById('exportMonth').value;
  const year = document.getElementById('exportYear').value;
  window.location.href = `/api/attendance/export?month=${month}&year=${year}`;
}
