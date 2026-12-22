/*
 * shell.c — Main shell loop, pipelines, I/O redirection, signals, and execution
 *
 * Implements the full REPL (Read -> Evaluate -> Print -> Loop) cycle:
 *   1. Reap finished background jobs with non-blocking waitpid(WNOHANG)
 *      and report "[n] Done" for each completed job.
 *   2. Display the prompt (coloured user@minishell:cwd when on a terminal).
 *   3. Read a line from stdin (handling EOF, Ctrl+C and over-long lines).
 *   4. Expand history references (!!, !n, !prefix) and record the line.
 *   5. Parse quotes, $VAR, redirection (<, >, >>), pipes (|), and the
 *      list operators ';', '&&', '||', '&'.
 *   6. Run foreground built-ins directly in the parent process
 *      (with temporary redirection), everything else via
 *      pipe() + fork() + dup2() + execvp() + waitpid().
 *
 * Signal / process-group policy:
 *   - The shell ignores SIGTSTP, SIGTTOU, SIGTTIN and catches SIGINT with a
 *     handler, so Ctrl+C never kills the shell itself.
 *   - Foreground children restore default signals, so Ctrl+C stops them.
 *   - Background pipelines are placed in their own process group with
 *     setpgid(), so a Ctrl+C typed at the terminal never reaches them.
 */

#include "../include/shell.h"

/* ─── Global shell state ─────────────────────────────────────────────────── */
int   g_last_status = 0;
int   g_interactive = 0;
int   g_in_child    = 0;
pid_t g_shell_pgid  = 0;

static volatile sig_atomic_t g_got_sigint = 0;

/* SIGINT handler for the parent shell: just remember that it happened. */
static void on_sigint(int sig)
{
    (void)sig;
    g_got_sigint = 1;
}

/*
 * shell_init — Detect interactive mode and install signal dispositions.
 * sigaction() is used WITHOUT SA_RESTART so that a blocking fgets() is
 * interrupted by Ctrl+C and the shell can redraw a fresh prompt.
 */
void shell_init(void)
{
    struct sigaction sa;

    g_interactive = isatty(STDIN_FILENO) && isatty(STDOUT_FILENO);
    g_shell_pgid  = getpgrp();

    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = on_sigint;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = 0;
    sigaction(SIGINT, &sa, NULL);

    signal(SIGQUIT, SIG_IGN);
    signal(SIGTSTP, SIG_IGN);
    signal(SIGTTOU, SIG_IGN);
    signal(SIGTTIN, SIG_IGN);
}

/* Restore default signal handling inside a freshly forked child. */
static void reset_child_signals(void)
{
    signal(SIGINT,  SIG_DFL);
    signal(SIGQUIT, SIG_DFL);
    signal(SIGTTOU, SIG_DFL);
    signal(SIGTTIN, SIG_DFL);
    /* SIGTSTP stays ignored: Ctrl+Z job suspension is out of scope. */
}

/*
 * status_from_wait — Convert a raw waitpid() status into a shell exit code.
 *   normal exit      → WEXITSTATUS (0..255)
 *   killed by signal → 128 + signal number (same convention as Bash)
 */
int status_from_wait(int wstatus)
{
    if (WIFEXITED(wstatus)) {
        return WEXITSTATUS(wstatus);
    }
    if (WIFSIGNALED(wstatus)) {
        return 128 + WTERMSIG(wstatus);
    }
    return 1;
}

/*
 * wait_for_pids — Block until every pid has terminated (retrying on EINTR).
 * Returns the exit status of the LAST pid (the pipeline's status).
 */
int wait_for_pids(const pid_t *pids, int n)
{
    int last = 0;

    for (int i = 0; i < n; i++) {
        int wstatus = 0;
        pid_t r;
        while ((r = waitpid(pids[i], &wstatus, 0)) == -1 && errno == EINTR) {
            /* interrupted by Ctrl+C — the child receives it too; keep waiting */
        }
        if (r == -1) {
            if (errno != ECHILD) {
                perror("minishell: waitpid");
            }
            continue;
        }
        if (i == n - 1) {
            last = status_from_wait(wstatus);
        }
        if (WIFSIGNALED(wstatus) && WTERMSIG(wstatus) == SIGINT) {
            g_got_sigint = 1;    /* print a newline after ^C like Bash */
        }
    }
    return last;
}

/*
 * apply_redirection — Wire optional '<', '>', and '>>' file descriptors.
 * Returns 0 on success, -1 on file error (with message printed).
 */
static int apply_redirection(const ShellCommand *cmd)
{
    if (cmd->input_file != NULL) {
        int fd_in = open(cmd->input_file, O_RDONLY);
        if (fd_in < 0) {
            fprintf(stderr, "minishell: %s: %s\n", cmd->input_file, strerror(errno));
            return -1;
        }
        if (dup2(fd_in, STDIN_FILENO) < 0) {
            perror("minishell: dup2");
            close(fd_in);
            return -1;
        }
        close(fd_in);
    }

    if (cmd->output_file != NULL) {
        int flags  = O_WRONLY | O_CREAT | (cmd->append_out ? O_APPEND : O_TRUNC);
        int fd_out = open(cmd->output_file, flags, 0644);
        if (fd_out < 0) {
            fprintf(stderr, "minishell: %s: %s\n", cmd->output_file, strerror(errno));
            return -1;
        }
        if (dup2(fd_out, STDOUT_FILENO) < 0) {
            perror("minishell: dup2");
            close(fd_out);
            return -1;
        }
        close(fd_out);
    }

    return 0;
}

/*
 * run_builtin_in_parent — Execute a built-in inside the shell process,
 * temporarily redirecting stdin/stdout if requested, then restoring them.
 * This lets "cd dir > log.txt" still change the shell's own directory.
 */
static int run_builtin_in_parent(ShellCommand *cmd)
{
    int saved_in  = -1;
    int saved_out = -1;
    int status;

    if (cmd->input_file == NULL && cmd->output_file == NULL) {
        return run_builtin(cmd->args);
    }

    fflush(stdout);
    saved_in  = dup(STDIN_FILENO);
    saved_out = dup(STDOUT_FILENO);

    if (apply_redirection(cmd) != 0) {
        status = 1;
    } else {
        status = run_builtin(cmd->args);
    }

    fflush(stdout);
    if (saved_in  >= 0) { dup2(saved_in,  STDIN_FILENO);  close(saved_in);  }
    if (saved_out >= 0) { dup2(saved_out, STDOUT_FILENO); close(saved_out); }
    return status;
}

/* Terminate and reap children already forked when a later fork()/pipe() fails. */
static void abort_pipeline(pid_t *pids, int count)
{
    for (int j = 0; j < count; j++) {
        kill(pids[j], SIGTERM);
    }
    wait_for_pids(pids, count);
}

/*
 * execute_pipeline — Execute 1..N chained commands connected via POSIX pipes.
 * Supports redirection on any stage and background execution ('&').
 * Returns the exit status of the last stage (0 for a started background job).
 */
int execute_pipeline(ShellCommand *cmds, int num_cmds, int background)
{
    pid_t pids[MAX_PIPE_CMDS];
    pid_t pgid = 0;
    int   prev_read_fd = -1;

    if (num_cmds <= 0) {
        return 0;
    }

    fflush(stdout);   /* never let a child inherit unflushed parent output */

    for (int i = 0; i < num_cmds; i++) {
        int curr_pipe[2] = {-1, -1};
        int has_next = (i < num_cmds - 1);

        if (has_next && pipe(curr_pipe) == -1) {
            perror("minishell: pipe");
            if (prev_read_fd != -1) close(prev_read_fd);
            abort_pipeline(pids, i);
            return 1;
        }

        pid_t pid = fork();
        if (pid < 0) {
            perror("minishell: fork");
            if (prev_read_fd != -1) close(prev_read_fd);
            if (curr_pipe[0] != -1) close(curr_pipe[0]);
            if (curr_pipe[1] != -1) close(curr_pipe[1]);
            abort_pipeline(pids, i);
            return 1;
        }

        if (pid == 0) {
            /* ───────────── CHILD PROCESS ───────────── */
            g_in_child = 1;
            reset_child_signals();

            /* Background jobs get their own process group (immune to ^C) */
            if (background) {
                setpgid(0, pgid);   /* pgid==0 → become leader of new group */
            }

            if (prev_read_fd != -1) {
                if (dup2(prev_read_fd, STDIN_FILENO) < 0) {
                    perror("minishell: dup2");
                    _exit(EXIT_FAILURE);
                }
                close(prev_read_fd);
            } else if (background && cmds[i].input_file == NULL) {
                /* Background job must not steal keyboard input from the shell */
                int devnull = open("/dev/null", O_RDONLY);
                if (devnull >= 0) {
                    dup2(devnull, STDIN_FILENO);
                    close(devnull);
                }
            }

            if (has_next) {
                close(curr_pipe[0]);
                if (dup2(curr_pipe[1], STDOUT_FILENO) < 0) {
                    perror("minishell: dup2");
                    _exit(EXIT_FAILURE);
                }
                close(curr_pipe[1]);
            }

            if (apply_redirection(&cmds[i]) != 0) {
                _exit(EXIT_FAILURE);
            }

            if (is_builtin(cmds[i].args[0])) {
                int st = run_builtin(cmds[i].args);
                fflush(stdout);
                _exit(st);
            }

            execvp(cmds[i].args[0], cmds[i].args);

            /* execvp() only returns on failure */
            if (errno == ENOENT) {
                fprintf(stderr, "minishell: %s: command not found\n", cmds[i].args[0]);
                _exit(127);
            }
            fprintf(stderr, "minishell: %s: %s\n", cmds[i].args[0], strerror(errno));
            _exit(126);
        }

        /* ───────────── PARENT PROCESS ───────────── */
        pids[i] = pid;
        if (background) {
            if (pgid == 0) {
                pgid = pid;
            }
            setpgid(pid, pgid);   /* also done in child: avoids a race */
        }

        if (prev_read_fd != -1) {
            close(prev_read_fd);
        }
        if (has_next) {
            close(curr_pipe[1]);
            prev_read_fd = curr_pipe[0];
        } else {
            prev_read_fd = -1;
        }
    }

    if (background) {
        int id = jobs_add(pgid, pids, num_cmds, cmds, num_cmds);
        if (id > 0) {
            printf("[%d] %d\n", id, (int)pids[num_cmds - 1]);
        } else {
            printf("[bg] %d (job table full — not tracked)\n", (int)pids[num_cmds - 1]);
        }
        fflush(stdout);
        return 0;
    }

    return wait_for_pids(pids, num_cmds);
}

/*
 * print_prompt — Plain "minishell> " when driven by a pipe (web dashboard,
 * scripted tests); coloured "user@minishell:~/dir$ " on a real terminal.
 */
static void print_prompt(void)
{
    if (!g_interactive) {
        printf(SHELL_PROMPT);
        fflush(stdout);
        return;
    }

    char        cwd[MAX_INPUT_LEN];
    const char *user = getenv("USER");
    const char *home = getenv("HOME");
    const char *shown = cwd;
    char        tilde[MAX_INPUT_LEN + 2];

    if (getcwd(cwd, sizeof(cwd)) == NULL) {
        strcpy(cwd, "?");
    }
    if (home != NULL && home[0] != '\0') {
        size_t hl = strlen(home);
        if (strncmp(cwd, home, hl) == 0 && (cwd[hl] == '/' || cwd[hl] == '\0')) {
            snprintf(tilde, sizeof(tilde), "~%s", cwd + hl);
            shown = tilde;
        }
    }

    if (g_last_status != 0) {
        printf(CLR_RED "[%d] " CLR_RESET, g_last_status);
    }
    printf(CLR_GREEN "%s@minishell" CLR_RESET ":" CLR_BLUE "%s" CLR_RESET "$ ",
           user ? user : "user", shown);
    fflush(stdout);
}

/*
 * read_line — Read one line into buf. Returns:
 *   1  line read          0  EOF          -1  interrupted / line rejected
 */
static int read_line(char *buf, size_t size)
{
    errno = 0;
    if (fgets(buf, (int)size, stdin) == NULL) {
        if (feof(stdin)) {
            return 0;
        }
        clearerr(stdin);
        if (errno == EINTR || g_got_sigint) {
            g_got_sigint = 0;
            printf("\n");
            g_last_status = 130;
            return -1;
        }
        return 0;
    }

    /* Over-long line: discard the remainder instead of running it */
    if (strchr(buf, '\n') == NULL && !feof(stdin)) {
        int c;
        while ((c = getchar()) != '\n' && c != EOF) {
            /* drop */
        }
        fprintf(stderr, "minishell: input line too long (max %zu characters)\n",
                size - 2);
        g_last_status = 1;
        return -1;
    }

    buf[strcspn(buf, "\r\n")] = '\0';
    return 1;
}

/* run_pipeline — Decide between in-parent built-in and fork/exec. */
static int run_pipeline(Pipeline *pl)
{
    if (pl->num_cmds == 1 && !pl->background && is_builtin(pl->cmds[0].args[0])) {
        return run_builtin_in_parent(&pl->cmds[0]);
    }
    return execute_pipeline(pl->cmds, pl->num_cmds, pl->background);
}

void shell_loop(void)
{
    char            input[MAX_INPUT_LEN];
    char            expanded[MAX_INPUT_LEN];
    static char     tok_buf[TOK_BUF_LEN];
    static Pipeline pls[MAX_PIPELINES];
    int             num_pls = 0;

    while (1) {
        jobs_reap();          /* report "[n] Done ..." for finished jobs */
        print_prompt();

        int r = read_line(input, sizeof(input));
        if (r == 0) {         /* Ctrl+D / end of piped input */
            printf("\n");
            break;
        }
        if (r < 0) {
            continue;
        }

        /* Skip blank lines */
        size_t skip = strspn(input, " \t");
        if (input[skip] == '\0') {
            continue;
        }

        /* History expansion (!!, !n, !prefix) */
        int h = history_expand(input, expanded, sizeof(expanded));
        if (h < 0) {
            g_last_status = 1;
            continue;
        }
        if (h > 0) {
            printf("%s\n", expanded);     /* echo the expanded command */
        }
        history_add(expanded);

        if (parse_line(expanded, pls, &num_pls, tok_buf, sizeof(tok_buf)) != 0) {
            g_last_status = 2;            /* Bash uses 2 for syntax errors */
            continue;
        }

        /* Run each pipeline, honouring ';', '&&', '||' and '&' */
        int run_next = 1;
        for (int i = 0; i < num_pls; i++) {
            if (run_next) {
                g_last_status = run_pipeline(&pls[i]);
            }
            if (g_got_sigint) {           /* child was killed by ^C */
                g_got_sigint = 0;
                printf("\n");
                break;                    /* abandon the rest of the line */
            }
            switch (pls[i].link) {
            case LINK_AND: run_next = (g_last_status == 0); break;
            case LINK_OR:  run_next = (g_last_status != 0); break;
            default:       run_next = 1;                    break;
            }
        }
    }
}
