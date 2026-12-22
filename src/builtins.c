/*
 * builtins.c — Built-in command implementations
 *
 * Built-in commands are executed directly inside the shell process
 * (not in a child process).  This is essential for commands that must
 * change the shell's own state — most importantly 'cd', which must call
 * chdir() in the parent process.  If 'cd' ran in a child, only that
 * child's working directory would change; the parent shell would stay
 * where it was.  The same reasoning applies to export/unset (environment
 * of the shell), exit (terminating the shell) and the job/history table.
 *
 * Every built-in returns an exit status (0 = success) that becomes $?.
 */

#include "../include/shell.h"

/* ─── Built-in name table ────────────────────────────────────────────────── */

static const char *builtin_names[] = {
    "help", "exit", "pwd", "cd",
    "export", "unset", "type",
    "jobs", "fg", "history",
    NULL   /* sentinel — is_builtin() relies on it */
};

/* ─── Dispatcher functions ───────────────────────────────────────────────── */

int is_builtin(const char *cmd)
{
    if (cmd == NULL) {
        return 0;
    }
    for (int i = 0; builtin_names[i] != NULL; i++) {
        if (strcmp(cmd, builtin_names[i]) == 0) {
            return 1;
        }
    }
    return 0;
}

int run_builtin(char **args)
{
    const char *c = args[0];

    if (strcmp(c, "help") == 0)    return builtin_help();
    if (strcmp(c, "exit") == 0)    return builtin_exit(args);
    if (strcmp(c, "pwd") == 0)     return builtin_pwd();
    if (strcmp(c, "cd") == 0)      return builtin_cd(args);
    if (strcmp(c, "export") == 0)  return builtin_export(args);
    if (strcmp(c, "unset") == 0)   return builtin_unset(args);
    if (strcmp(c, "type") == 0)    return builtin_type(args);
    if (strcmp(c, "jobs") == 0)    return jobs_print();
    if (strcmp(c, "fg") == 0)      return jobs_foreground(args[1]);
    if (strcmp(c, "history") == 0) return history_print();
    return 1;
}

/* ─── Individual built-in implementations ────────────────────────────────── */

int builtin_help(void)
{
    printf("╔══════════════════════════════════════════════════════╗\n");
    printf("║           Mini Shell — Command Reference             ║\n");
    printf("╠══════════════════════════════════════════════════════╣\n");
    printf("║  BUILT-IN COMMANDS (run inside the shell)            ║\n");
    printf("║  help            Show this help message              ║\n");
    printf("║  pwd             Print current working directory     ║\n");
    printf("║  cd <dir>        Change directory (cd, cd ~, cd -)   ║\n");
    printf("║  export N=V      Set an environment variable         ║\n");
    printf("║  unset N         Remove an environment variable      ║\n");
    printf("║  type <cmd>      Show if cmd is built-in or external ║\n");
    printf("║  jobs            List background jobs                ║\n");
    printf("║  fg [%%n]         Bring a background job to front     ║\n");
    printf("║  history         Show command history (!!, !n)       ║\n");
    printf("║  exit [n]        Exit the shell with status n        ║\n");
    printf("╠══════════════════════════════════════════════════════╣\n");
    printf("║  EXTERNAL COMMANDS (run via fork + execvp)           ║\n");
    printf("║  ls, cat, echo, mkdir, touch, rm, date, whoami, ...  ║\n");
    printf("╠══════════════════════════════════════════════════════╣\n");
    printf("║  SHELL OPERATORS                                     ║\n");
    printf("║  cmd1 | cmd2     Pipe stdout of cmd1 to cmd2 stdin   ║\n");
    printf("║  cmd < file      Redirect stdin from file            ║\n");
    printf("║  cmd > file      Redirect stdout (overwrite)         ║\n");
    printf("║  cmd >> file     Redirect stdout (append)            ║\n");
    printf("║  cmd &           Run command in background           ║\n");
    printf("║  a ; b           Run a, then b                       ║\n");
    printf("║  a && b          Run b only if a succeeds            ║\n");
    printf("║  a || b          Run b only if a fails               ║\n");
    printf("║  $VAR  $?  $$    Variable, last status, shell PID    ║\n");
    printf("╚══════════════════════════════════════════════════════╝\n");
    return 0;
}

/*
 * builtin_exit — exit [n]
 * Without n, the shell exits with the status of the last command.
 */
int builtin_exit(char **args)
{
    int code = g_last_status;

    if (args[1] != NULL) {
        char *end = NULL;
        long  v   = strtol(args[1], &end, 10);
        if (*args[1] == '\0' || *end != '\0') {
            fprintf(stderr, "exit: %s: numeric argument required\n", args[1]);
            code = 2;
        } else {
            code = (int)(v & 0xFF);
        }
    }

    if (!g_in_child) {
        printf("Goodbye! Exiting Mini Shell.\n");
        fflush(stdout);
        exit(code);
    }
    fflush(stdout);
    _exit(code);
}

/* builtin_pwd — getcwd() wrapper. */
int builtin_pwd(void)
{
    char cwd[MAX_INPUT_LEN];

    if (getcwd(cwd, sizeof(cwd)) != NULL) {
        printf("%s\n", cwd);
        return 0;
    }
    perror("pwd");
    return 1;
}

/*
 * builtin_cd — Change the current working directory with chdir().
 *   cd          → $HOME
 *   cd -        → previous directory ($OLDPWD), printed like Bash
 *   cd <path>   → <path>
 * PWD and OLDPWD are kept up to date with setenv().
 */
int builtin_cd(char **args)
{
    const char *path;
    char        old[MAX_INPUT_LEN];
    char        now[MAX_INPUT_LEN];
    int         print_dir = 0;

    if (args[1] != NULL && args[2] != NULL) {
        fprintf(stderr, "cd: too many arguments\n");
        return 1;
    }

    if (args[1] == NULL) {
        path = getenv("HOME");
        if (path == NULL) {
            fprintf(stderr, "cd: HOME not set\n");
            return 1;
        }
    } else if (strcmp(args[1], "-") == 0) {
        path = getenv("OLDPWD");
        if (path == NULL) {
            fprintf(stderr, "cd: OLDPWD not set\n");
            return 1;
        }
        print_dir = 1;
    } else {
        path = args[1];
    }

    if (getcwd(old, sizeof(old)) == NULL) {
        old[0] = '\0';
    }

    if (chdir(path) != 0) {
        fprintf(stderr, "cd: %s: %s\n", path, strerror(errno));
        return 1;
    }

    if (old[0] != '\0') {
        setenv("OLDPWD", old, 1);
    }
    if (getcwd(now, sizeof(now)) != NULL) {
        setenv("PWD", now, 1);
        if (print_dir) {
            printf("%s\n", now);
        }
    }
    return 0;
}

/* export NAME=value [...]   or   export   (list environment) */
int builtin_export(char **args)
{
    extern char **environ;
    int status = 0;

    if (args[1] == NULL) {
        for (char **e = environ; *e != NULL; e++) {
            printf("export %s\n", *e);
        }
        return 0;
    }

    for (int i = 1; args[i] != NULL; i++) {
        char  name[256];
        char *eq  = strchr(args[i], '=');
        size_t nl = eq ? (size_t)(eq - args[i]) : strlen(args[i]);

        if (nl == 0 || nl >= sizeof(name) ||
            !(isalpha((unsigned char)args[i][0]) || args[i][0] == '_')) {
            fprintf(stderr, "export: '%s': not a valid identifier\n", args[i]);
            status = 1;
            continue;
        }
        memcpy(name, args[i], nl);
        name[nl] = '\0';

        int valid = 1;
        for (size_t k = 0; k < nl; k++) {
            if (!(isalnum((unsigned char)name[k]) || name[k] == '_')) {
                valid = 0;
            }
        }
        if (!valid) {
            fprintf(stderr, "export: '%s': not a valid identifier\n", args[i]);
            status = 1;
            continue;
        }

        if (eq != NULL) {
            setenv(name, eq + 1, 1);
        } else if (getenv(name) == NULL) {
            setenv(name, "", 1);
        }
    }
    return status;
}

/* unset NAME [...] */
int builtin_unset(char **args)
{
    for (int i = 1; args[i] != NULL; i++) {
        unsetenv(args[i]);
    }
    return 0;
}

/*
 * type <cmd> — Explain how the shell would run a command:
 * as a built-in (no fork) or as an external program found on $PATH.
 */
int builtin_type(char **args)
{
    int status = 0;

    if (args[1] == NULL) {
        fprintf(stderr, "type: usage: type name [name ...]\n");
        return 1;
    }

    for (int i = 1; args[i] != NULL; i++) {
        const char *name = args[i];

        if (is_builtin(name)) {
            printf("%s is a shell builtin\n", name);
            continue;
        }
        if (strchr(name, '/') != NULL) {
            if (access(name, X_OK) == 0) {
                printf("%s is %s\n", name, name);
            } else {
                fprintf(stderr, "type: %s: not found\n", name);
                status = 1;
            }
            continue;
        }

        const char *path = getenv("PATH");
        char        dirs[4096];
        int         found = 0;

        snprintf(dirs, sizeof(dirs), "%s", path ? path : "/usr/bin:/bin");
        for (char *d = strtok(dirs, ":"); d != NULL; d = strtok(NULL, ":")) {
            char full[MAX_INPUT_LEN];
            snprintf(full, sizeof(full), "%s/%s", *d ? d : ".", name);
            if (access(full, X_OK) == 0) {
                printf("%s is %s\n", name, full);
                found = 1;
                break;
            }
        }
        if (!found) {
            fprintf(stderr, "type: %s: not found\n", name);
            status = 1;
        }
    }
    return status;
}
