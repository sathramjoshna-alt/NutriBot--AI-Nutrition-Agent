/**
 * NutriBot AI Agent — Frontend JavaScript
 * IBM Watsonx.ai · Flask · Bootstrap 5
 */

'use strict';

// ─────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────
let familyMembers = [];
let dashboardData = {};

// ─────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  renderWelcomeMessage();
  loadFamilyProfiles();
  initTheme();
  updateDonut(30, 50, 20, 2000);   // default macro split

  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
});

// ─────────────────────────────────────────────────
// Tab Navigation
// ─────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab-pane').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(el => el.classList.remove('active'));

  const pane = document.getElementById(`tab-${tab}`);
  if (pane) pane.classList.add('active');

  const navItem = document.getElementById(`nav-${tab}`);
  if (navItem) navItem.classList.add('active');

  // close offcanvas if open
  const oc = document.getElementById('mobileNav');
  if (oc) bootstrap.Offcanvas.getInstance(oc)?.hide();
}

// ─────────────────────────────────────────────────
// Theme Toggle
// ─────────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('nutribot-theme') || 'light';
  applyTheme(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('nutribot-theme', theme);
  const icon = document.querySelector('#themeToggle i');
  if (icon) icon.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
}

// ─────────────────────────────────────────────────
// Chat
// ─────────────────────────────────────────────────
function renderWelcomeMessage() {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  container.innerHTML = '';
  appendMessage(
    'assistant',
    `👋 **Hello! I'm NutriBot**, your AI-powered nutrition assistant built on **IBM Granite**.\n\n` +
    `I can help you with:\n` +
    `- 🥗 Personalised meal plans (Indian & global cuisines)\n` +
    `- 🔥 Calorie & macro analysis\n` +
    `- 💊 Diet recommendations for health goals\n` +
    `- 👨‍👩‍👧 Family nutrition planning\n` +
    `- 📊 BMI & calorie calculations\n\n` +
    `What would you like to explore today?`,
    new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
  );
}

function appendMessage(role, content, time) {
  const container = document.getElementById('chatMessages');
  const wrap = document.createElement('div');
  wrap.className = `msg-wrap ${role}`;

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  avatar.innerHTML = role === 'user'
    ? '<i class="bi bi-person-fill"></i>'
    : '<i class="bi bi-robot"></i>';

  const right = document.createElement('div');
  right.style.maxWidth = '100%';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (role === 'assistant') {
    // render markdown
    try {
      bubble.innerHTML = marked.parse(content || '');
    } catch {
      bubble.textContent = content;
    }
  } else {
    bubble.textContent = content;
  }

  const ts = document.createElement('div');
  ts.className = 'msg-time';
  ts.textContent = time || '';

  right.appendChild(bubble);
  right.appendChild(ts);
  wrap.appendChild(avatar);
  wrap.appendChild(right);
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}

function showTypingIndicator() {
  const container = document.getElementById('chatMessages');
  const wrap = document.createElement('div');
  wrap.className = 'msg-wrap assistant';
  wrap.id = 'typingIndicator';

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  avatar.innerHTML = '<i class="bi bi-robot"></i>';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = '<div class="typing-bubble"><span></span><span></span><span></span></div>';

  wrap.appendChild(avatar);
  wrap.appendChild(bubble);
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}

function removeTypingIndicator() {
  document.getElementById('typingIndicator')?.remove();
}

async function sendMessage() {
  const input   = document.getElementById('userInput');
  const sendBtn = document.getElementById('sendBtn');
  const message = input.value.trim();
  if (!message) return;

  const time = new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  appendMessage('user', message, time);
  input.value = '';
  autoResize(input);

  // hide quick prompts after first message
  document.getElementById('quickPrompts').style.display = 'none';

  sendBtn.disabled = true;
  showTypingIndicator();

  try {
    const res  = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const data = await res.json();
    removeTypingIndicator();

    if (data.error) {
      appendMessage('assistant', `⚠️ **Error:** ${data.error}`, data.time || time);
    } else {
      appendMessage('assistant', data.reply, data.time || time);
    }
  } catch (err) {
    removeTypingIndicator();
    appendMessage('assistant', '⚠️ Connection error. Please check your server and try again.', time);
  } finally {
    sendBtn.disabled = false;
    input.focus();
  }
}

function sendQuick(text) {
  document.getElementById('userInput').value = text;
  sendMessage();
}

function clearChat() {
  fetch('/api/clear', { method: 'POST' });
  renderWelcomeMessage();
  document.getElementById('quickPrompts').style.display = 'flex';
  showToast('Conversation cleared');
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 160) + 'px';
}

// ─────────────────────────────────────────────────
// Dashboard
// ─────────────────────────────────────────────────
async function updateDashboard() {
  const w = parseFloat(document.getElementById('d-weight').value);
  const h = parseFloat(document.getElementById('d-height').value);
  const a = parseInt(document.getElementById('d-age').value);
  const g = document.getElementById('d-gender').value;
  const act = document.getElementById('d-activity').value;
  const goal = document.getElementById('d-goal').value;

  if (!w || !h || !a || !g) { showToast('Please fill in all fields', 'warn'); return; }

  showLoading('Calculating your nutrition targets…');
  try {
    const res  = await fetch('/api/calories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight: w, height: h, age: a, gender: g, activity: act, goal }),
    });
    const data = await res.json();
    hideLoading();
    if (data.error) { showToast(data.error, 'error'); return; }

    dashboardData = data;
    document.getElementById('dash-calories').textContent = data.target.toLocaleString();
    document.getElementById('dash-protein').textContent  = data.protein_g + 'g';
    document.getElementById('dash-carbs').textContent    = data.carbs_g + 'g';
    document.getElementById('dash-fat').textContent      = data.fat_g + 'g';

    const totalCal = data.protein_g * 4 + data.carbs_g * 4 + data.fat_g * 9;
    const pPct = Math.round(data.protein_g * 4 / totalCal * 100);
    const cPct = Math.round(data.carbs_g  * 4 / totalCal * 100);
    const fPct = 100 - pPct - cPct;

    updateDonut(pPct, cPct, fPct, data.target);
    showToast('Dashboard updated! 🎉');
  } catch (err) {
    hideLoading();
    showToast('Failed to update dashboard', 'error');
  }
}

function updateDonut(pPct, cPct, fPct, calories) {
  const circumference = 2 * Math.PI * 70; // r=70
  const proteinLen = circumference * pPct / 100;
  const carbsLen   = circumference * cPct / 100;
  const fatLen     = circumference * fPct / 100;

  const gapProtein = circumference - proteinLen;
  const offsetCarbs = circumference - (circumference - proteinLen);   // = proteinLen
  const gapCarbs   = circumference - carbsLen;
  const offsetFat  = circumference - (circumference - proteinLen - carbsLen);
  const gapFat     = circumference - fatLen;

  const dp = document.getElementById('donutProtein');
  const dc = document.getElementById('donutCarbs');
  const df = document.getElementById('donutFat');

  if (!dp) return;

  dp.setAttribute('stroke-dasharray', `${proteinLen} ${gapProtein}`);
  dp.setAttribute('stroke-dashoffset', `${circumference / 4}`);

  dc.setAttribute('stroke-dasharray', `${carbsLen} ${gapCarbs}`);
  dc.setAttribute('stroke-dashoffset', `${circumference / 4 - proteinLen}`);

  df.setAttribute('stroke-dasharray', `${fatLen} ${gapFat}`);
  df.setAttribute('stroke-dashoffset', `${circumference / 4 - proteinLen - carbsLen}`);

  document.getElementById('leg-protein').textContent = pPct + '%';
  document.getElementById('leg-carbs').textContent   = cPct + '%';
  document.getElementById('leg-fat').textContent     = fPct + '%';
  document.getElementById('donutCalText').textContent = calories.toLocaleString() + ' kcal';
}

// ─────────────────────────────────────────────────
// BMI Calculator
// ─────────────────────────────────────────────────
async function calcBMI() {
  const weight = parseFloat(document.getElementById('bmi-weight').value);
  const height = parseFloat(document.getElementById('bmi-height').value);

  if (!weight || !height) { showToast('Please enter weight and height', 'warn'); return; }

  try {
    const res  = await fetch('/api/bmi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight, height }),
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, 'error'); return; }

    const resultDiv = document.getElementById('bmiResult');
    resultDiv.classList.remove('d-none');

    document.getElementById('bmiValue').textContent = data.bmi;
    document.getElementById('bmiValue').style.color = data.color;
    document.getElementById('bmiLabel').textContent = data.category;
    document.getElementById('bmiLabel').style.color = data.color;

    // Position marker: BMI scale 15–40
    const pct = Math.min(100, Math.max(0, (data.bmi - 15) / 25 * 100));
    document.getElementById('bmiMarker').style.left = pct + '%';

  } catch (err) {
    showToast('Calculation failed', 'error');
  }
}

// ─────────────────────────────────────────────────
// Calorie Calculator
// ─────────────────────────────────────────────────
async function calcCalories() {
  const weight   = parseFloat(document.getElementById('cal-weight').value);
  const height   = parseFloat(document.getElementById('cal-height').value);
  const age      = parseInt(document.getElementById('cal-age').value);
  const gender   = document.getElementById('cal-gender').value;
  const activity = document.getElementById('cal-activity').value;
  const goal     = document.getElementById('cal-goal').value;

  if (!weight || !height || !age) { showToast('Please fill in all fields', 'warn'); return; }

  try {
    const res  = await fetch('/api/calories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight, height, age, gender, activity, goal }),
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, 'error'); return; }

    document.getElementById('calResult').classList.remove('d-none');
    document.getElementById('res-bmr').textContent     = data.bmr.toLocaleString();
    document.getElementById('res-target').textContent  = data.target.toLocaleString();
    document.getElementById('res-protein').textContent = data.protein_g;
    document.getElementById('res-carbs').textContent   = data.carbs_g;
    document.getElementById('res-fat').textContent     = data.fat_g;

  } catch (err) {
    showToast('Calculation failed', 'error');
  }
}

// ─────────────────────────────────────────────────
// Meal Planner
// ─────────────────────────────────────────────────
async function generateMealPlan() {
  const days         = document.querySelector('input[name="days"]:checked')?.value || '1';
  const calories     = document.getElementById('mp-calories').value || 2000;
  const diet         = document.getElementById('mp-diet').value;
  const cuisine      = document.getElementById('mp-cuisine').value;
  const goal         = document.getElementById('mp-goal').value;
  const restrictions = document.getElementById('mp-restrictions').value || 'none';

  const btn = document.getElementById('mpBtn');
  btn.disabled = true;
  showLoading(`Generating your ${days}-day meal plan with IBM Granite…`);

  try {
    const res  = await fetch('/api/meal-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ days: parseInt(days), calories: parseInt(calories), diet, cuisine, goal, restrictions }),
    });
    const data = await res.json();
    hideLoading();
    btn.disabled = false;

    const result = document.getElementById('mealPlanResult');
    if (data.error) {
      result.innerHTML = `<div class="alert alert-danger"><i class="bi bi-exclamation-circle me-2"></i>${data.error}</div>`;
      return;
    }

    result.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="panel-title mb-0"><i class="bi bi-calendar-check me-2 accent"></i>${days}-Day Meal Plan</h5>
        <button class="btn btn-sm btn-outline-primary" onclick="copyPlan()">
          <i class="bi bi-clipboard me-1"></i>Copy
        </button>
      </div>
      <div class="ai-response-content" id="planContent">${marked.parse(data.plan)}</div>
    `;
    window._lastPlan = data.plan;

  } catch (err) {
    hideLoading();
    btn.disabled = false;
    document.getElementById('mealPlanResult').innerHTML =
      `<div class="alert alert-danger"><i class="bi bi-wifi-off me-2"></i>Connection error. Please try again.</div>`;
  }
}

function copyPlan() {
  if (window._lastPlan) {
    navigator.clipboard.writeText(window._lastPlan).then(() => showToast('Meal plan copied!'));
  }
}

// ─────────────────────────────────────────────────
// Family Profiles
// ─────────────────────────────────────────────────
async function loadFamilyProfiles() {
  try {
    const res  = await fetch('/api/family');
    const data = await res.json();
    familyMembers = data;
    renderFamilyList();
  } catch {}
}

async function addFamilyMember() {
  const name         = document.getElementById('f-name').value.trim();
  const age          = document.getElementById('f-age').value;
  const gender       = document.getElementById('f-gender').value;
  const weight       = document.getElementById('f-weight').value;
  const height       = document.getElementById('f-height').value;
  const goal         = document.getElementById('f-goal').value;
  const diet_type    = document.getElementById('f-diet').value;
  const restrictions = document.getElementById('f-restrictions').value.trim() || 'none';

  if (!name) { showToast('Please enter a name', 'warn'); return; }

  try {
    const res  = await fetch('/api/family', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, age, gender, weight, height, goal, diet_type, restrictions }),
    });
    const data = await res.json();
    if (data.success) {
      familyMembers.push(data.profile);
      renderFamilyList();
      clearFamilyForm();
      showToast(`${name} added to family profiles! 👨‍👩‍👧`);
    }
  } catch {
    showToast('Failed to add member', 'error');
  }
}

async function removeFamilyMember(id) {
  try {
    await fetch('/api/family', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    familyMembers = familyMembers.filter(m => m.id !== id);
    renderFamilyList();
  } catch {
    showToast('Failed to remove member', 'error');
  }
}

function renderFamilyList() {
  const container = document.getElementById('familyList');
  const planWrap  = document.getElementById('familyPlanWrap');

  if (!familyMembers.length) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="bi bi-people"></i>
        <p>No family members added yet.<br>Add profiles to get personalised family nutrition plans.</p>
      </div>`;
    planWrap.classList.add('d-none');
    return;
  }

  planWrap.classList.remove('d-none');
  container.innerHTML = familyMembers.map(m => {
    const initial = (m.name || 'M')[0].toUpperCase();
    return `
    <div class="family-card">
      <div class="member-avatar">${initial}</div>
      <div class="member-info">
        <div class="member-name">${escapeHtml(m.name)}</div>
        <div class="member-meta">
          ${m.age ? m.age + ' yrs · ' : ''}${m.gender || ''} ${m.weight ? '· ' + m.weight + ' kg' : ''} ${m.height ? '· ' + m.height + ' cm' : ''}
        </div>
        <div class="member-tags">
          <span class="member-tag">${m.goal}</span>
          <span class="member-tag">${m.diet_type}</span>
          ${m.restrictions !== 'none' ? `<span class="member-tag">⚠️ ${escapeHtml(m.restrictions)}</span>` : ''}
        </div>
      </div>
      <button class="btn-delete" onclick="removeFamilyMember(${m.id})" title="Remove">
        <i class="bi bi-trash3"></i>
      </button>
    </div>`;
  }).join('');
}

function clearFamilyForm() {
  ['f-name','f-age','f-weight','f-height','f-restrictions'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

async function getFamilyPlan() {
  if (!familyMembers.length) { showToast('Add family members first', 'warn'); return; }

  const memberNames = familyMembers.map(m => m.name).join(', ');
  const message     = `Generate a personalised 1-day nutrition plan for each of these family members: ${memberNames}. 
Consider their individual goals, diet types, and restrictions. Provide separate meal plans for each person.`;

  switchTab('chat');
  document.getElementById('userInput').value = message;
  await sendMessage();
}

// ─────────────────────────────────────────────────
// Food Analyzer
// ─────────────────────────────────────────────────
async function analyzeFood() {
  const food    = document.getElementById('food-item').value.trim();
  const qty     = document.getElementById('food-qty').value.trim() || '1 serving';
  if (!food) { showToast('Please enter a food item', 'warn'); return; }

  const btn = document.getElementById('analyzeBtn');
  btn.disabled = true;
  showLoading('Analyzing nutritional content…');

  try {
    const res  = await fetch('/api/analyze-food', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ food, quantity: qty }),
    });
    const data = await res.json();
    hideLoading();
    btn.disabled = false;

    const result = document.getElementById('foodAnalysisResult');
    if (data.error) {
      result.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
      return;
    }

    result.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="panel-title mb-0"><i class="bi bi-egg-fried me-2 accent"></i>${escapeHtml(qty)} of ${escapeHtml(food)}</h5>
      </div>
      <div class="ai-response-content">${marked.parse(data.analysis)}</div>
    `;
  } catch {
    hideLoading();
    btn.disabled = false;
    document.getElementById('foodAnalysisResult').innerHTML =
      `<div class="alert alert-danger">Connection error. Please try again.</div>`;
  }
}

function quickAnalyze(food, qty) {
  document.getElementById('food-item').value = food;
  document.getElementById('food-qty').value  = qty;
  analyzeFood();
}

// ─────────────────────────────────────────────────
// UI Utilities
// ─────────────────────────────────────────────────
function showLoading(text = 'Processing…') {
  document.getElementById('loadingText').textContent = text;
  document.getElementById('loadingOverlay').classList.remove('d-none');
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('d-none');
}

let toastTimer;
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const icons = { success: '✅', warn: '⚠️', error: '❌' };
  toast.textContent = `${icons[type] || '💬'} ${message}`;
  toast.className   = `app-toast`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('d-none'), 3000);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}
