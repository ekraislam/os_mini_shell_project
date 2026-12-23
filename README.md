# 🐚 Mini Shell Using C

A simple command-line shell written in C for the **Operating Systems Lab** course.  
It demonstrates core OS concepts — process creation, program execution, and process
synchronization — using standard C99 and POSIX system calls.

---

## 📋 Project Overview

| Field       | Details                               |
|-------------|---------------------------------------|
| Language    | C (C99 / POSIX)                       |
| Compiler    | GCC (`-Wall -Wextra -std=c99 -pedantic -g`) |
| Platform    | Ubuntu Linux / WSL2 on Windows        |
| Course      | Operating Systems Lab                 |
| Status | Phases 1–3 Complete + 70-Experiment OS Lab Studio |

---

## ✨ Features

### C Mini Shell (`./minishell`)
| Feature | Implementation |
|---|---|
| Interactive prompt | Coloured `user@minishell:~/dir$` + non-zero `[status]` badge on TTY; plain `minishell> ` when piped |
| Read user input | `fgets` with `EOF`, `EINTR` (Ctrl+C), and over-long line protection |
| Quote-aware parsing & expansion | `parse_line()` handling `'...'`, `"..."`, escapes, `$VAR`, `${VAR}`, `$?`, `$$`, `~` |
| Built-ins (10) | `help`, `pwd`, `cd` (`cd -`, `cd ~`), `export`, `unset`, `type`, `jobs`, `fg`, `history` (`!!`, `!n`, `!prefix`), `exit [n]` |
| External execution | `fork()` + `execvp()` + `waitpid()` + `_exit(127/126)` with Bash-style `command not found` |
| Pipelines & Redirection | `pipe()` + `dup2()` chaining up to 16 stages (`cmd1 \| cmd2`) + `open()` for `<`, `>`, `>>` |
| Command Chaining | `;` (sequence), `&&` (run on success), `\|\|` (run on failure) using `WEXITSTATUS()` |
| Background Jobs & Signals | `&`, `setpgid()` process-group isolation, `sigaction(SIGINT)`, `jobs`, `fg` (`tcsetpgrp`), non-blocking `waitpid(WNOHANG)` with `[n] Done` notifications |
| Automated C Test Suite | `make test` (`tests/run_tests.sh` — 42 automated tests including zero-zombie check) |

### 70-Experiment OS Lab Studio (CSE 310 — GUB Manuals 01–10)
| Module | Count | Coverage |
|---|---|---|
| **Linux Commands** (`CMD-01..11`) | 11 | Navigation, file manipulation, wildcards, `chmod`, `grep`, redirection, processes |
| **Shell Scripting** (`SH-01..32`) | 32 | Arithmetic (`bc`), branching, `case`, loops, functions, arrays + all Ex 03 & Ex 04 Lab Tasks/Exercises |
| **C Programming** (`PROG-01..27`) | 27 | CPU Scheduling, MFT/MVT, First/Best/Worst Fit, Page Replacement, Pthreads, Banker's, Semaphores |
| **Studio Features** | Live | Line-numbered editor, dynamic `stdin`, **Gantt/Memory/Page Visualizers**, **Viva Q&A**, **Printable PDF Report** |

---

## 📁 Project Structure

```
mini-shell/
│
├── src/                      # C source files
│   ├── main.c                # Entry point; calls shell_init(), prints banner, calls shell_loop()
│   ├── shell.c               # REPL loop, signals, prompt, execute_pipeline() (pipe/fork/dup2/execvp/waitpid)
│   ├── parser.c              # Quote-aware lexer, $VAR/$?/$$/~ expansion, pipeline & ;/&&/|| parser
│   ├── builtins.c            # help, exit, pwd, cd, export, unset, type + dispatcher
│   ├── jobs.c                # Background job table, WNOHANG reaping ("[n] Done"), jobs, fg
│   └── history.c             # Circular-buffer command history (history, !!, !n, !prefix)
│
├── include/
│   └── shell.h               # Shared constants, macros, all function prototypes
│
├── docs/
│   ├── DESIGN.md             # Architecture and design decisions
│   └── FINAL_TEST_REPORT.md  # Audit and test results
│
├── web/                      # Web Dashboard & 70-Experiment OS Lab Studio
│   ├── app.py                # Flask server connecting browser to C binary & Linux sandbox
│   ├── lab_runner.py         # Per-experiment GCC/Bash runner & workspace manager
│   ├── experiments_data.py   # Aggregator for all 70 practical experiments
│   ├── viva_data.py          # Curated oral-defense Q&A per experiment
│   ├── catalog_data/         # commands_data.py, scripting_data.py, c_prog_data.py
│   ├── requirements.txt      # Python dependencies (flask, flask-cors)
│   ├── test_backend.py       # Automated terminal & security test suite
│   ├── test_experiment_endpoints.py  # Automated 70-experiment API verification
│   ├── templates/index.html  # Responsive dark-theme studio UI
│   ├── static/css/style.css  # Stylesheet
│   ├── static/js/app.js      # Terminal + Lab Studio + Gantt/Memory/Page visualizers
│   └── demo_sandbox/         # Isolated workspace for Mini Shell commands
│
├── tests/
│   ├── run_tests.sh          # Automated 42-case C Mini Shell test suite (`make test`)
│   └── test_commands.txt     # Manual CLI test cases (Phases 1–3)
│
├── start_lab.bat             # One-click Windows + WSL2 launcher (opens browser)
├── start_lab.sh              # Native Linux / WSL2 launcher
├── Makefile                  # Builds minishell from all .c files
├── WEB_SETUP.md              # Web dashboard setup instructions
├── WEB_DEMO_GUIDE.md         # Teacher demonstration & oral defense script
└── README.md                 # This file
```

---

## 🔧 How to Build

> **Requirements:** GCC, GNU Make, Ubuntu Linux or WSL2

```bash
cd mini-shell
make clean   # remove any stale object files
make         # compile all 6 C source files with strict flags
make test    # run all 42 automated shell tests
./minishell  # run the shell (or: make run)
```

Expected build output:
```
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/main.c     -o src/main.o
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/shell.c    -o src/shell.o
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/parser.c   -o src/parser.o
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/builtins.c -o src/builtins.o
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/jobs.c     -o src/jobs.o
gcc -Wall -Wextra -std=c99 -pedantic -g -Iinclude -c src/history.c  -o src/history.o
gcc -Wall -Wextra -std=c99 -pedantic -g -o minishell src/main.o src/shell.o src/parser.o src/builtins.o src/jobs.o src/history.o
Build successful → ./minishell
```

---

## 💻 Usage

```
========================================
   Mini Shell — OS Lab Project (C)
   Type 'help' for available commands.
   Type 'exit' to quit.
========================================

minishell> _
```

### Built-in Commands

| Command | System Call / Mechanism | Description |
|---|---|---|
| `help` | — | Print command reference |
| `pwd` | `getcwd()` | Print current directory |
| `cd <dir>` / `cd` / `cd -` | `chdir()` + `setenv()` | Change directory (`$HOME` / `$OLDPWD`) |
| `export NAME=VAL` | `setenv()` | Set or list environment variables |
| `unset NAME` | `unsetenv()` | Remove environment variable |
| `type <cmd>` | `access(..., X_OK)` | Show whether `<cmd>` is a built-in or its `$PATH` binary |
| `jobs` | `waitpid(..., WNOHANG)` | List running background jobs with PGID |
| `fg [%n]` | `tcsetpgrp()` + `kill(..., SIGCONT)` + `waitpid()` | Bring a background job to the foreground |
| `history` | Circular buffer | Show recent commands (re-run with `!!`, `!n`, `!prefix`) |
| `exit [n]` | `exit(n)` | Terminate the shell with status `n` (default: `$?`) |

### Operators, Variables & External Commands

Any Linux command on `$PATH` works, along with POSIX operators and variables:

```bash
user@minishell:~/mini-shell$ ls src | wc -l
user@minishell:~/mini-shell$ echo "hello world" > out.txt && cat < out.txt
user@minishell:~/mini-shell$ false || echo "previous exited with $?"
user@minishell:~/mini-shell$ export LAB="OS Lab" ; echo "$LAB (PID=$$)"
user@minishell:~/mini-shell$ sleep 5 &
user@minishell:~/mini-shell$ jobs
user@minishell:~/mini-shell$ fg
user@minishell:~/mini-shell$ history
user@minishell:~/mini-shell$ badcommand         # → command not found (exit 127)
```

### Live `strace` Demo (for Teacher Presentation)

Show the actual Linux kernel system calls executed by `./minishell`:

```bash
strace -f -e trace=fork,clone,execve,wait4,pipe,pipe2,dup2 ./minishell
```

---

## 🌐 Web Interface (Teacher Demonstration Dashboard)

A modern, responsive browser-based dashboard designed for demonstrating the project to university instructors.

### Architecture Pipeline:
```
Browser UI (http://127.0.0.1:8080)
       │  HTTP JSON POST /api/run
       ▼
Flask Backend (web/app.py — 127.0.0.1:8080)
       │  Standard Input/Output Pipes (shell=False)
       ▼
Existing C Binary (./minishell)
       │  C shell_loop() → parse_line()
       ▼
POSIX System Calls in C
fork() ──► Child: execvp() ──► Linux Program
         Parent: waitpid() ──► Synchronizes Output
       │
Cleaned Output returned to Browser Terminal
```

### Quick Web Launch (Any PC — Auto-Setup + Offline Ready):
- **Windows (WSL2) One-Click:** Double-click **`start_lab.bat`** in `mini-shell/` — auto-checks WSL2, installs missing Python deps (`.venv`) on first run, builds `./minishell`, starts Flask, and opens `http://127.0.0.1:8080`.
- **Any Linux / WSL2 / macOS PC (One Command):**
  ```bash
  git clone https://github.com/ekraislam/os_mini_shell_project.git
  cd os_mini_shell_project
  ./start_lab.sh
  ```
  On first run, `setup.sh` checks required tools (`gcc`, `make`, `python3`, `bc`, `awk`), creates `.venv` and installs `web/requirements.txt`, and compiles `./minishell` natively for that machine. After the first setup, it runs **100% offline**.
- **Manual Launch:**
  ```bash
  ./setup.sh && .venv/bin/python web/app.py
  ```
Open **`http://127.0.0.1:8080`** in your browser.

Detailed guides:
- [WEB_SETUP.md](WEB_SETUP.md) — Complete setup and security details
- [WEB_DEMO_GUIDE.md](WEB_DEMO_GUIDE.md) — Step-by-step teacher demo & oral defense script

---

## ⚙️ System Calls Used

| System Call  | File         | Purpose |
|---|---|---|
| `fork()` | `shell.c` | Create a child process for every pipeline stage |
| `execvp()` | `shell.c` | Replace the child with the requested program (`$PATH` lookup) |
| `waitpid()` | `shell.c`, `jobs.c` | Synchronize foreground pipelines (`WEXITSTATUS`) & reap background jobs (`WNOHANG`) |
| `pipe()` / `dup2()` / `dup()` | `shell.c` | Chain multi-command pipelines and wire/restore `<`, `>`, `>>` descriptors |
| `open()` | `shell.c` | Open files for redirection (`O_RDONLY`, `O_TRUNC`, `O_APPEND`) and `/dev/null` for bg stdin |
| `sigaction()` / `signal()` | `shell.c` | Catch `SIGINT` in shell (without `SA_RESTART`) while keeping foreground children interruptible |
| `setpgid()` / `tcsetpgrp()` / `kill()` | `shell.c`, `jobs.c` | Isolate background jobs into separate process groups and transfer terminal control on `fg` |
| `chdir()` / `getcwd()` | `builtins.c` | Change (`cd` / `cd -`) and query (`pwd`) the shell's working directory |
| `setenv()` / `unsetenv()` / `getenv()` | `builtins.c`, `parser.c` | Manage and expand `$VAR`, `$HOME`, `$PWD`, `$OLDPWD`, `$PATH` |
| `access()` | `builtins.c` | Resolve executables on `$PATH` for `type` |
| `_exit()` | `shell.c` | Terminate child after `execvp` failure (`127`/`126`) without double-flushing buffers |

---

## 🗂️ Module Responsibilities

| File | Role |
|---|---|
| `main.c` | Calls `shell_init()`, prints welcome banner, starts `shell_loop()` |
| `shell.c` | REPL loop, `sigaction` signal handling, coloured TTY prompt, `execute_pipeline()` |
| `parser.c` | `parse_line()` — quote-aware lexer, `$VAR`/`$?`/`$$`/`~` expansion, pipes & `;`/`&&`/`||` |
| `builtins.c` | `help`, `exit`, `pwd`, `cd`, `export`, `unset`, `type`; `is_builtin()`; `run_builtin()` |
| `jobs.c` | Background job table, `jobs_reap()` (`[n] Done`), `jobs`, `fg` |
| `history.c` | Circular-buffer history (`history`, `!!`, `!n`, `!prefix`) without external libraries |
| `shell.h` | Constants, `ShellCommand` / `Pipeline` structs, global state, and function prototypes |
| `Makefile` | GCC compilation of all `.c` files (`make`, `make run`, `make test`, `make clean`) |

---

## 🚫 Out of Scope (Intentional)

| Feature | Reason omitted |
|---|---|
| Wildcard glob expansion (`*.c`) in C shell | Covered via Bash in the OS Lab Studio |
| `Ctrl+Z` job suspension (`SIGTSTP`) & `bg` | Terminal job-stop handling kept simple; `&`, `jobs`, `fg` demonstrate job control cleanly |
| Arrow-key line editing (`readline`) | Zero external library dependencies (pure C99 + POSIX) |

---

## 📚 Learning Objectives

1. Understand the REPL (Read → Evaluate → Print → Loop) shell model.
2. Use `fork()`, `execvp()`, `waitpid()`, `chdir()`, `getcwd()`.
3. Understand why `cd` must be a built-in (parent-process directory change).
4. Understand why `_exit()` is safer than `exit()` in the child process.
5. Organise a multi-file C project with a header and Makefile.
6. Handle errors gracefully without crashing the shell.

---

## 👥 Authors

> *Operating Systems Lab — November 2026*

---

## 📄 License

This project is for **educational purposes only**.

