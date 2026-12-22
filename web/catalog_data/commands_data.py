"""
commands_data.py — Linux Commands Experiments (CMD-01 to CMD-11)
Directly mapped from Manual 01 and Manual 02 (CSE 310, GUB).
"""

COMMANDS_EXPERIMENTS = [
    {
        "id": "CMD-01",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "1-2",
        "title": "The Command Line & Shell Environment",
        "objective": "To understand the Linux terminal, bash shell environment, and shell identification variables.",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.1.2:
echo $SHELL
# Output: /bin/bash""",
        "reference_code": """#!/bin/bash
# CMD-01: Verified Reference Code
echo "=== Shell Environment Verification ==="
echo "Current Shell Path   : $SHELL"
echo "Bash Version         : $BASH_VERSION"
echo "Current User         : $(whoami)"
echo "Home Directory       : $HOME"
echo "System Architecture  : $(uname -m)"
echo "Operating System     : $(uname -s)"
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """/bin/bash""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-02",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "2",
        "title": "Directory Operations & Navigation",
        "objective": "Practice essential directory commands: pwd, ls, cd, cd .., and cd ~.",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.2.1 - 2.2.5:
pwd
ls
cd
cd ..
cd ~""",
        "reference_code": """#!/bin/bash
# CMD-02: Verified Reference Code
echo "1. Current Directory (pwd):"
pwd

echo -e "\n2. Creating a demo directory structure:"
mkdir -p demo_folder/sub_folder
ls -la

echo -e "\n3. Changing directory into demo_folder:"
cd demo_folder && pwd

echo -e "\n4. Navigating one level up with 'cd ..':"
cd .. && pwd

echo -e "\n5. Navigating to home with 'cd ~' simulation:"
(cd ~ && pwd)
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """/home/<username>""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-03",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "2-3",
        "title": "File Manipulation Commands",
        "objective": "Learn to create, copy, move, rename, and remove files and directories using touch, cp, mv, rm, mkdir, rmdir.",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.2.6 - 2.2.14:
cp
mv
rm
touch
mkdir
rmdir
chmod
clear
exit""",
        "reference_code": r"""#!/bin/bash
# CMD-03: Verified Reference Code
mkdir -p work_dir && rm -rf work_dir/* && cd work_dir

echo "--- Creating empty files with touch ---"
touch file1.txt file2.txt file3.txt
ls -l file*.txt

echo -e "\n--- Copying file1.txt to file1_copy.txt (cp) ---"
cp file1.txt file1_copy.txt
ls -l file1*.txt

echo -e "\n--- Renaming file2.txt to file2_renamed.txt (mv) ---"
mv file2.txt file2_renamed.txt
ls -l file2*.txt

echo -e "\n--- Creating and removing an empty directory (mkdir / rmdir) ---"
mkdir -p test_empty_dir
ls -d test_empty_dir
rmdir test_empty_dir
echo "test_empty_dir removed."

echo -e "\n--- Deleting file3.txt (rm) ---"
rm file3.txt
echo "file3.txt deleted. Remaining files:"
ls -l
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """file1.txt file2_renamed.txt file1_copy.txt created and manipulated successfully.""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-04",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "4-5",
        "title": "Vi Text Editor Modes & Operations",
        "objective": "Master modal text editing in Vi: Insert mode, Command/Edit mode, saving (:w, :wq, ZZ), and discarding (:q!).",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.3 & 2.3.1:
# Insert Mode: press i
# Edit Mode: press Esc
# Saving & Exiting:
# ZZ    - Save and exit
# :q!   - Discard all changes and exit
# :w    - Save file but don't exit
# :wq   - Save and exit""",
        "reference_code": """#!/bin/bash
# CMD-04: Verified Reference Code
# Simulates non-interactive verification of Vi editor buffer save
echo "=== Vi Editor Modal Command Verification ==="
echo "Creating a file simulating Vi Insert mode (i) followed by Save (:wq)..."

cat << 'EOF' > vi_demo.txt
Line 1: Operating Systems Practical Lab
Line 2: Vi is a powerful modal command-line editor
Line 3: Created in Insert mode (i), saved with :wq
EOF

echo "File content created via simulated Vi workflow:"
cat vi_demo.txt

echo -e "\nVi Command Summary Reference:"
echo "  [i]   -> Switch to Insert mode (typing text)"
echo "  [Esc] -> Return to Command / Edit mode"
echo "  [:w]  -> Write buffer to disk"
echo "  [:wq] -> Write buffer and quit editor"
echo "  [:q!] -> Force quit without saving changes"
echo "  [ZZ]  -> Save and quit shortcut"
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """Line 1: Operating Systems Practical Lab
Line 2: Vi is a powerful modal command-line editor
Line 3: Created in Insert mode (i), saved with :wq""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-05",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "5",
        "title": "File Globbing and Wildcards",
        "objective": "Use Linux wildcards (*, ?, []) to match groups of files and directory paths efficiently.",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.4:
# * - represents zero or more characters
# ? - represents a single character
# [] - represents a range of characters""",
        "reference_code": r"""#!/bin/bash
# CMD-05: Verified Reference Code
mkdir -p sandbox_files && rm -rf sandbox_files/* && cd sandbox_files
touch doc1.txt doc2.txt doc10.txt image.png notes.md test1.c test2.c

echo "--- 1. Asterisk wildcard (*) matches all .txt files ---"
ls -1 *.txt

echo -e "\n--- 2. Question mark (?) matches exactly one character (doc?.txt) ---"
ls -1 doc?.txt

echo -e "\n--- 3. Bracket range ([]) matches specific characters ([1-2]) ---"
ls -1 test[1-2].c

echo -e "\n--- 4. Combining wildcards: doc* ---"
ls -1 doc*
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """doc1.txt
doc2.txt
doc10.txt""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-06",
        "module": "commands",
        "manual": "OS_Lab_Ex_01.pdf",
        "page": "5-7",
        "title": "File Security and Permissions (chmod)",
        "objective": "Understand Linux read/write/execute permissions (rwx) for user, group, and others using ls -l and chmod.",
        "original_code": """# From OS_Lab_Ex_01.pdf Section 2.5:
ls -l frog.png
# -rwxr----x 1 harry users 2.7K Jan 4 07:32 frog.png
chmod g+x frog.png
chmod u-w frog.png
chmod g+wx frog.png
chmod go-x frog.png""",
        "reference_code": r"""#!/bin/bash
# CMD-06: Verified Reference Code
# Use a native Linux directory so chmod bits apply accurately on WSL2/DrvFs
SANDBOX="/tmp/cmd06_perm_$$"
mkdir -p "$SANDBOX" && trap 'rm -rf "$SANDBOX"' EXIT
cd "$SANDBOX"

touch frog.png
chmod 741 frog.png

echo "1. Initial permissions:"
ls -l frog.png | awk '{print $1, $NF}'

echo -e "\n2. Grant execute to group (chmod g+x):"
chmod g+x frog.png
ls -l frog.png | awk '{print $1, $NF}'

echo -e "\n3. Revoke write from owner (chmod u-w):"
chmod u-w frog.png
ls -l frog.png | awk '{print $1, $NF}'

echo -e "\n4. Assign multiple permissions (chmod g+wx):"
chmod g+wx frog.png
ls -l frog.png | awk '{print $1, $NF}'

echo -e "\n5. Revoke execute from group and others (chmod go-x):"
chmod go-x frog.png
ls -l frog.png | awk '{print $1, $NF}'
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """-rwxr----x frog.png
-rwxr-x--x frog.png
-r-xr-x--x frog.png
-r-xrwx--x frog.png
-r-xrw---- frog.png""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-07",
        "module": "commands",
        "manual": "OS_Lab_Ex_02.pdf",
        "page": "2-3",
        "title": "Text Filters: Head, Tail, Sort, and Nl",
        "objective": "Manipulate textual data streams using head, tail, sort, and line numbering (nl) with options.",
        "original_code": """# From OS_Lab_Ex_02.pdf Section 2.1:
head [-number of lines to print] [path]
tail [-number of lines to print] [path]
sort [-options] [path]
nl [-options] [path]
# nl -s specifies separator, -w specifies padding""",
        "reference_code": """#!/bin/bash
# CMD-07: Verified Reference Code
cat << 'EOF' > dataset.txt
Banana 20
Apple 50
Orange 15
Mango 40
Grapes 25
Pineapple 10
Watermelon 5
Papaya 30
Strawberry 12
Cherry 60
Blueberry 18
EOF

echo "--- 1. First 4 lines using head -4 ---"
head -4 dataset.txt

echo -e "\n--- 2. Last 3 lines using tail -3 ---"
tail -3 dataset.txt

echo -e "\n--- 3. Alphabetically sorted using sort ---"
sort dataset.txt | head -5

echo -e "\n--- 4. Numbered lines using nl -s ': ' -w 3 ---"
nl -s ': ' -w 3 dataset.txt | head -5
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """Banana 20
Apple 50
Orange 15
Mango 40""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-08",
        "module": "commands",
        "manual": "OS_Lab_Ex_02.pdf",
        "page": "4-5",
        "title": "Word Count, Column Extraction (cut), and Stream Editor (sed)",
        "objective": "Perform column extraction with cut, statistical text counting with wc, and pattern substitution with sed.",
        "original_code": """# From OS_Lab_Ex_02.pdf Section 2.2:
wc [-options] [path]
cut [-options] [path]
# cut -d ' ' -f 1,2
sed <expression> [path]
# s/search/replace/g""",
        "reference_code": """#!/bin/bash
# CMD-08: Verified Reference Code
cat << 'EOF' > fruit_orders.txt
Ryan Apple 15
Harry Banana 20
John Orange 35
Alice Orange 10
David Mango 25
EOF

echo "--- 1. Word Count (lines, words, characters) with wc ---"
wc fruit_orders.txt

echo -e "\n--- 2. Column Extraction: Extract Name and Fruit (Columns 1 & 2) ---"
cut -d ' ' -f 1,2 fruit_orders.txt

echo -e "\n--- 3. Stream Editing: Replace 'Orange' with 'Bananas' using sed ---"
sed 's/Orange/Bananas/g' fruit_orders.txt
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """Ryan Apple
Harry Banana
John Bananas 35
Alice Bananas 10""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-09",
        "module": "commands",
        "manual": "OS_Lab_Ex_02.pdf",
        "page": "6-7",
        "title": "Pattern Searching with Grep & Regular Expressions",
        "objective": "Utilize extended regular expressions with egrep to search, filter, and extract specific patterns.",
        "original_code": """# From OS_Lab_Ex_02.pdf Section 2.3:
egrep [command line options] <pattern> [path]
# . ? * + [agd] [c-f] () | ^ $""",
        "reference_code": """#!/bin/bash
# CMD-09: Verified Reference Code
cat << 'EOF' > student_records.txt
Alice 25
Bob 32
Charlie 18
David 22
Eve 40
Frank 29
Lucy 31
Tina 20
Thomas 42
EOF

echo "--- 1. Match lines ending with the digit 2: egrep '2$' ---"
egrep '2$' student_records.txt

echo -e "\n--- 2. Match names beginning with A through D: egrep '^[A-D]' ---"
egrep '^[A-D]' student_records.txt

echo -e "\n--- 3. Match either Bob or Lucy: egrep 'Bob|Lucy' ---"
egrep 'Bob|Lucy' student_records.txt

echo -e "\n--- 4. Invert match: lines NOT containing 2 (egrep -v '2') ---"
egrep -v '2' student_records.txt
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """Bob 32
David 22
Thomas 42""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-10",
        "module": "commands",
        "manual": "OS_Lab_Ex_02.pdf",
        "page": "7-9",
        "title": "Pipes, Redirection (>), and Appending (>>)",
        "objective": "Connect Linux input/output streams (STDIN, STDOUT, STDERR) using redirection operators and pipes (|).",
        "original_code": """# From OS_Lab_Ex_02.pdf Section 2.4:
cat myoutput
wc -l barry.txt > myoutput
ls >> myoutput
ls | head -3
ls | head -3 | tail -1""",
        "reference_code": """#!/bin/bash
# CMD-10: Verified Reference Code
echo "--- 1. Output Redirection (>) overwrites/creates file ---"
echo "Alpha" > stream_demo.txt
echo "Beta" >> stream_demo.txt
cat stream_demo.txt

echo -e "\n--- 2. Appending (>>) adds lines to existing file ---"
echo "Gamma" >> stream_demo.txt
echo "Delta" >> stream_demo.txt
cat stream_demo.txt

echo -e "\n--- 3. Piping (|) feeds STDOUT of one command to STDIN of next ---"
cat stream_demo.txt | sort -r | head -2
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """Alpha
Beta
Gamma
Delta""",
        "status": "Complete",
        "code_type": "bash"
    },
    {
        "id": "CMD-11",
        "module": "commands",
        "manual": "OS_Lab_Ex_02.pdf",
        "page": "10-11",
        "title": "Process Management and Inspection (ps, top)",
        "objective": "Inspect system processes, monitor resource usage with top, and list active process tables with ps aux.",
        "original_code": """# From OS_Lab_Ex_02.pdf Section 2.5:
top
ps [aux]
ps aux | grep ...""",
        "reference_code": """#!/bin/bash
# CMD-11: Verified Reference Code
echo "--- 1. Viewing Current Process & Parent Process ID ---"
echo "Current PID  : $$"
echo "Parent PID   : $PPID"

echo -e "\n--- 2. Listing Process Table (ps aux header + top 5 lines) ---"
ps aux | head -6

echo -e "\n--- 3. Filtering processes with grep (ps aux | egrep 'bash|python|sh') ---"
ps aux | egrep -i 'bash|python|sh' | head -4
""",
        "default_input": "",
        "compile_cmd": "",
        "run_cmd": "bash script.sh",
        "expected_output": """USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND""",
        "status": "Complete",
        "code_type": "bash"
    }
]
