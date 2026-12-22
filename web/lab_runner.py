"""
lab_runner.py — Practical Linux Execution Runner
Executes Linux Commands, Shell Scripts, and C Programs in isolated per-experiment workspaces.
Works in both native Linux / WSL2 and Windows (via wsl.exe bridge).
"""

import os
import sys
import time
import json
import shlex
import shutil
import threading
import subprocess
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent
WORKSPACES_ROOT = WEB_DIR / "workspaces"
COMPLETION_FILE = WEB_DIR / "completed_experiments.json"
_COMPLETION_LOCK = threading.Lock()

WORKSPACES_ROOT.mkdir(exist_ok=True)

def is_linux():
    return sys.platform.startswith("linux")

def to_wsl_path(path: Path) -> str:
    """Convert a Windows Path to /mnt/c/... path for WSL execution."""
    p_str = str(path.resolve()).replace("\\", "/")
    if len(p_str) > 1 and p_str[1] == ":":
        drive = p_str[0].lower()
        return f"/mnt/{drive}{p_str[2:]}"
    return p_str

def get_workspace_dir(exp_id: str) -> Path:
    ws = WORKSPACES_ROOT / exp_id
    ws.mkdir(exist_ok=True)
    return ws

def _is_c_source(exp_id: str, code: str | None = None) -> bool:
    """Detect whether an experiment or submitted snippet should be compiled as C."""
    if code is not None:
        stripped = code.lstrip()
        if stripped.startswith("#!"):
            return False
        if "#include" in stripped or "int main(" in stripped or "void main(" in stripped:
            return True
        return False
    try:
        from experiments_data import get_experiment
        exp = get_experiment(exp_id)
        return bool(exp and exp.get("code_type") == "c")
    except Exception:
        return False


def get_code_filename(exp_id: str) -> str:
    return "prog.c" if _is_c_source(exp_id) else "script.sh"


def init_workspace(exp_id: str, default_code: str = ""):
    ws = get_workspace_dir(exp_id)
    filename = get_code_filename(exp_id)
    file_path = ws / filename
    if not file_path.exists() and default_code:
        clean_code = default_code.replace('\r\n', '\n').replace('\r', '\n')
        with open(file_path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(clean_code)

    # Ensure common.h only when compiling original C manual semaphore code
    if _is_c_code_needed := (exp_id in ["PROG-24", "PROG-25", "PROG-26", "PROG-27"] and _is_c_source(exp_id, default_code)):
        common_h = ws / "common.h"
        if not common_h.exists():
            manual_common = WEB_DIR.parent / "docs" / "manuals" / "common.h"
            if manual_common.exists():
                shutil.copy(manual_common, common_h)
            else:
                common_h.write_text("#ifndef COMMON_H\n#define COMMON_H\n#define MY_SEM_ID 12345\n#endif\n", encoding="utf-8")
    return file_path

def get_current_code(exp_id: str, default_code: str = "") -> str:
    ws = get_workspace_dir(exp_id)
    filename = get_code_filename(exp_id)
    file_path = ws / filename
    if file_path.exists():
        try:
            return file_path.read_text(encoding="utf-8")
        except Exception:
            return default_code
    else:
        init_workspace(exp_id, default_code)
        return default_code

def save_code(exp_id: str, code: str) -> bool:
    try:
        ws = get_workspace_dir(exp_id)
        filename = get_code_filename(exp_id)
        file_path = ws / filename
        clean_code = code.replace('\r\n', '\n').replace('\r', '\n')
        with open(file_path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(clean_code)
        return True
    except Exception as e:
        print(f"Error saving code for {exp_id}: {e}")
        return False

def reset_workspace(exp_id: str, reference_code: str) -> str:
    ws = get_workspace_dir(exp_id)
    # Remove files in workspace
    for item in ws.iterdir():
        if item.is_file():
            item.unlink()
        elif item.is_dir():
            shutil.rmtree(item)
    # Re-initialize
    clean_code = reference_code.replace('\r\n', '\n').replace('\r', '\n')
    init_workspace(exp_id, clean_code)
    return clean_code

def _write_completed_unlocked(items: list) -> None:
    tmp_path = COMPLETION_FILE.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(sorted(items)), encoding="utf-8")
    os.replace(tmp_path, COMPLETION_FILE)


def load_completed_experiments() -> list:
    with _COMPLETION_LOCK:
        if COMPLETION_FILE.exists():
            try:
                return json.loads(COMPLETION_FILE.read_text(encoding="utf-8"))
            except Exception:
                return []
        return []

def toggle_completion(exp_id: str) -> bool:
    with _COMPLETION_LOCK:
        completed = set()
        if COMPLETION_FILE.exists():
            try:
                completed = set(json.loads(COMPLETION_FILE.read_text(encoding="utf-8")))
            except Exception:
                completed = set()
        if exp_id in completed:
            completed.remove(exp_id)
            is_done = False
        else:
            completed.add(exp_id)
            is_done = True
        _write_completed_unlocked(list(completed))
        return is_done

def reset_all_progress() -> None:
    """Clear all completed experiment markers."""
    with _COMPLETION_LOCK:
        _write_completed_unlocked([])

def reset_all_workspaces() -> int:
    """Delete all cached per-experiment workspace directories/files so fresh reference code loads."""
    cleared = 0
    if WORKSPACES_ROOT.exists():
        for item in WORKSPACES_ROOT.iterdir():
            if item.is_dir():
                shutil.rmtree(item)
                cleared += 1
            elif item.is_file():
                item.unlink()
                cleared += 1
    return cleared

def execute_in_env(cmd_args: list, cwd: Path, stdin_text: str = "", timeout_sec: int = 10) -> dict:
    """Safely executes array command in Linux (natively or via WSL2)."""
    start_time = time.time()
    
    if is_linux():
        exec_cwd = str(cwd)
        full_cmd = cmd_args
    else:
        # Running from Windows: Dispatch to WSL2
        wsl_cwd = to_wsl_path(cwd)
        # Construct command safely for WSL execution
        escaped_args = " ".join(shlex.quote(a) for a in cmd_args)
        full_cmd = ["wsl.exe", "-e", "bash", "-c", f"cd {shlex.quote(wsl_cwd)} && {escaped_args}"]
        exec_cwd = None

    # Clean and normalize newlines to pure LF (\n) to prevent Windows \r from breaking bash reads
    clean_stdin = (stdin_text or "").replace('\r\n', '\n').replace('\r', '\n')
    input_bytes = clean_stdin.encode("utf-8")

    try:
        proc = subprocess.run(
            full_cmd,
            cwd=exec_cwd,
            input=input_bytes,
            capture_output=True,
            timeout=timeout_sec,
            shell=False
        )
        elapsed_ms = int((time.time() - start_time) * 1000)
        stdout_clean = proc.stdout.decode("utf-8", errors="replace").replace('\r\n', '\n')
        stderr_clean = proc.stderr.decode("utf-8", errors="replace").replace('\r\n', '\n')
        return {
            "success": proc.returncode == 0,
            "exit_code": proc.returncode,
            "stdout": stdout_clean,
            "stderr": stderr_clean,
            "elapsed_ms": elapsed_ms,
            "timed_out": False
        }
    except subprocess.TimeoutExpired as te:
        elapsed_ms = int((time.time() - start_time) * 1000)
        out = (te.stdout or b"").decode("utf-8", errors="replace").replace('\r\n', '\n')
        err = (te.stderr or b"").decode("utf-8", errors="replace").replace('\r\n', '\n')
        return {
            "success": False,
            "exit_code": -1,
            "stdout": out,
            "stderr": err + f"\n[Execution Timed Out after {timeout_sec} seconds]",
            "elapsed_ms": elapsed_ms,
            "timed_out": True
        }
    except Exception as e:
        elapsed_ms = int((time.time() - start_time) * 1000)
        return {
            "success": False,
            "exit_code": -1,
            "stdout": "",
            "stderr": f"Execution error: {str(e)}",
            "elapsed_ms": elapsed_ms,
            "timed_out": False
        }

def run_experiment(exp_id: str, code: str, stdin_input: str = "", reference_code: str = "", save: bool = True) -> dict:
    """Full workflow: optionally saves code, compiles if C, executes with input.

    When save=False (e.g. executing read-only Original Manual code), runs from a
    temporary file and removes it afterwards so the workspace's Reference Code
    is never overwritten.
    """
    ws = get_workspace_dir(exp_id)
    if save:
        save_code(exp_id, code)

    is_c = _is_c_source(exp_id, code)

    # Ensure common.h is present when compiling C semaphore manual code
    if is_c and exp_id in ["PROG-24", "PROG-25", "PROG-26", "PROG-27"]:
        common_h = ws / "common.h"
        if not common_h.exists():
            manual_common = WEB_DIR.parent / "docs" / "manuals" / "common.h"
            if manual_common.exists():
                shutil.copy(manual_common, common_h)
            else:
                common_h.write_text("#ifndef COMMON_H\n#define COMMON_H\n#define MY_SEM_ID 12345\n#endif\n", encoding="utf-8")

    # If stdin_input is blank, fallback to manual's default_input for this experiment
    if not (stdin_input or "").strip():
        try:
            from experiments_data import get_experiment
            exp_info = get_experiment(exp_id)
            if exp_info and exp_info.get("default_input"):
                stdin_input = exp_info["default_input"]
        except Exception:
            pass

    # Normalize trailing newline without destroying spaces in sentences or arrays
    if stdin_input and not stdin_input.endswith("\n"):
        stdin_input = stdin_input + "\n"

    src_name = ("prog.c" if save else "_manual_tmp.c") if is_c else ("script.sh" if save else "_manual_tmp.sh")
    bin_name = "prog" if save else "_manual_tmp_prog"
    tmp_paths = []
    if not save:
        src_path = ws / src_name
        src_path.write_text(code.replace("\r\n", "\n"), encoding="utf-8")
        tmp_paths.append(src_path)
        if is_c:
            tmp_paths.append(ws / bin_name)

    try:
        if is_c:
            # C Programming — Compilation step
            compile_args = ["gcc", "-Wall", "-Wextra", "-std=c99", src_name, "-o", bin_name]
            if "pthread.h" in code or exp_id in ["PROG-17", "PROG-18", "PROG-19", "PROG-20", "PROG-21", "PROG-22", "PROG-23"]:
                compile_args.extend(["-pthread"])

            comp_res = execute_in_env(compile_args, cwd=ws, timeout_sec=8)
            if not comp_res["success"]:
                return {
                    "compiled": False,
                    "compile_error": comp_res["stderr"] or comp_res["stdout"],
                    "stdout": "",
                    "stderr": comp_res["stderr"],
                    "exit_code": comp_res["exit_code"],
                    "elapsed_ms": comp_res["elapsed_ms"]
                }

            # Run step
            run_res = execute_in_env([f"./{bin_name}"], cwd=ws, stdin_text=stdin_input, timeout_sec=8)
            return {
                "compiled": True,
                "compile_error": "",
                "stdout": run_res["stdout"],
                "stderr": run_res["stderr"],
                "exit_code": run_res["exit_code"],
                "elapsed_ms": comp_res["elapsed_ms"] + run_res["elapsed_ms"],
                "timed_out": run_res["timed_out"]
            }
        else:
            # Bash script / Linux Command
            run_res = execute_in_env(["bash", src_name], cwd=ws, stdin_text=stdin_input, timeout_sec=8)
            return {
                "compiled": True,
                "compile_error": "",
                "stdout": run_res["stdout"],
                "stderr": run_res["stderr"],
                "exit_code": run_res["exit_code"],
                "elapsed_ms": run_res["elapsed_ms"],
                "timed_out": run_res["timed_out"]
            }
    finally:
        for tp in tmp_paths:
            try:
                if tp.exists():
                    tp.unlink()
            except OSError:
                pass
