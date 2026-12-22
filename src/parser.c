/*
 * parser.c — Quote-aware lexer, variable expansion, and command-line parser
 *
 * Grammar (simplified POSIX shell):
 *
 *   line     := pipeline ( (';' | '&' | '&&' | '||') pipeline )* [ ';' | '&' ]
 *   pipeline := command ( '|' command )*
 *   command  := word ( word | '<' word | '>' word | '>>' word )*
 *
 * Lexer features:
 *   - Whitespace separation with single ('...') and double ("...") quotes
 *   - Backslash escapes outside single quotes
 *   - Expansion of $NAME, ${NAME}, $? (last exit status) and $$ (shell PID)
 *     outside single quotes; a leading unquoted '~' expands to $HOME
 *   - Operators recognised even without surrounding spaces
 *   - Clear syntax error reporting without crashing on malformed input
 */

#include "../include/shell.h"

#define MAX_TOKENS 256

typedef enum {
    TOK_WORD = 0,
    TOK_PIPE,     /* |  */
    TOK_IN,       /* <  */
    TOK_OUT,      /* >  */
    TOK_APPEND,   /* >> */
    TOK_BG,       /* &  */
    TOK_SEMI,     /* ;  */
    TOK_AND,      /* && */
    TOK_OR        /* || */
} TokenKind;

typedef struct {
    char      *text;
    TokenKind  kind;
} Token;

/* ─── Small helpers for writing into the token buffer ───────────────────── */

typedef struct {
    char   *buf;
    size_t  size;
    size_t  pos;
    int     overflow;
} OutBuf;

static void out_char(OutBuf *o, char c)
{
    if (o->pos + 1 >= o->size) {
        o->overflow = 1;
        return;
    }
    o->buf[o->pos++] = c;
}

static void out_str(OutBuf *o, const char *s)
{
    while (s != NULL && *s != '\0') {
        out_char(o, *s++);
    }
}

/*
 * expand_dollar — Called with input[*pos] == '$'.
 * Appends the expanded value to the output buffer and advances *pos.
 */
static void expand_dollar(const char *input, size_t len, size_t *pos, OutBuf *o)
{
    size_t p = *pos + 1;              /* character after '$' */
    char   name[128];
    size_t n = 0;

    if (p < len && input[p] == '?') {           /* $?  → last exit status */
        char num[16];
        snprintf(num, sizeof(num), "%d", g_last_status);
        out_str(o, num);
        *pos = p + 1;
        return;
    }
    if (p < len && input[p] == '$') {           /* $$  → shell PID */
        char num[16];
        snprintf(num, sizeof(num), "%d", (int)getpid());
        out_str(o, num);
        *pos = p + 1;
        return;
    }
    if (p < len && input[p] == '{') {           /* ${NAME} */
        size_t q = p + 1;
        while (q < len && input[q] != '}' && n < sizeof(name) - 1) {
            name[n++] = input[q++];
        }
        if (q < len && input[q] == '}') {
            name[n] = '\0';
            out_str(o, getenv(name));
            *pos = q + 1;
            return;
        }
        out_char(o, '$');                       /* malformed → literal '$' */
        *pos = *pos + 1;
        return;
    }
    while (p < len && (isalnum((unsigned char)input[p]) || input[p] == '_') &&
           n < sizeof(name) - 1) {
        name[n++] = input[p++];
    }
    if (n == 0) {                               /* lone '$' stays literal */
        out_char(o, '$');
        *pos = *pos + 1;
        return;
    }
    name[n] = '\0';
    out_str(o, getenv(name));
    *pos = p;
}

static int is_space(char c)
{
    return c == ' ' || c == '\t' || c == '\r' || c == '\n';
}

static int is_operator_char(char c)
{
    return c == '|' || c == '<' || c == '>' || c == '&' || c == ';';
}

/*
 * tokenize_line — Lex raw input into tokens stored inside tok_buf.
 * Returns token count (>= 0), or -1 on lexical error (e.g. unclosed quote).
 */
static int tokenize_line(const char *input, Token *tokens, int max_tokens,
                         char *tok_buf, size_t buf_size)
{
    size_t pos = 0;
    size_t len = strlen(input);
    int    count = 0;
    OutBuf o = { tok_buf, buf_size, 0, 0 };

    while (pos < len) {
        while (pos < len && is_space(input[pos])) {
            pos++;
        }
        if (pos >= len) {
            break;
        }
        if (count >= max_tokens - 1) {
            fprintf(stderr, "minishell: error: too many tokens in command line.\n");
            return -1;
        }

        /* ── Unquoted operators ── */
        char c  = input[pos];
        char c2 = (pos + 1 < len) ? input[pos + 1] : '\0';
        if (c == '|' && c2 == '|') { tokens[count].text = "||"; tokens[count].kind = TOK_OR;     count++; pos += 2; continue; }
        if (c == '&' && c2 == '&') { tokens[count].text = "&&"; tokens[count].kind = TOK_AND;    count++; pos += 2; continue; }
        if (c == '>' && c2 == '>') { tokens[count].text = ">>"; tokens[count].kind = TOK_APPEND; count++; pos += 2; continue; }
        if (c == '|') { tokens[count].text = "|"; tokens[count].kind = TOK_PIPE; count++; pos++; continue; }
        if (c == '<') { tokens[count].text = "<"; tokens[count].kind = TOK_IN;   count++; pos++; continue; }
        if (c == '>') { tokens[count].text = ">"; tokens[count].kind = TOK_OUT;  count++; pos++; continue; }
        if (c == '&') { tokens[count].text = "&"; tokens[count].kind = TOK_BG;   count++; pos++; continue; }
        if (c == ';') { tokens[count].text = ";"; tokens[count].kind = TOK_SEMI; count++; pos++; continue; }

        /* ── Word token (supports mixed quoting like foo"bar baz") ── */
        size_t start     = o.pos;
        int    was_quoted = 0;
        char   quote      = '\0';

        /* Tilde expansion: leading unquoted '~' or '~/' */
        if (input[pos] == '~' &&
            (pos + 1 >= len || input[pos + 1] == '/' || is_space(input[pos + 1]) ||
             is_operator_char(input[pos + 1]))) {
            const char *home = getenv("HOME");
            if (home != NULL) {
                out_str(&o, home);
                pos++;
            }
        }

        while (pos < len) {
            c = input[pos];

            if (quote == '\0') {
                if (is_space(c) || is_operator_char(c)) {
                    break;
                }
                if (c == '\'' || c == '"') {
                    quote = c;
                    was_quoted = 1;
                    pos++;
                    continue;
                }
                if (c == '$') {
                    expand_dollar(input, len, &pos, &o);
                    continue;
                }
                if (c == '\\' && pos + 1 < len) {
                    pos++;
                    c = input[pos];
                    was_quoted = 1;
                }
            } else if (quote == '\'') {
                if (c == '\'') {
                    quote = '\0';
                    pos++;
                    continue;
                }
            } else { /* inside "..." */
                if (c == '"') {
                    quote = '\0';
                    pos++;
                    continue;
                }
                if (c == '$') {
                    expand_dollar(input, len, &pos, &o);
                    continue;
                }
                if (c == '\\' && pos + 1 < len &&
                    (input[pos + 1] == '"' || input[pos + 1] == '\\' ||
                     input[pos + 1] == '$')) {
                    pos++;
                    c = input[pos];
                }
            }

            out_char(&o, c);
            pos++;
        }

        if (quote != '\0') {
            fprintf(stderr, "minishell: syntax error: unclosed %c quote.\n", quote);
            return -1;
        }

        out_char(&o, '\0');
        if (o.overflow) {
            fprintf(stderr, "minishell: error: command exceeds token buffer.\n");
            return -1;
        }

        /* An unquoted word that expanded to nothing (e.g. $UNSET) disappears */
        if (!was_quoted && tok_buf[start] == '\0') {
            continue;
        }

        tokens[count].text = &tok_buf[start];
        tokens[count].kind = TOK_WORD;
        count++;
    }

    return count;
}

static int is_separator(TokenKind k)
{
    return k == TOK_SEMI || k == TOK_BG || k == TOK_AND || k == TOK_OR;
}

/*
 * parse_line — Build an array of Pipelines from one raw input line.
 *
 * Returns:
 *   0 on success (*num_pls may be 0 for empty input)
 *  -1 on syntax error (diagnostic already printed to stderr)
 */
int parse_line(const char *input, Pipeline *pls, int *num_pls,
               char *tok_buf, size_t buf_size)
{
    Token tokens[MAX_TOKENS];
    int   ntok = tokenize_line(input, tokens, MAX_TOKENS, tok_buf, buf_size);

    *num_pls = 0;
    if (ntok < 0) {
        return -1;
    }
    if (ntok == 0) {
        return 0;
    }

    int pl_idx  = 0;
    int cmd_idx = 0;
    int arg_idx = 0;
    Pipeline *pl = &pls[0];
    memset(pl, 0, sizeof(*pl));

    for (int i = 0; i < ntok; i++) {
        TokenKind k = tokens[i].kind;

        if (is_separator(k)) {
            if (arg_idx == 0) {
                fprintf(stderr, "minishell: syntax error near unexpected token '%s'.\n",
                        tokens[i].text);
                return -1;
            }
            pl->cmds[cmd_idx].args[arg_idx] = NULL;
            pl->num_cmds   = cmd_idx + 1;
            pl->background = (k == TOK_BG);
            pl->link       = (k == TOK_AND) ? LINK_AND :
                             (k == TOK_OR)  ? LINK_OR  : LINK_SEQ;
            pl_idx++;

            /* Trailing ';' or '&' simply ends the line */
            if (i == ntok - 1 && (k == TOK_SEMI || k == TOK_BG)) {
                pl->link = LINK_END;
                *num_pls = pl_idx;
                return 0;
            }
            if (i == ntok - 1) {
                fprintf(stderr, "minishell: syntax error: command expected after '%s'.\n",
                        tokens[i].text);
                return -1;
            }
            if (pl_idx >= MAX_PIPELINES) {
                fprintf(stderr, "minishell: error: too many commands on one line (limit %d).\n",
                        MAX_PIPELINES);
                return -1;
            }
            pl = &pls[pl_idx];
            memset(pl, 0, sizeof(*pl));
            cmd_idx = 0;
            arg_idx = 0;
            continue;
        }

        if (k == TOK_PIPE) {
            if (arg_idx == 0) {
                fprintf(stderr, "minishell: syntax error near unexpected token '|'.\n");
                return -1;
            }
            pl->cmds[cmd_idx].args[arg_idx] = NULL;
            cmd_idx++;
            if (cmd_idx >= MAX_PIPE_CMDS) {
                fprintf(stderr, "minishell: error: too many piped commands (limit %d).\n",
                        MAX_PIPE_CMDS);
                return -1;
            }
            arg_idx = 0;
            continue;
        }

        if (k == TOK_IN || k == TOK_OUT || k == TOK_APPEND) {
            if (i + 1 >= ntok || tokens[i + 1].kind != TOK_WORD) {
                fprintf(stderr, "minishell: syntax error: expected filename after '%s'.\n",
                        tokens[i].text);
                return -1;
            }
            char *fname = tokens[++i].text;
            if (k == TOK_IN) {
                pl->cmds[cmd_idx].input_file = fname;
            } else {
                pl->cmds[cmd_idx].output_file = fname;
                pl->cmds[cmd_idx].append_out  = (k == TOK_APPEND);
            }
            continue;
        }

        /* TOK_WORD */
        if (arg_idx >= MAX_ARGS - 1) {
            fprintf(stderr, "minishell: error: too many arguments (limit %d).\n",
                    MAX_ARGS - 1);
            return -1;
        }
        pl->cmds[cmd_idx].args[arg_idx++] = tokens[i].text;
    }

    if (arg_idx == 0) {
        fprintf(stderr, "minishell: syntax error: incomplete command.\n");
        return -1;
    }

    pl->cmds[cmd_idx].args[arg_idx] = NULL;
    pl->num_cmds = cmd_idx + 1;
    pl->link     = LINK_END;
    *num_pls     = pl_idx + 1;
    return 0;
}
