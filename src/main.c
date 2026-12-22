/*
 * main.c — Entry point for Mini Shell
 *
 * Initialises signal handling, prints a welcome banner, and starts the
 * shell loop.  All heavy lifting is done in shell.c.
 */

#include "../include/shell.h"

int main(void)
{
    shell_init();

    /*
     * The plain banner text is kept identical in non-interactive mode
     * because the web dashboard (web/app.py) strips these exact lines.
     */
    if (g_interactive) {
        printf(CLR_CYAN "========================================" CLR_RESET "\n");
        printf(CLR_CYAN "   Mini Shell — OS Lab Project (C)" CLR_RESET "\n");
        printf("   Type 'help' for available commands.\n");
        printf("   Type 'exit' to quit.\n");
        printf(CLR_CYAN "========================================" CLR_RESET "\n\n");
    } else {
        printf("========================================\n");
        printf("   Mini Shell — OS Lab Project (C)\n");
        printf("   Type 'help' for available commands.\n");
        printf("   Type 'exit' to quit.\n");
        printf("========================================\n\n");
    }

    /* Start the main shell loop — returns on EOF (Ctrl+D) */
    shell_loop();

    return g_last_status;
}
