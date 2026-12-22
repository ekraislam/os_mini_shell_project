# playground_bashrc.sh — rc file for /bin/bash terminals in the Linux Playground.
# Loaded with:  bash --noprofile --rcfile web/playground_bashrc.sh -i

# Familiar Ubuntu defaults (colors, aliases) without touching your real ~/.bashrc
export HISTFILE="$PG_ROOT/.bash_history"
export HISTSIZE=2000
export HISTCONTROL=ignoredups
shopt -s histappend checkwinsize 2>/dev/null

if command -v dircolors >/dev/null 2>&1; then
    eval "$(dircolors -b)"
fi
alias ls='ls --color=auto'
alias ll='ls -alF'
alias la='ls -A'
alias grep='grep --color=auto'

# Prompt:  user@linux-playground:~/dir$   (red [status] after a failing command)
__pg_status() { local s=$?; [ $s -ne 0 ] && printf '\001\033[1;31m\002[%s] \001\033[0m\002' "$s"; }
PS1='$(__pg_status)\[\033[1;32m\]\u@linux-playground\[\033[0m\]:\[\033[1;34m\]\w\[\033[0m\]\$ '

# Bash completion makes Tab work like a normal Ubuntu terminal
if [ -f /usr/share/bash-completion/bash_completion ]; then
    . /usr/share/bash-completion/bash_completion
fi

cd "$PG_ROOT" 2>/dev/null

printf '\033[1;36mGNU Bash\033[0m on \033[1m%s\033[0m  ·  home = ~/linux_playground\n' "$(uname -sr)"
printf '\033[90mRun any Linux command (gcc, bash, pipes, jobs) or type \033[1;32moslab help\033[0;90m to control the UI from terminal.\033[0m\n'
