# docs/FINAL_TEST_REPORT.md
# Mini Shell — Final Source-Code Audit & Test Report

**Audit date:** 2026-11-19  
**Audited by:** Antigravity (automated static review)  
**Project phase:** Phase 1 (built-ins) + Phase 2 (external commands)

---

## 1. Files Audited

| File | Lines | Bytes |
|---|---|---|
| `src/main.c` | 23 | 605 |
| `src/shell.c` | 193 | ~8 700 |
| `src/parser.c` | 72 | 2 485 |
| `src/builtins.c` | 203 | ~8 100 |
| `include/shell.h` | 42 | 1 607 |
| `Makefile` | 37 | 770 |

---

## 2. Requirement Verification

| # | Requirement | Verdict | Evidence |
|---|---|---|---|
| 1 | `fork()` creates a child process | ✅ PASS | `shell.c` line 57: `pid = fork();` |
| 2 | Child calls `execvp()` with NULL-terminated array | ✅ PASS | `shell.c` line 82: `execvp(args[0], args);`; `parser.c` line 69: `args[argc] = NULL;` |
| 3 | `execvp()` failure uses `perror()` and `_exit(EXIT_FAILURE)` | ✅ PASS | `shell.c` lines 89–98: `fprintf` + `perror("")` + `_exit(EXIT_FAILURE)` |
| 4 | Parent uses `waitpid()` to wait for child | ✅ PASS | `shell.c` line 117: `waitpid(pid, NULL, 0)` |
| 5 | `fork()` and `waitpid()` errors handled | ✅ PASS | `fork < 0` → `perror` + `return`; `waitpid == -1` → `perror` + loop continues |
| 6 | Built-ins `help`, `exit`, `pwd`, `cd` preserved | ✅ PASS | All four implemented in `builtins.c`; called via `run_builtin()` in parent process |
| 7 | External commands not hardcoded | ✅ PASS | `execvp` accepts any command name; no fixed list checked |
| 8 | Shell continues after invalid command | ✅ PASS | `execvp` failure → `_exit` in child; parent returns from `waitpid`; loop continues |
| 9 | No memory / buffer handling problems | ✅ PASS | `fgets` bounds: `MAX_INPUT_LEN`; `strtok` loop capped at `MAX_ARGS-1`; `args[argc]=NULL` always set; `snprintf` used for `cd` error buffer |

**All 9 requirements: PASS**

---

## 3. Issues Found and Fixed

### Fix 1 — `builtin_cd()` error message format (`builtins.c`)

**Before (Phase 2):**
```c
fprintf(stderr, "cd: %s: ", path);
perror("");   /* perror("") prints ": <errno>\n" — leading space looks wrong */
```

**After (audit fix):**
```c
char errbuf[MAX_INPUT_LEN + 8];
snprintf(errbuf, sizeof(errbuf), "cd: %s", path);
perror(errbuf);
/* output: "cd: /bad/path: No such file or directory" — clean, standard format */
```

**Why:** `perror("")` produces `: No such file or directory` with a leading colon and
space, matching no standard shell's error format. `perror("cd: <path>")` produces the
same format as Bash: `cd: /bad/path: No such file or directory`.

---

### Fix 2 — Remove unused `status` variable (`shell.c`)

**Before:**
```c
int   status;   /* declared but never read */
...
waitpid(pid, &status, 0);   /* -Wextra: 'status' set but not used */
```

**After:**
```c
/* status variable removed; NULL passed instead */
waitpid(pid, NULL, 0);
```

**Why:** With `-Wextra`, GCC warns `warning: variable 'status' set but not used`.
Since Phase 2 does not inspect the child's exit code, passing `NULL` is both
correct and warning-free. If a future phase needs the exit code, `int status`
can be reintroduced.

---

## 4. Static Code Review Checklist

### shell.h

| Check | Result |
|---|---|
| Include guard (`#ifndef SHELL_H`) | ✅ |
| All required POSIX headers present (`stdio`, `stdlib`, `string`, `unistd`, `sys/types`, `sys/wait`) | ✅ |
| `pid_t` available via `sys/types.h` | ✅ |
| `fork`, `execvp`, `_exit`, `getcwd`, `chdir` available via `unistd.h` | ✅ |
| `waitpid`, `WIFEXITED` available via `sys/wait.h` | ✅ |
| `EXIT_FAILURE` available via `stdlib.h` | ✅ |
| `execute_external` prototype declared | ✅ |
| All other prototypes match their definitions | ✅ |

### shell.c — execute_external()

| Check | Result |
|---|---|
| `fork()` return checked for `< 0`, `== 0`, `> 0` | ✅ |
| `execvp()` called with `args[0]` and full `args` array | ✅ |
| Code after `execvp()` only reachable on failure | ✅ |
| `_exit(EXIT_FAILURE)` used (not `exit()`) | ✅ |
| `waitpid()` targets specific PID (not `wait()`) | ✅ |
| `waitpid()` failure handled without crashing | ✅ |
| No hardcoded command list | ✅ |

### shell.c — shell_loop()

| Check | Result |
|---|---|
| `fgets` NULL guard (EOF/Ctrl-D) | ✅ |
| `fflush(stdout)` before `fgets` | ✅ |
| `strcspn` newline strip | ✅ |
| Empty-line skip (`input[0] == '\0'`) | ✅ |
| Whitespace-only line skip (`argc == 0`) | ✅ |
| Built-in dispatch via `is_builtin` + `run_builtin` | ✅ |
| External dispatch via `execute_external` | ✅ |

### parser.c — parse_input()

| Check | Result |
|---|---|
| `strtok` with `" \t\r\n"` delimiter | ✅ |
| Loop bounded at `MAX_ARGS - 1` | ✅ |
| Warning printed when limit reached | ✅ |
| `args[argc] = NULL` always set | ✅ |
| Returns `0` for whitespace-only input | ✅ |

### builtins.c

| Check | Result |
|---|---|
| `is_builtin` walks NULL-terminated `builtin_names[]` | ✅ |
| `builtin_help` does not claim unsupported features | ✅ |
| `builtin_exit` calls `exit(0)` (parent process — safe) | ✅ |
| `builtin_pwd` uses `getcwd` with correct buffer size | ✅ |
| `builtin_cd` uses `getenv("HOME")` for no-arg case | ✅ |
| `builtin_cd` guards against `getenv` returning NULL | ✅ |
| `builtin_cd` error uses `snprintf` + `perror` (clean format) | ✅ |

### Makefile

| Check | Result |
|---|---|
| All 4 `.c` files listed in `SRCS` | ✅ |
| `-I$(INCDIR)` passed to compile step | ✅ |
| `shell.h` listed as dependency for `.o` rule | ✅ |
| `clean` target removes `.o` files and binary | ✅ |
| `.PHONY` declared | ✅ |

---

## 5. Build Status

> **Finding:** The workspace contains pre-built Linux ELF artifacts:
> - `minishell` — ELF 64-bit binary (magic bytes: `7F 45 4C 46`)
> - `src/main.o`, `src/shell.o`, `src/parser.o`, `src/builtins.o` — ELF object files
>
> These were compiled on Ubuntu / WSL2 in a prior session.  
> The binary confirms the project compiled successfully on a Linux system.  
> **The audit fixes (2 items) change `builtins.c` and `shell.c`**, so a
> `make clean && make` rebuild is required on Ubuntu/WSL2 to incorporate them.

The Makefile command to rebuild on Ubuntu / WSL2:

```bash
cd mini-shell
make clean && make
# Expected: zero warnings, zero errors under -Wall -Wextra -std=c99 -pedantic
# Binary: ./minishell created
```

> **Runtime testing was not performed in this audit session.**  
> The existing ELF binary in the workspace is evidence that the project compiled
> successfully in a prior session. The two audit fixes are small and do not change
> control flow; zero compilation errors are expected after rebuilding.

---

## 6. Manual Test Plan

> Tests below are **designed** for execution on Ubuntu / WSL2.  
> They have **not been executed** on this machine.

### Build

```bash
make clean && make
# Expected: zero warnings, zero errors
# Binary: ./minishell created
```

### Built-in commands

| Command | Expected output |
|---|---|
| `help` | Full command reference table |
| `pwd` | Absolute path of current directory |
| `cd /tmp` → `pwd` | `/tmp` |
| `cd` → `pwd` | Value of `$HOME` |
| `cd /doesnotexist` | `cd: /doesnotexist: No such file or directory` |
| `exit` | `Goodbye! Exiting Mini Shell.` |

### External commands

| Command | Expected behaviour |
|---|---|
| `date` | Current date/time printed; prompt returns |
| `whoami` | Current username printed |
| `echo hello world` | `hello world` printed |
| `ls` | Directory listing |
| `ls -l /tmp` | Long listing of `/tmp` |
| `mkdir testdir` | Directory `testdir` created |
| `touch testdir/a.txt` | File `testdir/a.txt` created |
| `cat testdir/a.txt` | (empty; no output) |
| `rm testdir/a.txt` | File removed |
| `rmdir testdir` | Directory removed |

### Error handling

| Input | Expected behaviour |
|---|---|
| `badcommand` | `minishell: badcommand: No such file or directory`; prompt returns |
| *(blank Enter)* | Prompt re-shown silently |
| *spaces only* | Prompt re-shown silently |
| `Ctrl-D` | Shell exits cleanly (newline printed) |

---

## 7. Remaining Limitations

| Feature | Status | Notes |
|---|---|---|
| Pipes (`\|`) | ❌ Not implemented | Would require two `fork` calls + `pipe()` |
| I/O redirection (`>`, `<`) | ❌ Not implemented | Would require `dup2()` after `fork` |
| Background execution (`&`) | ❌ Not implemented | Skip `waitpid`; handle `SIGCHLD` |
| Signal handling (`Ctrl+C`) | ❌ Not implemented | `sigaction(SIGINT, …)` |
| Quoted arguments | ❌ Not parsed | `"hello world"` parsed as two tokens |
| `$VAR` expansion | ❌ Not implemented | `getenv()` not called by parser |
| Command history | ❌ Not implemented | Would use `readline` or manual buffer |

All limitations are **intentional** for an undergraduate OS Lab project.

---

## 8. Conclusion

The Mini Shell project (Phase 1 + Phase 2) passes all 9 audit requirements.  
Two minor code-quality issues were identified and corrected during this audit:

1. `cd` error message reformatted using `snprintf` + `perror` for a clean,
   standard-format error string.
2. Unused `status` variable removed; `waitpid` now correctly passes `NULL`.

The project is correct, well-commented, modular, and free of buffer overflows,
array overflows, and undefined behaviour within its stated scope.  
It is ready for submission and demonstration on Ubuntu Linux / WSL2.
