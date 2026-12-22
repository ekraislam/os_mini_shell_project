# Code Completeness & Manual Fidelity Audit Report

> **Status:** 70/70 Experiments Verified and Tested in Linux / WSL2  
> **Principle:** Honest separation between Original Manual Code and Verified Reference Code.

## Verification Strategy

1. **Original Manual Code (Exact Extraction):**
   - Preserved verbatim from the 10 university lab manual PDFs (`OS_Lab_Ex_01.pdf` to `OS_Lab_Ex_10.pdf`).
   - Many manual snippets in the PDFs are partial conceptual fragments, missing variable declarations, or lab exercise prompts.
2. **Verified Reference Code (Runnable & Tested):**
   - Complete, self-contained, and tested in Ubuntu Linux with GCC (strict C99 flags `-Wall -Wextra -std=c99 -pthread`) and Bash.
   - Solves all exercises, provides clean standard I/O, and avoids crashes or undefined behavior.
   - **Strictly Labeled:** *"Verified Reference Code — Not Original Manual Code"* to preserve academic honesty.

---

## Completeness Matrix

| Experiment ID | Title | Manual Source | Original Code Status | Verified Reference Status |
| :--- | :--- | :--- | :--- | :--- |
| `CMD-01` | The Command Line & Shell Environment | `OS_Lab_Ex_01.pdf` p.1-2 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-02` | Directory Operations & Navigation | `OS_Lab_Ex_01.pdf` p.2 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-03` | File Manipulation Commands | `OS_Lab_Ex_01.pdf` p.2-3 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-04` | Vi Text Editor Modes & Operations | `OS_Lab_Ex_01.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-05` | File Globbing and Wildcards | `OS_Lab_Ex_01.pdf` p.5 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-06` | File Security and Permissions (chmod) | `OS_Lab_Ex_01.pdf` p.5-7 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-07` | Text Filters: Head, Tail, Sort, and Nl | `OS_Lab_Ex_02.pdf` p.2-3 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-08` | Word Count, Column Extraction (cut), and Stream Editor (sed) | `OS_Lab_Ex_02.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-09` | Pattern Searching with Grep & Regular Expressions | `OS_Lab_Ex_02.pdf` p.6-7 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-10` | Pipes, Redirection (>), and Appending (>>) | `OS_Lab_Ex_02.pdf` p.7-9 | Exact PDF Text | Complete, Tested & Runnable |
| `CMD-11` | Process Management and Inspection (ps, top) | `OS_Lab_Ex_02.pdf` p.10-11 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-01` | Bash Script Structure and Execution Permissions | `OS_Lab_Ex_01.pdf` p.3 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-02` | Arithmetic Evaluation using let | `OS_Lab_Ex_03.pdf` p.2 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-03` | Arithmetic Evaluation using expr | `OS_Lab_Ex_03.pdf` p.3 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-04` | Arithmetic using Double Parentheses $(( )) | `OS_Lab_Ex_03.pdf` p.3-4 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-05` | Floating-Point Arithmetic using bc Utility | `OS_Lab_Ex_03.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-06` | Interactive User Input using read & Calculation | `OS_Lab_Ex_03.pdf` p.5-6 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-07` | Variable Length & Basic String Operations | `OS_Lab_Ex_03.pdf` p.5, 7 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-08` | Conditional Statements: if, if-else, and elif Ladder | `OS_Lab_Ex_03.pdf` p.8-10 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-09` | Multi-way Branching using case Statement | `OS_Lab_Ex_03.pdf` p.10-11 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-10` | String Comparison & Emptiness Checking | `OS_Lab_Ex_03.pdf` p.11-14 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-11` | For Loop Iterations: Sequences, Ranges, and C-Style Loops | `OS_Lab_Ex_04.pdf` p.2 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-12` | While Loop Iteration and Conditionals | `OS_Lab_Ex_04.pdf` p.3 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-13` | Until Loop Iteration | `OS_Lab_Ex_04.pdf` p.4 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-14` | Modular Programming with Shell Functions | `OS_Lab_Ex_04.pdf` p.5 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-15` | Array Operations: Initialization, Indexing, and Slicing | `OS_Lab_Ex_04.pdf` p.6-7 | Exact PDF Text | Complete, Tested & Runnable |
| `SH-16` | Number Theory & Digit Analysis (Armstrong, Sum, Min, 2nd Max) | `OS_Lab_Ex_04.pdf` p.3-4 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-17` | Array Statistics: Sum, Average, Min, and Max | `OS_Lab_Ex_04.pdf` p.7 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-18` | Lab Task: Circle, Rectangle & Triangle Area and Perimeter | `OS_Lab_Ex_03.pdf` p.5 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-19` | Lab Task: Roots of a Quadratic Equation | `OS_Lab_Ex_03.pdf` p.5 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-20` | Lab Task: Concatenate Two Strings | `OS_Lab_Ex_03.pdf` p.7 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-21` | Lab Task: Largest Among Three Numbers | `OS_Lab_Ex_03.pdf` p.11 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-22` | Lab Task: Student Grades Using Switch Case | `OS_Lab_Ex_03.pdf` p.11 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-23` | Lab Exercise: Check Triangle Validity & Odd/Even Sum | `OS_Lab_Ex_03.pdf` p.15 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `SH-24` | Lab Task: For-Loop List Stats & Range (50-100) Divisibility Sum | `OS_Lab_Ex_04.pdf` p.2 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-25` | Lab Task: Factorial & Fibonacci Series Using For Loop | `OS_Lab_Ex_04.pdf` p.2 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-26` | Lab Task: Odd/Even Digit Sum & Largest Digit (until loop) | `OS_Lab_Ex_04.pdf` p.4 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-27` | Lab Task: Sum of Parameter Numbers Using Functions | `OS_Lab_Ex_04.pdf` p.5 Tasks | Exact PDF Text | Complete, Tested & Runnable |
| `SH-28` | Lab Exercise: Odd-Position Digits Using For Loop | `OS_Lab_Ex_04.pdf` p.7 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `SH-29` | Lab Exercise: Digit Frequency Counter (while loop) | `OS_Lab_Ex_04.pdf` p.8 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `SH-30` | Lab Exercise: 2nd & 3rd Highest Array Elements and Sum | `OS_Lab_Ex_04.pdf` p.8 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `SH-31` | Lab Exercise: Sum of Factorials of Two Numbers (Function) | `OS_Lab_Ex_04.pdf` p.8 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `SH-32` | Lab Exercise: Count Alphabets, Digits & Special Characters | `OS_Lab_Ex_04.pdf` p.8 Exercise | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-01` | First-Come, First-Served (FCFS) CPU Scheduling Algorithm | `OS_Lab_Ex_05.pdf` p.2-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-02` | Shortest Job First (SJF) CPU Scheduling (Non-Preemptive) | `OS_Lab_Ex_05.pdf` p.5-7 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-03` | Priority CPU Scheduling Algorithm (Non-Preemptive) | `OS_Lab_Ex_05.pdf` p.8 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-04` | Round Robin (RR) CPU Scheduling with Time Quantum | `OS_Lab_Ex_05.pdf` p.8-9 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-05` | Combined Scheduling Algorithm (Priority > SJF > FCFS) | `OS_Lab_Ex_05.pdf` p.9 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-06` | Multiprogramming with Fixed Tasks (MFT) Memory Management | `OS_Lab_Ex_06.pdf` p.2-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-07` | Multiprogramming with Variable Tasks (MVT) Memory Management | `OS_Lab_Ex_06.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-08` | MVT Deallocation & External Fragmentation Analysis | `OS_Lab_Ex_06.pdf` p.5 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-09` | Worst Fit Contiguous Memory Allocation Algorithm | `OS_Lab_Ex_07.pdf` p.2-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-10` | Best Fit Contiguous Memory Allocation Algorithm | `OS_Lab_Ex_07.pdf` p.5 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-11` | First Fit Contiguous Memory Allocation Algorithm | `OS_Lab_Ex_07.pdf` p.5-6 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-12` | Comparative Memory Allocation Analysis (First vs Best vs Worst Fit) | `OS_Lab_Ex_07.pdf` p.1-6 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-13` | First-In, First-Out (FIFO) Page Replacement Algorithm | `OS_Lab_Ex_08.pdf` p.2-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-14` | Least Recently Used (LRU) Page Replacement Algorithm | `OS_Lab_Ex_08.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-15` | Least Frequently Used (LFU) Page Replacement Algorithm | `OS_Lab_Ex_08.pdf` p.5-6 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-16` | Optimal Page Replacement Algorithm | `OS_Lab_Ex_08.pdf` p.1-6 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-17` | POSIX Thread Creation (pthread_create) & Termination (pthread_exit) | `OS_Lab_Ex_09.pdf` p.2 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-18` | Retrieving the Thread Handle with pthread_self | `OS_Lab_Ex_09.pdf` p.2-3 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-19` | Single-Use Dynamic Initialization with pthread_once | `OS_Lab_Ex_09.pdf` p.3 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-20` | Thread Synchronization and Joining with pthread_join | `OS_Lab_Ex_09.pdf` p.3-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-21` | Detaching Threads from Within with pthread_detach | `OS_Lab_Ex_09.pdf` p.4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-22` | Dining Philosophers Synchronization using Pthreads & Mutexes | `OS_Lab_Ex_09.pdf` p.4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-23` | Producer-Consumer Problem using Pthreads & Condition Variables | `OS_Lab_Ex_09.pdf` p.4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-24` | Creating a Semaphore with semget (IPC_CREAT) | `OS_Lab_Ex_10.pdf` p.2 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-25` | Getting and Releasing a Semaphore with semop (Wait & Signal) | `OS_Lab_Ex_10.pdf` p.2-3 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-26` | Setting, Retrieving Count (GETVAL, SETVAL) and Removing Semaphore | `OS_Lab_Ex_10.pdf` p.3-4 | Exact PDF Text | Complete, Tested & Runnable |
| `PROG-27` | Producer-Consumer Simulation using System V Semaphores | `OS_Lab_Ex_10.pdf` p.4-5 | Exact PDF Text | Complete, Tested & Runnable |