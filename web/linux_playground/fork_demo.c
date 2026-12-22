/*
 * fork_demo.c — fork() + execvp() + waitpid(), the heart of every shell.
 */
#include <stdio.h>
#include <stdlib.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void)
{
    printf("[parent] PID=%d is about to fork()\n", (int)getpid());
    fflush(stdout);

    pid_t pid = fork();
    if (pid < 0) {
        perror("fork");
        return 1;
    }

    if (pid == 0) {
        /* Child: replace this process image with `ls -l` */
        printf("[child ] PID=%d PPID=%d -> execvp(\"ls\")\n",
               (int)getpid(), (int)getppid());
        fflush(stdout);
        char *argv[] = {"ls", "-l", NULL};
        execvp(argv[0], argv);
        perror("execvp");          /* only reached if exec fails */
        _exit(127);
    }

    int status = 0;
    waitpid(pid, &status, 0);      /* parent waits for the child */
    printf("[parent] child %d finished with exit status %d\n",
           (int)pid, WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    return 0;
}
