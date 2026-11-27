const $ = selector => document.querySelector(selector);
const STRINGS = {
  te: { locale: 'te-IN', prompt: 'మీ పంటకు ఏమైంది? నెమ్మదిగా చెప్పండి.', listening: 'వింటున్నాను…', received: 'మీ నివేదిక స్వీకరించబడింది.', offline: 'ఈ పరికరంలో సేవ్ అయింది. ఇంటర్నెట్ వచ్చినప్పుడు పంపబడుతుంది.' },
  en: { locale: 'en-IN', prompt: 'What happened to your crop? Please describe it.', listening: 'Listening…', received: 'Your report has been received.', offline: 'Saved on this device. It will upload when internet returns.' },
  hi: { locale: 'hi-IN', prompt: 'आपकी फसल को क्या हुआ? कृपया बताइए।', listening: 'सुन रहा है…', received: 'आपकी रिपोर्ट प्राप्त हुई।', offline: 'इस डिवाइस पर सेव हुई। इंटरनेट आने पर भेजी जाएगी।' }
};
const STORAGE_KEY = 'panta-mitra-pending-v3';
let language = 'te';
let recognition = null;
let syncing = false;
let pending = loadQueue();
function loadQueue() { try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
function saveQueue() { localStorage.setItem(STORAGE_KEY, JSON.stringify(pending)); renderQueue(); }
function setStatus(message) { $('#voice-status').textContent = message; }
function refreshLocationCheck() {
  const check = validateLocation($('#village').value, $('#district').value);
  const box = $('#location-warning');
  if (!box) return check;
  box.hidden = !check.warning;
  box.textContent = check.warning || '';
  return check;
}
function makeLocalId() { return globalThis.crypto?.randomUUID ? crypto.randomUUID() : `pm-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function speak(message) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = STRINGS[language].locale;
  window.speechSynthesis.speak(utterance);
}
function stopRecognition() {
  if (recognition) { try { recognition.abort(); } catch {} recognition = null; }
  $('#record').classList.remove('recording');
}
function startVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { setStatus('Voice recognition is not supported in this browser. Type your report or try Chrome.'); return; }
  stopRecognition();
  const current = new SpeechRecognition();
  recognition = current;
  current.lang = STRINGS[language].locale;
  current.interimResults = true;
  current.continuous = false;
  let finalText = '';
  current.onstart = () => { $('#record').classList.add('recording'); setStatus(STRINGS[language].listening); };
  current.onresult = event => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const text = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalText += `${text} `;
      else interim += text;
    }
    $('#transcript').value = `${finalText}${interim}`.trim();
    if (finalText.trim()) setStatus('Voice captured. Review the transcript before continuing.');
  };
  current.onerror = event => {
    const messages = {
      'not-allowed': 'Microphone permission is blocked. Allow microphone access in Chrome site settings, then try again.',
      'service-not-allowed': 'Speech recognition is unavailable for this browser session. You can type the report.',
      'no-speech': 'No speech was detected. Move closer to the microphone and try again.',
      'audio-capture': 'No microphone was found. Check your microphone connection or type the report.',
      'network': 'Speech recognition needs a network connection in this browser. You can type the report or retry online.'
    };
    setStatus(messages[event.error] || `Microphone message: ${event.error}. You can type your report instead.`);
  };
  current.onend = () => {
    $('#record').classList.remove('recording');
    if (recognition === current) recognition = null;
    if (!$('#transcript').value.trim()) setStatus('No speech captured. Try again or type your report.');
  };
  try { current.start(); } catch { setStatus('Could not start the microphone. Try again or type your report.'); }
}
function analyse() {
  const transcript = $('#transcript').value.trim();
  if (!transcript) { setStatus('Please speak or type what happened to your crop first.'); return; }
  const fields = extractReport(transcript);
  $('#crop').value = fields.crop || '';
  $('#area').value = fields.area ?? '';
  $('#damage').value = fields.damage || 'unknown';
  $('#severity').value = fields.severity || 'unknown';
  $('#village').value = fields.village || '';
  $('#district').value = fields.district || '';
  $('#incident-date').value = fields.incidentDate || '';
  refreshLocationCheck();
  $('#review').hidden = false;
  $('#success').hidden = true;
  const missing = [!fields.crop && 'crop', fields.area == null && 'area', !fields.damage && 'damage'].filter(Boolean);
  setStatus(missing.length ? `Please review the transcript. Could not identify: ${missing.join(', ')}. Fill these fields manually if known.` : 'Details prepared. Please check every field before submitting.');
  $('#review').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function getCoordinates() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition(position => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }), () => resolve({}), { timeout: 5000, maximumAge: 60000 });
  });
}
async function postReport(report) {
  let response;
  try { response = await fetch('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) }); }
  catch (error) { error.retryable = true; throw error; }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(result.error || 'Upload failed'); error.retryable = response.status >= 500; throw error; }
  return result;
}
function setSubmitState(disabled, label) { $('#submit').disabled = disabled; $('#submit').textContent = label; }
async function submitReport() {
  const transcript = $('#transcript').value.trim();
  if (!transcript) return setStatus('Transcript is required.');
  const areaText = $('#area').value;
  const area = areaText === '' ? null : Number(areaText);
  if (area !== null && (!Number.isFinite(area) || area <= 0 || area > 10000)) return setStatus('Enter a valid affected area between 0 and 10000 acres.');
  if (!$('#crop').value || !$('#damage').value) return setStatus('Please select the crop and damage type, or choose Not identified if unknown.');
  const locationCheck = refreshLocationCheck();
  if (locationCheck.warning && !window.confirm(`${locationCheck.warning}\n\nSubmit only if you have checked these details. Continue?`)) return;
  setSubmitState(true, 'Saving…');
  const coords = await getCoordinates();
  const report = {
    transcript, crop: $('#crop').value, area, damage: $('#damage').value, severity: $('#severity').value,
    incidentDate: $('#incident-date').value, village: $('#village').value.trim(), district: $('#district').value.trim(),
    locationWarning: locationCheck.warning || '', suggestedDistrict: locationCheck.suggestedDistrict || '',
    language, ...coords, localId: makeLocalId()
  };
  try {
    if (!navigator.onLine) { const error = new Error('offline'); error.retryable = true; throw error; }
    const saved = await postReport(report);
    showSuccess(saved.ref, STRINGS[language].received);
  } catch (error) {
    if (error.retryable) {
      if (!pending.some(item => item.localId === report.localId)) pending.push(report);
      saveQueue();
      showSuccess('', STRINGS[language].offline);
    } else {
      setStatus(`Could not submit: ${error.message}. Please correct the details or retry.`);
    }
  } finally { setSubmitState(false, 'Confirm & submit →'); }
}
function showSuccess(ref, message) {
  $('#review').hidden = true;
  $('#success').hidden = false;
  $('#success-title').textContent = ref ? 'Report received by the demo server' : 'Report safely queued on this device';
  $('#success-message').textContent = message;
  $('#reference').textContent = ref ? `Reference number: ${ref}` : 'Reference number will be assigned after upload.';
  speak(ref ? `${STRINGS[language].received} ${ref}` : STRINGS[language].offline);
  $('#success').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function syncPending() {
  if (!navigator.onLine || !pending.length || syncing) { renderQueue(); return; }
  syncing = true;
  const remaining = [];
  let synced = 0;
  for (const report of pending) {
    try { await postReport(report); synced++; }
    catch { remaining.push(report); }
  }
  pending = remaining;
  saveQueue();
  if (synced) setStatus(`${synced} saved report(s) synced with the server.`);
  syncing = false;
}
function renderQueue() {
  const status = $('#queue-status');
  if (!status) return;
  status.textContent = pending.length ? `${pending.length} report(s) waiting on this device. Keep this browser data until they sync.` : 'No reports waiting to sync on this device.';
}
$('#record').addEventListener('click', () => { speak(STRINGS[language].prompt); startVoice(); });
$('#analyse').addEventListener('click', analyse);
$('#submit').addEventListener('click', submitReport);
$('#village').addEventListener('input', refreshLocationCheck);
$('#district').addEventListener('input', refreshLocationCheck);
$('#village').addEventListener('input', refreshLocationCheck);
$('#district').addEventListener('input', refreshLocationCheck);
$('#edit').addEventListener('click', () => { $('#review').hidden = true; $('#transcript').focus(); });
$('#language').addEventListener('change', event => { stopRecognition(); language = event.target.value; $('#voice-hint').textContent = STRINGS[language].prompt; });
$('#new-report').addEventListener('click', () => {
  $('#transcript').value = ''; ['crop', 'area', 'damage', 'severity', 'village', 'district', 'incident-date'].forEach(id => $('#' + id).value = '');
  $('#review').hidden = true; $('#success').hidden = true; $('#location-warning').hidden = true; setStatus('Ready for a new report.'); $('#transcript').focus();
});
window.addEventListener('online', syncPending);
window.addEventListener('load', () => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}); });
renderQueue(); syncPending();
