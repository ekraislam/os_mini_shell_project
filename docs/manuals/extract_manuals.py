#!/usr/bin/env python3
"""Extract text from all 10 OS Lab PDF manuals."""
from pdfminer.high_level import extract_text
import os

manuals_dir = "/mnt/c/Users/hp/Downloads"
out_dir = "/mnt/c/Users/hp/Desktop/project proposal/mini-shell/docs/manuals"

files = {
    "OS_Lab_Ex_01.pdf": "OS_Lab_Ex_01",
    "OS_Lab_Ex_02.pdf": "OS_Lab_Ex_02",
    "OS_Lab_Ex_03.pdf": "OS_Lab_Ex_03",
    "OS_Lab_Ex_04.pdf": "OS_Lab_Ex_04",
    "OS_Lab_Ex_05.pdf": "OS_Lab_Ex_05",
    "OS_Lab_Ex_06.pdf": "OS_Lab_Ex_06",
    "OS_Lab_Ex_07.pdf": "OS_Lab_Ex_07",
    "OS_Lab_Ex_08.pdf": "OS_Lab_Ex_08",
    "OS_Lab_Ex_09__1_.pdf": "OS_Lab_Ex_09",
    "OS_Lab_Ex_10.pdf": "OS_Lab_Ex_10",
}

for fname, outname in files.items():
    path = os.path.join(manuals_dir, fname)
    outpath = os.path.join(out_dir, outname + ".txt")
    try:
        text = extract_text(path)
        with open(outpath, "w", encoding="utf-8") as f:
            f.write(text)
        print(f"OK: {fname} -> {len(text)} chars")
    except Exception as e:
        print(f"FAIL: {fname}: {e}")

print("All done.")
