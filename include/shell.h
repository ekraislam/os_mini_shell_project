/*
 * shell.h — Shared declarations for Mini Shell
 *
 * This header file is included by all source modules.
 * It defines constants, structures, global state, and function prototypes
 * used across the C99/POSIX shell implementation.
 */

#ifndef SHELL_H
#define SHELL_H

#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif

/* ─── Standard library & POSIX includes ─────────────────────────────────── */
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

/* ─── Constants ──────────────────────────────────────────────────────────── */
#define MAX_INPUT_LEN  1024          /* Maximum length of one input line      */
#define MAX_ARGS       64            /* Maximum arguments per pipeline stage  */
#define MAX_PIPE_CMDS  16            /* Maximum commands chained with '|'     */
#define MAX_PIPELINES  16            /* Pipelines per line (; && || &)        */
#define MAX_JOBS       32            /* Background jobs tracked at once       */
#define HISTORY_MAX    100           /* Commands remembered by 'history'      */
#define TOK_BUF_LEN    (MAX_INPUT_LEN * 4) /* Room for $VAR expansion         */
#define SHELL_PROMPT   "minishell> " /* Plain prompt (non-interactive mode)   */

/* ANSI colours — only used when stdin/stdout are a real terminal */
#define CLR_RESET  "\033[0m"
#define CLR_RED    "\033[1;31m"
#define CLR_GREEN  "\033[1;32m"
#define CLR_BLUE   "\033[1;34m"
#define CLR_CYAN   "\033[1;36m"

/* ─── Data Structures ────────────────────────────────────────────────────── */

/*
 * ShellCommand — A single stage inside a pipeline.
 * Holds argv[] tokens plus optional '<' input and '>' / '>>' output files.
 */
typedef struct {
    char *args[MAX_ARGS];
    char *input_file;
    char *output_file;
    int   append_out;
} ShellCommand;

/* How a pipeline is connected to the pipeline that follows it. */
typedef enum {
    LINK_END = 0,   /* last pipeline on the line            */
    LINK_SEQ,       /* ';' or '&'  → always run the next    */
    LINK_AND,       /* '&&'        → run next only if OK    */
    LINK_OR         /* '||'        → run next only if FAIL  */
} LinkOp;

/*
 * Pipeline — 1..N commands joined by '|', optionally run in background.
 * A single input line may contain several pipelines: "a | b && c ; d &".
 */
typedef struct {
    ShellCommand cmds[MAX_PIPE_CMDS];
    int          num_cmds;
    int          background;
    LinkOp       link;
} Pipeline;

/* ─── Global shell state (defined in shell.c) ────────────────────────────── */
extern int   g_last_status;   /* exit status of last command  ($?)        */
extern int   g_interactive;   /* 1 when attached to a terminal            */
extern int   g_in_child;      /* 1 inside a forked child process          */
extern pid_t g_shell_pgid;    /* process group of the shell itself        */

/* ─── Function prototypes ────────────────────────────────────────────────── */

/* shell.c — REPL loop, signals, pipelines, redirection */
void shell_init(void);
void shell_loop(void);
int  execute_pipeline(ShellCommand *cmds, int num_cmds, int background);
int  wait_for_pids(const pid_t *pids, int n);
int  status_from_wait(int wstatus);

/* parser.c — Quote-aware tokenizer, $VAR expansion, pipeline parser */
int parse_line(const char *input, Pipeline *pls, int *num_pls,
               char *tok_buf, size_t buf_size);

/* builtins.c — Built-in command handlers (return exit status) */
int is_builtin(const char *cmd);
int run_builtin(char **args);
int builtin_help(void);
int builtin_exit(char **args);
int builtin_pwd(void);
int builtin_cd(char **args);
int builtin_export(char **args);
int builtin_unset(char **args);
int builtin_type(char **args);

/* jobs.c — Background job table */
int  jobs_add(pid_t pgid, const pid_t *pids, int npids,
              const ShellCommand *cmds, int num_cmds);
void jobs_reap(void);
int  jobs_print(void);
int  jobs_foreground(const char *spec);

/* history.c — Command history */
void history_add(const char *line);
int  history_print(void);
int  history_expand(const char *line, char *out, size_t out_size);

#endif /* SHELL_H */
