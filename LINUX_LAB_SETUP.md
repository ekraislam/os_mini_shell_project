# Linux Practical Learning Platform & Mini Shell — Setup Guide

Designed and Developed by **Ohi**  
Operating Systems Lab (CSE 310) • Green University of Bangladesh  

---

## 1. Overview

This platform is a comprehensive Operating Systems Lab workbench extending the **Mini Shell** C project into a 70-experiment interactive learning studio covering all 10 OS Lab Manuals.

### Core Components:
1. **Interactive Mini Shell (`minishell`):**
   - Written in C99 adhering to POSIX standards.
   - Demonstrates process creation (`fork`), execution (`execvp`), and synchronization (`waitpid`).
   - Integrated with Flask web frontend via standard I/O pipes.
2. **70 Practical Lab Experiments Studio:**
   - **CMD-01 to CMD-11:** 11 Linux Command experiments.
   - **SH-01 to SH-32:** 32 Shell Scripting experiments.
   - **PROG-01 to PROG-27:** 27 Linux C Programming experiments.
   - Isolated workspaces with live compilation, execution, stdin piping, and progress tracking.

---

## 2. Requirements & Prerequisites

- **OS:** Ubuntu Linux (Native or via Windows Subsystem for Linux - WSL2)
- **Compiler:** `gcc` with POSIX threads support (`sudo apt install build-essential`)
- **Python:** Python 3.10+ with Flask and Flask-CORS (`pip install -r web/requirements.txt`)

---

## 3. Quick Start & Execution

### Step A: Build Mini Shell C Binary
```bash
cd mini-shell
make clean
make
```
This compiles `./minishell` using `gcc -Wall -Wextra -std=c99 -pedantic`.

### Step B: Launch Web Dashboard & Learning Platform
```bash
python web/app.py
```
Open your web browser at:
```
http://127.0.0.1:8080
```

---

## 4. Platform Architecture & Layout

### LUX_ADMIN & Warp Terminal Inspired Interface:
- **Top Bar:** View switcher between `Mini Shell Terminal` and `70 Lab Experiments`, with live C Shell connection status.
- **Mini Shell Terminal View:**
  - 4 Metric status cards.
  - Warp-style terminal screen with high-contrast JetBrains Mono font.
  - Quick action chips (`help`, `pwd`, `ls -l`, `whoami`, etc.).
  - Process Architecture flow visualizer & POSIX system call cards.
- **70 Lab Experiments Studio View:**
  - Filter pills for All 70, Linux Commands (11), Shell Scripting (32), and C Programming (27).
  - Search bar with instant real-time filtering.
  - Progress tracker showing completion percentage.
  - Dual Code Viewer: **Verified Reference Code** (runnable) vs **Original Manual Code** (exact PDF text).
  - Interactive Standard Input (stdin) bar for dynamic simulation inputs.
  - Real-time Linux execution console showing stdout, stderr, and compilation diagnostics.

---

## 5. Security & Isolation

- **Localhost Binding:** Flask binds strictly to `127.0.0.1:8080`.
- **No `shell=True`:** All subprocesses use argument arrays without shell expansion vulnerabilities.
- **Workspace Sandboxing:** Each experiment runs in an isolated directory (`web/workspaces/<EXP-ID>/`).
- **Execution Timeouts:** Hard 8-10 second timeout on all script and binary executions.
