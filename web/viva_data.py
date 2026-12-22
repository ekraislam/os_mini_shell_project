"""
viva_data.py — Curated OS Lab Viva Q&A generator for all 70 practical experiments.
Maps each experiment ID/topic to 2–3 concise oral-defense questions & model answers.
"""

_SPECIFIC_VIVA = {
    "CMD-01": [
        ("What is the difference between a shell and the Linux kernel?",
         "The kernel manages hardware, CPU, memory, and I/O via system calls; the shell is a user-space command interpreter that reads commands and invokes the kernel."),
        ("Why does POSIX use fork() + exec() rather than a single spawn() call?",
         "Separating process creation (fork) from program loading (exec) lets the shell configure pipes, I/O redirection, and environment variables in the child before running the new program."),
    ],
    "CMD-03": [
        ("What happens internally when mv renames a file within the same filesystem?",
         "mv updates the directory entry (rename() syscall) pointing to the same inode without copying data blocks."),
        ("Why does rmdir fail on a non-empty directory?",
         "rmdir is designed as a safety primitive that only removes empty directories containing only '.' and '..'; rm -r is required for recursive deletion."),
    ],
    "CMD-06": [
        ("In chmod 741 frog.png, what does each octal digit represent?",
         "7 (rwx = 4+2+1) for Owner, 4 (r-- = 4) for Group, and 1 (--x = 1) for Others."),
        ("Why did we run CMD-06 inside /tmp on WSL2?",
         "Windows NTFS/DrvFs mounts ignore POSIX chmod bits unless metadata mount flags are enabled; /tmp uses native Linux tmpfs/ext4 where rwx bits work accurately."),
    ],
    "CMD-08": [
        ("What is the difference between > and >> redirection operators?",
         "'>' truncates (overwrites) the target file using O_TRUNC, whereas '>>' opens with O_APPEND to add output to the end."),
        ("How does a pipe (|) pass data between two commands?",
         "The kernel allocates an in-memory unidirectional FIFO buffer; stdout of the left command connects to the pipe write end and stdin of the right command connects to the read end."),
    ],
    "PROG-01": [
        ("What is the Convoy Effect in FCFS scheduling?",
         "When a long CPU-bound process arrives first, shorter processes behind it suffer high waiting time—as seen when P[1]=24 delays P[2]=3 and P[3]=3."),
        ("Is FCFS preemptive or non-preemptive?",
         "FCFS is strictly non-preemptive: once a process gets the CPU, it holds it until its burst completes or it blocks."),
    ],
    "PROG-02": [
        ("Why does SJF achieve minimum average waiting time among non-preemptive algorithms?",
         "Executing shorter bursts earlier removes small jobs from the ready queue quickly, reducing cumulative waiting time across all subsequent processes."),
        ("What is the main drawback of SJF in real operating systems?",
         "Starvation of long jobs when short jobs keep arriving, plus the impossibility of knowing exact future CPU burst lengths in advance."),
    ],
    "PROG-03": [
        ("How do operating systems prevent starvation (indefinite blocking) in Priority Scheduling?",
         "Using Aging—gradually increasing the priority of processes that wait in the ready queue for a long time."),
    ],
    "PROG-04": [
        ("How does Time Quantum size affect Round Robin performance?",
         "Too large a quantum makes RR degrade into FCFS; too small a quantum causes excessive context-switching overhead relative to useful work."),
    ],
    "PROG-06": [
        ("Distinguish Internal vs External Fragmentation in MFT.",
         "Internal fragmentation is wasted space inside an allocated fixed partition (block_size - proc_size); external fragmentation is total free memory scattered outside partitions."),
    ],
    "PROG-07": [
        ("Why does MVT eliminate internal fragmentation compared to MFT?",
         "MVT allocates variable partitions matching exact process sizes, though free holes left after deallocation still cause external fragmentation."),
    ],
    "PROG-09": [
        ("Why might Worst Fit sometimes fail to allocate a large later file?",
         "Wait-list carving consumes the largest free chunk first, which can break apart the only contiguous space big enough for a large incoming file."),
    ],
    "PROG-10": [
        ("Why is Best Fit often slower than First Fit in practice?",
         "Best Fit must scan the entire free block list (unless sorted by size) to find the tightest fit, creating tiny unusable leftover fragments."),
    ],
    "PROG-13": [
        ("What is Belady's Anomaly and which algorithm suffers from it?",
         "Belady's Anomaly occurs when increasing page frames unexpectedly causes MORE page faults. FIFO suffers from it; stack algorithms like LRU and Optimal do not."),
    ],
    "PROG-16": [
        ("Why is Optimal Page Replacement not implementable in a general OS?",
         "It requires future knowledge of which page will not be accessed for the longest time ahead; it serves as a theoretical benchmark."),
    ],
    "PROG-24": [
        ("What are the two states Banker's Algorithm checks before granting a resource request?",
         "First it checks Request <= Need and Request <= Available, then tentatively allocates resources and verifies a Safe Sequence exists for all processes."),
    ],
    "PROG-26": [
        ("What happens inside _exit() vs exit() after fork()?",
         "_exit() terminates immediately without flushing parent-inherited stdio buffers, avoiding duplicate prints."),
        ("What is the purpose of waitpid() in process synchronization?",
         "It blocks the parent until the target child terminates and reaps its exit status from the kernel process table, preventing zombie processes."),
    ],
    "PROG-27": [
        ("Why are two counting semaphores (empty, full) plus a binary mutex required in Producer-Consumer?",
         "mutex guarantees mutual exclusion on the buffer array/indices, while empty and full block producers on a full buffer and consumers on an empty buffer."),
    ],
}


def get_viva_qa(exp: dict) -> list:
    """Return 2-3 tailored viva Q&A pairs [(question, answer), ...] for any experiment."""
    exp_id = exp.get("id", "")
    if exp_id in _SPECIFIC_VIVA:
        return [{"q": q, "a": a} for q, a in _SPECIFIC_VIVA[exp_id]]

    mod = exp.get("module")
    title = exp.get("title", "this experiment")

    if mod == "commands":
        return [
            {
                "q": f"What Linux command family does {exp_id} ({title}) focus on?",
                "a": f"{exp.get('objective', '')} Output changes dynamically based on flags, pipes, and target files inside the workspace.",
            },
            {
                "q": "Where do user commands get executed in this terminal pipeline?",
                "a": "In the Web Studio/Terminal, commands execute inside an isolated Ubuntu/WSL2 Linux sandbox directory via fork() and execvp().",
            },
        ]

    if mod == "scripting":
        return [
            {
                "q": "Why does Bash use $(( ... )) for integers but 'bc' for decimals?",
                "a": "Bash's built-in $(( ... )) arithmetic performs 64-bit signed integer math only; floating-point scaling (e.g. quadratic roots or averages) delegates to 'bc'.",
            },
            {
                "q": f"How does {exp_id} handle both code-level edits and stdin inputs?",
                "a": "The script reads optional standard input via 'read' and falls back to editable default variables (${var:-default}), so either editing code or supplying stdin updates output immediately.",
            },
            {
                "q": "When should you use [ ... ] vs [[ ... ]] in Bash?",
                "a": "'[ ... ]' is POSIX test syntax (requires careful quoting), while '[[ ... ]]' is a Bash keyword supporting regex (=~), globbing (== *pat*), and safe empty checks without word splitting.",
            },
        ]

    # C Programming fallbacks
    return [
        {
            "q": f"Why is {exp_id} compiled with '-Wall -Wextra -std=c99'?",
            "a": "Enabling -Wall -Wextra catches uninitialized variables, signed/unsigned bugs, and missing return statements early under strict C99 semantics.",
        },
        {
            "q": f"What core OS concept does '{title}' demonstrate?",
            "a": exp.get("objective", "Core Operating Systems algorithmic simulation in C99."),
        },
    ]
