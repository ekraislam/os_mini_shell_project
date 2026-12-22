#!/usr/bin/env bash
# tests/run_tests.sh — Automated test suite for the C Mini Shell
#
# Each test pipes commands into ./minishell (non-interactive mode),
# removes the banner/prompt, and compares the output with what is expected.
#
# Usage:  make test      (or)      bash tests/run_tests.sh

cd "$(dirname "$0")/.." || exit 1

SHELL_BIN=./minishell
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

PASS=0
FAIL=0
GREEN=$'\033[1;32m'; RED=$'\033[1;31m'; RESET=$'\033[0m'

# Run minishell with the given stdin text; print cleaned output (stdout+stderr).
run_ms() {
    printf '%s\n' "$1" | (cd "$TMP" && "$OLDPWD/$SHELL_BIN") 2>&1 \
        | sed -e 's/minishell> //g' \
        | grep -v -e '^=*$' -e 'Mini Shell — OS Lab Project' \
                  -e "Type 'help'" -e "Type 'exit'" -e '^Goodbye!' \
        | sed -e '/^[[:space:]]*$/d'
}

ok()   { PASS=$((PASS + 1)); printf '  %s[PASS]%s %s\n' "$GREEN" "$RESET" "$1"; }
bad()  {
    FAIL=$((FAIL + 1)); printf '  %s[FAIL]%s %s\n' "$RED" "$RESET" "$1"
    printf '         expected: %s\n         got     : %s\n' "$2" "$(echo "$3" | tr '\n' '|')"
}

# expect_eq "name" "input" "exact expected output"
expect_eq() {
    local got; got=$(run_ms "$2")
    if [ "$got" = "$3" ]; then ok "$1"; else bad "$1" "$3" "$got"; fi
}

# expect_has "name" "input" "substring expected somewhere in output"
expect_has() {
    local got; got=$(run_ms "$2")
    if printf '%s' "$got" | grep -qF -- "$3"; then ok "$1"; else bad "$1" "…$3…" "$got"; fi
}

if [ ! -x "$SHELL_BIN" ]; then
    echo "minishell binary not found — run 'make' first."; exit 1
fi

echo "=================================================="
echo "  Mini Shell — Automated Test Suite"
echo "=================================================="

echo "-- Basic execution (fork + execvp + waitpid)"
expect_eq  "simple external command"       "echo hello world"               "hello world"
expect_eq  "double/single quotes"           "echo \"a   b\" 'c \$HOME'"     "a   b c \$HOME"
expect_eq  "backslash escape"               'echo a\ b'                      "a b"
expect_has "command not found message"      "nosuchcmd123"                   "nosuchcmd123: command not found"
expect_eq  "exit status 127 for not found"  $'nosuchcmd123\necho $?' $'minishell: nosuchcmd123: command not found\n127'

echo "-- Built-ins (run in parent, no fork)"
expect_eq  "cd changes parent directory"    $'cd /tmp\npwd'                  "/tmp"
expect_eq  "cd with redirection stays in parent" $'cd /tmp > /dev/null\npwd' "/tmp"
expect_eq  "cd - returns to previous dir"   $'cd /\ncd /tmp\ncd -'           "/"
expect_has "cd to bad path reports error"   "cd /no/such/dir"                "cd: /no/such/dir: No such file or directory"
expect_eq  "export + \$VAR expansion"        $'export LAB=OS\necho $LAB-${LAB}' "OS-OS"
expect_eq  "unset removes variable"         $'export Z=1\nunset Z\necho [$Z]' "[]"
expect_eq  "tilde expands to HOME"          "echo ~"                         "$HOME"
expect_eq  "type: builtin"                  "type cd"                        "cd is a shell builtin"
expect_has "type: external via PATH"        "type ls"                        "ls is /"
expect_has "help inside a pipeline"         "help | grep -c BUILT-IN"        "1"

echo "-- Pipes and redirection (pipe + dup2 + open)"
expect_eq  "two-stage pipe"                 "printf 'a\nb\nc\n' | wc -l"     "3"
expect_eq  "three-stage pipe"               "echo hello | tr a-z A-Z | rev"  "OLLEH"
expect_eq  "output > and input <"           $'echo abc > f.txt\ncat < f.txt' "abc"
expect_eq  "append >>"                      $'echo 1 > g.txt\necho 2 >> g.txt\ncat g.txt' $'1\n2'
expect_eq  "operators without spaces"       $'echo x>h.txt\ncat<h.txt|wc -c' "2"
expect_has "missing input file"             "cat < missing.txt"              "missing.txt: No such file or directory"

echo "-- Exit status and list operators (; && ||)"
expect_eq  "\$? after false"                $'false\necho $?'                "1"
expect_eq  "semicolon sequence"             "echo one ; echo two"            $'one\ntwo'
expect_eq  "&& runs on success"             "true && echo yes"               "yes"
expect_eq  "&& skips on failure"            "false && echo no"               ""
expect_eq  "|| runs on failure"             "false || echo fallback"         "fallback"
expect_eq  "mixed && ||"                    "false && echo a || echo b"      "b"
expect_eq  "exit N sets shell status"       $'exit 7'                        ""
printf 'exit 7\n' | ./minishell >/dev/null 2>&1
if [ $? -eq 7 ]; then ok "shell process returns exit code 7"; else bad "shell process returns exit code 7" "7" "$?"; fi

echo "-- Background jobs and zombie reaping"
expect_has "& prints job number"            "sleep 0.2 &"                    "[1] "
expect_has "jobs lists running job"         $'sleep 1 &\njobs'               "Running"
expect_has "Done notification at prompt"    $'sleep 0.1 &\nsleep 0.4\necho after' "Done"
ZOMBIES=$(run_ms $'sleep 0.1 &\nsleep 0.4\nps -o stat= --ppid $$ | grep -c Z' | tail -n 1)
if [ "$ZOMBIES" = "0" ]; then ok "no zombie children left (ps shows 0 'Z')"; else bad "no zombie children left" "0" "$ZOMBIES"; fi
expect_has "fg waits for background job"    $'sleep 0.2 &\nfg\necho done-fg' "done-fg"
expect_has "& in the middle of a line"      "sleep 0.1 & echo now"           "now"

echo "-- History"
expect_has "history lists commands"         $'echo one\nhistory'             "echo one"
expect_eq  "!! repeats last command"        $'echo again\n!!'                $'again\necho again\nagain'
expect_has "!n repeats command n"           $'echo first\necho second\n!1'   "first"

echo "-- Error handling"
expect_has "pipe with no command"           "ls |"                           "syntax error"
expect_has "unclosed quote"                 "echo \"oops"                    "unclosed \" quote"
expect_has "redirect without filename"      "echo hi >"                      "expected filename"
expect_has "over-long input line"           "$(head -c 1500 /dev/zero | tr '\0' 'a')" "input line too long"

echo "=================================================="
TOTAL=$((PASS + FAIL))
echo "  Results: $PASS/$TOTAL tests passed"
echo "=================================================="
[ "$FAIL" -eq 0 ]
