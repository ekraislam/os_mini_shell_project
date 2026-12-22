# 🎓 Mini Shell Web Demonstration Guide for University Teachers

This guide provides a structured walkthrough for demonstrating the **Mini Shell Operating Systems Lab Project** to your course instructor using both the **Interactive Web Dashboard** and the **Native C Terminal**.

---

## 🎯 Presentation Objectives

When presenting to your teacher, emphasize these core learning achievements:
1. **Low-level C Implementation:** The shell is written in standard C99 using POSIX system calls.
2. **True Process Architecture:** External commands are executed using `fork()`, `execvp()`, and `waitpid()`.
3. **Parent vs Child Responsibilities:** Explaining why built-ins like `cd` must execute inside the parent process.
4. **Clean Web Integration:** The web interface is purely a demonstration dashboard—the actual execution engine is the compiled C `minishell` executable.

---

## 🖥️ Demo Walkthrough (5-Minute Script)

### Part 1: Project Overview & Architecture (1 Minute)

1. Open the dashboard at `http://127.0.0.1:8080`.
2. Point out the **Header Status Pill**:
   - `C Shell Connected` confirms the backend has located the compiled C `./minishell` executable.
3. Show the **Live C Execution Trace** panel on the right:
   - Run `pwd`, `ls -l`, and `cat README.md | wc -l` on the left to watch the right-hand trace switch dynamically from `Parent Built-in (No fork)` -> `Fork + Exec Child` -> `POSIX Pipeline (pipe/dup2/fork/execvp/waitpid)`.

---

### Part 2: Demonstrating Built-in Commands (1 Minute)

Click the Quick Command buttons or type manually into the web terminal:

1. **Click `help`**:
   - Displays the command table printed by `builtin_help()`.
   - *Teacher Talking Point:* "Help is implemented in `builtins.c` without calling `fork()`. It executes immediately in the shell process."
2. **Click `pwd`**:
   - Shows the current working directory via POSIX `getcwd()`.

---

### Part 3: Demonstrating External Commands via System Calls (2 Minutes)

Demonstrate that external Linux programs are executed by the C shell via `fork()` + `execvp()`:

1. **Click `ls` & `ls -l`**:
   - The C shell parses the arguments (`argv = {"ls", "-l", NULL}`) and calls `execvp("ls", argv)`.
2. **Click `date`**:
   - Outputs current system date/time.
3. **Click `whoami`**:
   - Demonstrates process environment retrieval.
4. **Click `echo Hello from Mini Shell`**:
   - Demonstrates multi-argument passing to `execvp()`.
5. **Click `cat README.md`**:
   - Demonstrates reading file contents through an external program.

*Teacher Talking Point:*
> "Notice that `ls`, `date`, `whoami`, and `cat` are **not** hardcoded functions in C. The C shell forks a child process and calls `execvp()`, searching `$PATH` just like standard Linux shells (Bash/Zsh)."

---

### Part 4: Security & Error Handling (30 Seconds)

Demonstrate how invalid commands and security boundaries are enforced:

1. **Type quoted arguments, pipes, or redirection in the web terminal**:
   - Click `echo "..."`, `pipe | wc -l` (`cat README.md | wc -l`), or run `echo "Phase 3" > note.txt` followed by `cat < note.txt`.
   - Demonstrates C99 parsing & execution (`parse_line()`, `pipe()`, `dup2()`, `open()`).
2. **Type an invalid command (e.g. `badcommand`)**:
   - The C shell attempts `execvp()`, reports `command not found`, and exits the child with `_exit(127)`.
   - The shell recovers gracefully and prompts again without crashing.
3. **Type a blocked command (e.g. `sudo apt update` or `python script.py`)**:
   - The web security layer rejects unauthorized commands with `Blocked: ...`.

---

### Part 5: 70-Experiment OS Lab Studio Walkthrough (2 Minutes)

Switch to the **Linux OS Lab Studio** tab in the navbar:
1. Show all **70 experiments** (`11` Linux Commands, `32` Shell Scripting including all `OS_Lab_Ex_03`/`04` Lab Tasks & Exercises, `27` Shell Algorithms executed in GNU Bash).
2. Open **`PROG-01` (FCFS)** or **`PROG-13` (FIFO Page Replacement)**:
   - Click **Run** (`Ctrl+Enter`) to execute the verified GNU Bash implementation live in Ubuntu (while `Original Manual` keeps the manual's original C/Bash listing in read-only comparison mode).
   - Switch console tab to **`Visual`** to display the live **CPU Gantt Chart** or **Page Frame Matrix**.
   - Click **`Viva Q&A`** for tailored oral-defense questions and **`Lab Report`** to export a clean printable PDF report.

---

### Part 6: Explaining Built-in `cd` (Native Terminal Demonstration)

Show the notice card in the web UI and open the native Linux terminal to demonstrate `cd`:

```bash
cd mini-shell
./minishell
```

In the terminal:
```bash
minishell> pwd
minishell> cd /tmp
minishell> pwd
minishell> cd
minishell> pwd
minishell> exit
```

*Crucial Oral Defense Answer for Teachers:*
> **Teacher:** *"Why does `cd` have to be a built-in command? Why can't it run through `fork()` and `execvp()` like `ls`?"*
>
> **Your Answer:** *"Because `chdir()` changes the working directory of the process that calls it. If `cd` were executed in a child process via `fork()`, only that child process's directory would change. As soon as the child finishes and terminates, the parent shell process would still be in the exact same directory. Therefore, `cd` must be executed directly within the parent shell process."*

---

## 📊 Summary Table for Q&A

| Question | Answer |
|---|---|
| **What language is the shell written in?** | C99 standard using POSIX APIs (`unistd.h`, `sys/types.h`, `sys/wait.h`). |
| **How does `parse_line()` work?** | It performs quote-aware lexing (`'...'`, `"..."`, escapes), expands `$VAR`/`$?`/`$$`/`~`, splits command chains (`;`, `&&`, `\|\|`, `&`), and parses pipes (`\|`) and redirections (`<`, `>`, `>>`) into `Pipeline` / `ShellCommand` structs with `NULL`-terminated `args[]` for `execvp()`. |
| **Why `_exit()` instead of `exit()` in the child?** | If `execvp()` fails, `_exit()` terminates immediately without flushing stdio buffers inherited from the parent process, avoiding duplicate buffer flushes. |
| **Why `waitpid()` instead of `wait()`?** | `waitpid(pid, ...)` targets the exact child process created by `fork()`, ensuring deterministic synchronization. |
| **Does the web interface execute shell commands via Python?** | **No.** Python Flask only passes the command string to the standard input of `./minishell`. All process creation and program execution occurs in C via `fork()` and `execvp()`. |
