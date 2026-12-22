# Operating Systems Practical Lab — 70 Experiment Master Catalogue

> **Course:** Operating Systems Lab (CSE 310)  
> **Institution:** Green University of Bangladesh  
> **Student / Author:** Ohi  
> **Scope:** 70 Practical Experiments verified against 10 Lab Manuals (OS_Lab_Ex_01.pdf to 10.pdf)

---

## Summary by Module

| Module | Experiments | Scope / Topics Covered |
| :--- | :---: | :--- |
| **Linux Commands** (`CMD-01` to `CMD-11`) | 11 | Shell navigation, file management, vi editor, wildcards, permissions (chmod), text filters (head/tail/sort/nl), cut/wc, grep regex, pipes and redirection, process inspection (ps/top). |
| **Shell Scripting** (`SH-01` to `SH-32`) | 32 | Bash structure, let, expr, $(( )) arithmetic, bc floating point, user input (read), string operations, if-else, case branching, loops (for, while, until), functions & recursion, arrays and number theory. |
| **Linux C Programming** (`PROG-01` to `PROG-27`) | 27 | CPU Scheduling (FCFS, SJF, Priority, Round Robin, Multilevel), Memory Allocation (MFT, MVT, Worst/Best/First Fit), Page Replacement (FIFO, LRU, LFU, Optimal), POSIX Threads (pthreads, mutexes, dining philosophers, producer-consumer), System V IPC Semaphores. |
| **Total** | **70** | **100% Manual Coverage** |

---

## Detailed Experiment Catalog

### `CMD-01`: The Command Line & Shell Environment
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 1-2
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** To understand the Linux terminal, bash shell environment, and shell identification variables.
- **Execution:** `bash script.sh`

### `CMD-02`: Directory Operations & Navigation
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 2
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Practice essential directory commands: pwd, ls, cd, cd .., and cd ~.
- **Execution:** `bash script.sh`

### `CMD-03`: File Manipulation Commands
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 2-3
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Learn to create, copy, move, rename, and remove files and directories using touch, cp, mv, rm, mkdir, rmdir.
- **Execution:** `bash script.sh`

### `CMD-04`: Vi Text Editor Modes & Operations
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 4-5
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Master modal text editing in Vi: Insert mode, Command/Edit mode, saving (:w, :wq, ZZ), and discarding (:q!).
- **Execution:** `bash script.sh`

### `CMD-05`: File Globbing and Wildcards
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 5
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Use Linux wildcards (*, ?, []) to match groups of files and directory paths efficiently.
- **Execution:** `bash script.sh`

### `CMD-06`: File Security and Permissions (chmod)
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 5-7
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Understand Linux read/write/execute permissions (rwx) for user, group, and others using ls -l and chmod.
- **Execution:** `bash script.sh`

### `CMD-07`: Text Filters: Head, Tail, Sort, and Nl
- **Manual Reference:** `OS_Lab_Ex_02.pdf`, Page 2-3
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Manipulate textual data streams using head, tail, sort, and line numbering (nl) with options.
- **Execution:** `bash script.sh`

### `CMD-08`: Word Count, Column Extraction (cut), and Stream Editor (sed)
- **Manual Reference:** `OS_Lab_Ex_02.pdf`, Page 4-5
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Perform column extraction with cut, statistical text counting with wc, and pattern substitution with sed.
- **Execution:** `bash script.sh`

### `CMD-09`: Pattern Searching with Grep & Regular Expressions
- **Manual Reference:** `OS_Lab_Ex_02.pdf`, Page 6-7
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Utilize extended regular expressions with egrep to search, filter, and extract specific patterns.
- **Execution:** `bash script.sh`

### `CMD-10`: Pipes, Redirection (>), and Appending (>>)
- **Manual Reference:** `OS_Lab_Ex_02.pdf`, Page 7-9
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Connect Linux input/output streams (STDIN, STDOUT, STDERR) using redirection operators and pipes (|).
- **Execution:** `bash script.sh`

### `CMD-11`: Process Management and Inspection (ps, top)
- **Manual Reference:** `OS_Lab_Ex_02.pdf`, Page 10-11
- **Module:** `commands` | **Code Type:** `BASH`
- **Objective:** Inspect system processes, monitor resource usage with top, and list active process tables with ps aux.
- **Execution:** `bash script.sh`

### `SH-01`: Bash Script Structure and Execution Permissions
- **Manual Reference:** `OS_Lab_Ex_01.pdf`, Page 3
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Understand bash shebang lines, script creation, granting execution rights with chmod +x, and running scripts.
- **Execution:** `bash script.sh`

### `SH-02`: Arithmetic Evaluation using let
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 2
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Perform integer arithmetic in Bash using the builtin 'let' function with assignments, increments, and arguments.
- **Execution:** `bash script.sh`

### `SH-03`: Arithmetic Evaluation using expr
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 3
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Evaluate expressions using the external 'expr' command, handle operator escaping (*), modulo (%), and command substitution.
- **Execution:** `bash script.sh`

### `SH-04`: Arithmetic using Double Parentheses $(( ))
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 3-4
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Use modern shell arithmetic expansion $(( )) and standalone arithmetic expressions (( )) for clean math operations.
- **Execution:** `bash script.sh`

### `SH-05`: Floating-Point Arithmetic using bc Utility
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 4-5
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Overcome Bash's integer-only limitation using the arbitrary precision calculator 'bc' with decimal scale.
- **Execution:** `bash script.sh`

### `SH-06`: Interactive User Input using read & Calculation
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 5-6
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Prompt for and read interactive user input at runtime using read and compute arithmetic results.
- **Execution:** `bash script.sh`

### `SH-07`: Variable Length & Basic String Operations
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 5, 7
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Inspect variable length (${#var}), compute character positions, extract substrings (${var:pos:len}), and perform pattern replacements.
- **Execution:** `bash script.sh`

### `SH-08`: Conditional Statements: if, if-else, and elif Ladder
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 8-10
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Implement conditional decision-making structures in Bash: simple if, if-else branches, and multi-tier elif ladders.
- **Execution:** `bash script.sh`

### `SH-09`: Multi-way Branching using case Statement
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 10-11
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Use the Bash 'case ... in ... esac' construct to perform pattern matching for menu selection and dispatching.
- **Execution:** `bash script.sh`

### `SH-10`: String Comparison & Emptiness Checking
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 11-14
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Compare strings using single [ ] and double [[ ]] brackets, wildcard matching (*Linux*), and -z / -n empty tests.
- **Execution:** `bash script.sh`

### `SH-11`: For Loop Iterations: Sequences, Ranges, and C-Style Loops
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 2
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Master all forms of Bash for-loops: explicit item lists, brace expansions {1..5}, step ranges {0..10..2}, and C-style ((c=1;c<=5;c++)).
- **Execution:** `bash script.sh`

### `SH-12`: While Loop Iteration and Conditionals
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 3
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Execute code blocks repeatedly while a condition evaluates to true using while loops.
- **Execution:** `bash script.sh`

### `SH-13`: Until Loop Iteration
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 4
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Execute code repeatedly until a condition becomes true using until loops.
- **Execution:** `bash script.sh`

### `SH-14`: Modular Programming with Shell Functions
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 5
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Define, call, and pass parameters to Bash functions for clean modular code reuse.
- **Execution:** `bash script.sh`

### `SH-15`: Array Operations: Initialization, Indexing, and Slicing
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 6-7
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Initialize shell arrays, access elements by index, obtain array length, and iterate across members.
- **Execution:** `bash script.sh`

### `SH-16`: Number Theory & Digit Analysis (Armstrong, Sum, Min, 2nd Max)
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 3-4 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Solve all Section 2.1.4 while-loop Lab Tasks: smallest digit, 2nd largest digit, sum of digits, and Armstrong number check.
- **Execution:** `bash script.sh`

### `SH-17`: Array Statistics: Sum, Average, Min, and Max
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 7 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Traverse numerical arrays to compute total sum, arithmetic mean, odd/even sums, minimum, and maximum element.
- **Execution:** `bash script.sh`

### `SH-18`: Lab Task: Circle, Rectangle & Triangle Area and Perimeter
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 5 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Compute area and circumference of a circle, area and perimeter of a rectangle, and perimeter of a triangle using bc.
- **Execution:** `bash script.sh`

### `SH-19`: Lab Task: Roots of a Quadratic Equation
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 5 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Solve ax^2 + bx + c = 0 by calculating the discriminant and computing real or complex roots with bc -l.
- **Execution:** `bash script.sh`

### `SH-20`: Lab Task: Concatenate Two Strings
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 7 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Write a shell script to combine/concatenate two strings and inspect the resulting string length.
- **Execution:** `bash script.sh`

### `SH-21`: Lab Task: Largest Among Three Numbers
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 11 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Use conditional branching (if / elif / else) to find the maximum value among three integers.
- **Execution:** `bash script.sh`

### `SH-22`: Lab Task: Student Grades Using Switch Case
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 11 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Compute student letter grade from numeric marks using Bash pattern matching inside a case statement.
- **Execution:** `bash script.sh`

### `SH-23`: Lab Exercise: Check Triangle Validity & Odd/Even Sum
- **Manual Reference:** `OS_Lab_Ex_03.pdf`, Page 15 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Verify triangle inequality conditions on 3 sides and sum odd vs even numbers from a dataset.
- **Execution:** `bash script.sh`

### `SH-24`: Lab Task: For-Loop List Stats & Range (50-100) Divisibility Sum
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 2 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Find smallest and 2nd highest numbers from a set, and sum integers between 50 and 100 divisible by 3 and not 5.
- **Execution:** `bash script.sh`

### `SH-25`: Lab Task: Factorial & Fibonacci Series Using For Loop
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 2 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Compute n! iteratively and generate n terms of the Fibonacci sequence using Bash for loops.
- **Execution:** `bash script.sh`

### `SH-26`: Lab Task: Odd/Even Digit Sum & Largest Digit (until loop)
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 4 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Traverse integer digits using an until loop to separate odd/even digit sums and detect the largest digit.
- **Execution:** `bash script.sh`

### `SH-27`: Lab Task: Sum of Parameter Numbers Using Functions
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 5 Tasks
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Pass variable-length arguments to a shell function to compute total sum and compare two parameters.
- **Execution:** `bash script.sh`

### `SH-28`: Lab Exercise: Odd-Position Digits Using For Loop
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 7 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Extract and print every digit located at an odd 1-based position (1st, 3rd, 5th, 7th...) from an input number.
- **Execution:** `bash script.sh`

### `SH-29`: Lab Exercise: Digit Frequency Counter (while loop)
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 8 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Count the frequency of each unique digit in an integer while preserving first-seen order using a while loop.
- **Execution:** `bash script.sh`

### `SH-30`: Lab Exercise: 2nd & 3rd Highest Array Elements and Sum
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 8 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Sort an array in descending order, pick the 2nd and 3rd highest numbers, and print their sum.
- **Execution:** `bash script.sh`

### `SH-31`: Lab Exercise: Sum of Factorials of Two Numbers (Function)
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 8 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Define a reusable factorial function, invoke it on two separate numbers, and compute the sum of both factorials.
- **Execution:** `bash script.sh`

### `SH-32`: Lab Exercise: Count Alphabets, Digits & Special Characters
- **Manual Reference:** `OS_Lab_Ex_04.pdf`, Page 8 Exercise
- **Module:** `scripting` | **Code Type:** `BASH`
- **Objective:** Scan a string character by character to tally alphabetic letters, digits, and special/punctuation/whitespace characters.
- **Execution:** `bash script.sh`

### `PROG-01`: First-Come, First-Served (FCFS) CPU Scheduling Algorithm
- **Manual Reference:** `OS_Lab_Ex_05.pdf`, Page 2-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Calculate Waiting Time (WT), Turnaround Time (TAT), and average metrics under FCFS scheduling.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-02`: Shortest Job First (SJF) CPU Scheduling (Non-Preemptive)
- **Manual Reference:** `OS_Lab_Ex_05.pdf`, Page 5-7
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Sort processes by burst time to minimize average waiting time in non-preemptive SJF.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-03`: Priority CPU Scheduling Algorithm (Non-Preemptive)
- **Manual Reference:** `OS_Lab_Ex_05.pdf`, Page 8
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Implement priority-based scheduling where processes with higher priority execute first.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-04`: Round Robin (RR) CPU Scheduling with Time Quantum
- **Manual Reference:** `OS_Lab_Ex_05.pdf`, Page 8-9
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate cyclic time-slice allocation with preemption using time quantum.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-05`: Combined Scheduling Algorithm (Priority > SJF > FCFS)
- **Manual Reference:** `OS_Lab_Ex_05.pdf`, Page 9
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Implement multi-tier tie-breaking: sort primarily by Priority, secondarily by SJF burst time, then FCFS order.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-06`: Multiprogramming with Fixed Tasks (MFT) Memory Management
- **Manual Reference:** `OS_Lab_Ex_06.pdf`, Page 2-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate fixed partition memory management and calculate internal and external fragmentation.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-07`: Multiprogramming with Variable Tasks (MVT) Memory Management
- **Manual Reference:** `OS_Lab_Ex_06.pdf`, Page 4-5
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate dynamic partition memory management where partitions are sized exactly to process needs.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-08`: MVT Deallocation & External Fragmentation Analysis
- **Manual Reference:** `OS_Lab_Ex_06.pdf`, Page 5
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Track process completion, simulate partition deallocation, and quantify external fragmentation in MVT.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-09`: Worst Fit Contiguous Memory Allocation Algorithm
- **Manual Reference:** `OS_Lab_Ex_07.pdf`, Page 2-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Allocate memory partitions using the Worst Fit algorithm, assigning each process to the largest available block.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-10`: Best Fit Contiguous Memory Allocation Algorithm
- **Manual Reference:** `OS_Lab_Ex_07.pdf`, Page 5
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Allocate memory partitions using Best Fit, choosing the smallest block that is large enough.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-11`: First Fit Contiguous Memory Allocation Algorithm
- **Manual Reference:** `OS_Lab_Ex_07.pdf`, Page 5-6
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Allocate memory using First Fit, assigning processes to the first available block with sufficient space.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-12`: Comparative Memory Allocation Analysis (First vs Best vs Worst Fit)
- **Manual Reference:** `OS_Lab_Ex_07.pdf`, Page 1-6
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Execute First Fit, Best Fit, and Worst Fit across an identical workload to compare allocation efficiency.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-13`: First-In, First-Out (FIFO) Page Replacement Algorithm
- **Manual Reference:** `OS_Lab_Ex_08.pdf`, Page 2-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate FIFO page replacement, maintain a circular frame buffer, and count page faults.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-14`: Least Recently Used (LRU) Page Replacement Algorithm
- **Manual Reference:** `OS_Lab_Ex_08.pdf`, Page 4-5
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate LRU page replacement by tracking timestamps to swap out the least recently accessed page.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-15`: Least Frequently Used (LFU) Page Replacement Algorithm
- **Manual Reference:** `OS_Lab_Ex_08.pdf`, Page 5-6
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate LFU page replacement by tracking access frequency counts to evict the lowest frequency page.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-16`: Optimal Page Replacement Algorithm
- **Manual Reference:** `OS_Lab_Ex_08.pdf`, Page 1-6
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate the theoretical Optimal page replacement algorithm by replacing the page not referenced for the longest future duration.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-17`: POSIX Thread Creation (pthread_create) & Termination (pthread_exit)
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 2
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Create worker threads with pthread_create and perform clean thread termination with pthread_exit.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-18`: Retrieving the Thread Handle with pthread_self
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 2-3
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Allow threads to obtain their unique pthread_t handle at runtime using pthread_self().
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-19`: Single-Use Dynamic Initialization with pthread_once
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 3
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Ensure a shared initialization routine is executed exactly once across concurrent threads.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-20`: Thread Synchronization and Joining with pthread_join
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 3-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Synchronize multiple concurrent worker threads using pthread_join and capture their exit status.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-21`: Detaching Threads from Within with pthread_detach
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Configure threads as detached using pthread_detach(pthread_self()) for automated background cleanup.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-22`: Dining Philosophers Synchronization using Pthreads & Mutexes
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Solve the classic Dining Philosophers synchronization problem using mutexes with deadlock avoidance.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-23`: Producer-Consumer Problem using Pthreads & Condition Variables
- **Manual Reference:** `OS_Lab_Ex_09.pdf`, Page 4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Implement bounded-buffer synchronization between producers and consumers using mutexes and condition variables.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -pthread -o prog`
- **Execution:** `./prog`

### `PROG-24`: Creating a Semaphore with semget (IPC_CREAT)
- **Manual Reference:** `OS_Lab_Ex_10.pdf`, Page 2
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Create a System V IPC semaphore set with access permissions using the semget system call.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-25`: Getting and Releasing a Semaphore with semop (Wait & Signal)
- **Manual Reference:** `OS_Lab_Ex_10.pdf`, Page 2-3
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Perform P (wait, -1) and V (signal, +1) atomic operations on a System V semaphore using semop.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-26`: Setting, Retrieving Count (GETVAL, SETVAL) and Removing Semaphore
- **Manual Reference:** `OS_Lab_Ex_10.pdf`, Page 3-4
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Inspect and manipulate semaphore parameters using semctl commands GETVAL, SETVAL, and IPC_RMID.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`

### `PROG-27`: Producer-Consumer Simulation using System V Semaphores
- **Manual Reference:** `OS_Lab_Ex_10.pdf`, Page 4-5
- **Module:** `c_prog` | **Code Type:** `C`
- **Objective:** Simulate multi-producer multi-consumer bounded-buffer problem using mutex, empty, and full semaphores.
- **Compilation:** `gcc -Wall -Wextra -std=c99 prog.c -o prog`
- **Execution:** `./prog`
