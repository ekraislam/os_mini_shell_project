# Makefile — Mini Shell
#
# Usage:
#   make          → build the minishell binary
#   make run      → build and start the shell
#   make test     → build and run the automated shell test suite
#   make clean    → remove compiled files

CC      = gcc
CFLAGS  = -Wall -Wextra -std=c99 -pedantic -g

TARGET  = minishell
SRCDIR  = src
INCDIR  = include

SRCS    = $(SRCDIR)/main.c     \
          $(SRCDIR)/shell.c    \
          $(SRCDIR)/parser.c   \
          $(SRCDIR)/builtins.c \
          $(SRCDIR)/jobs.c     \
          $(SRCDIR)/history.c

OBJS    = $(SRCS:.c=.o)

# Default target: build the executable
all: $(TARGET)

$(TARGET): $(OBJS)
	$(CC) $(CFLAGS) -o $(TARGET) $(OBJS)
	@echo "Build successful → ./$(TARGET)"

# Compile each .c file into a .o object file
%.o: %.c $(INCDIR)/shell.h
	$(CC) $(CFLAGS) -I$(INCDIR) -c $< -o $@

run: $(TARGET)
	./$(TARGET)

test: $(TARGET)
	@bash tests/run_tests.sh

# Remove all compiled files
clean:
	rm -f $(OBJS) $(TARGET)
	@echo "Cleaned up."

.PHONY: all run test clean
