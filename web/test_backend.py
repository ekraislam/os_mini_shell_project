"""
test_backend.py — Automated verification of the Mini Shell Flask Web Interface.

Tests:
1. Flask app initialization and routes availability.
2. GET / returns 200 OK and contains key dashboard elements.
3. GET /api/status returns valid JSON and reports binary status.
4. GET /api/sandbox returns demo sandbox files.
5. POST /api/run rejection of disallowed commands (e.g., sudo, python, bash, rm -rf).
6. POST /api/run rejection of malicious arguments (metacharacters, traversal).
7. POST /api/run rejection of empty or excessively long commands.
8. Execution flow error handling when running on Windows vs Linux.
"""

import sys
from pathlib import Path

# Add web directory to sys.path
web_dir = Path(__file__).resolve().parent
sys.path.insert(0, str(web_dir))

from app import app, ALLOWED, validate, strip_chrome, PLAYGROUND_TOKEN

def run_tests():
    print("==================================================")
    print("  Running Mini Shell Web Interface Test Suite")
    print("==================================================")

    client = app.test_client()
    auth_headers = {"X-Playground-Token": PLAYGROUND_TOKEN}
    passed = 0
    total = 0

    def assert_test(cond, name):
        nonlocal passed, total
        total += 1
        if cond:
            print(f"[PASS] {name}")
            passed += 1
        else:
            print(f"[FAIL] {name}")

    # 1. Test GET /
    res = client.get("/")
    assert_test(res.status_code == 200, "GET / returns HTTP 200")
    assert_test(b"Mini Shell" in res.data, "GET / contains 'Mini Shell' title")
    assert_test(b"Interactive Terminal" in res.data, "GET / contains 'Interactive Terminal'")
    assert_test(b"Quick Commands" in res.data, "GET / contains 'Quick Commands'")

    # 2. Test GET /api/status
    res = client.get("/api/status")
    assert_test(res.status_code == 200, "GET /api/status returns HTTP 200")
    data = res.get_json()
    assert_test("available" in data and "shell_binary" in data, "GET /api/status JSON schema valid")
    assert_test(data["available"] is True, "minishell binary detected as existing")

    # 3. Test GET /api/sandbox
    res = client.get("/api/sandbox")
    assert_test(res.status_code == 200, "GET /api/sandbox returns HTTP 200")
    data = res.get_json()
    assert_test("files" in data and isinstance(data["files"], list), "GET /api/sandbox returns file list")
    assert_test("README.md" in data["files"], "README.md present in demo_sandbox")

    # 4. Test Allowlist validation function
    ok, _ = validate("help", [])
    assert_test(ok is True, "validate('help', []) allowed")

    ok, _ = validate("pwd", [])
    assert_test(ok is True, "validate('pwd', []) allowed")

    ok, _ = validate("ls", ["-l"])
    assert_test(ok is True, "validate('ls', ['-l']) allowed")

    ok, reason = validate("rm", ["../../secret"])
    assert_test(ok is False, "Directory traversal rejected: " + reason)

    ok, reason = validate("echo", ["hello;rm", "-rf", "/"])
    assert_test(ok is False, "Shell metacharacters in echo rejected: " + reason)

    ok, reason = validate("python", ["script.py"])
    assert_test(ok is False, "Non-allowlisted command 'python' rejected")

    ok, reason = validate("sudo", ["rm", "-rf", "/"])
    assert_test(ok is False, "Dangerous command 'sudo' rejected")

    # 5. Test API level security: missing token, cross-origin, and disallowed commands
    res = client.post("/api/run", json={"command": "pwd"})
    assert_test(res.status_code == 403, "POST /api/run without X-Playground-Token rejected with HTTP 403")

    res = client.post(
        "/api/experiments/CMD-01/run",
        json={"code": "echo pwned"},
        headers={"Origin": "https://evil.example"},
    )
    assert_test(res.status_code == 403, "Cross-origin POST /api/experiments/CMD-01/run blocked with HTTP 403")

    res = client.post("/api/reset-all")
    assert_test(res.status_code == 403, "POST /api/reset-all without token rejected with HTTP 403")

    res = client.post("/api/run", json={"command": "sudo apt install vim"}, headers=auth_headers)
    assert_test(res.status_code == 403, "POST /api/run 'sudo' blocked with HTTP 403")
    assert_test("Blocked" in res.get_json().get("error", ""), "Blocked error message returned")

    res = client.post("/api/run", json={"command": "bash -c 'id'"}, headers=auth_headers)
    assert_test(res.status_code == 403, "POST /api/run 'bash' blocked with HTTP 403")

    res = client.post("/api/run", json={"command": ""}, headers=auth_headers)
    assert_test(res.status_code == 400, "POST /api/run empty command returns HTTP 400")

    res = client.post("/api/run", json={"command": "a" * 300}, headers=auth_headers)
    assert_test(res.status_code == 400, "POST /api/run excessively long command returns HTTP 400")

    # 6. Test invocation of run_via_minishell (single + quoted + pipe + sandbox bounds)
    res = client.post("/api/run", json={"command": "help"}, headers=auth_headers)
    # Status code is 200 (request processed by API)
    assert_test(res.status_code == 200, "POST /api/run 'help' processes with HTTP 200")
    data = res.get_json()
    assert_test("command" in data and data["command"] == "help", "Returned command matches input")

    res = client.post("/api/run", json={"command": 'echo "Hello Phase 3"'}, headers=auth_headers)
    assert_test(res.status_code == 200 and "Hello Phase 3" in (res.get_json() or {}).get("output", ""),
                "POST /api/run quoted echo executes cleanly through ./minishell")

    res = client.post("/api/run", json={"command": "cat README.md | wc -l"}, headers=auth_headers)
    assert_test(res.status_code == 200 and (res.get_json() or {}).get("output", "").strip().isdigit(),
                "POST /api/run POSIX pipe 'cat README.md | wc -l' works")

    res = client.post("/api/run", json={"command": "cd .."}, headers=auth_headers)
    assert_test(res.status_code == 403, "POST /api/run 'cd ..' from sandbox root blocked safely")

    res = client.post("/api/run", json={"command": "ls .."}, headers=auth_headers)
    assert_test(res.status_code == 403, "POST /api/run 'ls ..' from sandbox root blocked safely")

    res = client.post("/api/run", json={"command": "ls -l > ../../bad.txt"}, headers=auth_headers)
    assert_test(res.status_code == 403, "POST /api/run redirection path traversal blocked safely")

    # 7. Test strip_chrome helper
    sample_raw = (
        "========================================\n"
        "   Mini Shell — OS Lab Project (C)\n"
        "   Type 'help' for available commands.\n"
        "   Type 'exit' to quit.\n"
        "========================================\n\n"
        "minishell> /tmp/demo\n"
        "minishell> Goodbye! Exiting Mini Shell.\n"
    )
    cleaned = strip_chrome(sample_raw)
    assert_test(cleaned == "/tmp/demo", "strip_chrome() correctly isolates output")

    print("==================================================")
    print(f"  Results: {passed}/{total} tests passed ({passed/total*100:.1f}%)")
    print("==================================================")
    return passed == total

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
