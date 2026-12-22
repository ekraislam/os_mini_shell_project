/**
 * playground.js — Real PTY Linux Playground (xterm.js) + Collapsible App CLI Dock
 *
 * Features:
 *   1. Tab 3 ("Linux Playground"): real interactive PTY terminals (./minishell & /bin/bash)
 *      with monotonic byte-offset synchronization, automatic token refresh on restart,
 *      OSC-777 `oslab` CLI->GUI bridge, dark scrollbar & smart Copy/Paste/Ctrl+C,
 *      auto-syncing file strip, folder creation, IDE Scratchpad (Ctrl+S, Ctrl+Enter,
 *      Tab indent, line numbers, starter templates, download, Wrap toggle, ● Unsaved),
 *      Zen full-width terminal mode, and Live /proc Process Monitor.
 *   2. Collapsible App Command Bar (`app-ctl>`, Ctrl+K / Ctrl+`): full CLI <-> GUI
 *      dual control across the entire platform with live `GUI->CLI` command mirror.
 */

"use strict";

(function () {
  let token = document.body?.getAttribute("data-playground-token") || "";
  const SUPPORTED = document.body?.getAttribute("data-playground-supported") === "true";
  const PUBLIC_DEMO = document.body?.getAttribute("data-public-demo") === "true";

  const CLIENT_KEY = "os_lab_pg_client_v1";
  let clientId = "";
  try {
    clientId = sessionStorage.getItem(CLIENT_KEY) || "";
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(clientId)) {
      clientId = "pg_" + Math.random().toString(36).slice(2, 12) + "_" + Date.now().toString(36);
      sessionStorage.setItem(CLIENT_KEY, clientId);
    }
  } catch {
    clientId = "pg_" + Math.random().toString(36).slice(2, 12) + "_mem";
  }

  const pgState = {
    initPromise: null,
    sse: null,
    sessions: new Map(),      // sid -> session record
    pendingEvents: new Map(), // sid -> queued SSE events arriving before xterm mount finishes
    activeSid: null,
    creatingShell: false,
    files: [],
    fileMtimes: new Map(),    // path -> last seen mtime
    activeFile: "",
    savedContent: "",
    dirty: false,
    fileRefreshTimer: null,
    exitedHintAt: 0,
    zenMode: false,
    rightTab: "files",
    procAuto: true,
    procTimer: null,
    procBusy: false,
    cliHistory: [],
    cliHistIdx: -1
  };

  function toast(msg, type = "info") {
    if (window.OSLabBridge?.showToast) window.OSLabBridge.showToast(msg, type);
  }

  function flashEl(el) {
    if (!el) return;
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(() => el.classList.remove("flash"), 1100);
  }

  function mirrorCli(cmdText) {
    if (!cmdText) return;
    const txt = document.getElementById("cliMirrorText");
    if (txt) txt.textContent = cmdText;
    flashEl(document.getElementById("cliMirrorBadge"));
  }
  window.OSLabMirror = mirrorCli;

  function normalizeExpId(raw) {
    const m = String(raw || "").trim().match(/^(cmd|sh|prog)[-\s_]*0*(\d{1,2})$/i);
    if (!m) return null;
    const prefix = m[1].toUpperCase();
    const num = String(parseInt(m[2], 10)).padStart(2, "0");
    return `${prefix}-${num}`;
  }

  function shellQuote(arg) {
    return /^[A-Za-z0-9_./-]+$/.test(arg) ? arg : `"${arg.replace(/(["\\$`])/g, "\\$1")}"`;
  }

  async function refreshTokenFromIndex() {
    try {
      const res = await fetch("/", { cache: "no-store" });
      if (!res.ok) return false;
      const html = await res.text();
      const m = html.match(/data-playground-token="([^"]+)"/);
      if (m && m[1] && m[1] !== token) {
        token = m[1];
        document.body?.setAttribute("data-playground-token", token);
        reconnectSseStream();
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }

  async function pgFetch(path, opts = {}, allowRetry = true) {
    const headers = Object.assign(
      { "X-Playground-Token": token },
      opts.body ? { "Content-Type": "application/json" } : {},
      opts.headers || {}
    );
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    let data = {};
    try {
      data = await res.json();
    } catch { /* empty */ }

    if (res.status === 403 && allowRetry) {
      const refreshed = await refreshTokenFromIndex();
      if (refreshed) {
        return pgFetch(path, opts, false);
      }
    }
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  /* ==========================================================================
     PART 1: REAL PTY TERMINAL MANAGER (XTERM.JS + OFFSET-SYNCED SSE)
     ========================================================================== */

  function scheduleFileRefresh(delayMs = 750) {
    clearTimeout(pgState.fileRefreshTimer);
    pgState.fileRefreshTimer = setTimeout(() => {
      const pgView = document.getElementById("viewPlayground");
      if (pgView && pgView.classList.contains("active")) {
        refreshFiles(false, true);
      }
    }, delayMs);
  }

  function applyPtyEvent(sess, type, d) {
    if (!sess || !sess.term) return;

    if (type === "snapshot") {
      const snapStart = typeof d.start === "number" ? d.start : 0;
      const snapTotal = typeof d.total === "number" ? d.total : (snapStart + (d.data || "").length);
      if (sess.rxTotal === 0 || sess.rxTotal < snapStart) {
        sess.term.reset();
        if (d.data) sess.term.write(d.data);
        sess.rxTotal = snapTotal;
      } else if (snapTotal > sess.rxTotal) {
        const chunk = (d.data || "").slice(sess.rxTotal - snapStart);
        if (chunk) sess.term.write(chunk);
        sess.rxTotal = snapTotal;
      }
      return;
    }

    if (type === "output") {
      const text = d.data || "";
      const outStart = typeof d.start === "number" ? d.start : sess.rxTotal;
      const outTotal = typeof d.total === "number" ? d.total : (outStart + text.length);
      if (outTotal <= sess.rxTotal) {
        return;
      }
      const skip = Math.max(0, sess.rxTotal - outStart);
      const chunk = skip > 0 ? text.slice(skip) : text;
      if (chunk) sess.term.write(chunk);
      sess.rxTotal = outTotal;
      if (sess.awaitingCmdSync && chunk.includes("$ ")) {
        sess.awaitingCmdSync = false;
        scheduleFileRefresh(180);
      }
      return;
    }

    if (type === "exit") {
      if (!sess.exited) {
        sess.exited = true;
        sess.exitCode = d.code ?? 0;
        sess.term.write(
          `\r\n\x1b[1;33m[process exited with status ${sess.exitCode} — press Enter or click ↻ Restart]\x1b[0m\r\n`
        );
        renderSessionTabs();
        updateStatusStrip();
      }
      return;
    }

    if (type === "closed") {
      removeSessionLocal(d.id);
    }
  }

  function dispatchOrQueueEvent(type, ev) {
    let d;
    try {
      d = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (!d || !d.id) return;
    const sess = pgState.sessions.get(d.id);
    if (sess && sess.term) {
      applyPtyEvent(sess, type, d);
    } else if (type !== "closed") {
      const q = pgState.pendingEvents.get(d.id) || [];
      q.push({ type, d });
      pgState.pendingEvents.set(d.id, q);
    }
  }

  function closeSseStream() {
    if (pgState.sse) {
      try { pgState.sse.close(); } catch {}
      pgState.sse = null;
    }
  }

  function reconnectSseStream() {
    closeSseStream();
    ensureSseStream();
  }

  function ensureSseStream() {
    if (pgState.sse || !SUPPORTED) return;
    const url = `/api/pty/events?client=${encodeURIComponent(clientId)}&token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    pgState.sse = es;

    es.addEventListener("snapshot", (ev) => dispatchOrQueueEvent("snapshot", ev));
    es.addEventListener("output", (ev) => dispatchOrQueueEvent("output", ev));
    es.addEventListener("exit", (ev) => dispatchOrQueueEvent("exit", ev));
    es.addEventListener("closed", (ev) => dispatchOrQueueEvent("closed", ev));

    es.onerror = () => {
      clearTimeout(ensureSseStream._retryTimer);
      ensureSseStream._retryTimer = setTimeout(async () => {
        try {
          await pgFetch("/api/pty/info");
        } catch { /* ignore offline */ }
      }, 900);
    };
  }

  window.addEventListener("pagehide", closeSseStream);
  window.addEventListener("beforeunload", closeSseStream);

  function buildXtermTheme() {
    return {
      background: "#121418",
      foreground: "#ECEEF2",
      cursor: "#2AA89B",
      cursorAccent: "#121418",
      selectionBackground: "rgba(42, 168, 155, 0.34)",
      black: "#1A1D24",
      red: "#FB7185",
      green: "#4ADE80",
      yellow: "#FBBF24",
      blue: "#60A5FA",
      magenta: "#C084FC",
      cyan: "#2DD4BF",
      white: "#E2E8F0",
      brightBlack: "#64748B",
      brightRed: "#FDA4AF",
      brightGreen: "#86EFAC",
      brightYellow: "#FDE047",
      brightBlue: "#93C5FD",
      brightMagenta: "#D8B4FE",
      brightCyan: "#5EEAD4",
      brightWhite: "#FFFFFF"
    };
  }

  function estimateGridSize() {
    const mount = document.getElementById("pgXtermMount");
    if (!mount) return { cols: 100, rows: 22 };
    const rect = mount.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) return { cols: 100, rows: 22 };
    const cols = Math.max(40, Math.min(240, Math.floor(rect.width / 8.8)));
    const rows = Math.max(10, Math.min(100, Math.floor(rect.height / 18.5)));
    return { cols, rows };
  }

  function queueInput(sess, chunk) {
    if (!sess || sess.exited) return;
    if (chunk.includes("\r") || chunk.includes("\n")) {
      sess.awaitingCmdSync = true;
      scheduleFileRefresh(850);
    }
    sess.inputBuf += chunk;
    if (sess.flushTimer) return;
    sess.flushTimer = setTimeout(async () => {
      const payload = sess.inputBuf;
      sess.inputBuf = "";
      sess.flushTimer = null;
      if (!payload) return;
      try {
        await pgFetch(`/api/pty/sessions/${sess.id}/input`, {
          method: "POST",
          body: JSON.stringify({ client: clientId, data: payload })
        });
      } catch (err) {
        toast(`Terminal input error: ${err.message}`, "error");
      }
    }, 10);
  }

  function attachXtermInstance(meta, makeActive = true) {
    if (pgState.sessions.has(meta.id)) {
      const existing = pgState.sessions.get(meta.id);
      if (makeActive) activateSession(existing.id);
      return existing;
    }

    const mount = document.getElementById("pgXtermMount");
    if (!mount || typeof window.Terminal === "undefined") return null;

    if (makeActive) {
      pgState.sessions.forEach((s) => {
        s.container.style.display = "none";
      });
    }

    const container = document.createElement("div");
    container.className = "pg-xterm-instance";
    container.style.display = makeActive ? "block" : "none";
    mount.appendChild(container);

    const term = new window.Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
      fontSize: 14.5,
      lineHeight: 1.28,
      scrollback: 5000,
      convertEol: false,
      allowProposedApi: true,
      theme: buildXtermTheme()
    });

    let fit = null;
    if (window.FitAddon?.FitAddon) {
      fit = new window.FitAddon.FitAddon();
      term.loadAddon(fit);
    }
    if (window.WebLinksAddon?.WebLinksAddon) {
      term.loadAddon(new window.WebLinksAddon.WebLinksAddon());
    }

    term.open(container);

    // Bridge `oslab ...` commands executed inside real Linux PTY directly to GUI!
    try {
      term.parser?.registerOscHandler?.(777, (payload) => {
        if (typeof payload === "string" && payload.startsWith("oslab;")) {
          const cmd = payload.slice(6).trim();
          if (cmd) setTimeout(() => executeGlobalCommand(cmd, { fromAppCli: false }), 10);
          return true;
        }
        return false;
      });
    } catch { /* optional API */ }

    const sess = {
      id: meta.id,
      shell: meta.shell,
      shell_label: meta.shell_label,
      pid: meta.pid,
      exited: Boolean(meta.exited),
      exitCode: meta.exit_code ?? null,
      term,
      fit,
      container,
      rxTotal: 0,
      awaitingCmdSync: false,
      inputBuf: "",
      flushTimer: null
    };

    // Smart shortcuts: Ctrl+K / Ctrl+` -> App CLI dock; Ctrl+C (with selection) -> Copy; Ctrl+Shift+V -> Paste
    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== "keydown") return true;
      const mod = ev.ctrlKey || ev.metaKey;
      const key = ev.key.toLowerCase();

      if (mod && !ev.shiftKey && (key === "k" || ev.key === "`")) {
        return false; // Let window listener toggle Global App Command Bar
      }
      if (mod && key === "c" && (ev.shiftKey || term.hasSelection())) {
        const sel = term.getSelection();
        if (sel && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(sel).catch(() => {});
          term.clearSelection();
          toast("Copied terminal selection", "info");
        }
        return false;
      }
      if (mod && ev.shiftKey && key === "v" && navigator.clipboard?.readText) {
        navigator.clipboard.readText().then((txt) => {
          if (txt) queueInput(sess, txt);
        }).catch(() => {});
        return false;
      }
      return true;
    });

    pgState.sessions.set(sess.id, sess);

    if (typeof meta.buffer === "string" && meta.buffer.length > 0) {
      term.write(meta.buffer);
      sess.rxTotal = typeof meta.total === "number" ? meta.total : meta.buffer.length;
    }

    const queued = pgState.pendingEvents.get(sess.id);
    if (queued && queued.length > 0) {
      pgState.pendingEvents.delete(sess.id);
      queued.forEach(({ type, d }) => applyPtyEvent(sess, type, d));
    }

    term.onData((data) => {
      if (sess.exited) {
        if (data.includes("\r") || data.includes("\n")) {
          restartSession(sess.id);
        } else {
          const now = Date.now();
          if (now - pgState.exitedHintAt > 2000) {
            pgState.exitedHintAt = now;
            toast("Shell exited — press Enter or click ↻ Restart", "info");
          }
        }
        return;
      }
      queueInput(sess, data);
    });
    term.onResize(({ cols, rows }) => {
      if (sess.exited) return;
      pgFetch(`/api/pty/sessions/${sess.id}/resize`, {
        method: "POST",
        body: JSON.stringify({ client: clientId, cols, rows })
      }).catch(() => {});
    });

    if (makeActive) {
      pgState.activeSid = sess.id;
      renderSessionTabs();
      updateStatusStrip();
      fitActiveTerminal();
      setTimeout(fitActiveTerminal, 60);
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => setTimeout(fitActiveTerminal, 20)).catch(() => {});
      }
      term.focus();
    } else {
      renderSessionTabs();
    }

    return sess;
  }

  function fitActiveTerminal() {
    const sess = pgState.sessions.get(pgState.activeSid);
    if (!sess || !sess.fit) return;
    const view = document.getElementById("viewPlayground");
    if (!view || !view.classList.contains("active")) return;
    try {
      sess.fit.fit();
    } catch { /* ignore hidden container */ }
  }

  function activateSession(sid) {
    if (!pgState.sessions.has(sid)) return;
    pgState.activeSid = sid;
    pgState.sessions.forEach((s, id) => {
      s.container.style.display = id === sid ? "block" : "none";
    });
    renderSessionTabs();
    updateStatusStrip();
    requestAnimationFrame(() => {
      fitActiveTerminal();
      pgState.sessions.get(sid)?.term?.focus();
    });
  }

  function removeSessionLocal(sid) {
    pgState.pendingEvents.delete(sid);
    const s = pgState.sessions.get(sid);
    if (!s) return;
    try { s.term?.dispose(); } catch {}
    try { s.container?.remove(); } catch {}
    pgState.sessions.delete(sid);
    if (pgState.activeSid === sid) {
      const next = Array.from(pgState.sessions.keys()).pop() || null;
      pgState.activeSid = next;
      if (next) activateSession(next);
    }
    renderSessionTabs();
    updateStatusStrip();
  }

  async function createSession(shell = "bash") {
    if (!SUPPORTED) {
      toast(
        PUBLIC_DEMO
          ? "Interactive PTY terminals are disabled in public demo mode. Run locally for full Linux PTY access."
          : "PTY terminals require Linux / WSL2.",
        "error"
      );
      return null;
    }
    if (pgState.creatingShell) return null;
    pgState.creatingShell = true;
    ensureSseStream();
    try {
      const { cols, rows } = estimateGridSize();
      const data = await pgFetch("/api/pty/sessions", {
        method: "POST",
        body: JSON.stringify({ client: clientId, shell, cols, rows })
      });
      const sess = attachXtermInstance(data.session, true);
      mirrorCli(shell === "minishell" ? "minishell" : "bash");
      setTimeout(() => refreshProcesses(true), 200);
      return sess;
    } catch (err) {
      toast(err.message, "error");
      return null;
    } finally {
      pgState.creatingShell = false;
    }
  }

  async function closeSession(sid) {
    try {
      await pgFetch(`/api/pty/sessions/${sid}?client=${encodeURIComponent(clientId)}`, {
        method: "DELETE"
      });
    } catch { /* already gone */ }
    removeSessionLocal(sid);
    setTimeout(() => refreshProcesses(true), 120);
  }

  async function restartSession(sid) {
    const old = pgState.sessions.get(sid);
    const shell = old?.shell || "bash";
    if (old) await closeSession(sid);
    return createSession(shell);
  }

  function renderSessionTabs() {
    const bar = document.getElementById("pgSessionTabs");
    if (!bar) return;
    bar.innerHTML = "";
    let bashIdx = 1;
    let miniIdx = 1;
    pgState.sessions.forEach((s) => {
      const btn = document.createElement("div");
      btn.className = `pg-tab ${s.id === pgState.activeSid ? "active" : ""} ${s.exited ? "exited" : ""}`;
      const shortName = s.shell === "minishell" ? `./minishell #${miniIdx++}` : `bash #${bashIdx++}`;

      const dot = document.createElement("span");
      dot.className = "pg-tab-dot";
      const lbl = document.createElement("span");
      lbl.textContent = shortName;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "pg-tab-close";
      closeBtn.title = "Close terminal session";
      closeBtn.textContent = "×";
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeSession(s.id);
      });

      btn.appendChild(dot);
      btn.appendChild(lbl);
      btn.appendChild(closeBtn);
      btn.addEventListener("click", () => activateSession(s.id));
      bar.appendChild(btn);
    });
  }

  function updateStatusStrip() {
    const el = document.getElementById("pgPtyStatus");
    const restartBtn = document.getElementById("pgRestartBtn");
    const intBtn = document.getElementById("pgInterruptBtn");
    const eofBtn = document.getElementById("pgEofBtn");
    const clearBtn = document.getElementById("pgClearTermBtn");
    const emptyOverlay = document.getElementById("pgEmptyOverlay");

    const s = pgState.sessions.get(pgState.activeSid);
    if (emptyOverlay) emptyOverlay.hidden = pgState.sessions.size > 0;
    if (restartBtn) restartBtn.hidden = !(s && s.exited);
    if (intBtn) intBtn.disabled = !s || s.exited;
    if (eofBtn) eofBtn.disabled = !s || s.exited;
    if (clearBtn) clearBtn.disabled = !s;

    if (!el) return;
    if (!s) {
      el.innerHTML = `No active PTY session &middot; click <code>+ Bash</code> or <code>+ Mini Shell</code>`;
      return;
    }
    const stateTxt = s.exited ? `exited: ${s.exitCode ?? 0}` : "running";
    el.innerHTML = `PTY <code>${s.shell_label}</code> &middot; PID <code>${s.pid}</code> (${stateTxt}) &middot; cwd <code>~/linux_playground</code>`;
  }

  async function sendCommandToPlayground(cmdLine, preferredShell = null, focusTerminal = true) {
    window.OSLabBridge?.switchView("playground", true);
    await ensurePlaygroundReady(preferredShell || "bash");
    let sess = pgState.sessions.get(pgState.activeSid);
    if (!sess || sess.exited || (preferredShell && sess.shell !== preferredShell)) {
      const match = preferredShell
        ? Array.from(pgState.sessions.values()).find(x => !x.exited && x.shell === preferredShell)
        : Array.from(pgState.sessions.values()).find(x => !x.exited);
      sess = match || await createSession(preferredShell || "bash");
      if (sess) activateSession(sess.id);
    }
    if (sess && cmdLine) {
      queueInput(sess, cmdLine.endsWith("\r") ? cmdLine : cmdLine + "\r");
      if (focusTerminal) {
        sess.term?.focus();
        setTimeout(() => sess.term?.focus(), 60);
      }
    }
  }

  /* ==========================================================================
     PART 2: PLAYGROUND FILES & SCRATCHPAD EDITOR
     ========================================================================== */

  let lastGutterCount = 0;
  function updatePgGutter() {
    const area = document.getElementById("pgFileEditor");
    const gutter = document.getElementById("pgEditorGutter");
    if (!area || !gutter) return;
    const count = Math.max(1, (area.value || "").split("\n").length);
    if (count !== lastGutterCount) {
      lastGutterCount = count;
      gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    }
    gutter.scrollTop = area.scrollTop;
  }

  function setEditorFields(pathVal, contentVal) {
    const pathInput = document.getElementById("pgEditorPath");
    const area = document.getElementById("pgFileEditor");
    if (pathInput && pathVal !== undefined) pathInput.value = pathVal;
    if (area && contentVal !== undefined) area.value = contentVal;
    updatePgGutter();
  }

  function setZenMode(enabled) {
    pgState.zenMode = Boolean(enabled);
    const wb = document.getElementById("pgWorkbench");
    const btn = document.getElementById("pgZenBtn");
    const labelEl = document.getElementById("pgZenLabel");
    wb?.classList.toggle("zen-mode", pgState.zenMode);
    if (btn) {
      btn.setAttribute("aria-pressed", String(pgState.zenMode));
      const expandIc = btn.querySelector(".pg-zen-expand-ic");
      const splitIc = btn.querySelector(".pg-zen-split-ic");
      if (expandIc) expandIc.hidden = pgState.zenMode;
      if (splitIc) splitIc.hidden = !pgState.zenMode;
      if (labelEl) {
        labelEl.textContent = pgState.zenMode ? "Split View" : "Full View";
      } else {
        btn.textContent = pgState.zenMode ? "Split View" : "Full View";
      }
    }
    setTimeout(fitActiveTerminal, 45);
  }

  function setRightTab(tab) {
    pgState.rightTab = tab === "procs" ? "procs" : "files";
    const isProcs = pgState.rightTab === "procs";
    document.getElementById("pgSubTabFilesBtn")?.classList.toggle("active", !isProcs);
    document.getElementById("pgSubTabFilesBtn")?.setAttribute("aria-selected", String(!isProcs));
    document.getElementById("pgSubTabProcBtn")?.classList.toggle("active", isProcs);
    document.getElementById("pgSubTabProcBtn")?.setAttribute("aria-selected", String(isProcs));

    const filesView = document.getElementById("pgFilesView");
    const procView = document.getElementById("pgProcessesView");
    if (filesView) filesView.hidden = isProcs;
    if (procView) procView.hidden = !isProcs;

    syncProcPolling();
    if (isProcs) {
      refreshProcesses(true);
    } else {
      updatePgGutter();
    }
  }

  function syncProcPolling() {
    clearInterval(pgState.procTimer);
    pgState.procTimer = null;
    const isPgOpen = document.body.classList.contains("pg-view-open");
    if (isPgOpen && pgState.rightTab === "procs" && pgState.procAuto && !pgState.zenMode) {
      pgState.procTimer = setInterval(() => refreshProcesses(true), 1500);
    }
  }

  async function refreshProcesses(silent = false) {
    if (!SUPPORTED || pgState.procBusy) return;
    pgState.procBusy = true;
    try {
      const data = await pgFetch(`/api/pty/processes?client=${encodeURIComponent(clientId)}`);
      const list = data.processes || [];
      const badge = document.getElementById("pgProcCount");
      const summary = document.getElementById("pgProcSummary");
      const tbody = document.getElementById("pgProcBody");
      if (badge) badge.textContent = String(list.length);
      if (summary) {
        const sc = data.session_count || 0;
        summary.textContent = `${list.length} process${list.length === 1 ? "" : "es"} across ${sc} active PTY${sc === 1 ? "" : "s"}`;
      }
      if (!tbody) return;
      tbody.innerHTML = "";
      if (list.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.className = "pg-proc-empty";
        td.textContent = "No active PTY processes running right now.";
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }
      list.forEach((p) => {
        const tr = document.createElement("tr");

        const tdPid = document.createElement("td");
        tdPid.textContent = String(p.pid);

        const tdPpid = document.createElement("td");
        tdPpid.textContent = String(p.ppid);

        const tdState = document.createElement("td");
        const stSpan = document.createElement("span");
        stSpan.className = `pg-proc-state st-${p.state}`;
        stSpan.title = p.state_label || p.state;
        stSpan.textContent = p.state;
        tdState.appendChild(stSpan);

        const tdCmd = document.createElement("td");
        tdCmd.className = "pg-proc-cmd";
        const shellTag = document.createElement("span");
        shellTag.className = "pg-proc-shell-tag";
        shellTag.textContent = p.shell === "minishell" ? "./minishell" : "bash";
        const cmdTxt = document.createElement("span");
        cmdTxt.textContent = p.cmd || p.comm || "";
        tdCmd.appendChild(shellTag);
        tdCmd.appendChild(cmdTxt);

        const tdAct = document.createElement("td");
        if (p.is_root) {
          const rootTag = document.createElement("span");
          rootTag.className = "pg-proc-root-tag";
          rootTag.textContent = "root shell";
          tdAct.appendChild(rootTag);
        } else {
          const killBtn = document.createElement("button");
          killBtn.type = "button";
          killBtn.className = "pg-proc-kill-btn";
          killBtn.textContent = "Kill";
          killBtn.title = `Send SIGTERM to PID ${p.pid}`;
          killBtn.addEventListener("click", () => killChildProcess(p.pid, p.comm));
          tdAct.appendChild(killBtn);
        }

        tr.appendChild(tdPid);
        tr.appendChild(tdPpid);
        tr.appendChild(tdState);
        tr.appendChild(tdCmd);
        tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
    } catch (err) {
      if (!silent) toast(`Processes refresh failed: ${err.message}`, "error");
    } finally {
      pgState.procBusy = false;
    }
  }

  async function killChildProcess(pid, comm = "") {
    try {
      await pgFetch(`/api/pty/processes/${pid}/signal`, {
        method: "POST",
        body: JSON.stringify({ client: clientId, signal: "SIGTERM" })
      });
      toast(`Sent SIGTERM to PID ${pid}${comm ? " (" + comm + ")" : ""}`, "info");
      setTimeout(() => refreshProcesses(true), 180);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function downloadCurrentFile() {
    const rawPath = (document.getElementById("pgEditorPath")?.value || "").trim() || "playground_code.txt";
    const fileName = rawPath.split("/").pop() || "playground_code.txt";
    const content = document.getElementById("pgFileEditor")?.value ?? "";
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Downloaded ${fileName}`, "success");
  }

  function setDirty(flag) {
    pgState.dirty = Boolean(flag);
    const badge = document.getElementById("pgDirtyBadge");
    if (badge) badge.hidden = !pgState.dirty;
  }

  function confirmIfDirty(actionLabel, onContinue) {
    if (!pgState.dirty) {
      onContinue();
      return;
    }
    const fname = pgState.activeFile || (document.getElementById("pgEditorPath")?.value || "this file").trim();
    if (window.OSLabBridge?.showConfirmModal) {
      window.OSLabBridge.showConfirmModal(
        "Unsaved Changes",
        `Discard unsaved edits in '${fname}' before ${actionLabel}?`,
        () => {
          setDirty(false);
          onContinue();
        }
      );
    } else {
      onContinue();
    }
  }

  async function refreshFiles(autoOpenFirst = false, silent = false) {
    try {
      const prevMtimes = pgState.fileMtimes;
      const data = await pgFetch("/api/playground/files");
      pgState.files = data.entries || [];
      const nextMtimes = new Map();
      pgState.files.forEach((f) => {
        if (f.type === "file") nextMtimes.set(f.path, f.mtime);
      });
      pgState.fileMtimes = nextMtimes;
      renderFileStrip();

      if (pgState.activeFile && !pgState.dirty) {
        const cur = pgState.files.find(f => f.path === pgState.activeFile && f.type === "file");
        if (!cur) {
          pgState.activeFile = "";
          pgState.savedContent = "";
          setEditorFields("", "");
          autoOpenFirst = true;
        } else {
          const prevMtime = prevMtimes.get(cur.path);
          if (prevMtime !== undefined && cur.mtime !== prevMtime) {
            await openFile(cur.path, true);
          }
        }
      }

      if (autoOpenFirst && !pgState.activeFile && pgState.files.length > 0) {
        const pick = pgState.files.find(f => f.name === "hello.c")
          || pgState.files.find(f => f.type === "file" && !f.executable);
        if (pick) openFile(pick.path, true);
      }
    } catch (err) {
      if (!silent) toast(`Files load failed: ${err.message}`, "error");
    }
  }

  function starterTemplateFor(relPath) {
    const low = relPath.toLowerCase();
    if (low.endsWith(".c")) {
      return `#include <stdio.h>\n\nint main(void)\n{\n    printf("Hello from ${relPath}!\\n");\n    return 0;\n}\n`;
    }
    if (low.endsWith(".cpp") || low.endsWith(".cc")) {
      return `#include <iostream>\n\nint main() {\n    std::cout << "Hello from ${relPath}!\\n";\n    return 0;\n}\n`;
    }
    if (low.endsWith(".sh")) {
      return `#!/bin/bash\n# ${relPath}\n\necho "Running ${relPath} on $(uname -sr)"\n`;
    }
    if (low.endsWith(".py")) {
      return `#!/usr/bin/env python3\nprint("Hello from ${relPath}!")\n`;
    }
    return "";
  }

  function confirmDeletePath(relPath, isDir = false) {
    if (!relPath) return;
    const label = isDir ? `${relPath}/` : relPath;
    window.OSLabBridge?.showConfirmModal(
      `Delete ${label}?`,
      isDir
        ? `Permanently delete folder '${relPath}/' and everything inside it?`
        : `Remove '${relPath}' from linux_playground/?`,
      async () => {
        try {
          await pgFetch(`/api/playground/file?path=${encodeURIComponent(relPath)}`, { method: "DELETE" });
          const affectedActive = pgState.activeFile === relPath
            || (isDir && pgState.activeFile.startsWith(`${relPath}/`));
          if (affectedActive) {
            pgState.activeFile = "";
            pgState.savedContent = "";
            setDirty(false);
            setEditorFields("", "");
          }
          await refreshFiles(affectedActive);
          toast(`Deleted ${label}`, "info");
        } catch (err) {
          toast(err.message, "error");
        }
      }
    );
  }

  function openNewFileBar(prefill = "") {
    const fileBar = document.getElementById("pgFileBar");
    const folderBar = document.getElementById("pgFolderBar");
    const inp = document.getElementById("pgFileInput");
    if (!fileBar || !inp) return;
    if (folderBar) folderBar.hidden = true;
    setRightTab("files");
    fileBar.hidden = false;
    inp.value = prefill;
    inp.focus();
    inp.setSelectionRange(prefill.length, prefill.length);
  }

  function renderFileStrip() {
    const strip = document.getElementById("pgFileList");
    if (!strip) return;
    strip.innerHTML = "";

    const dirs = pgState.files.filter(f => f.type === "dir");
    // Hide compiled ELF binaries (e.g. hello, fork_demo) so the editor strip stays clean;
    // binaries remain runnable & visible via `ls` in the Linux terminal.
    const filesOnly = pgState.files.filter(f => f.type === "file" && !f.executable);

    if (dirs.length === 0 && filesOnly.length === 0) {
      strip.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">Empty workspace — click + File</span>`;
      return;
    }

    dirs.forEach((d) => {
      const chip = document.createElement("div");
      chip.className = "pg-file-chip is-dir";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pg-file-pill";
      btn.title = `Folder '${d.path}/' — click to create a new file inside it`;
      btn.textContent = `📁 ${d.path}/`;
      btn.addEventListener("click", () => {
        confirmIfDirty(`creating a file in ${d.path}/`, () => openNewFileBar(`${d.path}/`));
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "pg-file-del";
      del.title = `Delete folder ${d.path}/`;
      del.setAttribute("aria-label", `Delete folder ${d.path}`);
      del.textContent = "×";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        confirmDeletePath(d.path, true);
      });

      chip.appendChild(btn);
      chip.appendChild(del);
      strip.appendChild(chip);
    });

    filesOnly.forEach((f) => {
      const chip = document.createElement("div");
      chip.className = `pg-file-chip ${f.path === pgState.activeFile ? "active" : ""}`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pg-file-pill";
      btn.title = f.path;
      btn.textContent = f.path;
      btn.addEventListener("click", () => {
        if (f.path !== pgState.activeFile) {
          confirmIfDirty(`opening ${f.path}`, () => openFile(f.path, true));
        }
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "pg-file-del";
      del.title = `Delete ${f.path}`;
      del.setAttribute("aria-label", `Delete ${f.path}`);
      del.textContent = "×";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        confirmDeletePath(f.path, false);
      });

      chip.appendChild(btn);
      chip.appendChild(del);
      strip.appendChild(chip);
    });
  }

  async function openFile(relPath, skipDirtyCheck = false) {
    if (!skipDirtyCheck && pgState.dirty) {
      confirmIfDirty(`opening ${relPath}`, () => openFile(relPath, true));
      return;
    }
    try {
      const data = await pgFetch(`/api/playground/file?path=${encodeURIComponent(relPath)}`);
      pgState.activeFile = relPath;
      pgState.savedContent = data.content || "";
      setDirty(false);
      setEditorFields(relPath, pgState.savedContent);
      renderFileStrip();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function saveCurrentFile(silent = false) {
    const pathInput = document.getElementById("pgEditorPath");
    const area = document.getElementById("pgFileEditor");
    const rel = (pathInput?.value || "").trim();
    if (!rel) {
      toast("Enter a file name first (e.g. myprog.c or test.sh)", "error");
      return null;
    }
    const content = area?.value || "";
    try {
      await pgFetch("/api/playground/file", {
        method: "PUT",
        body: JSON.stringify({ path: rel, content })
      });
      pgState.activeFile = rel;
      pgState.savedContent = content;
      setDirty(false);
      await refreshFiles(false);
      if (!silent) toast(`Saved ${rel}`, "success");
      return rel;
    } catch (err) {
      toast(err.message, "error");
      return null;
    }
  }

  function isInteractiveMenuScript(rel, code) {
    if (!rel || !rel.endsWith(".sh")) return false;
    return /\bwhile\s+(?:true|:)\b/.test(code) && /\bread\b[^\n]*\s-p\b/.test(code);
  }

  function needsSilentEof(rel, code) {
    if (!rel.endsWith(".sh")) return false;
    // Interactive scripts with `read -p` prompt the user directly and wait for input.
    if (/\bread\b[^\n]*\s-p\b/.test(code)) return false;
    // Lab Studio shell scripts use `read -r ... || true` or `stdin_all=$(cat ...)` with defaults.
    return /\bread\s+-[^\n]*\|\|\s*true\b|\bstdin_all\s*=\s*\$\(\s*cat\b/.test(code);
  }

  function buildRunCommand(rel, code = "", stdinVal = "") {
    // Interactive looping menu scripts (e.g. student_manager.sh) always run live on the TTY
    // so stale stdin text never disconnects the keyboard or triggers instant EOF exit.
    const trimmedIn = isInteractiveMenuScript(rel, code) ? "" : String(stdinVal || "").trim();
    const pipePrefix = trimmedIn
      ? `printf '%s\\n' '${trimmedIn.replace(/'/g, "'\\''")}' | `
      : "";
    const eofSuffix = (!trimmedIn && needsSilentEof(rel, code)) ? " < /dev/null" : "";

    if (rel.endsWith(".c")) {
      const outPath = rel.replace(/\.c$/, "");
      const flags = ["-Wall"];
      if (/<\s*pthread\.h\s*>|\bpthread_create\b/.test(code)) flags.push("-pthread");
      if (/<\s*math\.h\s*>/.test(code)) flags.push("-lm");
      return `gcc ${flags.join(" ")} -o ${shellQuote(outPath)} ${shellQuote(rel)} && ${pipePrefix}${shellQuote("./" + outPath)}`;
    }
    if (rel.endsWith(".cpp") || rel.endsWith(".cc")) {
      const outPath = rel.replace(/\.(cpp|cc)$/, "");
      const flags = ["-Wall"];
      if (/<\s*pthread\.h\s*>|\bstd::thread\b/.test(code)) flags.push("-pthread");
      return `g++ ${flags.join(" ")} -o ${shellQuote(outPath)} ${shellQuote(rel)} && ${pipePrefix}${shellQuote("./" + outPath)}`;
    }
    if (rel.endsWith(".sh")) {
      return `${pipePrefix}bash ${shellQuote(rel)}${eofSuffix}`;
    }
    if (rel.endsWith(".py")) {
      return `${pipePrefix}python3 ${shellQuote(rel)}`;
    }
    return `cat ${shellQuote(rel)}`;
  }

  async function saveAndRunCurrentFile() {
    const rel = await saveCurrentFile(true);
    if (!rel) return;
    const code = document.getElementById("pgFileEditor")?.value || "";
    const cmd = buildRunCommand(rel, code, "");
    await sendCommandToPlayground(cmd);
    mirrorCli(`sh ${cmd}`);
    if (rel.endsWith(".sh") && !needsSilentEof(rel, code) && !isInteractiveMenuScript(rel, code) && /\bcat\b\s*(\||$|\))/.test(code)) {
      toast("This script waits for stdin — type input (or nothing), Enter, then click Ctrl+D (EOF).", "info");
    }
    scheduleFileRefresh(950);
  }

  async function tryActiveExpInLinux() {
    const B = window.OSLabBridge;
    const exp = B?.state?.activeExpData;
    const expId = (exp?.id || B?.state?.activeExpId || "").trim();
    if (!expId) {
      toast("Open an experiment in Lab Studio first.", "error");
      return;
    }

    const codeEditor = document.getElementById("codeEditor");
    const stdinEl = document.getElementById("stdinInput");
    const code = (codeEditor ? codeEditor.value : exp?.current_code || "").replace(/\r\n/g, "\n");
    const ext = exp?.code_type === "c" ? "c" : "sh";
    const filename = `${expId}.${ext}`;
    const stdinVal = (stdinEl?.value || exp?.default_input || "").trim().replace(/[\r\n]+/g, " ");

    try {
      await pgFetch("/api/playground/file", {
        method: "PUT",
        body: JSON.stringify({ path: filename, content: code })
      });
      pgState.activeFile = filename;
      pgState.savedContent = code;
      setDirty(false);
      setEditorFields(filename, code);

      B.switchView("playground", true);
      await ensurePlaygroundReady("bash");
      await refreshFiles(false, true);

      const cmd = buildRunCommand(filename, code, stdinVal);
      await sendCommandToPlayground(cmd);
      mirrorCli(`lab linux ${expId}`);
      scheduleFileRefresh(950);
    } catch (err) {
      toast(`Could not send to Linux Playground: ${err.message}`, "error");
    }
  }

  async function deleteCurrentFile() {
    const rel = (document.getElementById("pgEditorPath")?.value || "").trim();
    if (!rel) return;
    confirmDeletePath(rel, false);
  }

  function resetPlaygroundConfirm() {
    window.OSLabBridge?.showConfirmModal(
      "Reset Linux Playground?",
      "Restore linux_playground/ back to the starter C & Bash sample files? Custom files in this folder will be cleared.",
      async () => {
        try {
          await pgFetch("/api/playground/reset", { method: "POST" });
          pgState.activeFile = "";
          pgState.savedContent = "";
          setDirty(false);
          await refreshFiles(true);
          toast("Linux Playground reset to clean starter files", "success");
        } catch (err) {
          toast(err.message, "error");
        }
      }
    );
  }

  function initFileCreateBar() {
    const bar = document.getElementById("pgFileBar");
    const folderBar = document.getElementById("pgFolderBar");
    const inp = document.getElementById("pgFileInput");
    const openBtn = document.getElementById("pgNewFileBtn");
    const createBtn = document.getElementById("pgFileCreateBtn");
    const cancelBtn = document.getElementById("pgFileCancelBtn");
    if (!bar || !inp || !openBtn) return;

    const close = () => {
      bar.hidden = true;
      inp.value = "";
    };

    const submit = async () => {
      const rel = inp.value.trim().replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) {
        toast("Enter a valid file name (e.g. demo.sh or test.c)", "error");
        return;
      }
      const exists = pgState.files.some(f => f.path === rel);
      if (exists) {
        close();
        await openFile(rel, true);
        toast(`Opened existing ${rel}`, "info");
        return;
      }
      const starter = starterTemplateFor(rel);
      try {
        await pgFetch("/api/playground/file", {
          method: "PUT",
          body: JSON.stringify({ path: rel, content: starter })
        });
        close();
        pgState.activeFile = rel;
        pgState.savedContent = starter;
        setDirty(false);
        setEditorFields(rel, starter);
        await refreshFiles(false);
        document.getElementById("pgFileEditor")?.focus();
        toast(`Created ${rel}`, "success");
      } catch (err) {
        toast(err.message, "error");
      }
    };

    openBtn.addEventListener("click", () => {
      confirmIfDirty("creating a new file", () => {
        if (folderBar) folderBar.hidden = true;
        if (pgState.rightTab !== "files") {
          setRightTab("files");
          bar.hidden = false;
        } else {
          bar.hidden = !bar.hidden;
        }
        if (!bar.hidden) {
          inp.focus();
          inp.select();
        }
      });
    });
    cancelBtn?.addEventListener("click", close);
    createBtn?.addEventListener("click", submit);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        close();
      }
    });
  }

  function initFolderBar() {
    const bar = document.getElementById("pgFolderBar");
    const fileBar = document.getElementById("pgFileBar");
    const inp = document.getElementById("pgFolderInput");
    const openBtn = document.getElementById("pgNewFolderBtn");
    const createBtn = document.getElementById("pgFolderCreateBtn");
    const cancelBtn = document.getElementById("pgFolderCancelBtn");
    if (!bar || !inp || !openBtn) return;

    const close = () => {
      bar.hidden = true;
      inp.value = "";
    };

    const submit = async () => {
      const folder = inp.value.trim();
      if (!folder) return;
      try {
        await pgFetch("/api/playground/folder", {
          method: "POST",
          body: JSON.stringify({ path: folder })
        });
        close();
        await refreshFiles(false);
        toast(`Created folder ${folder}/`, "success");
      } catch (err) {
        toast(err.message, "error");
      }
    };

    openBtn.addEventListener("click", () => {
      if (fileBar) fileBar.hidden = true;
      if (pgState.rightTab !== "files") {
        setRightTab("files");
        bar.hidden = false;
      } else {
        bar.hidden = !bar.hidden;
      }
      if (!bar.hidden) {
        inp.focus();
        inp.select();
      }
    });
    cancelBtn?.addEventListener("click", close);
    createBtn?.addEventListener("click", submit);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        close();
      }
    });
  }

  function initEditorControls() {
    const area = document.getElementById("pgFileEditor");
    const pathInput = document.getElementById("pgEditorPath");
    const wrapBtn = document.getElementById("pgWrapToggleBtn");

    if (area) {
      area.addEventListener("scroll", () => {
        const gutter = document.getElementById("pgEditorGutter");
        if (gutter) gutter.scrollTop = area.scrollTop;
      });

      area.addEventListener("input", () => {
        const nowDirty = area.value !== pgState.savedContent
          || (pathInput?.value || "").trim() !== pgState.activeFile;
        setDirty(nowDirty);
        updatePgGutter();
      });

      area.addEventListener("keydown", (e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          const start = area.selectionStart;
          const end = area.selectionEnd;
          area.value = area.value.slice(0, start) + "    " + area.value.slice(end);
          area.selectionStart = area.selectionEnd = start + 4;
          setDirty(true);
          updatePgGutter();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          saveCurrentFile(false);
        } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          saveAndRunCurrentFile();
        }
      });
    }

    if (pathInput) {
      pathInput.addEventListener("input", () => {
        if (area) {
          setDirty(area.value !== pgState.savedContent || pathInput.value.trim() !== pgState.activeFile);
        }
      });
    }

    if (wrapBtn && area) {
      wrapBtn.addEventListener("click", () => {
        const next = !area.classList.contains("wrap-on");
        area.classList.toggle("wrap-on", next);
        area.setAttribute("wrap", next ? "soft" : "off");
        wrapBtn.setAttribute("aria-pressed", String(next));
      });
    }
  }

  function ensurePlaygroundReady(defaultShell = "bash") {
    if (!pgState.initPromise) {
      pgState.initPromise = (async () => {
        await refreshFiles(true);
        if (SUPPORTED) {
          ensureSseStream();
          try {
            const existing = await pgFetch(`/api/pty/sessions?client=${encodeURIComponent(clientId)}`);
            const list = existing.sessions || [];
            list.forEach((s, idx) => attachXtermInstance(s, idx === list.length - 1));
          } catch { /* ignore */ }
        }
      })();
    }

    return pgState.initPromise.then(async () => {
      if (SUPPORTED && pgState.sessions.size === 0) {
        await createSession(defaultShell);
      } else if (pgState.activeSid) {
        activateSession(pgState.activeSid);
      }
    });
  }

  function initPlaygroundUi() {
    document.getElementById("pgNewBashBtn")?.addEventListener("click", () => createSession("bash"));
    document.getElementById("pgNewMinishellBtn")?.addEventListener("click", () => createSession("minishell"));
    document.getElementById("pgEmptyBashBtn")?.addEventListener("click", () => createSession("bash"));
    document.getElementById("pgEmptyMiniBtn")?.addEventListener("click", () => createSession("minishell"));
    document.getElementById("pgRestartBtn")?.addEventListener("click", () => {
      if (pgState.activeSid) restartSession(pgState.activeSid);
    });

    document.getElementById("pgInterruptBtn")?.addEventListener("click", () => {
      const s = pgState.sessions.get(pgState.activeSid);
      if (s && !s.exited) {
        queueInput(s, "\x03");
        s.term?.focus();
      }
    });

    document.getElementById("pgEofBtn")?.addEventListener("click", () => {
      const s = pgState.sessions.get(pgState.activeSid);
      if (s && !s.exited) {
        queueInput(s, "\x04");
        s.term?.focus();
      }
    });

    document.getElementById("tryInLinuxBtn")?.addEventListener("click", tryActiveExpInLinux);

    document.getElementById("pgClearTermBtn")?.addEventListener("click", () => {
      const s = pgState.sessions.get(pgState.activeSid);
      if (!s || !s.term) return;
      if (s.exited) {
        s.term.reset();
        s.term.write(
          `\x1b[1;33m[session exited with status ${s.exitCode ?? 0} — press Enter or click ↻ Restart]\x1b[0m\r\n`
        );
        s.term.focus();
        return;
      }
      s.term.clear();
      s.term.focus();
    });

    document.querySelector(".pg-xterm-wrap")?.addEventListener("mousedown", (e) => {
      if (e.target.classList.contains("pg-xterm-wrap")) {
        pgState.sessions.get(pgState.activeSid)?.term?.focus();
      }
    });

    document.querySelectorAll(".pg-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cmd = chip.getAttribute("data-pg-cmd");
        if (cmd) {
          sendCommandToPlayground(cmd);
          mirrorCli(cmd.startsWith("oslab ") ? cmd : `sh ${cmd}`);
        }
      });
    });

    document.getElementById("pgZenBtn")?.addEventListener("click", () => {
      setZenMode(!pgState.zenMode);
      syncProcPolling();
    });
    document.getElementById("pgSubTabFilesBtn")?.addEventListener("click", () => setRightTab("files"));
    document.getElementById("pgSubTabProcBtn")?.addEventListener("click", () => setRightTab("procs"));
    document.getElementById("pgProcRefreshBtn")?.addEventListener("click", () => refreshProcesses(false));
    document.getElementById("pgProcAutoBtn")?.addEventListener("click", (e) => {
      pgState.procAuto = !pgState.procAuto;
      const btn = e.currentTarget;
      btn.setAttribute("aria-pressed", String(pgState.procAuto));
      btn.textContent = pgState.procAuto ? "Auto: ON" : "Auto: OFF";
      syncProcPolling();
    });
    document.getElementById("pgDownloadFileBtn")?.addEventListener("click", downloadCurrentFile);

    document.getElementById("pgRefreshFilesBtn")?.addEventListener("click", () => {
      setRightTab("files");
      refreshFiles(false);
    });
    document.getElementById("pgResetBtn")?.addEventListener("click", () => {
      setRightTab("files");
      resetPlaygroundConfirm();
    });
    document.getElementById("pgSaveFileBtn")?.addEventListener("click", () => saveCurrentFile(false));
    document.getElementById("pgRunFileBtn")?.addEventListener("click", saveAndRunCurrentFile);
    document.getElementById("pgDeleteFileBtn")?.addEventListener("click", deleteCurrentFile);

    initFileCreateBar();
    initFolderBar();
    initEditorControls();
    updatePgGutter();

    const mount = document.getElementById("pgXtermMount");
    if (mount && typeof ResizeObserver !== "undefined") {
      let raf = 0;
      const ro = new ResizeObserver(() => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(fitActiveTerminal);
      });
      ro.observe(mount);
    }

    window.addEventListener("oslab:viewchange", (e) => {
      const isPg = e.detail?.view === "playground";
      document.body.classList.toggle("pg-view-open", isPg);
      if (isPg) {
        ensurePlaygroundReady("bash").then(() => {
          refreshFiles(false, true);
          refreshProcesses(true);
          syncProcPolling();
          setTimeout(fitActiveTerminal, 40);
        });
      } else {
        syncProcPolling();
      }
    });

    window.addEventListener("oslab:factoryreset", () => {
      pgState.activeFile = "";
      pgState.savedContent = "";
      setDirty(false);
      setEditorFields("", "");
      if (pgState.initPromise) {
        refreshFiles(true, true);
      }
    });
  }

  /* ==========================================================================
     PART 3: COLLAPSIBLE GLOBAL APP COMMAND BAR (CLI <-> GUI DUAL CONTROL)
     ========================================================================== */

  function setCommandDockOpen(open) {
    const dock = document.getElementById("globalCmdBar");
    const navBtn = document.getElementById("cmdBarToggleBtn");
    const input = document.getElementById("globalCmdInput");
    const helpBox = document.getElementById("globalCmdHelp");
    if (!dock) return;

    dock.classList.toggle("open", open);
    dock.setAttribute("aria-hidden", String(!open));
    document.body.classList.toggle("app-cmd-open", open);
    if (navBtn) {
      navBtn.classList.toggle("active", open);
      navBtn.setAttribute("aria-expanded", String(open));
    }
    if (!open) {
      helpBox?.classList.remove("open");
    } else if (input) {
      input.focus();
      input.select();
    }
    setTimeout(fitActiveTerminal, 40);
  }

  async function executeGlobalCommand(rawInput, opts = {}) {
    let raw = (rawInput || "").trim();
    if (!raw) return;

    const fromAppCli = Boolean(opts.fromAppCli);

    // Allow optional leading "oslab " or "app-ctl " prefix
    if (/^(oslab|app-ctl)\s+/i.test(raw)) {
      raw = raw.replace(/^(oslab|app-ctl)\s+/i, "").trim();
    }

    const B = window.OSLabBridge;
    if (!B) return;

    const helpBox = document.getElementById("globalCmdHelp");
    const closeHelp = () => helpBox?.classList.remove("open");

    const lower = raw.toLowerCase();
    const parts = raw.split(/\s+/);
    const head = parts[0].toLowerCase();
    const rest = raw.slice(parts[0].length).trim();

    // 1. Help
    if (head === "help" || head === "?") {
      if (!document.getElementById("globalCmdBar")?.classList.contains("open")) {
        setCommandDockOpen(true);
      }
      helpBox?.classList.toggle("open");
      mirrorCli("help");
      return;
    }
    closeHelp();

    // 2. Direct Experiment ID shortcut ("PROG-01", "PROG 01", "prog 1", "cmd 3", "sh 12")
    const directExp = normalizeExpId(raw);
    if (directExp) {
      await B.openExperiment(directExp);
      mirrorCli(`lab open ${directExp}`);
      return;
    }

    // 3. View switching
    if (head === "goto" || head === "tab" || head === "view") {
      const t = rest.toLowerCase();
      if (["1", "terminal", "minishell", "mini"].includes(t)) {
        B.switchView("terminal", true);
        mirrorCli("goto terminal");
      } else if (["2", "studio", "lab", "experiments"].includes(t)) {
        B.switchView("studio", true);
        mirrorCli("goto studio");
      } else if (["3", "linux", "playground", "pty", "bash"].includes(t)) {
        B.switchView("playground", true);
        mirrorCli("goto linux");
      } else {
        toast("Usage: goto terminal | goto studio | goto linux", "info");
      }
      return;
    }
    if (["terminal", "studio", "playground", "linux"].includes(lower)) {
      const dest = lower === "linux" ? "playground" : lower;
      B.switchView(dest, true);
      mirrorCli(`goto ${dest === "playground" ? "linux" : dest}`);
      return;
    }

    if (head === "zen" || head === "split") {
      B.switchView("playground", true);
      await ensurePlaygroundReady("bash");
      const nextZen = head === "split"
        ? false
        : (rest === "on" ? true : rest === "off" ? false : !pgState.zenMode);
      setZenMode(nextZen);
      syncProcPolling();
      mirrorCli(nextZen ? "zen" : "split");
      return;
    }

    if (head === "ps" || head === "procs") {
      B.switchView("playground", true);
      await ensurePlaygroundReady("bash");
      setZenMode(false);
      setRightTab("procs");
      mirrorCli("ps");
      return;
    }

    // 4. Spawn / switch / run in Full Linux Playground PTY
    if (lower === "bash" || lower === "minishell") {
      B.switchView("playground", true);
      await ensurePlaygroundReady(lower);
      const live = Array.from(pgState.sessions.values()).find(s => !s.exited && s.shell === lower);
      if (live) activateSession(live.id);
      else await createSession(lower);
      mirrorCli(lower);
      return;
    }
    if (head === "sh") {
      if (!rest) {
        B.switchView("playground", true);
        mirrorCli("goto linux");
        return;
      }
      await sendCommandToPlayground(rest, null, !fromAppCli);
      mirrorCli(`sh ${rest}`);
      return;
    }

    // 5. Run in Tab 1 C Mini Shell (with Syscall Trace)
    if (head === "mini") {
      if (!rest) {
        B.switchView("terminal", true);
        return;
      }
      await B.runMiniShell(rest);
      mirrorCli(`mini ${rest}`);
      return;
    }

    // 6. Playground Scratchpad commands from CLI (`pg open hello.c`, `pg run`, `pg save`, `pg refresh`)
    if (head === "pg") {
      const sub = (parts[1] || "").toLowerCase();
      const arg = parts.slice(2).join(" ").trim();
      B.switchView("playground", true);
      await ensurePlaygroundReady("bash");
      if (sub === "open" && arg) {
        await openFile(arg);
      } else if (sub === "run") {
        await saveAndRunCurrentFile();
      } else if (sub === "save") {
        await saveCurrentFile(false);
      } else if (sub === "refresh") {
        await refreshFiles(false);
      } else {
        toast("Try: pg open hello.c | pg save | pg run | pg refresh", "info");
        return;
      }
      mirrorCli(raw);
      return;
    }

    // 7. Lab Studio commands
    if (head === "open") {
      const norm = normalizeExpId(rest) || rest.toUpperCase();
      await B.openExperiment(norm);
      mirrorCli(`lab open ${norm}`);
      return;
    }

    if (head === "lab") {
      const sub = (parts[1] || "").toLowerCase();
      const arg = parts.slice(2).join(" ").trim();
      const normArg = normalizeExpId(arg);

      const subAsExp = normalizeExpId(parts.slice(1).join(" "));
      if (subAsExp) {
        await B.openExperiment(subAsExp);
        mirrorCli(`lab open ${subAsExp}`);
        return;
      }

      if (sub === "open" && arg) {
        await B.openExperiment(normArg || arg);
      } else if (sub === "run") {
        if (arg) {
          const ok = await B.openExperiment(normArg || arg);
          if (!ok) return;
        } else {
          B.switchView("studio", true);
        }
        await B.runExperiment();
      } else if (sub === "done" || sub === "complete") {
        if (arg) {
          const ok = await B.openExperiment(normArg || arg);
          if (!ok) return;
        } else {
          B.switchView("studio", true);
        }
        await B.toggleComplete();
      } else if (sub === "save") {
        B.switchView("studio", true);
        await B.saveExperiment();
      } else if (sub === "reset") {
        B.switchView("studio", true);
        B.resetExperiment();
      } else if (sub === "download") {
        B.switchView("studio", true);
        B.downloadExperiment();
      } else if (sub === "list" || sub === "filter") {
        const map = { all: "all", commands: "commands", cmd: "commands", scripting: "scripting", sh: "scripting", c: "c_prog", c_prog: "c_prog" };
        B.filterModule(map[arg.toLowerCase()] || "all");
      } else if (sub === "search") {
        B.searchExperiments(arg);
      } else if (sub === "linux" || sub === "playground") {
        if (arg) {
          const ok = await B.openExperiment(normArg || arg);
          if (!ok) return;
        }
        await tryActiveExpInLinux();
        return;
      } else {
        toast("Try: lab open PROG-01 | lab run | lab done | lab list c | lab search fork", "info");
        return;
      }
      mirrorCli(raw);
      return;
    }

    if (head === "run") {
      const norm = normalizeExpId(rest);
      if (norm) {
        const ok = await B.openExperiment(norm);
        if (!ok) return;
      } else if (rest) {
        await sendCommandToPlayground(raw, null, !fromAppCli);
        mirrorCli(`sh ${raw}`);
        return;
      } else {
        B.switchView("studio", true);
      }
      await B.runExperiment();
      mirrorCli(`lab run ${B.state.activeExpId}`);
      return;
    }

    // 8. Console tabs (viva / expected / visual / output / compile)
    if (["viva", "expected", "visual", "output", "compile"].includes(head)) {
      const norm = normalizeExpId(rest);
      if (norm) {
        await B.openExperiment(norm);
      }
      const tabMap = { viva: "viva", expected: "expected", visual: "visual", output: "stdout", compile: "compile" };
      B.selectConsoleTab(tabMap[head]);
      mirrorCli(norm ? `${head} ${norm}` : head);
      return;
    }

    // 9. Report, Theme, Clear, Reset
    if (head === "report") {
      B.openReport();
      mirrorCli("report export");
      return;
    }

    if (head === "theme") {
      const m = rest.toLowerCase();
      B.setTheme(m === "dark" || m === "light" ? m : "toggle");
      mirrorCli(`theme ${m || "toggle"}`);
      return;
    }

    if (lower === "clear") {
      const pgActive = document.getElementById("viewPlayground")?.classList.contains("active");
      if (pgActive) {
        document.getElementById("pgClearTermBtn")?.click();
      } else {
        const out = document.getElementById("termOutput");
        if (out) out.innerHTML = "";
      }
      mirrorCli("clear");
      return;
    }

    if (lower === "restart") {
      if (pgState.activeSid) {
        B.switchView("playground", true);
        await restartSession(pgState.activeSid);
        mirrorCli("restart");
      } else {
        await ensurePlaygroundReady("bash");
      }
      return;
    }

    if (lower === "reset" || lower === "reset all" || lower === "reset lab") {
      B.openResetModal();
      mirrorCli("reset lab");
      return;
    }

    // 10. Fallback: run as a Linux command inside Linux Playground PTY!
    await sendCommandToPlayground(raw, null, !fromAppCli);
    mirrorCli(`sh ${raw}`);
    toast(`Ran in Linux Playground: ${raw}`, "info");
  }

  function wireGuiToCliMirror() {
    document.getElementById("runExpBtn")?.addEventListener("click", () => {
      mirrorCli(`lab run ${window.OSLabBridge?.state?.activeExpId || ""}`);
    });
    document.getElementById("toggleCompBtn")?.addEventListener("click", () => {
      mirrorCli(`lab done ${window.OSLabBridge?.state?.activeExpId || ""}`);
    });
    document.getElementById("saveExpBtn")?.addEventListener("click", () => mirrorCli("lab save"));
    document.getElementById("resetExpBtn")?.addEventListener("click", () => mirrorCli("lab reset"));
    document.getElementById("exportReportBtn")?.addEventListener("click", () => mirrorCli("report export"));
    document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
      const t = document.documentElement.getAttribute("data-theme") || "light";
      mirrorCli(`theme ${t}`);
    });
    document.querySelectorAll(".c-tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const t = b.getAttribute("data-tab");
        mirrorCli(t === "stdout" ? "output" : t);
      });
    });
    document.querySelectorAll(".filter-btn").forEach((b) => {
      b.addEventListener("click", () => {
        mirrorCli(`lab list ${b.getAttribute("data-module")}`);
      });
    });
  }

  function initGlobalCommandBar() {
    const dock = document.getElementById("globalCmdBar");
    const form = document.getElementById("globalCmdForm");
    const input = document.getElementById("globalCmdInput");
    const helpBtn = document.getElementById("globalCmdHelpBtn");
    const helpBox = document.getElementById("globalCmdHelp");
    const helpClose = document.getElementById("cmdHelpCloseBtn");
    const closeDockBtn = document.getElementById("globalCmdCloseBtn");
    const navBtn = document.getElementById("cmdBarToggleBtn");

    if (!dock || !form || !input) return;

    const toggleDock = () => {
      const isOpen = dock.classList.contains("open");
      setCommandDockOpen(!isOpen);
    };

    navBtn?.addEventListener("click", toggleDock);
    closeDockBtn?.addEventListener("click", () => setCommandDockOpen(false));
    helpBtn?.addEventListener("click", () => helpBox?.classList.toggle("open"));
    helpClose?.addEventListener("click", () => helpBox?.classList.remove("open"));

    document.querySelectorAll(".cmd-help-item").forEach((item) => {
      item.addEventListener("click", () => {
        const sample = item.getAttribute("data-sample") || "";
        if (sample) {
          helpBox?.classList.remove("open");
          executeGlobalCommand(sample, { fromAppCli: true });
          input.value = "";
        }
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      pgState.cliHistory.push(val);
      pgState.cliHistIdx = -1;
      input.value = "";
      await executeGlobalCommand(val, { fromAppCli: true });
      if (dock.classList.contains("open")) {
        input.focus();
      }
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (helpBox?.classList.contains("open")) {
          helpBox.classList.remove("open");
        } else {
          setCommandDockOpen(false);
        }
      } else if (e.key === "ArrowUp") {
        if (pgState.cliHistory.length === 0) return;
        e.preventDefault();
        if (pgState.cliHistIdx === -1) pgState.cliHistIdx = pgState.cliHistory.length - 1;
        else if (pgState.cliHistIdx > 0) pgState.cliHistIdx--;
        input.value = pgState.cliHistory[pgState.cliHistIdx];
      } else if (e.key === "ArrowDown") {
        if (pgState.cliHistory.length === 0 || pgState.cliHistIdx === -1) return;
        e.preventDefault();
        if (pgState.cliHistIdx < pgState.cliHistory.length - 1) {
          pgState.cliHistIdx++;
          input.value = pgState.cliHistory[pgState.cliHistIdx];
        } else {
          pgState.cliHistIdx = -1;
          input.value = "";
        }
      }
    });

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key.toLowerCase() === "k" || e.key === "`")) {
        e.preventDefault();
        if (dock.classList.contains("open") && document.activeElement === input) {
          setCommandDockOpen(false);
        } else {
          setCommandDockOpen(true);
        }
      }
    });

    wireGuiToCliMirror();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initPlaygroundUi();
    initGlobalCommandBar();
  });
})();
