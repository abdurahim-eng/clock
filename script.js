/* World clocks with full dashboard + presentation mode
   - Fullscreen API support
   - Dashboard mode (larger cards, configurable columns)
   - Presentation mode: auto-rotate single-card view
   - Controls persisted in localStorage
   - Same palette as requested
*/

(() => {
  const COMMON_ZONES = [
    "Local","UTC","Europe/London","Europe/Paris","America/New_York","America/Chicago",
    "America/Los_Angeles","America/Sao_Paulo","Asia/Dubai","Asia/Kolkata","Asia/Tokyo",
    "Asia/Shanghai","Australia/Sydney","Pacific/Auckland"
  ];

  const LS_KEY = 'wc:zones:v2';
  const SETTINGS_KEY = 'wc:settings:v2';
  const DEFAULT_ZONES = ["Local","UTC","Europe/London","America/New_York","Asia/Tokyo","Australia/Sydney"];
  const DEFAULT_SETTINGS = { cols: 3, presentation: false, interval: 6, hour24: false, autoHideControls: true };

  // DOM
  const tzSelect = document.getElementById('tzSelect');
  const addBtn = document.getElementById('addTz');
  const resetBtn = document.getElementById('resetDefault');
  const grid = document.getElementById('clocksGrid');
  const template = document.getElementById('clockTemplate');
  const hourToggle = document.getElementById('hourToggle');
  const enterDashboardBtn = document.getElementById('enterDashboard');
  const presentationToggle = document.getElementById('presentationToggle');
  const colsRange = document.getElementById('colsRange');
  const cycleInterval = document.getElementById('cycleInterval');

  const body = document.body;

  // Persistence
  function loadZones(){
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return DEFAULT_ZONES.slice();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
      return DEFAULT_ZONES.slice();
    } catch(e){ return DEFAULT_ZONES.slice(); }
  }
  function saveZones(zones){ localStorage.setItem(LS_KEY, JSON.stringify(zones)); }

  function loadSettings(){
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return {...DEFAULT_SETTINGS};
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_SETTINGS, parsed || {});
    } catch(e){ return {...DEFAULT_SETTINGS}; }
  }
  function saveSettings(s){ localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

  let SETTINGS = loadSettings();

  // Populate select
  function populateSelect(){
    tzSelect.innerHTML = '';
    const seen = new Set();
    for (const z of COMMON_ZONES){
      if (!seen.has(z)){ seen.add(z); appendOption(z); }
    }
    appendOption('Custom time zone…', '', true);
  }
  function appendOption(label, value = null, placeholder = false){
    const opt = document.createElement('option');
    opt.value = value || label;
    opt.textContent = label;
    if (placeholder) opt.dataset.placeholder = 'true';
    tzSelect.appendChild(opt);
  }

  // Utilities
  function tzForLabel(label){
    if (label === 'Local') return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    if (label === 'UTC') return 'UTC';
    return label;
  }

  // Create clock
  function createClock(zoneLabel){
    const tz = tzForLabel(zoneLabel);
    const node = template.content.cloneNode(true);
    const article = node.querySelector('.clock-card');
    const nameEl = article.querySelector('.tz-name');
    const metaEl = article.querySelector('.tz-meta');
    const timeEl = article.querySelector('.time-hms');
    const ampmEl = article.querySelector('.time-ampm');
    const dateEl = article.querySelector('.date');
    const removeBtn = article.querySelector('.remove');

    nameEl.textContent = zoneLabel;
    metaEl.textContent = tz === zoneLabel ? tz : `${tz} (${zoneLabel})`;
    article.dataset.zone = zoneLabel;
    article.dataset.tz = tz;

    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeZone(zoneLabel);
    });

    article.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === article) {
        e.preventDefault();
        const btn = article.querySelector('.remove');
        btn.focus();
      }
    });

    article.update = () => {
      const now = new Date();
      const optsDate = { timeZone: tz, weekday:'short', year:'numeric', month:'short', day:'numeric' };
      const optsTime = { timeZone: tz, hour:'2-digit', minute:'2-digit', second:'2-digit', hour12: !SETTINGS.hour24 };

      try {
        if (!SETTINGS.hour24) {
          // 24h mode
          const timeStr = new Intl.DateTimeFormat(undefined, optsTime).format(now);
          timeEl.textContent = timeStr;
          ampmEl.textContent = '';
        } else {
          // 12h mode with separate dayPeriod
          const parts = new Intl.DateTimeFormat(undefined, {...optsTime, hour12:true}).formatToParts(now);
          let ampm = '';
          const timeParts = [];
          for (const p of parts){
            if (p.type === 'dayPeriod') ampm = p.value;
            else timeParts.push(p.value);
          }
          timeEl.textContent = timeParts.join('');
          ampmEl.textContent = ampm;
        }
      } catch(err){
        timeEl.textContent = now.toLocaleTimeString();
        ampmEl.textContent = '';
      }

      try {
        dateEl.textContent = new Intl.DateTimeFormat(undefined, optsDate).format(now);
      } catch(e){
        dateEl.textContent = now.toLocaleDateString();
      }
    };

    grid.appendChild(article);
    return article;
  }

  // Render zones list
  function renderZones(zones){
    grid.innerHTML = '';
    for (const z of zones) createClock(z);
    grid.setAttribute('aria-label', `${zones.length} time zones displayed`);
    applyColumnsClass();
  }

  // Update all clocks (aligned to seconds)
  function tick(){
    const cards = grid.querySelectorAll('.clock-card');
    cards.forEach(c => { if (typeof c.update === 'function') c.update(); });
  }

  // Add / Remove / Reset
  function addZone(zoneLabel){
    if (!zoneLabel) return;
    const zones = loadZones();
    if (zones.includes(zoneLabel)){
      const existing = grid.querySelector(`.clock-card[data-zone="${CSS.escape(zoneLabel)}"]`);
      if (existing) { existing.animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}],{duration:360}); existing.focus(); }
      return;
    }
    zones.push(zoneLabel);
    saveZones(zones);
    renderZones(zones);
    tick();
  }
  function removeZone(zoneLabel){
    let zones = loadZones();
    zones = zones.filter(z => z !== zoneLabel);
    saveZones(zones);
    renderZones(zones);
    tick();
  }
  function resetDefaults(){
    saveZones(DEFAULT_ZONES.slice());
    renderZones(DEFAULT_ZONES.slice());
    tick();
  }

  // Dashboard / Fullscreen / Presentation
  function enterDashboard(){
    body.classList.add('dashboard-mode');
    if (SETTINGS.autoHideControls) body.classList.add('auto-hide-controls');
    // request fullscreen on the wrap
    const wrap = document.querySelector('.wrap');
    if (wrap.requestFullscreen) wrap.requestFullscreen().catch(()=>{});
    applyColumnsClass();
  }
  function exitDashboard(){
    body.classList.remove('dashboard-mode','presentation-mode','auto-hide-controls');
    stopPresentation();
    if (document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  }
  function toggleDashboard(){
    const active = body.classList.contains('dashboard-mode');
    if (active) exitDashboard(); else enterDashboard();
  }

  // Apply columns from SETTINGS
  function applyColumnsClass(){
    const cols = Number(SETTINGS.cols) || 3;
    // remove existing cols-N from body
    for (let i=1;i<=6;i++) body.classList.remove(`cols-${i}`);
    body.classList.add(`cols-${cols}`);
  }

  // Presentation mode: auto-rotate which card is visible
  let presentationTimer = null;
  let presentationIndex = 0;
  function startPresentation(){
    body.classList.add('presentation-mode');
    SETTINGS.presentation = true;
    saveSettings(SETTINGS);
    presentationIndex = 0;
    showPresentationCard(presentationIndex);
    const intervalMs = Math.max(3, Number(SETTINGS.interval) || 6) * 1000;
    presentationTimer = setInterval(() => {
      const cards = Array.from(grid.querySelectorAll('.clock-card'));
      if (!cards.length) return;
      presentationIndex = (presentationIndex + 1) % cards.length;
      showPresentationCard(presentationIndex);
    }, intervalMs);
  }
  function stopPresentation(){
    body.classList.remove('presentation-mode');
    SETTINGS.presentation = false;
    saveSettings(SETTINGS);
    if (presentationTimer) { clearInterval(presentationTimer); presentationTimer = null; }
    // remove active class
    grid.querySelectorAll('.clock-card').forEach(c => c.classList.remove('is-active'));
  }
  function togglePresentation(){
    if (presentationTimer) stopPresentation(); else startPresentation();
  }
  function showPresentationCard(index){
    const cards = Array.from(grid.querySelectorAll('.clock-card'));
    if (!cards.length) return;
    cards.forEach((c,i) => {
      if (i === index) c.classList.add('is-active');
      else c.classList.remove('is-active');
    });
  }

  // Aligned tick scheduler
  function scheduleTick(){
    const now = Date.now();
    const next = 1000 - (now % 1000) + 5;
    setTimeout(() => {
      tick();
      scheduleTick();
    }, next);
  }

  // Keyboard shortcuts
  function setupKeyboard(){
    document.addEventListener('keydown', (e) => {
      // Ignore when focus is in an input or textarea
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleDashboard();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        togglePresentation();
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && body.classList.contains('presentation-mode')) {
        e.preventDefault();
        const cards = Array.from(grid.querySelectorAll('.clock-card'));
        if (!cards.length) return;
        if (e.key === 'ArrowRight') presentationIndex = (presentationIndex + 1) % cards.length;
        else presentationIndex = (presentationIndex - 1 + cards.length) % cards.length;
        showPresentationCard(presentationIndex);
      } else if (e.key === 'Escape' && body.classList.contains('dashboard-mode')) {
        exitDashboard();
      }
    });

    // When fullscreenchange leaves fullscreen, exit dashboard UI class
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && body.classList.contains('dashboard-mode')) {
        // optionally keep dashboard-mode but remove full-screen specific behaviour
        // We'll keep the UI consistent by exiting dashboard
        exitDashboard();
      }
    });
  }

  // UI wiring
  function setupUI(){
    populateSelect();
    colsRange.value = SETTINGS.cols;
    cycleInterval.value = SETTINGS.interval;
    hourToggle.checked = SETTINGS.hour24;
    if (SETTINGS.presentation) startPresentation();

    addBtn.addEventListener('click', () => {
      const sel = tzSelect.value;
      if (!sel) return;
      if (sel === 'Custom time zone…') {
        const custom = prompt('Enter IANA time zone (e.g. "Europe/Berlin")');
        if (custom && custom.trim()) addZone(custom.trim());
      } else {
        addZone(sel);
      }
    });

    tzSelect.addEventListener('dblclick', () => addBtn.click());
    tzSelect.addEventListener('keydown', (e) => { if (e.key === 'Enter') addBtn.click(); });

    resetBtn.addEventListener('click', () => {
      if (confirm('Reset to default time zones?')) resetDefaults();
    });

    hourToggle.addEventListener('change', () => {
      SETTINGS.hour24 = hourToggle.checked;
      saveSettings(SETTINGS);
      tick();
    });

    enterDashboardBtn.addEventListener('click', toggleDashboard);
    presentationToggle.addEventListener('click', togglePresentation);

    colsRange.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      SETTINGS.cols = Math.min(6, Math.max(1, v));
      saveSettings(SETTINGS);
      applyColumnsClass();
    });

    cycleInterval.addEventListener('change', (e) => {
      const v = Number(e.target.value) || 6;
      SETTINGS.interval = Math.min(30, Math.max(3, v));
      saveSettings(SETTINGS);
      if (presentationTimer) { stopPresentation(); startPresentation(); }
    });

    // Auto-hide controls toggle (double-click header to toggle)
    document.querySelector('.header-left').addEventListener('dblclick', () => {
      SETTINGS.autoHideControls = !SETTINGS.autoHideControls;
      saveSettings(SETTINGS);
      if (SETTINGS.autoHideControls) body.classList.add('auto-hide-controls'); else body.classList.remove('auto-hide-controls');
    });
  }

  // Initialize
  function init(){
    const zones = loadZones();
    renderZones(zones);
    tick();
    scheduleTick();
    setupUI();
    setupKeyboard();
    applyColumnsClass();
  }

  // Expose minimal functions for debugging from console (optional)
  window.WC = { addZone, removeZone, tick, enterDashboard, exitDashboard, startPresentation, stopPresentation, settings: SETTINGS };

  init();

})();