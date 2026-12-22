/*
 * jobs.c — Background job table (jobs / fg / "[n] Done" notifications)
 *
 * Every pipeline started with '&' is recorded here together with its
 * process-group ID and the PIDs of all its stages.  Before each prompt the
 * shell calls jobs_reap(), which uses non-blocking waitpid(WNOHANG) to
 * collect finished children (preventing zombie processes) and prints a
 * Bash-style "[n]  Done   command" line when an entire job has finished.
 */

#include "../include/shell.h"

#define JOB_CMD_LEN 256

typedef struct {
    int   used;
    int   id;                       /* job number shown as [id]           */
    pid_t pgid;                     /* process group of the pipeline      */
    pid_t pids[MAX_PIPE_CMDS];
    int   done[MAX_PIPE_CMDS];      /* 1 once that stage has been reaped  */
    int   npids;
    int   status;                   /* exit status of the last stage      */
    char  cmd[JOB_CMD_LEN];         /* human-readable command text        */
} Job;

static Job g_jobs[MAX_JOBS];

/* Append src to dst safely (dst has capacity cap). */
static void append(char *dst, size_t cap, const char *src)
{
    size_t len = strlen(dst);
    if (len + 1 >= cap) {
        return;
    }
    snprintf(dst + len, cap - len, "%s", src);
}

/* Rebuild a readable command string such as "sleep 5 | wc -l > out.txt". */
static void describe(char *out, size_t cap, const ShellCommand *cmds, int n)
{
    out[0] = '\0';
    for (int i = 0; i < n; i++) {
        if (i > 0) append(out, cap, " | ");
        for (int a = 0; cmds[i].args[a] != NULL; a++) {
            if (a > 0) append(out, cap, " ");
            append(out, cap, cmds[i].args[a]);
        }
        if (cmds[i].input_file)  { append(out, cap, " < ");  append(out, cap, cmds[i].input_file); }
        if (cmds[i].output_file) {
            append(out, cap, cmds[i].append_out ? " >> " : " > ");
            append(out, cap, cmds[i].output_file);
        }
    }
}

/*
 * jobs_add — Register a new background job.
 * Returns the job number (>= 1), or 0 if the table is full.
 */
int jobs_add(pid_t pgid, const pid_t *pids, int npids,
             const ShellCommand *cmds, int num_cmds)
{
    int max_id = 0;
    for (int i = 0; i < MAX_JOBS; i++) {
        if (g_jobs[i].used && g_jobs[i].id > max_id) {
            max_id = g_jobs[i].id;
        }
    }

    for (int i = 0; i < MAX_JOBS; i++) {
        if (!g_jobs[i].used) {
            Job *j = &g_jobs[i];
            memset(j, 0, sizeof(*j));
            j->used  = 1;
            j->id    = max_id + 1;
            j->pgid  = pgid;
            j->npids = npids;
            for (int k = 0; k < npids; k++) {
                j->pids[k] = pids[k];
            }
            describe(j->cmd, sizeof(j->cmd), cmds, num_cmds);
            return j->id;
        }
    }
    return 0;
}

/* Mark pid as finished in whichever job owns it. */
static void mark_done(pid_t pid, int wstatus)
{
    for (int i = 0; i < MAX_JOBS; i++) {
        Job *j = &g_jobs[i];
        if (!j->used) continue;
        for (int k = 0; k < j->npids; k++) {
            if (j->pids[k] == pid) {
                j->done[k] = 1;
                if (k == j->npids - 1) {
                    j->status = status_from_wait(wstatus);
                }
                return;
            }
        }
    }
}

static int job_finished(const Job *j)
{
    for (int k = 0; k < j->npids; k++) {
        if (!j->done[k]) return 0;
    }
    return 1;
}

/*
 * jobs_reap — Collect every terminated child without blocking and print a
 * notification for each job that has completely finished.
 */
void jobs_reap(void)
{
    int   wstatus;
    pid_t pid;

    while ((pid = waitpid(-1, &wstatus, WNOHANG)) > 0) {
        mark_done(pid, wstatus);
    }

    for (int i = 0; i < MAX_JOBS; i++) {
        Job *j = &g_jobs[i];
        if (j->used && job_finished(j)) {
            if (j->status == 0) {
                printf("[%d]   Done                    %s\n", j->id, j->cmd);
            } else {
                printf("[%d]   Exit %-3d                %s\n", j->id, j->status, j->cmd);
            }
            j->used = 0;
        }
    }
    fflush(stdout);
}

/* jobs — list running background jobs. */
int jobs_print(void)
{
    if (!g_in_child) {
        jobs_reap();
    }
    for (int i = 0; i < MAX_JOBS; i++) {
        Job *j = &g_jobs[i];
        if (j->used) {
            printf("[%d]   Running   pgid=%d   %s &\n", j->id, (int)j->pgid, j->cmd);
        }
    }
    return 0;
}

/*
 * fg [%n] — Bring a background job to the foreground and wait for it.
 * Without an argument the most recently started job is used.
 */
int jobs_foreground(const char *spec)
{
    Job *target = NULL;

    if (g_in_child) {
        fprintf(stderr, "fg: no job control in this context\n");
        return 1;
    }

    jobs_reap();

    if (spec == NULL) {
        for (int i = 0; i < MAX_JOBS; i++) {
            if (g_jobs[i].used && (target == NULL || g_jobs[i].id > target->id)) {
                target = &g_jobs[i];
            }
        }
        if (target == NULL) {
            fprintf(stderr, "fg: current: no such job\n");
            return 1;
        }
    } else {
        const char *p = (spec[0] == '%') ? spec + 1 : spec;
        char *end = NULL;
        long  id  = strtol(p, &end, 10);
        if (*p == '\0' || *end != '\0') {
            fprintf(stderr, "fg: %s: invalid job specification\n", spec);
            return 1;
        }
        for (int i = 0; i < MAX_JOBS; i++) {
            if (g_jobs[i].used && g_jobs[i].id == id) {
                target = &g_jobs[i];
            }
        }
        if (target == NULL) {
            fprintf(stderr, "fg: %s: no such job\n", spec);
            return 1;
        }
    }

    printf("%s\n", target->cmd);
    fflush(stdout);

    /* Hand the terminal to the job so Ctrl+C reaches it, then take it back */
    int gave_tty = 0;
    if (g_interactive && tcsetpgrp(STDIN_FILENO, target->pgid) == 0) {
        gave_tty = 1;
    }
    kill(-target->pgid, SIGCONT);

    int status = 0;
    for (int k = 0; k < target->npids; k++) {
        if (target->done[k]) continue;
        int   wstatus = 0;
        pid_t r;
        while ((r = waitpid(target->pids[k], &wstatus, 0)) == -1 && errno == EINTR) {
        }
        if (r > 0 && k == target->npids - 1) {
            status = status_from_wait(wstatus);
        }
        if (r > 0 && WIFSIGNALED(wstatus) && WTERMSIG(wstatus) == SIGINT) {
            printf("\n");
        }
    }
    if (target->done[target->npids - 1]) {
        status = target->status;
    }

    if (gave_tty) {
        tcsetpgrp(STDIN_FILENO, g_shell_pgid);
    }
    target->used = 0;
    return status;
}
