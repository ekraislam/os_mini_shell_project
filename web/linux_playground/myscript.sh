#!/bin/bash
# myscript.sh — a tiny interactive shell script

echo "Today is $(date '+%A, %d %B %Y')"
echo "You are logged in as: $(whoami)"
echo "Current directory   : $(pwd)"
echo

read -p "Enter a number: " n
if [ "$n" -eq "$n" ] 2>/dev/null; then
    echo "Multiplication table of $n:"
    for i in $(seq 1 10); do
        echo "  $n x $i = $((n * i))"
    done
else
    echo "'$n' is not a number."
fi
