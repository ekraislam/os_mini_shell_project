"""
playground.py — Linux Playground backend (real PTY terminals + sandboxed files)

Gives the browser a *real* interactive Linux terminal (xterm.js on the front
end) backed by a pseudo-terminal (PTY) on the server:

    xterm.js keystrokes ──POST /api/pty/<sid>/input──▶ os.write(master_fd)
                                                        │
                                   ┌────────────────────┘
                                   ▼
             pty.fork() ─▶ child: setsid() + controlling TTY ─▶ execvp(shell)
                                   │        (./minishell  or  /bin/bash)
                                   ▼
    xterm.js  ◀──SSE /api/pty/events (multiplexed)── reader thread: os.read(master_fd)

OS concepts demonstrated: pty.fork() (fork + setsid + TIOCSCTTY), execvp(),
a PTY master/slave pair, termios window size (TIOCSWINSZ → SIGWINCH),
signals (Ctrl+C → SIGINT via the TTY line discipline), waitpid() reaping.

Transport is Server-Sent Events + plain POSTs, so no extra Python dependency
(no WebSocket library) is needed. One SSE stream per browser page carries the
output of all of that page's terminals, so browser connection limits are never
exhausted.

Security model (local lab tool):
  * Flask binds to 127.0.0.1 only (see app.py).
  * Every endpoint requires a random per-server-start token that is only
    embedded in the served index.html, plus a Host/Origin check to defeat
    CSRF and DNS-rebinding attacks from other websites.
  * Terminals start in web/linux_playground/ with HOME pointing there, and a
    soft `rm`/`mv`/`rmdir` guard (web/playground_bin/) refuses to touch paths
    outside the playground (or /tmp).
"""

from __future__ import annotations

import codecs
import json
import os
import re
import secrets
import shutil
import signal
import struct
import threading
import time
import uuid
import warnings
from pathlib import Path

from flask import Blueprint, Response, abort, jsonify, request, stream_with_context
from werkzeug.exceptions import HTTPException

# pty.fork() is called from a threaded server; the child only chdir()s and
# execs immediately, so Python's generic multi-threaded fork() warning is noise.
warnings.filterwarnings("ignore", message=r".*use of (fork|forkpty)\(\) may lead to deadlocks.*",
                        category=DeprecationWarning)

try:  # POSIX-only modules — the playground is unavailable on native Windows Python.
    import fcntl
    import pty
    import termios
    PTY_SUPPORTED = True
except ImportError:  # pragma: no cover
    PTY_SUPPORTED = False

# ─── Paths ────────────────────────────────────────────────────────────────────

WEB_DIR        = Path(__file__).resolve().parent
PROJECT_ROOT   = WEB_DIR.parent
MINISHELL      = PROJECT_ROOT / "minishell"
PLAYGROUND_DIR = WEB_DIR / "linux_playground"
GUARD_BIN_DIR  = WEB_DIR / "playground_bin"
BASH_RC        = WEB_DIR / "playground_bashrc.sh"

# ─── Limits ───────────────────────────────────────────────────────────────────

MAX_SESSIONS        = 8            # concurrent terminals (all pages)
SCROLLBACK_CHARS    = 200_000      # per-terminal replay buffer
CLIENT_IDLE_TIMEOUT = 300          # seconds a page may be gone before its shells are killed
MAX_INPUT_CHARS     = 64_000
MAX_FILE_BYTES      = 512 * 1024
MAX_LIST_ENTRIES    = 400

SHELLS = {
    "minishell": "Mini Shell (C)",
    "bash":      "GNU Bash",
}

# Per-server-start secret. Rendered into index.html; required by every call.
ACCESS_TOKEN = secrets.token_urlsafe(32)

bp = Blueprint("playground", __name__)


# ─── Request guard & public demo mode ─────────────────────────────────────────

PUBLIC_DEMO = os.environ.get("PUBLIC_DEMO", "").strip().lower() in ("1", "true", "yes")
PTY_ENABLED = PTY_SUPPORTED and not PUBLIC_DEMO

_LOCAL_HOSTS = {"127.0.0.1", "localhost", "[::1]"}


def _host_only(value: str) -> str:
    value = (value or "").strip().lower()
    if value.startswith("["):
        return value.split("]")[0] + "]"
    return value.split(":")[0]


def _load_extra_hosts() -> tuple[list[str], bool]:
    raw = os.environ.get("ALLOWED_HOSTS", "")
    entries = [h.strip().lower() for h in raw.split(",") if h.strip()]
    for env_key in ("RENDER_EXTERNAL_HOSTNAME", "RAILWAY_PUBLIC_DOMAIN"):
        val = os.environ.get(env_key, "").strip().lower()
        if val:
            entries.append(val)
    fly_app = os.environ.get("FLY_APP_NAME", "").strip().lower()
    if fly_app:
        entries.append(f"{fly_app}.fly.dev")
    allow_any = "*" in entries
    return [e for e in entries if e != "*"], allow_any


_EXTRA_HOSTS, _ALLOW_ANY_HOST = _load_extra_hosts()


def is_allowed_host(host_header: str) -> bool:
    """Allow localhost always, plus hosts explicitly configured via env vars."""
    host = _host_only(host_header)
    if not host:
        return False
    if host in _LOCAL_HOSTS or _ALLOW_ANY_HOST:
        return True
    for pattern in _EXTRA_HOSTS:
        pat = _host_only(pattern)
        if pat.startswith("."):
            if host.endswith(pat) and len(host) > len(pat):
                return True
        elif host == pat:
            return True
    return False


@bp.before_request
def _guard_request():
    """Reject untrusted hosts, cross-origin requests, invalid tokens, and unsafe public-demo ops."""
    if not is_allowed_host(request.host):
        abort(403, description="Request host is not allowed.")

    origin = request.headers.get("Origin")
    if origin:
        m = re.match(r"^https?://([^/]+)$", origin.strip())
        if not m or not is_allowed_host(m.group(1)) or m.group(1).lower() != request.host.lower():
            abort(403, description="Cross-origin request rejected.")

    token = request.headers.get("X-Playground-Token") or request.args.get("token", "")
    if not secrets.compare_digest(token, ACCESS_TOKEN):
        abort(403, description="Invalid or missing playground token. Reload the page.")

    if PUBLIC_DEMO:
        path = request.path or ""
        if path.startswith("/api/pty/") and not (path == "/api/pty/info" and request.method == "GET"):
            abort(403, description="Interactive PTY terminals are disabled in public demo mode. Run locally for full Linux PTY access.")
        if path.startswith("/api/playground/") and request.method != "GET":
            abort(403, description="Playground files are read-only in public demo mode.")


@bp.errorhandler(HTTPException)
def _http_error(err):
    return jsonify({"success": False, "error": err.description or err.name}), err.code


# ─── Playground folder bootstrap ──────────────────────────────────────────────

SAMPLE_FILES = {
    "README.md": """# Linux Playground

This folder is your personal Linux workspace (`~` / `$HOME` inside the
Playground terminals). Everything here is real Linux on WSL2.

Quick commands to try in the terminal:

    ls -la
    gcc -Wall -o hello hello.c && ./hello
    gcc -Wall -o fork_demo fork_demo.c && ./fork_demo
    bash myscript.sh
    bash student_manager.sh
    bash gub_info.sh
    cat README.md | grep bash | wc -l
    sleep 30 &      then  jobs  and  fg

Switch between `./minishell` (your C shell) and `/bin/bash` anytime.
""",
    "hello.c": """#include <stdio.h>

int main(void)
{
    char name[64];

    printf("Hello from the Linux Playground!\\n");
    printf("What is your name? ");
    fflush(stdout);

    if (scanf("%63s", name) == 1) {
        printf("Nice to meet you, %s :)\\n", name);
    }
    return 0;
}
""",
    "fork_demo.c": """/*
 * fork_demo.c — fork() + execvp() + waitpid(), the heart of every shell.
 */
#include <stdio.h>
#include <stdlib.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void)
{
    printf("[parent] PID=%d is about to fork()\\n", (int)getpid());
    fflush(stdout);

    pid_t pid = fork();
    if (pid < 0) {
        perror("fork");
        return 1;
    }

    if (pid == 0) {
        /* Child: replace this process image with `ls -l` */
        printf("[child ] PID=%d PPID=%d -> execvp(\\"ls\\")\\n",
               (int)getpid(), (int)getppid());
        fflush(stdout);
        char *argv[] = {"ls", "-l", NULL};
        execvp(argv[0], argv);
        perror("execvp");          /* only reached if exec fails */
        _exit(127);
    }

    int status = 0;
    waitpid(pid, &status, 0);      /* parent waits for the child */
    printf("[parent] child %d finished with exit status %d\\n",
           (int)pid, WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    return 0;
}
""",
    "myscript.sh": """#!/bin/bash
# myscript.sh — a tiny interactive shell script

echo "Today is $(date '+%A, %d %B %Y')"
echo "You are logged in as: $(whoami)"
echo "Current directory   : $(pwd)"
echo

read -p "Enter a number: " n
if [ "$n" -eq "$n" ] 2>/dev/null; then
    echo "Multiplication table of $n:"
    for i in $(seq 1 10); do
        echo "  $n x $i = $((n * i))"
    done
else
    echo "'$n' is not a number."
fi
""",
    "student_manager.sh": """#!/bin/bash
# student_manager.sh — Section D5 Student Roster & Gender Filter (CSE 402: Operating Systems Lab)
# Instructor: Abida Sultana | Green University of Bangladesh

DB_FILE="$HOME/.students_d5.db"

if [ ! -f "$DB_FILE" ]; then
    cat <<'EOF' > "$DB_FILE"
232002068|Md. Ekra Islam Ohi|Male|232-D5
232002079|Ayshi Sarkar|Female|232-D5
D5-03|Pritu|Female|232-D5
D5-04|Sanjida|Female|232-D5
D5-05|Ornob|Male|232-D5
D5-06|Raju|Male|232-D5
D5-07|Maria|Female|232-D5
D5-08|Habiba|Female|232-D5
D5-09|Sarna|Female|232-D5
D5-10|Apon|Male|232-D5
D5-11|Arafat|Male|232-D5
D5-12|Faria|Female|232-D5
D5-13|Farzana|Female|232-D5
D5-14|Munna|Male|232-D5
D5-15|Joyonto|Male|232-D5
D5-16|Mehedi|Male|232-D5
D5-17|Miraz|Male|232-D5
D5-18|Hisam|Male|232-D5
D5-19|Mahfuz|Male|232-D5
D5-20|Nayeem|Male|232-D5
D5-21|Najmuz|Male|232-D5
D5-22|Sisir|Male|232-D5
D5-23|Tanvir|Male|232-D5
EOF
fi

print_table() {
    local title="$1"
    local filter="$2"
    echo
    echo "=== $title ==="
    printf "%-10s | %-20s | %-8s | %-6s\\n" "ID / Roll" "Name" "Gender" "Section"
    echo "-----------+----------------------+----------+--------"
    awk -F'|' -v f="$filter" '
        BEGIN { count = 0 }
        {
            if (f == "ALL" || tolower($3) == tolower(f)) {
                printf "%-10s | %-20s | %-8s | %-6s\\n", $1, $2, $3, $4
                count++
            }
        }
        END { printf "Showing %d student(s)\\n", count }
    ' "$DB_FILE"
}

show_summary() {
    echo
    echo "=== Section D5 Summary (CSE 402 · Abida Sultana) ==="
    awk -F'|' '
        BEGIN { total=0; m=0; f=0 }
        {
            total++
            if (tolower($3) == "male") m++
            else if (tolower($3) == "female") f++
        }
        END {
            printf "Course     : CSE 402 — Operating Systems Lab\\n"
            printf "Instructor : Abida Sultana\\n"
            printf "Total      : %d students\\n", total
            printf "Male       : %d\\n", m
            printf "Female     : %d\\n", f
        }
    ' "$DB_FILE"
}

while true; do
    echo
    echo "=========================================================="
    echo " Section D5 Student Manager | CSE 402: Operating Systems Lab"
    echo " Instructor: Abida Sultana   | GUB Dept. of CSE"
    echo "=========================================================="
    echo "  1) List all Section D5 students"
    echo "  2) Show Male students only"
    echo "  3) Show Female students only"
    echo "  4) Section D5 Summary (Total / Male / Female)"
    echo "  5) Search student by Name or ID"
    echo "  6) Add new student"
    echo "  7) Remove student by ID"
    echo "  0) Exit"
    if ! read -r -p "Choose [0-7]: " choice; then
        echo
        echo "Exited Student Manager."
        break
    fi

    case "$choice" in
        1)
            print_table "Section 232-D5 — All Students" "ALL"
            ;;
        2)
            print_table "Section 232-D5 — Male Students" "Male"
            ;;
        3)
            print_table "Section 232-D5 — Female Students" "Female"
            ;;
        4)
            show_summary
            ;;
        5)
            read -r -p "Enter Name or ID keyword: " q || break
            echo "--- Search results ---"
            printf "%-10s | %-20s | %-8s | %-6s\\n" "ID / Roll" "Name" "Gender" "Section"
            echo "-----------+----------------------+----------+--------"
            grep -i -- "$q" "$DB_FILE" | awk -F'|' '{ printf "%-10s | %-20s | %-8s | %-6s\\n", $1, $2, $3, $4 }' || echo "No match found."
            ;;
        6)
            read -r -p "ID / Roll (e.g. D5-24) : " sid || break
            read -r -p "Student Name           : " sname || break
            read -r -p "Gender [M/F]           : " sgen || break
            case "$sgen" in
                m|M|male|Male) g_norm="Male" ;;
                f|F|female|Female) g_norm="Female" ;;
                *) g_norm="" ;;
            esac
            if [ -z "$sid" ] || [ -z "$sname" ] || [ -z "$g_norm" ]; then
                echo "ID, Name, and valid Gender (M/F) are required."
            elif grep -q "^${sid}|" "$DB_FILE"; then
                echo "ID $sid already exists!"
            else
                echo "${sid}|${sname}|${g_norm}|232-D5" >> "$DB_FILE"
                echo "Added $sname ($g_norm) to Section 232-D5."
            fi
            ;;
        7)
            read -r -p "Enter ID / Roll to remove: " del_id || break
            if grep -q "^${del_id}|" "$DB_FILE"; then
                grep -v "^${del_id}|" "$DB_FILE" > "${DB_FILE}.tmp" && mv "${DB_FILE}.tmp" "$DB_FILE"
                echo "Removed ID $del_id."
            else
                echo "ID '$del_id' not found."
            fi
            ;;
        0|q|Q)
            echo "Exited Student Manager."
            break
            ;;
        *)
            echo "Invalid option. Enter 0-7."
            ;;
    esac
done
""",
    "gub_info.sh": r"""#!/bin/bash
# gub_info.sh — Green University of Bangladesh (GUB) Information & Faculty Directory CLI
# Course: CSE 402 (Operating Systems Lab) | Section 232-D5 | Instructor: Ms. Abida Sultana
# Public faculty & contact data sourced from green.edu.bd

G='\033[1;32m'
C='\033[1;36m'
Y='\033[1;33m'
B='\033[1;37m'
D='\033[0;90m'
R='\033[0m'

faculty_db() {
cat <<'EOF'
ADMIN|Prof. Dr. Mohammad Shorif Uddin|Vice-Chancellor|shorifuddin@green.edu.bd
ADMIN|Prof. Dr. Khawza Iftekhar Uddin Ahmed|Pro-Vice Chancellor|pro-vc@green.ac.bd
ADMIN|Prof. Dr. Md. Fayzur Rahman|Treasurer|drfayzur@eee.green.edu.bd
ADMIN|Captain (Navy) S M Salahuddin|Registrar|registrar@green.edu.bd
ADMIN|Prof. Dr. Md. Saiful Azad|Dean, Faculty of Sci & Eng|dean@fse.green.edu.bd
ADMIN|Prof. Dr. Mohammed Tareque Aziz|Dean, Green Business School|dean@bus.green.edu.bd
ADMIN|Prof. Dr. S.M. Hassan Talukder|Dean, Faculty of Law|green.edu.bd (Law Office)
CSE|Mr. Syed Ahsanul Kabir|Assoc. Prof. & Chairperson|kabir@cse.green.edu.bd
CSE|Prof. Dr. Mohammad Shorif Uddin|Professor (VC, GUB)|shorifuddin@green.edu.bd
CSE|Prof. Dr. Md. Saiful Azad|Professor & Dean, FSE|dean@fse.green.edu.bd
CSE|Dr. Md. Ahsanul Alam|Associate Professor|ahsanul@cse.green.edu.bd
CSE|Dr. Md. Faiz Al Faisal|Associate Professor|faiz@cse.green.edu.bd
CSE|Ms. Shamima Islam|Assistant Professor|shamima@cse.green.edu.bd
CSE|Dr. Umme Ruman|Assistant Professor|ruman@cse.green.edu.bd
CSE|Mr. Humayan Kabir Rana|Assistant Professor|humayan@cse.green.edu.bd
CSE|Ms. Farhana Akter Sunny|Assistant Professor|farhana@cse.green.edu.bd
CSE|Mr. Md. Monirul Islam|Assistant Professor|monir@cse.green.edu.bd
CSE|Mr. Md. Robiul Islam|Assistant Professor|robiul@cse.green.edu.bd
CSE|Ms. Tanpia Tasnim|Asst. Prof. & Prog. Coord.|tanpia@cse.green.edu.bd
CSE|Ms. Abida Sultana|Lecturer|abida@cse.green.edu.bd
CSE|Mr. Montaser Abdul Quader|Lecturer|montaser@cse.green.edu.bd
CSE|Mr. Mozdaher Abdul Quader|Lecturer|quader@cse.green.edu.bd
CSE|Mr. Shoab Alam|Lecturer|shoab@cse.green.edu.bd
CSE|Mr. Md. Zahidul Hasan|Lecturer|zahidul_hasan@cse.green.edu.bd
CSE|Ms. Sagufta Sabah Nakshi|Lecturer|sagufta@cse.green.edu.bd
CSE|Mr. Sharifur Rahman|Lecturer|sharifur@cse.green.edu.bd
CSE|Ms. Samiha Islam Tanni|Lecturer|samiha@cse.green.edu.bd
CSE|Ms. Babe Sultana|Lecturer|babe@cse.green.edu.bd
CSE|Ms. Jannatul Maowa Hasi|Lecturer|hasi@cse.green.edu.bd
CSE|Mr. Md. Atikuzzaman|Lecturer|atik@cse.green.edu.bd
CSE|Ms. Fatema Tuj Johora|Lecturer|fatema@cse.green.edu.bd
CSE|Mr. Md. Parvez Hossain|Lecturer|parvez@cse.green.edu.bd
CSE|Mr. Md. Rajibul Palas|Lecturer|rajibul@cse.green.edu.bd
CSE|Ms. Sanjida Akter|Lecturer|sanjida_akter@cse.green.edu.bd
SWE|Mr. Syed Ahsanul Kabir|Chairperson (SWE & CSE)|kabir@cse.green.edu.bd
EEE|Dr. Md. Hasan Maruf|Assoc. Prof. & Chairperson|maruf@eee.green.edu.bd
EEE|Prof. Dr. Md. Fayzur Rahman|Professor (Treasurer, GUB)|drfayzur@eee.green.edu.bd
EEE|Prof. Dr. Md. Quamrul Ahsan|Professor|advisor@eee.green.edu.bd
EEE|Dr. Md. Ahsanul Alam|Associate Professor|ahsanul@eee.green.edu.bd
EEE|Dr. Mohammed Nazmus Shakib|Associate Professor|nazmus@eee.green.edu.bd
EEE|Ms. Meherun Nesa|Assistant Professor|meherun@eee.green.edu.bd
EEE|Mr. Md. Naiemur Rahman|Lecturer|naiemur@eee.green.edu.bd
EEE|Mr. Kamran Ahmmed|Lecturer|kamran@eee.green.edu.bd
EEE|Ms. Umma Syda Akther|Lecturer|syda@eee.green.edu.bd
TEX|Prof. Dr. Nitai Chandra Sutradhar|Professor & Chairperson|chairman@tex.green.edu.bd
TEX|Dr. Jagannath Biswas|Professor|jbiswas@tex.green.edu.bd
TEX|Mr. Md. Mahbubur Rahman|Assistant Professor|mahbub@tex.green.edu.bd
TEX|Ms. Nusrat Jahan Mousumi|Lecturer|nusrat@tex.green.edu.bd
TEX|Ms. Faijun Farin|Lecturer|faijunfarin@tex.green.edu.bd
TEX|Mr. Md. Mazharul Helal|Lecturer|mazharul@tex.green.edu.bd
TEX|Ms. Mehnaz Jebin|Lecturer|mehnaz@tex.green.edu.bd
TEX|Mr. Md. Mubashwir Moshwan|Lecturer|moshwan@tex.green.edu.bd
TEX|Mr. Md. Mutasim Uddin|Lecturer|mutasim@tex.green.edu.bd
BUS|Prof. Dr. Mohammed Tareque Aziz|Professor & Dean, GBS|dean@bus.green.edu.bd
BUS|Prof. Dr. Minhaz Uddin Ahmed|Professor|minhaz@bus.green.edu.bd
BUS|Mr. Saddam H Mallik|Assistant Professor|saddamhm@bus.green.edu.bd
BUS|Mr. Md. Fakhrudoza Bari|Assistant Professor|fbari@bus.green.edu.bd
BUS|Ms. Rokeya Binte Shahid|Assistant Professor|rokeya@bus.green.edu.bd
BUS|Ms. Nusrat Jahan|Faculty Member|nusrat@bus.green.edu.bd
BUS|Ms. Laila Ferdousy|Faculty Member|laila@bus.green.edu.bd
BUS|Ms. Showkat Ara Khanam|Faculty Member|showkat@bus.green.edu.bd
LAW|Dr. Md. Arifuzzaman|Department Chairperson|green.edu.bd (Law Office)
LAW|Dr. Md. Mehedi Hasan|Faculty Member|mehedi@law.green.edu.bd
LAW|Mr. Faysal Abdullah|Lecturer|faysal@law.green.edu.bd
LAW|Ms. Mehenaj Binte Amin|Lecturer|mehenaj@law.green.edu.bd
LAW|Ms. Tanusree Devi Asha|Lecturer|asha@law.green.edu.bd
LAW|Mr. Ragib Shahriar Rafi|Lecturer|ragib@law.green.edu.bd
LAW|Mr. Md. Mutasim Billah Khandaker|Lecturer|mustasim@law.green.edu.bd
LAW|Mr. Shariful Islam|Lecturer|shariful@law.green.edu.bd
ENG|Dr. Md. Shamim Mondol|Assoc. Prof. & Chairperson|chairman@eng.green.edu.bd
ENG|Dr. Serajum Munira|Associate Professor|munira@eng.green.edu.bd
ENG|Ms. Syeda Masnuna Rumi|Assistant Professor|masnuna@eng.green.edu.bd
ENG|Mr. Mohammad Golam Mohiuddin|Assistant Professor|mohiuddin@eng.green.edu.bd
ENG|Mr. Md. Zohorul Islam|Assistant Professor|zohorul@eng.green.edu.bd
ENG|Ms. Kashfia Israt|Lecturer|kashfia@eng.green.edu.bd
ENG|Ms. Samsad Sultana|Lecturer|samsad@eng.green.edu.bd
ENG|Mr. Abdullah Bin Bashar|Lecturer|bashar@eng.green.edu.bd
ENG|Mr. Hazzaz Al Abtahee Nijhum|Lecturer|abtahee@eng.green.edu.bd
SOC|Prof. Dr. Abul Hossain|Professor & Chairperson|chairman@soc.green.edu.bd
JMC|Dr. Habib Mohammad Ali|Department Chairperson|chairman@jmc.green.edu.bd
EOF
}

show_banner() {
    printf '\n'
    printf '%b' "${G}     \\  /     ${G}GREEN UNIVERSITY OF BANGLADESH (GUB)${R}\n"
    printf '%b' "${G}    \\\\||//    ${D}A Global Higher Education Center of Excellence${R}\n"
    printf '%b' "${G}     \\||/     ${C}Permanent Campus:${R} Purbachal American City, Kanchan, Rupganj\n"
    printf '%b' "${G}      \\/      ${C}Established:${R} January 9, 2003  |  ${C}Web:${R} https://green.edu.bd\n"
    printf '%b' "${D}  ─────────────────────────────────────────────────────────────────────────${R}\n"
}

print_faculty_table() {
    local title="$1"
    local dept_filter="$2"
    printf "\n${G}=== %s ===${R}\n" "$title"
    printf "${C}%-5s | %-34s | %-26s | %s${R}\n" "DEPT" "Name" "Designation" "Official Email"
    echo "------+------------------------------------+----------------------------+------------------------------"
    faculty_db | awk -F'|' -v d="$dept_filter" '
        BEGIN { count = 0 }
        {
            if (d == "ALL" || toupper($1) == toupper(d)) {
                printf "%-5s | %-34s | %-26s | %s\n", $1, $2, $3, $4
                count++
            }
        }
        END { printf "\nTotal listed: %d member(s)  |  Full live portal: https://green.edu.bd\n", count }
    '
}

show_overview() {
    printf "\n${G}=== Green University of Bangladesh — Overview & Key Contacts ===${R}\n"
    printf "  ${B}Full Name  :${R} Green University of Bangladesh (GUB)\n"
    printf "  ${B}Founded    :${R} January 9, 2003 (UGC Approved Private University)\n"
    printf "  ${B}Motto      :${R} A Global Higher Education Center of Excellence\n"
    printf "  ${B}Campus     :${R} Purbachal American City, Kanchan, Rupganj, Narayanganj-1461\n"
    printf "  ${B}Helpline   :${R} +880 9614482482  |  Hotlines: 01324713502 - 01324713508\n"
    printf "  ${B}Emails     :${R} info@green.edu.bd | admission@green.edu.bd | registrar@green.edu.bd\n"
    printf "  ${B}Web Portals:${R} https://green.edu.bd  |  https://cse.green.edu.bd\n"
    print_faculty_table "University Leadership & Deans" "ADMIN"
}

show_departments() {
    printf "\n${G}=== GUB Faculties, Departments & Official Office Contacts ===${R}\n"
    printf "  ${C}[1] Faculty of Science & Engineering (FSE)${R} — Dean: dean@fse.green.edu.bd\n"
    printf "      - CSE  : B.Sc. in Computer Science & Engineering  (kabir@cse.green.edu.bd)\n"
    printf "      - EEE  : B.Sc. in Electrical & Electronic Eng.    (do.eee@green.edu.bd)\n"
    printf "      - SWE  : B.Sc. in Software Engineering            (kabir@cse.green.edu.bd)\n"
    printf "      - TEX  : B.Sc. in Textile Engineering             (tex-admin@green.edu.bd)\n"
    printf "      - ADS  : B.Sc. in AI & Data Science               (fse.green.edu.bd)\n"
    printf "  ${C}[2] Green Business School (GBS)${R} — Dean: dean@bus.green.edu.bd\n"
    printf "      - BUS  : BBA, MBA, EMBA                           (@bus.green.edu.bd)\n"
    printf "  ${C}[3] Faculty of Law${R} — Dean: Prof. Dr. S.M. Hassan Talukder\n"
    printf "      - LAW  : LL.B (Hons.), LL.M                       (@law.green.edu.bd)\n"
    printf "  ${C}[4] Faculty of Arts & Social Sciences (FASS)${R}\n"
    printf "      - ENG  : Dept. of English                         (do.eng@green.edu.bd)\n"
    printf "      - SOC  : Dept. of Sociology & Anthropology        (chairman@soc.green.edu.bd)\n"
    printf "      - JMC  : Dept. of Journalism & Media Comm.        (chairman@jmc.green.edu.bd)\n"
}

filter_by_dept() {
    printf "\n${C}Available Department Codes:${R} CSE, EEE, SWE, TEX, BUS, LAW, ENG, SOC, JMC, ADMIN, ALL\n"
    read -r -p "Enter department code: " dept || return 1
    dept="$(echo "$dept" | tr '[:lower:]' '[:upper:]' | xargs)"
    if [ -z "$dept" ]; then
        echo "Please enter a department code."
        return 0
    fi
    print_faculty_table "GUB Faculty Directory — $dept" "$dept"
}

search_directory() {
    printf "\n"
    read -r -p "Search teacher, dept, title, or email (e.g. Abida, Kabir, EEE, Law): " kw || return 1
    if [ -z "$kw" ]; then
        echo "Please enter a search keyword."
        return 0
    fi
    printf "\n${C}--- grep -i results for '%s' ---${R}\n" "$kw"
    printf "${C}%-5s | %-34s | %-26s | %s${R}\n" "DEPT" "Name" "Designation" "Official Email"
    echo "------+------------------------------------+----------------------------+------------------------------"
    local matches
    matches="$(faculty_db | grep -i --color=never -- "$kw")"
    if [ -z "$matches" ]; then
        echo "No matching faculty or department record found."
    else
        echo "$matches" | awk -F'|' '
            { printf "%-5s | %-34s | %-26s | %s\n", $1, $2, $3, $4; c++ }
            END { printf "\nMatched %d record(s).\n", c }
        '
    fi
}

show_os_telemetry() {
    printf "\n${G}=== CSE 402 OS Lab & Live Linux Kernel Telemetry ===${R}\n"
    printf "  ${B}Course     :${R} CSE 402 — Operating Systems Lab (Section 232-D5)\n"
    printf "  ${B}Instructor :${R} Ms. Abida Sultana  (abida@cse.green.edu.bd)\n"
    printf "  ${B}Team       :${R} Md. Ekra Islam Ohi (232002068) & Ayshi Sarkar (232002079)\n"
    printf "  ${B}CSE Accrd. :${R} Outcome-Based Education (OBE) | BAETE & BAC | Club: GUCC\n"
    printf "  ${D}-----------------------------------------------------------------------${R}\n"
    printf "  ${B}Kernel     :${R} %s\n" "$(uname -sr)"
    printf "  ${B}User / Host:${R} %s@%s\n" "$(whoami)" "$(hostname)"
    printf "  ${B}Working Dir:${R} %s\n" "$(pwd)"
    printf "  ${B}CPU / RAM  :${R} %s cores  |  %s\n" "$(nproc 2>/dev/null || echo 1)" "$(free -h 2>/dev/null | awk '/^Mem:/ {printf "%s used / %s total", $3, $2}')"
    printf "  ${B}Uptime     :${R} %s\n" "$(uptime -p 2>/dev/null || uptime)"
    if [ -x "../../minishell" ]; then
        printf "  ${B}C99 Shell  :${R} ${G}READY${R} (../../minishell compiled ELF)\n"
    else
        printf "  ${B}C99 Shell  :${R} ${Y}Run make in mini-shell/${R}\n"
    fi
}

show_banner

while true; do
    printf "\n${C}GUB Info & Faculty Directory CLI:${R}\n"
    echo "  1) About GUB, Leadership & Official Contacts"
    echo "  2) All Faculties, Departments & Office Emails"
    echo "  3) CSE Department Faculty & Emails"
    echo "  4) Filter Faculty by Department (EEE / TEX / BUS / LAW / ENG / ...)"
    echo "  5) Search Any Teacher, Dept, or Email (grep -i)"
    echo "  6) CSE 402 OS Lab Info & Live Linux Telemetry"
    echo "  0) Exit"
    if ! read -r -p "Choose [0-6]: " ch; then
        printf "\nExited GUB Info CLI.\n"
        break
    fi

    case "$ch" in
        1) show_overview ;;
        2) show_departments ;;
        3) print_faculty_table "Department of CSE — Faculty & Official Emails" "CSE" ;;
        4) filter_by_dept || break ;;
        5) search_directory || break ;;
        6) show_os_telemetry ;;
        0|q|Q)
            printf "${G}Thank you for exploring Green University of Bangladesh!${R}\n"
            break
            ;;
        *)
            printf "${Y}Invalid choice. Please enter 0-6.${R}\n"
            ;;
    esac
done
""",
}


def ensure_playground(reset: bool = False) -> None:
    """Create web/linux_playground with sample files (wipe first if reset)."""
    if reset and PLAYGROUND_DIR.exists():
        for item in PLAYGROUND_DIR.iterdir():
            try:
                if item.is_dir() and not item.is_symlink():
                    shutil.rmtree(item)
                else:
                    item.unlink()
            except OSError:
                pass
    PLAYGROUND_DIR.mkdir(parents=True, exist_ok=True)
    for name, content in SAMPLE_FILES.items():
        target = PLAYGROUND_DIR / name
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8")
            if name.endswith(".sh"):
                try:
                    target.chmod(0o755)
                except OSError:
                    pass


# ─── PTY session manager ──────────────────────────────────────────────────────

_lock = threading.Condition()          # guards everything below + wakes streams
_sessions: dict[str, "PtySession"] = {}
_client_streams: dict[str, int] = {}   # client_id → number of open SSE streams
_client_gen: dict[str, int] = {}       # client_id → latest stream generation (supersedes stale reload streams)
_client_seen: dict[str, float] = {}    # client_id → last time a stream was open


class PtySession:
    """One shell process attached to a pseudo-terminal."""

    def __init__(self, client_id: str, shell: str, cols: int, rows: int):
        self.id = uuid.uuid4().hex[:12]
        self.client_id = client_id
        self.shell = shell
        self.created = time.time()
        self.buffer = ""                # scrollback (most recent SCROLLBACK_CHARS)
        self.total = 0                  # total chars ever produced (monotonic offset)
        self.exited = False
        self.exit_code = None
        self._decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
        self.pid, self.fd = self._spawn(cols, rows)
        threading.Thread(target=self._reader, name=f"pty-{self.id}", daemon=True).start()

    # -- process creation -----------------------------------------------------
    def _spawn(self, cols: int, rows: int):
        env = {
            "TERM": "xterm-256color",
            "COLORTERM": "truecolor",
            "LANG": os.environ.get("LANG", "C.UTF-8") or "C.UTF-8",
            "HOME": str(PLAYGROUND_DIR),
            "USER": os.environ.get("USER") or os.environ.get("LOGNAME") or "student",
            "LOGNAME": os.environ.get("USER") or os.environ.get("LOGNAME") or "student",
            "SHELL": "/bin/bash" if self.shell == "bash" else str(MINISHELL),
            "PATH": f"{GUARD_BIN_DIR}:{os.environ.get('PATH', '/usr/local/bin:/usr/bin:/bin')}",
            "PG_ROOT": str(PLAYGROUND_DIR),
            "PG_PROJECT_ROOT": str(PROJECT_ROOT),
            "PLAYGROUND_SHELL": self.shell,
        }
        if self.shell == "bash":
            argv = ["/bin/bash", "--noprofile", "--rcfile", str(BASH_RC), "-i"]
        else:
            argv = [str(MINISHELL)]

        pid, fd = pty.fork()            # fork + setsid + make slave the controlling TTY
        if pid == 0:                    # ── child ──
            try:
                os.closerange(3, 4096)  # don't leak server sockets / other PTYs into the shell
                os.chdir(PLAYGROUND_DIR)
                os.execvpe(argv[0], argv, env)
            except Exception as exc:    # pragma: no cover - only on exec failure
                os.write(2, f"\r\n[playground] failed to start {argv[0]}: {exc}\r\n".encode())
            finally:
                os._exit(127)

        _set_winsize(fd, cols, rows)    # ── parent ──
        return pid, fd

    # -- output pump ----------------------------------------------------------
    def _reader(self):
        while True:
            try:
                data = os.read(self.fd, 65536)
            except OSError:             # EIO: slave side closed (shell exited)
                data = b""
            if not data:
                break
            self._append(self._decoder.decode(data))
        self._append(self._decoder.decode(b"", final=True))
        self._reap()

    def _append(self, text: str):
        if not text:
            return
        with _lock:
            self.buffer += text
            if len(self.buffer) > SCROLLBACK_CHARS:
                self.buffer = self.buffer[-SCROLLBACK_CHARS:]
            self.total += len(text)
            _lock.notify_all()

    def _reap(self):
        code = None
        for _ in range(50):
            try:
                wpid, status = os.waitpid(self.pid, os.WNOHANG)
            except ChildProcessError:
                break
            if wpid == self.pid:
                code = os.waitstatus_to_exitcode(status)
                break
            time.sleep(0.05)
        try:
            os.close(self.fd)
        except OSError:
            pass
        with _lock:
            self.exited = True
            self.exit_code = code
            _lock.notify_all()

    # -- control --------------------------------------------------------------
    def write(self, data: str):
        if self.exited:
            return
        payload = data.encode("utf-8", errors="replace")
        while payload:
            try:
                n = os.write(self.fd, payload)
            except BlockingIOError:
                time.sleep(0.01)
                continue
            except OSError:
                return
            payload = payload[n:]

    def resize(self, cols: int, rows: int):
        if not self.exited:
            _set_winsize(self.fd, cols, rows)   # kernel sends SIGWINCH to the foreground job

    def interrupt(self):
        """Send SIGINT to the terminal's foreground process group (like Ctrl+C)."""
        self.write("\x03")

    def kill(self):
        """Terminate the shell and every job it started (its whole session)."""
        for sig in (signal.SIGHUP, signal.SIGTERM, signal.SIGKILL):
            targets = _session_pids(self.pid)
            if not self.exited:
                targets.add(self.pid)
            if not targets:
                return
            for pid in targets:
                try:
                    os.kill(pid, sig)
                except OSError:
                    pass
            deadline = time.time() + 0.6
            while time.time() < deadline:
                if self.exited and not _session_pids(self.pid):
                    return
                time.sleep(0.05)

    def info(self, include_buffer: bool = False) -> dict:
        with _lock:
            buf = self.buffer
            tot = self.total
            exited = self.exited
            code = self.exit_code
        out = {
            "id": self.id,
            "shell": self.shell,
            "shell_label": SHELLS.get(self.shell, self.shell),
            "pid": self.pid,
            "exited": exited,
            "exit_code": code,
            "created": self.created,
            "total": tot,
        }
        if include_buffer:
            out["buffer"] = buf
        return out


def _iter_proc_stats():
    """Yield (pid, comm, state, ppid, pgrp, session) from Linux /proc."""
    try:
        entries = os.listdir("/proc")
    except OSError:
        return
    for entry in entries:
        if not entry.isdigit():
            continue
        pid = int(entry)
        try:
            with open(f"/proc/{pid}/stat", "rb") as fh:
                stat = fh.read().decode(errors="replace")
            lpar = stat.index("(")
            rpar = stat.rindex(")")
            comm = stat[lpar + 1 : rpar]
            fields = stat[rpar + 2 :].split()
            yield pid, comm, fields[0], int(fields[1]), int(fields[2]), int(fields[3])
        except (OSError, ValueError, IndexError):
            continue


def _session_pids(session_id: int) -> set:
    """PIDs whose POSIX session id == session_id (the shell + background jobs)."""
    return {pid for pid, _c, _st, _ppid, _pg, sid in _iter_proc_stats() if sid == session_id}


def _read_proc_cmdline(pid: int, fallback: str) -> str:
    """Return human-readable command line from /proc/<pid>/cmdline."""
    try:
        with open(f"/proc/{pid}/cmdline", "rb") as fh:
            raw = fh.read()
        parts = [p.decode(errors="replace") for p in raw.split(b"\x00") if p]
        if parts:
            text = " ".join(parts)
            return text[:180] + ("..." if len(text) > 180 else "")
    except OSError:
        pass
    return fallback


_STATE_LABELS = {
    "R": "Running",
    "S": "Sleeping",
    "D": "Disk Wait",
    "Z": "Zombie",
    "T": "Stopped",
    "t": "Tracing",
}


def _set_winsize(fd: int, cols: int, rows: int):
    cols = max(20, min(int(cols or 80), 500))
    rows = max(5, min(int(rows or 24), 200))
    try:
        fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
    except OSError:
        pass


def _valid_client_id(value) -> str:
    value = str(value or "")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", value):
        abort(400, description="Invalid client id.")
    return value


def _get_session(sid: str, client_id: str | None = None) -> PtySession:
    with _lock:
        sess = _sessions.get(sid)
    if sess is None or (client_id and sess.client_id != client_id):
        abort(404, description="Terminal session not found.")
    return sess


def _remove_session(sess: PtySession):
    threading.Thread(target=sess.kill, daemon=True).start()
    with _lock:
        _sessions.pop(sess.id, None)
        _lock.notify_all()


def _reaper():
    """Kill shells whose browser page has been gone for CLIENT_IDLE_TIMEOUT."""
    while True:
        time.sleep(20)
        now = time.time()
        doomed = []
        with _lock:
            for sess in list(_sessions.values()):
                cid = sess.client_id
                if _client_streams.get(cid, 0) > 0:
                    continue
                last = _client_seen.get(cid, sess.created)
                if now - last > CLIENT_IDLE_TIMEOUT:
                    doomed.append(sess)
        for sess in doomed:
            _remove_session(sess)


def shutdown_all():
    with _lock:
        sessions = list(_sessions.values())
        _sessions.clear()
    for sess in sessions:
        sess.kill()


if PTY_SUPPORTED:
    threading.Thread(target=_reaper, name="pty-reaper", daemon=True).start()
    import atexit
    atexit.register(shutdown_all)


# ─── PTY endpoints ────────────────────────────────────────────────────────────

def _require_pty():
    if PUBLIC_DEMO:
        abort(403, description="Interactive PTY terminals are disabled in public demo mode. Run locally for full Linux PTY access.")
    if not PTY_SUPPORTED:
        abort(501, description="PTY terminals need Linux / WSL2.")


@bp.route("/api/pty/info", methods=["GET"])
def pty_info():
    return jsonify({
        "success": True,
        "supported": PTY_ENABLED,
        "public_demo": PUBLIC_DEMO,
        "shells": [
            {"id": "minishell", "label": SHELLS["minishell"], "available": MINISHELL.exists()},
            {"id": "bash", "label": SHELLS["bash"], "available": Path("/bin/bash").exists()},
        ],
        "max_sessions": MAX_SESSIONS,
        "playground_dir": str(PLAYGROUND_DIR),
    })


@bp.route("/api/pty/sessions", methods=["GET"])
def pty_list():
    _require_pty()
    cid = _valid_client_id(request.args.get("client"))
    with _lock:
         raw_sessions = [s for s in _sessions.values() if s.client_id == cid]
    items = [s.info(include_buffer=True) for s in raw_sessions]
    items.sort(key=lambda s: s["created"])
    return jsonify({"success": True, "sessions": items})


@bp.route("/api/pty/sessions", methods=["POST"])
def pty_create():
    _require_pty()
    body = request.get_json(silent=True) or {}
    cid = _valid_client_id(body.get("client"))
    shell = body.get("shell", "minishell")
    if shell not in SHELLS:
        return jsonify({"success": False, "error": f"Unknown shell '{shell}'."}), 400
    if shell == "minishell" and not MINISHELL.exists():
        return jsonify({"success": False, "error": "./minishell is not built. Run `make` first."}), 409

    with _lock:
        if len(_sessions) >= MAX_SESSIONS:
            return jsonify({"success": False,
                            "error": f"Too many terminals open (max {MAX_SESSIONS}). Close one first."}), 429
    ensure_playground()
    sess = PtySession(cid, shell, body.get("cols", 100), body.get("rows", 30))

    # Wait briefly (up to 350ms) so the freshly exec'd shell prints its initial
    # banner/prompt BEFORE we expose the session or accept scripted commands.
    deadline = time.time() + 0.35
    with _lock:
        while sess.total == 0 and not sess.exited:
            rem = deadline - time.time()
            if rem <= 0:
                break
            _lock.wait(timeout=min(0.04, rem))
        _sessions[sess.id] = sess
        _client_seen[cid] = time.time()
        _lock.notify_all()

    return jsonify({"success": True, "session": sess.info(include_buffer=True)})


@bp.route("/api/pty/sessions/<sid>", methods=["DELETE"])
def pty_delete(sid):
    cid = _valid_client_id(request.args.get("client"))
    sess = _get_session(sid, cid)
    _remove_session(sess)
    return jsonify({"success": True})


@bp.route("/api/pty/sessions/<sid>/input", methods=["POST"])
def pty_input(sid):
    body = request.get_json(silent=True) or {}
    sess = _get_session(sid, _valid_client_id(body.get("client")))
    data = body.get("data", "")
    if not isinstance(data, str) or len(data) > MAX_INPUT_CHARS:
        return jsonify({"success": False, "error": "Invalid input payload."}), 400
    sess.write(data)
    return jsonify({"success": True})


@bp.route("/api/pty/sessions/<sid>/resize", methods=["POST"])
def pty_resize(sid):
    body = request.get_json(silent=True) or {}
    sess = _get_session(sid, _valid_client_id(body.get("client")))
    sess.resize(body.get("cols", 80), body.get("rows", 24))
    return jsonify({"success": True})


@bp.route("/api/pty/sessions/<sid>/signal", methods=["POST"])
def pty_signal(sid):
    body = request.get_json(silent=True) or {}
    sess = _get_session(sid, _valid_client_id(body.get("client")))
    if body.get("signal") == "SIGINT":
        sess.interrupt()
    return jsonify({"success": True})


def _client_session_map(client_id: str) -> dict[int, dict]:
    """Snapshot active non-exited PTY sessions owned by client_id keyed by root pid."""
    with _lock:
        _client_seen[client_id] = time.time()
        return {
            sess.pid: {
                "sid": sess.id,
                "shell": sess.shell,
                "shell_label": SHELLS.get(sess.shell, sess.shell),
                "created": sess.created,
            }
            for sess in _sessions.values()
            if sess.client_id == client_id and not sess.exited and sess.pid > 0
        }


@bp.route("/api/pty/processes", methods=["GET"])
def pty_processes():
    """List live OS processes (/proc) inside the client's active PTY sessions."""
    _require_pty()
    cid = _valid_client_id(request.args.get("client"))
    sess_map = _client_session_map(cid)
    if not sess_map:
        return jsonify({"success": True, "processes": [], "session_count": 0})

    procs = []
    for pid, comm, state, ppid, pgrp, sid_num in _iter_proc_stats():
        meta = sess_map.get(sid_num)
        if meta is None:
            continue
        is_root = pid == sid_num
        if is_root:
            cmd_display = "./minishell (C99 POSIX shell)" if meta["shell"] == "minishell" else "bash -i (playground shell)"
        else:
            cmd_display = _read_proc_cmdline(pid, f"[{comm}]" if state == "Z" else comm)
        procs.append({
            "pid": pid,
            "ppid": ppid,
            "pgrp": pgrp,
            "sid": meta["sid"],
            "session_pid": sid_num,
            "shell": meta["shell"],
            "shell_label": meta["shell_label"],
            "state": state,
            "state_label": _STATE_LABELS.get(state, state),
            "comm": comm,
            "cmd": cmd_display,
            "is_root": is_root,
        })
    procs.sort(key=lambda p: (sess_map[p["session_pid"]]["created"], not p["is_root"], p["pid"]))
    return jsonify({"success": True, "processes": procs, "session_count": len(sess_map)})


_ALLOWED_PROC_SIGNALS = {
    "SIGTERM": signal.SIGTERM,
    "SIGKILL": signal.SIGKILL,
    "SIGINT": signal.SIGINT,
}


@bp.route("/api/pty/processes/<int:pid>/signal", methods=["POST"])
def pty_process_signal(pid):
    """Send SIGTERM/SIGKILL/SIGINT to a child process running inside a client PTY."""
    _require_pty()
    body = request.get_json(silent=True) or {}
    cid = _valid_client_id(body.get("client"))
    sig_name = str(body.get("signal") or "SIGTERM").upper()
    sig = _ALLOWED_PROC_SIGNALS.get(sig_name)
    if sig is None:
        return jsonify({"success": False, "error": "Unsupported signal."}), 400

    sess_map = _client_session_map(cid)
    matched_sid = None
    for proc_pid, _c, _st, _ppid, _pg, sid_num in _iter_proc_stats():
        if proc_pid == pid and sid_num in sess_map:
            matched_sid = sid_num
            break
    if matched_sid is None:
        return jsonify({"success": False, "error": "Process not found in your active terminals."}), 404
    if pid == matched_sid and sig_name != "SIGINT":
        return jsonify({"success": False, "error": "Use the tab close button to terminate the root shell."}), 400

    try:
        os.kill(pid, sig)
    except ProcessLookupError:
        return jsonify({"success": False, "error": "Process already exited."}), 404
    except PermissionError:
        return jsonify({"success": False, "error": "Permission denied."}), 403
    return jsonify({"success": True, "pid": pid, "signal": sig_name})


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


@bp.route("/api/pty/events", methods=["GET"])
def pty_events():
    """One multiplexed Server-Sent-Events stream for all terminals of a page."""
    _require_pty()
    cid = _valid_client_id(request.args.get("client"))

    def generate():
        sent: dict[str, int] = {}        # sid → offset already delivered
        exit_sent: set[str] = set()
        with _lock:
            my_gen = _client_gen.get(cid, 0) + 1
            _client_gen[cid] = my_gen
            _client_streams[cid] = _client_streams.get(cid, 0) + 1
            _client_seen[cid] = time.time()
            _lock.notify_all()           # wake & close any superseded stream from an older reload
        try:
            yield "retry: 1200\n\n"
            last_ping = time.time()
            while True:
                events = []
                with _lock:
                    if _client_gen.get(cid) != my_gen:
                        return

                    def pending():
                        if _client_gen.get(cid) != my_gen:
                            return True
                        for s in _sessions.values():
                            if s.client_id != cid:
                                continue
                            if sent.get(s.id, -1) < s.total or (s.exited and s.id not in exit_sent):
                                return True
                        return any(sid not in _sessions for sid in sent)

                    if not pending():
                        _lock.wait(timeout=6)
                    if _client_gen.get(cid) != my_gen:
                        return
                    _client_seen[cid] = time.time()

                    for sid in [k for k in sent if k not in _sessions]:
                        sent.pop(sid, None)
                        exit_sent.discard(sid)
                        events.append(_sse("closed", {"id": sid}))

                    for s in _sessions.values():
                        if s.client_id != cid:
                            continue
                        offset = sent.get(s.id)
                        buf_start = s.total - len(s.buffer)
                        if offset is None or offset < buf_start:
                            events.append(_sse("snapshot", {
                                "id": s.id,
                                "data": s.buffer,
                                "start": buf_start,
                                "total": s.total,
                            }))
                            sent[s.id] = s.total
                        elif offset < s.total:
                            events.append(_sse("output", {
                                "id": s.id,
                                "data": s.buffer[offset - buf_start:],
                                "start": offset,
                                "total": s.total,
                            }))
                            sent[s.id] = s.total
                        if s.exited and s.id not in exit_sent:
                            exit_sent.add(s.id)
                            events.append(_sse("exit", {"id": s.id, "code": s.exit_code}))

                if events:
                    yield "".join(events)
                elif time.time() - last_ping >= 5:
                    yield ": ping\n\n"     # keep-alive; also detects closed browsers quickly
                    last_ping = time.time()
        finally:
            with _lock:
                _client_streams[cid] = max(0, _client_streams.get(cid, 1) - 1)
                _client_seen[cid] = time.time()

    # Do not pass hop-by-hop 'Connection' header (forbidden by WSGI PEP 3333).
    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    return Response(stream_with_context(generate()), mimetype="text/event-stream", headers=headers)


# ─── Sandboxed file API (Files panel + editor) ────────────────────────────────

_SAFE_PART = re.compile(r"^[A-Za-z0-9_.\- ]{1,80}$")


def _resolve(rel: str, must_exist: bool = True) -> Path:
    rel = (rel or "").replace("\\", "/").strip().strip("/")
    if not rel:
        abort(400, description="Path is required.")
    parts = rel.split("/")
    if len(parts) > 6 or any(p in ("", ".", "..") or not _SAFE_PART.match(p) for p in parts):
        abort(400, description=f"Unsafe path '{rel}'. Use letters, digits, '.', '_', '-'.")
    root = PLAYGROUND_DIR.resolve()
    target = (root / rel).resolve()
    if not target.is_relative_to(root) or target == root:
        abort(400, description="Path escapes the playground.")
    if must_exist and not target.exists():
        abort(404, description=f"'{rel}' does not exist.")
    return target


def _is_elf_binary(path: Path) -> bool:
    """Return True if path is a compiled ELF executable (DrvFs marks all files +x)."""
    if path.suffix:
        return False
    try:
        with path.open("rb") as fh:
            return fh.read(4) == b"\x7fELF"
    except OSError:
        return False


@bp.route("/api/playground/files", methods=["GET"])
def files_list():
    # Do NOT call ensure_playground() here — otherwise deleted starter files immediately reappear.
    # Starter files are seeded once at server startup and restored explicitly via POST /api/playground/reset.
    PLAYGROUND_DIR.mkdir(parents=True, exist_ok=True)
    root = PLAYGROUND_DIR.resolve()
    entries = []

    def walk(folder: Path, depth: int):
        try:
            children = sorted(folder.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
        except OSError:
            return
        for child in children:
            if child.name.startswith(".") or len(entries) >= MAX_LIST_ENTRIES:
                continue
            is_dir = child.is_dir() and not child.is_symlink()
            try:
                st = child.stat()
            except OSError:
                continue
            entries.append({
                "path": child.relative_to(root).as_posix(),
                "name": child.name,
                "type": "dir" if is_dir else "file",
                "depth": depth,
                "size": 0 if is_dir else st.st_size,
                "mtime": st.st_mtime,
                "executable": (not is_dir) and _is_elf_binary(child),
            })
            if is_dir and depth < 3:
                walk(child, depth + 1)

    walk(root, 0)
    return jsonify({"success": True, "root": str(root), "entries": entries})


@bp.route("/api/playground/file", methods=["GET"])
def file_read():
    rel = (request.args.get("path") or "").replace("\\", "/").strip().strip("/")
    raw_parts = [p for p in rel.split("/") if p]
    if PUBLIC_DEMO and any(p.startswith(".") for p in raw_parts):
        abort(403, description="Hidden files are not readable in public demo mode.")
    target = _resolve(rel)
    if target.is_dir():
        return jsonify({"success": False, "error": "That is a directory."}), 400
    if target.stat().st_size > MAX_FILE_BYTES:
        return jsonify({"success": False, "error": "File is too large to open in the editor."}), 413
    raw = target.read_bytes()
    if b"\x00" in raw[:4096]:
        return jsonify({"success": False, "binary": True,
                        "error": "Binary file (e.g. a compiled program) — run it from the terminal instead."}), 415
    return jsonify({"success": True, "path": request.args.get("path"),
                    "content": raw.decode("utf-8", errors="replace")})


@bp.route("/api/playground/file", methods=["PUT"])
def file_write():
    body = request.get_json(silent=True) or {}
    content = body.get("content", "")
    if not isinstance(content, str) or len(content.encode("utf-8")) > MAX_FILE_BYTES:
        return jsonify({"success": False, "error": "Content too large."}), 413
    target = _resolve(body.get("path"), must_exist=False)
    if target.is_dir():
        return jsonify({"success": False, "error": "That is a directory."}), 400
    target.parent.mkdir(parents=True, exist_ok=True)
    existed = target.exists()
    target.write_text(content.replace("\r\n", "\n").replace("\r", "\n"), encoding="utf-8")
    if target.suffix == ".sh":
        try:
            target.chmod(0o755)
        except OSError:
            pass
    return jsonify({"success": True, "created": not existed})


@bp.route("/api/playground/folder", methods=["POST"])
def folder_create():
    body = request.get_json(silent=True) or {}
    target = _resolve(body.get("path"), must_exist=False)
    target.mkdir(parents=True, exist_ok=True)
    return jsonify({"success": True})


@bp.route("/api/playground/file", methods=["DELETE"])
def file_delete():
    target = _resolve(request.args.get("path"))
    if target.is_dir():
        shutil.rmtree(target)
    else:
        target.unlink()
    return jsonify({"success": True})


@bp.route("/api/playground/reset", methods=["POST"])
def playground_reset():
    ensure_playground(reset=True)
    return jsonify({"success": True})
