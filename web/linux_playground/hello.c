#include <stdio.h>

int main(void)
{
    char name[64];

    printf("Hello from the Linux Playground!\n");
    printf("What is your name? ");
    fflush(stdout);

    if (scanf("%63s", name) == 1) {
        printf("Nice to meet you, %s :)\n", name);
    }
    return 0;
}
