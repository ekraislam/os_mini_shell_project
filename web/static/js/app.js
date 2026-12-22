/**
 * app.js — Mini Shell & Linux Practical Learning Platform
 * Powers both the Interactive C Mini Shell Terminal and the 70-Experiment Lab Studio.
 */

"use strict";

/* ==========================================================================
   GLOBAL STATE & INITIALIZATION
   ========================================================================== */
const state = {
  // Mini Shell Terminal State
  terminalBusy: false,
  sandboxCwd: ".",
  sandboxPreviewFile: "README.md",
  cmdHistory: [],
  cmdHistIdx: -1,

  // Lab Studio State
  activeModule: "all",
  searchQuery: "",
  experiments: [],
  activeExpId: "CMD-01",
  activeExpData: null,
  codeMode: "reference", // "reference" or "original"
  activeConsoleTab: "stdout", // "stdout", "visual", "expected", "compile", "viva"
  lastErrorLines: new Set(),
  lastExecutionResult: null,
  executionResultsByMode: { reference: null, original: null },
  runOutputs: {}
};

const THEME_KEY = "os_lab_theme_v1";
const CODE_FONT_KEY = "os_lab_code_font_v1";

function getApiToken() {
  return (document.body && document.body.dataset && document.body.dataset.playgroundToken) || "";
}

async function refreshApiToken() {
  try {
    const res = await fetch("/", { cache: "no-store" });
    if (!res.ok) return false;
    const html = await res.text();
    const m = html.match(/data-playground-token="([^"]+)"/);
    if (m && m[1] && document.body) {
      document.body.dataset.playgroundToken = m[1];
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

async function apiFetch(url, opts = {}, _retried = false) {
  const headers = Object.assign({}, opts.headers || {});
  const tok = getApiToken();
  if (tok) headers["X-Playground-Token"] = tok;
  const res = await fetch(url, Object.assign({}, opts, { headers }));
  if (res.status === 403 && !_retried) {
    try {
      const cloned = res.clone();
      const body = await cloned.json();
      if (body && typeof body.error === "string" && body.error.toLowerCase().includes("token")) {
        if (await refreshApiToken()) {
          return apiFetch(url, opts, true);
        }
      }
    } catch { /* non-JSON 403 */ }
  }
  return res;
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeAndTypography();
  initNavbar();
  initMiniShellTerminal();
  initLabStudio();
  initGlobalShortcuts();
  initFactoryResetModal();
});

function initThemeAndTypography() {
  const themeBtn = document.getElementById("themeToggleBtn");
  const themeIcon = document.getElementById("themeToggleIcon");
  const themeLabel = document.getElementById("themeToggleLabel");

  const moonSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
  const sunSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

  const applyThemeUi = (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    if (themeIcon) themeIcon.innerHTML = theme === "dark" ? sunSvg : moonSvg;
    if (themeLabel) themeLabel.textContent = theme === "dark" ? "Light" : "Dark";
  };

  let currentTheme = document.documentElement.getAttribute("data-theme") || "light";
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") currentTheme = stored;
  } catch { /* ignore storage restrictions */ }
  applyThemeUi(currentTheme);

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = (document.documentElement.getAttribute("data-theme") === "dark") ? "light" : "dark";
      applyThemeUi(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch { /* ignore */ }
    });
  }

  // Code font size comfort controls (A- / A+)
  const decBtn = document.getElementById("fontDecBtn");
  const incBtn = document.getElementById("fontIncBtn");
  let fontSize = 16;
  try {
    const savedFs = parseInt(localStorage.getItem(CODE_FONT_KEY) || "16", 10);
    if (savedFs >= 13 && savedFs <= 22) fontSize = savedFs;
  } catch { /* ignore */ }
  document.documentElement.style.setProperty("--code-font-size", `${fontSize}px`);

  const setCodeFont = (nextSize) => {
    fontSize = Math.min(22, Math.max(13, nextSize));
    document.documentElement.style.setProperty("--code-font-size", `${fontSize}px`);
    try {
      localStorage.setItem(CODE_FONT_KEY, String(fontSize));
    } catch { /* ignore */ }
  };

  if (decBtn) decBtn.addEventListener("click", () => setCodeFont(fontSize - 1));
  if (incBtn) incBtn.addEventListener("click", () => setCodeFont(fontSize + 1));
}

/* ==========================================================================
   TOAST NOTIFICATION & CUSTOM DARK MODAL SYSTEM
   ========================================================================== */
function showToast(msg, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast-item toast-${type}`;

  let iconSvg = "";
  if (type === "success") {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  } else if (type === "info") {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent-blue)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
  } else {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-error)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
  }

  toast.innerHTML = iconSvg;
  const textSpan = document.createElement("span");
  textSpan.textContent = String(msg ?? "");
  toast.appendChild(textSpan);
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("fade-out");
    setTimeout(() => toast.remove(), 250);
  }, 2600);
}

function showConfirmModal(title, desc, onConfirm) {
  const modal = document.getElementById("customModal");
  const titleEl = document.getElementById("modalTitle");
  const descEl = document.getElementById("modalDesc");
  const confirmBtn = document.getElementById("modalConfirmBtn");
  const cancelBtn = document.getElementById("modalCancelBtn");

  if (!modal) return;

  titleEl.textContent = title;
  descEl.textContent = desc;
  modal.classList.add("active");

  const close = () => {
    modal.classList.remove("active");
    confirmBtn.onclick = null;
    cancelBtn.onclick = null;
  };

  cancelBtn.onclick = close;
  confirmBtn.onclick = () => {
    close();
    if (onConfirm) onConfirm();
  };

  const handleKey = (e) => {
    if (e.key === "Escape") {
      close();
      window.removeEventListener("keydown", handleKey);
    }
  };
  window.addEventListener("keydown", handleKey);
}

function initGlobalShortcuts() {
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      const viewStudio = document.getElementById("viewStudio");
      if (viewStudio && viewStudio.classList.contains("active")) {
        e.preventDefault();
        runActiveExperiment();
      }
    }
  });
}

/* ==========================================================================
   NAVBAR & MODE SWITCHING
   ========================================================================== */
function switchAppView(viewName, fromCli = false) {
  const map = {
    terminal:   { btn: "tabTerminalBtn",   sec: "viewTerminal",   cli: "goto terminal" },
    studio:     { btn: "tabStudioBtn",     sec: "viewStudio",     cli: "goto studio" },
    playground: { btn: "tabPlaygroundBtn", sec: "viewPlayground", cli: "goto linux" }
  };
  const target = map[viewName];
  if (!target) return false;

  Object.entries(map).forEach(([key, cfg]) => {
    const b = document.getElementById(cfg.btn);
    const s = document.getElementById(cfg.sec);
    if (b) b.classList.toggle("active", key === viewName);
    if (s) s.classList.toggle("active", key === viewName);
  });

  if (viewName === "studio" && state.experiments.length === 0) {
    loadExperimentsCatalogue();
  }
  if (!fromCli && typeof window.OSLabMirror === "function") {
    window.OSLabMirror(target.cli);
  }
  window.dispatchEvent(new CustomEvent("oslab:viewchange", { detail: { view: viewName } }));
  return true;
}

function initNavbar() {
  const tabTerminalBtn   = document.getElementById("tabTerminalBtn");
  const tabStudioBtn     = document.getElementById("tabStudioBtn");
  const tabPlaygroundBtn = document.getElementById("tabPlaygroundBtn");

  if (tabTerminalBtn)   tabTerminalBtn.addEventListener("click", () => switchAppView("terminal"));
  if (tabStudioBtn)     tabStudioBtn.addEventListener("click", () => switchAppView("studio"));
  if (tabPlaygroundBtn) tabPlaygroundBtn.addEventListener("click", () => switchAppView("playground"));

  checkShellStatus();
}

function setShellStatusUi(stateKind, label) {
  const statusDot   = document.getElementById("statusDot");
  const statusLabel = document.getElementById("statusLabel");
  if (statusDot) {
    statusDot.className = stateKind === "connected"
      ? "status-pulse-dot connected"
      : "status-pulse-dot disconnected";
  }
  if (statusLabel) {
    statusLabel.textContent = label;
  }
}

function isNetworkFetchError(err) {
  return err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(err?.message || "");
}

async function checkShellStatus() {
  try {
    const res  = await fetch("/api/status", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.available) {
      setShellStatusUi("connected", "C Shell Connected");
    } else {
      setShellStatusUi("disconnected", "Binary Not Found");
    }
  } catch {
    setShellStatusUi("disconnected", "Server Offline");
  }
}

window.addEventListener("focus", checkShellStatus);

/* ==========================================================================
   SECTION 1: MINI SHELL INTERACTIVE TERMINAL
   ========================================================================== */
function initMiniShellTerminal() {
  const termOutput = document.getElementById("termOutput");
  const cmdForm    = document.getElementById("cmdForm");
  const cmdInput   = document.getElementById("cmdInput");
  const clearBtn   = document.getElementById("clearBtn");
  const qchips     = document.querySelectorAll(".qchip");

  if (!cmdForm || !cmdInput) return;

  cmdForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const cmd = cmdInput.value.trim();
    if (!cmd || state.terminalBusy) return;
    executeTerminalCommand(cmd);
  });

  cmdInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (state.cmdHistory.length === 0) return;
      if (state.cmdHistIdx === -1) state.cmdHistIdx = state.cmdHistory.length - 1;
      else if (state.cmdHistIdx > 0) state.cmdHistIdx--;
      cmdInput.value = state.cmdHistory[state.cmdHistIdx];
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (state.cmdHistory.length === 0 || state.cmdHistIdx === -1) return;
      if (state.cmdHistIdx < state.cmdHistory.length - 1) {
        state.cmdHistIdx++;
        cmdInput.value = state.cmdHistory[state.cmdHistIdx];
      } else {
        state.cmdHistIdx = -1;
        cmdInput.value = "";
      }
    }
  });

  clearBtn.addEventListener("click", () => {
    termOutput.innerHTML = "";
    cmdInput.focus();
  });

  initSandboxInspector();
  loadSandboxFiles();

  qchips.forEach(chip => {
    chip.addEventListener("click", () => {
      const cmd = chip.getAttribute("data-cmd");
      if (cmd && !state.terminalBusy) {
        cmdInput.value = cmd;
        executeTerminalCommand(cmd);
      }
    });
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
      const viewTerminal = document.getElementById("viewTerminal");
      if (viewTerminal && viewTerminal.classList.contains("active")) {
        e.preventDefault();
        termOutput.innerHTML = "";
      }
    }
  });
}

function renderLiveTrace(data, statusCode, elapsed) {
  const badge = document.getElementById("traceModeBadge");
  const body = document.getElementById("traceBody");
  if (!badge || !body) return;

  if (statusCode === 403 || (!data.success && (data.error || "").startsWith("Blocked:"))) {
    badge.className = "trace-mode-badge trace-blocked";
    badge.textContent = "Blocked (403)";
    body.innerHTML = `
      <div class="trace-cmd-pill">${escapeHtml(data.command || "")}</div>
      <p class="trace-intro-text" style="color:var(--color-error);">
        ${escapeHtml(data.error || "Command blocked before fork() by allowlist validation.")}
      </p>
      <div class="trace-syscall-row">
        <span class="trace-syscall-chip">validate_command_line() &rarr; Rejected</span>
        <span class="trace-syscall-chip">0 Child Processes Created</span>
      </div>
    `;
    return;
  }

  const trace = data.trace;
  if (!trace) return;

  const modeClass = trace.mode === "builtin"
    ? "trace-builtin"
    : (trace.mode === "pipeline" ? "trace-pipeline" : "trace-external");
  badge.className = `trace-mode-badge ${modeClass}`;
  badge.textContent = trace.label || "Executed";

  const stageHtml = (trace.stages || []).map((st, idx) => {
    const redirStr = (st.redirects || []).map(r => `${r.op} ${r.file}`).join(" ");
    const subParts = [st.kind === "builtin" ? "parent" : "child", redirStr].filter(Boolean).join(" · ");
    const chip = `
      <div class="trace-stage-box ${st.kind === "builtin" ? "stage-builtin" : ""}">
        <span class="trace-stage-cmd">${escapeHtml([st.cmd, ...(st.args || [])].join(" "))}</span>
        <span class="trace-stage-sub">${escapeHtml(subParts)}</span>
      </div>
    `;
    return idx > 0 ? `<span class="trace-pipe-arrow">|</span>${chip}` : chip;
  }).join("");

  const syscallHtml = (trace.syscalls || []).map(sc =>
    `<span class="trace-syscall-chip">${escapeHtml(sc)}</span>`
  ).join("");

  body.innerHTML = `
    <p class="trace-intro-text">${escapeHtml(trace.summary || "")} (${elapsed}ms)</p>
    <div class="trace-stages-row">${stageHtml}</div>
    <div class="trace-syscall-row">${syscallHtml}</div>
  `;
}

function describeSilentCommand(cmd) {
  const s = String(cmd || "").trim();
  const appendM = s.match(/>>\s*([a-zA-Z0-9_.\-]+)/);
  if (appendM) {
    return `✓ Appended output → ${appendM[1]} via open(O_APPEND) + dup2() — next try: cat ${appendM[1]}`;
  }
  const writeM = s.match(/(?:^|[^-])>\s*([a-zA-Z0-9_.\-]+)/);
  if (writeM) {
    return `✓ Wrote output → ${writeM[1]} via open(O_TRUNC) + dup2() — next try: cat ${writeM[1]}`;
  }
  const touchM = s.match(/^touch\s+([a-zA-Z0-9_.\-]+)/i);
  if (touchM) {
    return `✓ Created file ${touchM[1]} in demo_sandbox/ — check Sandbox Files or run ls -l`;
  }
  const mkdirM = s.match(/^mkdir\s+([a-zA-Z0-9_.\-]+)/i);
  if (mkdirM) {
    return `✓ Created folder ${mkdirM[1]}/ — next try: cd ${mkdirM[1]}`;
  }
  const rmM = s.match(/^rm\s+([a-zA-Z0-9_.\-]+)/i);
  if (rmM) {
    return `✓ Removed file ${rmM[1]} from demo_sandbox/`;
  }
  const rmdirM = s.match(/^rmdir\s+([a-zA-Z0-9_.\-]+)/i);
  if (rmdirM) {
    return `✓ Removed empty folder ${rmdirM[1]}/`;
  }
  return "✓ Done (0 stdout, exit 0)";
}

async function executeTerminalCommand(cmd) {
  const termOutput = document.getElementById("termOutput");
  const cmdInput   = document.getElementById("cmdInput");
  const runBtn     = document.getElementById("runBtn");

  state.terminalBusy = true;
  runBtn.disabled = true;
  runBtn.innerHTML = `<span>Running...</span>`;

  // Record history
  state.cmdHistory.push(cmd);
  state.cmdHistIdx = -1;
  cmdInput.value = "";

  const t0 = performance.now();

  try {
    const res = await apiFetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: cmd, cwd: state.sandboxCwd })
    });
    const rawText = await res.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(`Unexpected response (HTTP ${res.status})`);
    }
    const elapsed = Math.round(performance.now() - t0);
    setShellStatusUi("connected", "C Shell Connected");

    if (typeof data.cwd === "string") {
      state.sandboxCwd = data.cwd || ".";
      const bannerEl = document.getElementById("termCwdBanner");
      const promptEl = document.getElementById("termPromptLabel");
      const suffix = state.sandboxCwd === "." ? "" : state.sandboxCwd;
      if (bannerEl) bannerEl.textContent = `minishell · demo_sandbox/${suffix}`;
      if (promptEl) promptEl.textContent = state.sandboxCwd === "." ? "minishell>" : `minishell:${suffix}>`;
    }

    const block = document.createElement("div");
    block.className = "term-block";

    const cmdLine = document.createElement("div");
    cmdLine.className = "term-cmd-line";
    cmdLine.textContent = cmd;
    block.appendChild(cmdLine);

    if (res.status === 403) {
      const errDiv = document.createElement("div");
      errDiv.className = "term-blocked";
      const rawErr = data.error || "Command not permitted in sandbox.";
      errDiv.textContent = rawErr.startsWith("Blocked:") ? rawErr : `Blocked: ${rawErr}`;
      block.appendChild(errDiv);
    } else if (!data.success && data.error) {
      const errDiv = document.createElement("div");
      errDiv.className = "term-err";
      errDiv.textContent = data.error;
      block.appendChild(errDiv);
    } else {
      const hasOut = Boolean(data.output && data.output.trim());
      const hasErr = Boolean(data.error && data.error.trim());
      if (hasOut) {
        const outDiv = document.createElement("div");
        outDiv.className = "term-out";
        outDiv.textContent = data.output;
        block.appendChild(outDiv);
      }
      if (hasErr) {
        const errDiv = document.createElement("div");
        errDiv.className = "term-err";
        errDiv.textContent = data.error;
        block.appendChild(errDiv);
      }
      if (!hasOut && !hasErr) {
        const hintDiv = document.createElement("div");
        hintDiv.className = "term-silent-hint";
        hintDiv.textContent = describeSilentCommand(cmd);
        block.appendChild(hintDiv);
      }
    }

    const meta = document.createElement("div");
    meta.className = "term-meta";
    meta.textContent = `${elapsed}ms`;
    block.appendChild(meta);

    termOutput.appendChild(block);
    termOutput.scrollTop = termOutput.scrollHeight;

    renderLiveTrace(data, res.status, elapsed);
    loadSandboxFiles();
  } catch (err) {
    const offline = isNetworkFetchError(err);
    if (offline) setShellStatusUi("disconnected", "Server Offline");
    const block = document.createElement("div");
    block.className = "term-block";
    const errDiv = document.createElement("div");
    errDiv.className = "term-err";
    errDiv.textContent = offline
      ? `Connection error: Flask server is offline (${window.location.origin}). Start it from terminal with .\\start_lab.bat or ./start_lab.sh and keep that window open.`
      : `Connection error: ${err.message}`;
    block.appendChild(errDiv);
    termOutput.appendChild(block);
    termOutput.scrollTop = termOutput.scrollHeight;
  } finally {
    state.terminalBusy = false;
    runBtn.disabled = false;
    runBtn.innerHTML = `<span>Run</span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
    cmdInput.focus();
  }
}

/* ==========================================================================
   SECTION 2: 70 PRACTICAL LAB EXPERIMENTS STUDIO
   ========================================================================== */
function initLabStudio() {
  loadExperimentsCatalogue();

  // Module filter buttons
  const filterBtns = document.querySelectorAll(".filter-btn");
  filterBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      filterBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeModule = btn.getAttribute("data-module");
      renderCatalogue();
    });
  });

  // Search input
  const expSearchInput = document.getElementById("expSearchInput");
  if (expSearchInput) {
    expSearchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value.toLowerCase().trim();
      renderCatalogue();
    });
  }

  // Code toggle buttons (Verified Reference vs Original Manual)
  const toggleRefBtn = document.getElementById("toggleRefBtn");
  const toggleOrigBtn = document.getElementById("toggleOrigBtn");

  if (toggleRefBtn && toggleOrigBtn) {
    toggleRefBtn.addEventListener("click", () => {
      if (state.codeMode === "reference") return;
      toggleRefBtn.classList.add("active");
      toggleOrigBtn.classList.remove("active");
      state.codeMode = "reference";
      state.lastErrorLines = new Set();
      applyCodeMode();
      syncConsoleForCodeMode();
    });

    toggleOrigBtn.addEventListener("click", () => {
      if (state.codeMode === "original") return;
      const codeEditor = document.getElementById("codeEditor");
      if (state.activeExpData && codeEditor) {
        state.activeExpData.current_code = codeEditor.value;
      }
      toggleOrigBtn.classList.add("active");
      toggleRefBtn.classList.remove("active");
      state.codeMode = "original";
      state.lastErrorLines = new Set();
      applyCodeMode();
      syncConsoleForCodeMode();
    });
  }

  // Studio Action Buttons
  const runExpBtn     = document.getElementById("runExpBtn");
  const resetExpBtn   = document.getElementById("resetExpBtn");
  const saveExpBtn    = document.getElementById("saveExpBtn");
  const downloadExpBtn= document.getElementById("downloadExpBtn");
  const toggleCompBtn = document.getElementById("toggleCompBtn");
  const exportReportBtn = document.getElementById("exportReportBtn");

  if (runExpBtn) runExpBtn.addEventListener("click", runActiveExperiment);
  if (resetExpBtn) resetExpBtn.addEventListener("click", resetActiveExperiment);
  if (saveExpBtn) saveExpBtn.addEventListener("click", saveActiveExperiment);
  if (downloadExpBtn) downloadExpBtn.addEventListener("click", downloadActiveExperiment);
  if (toggleCompBtn) toggleCompBtn.addEventListener("click", toggleActiveCompletion);
  if (exportReportBtn) exportReportBtn.addEventListener("click", openReportModal);

  initCodeEditorEnhancements();
  initReportModal();

  // Press Enter in Stdin to trigger run
  const stdinInputEl = document.getElementById("stdinInput");
  if (stdinInputEl) {
    stdinInputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runActiveExperiment();
      }
    });
  }

  // Console Tabs
  const cTabBtns = document.querySelectorAll(".c-tab-btn");
  cTabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      cTabBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeConsoleTab = btn.getAttribute("data-tab");
      renderConsoleOutput();
    });
  });

  // Toggle Maximize/Restore Console Height
  const toggleConsoleBtn = document.getElementById("toggleConsoleHeightBtn");
  const studioPanel = document.querySelector(".studio-panel");
  const toggleIcon = document.getElementById("consoleToggleIcon");
  const toggleLabel = document.getElementById("consoleToggleLabel");

  if (toggleConsoleBtn && studioPanel) {
    toggleConsoleBtn.addEventListener("click", () => {
      const isExpanded = studioPanel.classList.toggle("console-expanded");
      if (isExpanded) {
        if (toggleLabel) toggleLabel.textContent = "Restore";
        if (toggleIcon) {
          toggleIcon.innerHTML = `
            <polyline points="4 14 10 14 10 20"></polyline>
            <polyline points="20 10 14 10 14 4"></polyline>
            <line x1="14" y1="10" x2="21" y2="3"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          `;
        }
      } else {
        if (toggleLabel) toggleLabel.textContent = "Expand";
        if (toggleIcon) {
          toggleIcon.innerHTML = `
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          `;
        }
      }
    });
  }

  // Copy Terminal Output
  const copyConsoleBtn = document.getElementById("copyConsoleBtn");
  const copyConsoleLabel = document.getElementById("copyConsoleLabel");
  if (copyConsoleBtn) {
    copyConsoleBtn.addEventListener("click", async () => {
      const consoleOutput = document.getElementById("consoleOutput");
      if (!consoleOutput) return;
      const text = consoleOutput.innerText;
      try {
        await navigator.clipboard.writeText(text);
        if (copyConsoleLabel) copyConsoleLabel.textContent = "Copied";
        copyConsoleBtn.classList.add("copied");
        showToast("Copied to clipboard", "info");
        setTimeout(() => {
          if (copyConsoleLabel) copyConsoleLabel.textContent = "Copy";
          copyConsoleBtn.classList.remove("copied");
        }, 1600);
      } catch (err) {
        showToast("Copy failed", "error");
      }
    });
  }
}

async function loadExperimentsCatalogue() {
  try {
    const res = await fetch("/api/experiments");
    const data = await res.json();
    state.experiments = data.experiments || [];

    const totalCount = state.experiments.length || data.total || 70;
    const cmdCount = state.experiments.filter((e) => e.module === "commands").length;
    const shCount = state.experiments.filter((e) => e.module === "scripting").length;
    const cCount = state.experiments.filter((e) => e.module === "c_prog").length;

    const countAllEl = document.getElementById("countAll");
    const countCmdEl = document.getElementById("countCommands");
    const countShEl = document.getElementById("countScripting");
    const countCEl = document.getElementById("countCProg");
    if (countAllEl) countAllEl.textContent = String(totalCount);
    if (countCmdEl) countCmdEl.textContent = String(cmdCount);
    if (countShEl) countShEl.textContent = String(shCount);
    if (countCEl) countCEl.textContent = String(cCount);

    updateProgressBar(data.completed_count || 0, totalCount);
    renderCatalogue();
    if (state.experiments.length > 0) {
      loadExperimentDetail(state.experiments[0].id);
    }
  } catch (err) {
    console.error("Failed to load experiments catalogue:", err);
  }
}

function updateProgressBar(completedCount, total) {
  const progressText = document.getElementById("progressText");
  const progressFill = document.getElementById("progressFill");
  const progressDot = document.getElementById("progressDot");
  if (!progressText || !progressFill) return;

  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  progressText.textContent = `${completedCount} / ${total} (${pct}%)`;
  progressFill.style.width = `${pct}%`;

  progressText.classList.toggle("has-progress", completedCount > 0);
  if (progressDot) {
    progressDot.style.backgroundColor = completedCount > 0 ? "var(--color-success)" : "var(--accent-teal)";
  }
}

function renderCatalogue() {
  const catalogueList = document.getElementById("catalogueList");
  const catalogueCount = document.getElementById("catalogueCount");
  if (!catalogueList) return;

  catalogueList.innerHTML = "";

  const filtered = state.experiments.filter(exp => {
    if (state.activeModule !== "all" && exp.module !== state.activeModule) {
      return false;
    }
    if (state.searchQuery) {
      const q = state.searchQuery;
      const matchId = exp.id.toLowerCase().includes(q);
      const matchTitle = exp.title.toLowerCase().includes(q);
      const matchManual = (exp.manual || "").toLowerCase().includes(q);
      return matchId || matchTitle || matchManual;
    }
    return true;
  });

  if (catalogueCount) catalogueCount.textContent = filtered.length;

  if (filtered.length === 0) {
    catalogueList.innerHTML = `<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No matching experiments</div>`;
    return;
  }

  filtered.forEach(exp => {
    const item = document.createElement("div");
    item.className = `exp-item ${exp.id === state.activeExpId ? "active" : ""}`;
    item.onclick = () => loadExperimentDetail(exp.id);

    const typeClass = exp.code_type === "c" ? "type-c" : "type-sh";
    const typeLabel = exp.code_type === "c" ? "C" : "BASH";

    item.innerHTML = `
      <div class="exp-item-top">
        <span class="exp-id-pill">${exp.id}</span>
        <span class="exp-type-pill ${typeClass}">${typeLabel}</span>
      </div>
      <div class="exp-item-title">${exp.title}</div>
      <div class="exp-item-meta">
        <span>${exp.manual} &middot; p.${exp.page}</span>
        ${exp.completed ? `<span class="status-badge-complete"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg> Done</span>` : ""}
      </div>
    `;

    catalogueList.appendChild(item);
  });
}

async function loadExperimentDetail(expId) {
  state.activeExpId = expId;
  renderCatalogue();

  try {
    const res = await fetch(`/api/experiments/${expId}`);
    const data = await res.json();
    state.activeExpData = data;

    // Title & Objective
    document.getElementById("studioExpTitle").textContent = `${data.id}: ${data.title}`;
    document.getElementById("studioRefTag").textContent = `${data.manual} · p.${data.page}`;
    document.getElementById("studioObjective").textContent = data.objective || "";

    // Stdin Input
    const stdinInput = document.getElementById("stdinInput");
    if (stdinInput) {
      if (data.default_input) {
        const cleanVal = data.default_input.trim().replace(/[\r\n]+/g, " ");
        stdinInput.value = cleanVal;
        stdinInput.placeholder = `e.g. ${cleanVal}`;
      } else {
        stdinInput.value = "";
        stdinInput.placeholder = "Optional input...";
      }
    }

    // IDE File Tab
    updateEditorFileMeta(0, data.current_code || data.reference_code || "");

    // Code
    state.lastErrorLines = new Set();
    applyCodeMode();

    // Toggle complete button status
    updateCompleteButton(data.completed);

    // Reset per-mode console results
    state.executionResultsByMode = { reference: null, original: null };
    state.lastExecutionResult = null;
    syncConsoleForCodeMode();
  } catch (err) {
    console.error("Failed to load experiment detail:", err);
  }
}

function initCodeEditorEnhancements() {
  const codeEditor = document.getElementById("codeEditor");
  const gutter = document.getElementById("editorGutter");
  if (!codeEditor || !gutter) return;

  codeEditor.addEventListener("input", () => {
    state.lastErrorLines.clear();
    updateEditorGutter();
  });

  codeEditor.addEventListener("scroll", () => {
    gutter.scrollTop = codeEditor.scrollTop;
  });

  codeEditor.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !codeEditor.hasAttribute("readonly")) {
      e.preventDefault();
      const start = codeEditor.selectionStart;
      const end = codeEditor.selectionEnd;
      codeEditor.value = codeEditor.value.substring(0, start) + "    " + codeEditor.value.substring(end);
      codeEditor.selectionStart = codeEditor.selectionEnd = start + 4;
      updateEditorGutter();
    }
  });
}

function isEditorShowingC(codeText = "") {
  if (!state.activeExpData) return false;
  if (state.codeMode === "original") {
    return /^\s*#include\b/m.test(codeText);
  }
  return state.activeExpData.code_type === "c";
}

function updateEditorFileMeta(linesCount, codeText = "") {
  const editorFileName = document.getElementById("editorFileName");
  const editorFileBadge = document.getElementById("editorFileBadge");
  const metaInfo = document.getElementById("editorMetaInfo");
  const isC = isEditorShowingC(codeText);
  if (editorFileName && editorFileBadge) {
    editorFileName.textContent = isC ? "prog.c" : "script.sh";
    editorFileBadge.textContent = isC ? "C" : "SH";
    editorFileBadge.className = `file-icon-badge ${isC ? "badge-c" : "badge-sh"}`;
  }
  if (metaInfo && state.activeExpData) {
    const hasPthread = /<\s*pthread\.h\s*>/.test(codeText);
    const linePart = linesCount > 0 ? `<span>${linesCount} lines</span> &middot; ` : "";
    metaInfo.innerHTML = isC
      ? `${linePart}<span>C99${hasPthread ? " (-pthread)" : ""}</span>`
      : `${linePart}<span>GNU Bash</span>`;
  }
}

function updateEditorGutter() {
  const codeEditor = document.getElementById("codeEditor");
  const gutter = document.getElementById("editorGutter");
  if (!codeEditor || !gutter) return;

  const linesCount = Math.max(1, codeEditor.value.split("\n").length);
  const parts = [];
  for (let i = 1; i <= linesCount; i++) {
    if (state.lastErrorLines.has(i)) {
      parts.push(`<span class="gutter-err">${i}</span>`);
    } else {
      parts.push(String(i));
    }
  }
  gutter.innerHTML = parts.join("\n");
  gutter.scrollTop = codeEditor.scrollTop;
  updateEditorFileMeta(linesCount, codeEditor.value);
}

function applyCodeMode() {
  const codeEditor = document.getElementById("codeEditor");
  const codeBadge  = document.getElementById("codeBadge");
  const saveBtn    = document.getElementById("saveExpBtn");
  if (!codeEditor || !state.activeExpData) return;

  if (state.codeMode === "reference") {
    codeEditor.value = state.activeExpData.current_code || state.activeExpData.reference_code;
    codeEditor.removeAttribute("readonly");
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.title = "Save edits to workspace";
    }
    if (codeBadge) {
      codeBadge.className = "code-status-pill code-status-verified";
      codeBadge.innerHTML = "Verified Reference Code &mdash; Not Original Manual Code";
    }
  } else {
    codeEditor.value = state.activeExpData.original_code || "/* No original code listed in manual text */";
    codeEditor.setAttribute("readonly", "true");
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.title = "Original Manual Code is read-only";
    }
    if (codeBadge) {
      codeBadge.className = "code-status-pill code-status-manual";
      codeBadge.innerHTML = "Original Manual Code &middot; Read-Only";
    }
  }
  updateEditorGutter();
}

function updateCompleteButton(isCompleted) {
  const btn = document.getElementById("toggleCompBtn");
  if (!btn) return;
  if (isCompleted) {
    btn.className = "btn-action btn-action-complete completed";
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Completed</span>`;
  } else {
    btn.className = "btn-action btn-action-complete";
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle></svg><span>Complete</span>`;
  }
}

async function runActiveExperiment() {
  if (!state.activeExpData) return;

  const runBtn = document.getElementById("runExpBtn");
  const codeEditor = document.getElementById("codeEditor");
  const stdinInput = document.getElementById("stdinInput");
  const consoleOutput = document.getElementById("consoleOutput");
  const consoleMeta = document.getElementById("consoleMeta");

  const code = codeEditor.value;
  const stdin = stdinInput ? stdinInput.value : "";
  const isOriginalMode = state.codeMode === "original";

  runBtn.disabled = true;
  runBtn.innerHTML = `<span>Running...</span>`;
  if (consoleMeta) consoleMeta.textContent = "Running in Ubuntu...";
  consoleOutput.innerHTML = `<div class="empty-notice">Running in Ubuntu...</div>`;

  try {
    const res = await apiFetch(`/api/experiments/${state.activeExpId}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, stdin: stdin, save: !isOriginalMode })
    });
    const rawText = await res.text();
    let result;
    try {
      result = JSON.parse(rawText);
    } catch {
      throw new Error(`Server returned HTTP ${res.status}`);
    }
    if (!res.ok) {
      throw new Error(result.error || result.stderr || `Server returned HTTP ${res.status}`);
    }
    setShellStatusUi("connected", "C Shell Connected");
    const modeKey = isOriginalMode ? "original" : "reference";
    state.executionResultsByMode[modeKey] = result;
    state.lastExecutionResult = result;
    if (!isOriginalMode && result.compiled && result.exit_code === 0 && result.stdout) {
      state.runOutputs[state.activeExpId] = result.stdout;
    }

    // Parse compiler/bash error line numbers to highlight inside the editor gutter
    const errLines = new Set();
    const errText = `${result.compile_error || ""}\n${result.stderr || ""}`;
    const lineRegex = /(?:prog\.c|script\.sh):(\d+):/g;
    let m;
    while ((m = lineRegex.exec(errText)) !== null) {
      const ln = parseInt(m[1], 10);
      if (ln > 0) errLines.add(ln);
    }
    state.lastErrorLines = errLines;
    updateEditorGutter();

    syncConsoleForCodeMode();

    if (!isOriginalMode && state.activeExpData) {
      state.activeExpData.current_code = code;
    }

    // Auto-mark experiment completed only when Verified Reference Code runs cleanly
    if (!isOriginalMode && result.compiled && result.exit_code === 0 && state.activeExpData && !state.activeExpData.completed) {
      try {
        const toggleRes = await apiFetch(`/api/experiments/${state.activeExpId}/toggle`, { method: "POST" });
        const toggleData = await toggleRes.json();
        if (toggleData.success) {
          state.activeExpData.completed = toggleData.completed;
          updateCompleteButton(toggleData.completed);
          const item = state.experiments.find(e => e.id === state.activeExpId);
          if (item) item.completed = toggleData.completed;
          updateProgressBar(toggleData.completed_count, state.experiments.length);
          renderCatalogue();
          showToast(`${state.activeExpId} completed (${toggleData.completed_count}/${state.experiments.length})`, "success");
        }
      } catch (err) {
        console.warn("Auto-mark complete note:", err);
      }
    }
  } catch (err) {
    const offline = isNetworkFetchError(err);
    if (offline) {
      setShellStatusUi("disconnected", "Server Offline");
    }
    if (consoleMeta) {
      consoleMeta.innerHTML = `<span style="color:var(--color-error);font-weight:700;">${offline ? "Server Offline" : "Error"}</span>`;
    }
    const detail = offline
      ? `Execution failed: Flask server is offline or unreachable (${err.message}).\n\nStart the server from terminal and keep that window open:\n  Windows : .\\start_lab.bat\n  WSL/Bash: .venv/bin/python web/app.py`
      : `Execution failed: ${err.message}`;
    consoleOutput.innerHTML = `
      <div class="console-error-card">
        <div class="error-badge">${offline ? "Server Offline" : "Execution Failed"}</div>
        <pre class="error-text">${escapeHtml(detail)}</pre>
      </div>
    `;
  } finally {
    runBtn.disabled = false;
    runBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg><span>Run</span><span class="btn-shortcut-hint">Ctrl+Enter</span>`;
  }
}

function resetActiveExperiment() {
  if (!state.activeExpData) return;
  showConfirmModal(
    `Reset ${state.activeExpId}?`,
    `Revert ${state.activeExpId} back to clean Verified Reference Code? Unsaved edits will be lost.`,
    async () => {
      try {
        const res = await apiFetch(`/api/experiments/${state.activeExpId}/reset`, { method: "POST" });
        const data = await res.json();
        if (data.success) {
          state.activeExpData.current_code = data.current_code;
          state.executionResultsByMode.reference = null;
          state.lastErrorLines = new Set();
          applyCodeMode();
          syncConsoleForCodeMode();
          showToast(`${state.activeExpId} reset to reference code`, "success");
        }
      } catch (err) {
        showToast(`Reset failed: ${err.message}`, "error");
      }
    }
  );
}

async function saveActiveExperiment() {
  if (!state.activeExpData) return;
  if (state.codeMode === "original") {
    showToast("Original Manual code is read-only. Switch to Reference Code to save.", "error");
    return;
  }
  const code = document.getElementById("codeEditor").value;

  try {
    const res = await apiFetch(`/api/experiments/${state.activeExpId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code })
    });
    const data = await res.json();
    if (data.success) {
      state.activeExpData.current_code = code;
      showToast(`Saved ${state.activeExpId}`, "success");
    } else {
      showToast("Failed to save code", "error");
    }
  } catch (err) {
    showToast(`Save failed: ${err.message}`, "error");
  }
}

function downloadActiveExperiment() {
  if (!state.activeExpData) return;
  window.location.href = `/api/experiments/${state.activeExpId}/download`;
}

async function toggleActiveCompletion() {
  if (!state.activeExpData) return;

  try {
    const res = await apiFetch(`/api/experiments/${state.activeExpId}/toggle`, { method: "POST" });
    const data = await res.json();
    if (data.success) {
      state.activeExpData.completed = data.completed;
      updateCompleteButton(data.completed);
      const item = state.experiments.find(e => e.id === state.activeExpId);
      if (item) item.completed = data.completed;
      updateProgressBar(data.completed_count, state.experiments.length);
      renderCatalogue();
      showToast(
        data.completed ? `${state.activeExpId} marked complete` : `${state.activeExpId} unmarked`,
        data.completed ? "success" : "info"
      );
    }
  } catch (err) {
    showToast(`Toggle failed: ${err.message}`, "error");
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function syncConsoleForCodeMode() {
  const modeKey = state.codeMode === "original" ? "original" : "reference";
  const result = state.executionResultsByMode[modeKey] || null;
  state.lastExecutionResult = result;
  const consoleMeta = document.getElementById("consoleMeta");
  if (consoleMeta) {
    if (result) {
      const statusColor = result.exit_code === 0 ? "var(--color-success)" : "var(--color-error)";
      consoleMeta.innerHTML = `<span style="color:${statusColor};font-weight:700;">Exit ${result.exit_code}</span> &middot; <span>${result.elapsed_ms}ms</span>${result.compiled ? "" : " &middot; <span style=\"color:var(--color-error);font-weight:600;\">Compile Error</span>"}`;
    } else {
      consoleMeta.textContent = modeKey === "original" ? "Original Manual" : "Ready";
    }
  }
  renderConsoleOutput();
}

function renderConsoleOutput() {
  const consoleOutput = document.getElementById("consoleOutput");
  if (!consoleOutput) return;

  const res = state.lastExecutionResult;

  if (state.activeConsoleTab === "stdout") {
    if (!res) {
      if (state.codeMode === "original") {
        consoleOutput.innerHTML = `<div class="console-empty-minimal"><span class="empty-dot"></span><div class="empty-minimal-title">Original Manual View</div><div class="empty-minimal-sub">Switch to <strong>Reference Code</strong> for verified output, or press <strong>Run</strong> to test runnable listings</div></div>`;
      } else {
        consoleOutput.innerHTML = `<div class="console-empty-minimal"><span class="empty-dot"></span><div class="empty-minimal-title">Ready to run in Ubuntu</div><div class="empty-minimal-sub">Press <strong>Run</strong> or <kbd class="kbd-pill">Ctrl+Enter</kbd></div></div>`;
      }
      return;
    }
    if (!res.compiled) {
      consoleOutput.innerHTML = `
        <div class="console-error-card">
          <div class="error-badge">Compilation Error</div>
          <pre class="error-text">${escapeHtml(res.compile_error || res.stderr || "Compilation failed.")}</pre>
        </div>
      `;
    } else {
      let outputHtml = "";
      if (res.stdout) {
        outputHtml += escapeHtml(res.stdout);
      } else {
        outputHtml += `<div class="empty-notice">(Exited with status ${res.exit_code}, no stdout)</div>`;
      }
      if (res.stderr) {
        outputHtml += `\n\n<span style="color: var(--color-error); font-weight: 700;">[stderr]</span>\n${escapeHtml(res.stderr)}`;
      }
      consoleOutput.innerHTML = outputHtml;
    }
  } else if (state.activeConsoleTab === "compile") {
    if (!res) {
      const isC = state.activeExpData?.compile_cmd;
      consoleOutput.innerHTML = `
        <div class="console-compile-card">
          <div class="compile-badge">${isC ? "GCC Build Command" : "GNU Bash"}</div>
          <div class="compile-desc">
            ${isC ? `<code class="cmd-code">${escapeHtml(state.activeExpData.compile_cmd)}</code>` : "Executed directly by Bash (no compilation required)."}
          </div>
        </div>
      `;
      return;
    }
    if (res.compile_error) {
      consoleOutput.innerHTML = `
        <div class="console-error-card">
          <div class="error-badge">Compilation Failed</div>
          <pre class="error-text">${escapeHtml(res.compile_error)}</pre>
        </div>
      `;
    } else {
      const cmd = state.activeExpData?.compile_cmd;
      consoleOutput.innerHTML = `
        <div class="console-compile-card">
          <div class="compile-badge badge-success">Compiled Cleanly</div>
          <div class="compile-desc">
            ${cmd ? `<code class="cmd-code">${escapeHtml(cmd)}</code>` : "Bash script validated cleanly."}
          </div>
        </div>
      `;
    }
  } else if (state.activeConsoleTab === "visual") {
    renderVisualTab(consoleOutput, state.activeExpData, res);
  } else if (state.activeConsoleTab === "viva") {
    renderVivaTab(consoleOutput, state.activeExpData);
  } else if (state.activeConsoleTab === "expected") {
    const manual = state.activeExpData?.manual || "Manual";
    const page = state.activeExpData?.page || "—";
    const expectedRaw = state.activeExpData?.expected_output || "Refer to lab manual.";
    let matchBannerHtml = "";

    if (res && res.compiled && res.exit_code === 0 && res.stdout) {
      const outDigits = (res.stdout || "").replace(/\s+/g, " ");
      const keyLines = expectedRaw
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);
      const matched = keyLines.filter(line => {
        const nums = line.match(/-?\d+(?:\.\d+)?/g);
        if (outDigits.includes(line)) return true;
        return nums ? nums.every(n => outDigits.includes(n)) : false;
      }).length;

      if (keyLines.length > 0 && matched === keyLines.length) {
        matchBannerHtml = `<div class="match-banner match-ok"><span>Output Verification: Matches Manual Key Values (${matched}/${keyLines.length} checks)</span><span>Exit 0</span></div>`;
      } else {
        matchBannerHtml = `<div class="match-banner match-diff"><span>Live output reflects custom/dynamic run (${matched}/${Math.max(1, keyLines.length)} manual default lines matched)</span><span>Dynamic Mode</span></div>`;
      }
    }

    consoleOutput.innerHTML = `
      <div class="console-expected-card">
        ${matchBannerHtml}
        <div class="expected-badge">${escapeHtml(manual)} &middot; p.${escapeHtml(page)}</div>
        <pre class="expected-text">${escapeHtml(expectedRaw)}</pre>
      </div>
    `;
  }
}

function renderVivaTab(container, exp) {
  const qaList = exp?.viva_qa || [];
  if (qaList.length === 0) {
    container.innerHTML = `<div class="empty-notice">No viva questions loaded for this experiment.</div>`;
    return;
  }
  container.innerHTML = `
    <div class="viva-list">
      ${qaList.map((item, idx) => `
        <div class="viva-card">
          <div class="viva-q">Q${idx + 1}. ${escapeHtml(item.q)}</div>
          <div class="viva-a">${escapeHtml(item.a)}</div>
        </div>
      `).join("")}
    </div>
  `;
}

function renderVisualTab(container, exp, res) {
  if (!res || !res.compiled || !res.stdout) {
    container.innerHTML = `
      <div class="console-empty-minimal">
        <span class="empty-dot"></span>
        <div class="empty-minimal-title">Run experiment to generate live visualization</div>
        <div class="empty-minimal-sub">Supports CPU Scheduling Gantt Charts, Memory Partition Bars &amp; Page Replacement Grids</div>
      </div>
    `;
    return;
  }

  const id = exp?.id || "";
  const stdout = res.stdout;

  // 1. CPU Scheduling Gantt Chart (PROG-01..05)
  if (["PROG-01", "PROG-02", "PROG-03", "PROG-04", "PROG-05"].includes(id)) {
    const rows = [];
    stdout.split("\n").forEach(line => {
      const m5 = line.match(/^\d+\s+P\[(\d+)\]\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/);
      const m4p = line.match(/^P\[(\d+)\]\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/);
      const m4 = line.match(/^P\[(\d+)\]\s+(\d+)\s+(\d+)\s+(\d+)/);
      if (m5) {
        rows.push({ label: `P[${m5[1]}]`, bt: +m5[3], wt: +m5[4], tat: +m5[5] });
      } else if (m4p) {
        rows.push({ label: `P[${m4p[1]}]`, bt: +m4p[3], wt: +m4p[4], tat: +m4p[5] });
      } else if (m4) {
        rows.push({ label: `P[${m4[1]}]`, bt: +m4[2], wt: +m4[3], tat: +m4[4] });
      }
    });

    if (rows.length > 0) {
      let segments = [];
      const colors = ["#0F766E", "#2563EB", "#7C3AED", "#15803D", "#D97706", "#BE123C"];
      if (id === "PROG-04") {
        const stdinEl = document.getElementById("stdinInput");
        const nums = (stdinEl?.value || exp.default_input || "").trim().split(/\s+/).map(Number).filter(n => !isNaN(n));
        const quantum = nums.length >= 2 ? nums[nums.length - 1] : 4;
        const rem = rows.map(r => r.bt);
        let t = 0;
        let guard = 0;
        while (rem.some(v => v > 0) && guard++ < 200) {
          for (let i = 0; i < rows.length; i++) {
            if (rem[i] > 0) {
              const slice = Math.min(quantum, rem[i]);
              segments.push({ label: rows[i].label, start: t, end: t + slice, idx: i });
              t += slice;
              rem[i] -= slice;
            }
          }
        }
      } else {
        segments = rows
          .map((r, i) => ({ label: r.label, start: r.wt, end: r.tat, idx: i }))
          .sort((a, b) => a.start - b.start);
      }

      const totalTime = segments.reduce((mx, s) => Math.max(mx, s.end), 1);
      const avgWtMatch = stdout.match(/Average Waiting Time\s*:\s*([0-9.]+)/i);
      const avgTatMatch = stdout.match(/Average Turnaround Time\s*:\s*([0-9.]+)/i);

      container.innerHTML = `
        <div class="viz-panel">
          <div class="viz-header-row">
            <span class="viz-badge">Live CPU Scheduling Gantt Chart</span>
            <div class="viz-stat-row">
              ${avgWtMatch ? `<span class="viz-stat-chip">Avg WT: ${avgWtMatch[1]} ms</span>` : ""}
              ${avgTatMatch ? `<span class="viz-stat-chip">Avg TAT: ${avgTatMatch[1]} ms</span>` : ""}
              <span class="viz-stat-chip">Total Span: ${totalTime} ms</span>
            </div>
          </div>
          <div class="gantt-wrap">
            <div class="gantt-track">
              ${segments.map(s => {
                const pct = Math.max(6, ((s.end - s.start) / totalTime) * 100);
                const col = colors[s.idx % colors.length];
                return `<div class="gantt-seg" style="flex:${pct} 0 auto;background:${col};" title="${s.label}: ${s.start}..${s.end}ms"><span class="gantt-seg-label">${escapeHtml(s.label)}</span><span class="gantt-seg-span">${s.start}→${s.end}</span></div>`;
              }).join("")}
            </div>
          </div>
        </div>
      `;
      return;
    }
  }

  // 2. Page Replacement Matrix (PROG-13..15) & Ratio Visual (PROG-16)
  if (["PROG-13", "PROG-14", "PROG-15", "PROG-16"].includes(id)) {
    const steps = [];
    stdout.split("\n").forEach(line => {
      const m = line.match(/^(\d+)\s+([0-9\s\-]+?)\s+(Page Fault.*|Fault|Hit.*)$/);
      if (m) {
        steps.push({
          page: m[1],
          frames: m[2].trim().split(/\s+/),
          isHit: m[3].toLowerCase().includes("hit"),
        });
      }
    });

    const faultMatch = stdout.match(/Total Page Faults.*?:\s*(\d+)/i);
    const hitMatch = stdout.match(/Total Page Hits.*?:\s*(\d+)/i);

    if (steps.length > 0) {
      const fCount = steps[0].frames.length;
      container.innerHTML = `
        <div class="viz-panel">
          <div class="viz-header-row">
            <span class="viz-badge">Page Frame Trace Matrix (${steps.length} refs)</span>
            <div class="viz-stat-row">
              ${faultMatch ? `<span class="viz-stat-chip" style="color:var(--color-error);">Faults: ${faultMatch[1]}</span>` : ""}
              ${hitMatch ? `<span class="viz-stat-chip" style="color:var(--color-success);">Hits: ${hitMatch[1]}</span>` : ""}
            </div>
          </div>
          <div class="page-matrix-wrap">
            <table class="page-matrix-table">
              <thead>
                <tr><th>Ref</th>${steps.map(s => `<th>${escapeHtml(s.page)}</th>`).join("")}</tr>
              </thead>
              <tbody>
                ${Array.from({ length: fCount }, (_, r) => `
                  <tr>
                    <th>F${r + 1}</th>
                    ${steps.map(s => `<td>${escapeHtml(s.frames[r] ?? "-")}</td>`).join("")}
                  </tr>
                `).join("")}
                <tr>
                  <th>State</th>
                  ${steps.map(s => `<td class="${s.isHit ? "cell-hit" : "cell-fault"}">${s.isHit ? "H" : "F"}</td>`).join("")}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    if (faultMatch && hitMatch) {
      const faults = +faultMatch[1];
      const hits = +hitMatch[1];
      const tot = Math.max(1, faults + hits);
      const hitPct = Math.round((hits / tot) * 100);
      container.innerHTML = `
        <div class="viz-panel">
          <div class="viz-header-row">
            <span class="viz-badge">Page Replacement Hit / Fault Ratio</span>
            <div class="viz-stat-row">
              <span class="viz-stat-chip" style="color:var(--color-success);">Hits: ${hits} (${hitPct}%)</span>
              <span class="viz-stat-chip" style="color:var(--color-error);">Faults: ${faults} (${100 - hitPct}%)</span>
            </div>
          </div>
          <div class="gantt-wrap">
            <div class="gantt-track" style="height:40px;">
              <div class="gantt-seg" style="flex:${Math.max(1, hits)} 0 auto;background:var(--color-success);"><span class="gantt-seg-label">Hits ${hitPct}%</span></div>
              <div class="gantt-seg" style="flex:${Math.max(1, faults)} 0 auto;background:var(--color-error);"><span class="gantt-seg-label">Faults ${100 - hitPct}%</span></div>
            </div>
          </div>
        </div>
      `;
      return;
    }
  }

  // 3. Memory Fit Partition Map (PROG-09..11)
  if (["PROG-09", "PROG-10", "PROG-11"].includes(id)) {
    const allocs = [];
    stdout.split("\n").forEach(line => {
      const mAlloc = line.match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/);
      const mFail = line.match(/^(\d+)\s+(\d+)\s+Not Allocated/);
      if (mAlloc) {
        allocs.push({ file: mAlloc[1], fsize: +mAlloc[2], block: mAlloc[3], bsize: +mAlloc[4], frag: +mAlloc[5] });
      } else if (mFail) {
        allocs.push({ file: mFail[1], fsize: +mFail[2], block: null, bsize: 0, frag: 0 });
      }
    });
    if (allocs.length > 0) {
      container.innerHTML = `
        <div class="viz-panel">
          <div class="viz-header-row">
            <span class="viz-badge">Contiguous Block Allocation Map</span>
          </div>
          <div class="mem-cards">
            ${allocs.map(a => {
              const pct = a.block && a.bsize > 0 ? Math.round((a.fsize / a.bsize) * 100) : 0;
              return `
                <div class="mem-card">
                  <div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px;">
                    <span>File ${escapeHtml(a.file)} (${a.fsize}u)</span>
                    <span style="color:${a.block ? "var(--color-success)" : "var(--color-error)"};">
                      ${a.block ? `Block ${escapeHtml(a.block)}` : "Unallocated"}
                    </span>
                  </div>
                  <div class="mem-bar-bg"><div class="mem-bar-fill" style="width:${pct}%"></div></div>
                  <div style="font-size:12.5px;color:var(--text-secondary);">
                    ${a.block ? `Used ${a.fsize}/${a.bsize} (${pct}%) &middot; Frag: ${a.frag}` : "No contiguous block fit"}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
      return;
    }
  }

  // 4. Generic Live Execution Telemetry Fallback
  const outLines = stdout.trim().split("\n").filter(Boolean);
  container.innerHTML = `
    <div class="viz-panel">
      <div class="viz-header-row">
        <span class="viz-badge">Live Execution Telemetry (${escapeHtml(exp.id)})</span>
        <div class="viz-stat-row">
          <span class="viz-stat-chip">Exit Code: ${res.exit_code}</span>
          <span class="viz-stat-chip">Time: ${res.elapsed_ms} ms</span>
          <span class="viz-stat-chip">Lines: ${outLines.length}</span>
        </div>
      </div>
      <div class="mem-cards">
        ${outLines.slice(0, 6).map((ln, idx) => `
          <div class="mem-card">
            <div style="font-size:11.5px;font-weight:700;color:var(--accent-blue);">LINE ${idx + 1}</div>
            <div style="font-family:var(--font-mono);font-size:13px;color:var(--text-primary);word-break:break-word;">${escapeHtml(ln)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function resetTerminalUiToDefault() {
  state.sandboxCwd = ".";
  state.cmdHistory = [];
  state.cmdHistIdx = -1;

  const cmdInput = document.getElementById("cmdInput");
  if (cmdInput) cmdInput.value = "";

  const promptEl = document.getElementById("termPromptLabel");
  if (promptEl) promptEl.textContent = "minishell>";

  const termOutput = document.getElementById("termOutput");
  if (termOutput) {
    termOutput.innerHTML = `
      <div class="term-welcome-banner">
        <div class="banner-heading" id="termCwdBanner">minishell &middot; demo_sandbox/</div>
        <div class="banner-sub">
          C99 POSIX Shell via <code>fork()</code> &rarr; <code>execvp()</code> &rarr; <code>waitpid()</code>.
          Supports quotes <code>"..."</code>, pipes <code>|</code>, redirection <code>&gt; &lt;</code>, and
          bounded <code>cd</code>.
        </div>
      </div>
    `;
  }
}

function setSandboxInspectorTab(tab) {
  const isGuide = tab === "guide";
  document.getElementById("sbTabFilesBtn")?.classList.toggle("active", !isGuide);
  document.getElementById("sbTabFilesBtn")?.setAttribute("aria-selected", String(!isGuide));
  document.getElementById("sbTabGuideBtn")?.classList.toggle("active", isGuide);
  document.getElementById("sbTabGuideBtn")?.setAttribute("aria-selected", String(isGuide));

  const filesPane = document.getElementById("sbFilesPane");
  const guidePane = document.getElementById("sbGuidePane");
  const refreshBtn = document.getElementById("sbRefreshBtn");
  if (filesPane) filesPane.hidden = isGuide;
  if (guidePane) guidePane.hidden = !isGuide;
  if (refreshBtn) refreshBtn.hidden = isGuide;
}

function initSandboxInspector() {
  document.getElementById("sbTabFilesBtn")?.addEventListener("click", () => {
    setSandboxInspectorTab("files");
    loadSandboxFiles();
  });
  document.getElementById("sbTabGuideBtn")?.addEventListener("click", () => {
    setSandboxInspectorTab("guide");
  });
  document.getElementById("sbRefreshBtn")?.addEventListener("click", loadSandboxFiles);

  document.querySelectorAll(".sb-guide-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const cmd = chip.getAttribute("data-insert");
      const cmdInput = document.getElementById("cmdInput");
      if (cmd && cmdInput) {
        cmdInput.value = cmd;
        cmdInput.focus();
        cmdInput.setSelectionRange(cmd.length, cmd.length);
      }
    });
  });
}

async function loadSandboxPreview(filename) {
  const box = document.getElementById("sbPreviewBox");
  const nameEl = document.getElementById("sbPreviewName");
  const metaEl = document.getElementById("sbPreviewMeta");
  const preEl = document.getElementById("sbPreviewContent");
  if (!box || !preEl) return;

  if (!filename) {
    box.hidden = true;
    return;
  }

  try {
    const url = `/api/sandbox/file?cwd=${encodeURIComponent(state.sandboxCwd || ".")}&name=${encodeURIComponent(filename)}`;
    const res = await fetch(url);
    if (!res.ok) {
      box.hidden = true;
      return;
    }
    const data = await res.json();
    if (!data.success) {
      box.hidden = true;
      return;
    }
    state.sandboxPreviewFile = data.name;
    if (nameEl) nameEl.textContent = `Preview: ${data.name}`;
    if (metaEl) metaEl.textContent = `${data.lines} ${data.lines === 1 ? "line" : "lines"} · ${data.size}B`;
    preEl.textContent = data.content || "(empty file)";
    box.hidden = false;
  } catch {
    box.hidden = true;
  }
}

async function loadSandboxFiles() {
  const listEl = document.getElementById("sandboxFilesList");
  const cwdEl = document.getElementById("sbCwdLabel");
  if (!listEl) return;

  try {
    const res = await fetch(`/api/sandbox?cwd=${encodeURIComponent(state.sandboxCwd || ".")}`);
    if (!res.ok) return;
    const data = await res.json();
    if (cwdEl) {
      cwdEl.textContent = data.cwd === "." ? "demo_sandbox/" : `demo_sandbox/${data.cwd}/`;
    }

    listEl.innerHTML = "";
    if (data.cwd && data.cwd !== ".") {
      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "sb-file-item is-dir";
      upBtn.textContent = "↑ .. (parent)";
      upBtn.addEventListener("click", () => {
        if (!state.terminalBusy) executeTerminalCommand("cd ..");
      });
      listEl.appendChild(upBtn);
    }

    const entries = data.entries || [];
    const fileEntries = entries.filter(e => !e.is_dir);
    if (entries.length === 0) {
      const empty = document.createElement("span");
      empty.className = "sb-empty";
      empty.textContent = "Empty folder — try touch test.txt or mkdir sub";
      listEl.appendChild(empty);
      loadSandboxPreview("");
      return;
    }

    // Keep current preview file if it still exists here; otherwise default to README.md or first file
    let previewTarget = fileEntries.some(e => e.name === state.sandboxPreviewFile)
      ? state.sandboxPreviewFile
      : (fileEntries.find(e => e.name === "README.md")?.name || fileEntries[0]?.name || "");
    state.sandboxPreviewFile = previewTarget;

    entries.forEach((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isSelected = !entry.is_dir && entry.name === previewTarget;
      btn.className = `sb-file-item ${entry.is_dir ? "is-dir" : ""} ${isSelected ? "is-selected" : ""}`;
      btn.title = entry.is_dir ? `Open folder ${entry.name}` : `Preview & run cat ${entry.name}`;

      const nameSpan = document.createElement("span");
      nameSpan.textContent = entry.is_dir ? `📁 ${entry.name}/` : `📄 ${entry.name}`;
      btn.appendChild(nameSpan);

      if (!entry.is_dir) {
        const sizeSpan = document.createElement("span");
        sizeSpan.className = "sb-file-size";
        sizeSpan.textContent = typeof entry.lines === "number"
          ? `${entry.lines}L`
          : (entry.size >= 1024 ? `${(entry.size / 1024).toFixed(1)}K` : `${entry.size}B`);
        btn.appendChild(sizeSpan);
      }

      btn.addEventListener("click", () => {
        if (state.terminalBusy) return;
        if (!entry.is_dir) {
          state.sandboxPreviewFile = entry.name;
          loadSandboxPreview(entry.name);
        }
        const cmd = entry.is_dir ? `cd ${entry.name}` : `cat ${entry.name}`;
        executeTerminalCommand(cmd);
      });
      listEl.appendChild(btn);
    });

    loadSandboxPreview(previewTarget);
  } catch { /* ignore if offline */ }
}

function resetLiveTraceToDefault() {
  const badge = document.getElementById("traceModeBadge");
  const body = document.getElementById("traceBody");
  if (badge) {
    badge.className = "trace-mode-badge trace-idle";
    badge.textContent = "Ready";
  }
  if (body) {
    body.innerHTML = `
      <p class="trace-intro-text">
        Run any command on the left to inspect its real C99/POSIX execution path inside
        <code>./minishell</code>.
      </p>
      <div class="trace-default-flow">
        <div class="arch-step step-shell">
          <div class="step-title">
            <span>parse_pipeline()</span>
            <span class="step-tag tag-purple">C99</span>
          </div>
          <div class="step-sub">Tokenizes quotes, <code>|</code> pipes, and <code>&lt; &gt; &gt;&gt;</code>
            redirections.</div>
        </div>
        <div class="flow-connector">&darr; fork()</div>
        <div class="branches-row">
          <div class="branch-box branch-child">
            <span class="branch-badge">Child (pid = 0)</span>
            <div class="branch-cmd">pipe/dup2 &rarr; execvp()</div>
            <div class="branch-desc">Built-ins stay in parent; external binaries run in child.</div>
          </div>
          <div class="branch-box branch-parent">
            <span class="branch-badge">Parent (pid &gt; 0)</span>
            <div class="branch-cmd">waitpid(pids[i], NULL, 0)</div>
            <div class="branch-desc">Waits foreground stages &amp; reaps background jobs.</div>
          </div>
        </div>
      </div>
    `;
  }
}

function initFactoryResetModal() {
  const openBtn = document.getElementById("globalResetBtn");
  const modal = document.getElementById("factoryResetModal");
  const cancelBtn = document.getElementById("factoryResetCancelBtn");
  const progressBtn = document.getElementById("resetProgressOnlyBtn");
  const everythingBtn = document.getElementById("resetEverythingBtn");
  if (!openBtn || !modal) return;

  const closeModal = () => modal.classList.remove("active");
  openBtn.addEventListener("click", () => modal.classList.add("active"));
  if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) {
      closeModal();
    }
  });

  if (progressBtn) {
    progressBtn.addEventListener("click", async () => {
      progressBtn.disabled = true;
      await executeProgressOnlyReset();
      progressBtn.disabled = false;
      closeModal();
    });
  }

  if (everythingBtn) {
    everythingBtn.addEventListener("click", async () => {
      everythingBtn.disabled = true;
      await executeFullFactoryReset();
      everythingBtn.disabled = false;
      closeModal();
    });
  }
}

async function executeProgressOnlyReset() {
  try {
    const res = await apiFetch("/api/experiments/reset-progress", { method: "POST" });
    const data = await res.json();
    if (data.success) {
      state.experiments.forEach(e => { e.completed = false; });
      if (state.activeExpData) {
        state.activeExpData.completed = false;
        updateCompleteButton(false);
      }
      updateProgressBar(0, state.experiments.length || 70);
      renderCatalogue();
      showToast("Lab progress reset to 0", "info");
    } else {
      showToast("Failed to reset progress", "error");
    }
  } catch (err) {
    showToast(`Failed to reset progress: ${err.message}`, "error");
  }
}

async function executeFullFactoryReset() {
  try {
    const res = await apiFetch("/api/reset-all", { method: "POST" });
    const data = await res.json();
    if (!data.success) {
      showToast("Full reset failed", "error");
      return;
    }

    try {
      localStorage.removeItem(REPORT_PROFILE_KEY);
    } catch { /* ignore storage restrictions */ }

    ["repStudentName", "repStudentId", "repStudentBatch", "repTeacherName"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });

    state.runOutputs = {};
    state.executionResultsByMode = { reference: null, original: null };
    state.lastExecutionResult = null;
    state.lastErrorLines = new Set();
    state.activeModule = "all";
    state.searchQuery = "";
    state.codeMode = "reference";
    state.activeConsoleTab = "stdout";

    const expSearchInput = document.getElementById("expSearchInput");
    if (expSearchInput) expSearchInput.value = "";

    document.querySelectorAll(".filter-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-module") === "all");
    });

    const toggleRefBtn = document.getElementById("toggleRefBtn");
    const toggleOrigBtn = document.getElementById("toggleOrigBtn");
    if (toggleRefBtn && toggleOrigBtn) {
      toggleRefBtn.classList.add("active");
      toggleOrigBtn.classList.remove("active");
    }

    document.querySelectorAll(".c-tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === "stdout");
    });

    resetTerminalUiToDefault();
    resetLiveTraceToDefault();
    loadSandboxFiles();
    await loadExperimentsCatalogue();
    window.dispatchEvent(new CustomEvent("oslab:factoryreset"));
    showToast("Everything reset to fresh defaults", "success");
  } catch (err) {
    showToast(`Full reset failed: ${err.message}`, "error");
  }
}

const REPORT_PROFILE_KEY = "os_lab_report_profile_v1";

function openReportModal() {
  const modal = document.getElementById("reportModal");
  if (!modal) return;

  const nameEl = document.getElementById("repStudentName");
  const idEl = document.getElementById("repStudentId");
  const batchEl = document.getElementById("repStudentBatch");
  const teacherEl = document.getElementById("repTeacherName");
  const dateEl = document.getElementById("repDate");
  const scopeEl = document.getElementById("repScope");

  try {
    const saved = JSON.parse(localStorage.getItem(REPORT_PROFILE_KEY) || "{}");
    if (nameEl && saved.name) nameEl.value = saved.name;
    if (idEl && saved.id) idEl.value = saved.id;
    if (batchEl && saved.batch) batchEl.value = saved.batch;
    if (teacherEl && saved.teacher) teacherEl.value = saved.teacher;
  } catch { /* ignore storage parse issues */ }

  if (dateEl && !dateEl.value) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    dateEl.value = `${yyyy}-${mm}-${dd}`;
  }

  if (scopeEl) {
    const hasCompleted = state.experiments.some(e => e.completed);
    scopeEl.value = hasCompleted ? "completed" : "active";
  }

  modal.classList.add("active");
  if (nameEl) setTimeout(() => nameEl.focus(), 50);
}

function initReportModal() {
  const modal = document.getElementById("reportModal");
  const cancelBtn = document.getElementById("reportCancelBtn");
  const genBtn = document.getElementById("reportGenerateBtn");
  if (!modal || !cancelBtn || !genBtn) return;

  const closeModal = () => modal.classList.remove("active");
  cancelBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) {
      closeModal();
    }
  });

  genBtn.addEventListener("click", () => {
    const name = (document.getElementById("repStudentName")?.value || "").trim();
    const sid = (document.getElementById("repStudentId")?.value || "").trim();
    const batch = (document.getElementById("repStudentBatch")?.value || "").trim();
    const teacher = (document.getElementById("repTeacherName")?.value || "").trim();
    const repDate = (document.getElementById("repDate")?.value || "").trim();
    const scope = document.getElementById("repScope")?.value || "completed";

    try {
      localStorage.setItem(REPORT_PROFILE_KEY, JSON.stringify({ name, id: sid, batch, teacher }));
    } catch { /* ignore storage quota errors */ }

    closeModal();
    exportLabReport({ name, sid, batch, teacher, repDate, scope });
  });
}

async function exportLabReport(profile = {}) {
  try {
    const scope = profile.scope || (state.experiments.some(e => e.completed) ? "completed" : "active");
    const qs = new URLSearchParams({ scope });
    if (state.activeExpId) qs.set("exp_id", state.activeExpId);

    const res = await fetch(`/api/experiments/report?${qs.toString()}`);
    const data = await res.json();
    let displayItems = (data.items && data.items.length > 0) ? data.items : [];

    // Fallback to currently open experiment if "completed" was chosen with 0 completed items
    if (displayItems.length === 0 && state.activeExpData) {
      displayItems = [{
        id: state.activeExpData.id,
        manual: state.activeExpData.manual,
        page: state.activeExpData.page,
        title: state.activeExpData.title,
        objective: state.activeExpData.objective,
        code_type: state.activeExpData.code_type,
        completed: state.activeExpData.completed,
        current_code: state.activeExpData.current_code || state.activeExpData.reference_code,
        expected_output: state.activeExpData.expected_output || ""
      }];
    }

    const win = window.open("", "_blank");
    if (!win) {
      showToast("Popup blocked — allow popups to print report", "error");
      return;
    }

    const blankLine = "________________________";
    const sName = profile.name || blankLine;
    const sId = profile.sid || blankLine;
    const sBatch = profile.batch || "—";
    const tName = profile.teacher || "Abida Sultana, Dept. of CSE";
    const sDate = profile.repDate || new Date().toISOString().slice(0, 10);

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>CSE 402 Lab Report — ${escapeHtml(profile.sid || profile.name || "GUB")}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 26px 36px; line-height: 1.5; }
    .cover { border: 1.5px solid #0f766e; border-radius: 10px; padding: 20px 24px; margin-bottom: 22px; background: #f8fafc; }
    .cover-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
    .cover-logo { height: 52px; width: auto; max-width: 190px; object-fit: contain; flex-shrink: 0; }
    .uni { font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #0f766e; }
    h1 { margin: 4px 0 6px; font-size: 22px; color: #0f172a; }
    .course-sub { font-size: 13.5px; color: #475569; margin-bottom: 14px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; border-top: 1px solid #cbd5e1; padding-top: 12px; font-size: 13.5px; }
    .info-box { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; }
    .info-box-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #0f766e; margin-bottom: 4px; }
    .info-row { margin: 2px 0; }
    .index-table { width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 12.5px; }
    .index-table th, .index-table td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
    .index-table th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    .exp { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 16px; margin-bottom: 18px; page-break-inside: avoid; }
    .exp-head { display: flex; justify-content: space-between; font-weight: 700; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 8px; }
    .exp-ref { font-size: 12px; font-weight: 600; color: #0f766e; }
    .exp-obj { font-size: 13px; color: #334155; margin-bottom: 10px; }
    pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 11.5px; overflow-x: auto; white-space: pre-wrap; margin: 0 0 8px 0; }
    .lbl { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #0f766e; margin: 8px 0 4px; }
    .sig-row { display: flex; justify-content: space-between; margin-top: 34px; padding-top: 12px; font-size: 13px; color: #334155; }
    .sig-box { width: 220px; text-align: center; border-top: 1px solid #64748b; padding-top: 6px; }
    @media print { .no-print { display: none; } body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;display:flex;gap:10px;align-items:center;">
    <button onclick="window.print()" style="padding:8px 18px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">Print / Save as PDF</button>
    <span style="font-size:13px;color:#475569;">Tip: Choose &ldquo;Save as PDF&rdquo; as destination in the print dialog.</span>
  </div>
  <div class="cover">
    <div class="cover-head">
      <div>
        <div class="uni">Green University of Bangladesh &middot; Department of CSE</div>
        <h1>Operating Systems Lab (CSE 402) — Lab Report</h1>
        <div class="course-sub">Experiments Included: ${displayItems.length} &middot; Studio Progress: ${data.completed_count} / ${data.total} Completed</div>
      </div>
      <img src="${window.location.origin}/static/img/gub-logo.png" alt="Green University of Bangladesh" class="cover-logo" />
    </div>
    <div class="info-grid">
      <div class="info-box">
        <div class="info-box-title">Submitted By</div>
        <div class="info-row"><strong>Name:</strong> ${escapeHtml(sName)}</div>
        <div class="info-row"><strong>Student ID:</strong> ${escapeHtml(sId)}</div>
        <div class="info-row"><strong>Batch / Section:</strong> ${escapeHtml(sBatch)}</div>
      </div>
      <div class="info-box">
        <div class="info-box-title">Submitted To</div>
        <div class="info-row"><strong>Instructor:</strong> ${escapeHtml(tName)}</div>
        <div class="info-row"><strong>Date:</strong> ${escapeHtml(sDate)}</div>
        <div class="info-row"><strong>Course:</strong> Operating Systems Lab (CSE 402)</div>
      </div>
    </div>
  </div>

  <table class="index-table">
    <thead><tr><th>#</th><th>Exp ID</th><th>Experiment Title</th><th>Manual Ref</th><th>Status</th></tr></thead>
    <tbody>
      ${displayItems.map((it, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(it.id)}</strong></td>
          <td>${escapeHtml(it.title)}</td>
          <td>${escapeHtml(it.manual)} (p.${escapeHtml(it.page)})</td>
          <td>${it.completed ? "Completed" : "Prepared"}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  ${displayItems.map(it => {
    const liveOut = state.runOutputs[it.id];
    const outText = liveOut || it.expected_output || "Refer to manual.";
    const outLabel = liveOut ? "Verified Execution Output (Live Run)" : "Expected / Verified Output";
    return `
      <div class="exp">
        <div class="exp-head">
          <span>${escapeHtml(it.id)}: ${escapeHtml(it.title)}</span>
          <span class="exp-ref">${escapeHtml(it.manual)} &middot; p.${escapeHtml(it.page)}</span>
        </div>
        <div class="exp-obj"><strong>Objective:</strong> ${escapeHtml(it.objective)}</div>
        <div class="lbl">Source Code (${it.code_type === "c" ? "C99" : "Bash"})</div>
        <pre>${escapeHtml(it.current_code)}</pre>
        <div class="lbl">${outLabel}</div>
        <pre>${escapeHtml(outText)}</pre>
      </div>
    `;
  }).join("")}

  <div class="sig-row">
    <div class="sig-box">Student Signature<br /><small>${escapeHtml(profile.name || "")}${profile.sid ? ` (${escapeHtml(profile.sid)})` : ""}</small></div>
    <div class="sig-box">Course Teacher's Signature &amp; Remarks</div>
  </div>
</body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  } catch (err) {
    showToast(`Report generation failed: ${err.message}`, "error");
  }
}

/* ==========================================================================
   CLI <-> GUI BRIDGE FOR GLOBAL OS COMMAND BAR & LINUX PLAYGROUND
   ========================================================================== */
window.OSLabBridge = {
  state,
  switchView: switchAppView,
  showToast,
  showConfirmModal,
  runMiniShell: (cmd) => {
    switchAppView("terminal", true);
    const input = document.getElementById("cmdInput");
    if (input) input.value = cmd;
    return executeTerminalCommand(cmd);
  },
  openExperiment: async (expId) => {
    switchAppView("studio", true);
    if (state.experiments.length === 0) {
      await loadExperimentsCatalogue();
    }
    const norm = String(expId || "").trim().toUpperCase();
    const found = state.experiments.find(e => e.id.toUpperCase() === norm);
    if (!found) {
      showToast(`Experiment '${expId}' not found (try CMD-01, SH-01, PROG-01)`, "error");
      return false;
    }
    await loadExperimentDetail(found.id);
    return true;
  },
  filterModule: (mod) => {
    switchAppView("studio", true);
    const valid = ["all", "commands", "scripting", "c_prog"];
    const target = valid.includes(mod) ? mod : "all";
    state.activeModule = target;
    document.querySelectorAll(".filter-btn").forEach(b => {
      b.classList.toggle("active", b.getAttribute("data-module") === target);
    });
    renderCatalogue();
  },
  searchExperiments: (q) => {
    switchAppView("studio", true);
    state.searchQuery = String(q || "").toLowerCase().trim();
    const inp = document.getElementById("expSearchInput");
    if (inp) inp.value = q || "";
    renderCatalogue();
  },
  selectConsoleTab: (tabName) => {
    switchAppView("studio", true);
    state.activeConsoleTab = tabName;
    document.querySelectorAll(".c-tab-btn").forEach(b => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabName);
    });
    renderConsoleOutput();
  },
  runExperiment: runActiveExperiment,
  resetExperiment: resetActiveExperiment,
  saveExperiment: saveActiveExperiment,
  downloadExperiment: downloadActiveExperiment,
  toggleComplete: toggleActiveCompletion,
  openReport: openReportModal,
  openResetModal: () => document.getElementById("globalResetBtn")?.click(),
  setTheme: (mode) => {
    const cur = document.documentElement.getAttribute("data-theme") || "light";
    const want = mode === "toggle" ? (cur === "dark" ? "light" : "dark") : mode;
    if (want !== cur) document.getElementById("themeToggleBtn")?.click();
  }
};
