"""
app.py — Flask backend for the Mini Shell Web Interface

This server bridges the browser and the existing compiled C Mini Shell
binary (../minishell).  For every command received from the browser it:

  1. Validates the command against a strict allowlist.
  2. Launches the C minishell binary as a subprocess (shell=False).
  3. Pipes the command followed by 'exit' to minishell's stdin.
  4. Captures stdout/stderr with a 10-second timeout.
  5. Strips the shell banner, prompts, and goodbye line.
  6. Returns cleaned output as JSON.

Actual execution path:
  Browser → Flask /api/run
           → ./minishell  (subprocess.Popen, shell=False)
               → shell_loop()
               → parse_line()
               → fork()
               → execvp()   (child process)
               → waitpid()  (parent waits)
           → output → browser

Security:
  - Binds to 127.0.0.1 only (never LAN / internet).
  - Strict command + argument allowlist; unknown commands return 403.
  - shell=False everywhere.
  - 10-second hard timeout per command.
  - File-system commands are restricted to web/demo_sandbox/.
"""

import os
import re
import secrets
import shutil
import socket
import subprocess
from pathlib import Path

from flask import Flask, jsonify, render_template, request, Response
from flask_cors import CORS

from experiments_data import get_all_experiments, get_experiment
from viva_data import get_viva_qa
from lab_runner import (
    run_experiment,
    get_current_code,
    save_code,
    reset_workspace,
    load_completed_experiments,
    toggle_completion,
    reset_all_progress,
    reset_all_workspaces,
    get_code_filename,
    get_workspace_dir
)
from playground import (
    bp as playground_bp,
    ensure_playground,
    ACCESS_TOKEN as PLAYGROUND_TOKEN,
    PTY_ENABLED,
    PUBLIC_DEMO,
    is_allowed_host,
)

# ─── Paths ────────────────────────────────────────────────────────────────────

WEB_DIR       = Path(__file__).resolve().parent          # .../mini-shell/web/
PROJECT_ROOT  = WEB_DIR.parent                           # .../mini-shell/
MINISHELL     = PROJECT_ROOT / "minishell"               # compiled C binary
SANDBOX_DIR   = WEB_DIR / "demo_sandbox"                 # safe working directory
STATIC_DIR    = WEB_DIR / "static"                       # static folder
TEMPLATES_DIR = WEB_DIR / "templates"                    # templates folder

def init_demo_sandbox(clean: bool = False) -> None:
    """Ensure demo_sandbox exists with clean presentation files; wipe first if clean=True."""
    SANDBOX_DIR.mkdir(exist_ok=True)
    if clean:
        for item in SANDBOX_DIR.iterdir():
            if item.is_dir():
                shutil.rmtree(item)
            elif item.is_file():
                item.unlink()

    sample_readme = SANDBOX_DIR / "README.md"
    if not sample_readme.exists():
        try:
            sample_readme.write_text(
                "01 | University : Green University of Bangladesh (GUB)\n"
                "02 | Course     : CSE 402 - Operating Systems Lab\n"
                "03 | Section    : 232-D5 (B.Sc. in CSE - Day)\n"
                "04 | Instructor : Ms. Abida Sultana (abida@cse.green.edu.bd)\n"
                "05 | Student 1  : Md. Ekra Islam Ohi (ID: 232002068)\n"
                "06 | Student 2  : Ayshi Sarkar (ID: 232002079)\n"
                "07 | Core Shell : C99 POSIX Mini Shell using fork() & execvp()\n"
                "08 | IPC & I/O  : Kernel pipe(), dup2(), and open() redirection\n"
                "09 | Process    : waitpid(WNOHANG) for 0 zombie processes\n"
                "10 | Built-ins  : Parent chdir(), getcwd(), export, jobs, history\n",
                encoding="utf-8"
            )
        except Exception:
            pass

    sample_welcome = SANDBOX_DIR / "welcome.txt"
    if not sample_welcome.exists():
        try:
            sample_welcome.write_text(
                "Hello! This file is inside the Mini Shell demo sandbox.\n"
                "Commands like 'cat welcome.txt' execute via fork() and execvp() in C.\n",
                encoding="utf-8"
            )
        except Exception:
            pass


init_demo_sandbox(clean=False)

# ─── Flask setup ──────────────────────────────────────────────────────────────

app = Flask(
    __name__,
    static_folder=str(STATIC_DIR),
    template_folder=str(TEMPLATES_DIR),
    static_url_path="/static"
)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.jinja_env.auto_reload = True
# Restrict CORS strictly to localhost origins (never wildcard '*' on code-executing APIs).
_LOCAL_ORIGINS = re.compile(r"^https?://(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$")
CORS(app, resources={r"/api/(?!pty|playground).*": {"origins": _LOCAL_ORIGINS}})

_LOCAL_HOSTS = {"127.0.0.1", "localhost", "[::1]"}


def _host_only(value: str) -> str:
    value = (value or "").strip().lower()
    if value.startswith("["):
        return value.split("]")[0] + "]"
    return value.split(":")[0]


@app.before_request
def _guard_mutating_api():
    """Require allowed host + same-origin + per-run token on all mutating / code-executing /api/* calls."""
    path = request.path or ""
    if not path.startswith("/api/"):
        return None
    if path.startswith("/api/pty") or path.startswith("/api/playground"):
        return None  # guarded by playground_bp._guard_request
    if request.method not in ("POST", "PUT", "DELETE", "PATCH"):
        return None

    if not is_allowed_host(request.host):
        return jsonify({"success": False, "error": "Request host is not allowed."}), 403

    origin = request.headers.get("Origin")
    if origin:
        m = re.match(r"^https?://([^/]+)$", origin.strip())
        if not m or not is_allowed_host(m.group(1)) or m.group(1).lower() != request.host.lower():
            return jsonify({"success": False, "error": "Cross-origin request rejected."}), 403

    token = request.headers.get("X-Playground-Token") or ""
    if not secrets.compare_digest(token, PLAYGROUND_TOKEN):
        return jsonify({"success": False, "error": "Invalid or missing API token. Reload the page."}), 403
    return None

# Linux Playground: real PTY terminals (./minishell or bash) + sandboxed files.
# Its endpoints are deliberately NOT CORS-enabled and require a per-run token.
app.register_blueprint(playground_bp)
ensure_playground()

@app.after_request
def add_no_cache_headers(response):
    """Prevent aggressive browser caching during development and demonstration."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

# ─── Allowlist ────────────────────────────────────────────────────────────────
#
# Maps command name → list of allowed argument regex patterns.
#   []   = command takes no arguments at all
#   None = arguments validated by SAFE_TOKEN_RE / SAFE_NAME_RE below

ALLOWED = {
    "help":   [],
    "pwd":    [],
    "cd":     None,   # safely bounded strictly inside SANDBOX_DIR
    "ls":     [r"^-[alh]{1,4}$", r"^\.$", r"^\.\.$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
    "date":   [],
    "whoami": [],
    "echo":   None,
    "cat":    None,   # filename validated + sandboxed
    "mkdir":  None,   # filename validated + sandboxed
    "touch":  None,   # filename validated + sandboxed
    "rm":     None,   # filename validated + sandboxed
    "rmdir":  None,   # filename validated + sandboxed
    "grep":   [r"^-[incv]{1,4}$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
    "wc":     [r"^-[lwc]{1,3}$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
    "head":   [r"^-[n][0-9]{1,3}$", r"^[0-9]{1,3}$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
    "tail":   [r"^-[n][0-9]{1,3}$", r"^[0-9]{1,3}$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
    "sort":   [r"^-[run]{1,3}$", r"^[a-zA-Z0-9_.\-]{1,64}$"],
}

# Commands whose file arguments must stay inside SANDBOX_DIR
SANDBOX_CMDS = {"cat", "mkdir", "touch", "rm", "rmdir"}

# Safe token: printable, no shell metacharacters
SAFE_TOKEN = re.compile(r'^[a-zA-Z0-9_.\-/]{1,128}$')
# Safe bare filename (no path separators)
SAFE_NAME  = re.compile(r'^[a-zA-Z0-9_.\-]{1,64}$')
# Safe text inside quoted echo argument
SAFE_ECHO  = re.compile(r'^[^$`|&;><(){}[\]!\\\n\r]{1,128}$')

# ─── Helpers ──────────────────────────────────────────────────────────────────

PROMPT = "minishell> "

BANNER = {
    "========================================",
    "Mini Shell — OS Lab Project (C)",
    "Type 'help' for available commands.",
    "Type 'exit' to quit.",
    "Goodbye! Exiting Mini Shell.",
}


def strip_chrome(raw: str) -> str:
    """Remove the banner, prompts, and goodbye line from minishell output."""
    out = []
    for line in raw.splitlines():
        s = line.strip()
        while s.startswith(PROMPT):
            s = s[len(PROMPT):].strip()
        if s in BANNER or not s:
            continue
        out.append(s)
    return "\n".join(out).strip()


def validate(cmd: str, args: list) -> tuple:
    """Return (True, '') or (False, reason_string)."""
    if cmd not in ALLOWED:
        return False, f"'{cmd}' is not in the allowed command list."

    patterns = ALLOWED[cmd]

    if patterns == []:                # no-argument command
        if args:
            return False, f"'{cmd}' takes no arguments in this interface."
        return True, ""

    for arg in args:
        if cmd == "echo":
            if not SAFE_ECHO.match(arg):
                return False, f"Argument '{arg}' contains disallowed characters."
        elif not SAFE_TOKEN.match(arg):
            return False, f"Argument '{arg}' contains disallowed characters."
        if cmd in SANDBOX_CMDS:
            if not SAFE_NAME.match(arg) or ".." in arg:
                return False, f"Filename '{arg}' is not a safe filename."
        elif cmd == "cd":
            if len(args) > 1:
                return False, "'cd' accepts at most one directory argument."
            if not (arg in (".", "..") or SAFE_NAME.match(arg)) or (".." in arg and arg != ".."):
                return False, f"Directory '{arg}' is restricted inside demo_sandbox."
        elif patterns is not None:
            if ".." in arg and not (cmd == "ls" and arg == ".."):
                return False, f"Argument '{arg}' contains disallowed path traversal."
            if not any(re.fullmatch(p, arg) for p in patterns):
                return False, f"Argument '{arg}' is not permitted for '{cmd}'."

    if cmd == "echo":
        full = " ".join(args)
        if re.search(r'[$`|&;><(){}[\]!\\\n\r]', full):
            return False, "echo argument contains disallowed characters."

    return True, ""


def _lex_web_command(raw: str) -> list:
    """
    Quote-aware lexer splitting raw input into (token, is_operator) pairs.
    Raises ValueError on unclosed quotes or dangerous shell characters.
    """
    tokens = []
    i = 0
    n = len(raw)

    while i < n:
        while i < n and raw[i] in " \t\r\n":
            i += 1
        if i >= n:
            break

        ch = raw[i]
        if ch in "$`;(){}\\!&":
            raise ValueError(f"Disallowed shell metacharacter '{ch}'.")

        if ch in ("|", "<", ">"):
            if ch == ">" and i + 1 < n and raw[i + 1] == ">":
                tokens.append((">>", True))
                i += 2
            else:
                tokens.append((ch, True))
                i += 1
            continue

        buf = []
        quote = None
        while i < n:
            c = raw[i]
            if quote is None:
                if c in " \t\r\n|<>":
                    break
                if c in "$`;(){}\\!&":
                    raise ValueError(f"Disallowed shell metacharacter '{c}'.")
                if c in ("'", '"'):
                    quote = c
                    i += 1
                    continue
                buf.append(c)
                i += 1
            else:
                if c == quote:
                    quote = None
                    i += 1
                    continue
                if c in "$`;\\!&":
                    raise ValueError(f"Disallowed character '{c}' inside quotes.")
                buf.append(c)
                i += 1

        if quote is not None:
            raise ValueError(f"Unclosed {quote} quote.")

        tokens.append(("".join(buf), False))

    return tokens


def resolve_sandbox_cwd(cwd_rel: str) -> Path:
    """Resolve cwd_rel strictly inside SANDBOX_DIR, defaulting to SANDBOX_DIR."""
    root = SANDBOX_DIR.resolve()
    rel = (cwd_rel or ".").strip().lstrip("/\\")
    if not rel or rel == ".":
        return root
    try:
        candidate = (root / rel).resolve()
        if candidate.is_relative_to(root) and candidate.is_dir():
            return candidate
    except Exception:
        pass
    return root


def validate_command_line(raw: str) -> tuple:
    """
    Validate full web terminal input supporting quotes, '|' pipelines,
    and sandboxed '<', '>', '>>' redirections while blocking everything unsafe.
    """
    try:
        toks = _lex_web_command(raw)
    except ValueError as exc:
        return False, str(exc), None

    if not toks:
        return False, "Empty command.", None

    # Split into pipeline stages on unquoted '|'
    stages = []
    curr = []
    for tok, is_op in toks:
        if is_op and tok == "|":
            if not curr:
                return False, "Syntax error near '|'.", None
            stages.append(curr)
            curr = []
        else:
            curr.append((tok, is_op))
    if not curr:
        return False, "Incomplete command after '|'.", None
    stages.append(curr)

    if len(stages) > 4:
        return False, "Too many pipeline stages (max 4).", None

    parsed_stages = []
    for stage in stages:
        args = []
        redirects = []
        idx = 0
        while idx < len(stage):
            tok, is_op = stage[idx]
            if is_op and tok in ("<", ">", ">>"):
                if idx + 1 >= len(stage) or stage[idx + 1][1]:
                    return False, f"Expected filename after '{tok}'.", None
                fname = stage[idx + 1][0]
                if not SAFE_NAME.match(fname) or ".." in fname:
                    return False, f"Redirection target '{fname}' is not a safe bare filename.", None
                redirects.append({"op": tok, "file": fname})
                idx += 2
            else:
                args.append(tok)
                idx += 1

        if not args:
            return False, "Missing command in pipeline stage.", None

        cmd, cmd_args = args[0].lower(), args[1:]
        if cmd == "cd" and len(stages) > 1:
            return False, "'cd' cannot be used inside a pipeline.", None

        ok, reason = validate(cmd, cmd_args)
        if not ok:
            return False, reason, None
        parsed_stages.append((cmd, cmd_args, redirects))

    return True, "", parsed_stages


def build_execution_trace(stages: list) -> dict:
    """Build truthful C99/POSIX execution telemetry matching src/shell.c behavior."""
    builtins = {"help", "pwd", "cd", "exit"}
    num_stages = len(stages)
    has_redir = any(bool(redirs) for _, _, redirs in stages)

    stage_items = []
    for cmd, args, redirs in stages:
        stage_items.append({
            "cmd": cmd,
            "args": args,
            "kind": "builtin" if cmd in builtins else "external",
            "redirects": redirs,
        })

    # Single un-redirected built-in executes directly in the parent process
    if num_stages == 1 and not has_redir and stages[0][0] in builtins:
        cmd = stages[0][0]
        syscalls = ["parse_line()", "is_builtin()"]
        if cmd == "pwd":
            syscalls.append("getcwd()")
        elif cmd == "cd":
            syscalls.append("chdir()")
        else:
            syscalls.append("printf()")
        return {
            "mode": "builtin",
            "label": "Parent Built-in (No fork)",
            "summary": f"'{cmd}' executes directly inside the parent C process so shell state updates in place.",
            "stages": stage_items,
            "syscalls": syscalls,
        }

    syscalls = ["parse_line()"]
    if num_stages > 1:
        syscalls.append(f"pipe() x{num_stages - 1}")
    syscalls.append(f"fork() x{num_stages}")
    if num_stages > 1 or has_redir:
        syscalls.append("dup2()")
    if has_redir:
        syscalls.append("open()")
    if any(s["kind"] == "external" for s in stage_items):
        syscalls.append("execvp()")
    syscalls.append("waitpid(pids[i], &wstatus, 0)")

    return {
        "mode": "pipeline" if num_stages > 1 else "external",
        "label": f"POSIX Pipeline (x{num_stages})" if num_stages > 1 else "Fork + Exec Child",
        "summary": (
            f"Chained {num_stages} stages connected via kernel pipes and reaped sequentially."
            if num_stages > 1
            else "Parent forked an isolated child process, loaded the binary via execvp(), and waited."
        ),
        "stages": stage_items,
        "syscalls": syscalls,
    }


def sandboxed(cmd: str, args: list) -> tuple:
    """
    Because cwd is set to SANDBOX_DIR for the C process, safe relative filenames
    operate directly inside the sandbox directory without needing path expansion.
    This prevents spaces in parent directory paths from breaking argument parsing.
    """
    return cmd, args


def run_in_shell(command_line: str, cwd: Path = None, timeout: int = 10) -> dict:
    """
    Spawn the C minishell binary, pipe command_line + 'exit' to stdin,
    capture output, clean it, and return a result dict.
    """
    if not MINISHELL.exists():
        return {
            "output": "",
            "error": (
                f"minishell binary not found at {MINISHELL}.\n"
                "Run  make  inside the mini-shell directory first."
            ),
            "success": False,
        }

    exec_dir = cwd if cwd is not None else SANDBOX_DIR
    stdin_data = f"{command_line}\nexit\n"

    try:
        proc = subprocess.Popen(
            [str(MINISHELL)],          # explicit path, shell=False
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=str(exec_dir),         # run inside bounded sandbox directory
            text=True,
            shell=False,               # NEVER shell=True
        )
        stdout, stderr = proc.communicate(input=stdin_data, timeout=timeout)

        return {
            "output":  strip_chrome(stdout),
            "error":   stderr.strip(),
            "success": True,
        }

    except subprocess.TimeoutExpired:
        proc.kill()
        proc.communicate()
        return {"output": "", "error": f"Timed out after {timeout}s.", "success": False}
    except FileNotFoundError:
        return {"output": "", "error": f"Cannot execute: {MINISHELL}", "success": False}
    except OSError as exc:
        if getattr(exc, "winerror", None) == 193:
            return {
                "output": "",
                "error": (
                    f"Platform notice: '{MINISHELL.name}' is a compiled Linux ELF binary.\n"
                    "To execute commands live through this C binary, run this Flask web server\n"
                    "inside an Ubuntu/Linux/WSL2 environment where Linux ELF binaries execute natively.\n"
                    "(Windows error WinError 193: Linux binary cannot be executed by the Windows kernel)."
                ),
                "success": False,
            }
        return {"output": "", "error": str(exc), "success": False}
    except Exception as exc:  # pylint: disable=broad-except
        return {"output": "", "error": str(exc), "success": False}


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template(
        "index.html",
        shell_available=MINISHELL.exists(),
        playground_token=PLAYGROUND_TOKEN,
        playground_supported=PTY_ENABLED,
        public_demo=PUBLIC_DEMO,
    )


@app.route("/api/run", methods=["POST"])
def api_run():
    """
    POST /api/run   Body: {"command": "ls -l | wc -l", "cwd": "."}
    Response:       {"output":"...","error":"...","success":true,"command":"...","cwd":"."}

    Every successful call travels:
      Browser -> Flask -> ./minishell -> fork() -> pipe()/dup2()/execvp() -> waitpid() -> browser
    """
    data = request.get_json(silent=True)
    if not data or "command" not in data:
        return jsonify({"error": "Missing 'command' field.", "success": False}), 400

    raw = str(data["command"]).strip()
    if not raw:
        return jsonify({"error": "Empty command.", "success": False}), 400
    if len(raw) > 256:
        return jsonify({"error": "Command too long.", "success": False}), 400

    ok, reason, stages = validate_command_line(raw)
    if not ok:
        return jsonify({"output": "", "error": f"Blocked: {reason}",
                        "success": False, "command": raw}), 403

    sandbox_root = SANDBOX_DIR.resolve()
    exec_cwd = resolve_sandbox_cwd(str(data.get("cwd", ".")))
    trace = build_execution_trace(stages)

    # Ensure no stage (e.g. `ls ..` at sandbox root) inspects paths outside demo_sandbox/
    for st_cmd, st_args, _ in stages:
        if st_cmd == "ls":
            for arg in st_args:
                if arg.startswith("-"):
                    continue
                target_ls = (exec_cwd / arg).resolve()
                if not target_ls.is_relative_to(sandbox_root):
                    return jsonify({
                        "output": "",
                        "error": "Blocked: cannot inspect paths outside demo_sandbox/ root directory.",
                        "success": False,
                        "command": raw,
                        "cwd": "." if exec_cwd == sandbox_root else exec_cwd.relative_to(sandbox_root).as_posix(),
                        "trace": trace,
                    }), 403

    # Bounded directory change inside demo_sandbox via real C built-in cd + pwd
    first_cmd, first_args, _ = stages[0]
    if first_cmd == "cd":
        if not first_args:
            result = run_in_shell("pwd", cwd=sandbox_root)
            result["cwd"] = "."
            if result.get("success") and not result.get("error"):
                result["output"] = "demo_sandbox/"
            result["command"] = raw
            result["trace"] = trace
            return jsonify(result)

        target_arg = first_args[0]
        target_dir = (exec_cwd / target_arg).resolve()
        if not target_dir.is_relative_to(sandbox_root):
            return jsonify({
                "output": "",
                "error": "Blocked: cannot leave demo_sandbox/ root directory.",
                "success": False,
                "command": raw,
                "cwd": "." if exec_cwd == sandbox_root else exec_cwd.relative_to(sandbox_root).as_posix(),
                "trace": trace,
            }), 403

        if not target_dir.is_dir():
            return jsonify({
                "output": "",
                "error": f"cd: {target_arg}: No such directory in demo_sandbox",
                "success": False,
                "command": raw,
                "cwd": "." if exec_cwd == sandbox_root else exec_cwd.relative_to(sandbox_root).as_posix(),
                "trace": trace,
            })

        result = run_in_shell(f"cd {target_arg}\npwd", cwd=exec_cwd)
        rel_cwd = "." if target_dir == sandbox_root else target_dir.relative_to(sandbox_root).as_posix()
        result["cwd"] = rel_cwd
        if not result.get("error"):
            result["output"] = f"demo_sandbox/{'' if rel_cwd == '.' else rel_cwd}"
        result["command"] = raw
        result["trace"] = trace
        return jsonify(result)

    result = run_in_shell(raw, cwd=exec_cwd)
    result["command"] = raw
    result["cwd"] = "." if exec_cwd == sandbox_root else exec_cwd.relative_to(sandbox_root).as_posix()
    result["trace"] = trace
    return jsonify(result)


@app.route("/api/status", methods=["GET"])
def api_status():
    return jsonify({
        "shell_binary": str(MINISHELL),
        "available":    MINISHELL.exists(),
        "sandbox_dir":  str(SANDBOX_DIR),
        "public_demo":  PUBLIC_DEMO,
    })


@app.route("/api/sandbox", methods=["GET"])
def api_sandbox():
    """List files and subdirectories inside the bounded sandbox cwd."""
    sandbox_root = SANDBOX_DIR.resolve()
    target_dir = resolve_sandbox_cwd(str(request.args.get("cwd", ".")))
    rel_cwd = "." if target_dir == sandbox_root else target_dir.relative_to(sandbox_root).as_posix()
    names = []
    detailed = []
    try:
        for p in sorted(target_dir.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
            names.append(p.name)
            is_dir = p.is_dir()
            size = 0 if is_dir else p.stat().st_size
            lines = 0
            if not is_dir and size <= 16384:
                try:
                    lines = len(p.read_text(encoding="utf-8", errors="replace").splitlines())
                except Exception:
                    lines = 0
            detailed.append({
                "name": p.name,
                "is_dir": is_dir,
                "size": size,
                "lines": lines,
            })
    except Exception:  # pylint: disable=broad-except
        pass
    return jsonify({"cwd": rel_cwd, "files": names, "entries": detailed})


@app.route("/api/sandbox/file", methods=["GET"])
def api_sandbox_file():
    """Safely preview a text file inside the bounded demo_sandbox cwd."""
    sandbox_root = SANDBOX_DIR.resolve()
    target_dir = resolve_sandbox_cwd(str(request.args.get("cwd", ".")))
    name = str(request.args.get("name", "")).strip()
    if not name or not SAFE_NAME.match(name) or ".." in name:
        return jsonify({"success": False, "error": "Invalid filename."}), 400
    target = (target_dir / name).resolve()
    if not target.is_relative_to(sandbox_root) or not target.is_file():
        return jsonify({"success": False, "error": "File not found in demo_sandbox."}), 404
    size = target.stat().st_size
    if size > 16384:
        return jsonify({"success": False, "error": "File too large to preview."}), 413
    content = target.read_text(encoding="utf-8", errors="replace")
    return jsonify({
        "success": True,
        "name": name,
        "size": size,
        "lines": len(content.splitlines()),
        "content": content,
    })


# ─── 70 Practical Experiments API ──────────────────────────────────────────────

@app.route("/api/experiments", methods=["GET"])
def api_experiments():
    """Return catalogue list with completion status."""
    completed_set = set(load_completed_experiments())
    catalog = []
    for exp in get_all_experiments():
        catalog.append({
            "id": exp["id"],
            "module": exp.get("module"),
            "manual": exp.get("manual"),
            "page": exp.get("page"),
            "title": exp.get("title"),
            "code_type": exp.get("code_type", "sh"),
            "status": exp.get("status", "Complete"),
            "completed": exp["id"] in completed_set,
        })
    return jsonify({
        "total": len(catalog),
        "completed_count": len(completed_set),
        "experiments": catalog
    })


@app.route("/api/experiments/<exp_id>", methods=["GET"])
def api_experiment_detail(exp_id):
    """Return full experiment metadata and workspace code."""
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    completed_set = set(load_completed_experiments())
    current_code = get_current_code(exp_id, exp["reference_code"])
    
    return jsonify({
        "id": exp["id"],
        "module": exp.get("module"),
        "manual": exp.get("manual"),
        "page": exp.get("page"),
        "title": exp.get("title"),
        "objective": exp.get("objective"),
        "original_code": exp.get("original_code"),
        "reference_code": exp.get("reference_code"),
        "current_code": current_code,
        "default_input": exp.get("default_input", ""),
        "compile_cmd": exp.get("compile_cmd", ""),
        "run_cmd": exp.get("run_cmd", ""),
        "expected_output": exp.get("expected_output", ""),
        "code_type": exp.get("code_type", "sh"),
        "status": exp.get("status", "Complete"),
        "completed": exp["id"] in completed_set,
        "viva_qa": get_viva_qa(exp),
    })


@app.route("/api/experiments/reset-progress", methods=["POST"])
def api_reset_progress():
    """Reset all completed experiment checkmarks back to 0."""
    if PUBLIC_DEMO:
        return jsonify({"success": False, "error": "Progress reset is disabled in public demo mode."}), 403
    reset_all_progress()
    return jsonify({"success": True, "completed_count": 0})


@app.route("/api/reset-all", methods=["POST"])
def api_reset_all():
    """Factory reset: progress -> 0, wipe all experiment workspaces, and restore clean demo_sandbox & playground."""
    if PUBLIC_DEMO:
        return jsonify({"success": False, "error": "Factory reset is disabled in public demo mode."}), 403
    reset_all_progress()
    cleared = reset_all_workspaces()
    init_demo_sandbox(clean=True)
    ensure_playground(reset=True)
    sandbox_files = sorted(p.name for p in SANDBOX_DIR.iterdir())
    return jsonify({
        "success": True,
        "completed_count": 0,
        "cleared_workspaces": cleared,
        "sandbox_files": sandbox_files,
    })


@app.route("/api/experiments/report", methods=["GET"])
def api_experiments_report():
    """Return compact bundle of experiments for one-click printable lab report."""
    scope = (request.args.get("scope") or "completed").strip().lower()
    exp_id_param = (request.args.get("exp_id") or "").strip().upper()
    completed_set = set(load_completed_experiments())
    all_exps = get_all_experiments()

    selected = []
    for exp in all_exps:
        include = (
            scope == "all"
            or (scope == "completed" and exp["id"] in completed_set)
            or (scope == "active" and exp_id_param and exp["id"] == exp_id_param)
            or (scope in ("commands", "scripting", "c_prog") and exp.get("module") == scope)
        )
        if include:
            selected.append({
                "id": exp["id"],
                "module": exp.get("module"),
                "manual": exp.get("manual"),
                "page": exp.get("page"),
                "title": exp.get("title"),
                "objective": exp.get("objective"),
                "code_type": exp.get("code_type", "sh"),
                "completed": exp["id"] in completed_set,
                "current_code": get_current_code(exp["id"], exp["reference_code"]),
                "expected_output": exp.get("expected_output", ""),
            })

    return jsonify({
        "total": len(all_exps),
        "completed_count": len(completed_set),
        "items": selected,
    })


@app.route("/api/experiments/<exp_id>/run", methods=["POST"])
def api_run_experiment(exp_id):
    """Compile (if C) and execute code in isolated workspace."""
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    data = request.get_json(silent=True) or {}
    raw_code = data.get("code")
    if raw_code is not None and str(raw_code).strip():
        code = str(raw_code)
    else:
        code = exp["reference_code"]

    raw_stdin = data.get("stdin")
    if raw_stdin is not None and str(raw_stdin).strip():
        stdin_input = str(raw_stdin).strip()
    else:
        stdin_input = exp.get("default_input", "")

    save_to_ws = bool(data.get("save", True))

    if PUBLIC_DEMO:
        norm_ref = exp["reference_code"].replace("\r\n", "\n").replace("\r", "\n").strip()
        norm_submitted = ("" if raw_code is None else str(raw_code)).replace("\r\n", "\n").replace("\r", "\n").strip()
        if norm_submitted and norm_submitted != norm_ref:
            return jsonify({
                "compiled": False,
                "compile_error": "",
                "stdout": "",
                "stderr": "Public demo executes verified reference code only. Run locally to edit and execute custom scripts.",
                "exit_code": -1,
                "elapsed_ms": 0,
                "timed_out": False,
            }), 403
        if len(stdin_input) > 512:
            return jsonify({
                "compiled": False,
                "compile_error": "",
                "stdout": "",
                "stderr": "Public demo limits stdin to 512 characters.",
                "exit_code": -1,
                "elapsed_ms": 0,
                "timed_out": False,
            }), 400
        code = exp["reference_code"]
        save_to_ws = False

    try:
        result = run_experiment(
            exp_id, code, stdin_input,
            reference_code=exp["reference_code"],
            save=save_to_ws,
        )
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({
            "compiled": False,
            "compile_error": "",
            "stdout": "",
            "stderr": f"Backend execution error: {exc}",
            "exit_code": -1,
            "elapsed_ms": 0,
            "timed_out": False,
        })
    return jsonify(result)


@app.route("/api/experiments/<exp_id>/save", methods=["POST"])
def api_save_experiment(exp_id):
    """Save user modifications to the experiment workspace."""
    if PUBLIC_DEMO:
        return jsonify({"success": False, "error": "Workspaces are read-only in public demo mode."}), 403
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    data = request.get_json(silent=True) or {}
    code = data.get("code", "")
    ok = save_code(exp_id, code)
    return jsonify({"success": ok, "message": "Code saved to workspace." if ok else "Failed to save code."})


@app.route("/api/experiments/<exp_id>/reset", methods=["POST"])
def api_reset_experiment(exp_id):
    """Reset workspace back to Verified Reference Code."""
    if PUBLIC_DEMO:
        return jsonify({"success": False, "error": "Workspaces are read-only in public demo mode."}), 403
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    ref_code = exp["reference_code"]
    clean_code = reset_workspace(exp_id, ref_code)
    return jsonify({
        "success": True,
        "current_code": clean_code,
        "message": "Workspace reset to Verified Reference Code."
    })


@app.route("/api/experiments/<exp_id>/toggle", methods=["POST"])
def api_toggle_experiment(exp_id):
    """Toggle completion mark for experiment."""
    if PUBLIC_DEMO:
        return jsonify({"success": False, "error": "Completion badges are read-only in public demo mode."}), 403
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    is_done = toggle_completion(exp_id)
    completed_count = len(load_completed_experiments())
    return jsonify({"success": True, "completed": is_done, "completed_count": completed_count})


@app.route("/api/experiments/<exp_id>/download", methods=["GET"])
def api_download_experiment(exp_id):
    """Download the experiment code as .c or .sh file."""
    exp = get_experiment(exp_id)
    if not exp:
        return jsonify({"error": f"Experiment '{exp_id}' not found.", "success": False}), 404

    current_code = get_current_code(exp_id, exp["reference_code"])
    filename = f"{exp_id}_{get_code_filename(exp_id)}"
    return Response(
        current_code,
        mimetype="text/plain",
        headers={"Content-Disposition": f"attachment; filename=\"{filename}\""}
    )


# ─── Entry point ──────────────────────────────────────────────────────────────

def _get_wsl_excluded_port_ranges():
    """Return Windows TCP excluded port ranges when running under WSL2."""
    netsh = shutil.which("netsh.exe")
    if not netsh:
        return []
    ranges = []
    for proto in ("ipv4", "ipv6"):
        try:
            proc = subprocess.run(
                [netsh, "interface", proto, "show", "excludedportrange", "protocol=tcp"],
                capture_output=True,
                text=True,
                timeout=3,
                check=False,
            )
            for line in proc.stdout.splitlines():
                m = re.match(r"^\s*(\d+)\s+(\d+)\b", line)
                if m:
                    ranges.append((int(m.group(1)), int(m.group(2))))
        except Exception:
            pass
    return ranges


def _select_port(candidates=(8080, 8081, 8090, 18080, 18081)) -> int:
    """Pick a localhost port that is free locally and not excluded by Windows Hyper-V."""
    env_port = os.environ.get("PORT", "").strip()
    if env_port.isdigit():
        return int(env_port)

    excluded = _get_wsl_excluded_port_ranges()
    for port in candidates:
        if any(lo <= port <= hi for lo, hi in excluded):
            continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return candidates[0]


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = _select_port()
    print("=" * 50)
    print("  Mini Shell Web Interface")
    print("=" * 50)
    print(f"  Shell binary : {MINISHELL}")
    print(f"  Binary found : {MINISHELL.exists()}")
    print(f"  Sandbox      : {SANDBOX_DIR}")
    print(f"  Public demo  : {PUBLIC_DEMO}")
    print(f"  URL          : http://{host}:{port}")
    print("=" * 50)
    # debug=False; defaults to 127.0.0.1 — set HOST=0.0.0.0 only behind a trusted proxy/container.
    # threaded=True: Linux Playground terminals keep a streaming connection open.
    app.run(host=host, port=port, debug=False, threaded=True)
