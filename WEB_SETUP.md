# 🌐 Web Interface Setup Guide — Mini Shell OS Project

This document provides complete instructions for setting up, configuring, and launching the professional browser-based dashboard for the Mini Shell OS Lab project.

---

## 🏗️ Architecture Overview

The web dashboard is an interactive presentation layer on top of your working C Mini Shell executable:

```
┌─────────────────────────┐
│     Web Browser         │ (HTML5 / CSS3 / JavaScript Dark Terminal UI)
└────────────┬────────────┘
             │ HTTP REST API (JSON)
             ▼
┌─────────────────────────┐
│     Flask Backend       │ (web/app.py — Binds strictly to 127.0.0.1:8080)
└────────────┬────────────┘
             │ Standard Input/Output Pipes (shell=False)
             ▼
┌─────────────────────────┐
│   C minishell Binary    │ (Compiled C program with POSIX System Calls)
│   • shell_loop()        │
│   • parse_line()        │
│   • fork()              │
│   • execvp()            │
│   • waitpid()           │
└─────────────────────────┘
```

> **Core Principle:** The web interface does **not** replace the C engine. All commands are sent directly to the compiled C `minishell` executable via stdin and executed via POSIX system calls (`fork`, `execvp`, `waitpid`).

---

## 📋 Prerequisites

1. **Linux / Ubuntu / WSL2** (Recommended for live execution of Linux ELF binaries):
   - GCC compiler
   - GNU Make
   - Python 3.8+ and pip
2. **Compiled C binary**:
   - Ensure `minishell` exists in the `mini-shell/` project root directory.

---

## 🚀 Quick Start (Step-by-Step)

### Step 1: Compile the C Mini Shell

Navigate to the project root directory and build the executable:

```bash
cd mini-shell
make clean
make
```

Verify that `./minishell` was produced:
```bash
./minishell
# Test by typing 'help' and then 'exit'
```

---

### Step 2: Install Python Dependencies

Move into the `web` folder and install the required lightweight packages:

```bash
cd web
pip install -r requirements.txt
```

*Requirements:*
- `flask>=3.0.0`
- `flask-cors>=4.0.0`

---

### Step 3: Run the Web Server

Start the Flask application:

```bash
python3 app.py
```

On Windows / WSL:
```bash
python app.py
```

You will see:
```
==================================================
  Mini Shell Web Interface
==================================================
  Shell binary : /path/to/mini-shell/minishell
  Binary found : True
  Sandbox      : /path/to/mini-shell/web/demo_sandbox
  URL          : http://127.0.0.1:8080
==================================================
 * Running on http://127.0.0.1:8080
```

---

### Step 4: Open in Your Web Browser

Open your browser and navigate to:
```
http://127.0.0.1:8080
```

You will see the dark-themed Mini Shell dashboard with:
- Connected status indicator (green badge: `C Shell Connected`)
- Interactive Terminal with prompt `minishell>`
- Quick Command Buttons (`help`, `pwd`, `ls`, `ls -l`, `date`, `whoami`, `echo`, `cat README.md`)
- Interactive Process Flow diagram (`fork → execvp → waitpid`)
- POSIX System Calls reference table
- Built-in vs External commands comparison

---

## 🔒 Security Configuration

The server includes security controls designed for local academic demonstrations:

1. **Localhost Binding Only:** Binds strictly to `127.0.0.1` (never `0.0.0.0` or public interfaces).
2. **No Shell Injection:** Launched via `subprocess.Popen(..., shell=False)` with direct argument lists.
3. **Strict Command Allowlist:** Only verified OS Lab demonstration commands (`help`, `pwd`, `ls`, `date`, `whoami`, `echo`, `cat`, `mkdir`, `touch`, `rm`, `rmdir`) are accepted. Arbitrary system commands (`sudo`, `bash`, `python`, etc.) are blocked with HTTP 403 Forbidden.
4. **Demo Sandbox Directory:** File-creation and inspection commands operate exclusively inside `web/demo_sandbox/` to prevent tampering with source files.
5. **Execution Timeout:** Enforces a 10-second hard timeout to prevent child-process hangs.

---

## 🧪 Automated Testing

To verify the web backend without opening a browser:

```bash
python web/test_backend.py
```

Expected output:
```
==================================================
  Running Mini Shell Web Interface Test Suite
==================================================
[PASS] GET / returns HTTP 200
[PASS] GET / contains 'Mini Shell' title
[PASS] GET / contains 'Interactive Terminal'
[PASS] GET / contains 'Quick Commands'
[PASS] GET /api/status returns HTTP 200
[PASS] GET /api/status JSON schema valid
[PASS] minishell binary detected as existing
[PASS] GET /api/sandbox returns file list
[PASS] validate('help', []) allowed
[PASS] validate('pwd', []) allowed
[PASS] validate('ls', ['-l']) allowed
[PASS] Directory traversal rejected
[PASS] Shell metacharacters in echo rejected
[PASS] Non-allowlisted command 'python' rejected
[PASS] Dangerous command 'sudo' rejected
[PASS] POST /api/run 'sudo' blocked with HTTP 403
[PASS] POST /api/run empty command returns HTTP 400
[PASS] POST /api/run 'help' processes with HTTP 200
[PASS] strip_chrome() correctly isolates output
==================================================
  Results: 25/25 tests passed (100.0%)
==================================================
```
