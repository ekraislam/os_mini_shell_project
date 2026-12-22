#!/usr/bin/env bash
# os_lab_cli.sh — 100% Pure Linux Terminal (CLI) Suite for CSE 402 Operating Systems Lab
# Green University of Bangladesh | Section 232-D5 | Instructor: Ms. Abida Sultana
# Team: Md. Ekra Islam Ohi (232002068) & Ayshi Sarkar (232002079)
# Zero GUI / Zero Browser required — runs natively on Ubuntu / WSL2.

set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MINISHELL_BIN="$SCRIPT_DIR/minishell"
SANDBOX_DIR="$SCRIPT_DIR/web/demo_sandbox"
PLAYGROUND_DIR="$SCRIPT_DIR/web/linux_playground"
PY_BIN="$SCRIPT_DIR/.venv/bin/python"
if [ ! -x "$PY_BIN" ]; then
    PY_BIN="$(command -v python3 || command -v python)"
fi

G='\033[1;32m'
C='\033[1;36m'
Y='\033[1;33m'
B='\033[1;37m'
D='\033[0;90m'
R='\033[0m'

print_header() {
    printf '\n'
    printf '%b' "${G}=========================================================================${R}\n"
    printf '%b' "${G}  GREEN UNIVERSITY OF BANGLADESH — CSE 402: OPERATING SYSTEMS LAB (CLI)  ${R}\n"
    printf '%b' "${D}  Mini Shell (C99) & 70 GNU Bash OS Lab Experiments — Pure Linux Mode    ${R}\n"
    printf '%b' "${C}  Team:${R} Md. Ekra Islam Ohi (232002068) & Ayshi Sarkar (232002079)\n"
    printf '%b' "${C}  Section:${R} 232-D5  |  ${C}Instructor:${R} Ms. Abida Sultana  |  ${C}Kernel:${R} $(uname -sr)\n"
    printf '%b' "${G}=========================================================================${R}\n"
}

ensure_minishell_built() {
    if [ ! -x "$MINISHELL_BIN" ]; then
        printf "${Y}Compiling C99 Mini Shell with make...${R}\n"
        (cd "$SCRIPT_DIR" && make) || return 1
    fi
    return 0
}

launch_minishell() {
    ensure_minishell_built || return 1
    mkdir -p "$SANDBOX_DIR"
    printf "\n${G}--- Launching Native C99 POSIX Mini Shell (./minishell) ---${R}\n"
    printf "${C}Working Dir:${R} %s\n" "$SANDBOX_DIR"
    printf "${D}Try: help | pwd | cat README.md | cat README.md | grep fork | wc -l${R}\n"
    printf "${D}     echo \"OS Lab\" > note.txt | cat note.txt | sleep 2 & | jobs | history | exit${R}\n\n"
    (cd "$SANDBOX_DIR" && "$MINISHELL_BIN")
    printf "\n${G}Returned from ./minishell to OS Lab CLI.${R}\n"
}

run_70_labs_menu() {
    while true; do
        printf "\n${G}=== 70 OS Lab GNU Bash Experiments (Pure CLI Runner) ===${R}\n"
        echo "  1) List Linux Commands     (CMD-01..11)"
        echo "  2) List Shell Scripting    (SH-01..32)"
        echo "  3) List Shell Algorithms   (PROG-01..27)"
        echo "  4) Search Experiments by keyword (e.g. FCFS, FIFO, fork, semaphore)"
        echo "  5) Run an Experiment by ID (e.g. PROG-01, SH-05, CMD-01)"
        echo "  6) View Reference Bash Code of an Experiment"
        echo "  0) Back to Main Menu"
        if ! read -r -p "Lab CLI [0-6]: " sub; then
            break
        fi

        case "$sub" in
            1|2|3)
                local mod="commands"
                [ "$sub" = "2" ] && mod="scripting"
                [ "$sub" = "3" ] && mod="c_prog"
                "$PY_BIN" - "$SCRIPT_DIR/web" "$mod" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from experiments_data import get_all_experiments
mod = sys.argv[2]
items = [e for e in get_all_experiments() if e.get("module") == mod]
print(f"\n{'ID':<9} | {'Manual':<15} | Title")
print("-" * 74)
for e in items:
    print(f"{e['id']:<9} | {e.get('manual',''):<15} | {e['title']}")
print(f"\nTotal: {len(items)} experiments (all verified in GNU Bash)")
PY
                ;;
            4)
                read -r -p "Search keyword: " kw || break
                "$PY_BIN" - "$SCRIPT_DIR/web" "$kw" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from experiments_data import get_all_experiments
kw = sys.argv[2].strip().lower()
hits = [e for e in get_all_experiments() if kw in e["id"].lower() or kw in e["title"].lower() or kw in (e.get("objective") or "").lower()]
if not hits:
    print("No matching experiments found.")
else:
    print(f"\n{'ID':<9} | {'Manual':<15} | Title")
    print("-" * 74)
    for e in hits:
        print(f"{e['id']:<9} | {e.get('manual',''):<15} | {e['title']}")
    print(f"\nMatched: {len(hits)} experiment(s)")
PY
                ;;
            5)
                read -r -p "Experiment ID (e.g. PROG-01, CMD-01, SH-05): " eid || break
                eid="$(echo "$eid" | tr '[:lower:]' '[:upper:]' | xargs)"
                [ -z "$eid" ] && continue
                local def_in
                def_in="$("$PY_BIN" - "$SCRIPT_DIR/web" "$eid" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from experiments_data import get_experiment
e = get_experiment(sys.argv[2])
if not e:
    sys.exit(2)
print((e.get("default_input") or "").replace("\n", " "))
PY
)"
                if [ $? -ne 0 ]; then
                    printf "${Y}Experiment '%s' not found. Try CMD-01..11, SH-01..32, or PROG-01..27.${R}\n" "$eid"
                    continue
                fi
                if [ -n "$def_in" ]; then
                    printf "${C}Default stdin:${R} %s\n" "$def_in"
                fi
                read -r -p "Custom stdin (press Enter for default): " user_in || break
                "$PY_BIN" - "$SCRIPT_DIR/web" "$eid" "$user_in" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from experiments_data import get_experiment
from lab_runner import run_experiment
eid, user_in = sys.argv[2], sys.argv[3]
exp = get_experiment(eid)
print(f"\n=== Running {exp['id']}: {exp['title']} (GNU Bash) ===")
res = run_experiment(eid, exp["reference_code"], stdin_input=user_in, reference_code=exp["reference_code"], save=False)
if res.get("stdout"):
    print(res["stdout"].rstrip())
if res.get("stderr"):
    print("[stderr]", res["stderr"].rstrip())
print(f"\n[Exit Code: {res.get('exit_code')} | Elapsed: {res.get('elapsed_ms')} ms]")
PY
                ;;
            6)
                read -r -p "Experiment ID to inspect code (e.g. PROG-01): " eid || break
                eid="$(echo "$eid" | tr '[:lower:]' '[:upper:]' | xargs)"
                [ -z "$eid" ] && continue
                "$PY_BIN" - "$SCRIPT_DIR/web" "$eid" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from experiments_data import get_experiment
exp = get_experiment(sys.argv[2])
if not exp:
    print("Experiment not found.")
else:
    print(f"\n=== {exp['id']}: {exp['title']} (GNU Bash Reference Code) ===")
    for i, line in enumerate(exp["reference_code"].splitlines(), 1):
        print(f"{i:3d} | {line}")
PY
                ;;
            0|q|Q)
                break
                ;;
            *)
                printf "${Y}Enter 0-6.${R}\n"
                ;;
        esac
    done
}

run_fork_demo() {
    printf "\n${G}=== Live C Compilation & POSIX fork() / execvp() / waitpid() Demo ===${R}\n"
    local src="$PLAYGROUND_DIR/fork_demo.c"
    if [ ! -f "$src" ]; then
        printf "${Y}fork_demo.c not found at %s${R}\n" "$src"
        return 1
    fi
    local tmpbin="/tmp/gub_os_fork_demo"
    printf "${C}$ gcc -Wall -o %s fork_demo.c && %s${R}\n\n" "$tmpbin" "$tmpbin"
    gcc -Wall -o "$tmpbin" "$src" && (cd "$PLAYGROUND_DIR" && "$tmpbin")
    rm -f "$tmpbin"
    printf "\n${C}--- Live Process Snapshot (ps -f) ---${R}\n"
    ps -f
}

run_make_test() {
    printf "\n${G}=== Building & Running Automated C99 Mini Shell Tests (42 Cases) ===${R}\n"
    (cd "$SCRIPT_DIR" && make && make test)
}

inspect_c_core() {
    printf "\n${G}=== C99 Core Quick Code Inspector ===${R}\n"
    echo "  1) src/shell.c     — execute_pipeline() [pipe, fork, dup2, execvp]"
    echo "  2) src/shell.c     — apply_redirection() [open, dup2 for < > >>]"
    echo "  3) src/builtins.c  — builtin_cd() [parent chdir() without fork]"
    echo "  4) src/jobs.c      — jobs_reap() [waitpid WNOHANG, 0 zombies]"
    echo "  0) Back"
    if ! read -r -p "Choose [0-4]: " c; then
        return 0
    fi
    case "$c" in
        1) nl -ba "$SCRIPT_DIR/src/shell.c" | sed -n '204,295p' ;;
        2) nl -ba "$SCRIPT_DIR/src/shell.c" | sed -n '125,157p' ;;
        3) nl -ba "$SCRIPT_DIR/src/builtins.c" | sed -n '142,190p' ;;
        4) nl -ba "$SCRIPT_DIR/src/jobs.c" | sed -n '118,150p' ;;
        *) ;;
    esac
}

print_header

while true; do
    printf "\n${C}Pure Linux CLI Main Menu:${R}\n"
    echo "  1) Launch Custom C99 Mini Shell (./minishell)"
    echo "  2) 70 OS Lab GNU Bash Experiments (CMD / SH / PROG)"
    echo "  3) Section 232-D5 Student Manager (student_manager.sh)"
    echo "  4) GUB Info & Faculty Directory (gub_info.sh)"
    echo "  5) Live C fork() + execvp() + ps -f Demo"
    echo "  6) Run C99 Automated Test Suite (make test — 42/42)"
    echo "  7) Inspect C99 Core Source Code (shell.c / builtins.c / jobs.c)"
    echo "  0) Exit"
    if ! read -r -p "Choose [0-7]: " choice; then
        printf "\nExited CSE 402 Pure Linux CLI Suite.\n"
        break
    fi

    case "$choice" in
        1) launch_minishell ;;
        2) run_70_labs_menu ;;
        3) (cd "$PLAYGROUND_DIR" && HOME="$PLAYGROUND_DIR" bash "$PLAYGROUND_DIR/student_manager.sh") ;;
        4) (cd "$PLAYGROUND_DIR" && HOME="$PLAYGROUND_DIR" bash "$PLAYGROUND_DIR/gub_info.sh") ;;
        5) run_fork_demo ;;
        6) run_make_test ;;
        7) inspect_c_core ;;
        0|q|Q)
            printf "${G}Goodbye! CSE 402 Pure Linux CLI Suite closed cleanly.${R}\n"
            break
            ;;
        *)
            printf "${Y}Invalid option. Please enter 0-7.${R}\n"
            ;;
    esac
done
