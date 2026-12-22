# Design Notes — Mini Shell Using C
## Final Architecture (Phases 1–3, C99/POSIX + 70-Experiment OS Lab Studio)

---

## REPL Architecture

The shell follows a classic **REPL** (Read → Evaluate → Print → Loop) design:

```
START
  │
  ▼
main()  →  print welcome banner  →  shell_loop()
                                         │
              ┌──────────────────────────┘
              │
              ▼  (loop forever)
         ┌────────────────────────────────────────────┐
         │  1. printf(SHELL_PROMPT) + fflush()        │
         │  2. fgets(input, MAX_INPUT_LEN, stdin)      │
         │       NULL → EOF / Ctrl-D → break & exit   │
         │  3. strip trailing '\n' via strcspn         │
         │  4. skip if input[0] == '\0' (blank line)  │
         │  5. parse_input() → args[], argc           │
         │  6. skip if argc == 0 (whitespace only)    │
         │  7a. is_builtin(args[0])?                   │
         │        YES → run_builtin(args)              │  builtins.c
         │        NO  → execute_external(args)         │  shell.c
         └────────────────────────────────────────────┘
              │
              ▼
           EXIT  (exit command or EOF)
```

---

## execute_external() — fork / execvp / waitpid

```
execute_external(args)
        │
        ├── fork()
        │      │
        │      ├─ pid < 0  →  perror("minishell: fork")  →  return
        │      │
        │      ├─ pid == 0  (CHILD)
        │      │       execvp(args[0], args)
        │      │           success  →  child is replaced; never returns here
        │      │           failure  →  fprintf + perror + _exit(EXIT_FAILURE)
        │      │
        │      └─ pid > 0  (PARENT)
        │              waitpid(pid, NULL, 0)
        │                  failure  →  perror("minishell: waitpid")
        │              return  →  shell_loop() shows prompt again
        │
        └── (shell continues)
```

---

## Why `cd` Must Be a Built-in

`chdir()` changes the working directory of the **calling process** only.  
If `cd` ran inside a child process (after `fork()`), only that child's directory
would change. The parent shell would remain in its original directory. Therefore,
`cd` must call `chdir()` directly inside the shell process — it is a built-in.

---

## Why `_exit()` and Not `exit()` in the Child

After `fork()`, the child inherits the parent's stdio file-descriptor table and
any unflushed buffers. Calling `exit()` in the child flushes those inherited
buffers, which can produce duplicate output in the terminal. `_exit()` terminates
the child immediately without flushing inherited buffers, so only the parent's
buffers are flushed when the parent eventually calls `exit()`.

---

## Module Dependency

```
main.c
  ├── shell_init()           [shell.c]    → isatty(), sigaction(SIGINT)
  └── shell_loop()           [shell.c]
        ├── jobs_reap()      [jobs.c]     → waitpid(-1, &st, WNOHANG)
        ├── history_expand() [history.c]  → !!, !n, !prefix
        ├── parse_line()     [parser.c]   → quotes, $VAR/$?/$$/~, | < > >> & ; && ||
        ├── is_builtin()     [builtins.c]
        ├── run_builtin()    [builtins.c]
        │     ├── builtin_help / exit / pwd / cd (cd -)
        │     ├── builtin_export / unset / type
        │     ├── jobs_print / jobs_foreground [jobs.c]
        │     └── history_print                [history.c]
        └── execute_pipeline() [shell.c]
              ├── pipe() / dup2() / open()
              ├── fork() + setpgid() (background isolation)
              ├── execvp() / _exit(127/126)  (child only)
              └── wait_for_pids()            (parent only)

shell.h  ←  included by all six .c files
```

---

## Error Handling Strategy

| Error condition | Handling |
|---|---|
| `fork()` returns `< 0` | `perror("minishell: fork")` → return; loop continues |
| `execvp()` returns (failure) | `fprintf` + `perror` → `_exit(EXIT_FAILURE)` in child |
| `waitpid()` returns `−1` | `perror("minishell: waitpid")` → loop continues |
| `chdir()` failure | `snprintf` prefix + `perror` → stay in current directory |
| `getcwd()` failure | `perror("pwd")` |
| `getenv("HOME")` returns NULL | `fprintf(stderr, …)` → return without calling chdir |
| Empty input / blank line | `continue` — re-show prompt; no error |
| EOF / Ctrl-D | `break` → shell exits cleanly |
| Too many arguments | Warning printed; extra args ignored; NULL sentinel still set |
| Unknown command | `execvp` fails → error shown; shell continues |

---

## Pipeline, Redirection, Job Control & Signal Architecture

```
parse_line(input, pls, &num_pls, tok_buf, buf_size)
   ├── Lexes quotes ('...', "..."), backslash escapes, and expands $VAR, ${VAR}, $?, $$, ~
   ├── Splits list operators ';', '&&', '||', '&' into Pipeline stages
   ├── Splits '|', '<', '>', '>>' per stage and rejects malformed syntax cleanly
   │
   └── execute_pipeline(cmds, num_cmds, background)
          ├── sigaction(SIGINT) without SA_RESTART in parent; SIG_DFL restored in children
          ├── setpgid(0, pgid) isolates background pipelines from terminal Ctrl+C
          ├── pipe() chains stage i stdout -> stage i+1 stdin
          ├── apply_redirection(): open() + dup2() for <, >, >> (also works for parent built-ins)
          ├── fork() + execvp() per stage (_exit(127) on ENOENT, _exit(126) otherwise)
          └── wait_for_pids() captures WEXITSTATUS for $?; background jobs tracked in jobs.c
```

---

## Constants (shell.h)

| Constant | Value | Purpose |
|---|---|---|
| `MAX_INPUT_LEN` | 1024 | Maximum bytes in one input line |
| `MAX_ARGS` | 64 | Maximum tokens per pipeline stage |
| `MAX_PIPE_CMDS` | 16 | Maximum chained commands per `\|` pipeline |
| `MAX_PIPELINES` | 16 | Maximum pipelines per line (`;`, `&&`, `\|\|`, `&`) |
| `MAX_JOBS` | 32 | Maximum simultaneous background jobs tracked |
| `HISTORY_MAX` | 100 | Circular-buffer command history size |
| `TOK_BUF_LEN` | 4096 | Internal expanded token buffer |
| `SHELL_PROMPT` | `"minishell> "` | Plain non-interactive prompt string |

---

## Compiler Flags

```makefile
CFLAGS = -Wall -Wextra -std=c99 -pedantic -g
```

| Flag | Effect |
|---|---|
| `-Wall` | Enable most common warnings |
| `-Wextra` | Enable extra warnings (unused vars, missing return, etc.) |
| `-std=c99` | Enforce C99 standard |
| `-pedantic` | Reject non-standard extensions |
| `-g` | Include debug symbols for GDB |

---

## Web Studio Safety & Design Boundaries

| Area | Status |
|---|---|
| Command allowlist + quote-aware pipeline/redirection checks | Enforced (`web/app.py`) |
| Bounded `cd` confined inside `demo_sandbox/` | Implemented (`is_relative_to`) |
| Isolated per-experiment Linux compilation/execution | Implemented (`web/lab_runner.py`) |
| Live Gantt Charts, Memory Bars, Page Matrix, Viva Q&A, Lab Report | Implemented (`web/static/js/app.js`) |
| Circular-buffer history (`history`, `!!`, `!n`), `$VAR`/`$?`/`$$` expansion, `jobs`/`fg` | Implemented in pure C99/POSIX (`history.c`, `parser.c`, `jobs.c`) |
| Wildcard globs (`*.c`) & arrow-key editing (`readline`) | Intentionally out of scope (zero external dependencies) |

