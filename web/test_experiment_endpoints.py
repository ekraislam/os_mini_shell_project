"""
test_experiment_endpoints.py — Verify all 70 Experiment API endpoints & token security
"""

import sys
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(WEB_DIR))

from app import app, SANDBOX_DIR, PLAYGROUND_TOKEN
from lab_runner import WORKSPACES_ROOT, COMPLETION_FILE

def test_api():
    client = app.test_client()
    auth = {"X-Playground-Token": PLAYGROUND_TOKEN}
    saved_progress = COMPLETION_FILE.read_text(encoding="utf-8") if COMPLETION_FILE.exists() else None
    try:
        _run_endpoint_checks(client, auth)
    finally:
        if saved_progress is not None:
            COMPLETION_FILE.write_text(saved_progress, encoding="utf-8")


def _run_endpoint_checks(client, auth):

    # 1. GET /api/experiments
    res = client.get("/api/experiments")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    data = res.get_json()
    assert data["total"] == 70, f"Expected 70 experiments, got {data['total']}"
    ids = {exp["id"] for exp in data["experiments"]}
    expected_ids = (
        {f"CMD-{i:02d}" for i in range(1, 12)}
        | {f"SH-{i:02d}" for i in range(1, 33)}
        | {f"PROG-{i:02d}" for i in range(1, 28)}
    )
    missing = sorted(expected_ids - ids)
    assert not missing, f"Missing expected experiment IDs: {missing}"
    print(f"[PASS] GET /api/experiments: {data['total']} experiments listed (CMD-01..11, SH-01..32, PROG-01..27)")

    # 2. GET /api/experiments/CMD-01
    res = client.get("/api/experiments/CMD-01")
    assert res.status_code == 200
    data = res.get_json()
    assert data["id"] == "CMD-01"
    assert "current_code" in data
    assert "reference_code" in data
    assert "viva_qa" in data and len(data["viva_qa"]) >= 2
    print(f"[PASS] GET /api/experiments/CMD-01: details + viva_qa retrieved ({data['title']})")

    # 2b. GET /api/experiments/report (all + active + module filter)
    res_rep = client.get("/api/experiments/report?scope=all")
    assert res_rep.status_code == 200
    rep_data = res_rep.get_json()
    assert rep_data["total"] == 70 and len(rep_data["items"]) == 70
    res_act = client.get("/api/experiments/report?scope=active&exp_id=SH-32")
    assert res_act.status_code == 200 and [x["id"] for x in res_act.get_json()["items"]] == ["SH-32"]
    res_mod = client.get("/api/experiments/report?scope=scripting")
    assert res_mod.status_code == 200 and len(res_mod.get_json()["items"]) == 32
    print(f"[PASS] GET /api/experiments/report: all(70), active(SH-32), scripting(32) verified")

    # 3. POST /api/experiments/CMD-01/run (unauthenticated rejected, authenticated passes)
    res_unauth = client.post("/api/experiments/CMD-01/run", json={"code": data["reference_code"]})
    assert res_unauth.status_code == 403, f"Expected 403 without token, got {res_unauth.status_code}"
    res = client.post("/api/experiments/CMD-01/run", json={"code": data["reference_code"]}, headers=auth)
    assert res.status_code == 200
    run_res = res.get_json()
    assert run_res["exit_code"] == 0
    print(f"[PASS] POST /api/experiments/CMD-01/run: token-guarded & executed in {run_res['elapsed_ms']}ms")

    # 4. POST /api/experiments/PROG-01/run (Bash FCFS)
    res_prog = client.get("/api/experiments/PROG-01")
    prog_data = res_prog.get_json()
    res_run = client.post("/api/experiments/PROG-01/run", json={
        "code": prog_data["reference_code"],
        "stdin": prog_data["default_input"]
    }, headers=auth)
    assert res_run.status_code == 200
    run_c_res = res_run.get_json()
    assert run_c_res["compiled"] is True
    assert run_c_res["exit_code"] == 0
    print(f"[PASS] POST /api/experiments/PROG-01/run: ran FCFS successfully ({run_c_res['elapsed_ms']}ms)")

    # 5. Toggle completion
    res_tog = client.post("/api/experiments/PROG-01/toggle", headers=auth)
    assert res_tog.status_code == 200
    print(f"[PASS] POST /api/experiments/PROG-01/toggle: toggled completion")

    # 6. Download
    res_dl = client.get("/api/experiments/PROG-01/download")
    assert res_dl.status_code == 200
    assert "attachment" in res_dl.headers.get("Content-Disposition", "")
    print(f"[PASS] GET /api/experiments/PROG-01/download: downloaded source file")

    # 7. Reset Progress cleanly back to 0
    res_rst = client.post("/api/experiments/reset-progress", headers=auth)
    assert res_rst.status_code == 200 and res_rst.get_json()["completed_count"] == 0
    print("[PASS] POST /api/experiments/reset-progress: progress reset cleanly to 0")

    # 8. Global Factory Reset Everything (/api/reset-all)
    tmp_sandbox_file = SANDBOX_DIR / "_tmp_reset_test.txt"
    tmp_sandbox_file.write_text("temporary artifact", encoding="utf-8")
    client.post("/api/experiments/CMD-01/toggle", headers=auth)
    client.post("/api/experiments/CMD-01/save", json={"code": "#!/bin/bash\necho modified\n"}, headers=auth)

    res_all = client.post("/api/reset-all", headers=auth)
    assert res_all.status_code == 200
    all_data = res_all.get_json()
    assert all_data["success"] is True
    assert all_data["completed_count"] == 0
    assert not tmp_sandbox_file.exists(), "Temporary sandbox file should be deleted"
    assert (SANDBOX_DIR / "README.md").exists(), "Default README.md should remain"
    assert (SANDBOX_DIR / "welcome.txt").exists(), "Default welcome.txt should remain"
    assert list(WORKSPACES_ROOT.iterdir()) == [], "All cached experiment workspaces should be cleared"
    print("[PASS] POST /api/reset-all: progress, workspaces, and demo_sandbox factory reset verified")

    print("=" * 60)
    print("  ALL EXPERIMENT ENDPOINTS VERIFIED AND PASSING 100%!")
    print("=" * 60)

if __name__ == "__main__":
    test_api()
