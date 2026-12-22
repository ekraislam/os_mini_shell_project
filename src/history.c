/*
 * history.c — Command history without any external library
 *
 * Stores the last HISTORY_MAX command lines in a circular buffer.
 *   history        list remembered commands with their numbers
 *   !!             repeat the previous command
 *   !n             repeat command number n
 *   !prefix        repeat the most recent command starting with "prefix"
 */

#include "../include/shell.h"

static char g_hist[HISTORY_MAX][MAX_INPUT_LEN];
static int  g_hist_total = 0;   /* commands ever added (numbering starts at 1) */

/* Return the stored line for absolute number n, or NULL if forgotten. */
static const char *history_get(int n)
{
    if (n < 1 || n > g_hist_total || n <= g_hist_total - HISTORY_MAX) {
        return NULL;
    }
    return g_hist[(n - 1) % HISTORY_MAX];
}

void history_add(const char *line)
{
    snprintf(g_hist[g_hist_total % HISTORY_MAX], MAX_INPUT_LEN, "%s", line);
    g_hist_total++;
}

int history_print(void)
{
    int first = g_hist_total - HISTORY_MAX + 1;
    if (first < 1) first = 1;
    for (int n = first; n <= g_hist_total; n++) {
        printf("%5d  %s\n", n, history_get(n));
    }
    return 0;
}

/*
 * history_expand — If the line starts with '!', replace the first word by
 * the referenced history entry.  Returns:
 *   0  no expansion (line copied unchanged)
 *   1  expansion performed
 *  -1  event not found (error printed)
 */
int history_expand(const char *line, char *out, size_t out_size)
{
    const char *p = line + strspn(line, " \t");

    if (p[0] != '!' || p[1] == '\0' || p[1] == ' ' || p[1] == '\t' || p[1] == '=') {
        snprintf(out, out_size, "%s", line);
        return 0;
    }

    /* Split "!word rest-of-line" */
    size_t      wlen = strcspn(p + 1, " \t");
    const char *rest = p + 1 + wlen;
    char        word[MAX_INPUT_LEN];
    const char *found = NULL;

    snprintf(word, sizeof(word), "%.*s", (int)wlen, p + 1);

    if (strcmp(word, "!") == 0) {                       /* !! */
        found = history_get(g_hist_total);
    } else if (isdigit((unsigned char)word[0]) || word[0] == '-') {
        int n = atoi(word);                             /* !n or !-n */
        if (n < 0) n = g_hist_total + 1 + n;
        found = history_get(n);
    } else {                                            /* !prefix */
        for (int n = g_hist_total; n >= 1 && n > g_hist_total - HISTORY_MAX; n--) {
            const char *h = history_get(n);
            if (h != NULL && strncmp(h, word, wlen) == 0) {
                found = h;
                break;
            }
        }
    }

    if (found == NULL) {
        fprintf(stderr, "minishell: !%s: event not found\n", word);
        return -1;
    }

    if ((size_t)snprintf(out, out_size, "%s%s", found, rest) >= out_size) {
        fprintf(stderr, "minishell: history expansion too long\n");
        return -1;
    }
    return 1;
}
