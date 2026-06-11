const LEGACY_STORAGE_KEY = 'speakgrid-aac-board-v1';
const PROFILES_STORAGE_KEY = 'speakgrid-aac-profiles-v2';

const defaultButtons = [
  { label: 'Yes', spoken: 'Yes', symbol: '👍', color: '#e8f7ec' },
  { label: 'No', spoken: 'No', symbol: '👎', color: '#fff0f0' },
  { label: 'Help', spoken: 'I need help', symbol: '🆘', color: '#fff5d8' },
  { label: 'Drink', spoken: 'I want a drink', symbol: '💧', color: '#e7f2ff' },
  { label: 'Food', spoken: 'I am hungry', symbol: '🍽️', color: '#fff1df' },
  { label: 'Bathroom', spoken: 'I need to use the bathroom', symbol: '🚽', color: '#eaf4ff' },
  { label: 'Happy', spoken: 'I feel happy', symbol: '😊', color: '#fff8cf' },
  { label: 'Sad', spoken: 'I feel sad', symbol: '😢', color: '#eef0ff' },
  { label: 'Pain', spoken: 'I am in pain', symbol: '🤒', color: '#ffe9ec' },
  { label: 'Home', spoken: 'I want to go home', symbol: '🏠', color: '#eff8ed' },
  { label: 'Stop', spoken: 'Stop please', symbol: '✋', color: '#ffe7e7' },
  { label: 'More', spoken: 'I want more', symbol: '➕', color: '#edf3ff' }
];

function defaultBoard() {
  return {
    rows: 3,
    columns: 4,
    selection: 'release',
    rate: 0.9,
    message: [],
    buttons: defaultButtons.map(button => ({ ...button }))
  };
}

let profilesState = loadProfiles();
let state = getCurrentProfile().board;
let editMode = false;
let activeIndex = null;
let tempImage = '';
let tempSymbol = '';
let lockedScrollY = 0;
let pendingUnlockProfileId = null;

const grid = document.getElementById('grid');
const editToggle = document.getElementById('editToggle');
const columnsSelect = document.getElementById('columnsSelect');
const rowsSelect = document.getElementById('rowsSelect');
const selectionMode = document.getElementById('selectionMode');
const rateInput = document.getElementById('rateInput');
const messageText = document.getElementById('messageText');
const speakMessage = document.getElementById('speakMessage');
const clearMessage = document.getElementById('clearMessage');
const resetBoard = document.getElementById('resetBoard');
const boardSettings = document.getElementById('boardSettings');
const currentProfileName = document.getElementById('currentProfileName');
const profileButton = document.getElementById('profileButton');

const editorDialog = document.getElementById('editorDialog');
const editingIndex = document.getElementById('editingIndex');
const labelInput = document.getElementById('labelInput');
const spokenInput = document.getElementById('spokenInput');
const symbolInput = document.getElementById('symbolInput');
const fileInput = document.getElementById('fileInput');
const urlInput = document.getElementById('urlInput');
const colorInput = document.getElementById('colorInput');
const imagePreview = document.getElementById('imagePreview');

const profileDialog = document.getElementById('profileDialog');
const profileList = document.getElementById('profileList');
const newProfileName = document.getElementById('newProfileName');
const newProfilePasscode = document.getElementById('newProfilePasscode');
const currentProfilePasscode = document.getElementById('currentProfilePasscode');
const unlockDialog = document.getElementById('unlockDialog');
const unlockProfileName = document.getElementById('unlockProfileName');
const unlockPasscode = document.getElementById('unlockPasscode');
const unlockError = document.getElementById('unlockError');

function uid() {
  return `profile-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneBoard(board) {
  return JSON.parse(JSON.stringify(board || defaultBoard()));
}

function normalizeBoard(board) {
  return { ...defaultBoard(), ...(board || {}), buttons: Array.isArray(board?.buttons) ? board.buttons : defaultBoard().buttons };
}

function loadProfiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILES_STORAGE_KEY));
    if (saved?.profiles?.length) return saved;
  } catch {}

  let board = defaultBoard();
  try {
    const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY));
    if (legacy) board = normalizeBoard(legacy);
  } catch {}

  const id = uid();
  const created = {
    currentProfileId: id,
    profiles: [{ id, name: 'Default', passcode: '', board }]
  };
  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(created));
  return created;
}

function saveProfiles() {
  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profilesState));
}

function getCurrentProfile() {
  return profilesState.profiles.find(profile => profile.id === profilesState.currentProfileId) || profilesState.profiles[0];
}

function saveState() {
  const current = getCurrentProfile();
  current.board = state;
  saveProfiles();
}

function isValidPasscode(value, allowBlank = false) {
  if (allowBlank && value === '') return true;
  return /^\d{6}$/.test(value);
}

function syncControlsToState() {
  setupSelect(columnsSelect, 1, 8, state.columns);
  setupSelect(rowsSelect, 1, 8, state.rows);
  selectionMode.value = state.selection;
  rateInput.value = state.rate;
  currentProfileName.textContent = getCurrentProfile().name;
}

function ensureButtonCount() {
  const total = state.rows * state.columns;
  while (state.buttons.length < total) state.buttons.push({ label: '', spoken: '', symbol: '', image: '', color: '#ffffff' });
  if (state.buttons.length > total) state.buttons.length = total;
}

function setupSelect(select, min, max, current) {
  select.innerHTML = '';
  for (let i = min; i <= max; i++) {
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = String(i);
    if (i === Number(current)) option.selected = true;
    select.appendChild(option);
  }
}

function setBoardScrollLocked(locked) {
  if (locked) {
    lockedScrollY = window.scrollY || 0;
    document.body.classList.add('board-scroll-locked');
  } else {
    document.body.classList.remove('board-scroll-locked');
    window.scrollTo(0, lockedScrollY);
  }
}

function setEditMode(enabled) {
  editMode = enabled;
  document.body.classList.toggle('editing', editMode);
  boardSettings.hidden = !editMode;
  editToggle.textContent = editMode ? 'Done editing' : 'Edit board';
  editToggle.setAttribute('aria-pressed', String(editMode));
  setBoardScrollLocked(!editMode);
  render();
}

function blockBoardScroll(event) {
  if (!editMode) event.preventDefault();
}

function render() {
  ensureButtonCount();
  currentProfileName.textContent = getCurrentProfile().name;
  grid.style.gridTemplateColumns = `repeat(${state.columns}, minmax(0, 1fr))`;
  grid.innerHTML = '';
  state.buttons.forEach((button, index) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `aac-button ${button.label || button.spoken || button.symbol || button.image ? '' : 'empty'}`;
    el.style.background = button.color || '#ffffff';
    el.setAttribute('aria-label', editMode ? `Edit ${button.label || 'empty button'}` : button.spoken || button.label || 'Empty button');

    const imageBox = document.createElement('span');
    imageBox.className = 'button-image';
    if (button.image) {
      const img = document.createElement('img');
      img.src = button.image;
      img.alt = '';
      imageBox.appendChild(img);
    } else if (button.symbol) {
      const symbol = document.createElement('span');
      symbol.className = 'button-symbol';
      symbol.textContent = button.symbol;
      imageBox.appendChild(symbol);
    } else {
      const empty = document.createElement('span');
      empty.className = 'edit-badge';
      empty.textContent = editMode ? '+ Add' : '';
      imageBox.appendChild(empty);
    }

    const label = document.createElement('span');
    label.className = 'button-label';
    label.textContent = button.label || (editMode ? 'Empty' : '');

    el.append(imageBox, label);

    el.addEventListener('pointerdown', event => {
      if (!editMode) event.preventDefault();
      el.classList.add('pressed');
      if (editMode) return;
      if (state.selection === 'touch') activateButton(index);
    });
    el.addEventListener('pointerup', event => {
      if (!editMode) event.preventDefault();
      el.classList.remove('pressed');
      if (editMode) openEditor(index);
      else if (state.selection === 'release') activateButton(index);
    });
    el.addEventListener('pointerleave', () => el.classList.remove('pressed'));
    el.addEventListener('click', event => event.preventDefault());

    grid.appendChild(el);
  });
  updateMessage();
  saveState();
}

function activateButton(index) {
  const button = state.buttons[index];
  const phrase = (button.spoken || button.label || '').trim();
  if (!phrase) return;
  state.message.push(phrase);
  updateMessage();
  speak(phrase);
  saveState();
}

function speak(text) {
  if (!('speechSynthesis' in window)) {
    alert('This browser does not support built-in speech synthesis. Try Safari or Chrome.');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Number(state.rate || 0.9);
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

function updateMessage() {
  messageText.textContent = state.message.join(' ');
}

function openEditor(index) {
  activeIndex = index;
  const button = state.buttons[index] || {};
  editingIndex.value = String(index);
  labelInput.value = button.label || '';
  spokenInput.value = button.spoken || '';
  tempSymbol = button.symbol || '';
  tempImage = button.image || '';
  symbolInput.value = tempSymbol;
  urlInput.value = button.image && /^https?:/.test(button.image) ? button.image : '';
  fileInput.value = '';
  colorInput.value = button.color || '#ffffff';
  renderPreview();
  editorDialog.showModal();
}

function renderPreview() {
  imagePreview.innerHTML = '';
  if (tempImage) {
    const img = document.createElement('img');
    img.src = tempImage;
    img.alt = '';
    imagePreview.appendChild(img);
  } else if (tempSymbol) {
    imagePreview.textContent = tempSymbol;
  }
}

function saveEditor() {
  const index = Number(editingIndex.value);
  state.buttons[index] = {
    label: labelInput.value.trim(),
    spoken: spokenInput.value.trim(),
    symbol: symbolInput.value.trim(),
    image: tempImage,
    color: colorInput.value || '#ffffff'
  };
  editorDialog.close();
  render();
}

function clearEditorButton() {
  const index = Number(editingIndex.value);
  state.buttons[index] = { label: '', spoken: '', symbol: '', image: '', color: '#ffffff' };
  editorDialog.close();
  render();
}

function renderProfileList() {
  profileList.innerHTML = '';
  const currentId = getCurrentProfile().id;
  profilesState.profiles.forEach(profile => {
    const row = document.createElement('div');
    row.className = 'profile-row';
    const name = document.createElement('div');
    name.innerHTML = `<strong>${escapeHtml(profile.name)}</strong><span>${profile.passcode ? 'Locked with passcode' : 'No passcode'}${profile.id === currentId ? ' · Current' : ''}</span>`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = profile.id === currentId ? 'secondary-btn' : 'primary-btn';
    button.textContent = profile.id === currentId ? 'Current' : 'Switch';
    button.disabled = profile.id === currentId;
    button.addEventListener('click', () => requestProfileSwitch(profile.id));
    row.append(name, button);
    profileList.appendChild(row);
  });
}

function escapeHtml(text) {
  return String(text).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function createProfile() {
  const name = newProfileName.value.trim();
  const passcode = newProfilePasscode.value.trim();
  if (!name) {
    alert('Enter a profile name.');
    return;
  }
  if (!isValidPasscode(passcode, true)) {
    alert('Passcode must be exactly 6 digits, or blank for no passcode.');
    return;
  }
  const newId = uid();
  profilesState.profiles.push({ id: newId, name, passcode, board: defaultBoard() });
  profilesState.currentProfileId = newId;
  state = getCurrentProfile().board;
  newProfileName.value = '';
  newProfilePasscode.value = '';
  saveProfiles();
  syncControlsToState();
  renderProfileList();
  setEditMode(false);
}

function requestProfileSwitch(profileId) {
  const profile = profilesState.profiles.find(item => item.id === profileId);
  if (!profile) return;
  if (!profile.passcode) {
    switchProfile(profileId);
    return;
  }
  pendingUnlockProfileId = profileId;
  unlockProfileName.textContent = `Enter the passcode for ${profile.name}.`;
  unlockPasscode.value = '';
  unlockError.textContent = '';
  unlockDialog.showModal();
  setTimeout(() => unlockPasscode.focus(), 50);
}

function switchProfile(profileId) {
  const profile = profilesState.profiles.find(item => item.id === profileId);
  if (!profile) return;
  saveState();
  profilesState.currentProfileId = profileId;
  state = profile.board;
  saveProfiles();
  syncControlsToState();
  renderProfileList();
  setEditMode(false);
}

function unlockPendingProfile() {
  const profile = profilesState.profiles.find(item => item.id === pendingUnlockProfileId);
  if (!profile) return;
  if (unlockPasscode.value.trim() !== profile.passcode) {
    unlockError.textContent = 'Incorrect passcode.';
    return;
  }
  unlockDialog.close();
  switchProfile(profile.id);
}

function saveCurrentPasscode() {
  const passcode = currentProfilePasscode.value.trim();
  if (!isValidPasscode(passcode, true)) {
    alert('Passcode must be exactly 6 digits, or blank to remove the passcode.');
    return;
  }
  getCurrentProfile().passcode = passcode;
  currentProfilePasscode.value = '';
  saveProfiles();
  renderProfileList();
  alert(passcode ? 'Passcode saved.' : 'Passcode removed.');
}

function duplicateCurrentProfile() {
  const current = getCurrentProfile();
  const copyName = prompt('Name for the duplicated profile:', `${current.name} copy`);
  if (!copyName) return;
  const newId = uid();
  profilesState.profiles.push({ id: newId, name: copyName.trim(), passcode: '', board: cloneBoard(current.board) });
  profilesState.currentProfileId = newId;
  state = getCurrentProfile().board;
  saveProfiles();
  syncControlsToState();
  renderProfileList();
  setEditMode(false);
}

function deleteCurrentProfile() {
  if (profilesState.profiles.length <= 1) {
    alert('At least one profile is required.');
    return;
  }
  const current = getCurrentProfile();
  if (!confirm(`Delete ${current.name}? This permanently removes this profile from this browser.`)) return;
  profilesState.profiles = profilesState.profiles.filter(profile => profile.id !== current.id);
  profilesState.currentProfileId = profilesState.profiles[0].id;
  state = getCurrentProfile().board;
  saveProfiles();
  syncControlsToState();
  renderProfileList();
  setEditMode(false);
}

function init() {
  syncControlsToState();

  columnsSelect.addEventListener('change', () => { state.columns = Number(columnsSelect.value); render(); });
  rowsSelect.addEventListener('change', () => { state.rows = Number(rowsSelect.value); render(); });
  selectionMode.addEventListener('change', () => { state.selection = selectionMode.value; render(); });
  rateInput.addEventListener('input', () => { state.rate = Number(rateInput.value); saveState(); });

  editToggle.addEventListener('click', () => setEditMode(!editMode));
  profileButton.addEventListener('click', () => { renderProfileList(); currentProfilePasscode.value = ''; profileDialog.showModal(); });
  document.getElementById('closeProfiles').addEventListener('click', () => profileDialog.close());
  document.getElementById('createProfile').addEventListener('click', createProfile);
  document.getElementById('savePasscode').addEventListener('click', saveCurrentPasscode);
  document.getElementById('duplicateProfile').addEventListener('click', duplicateCurrentProfile);
  document.getElementById('deleteProfile').addEventListener('click', deleteCurrentProfile);
  document.getElementById('unlockProfile').addEventListener('click', unlockPendingProfile);
  document.getElementById('cancelUnlock').addEventListener('click', () => unlockDialog.close());
  unlockPasscode.addEventListener('keydown', event => { if (event.key === 'Enter') unlockPendingProfile(); });

  speakMessage.addEventListener('click', () => {
    const text = state.message.join(' ').trim();
    if (text) speak(text);
  });
  clearMessage.addEventListener('click', () => { state.message = []; render(); });

  resetBoard.addEventListener('click', () => {
    if (!confirm('Reset to the sample board? This replaces the current profile board.')) return;
    Object.assign(state, defaultBoard());
    syncControlsToState();
    render();
  });

  document.getElementById('saveButton').addEventListener('click', saveEditor);
  document.getElementById('deleteButton').addEventListener('click', clearEditorButton);
  document.getElementById('cancelEditor').addEventListener('click', () => editorDialog.close());
  document.getElementById('closeEditor').addEventListener('click', () => editorDialog.close());
  document.getElementById('clearImage').addEventListener('click', () => { tempImage = ''; urlInput.value = ''; renderPreview(); });

  symbolInput.addEventListener('input', () => { tempSymbol = symbolInput.value.trim(); if (tempSymbol) tempImage = ''; renderPreview(); });
  document.querySelectorAll('.symbol-library button').forEach(button => {
    button.addEventListener('click', () => {
      tempSymbol = button.textContent;
      tempImage = '';
      symbolInput.value = tempSymbol;
      urlInput.value = '';
      renderPreview();
    });
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      tempImage = String(event.target.result);
      tempSymbol = '';
      symbolInput.value = '';
      urlInput.value = '';
      renderPreview();
    };
    reader.readAsDataURL(file);
  });

  urlInput.addEventListener('input', () => {
    tempImage = urlInput.value.trim();
    if (tempImage) {
      tempSymbol = '';
      symbolInput.value = '';
    }
    renderPreview();
  });

  grid.addEventListener('touchmove', blockBoardScroll, { passive: false });
  grid.addEventListener('pointermove', blockBoardScroll, { passive: false });

  setEditMode(false);
}

init();
