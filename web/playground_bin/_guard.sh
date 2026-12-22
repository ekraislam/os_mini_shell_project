#!/usr/bin/env bash
# _guard.sh — soft safety net for destructive commands in the Linux Playground.
# Sourced by the rm / rmdir / mv wrappers in this folder (they come first in PATH).
# Only paths inside the playground ($PG_ROOT) or /tmp may be removed or moved.

pg_check_one_path() {
    local cmd="$1"
    local root="$2"
    local arg="$3"
    local real
    real="$(realpath -m -- "$arg" 2>/dev/null)" || real="$arg"

    if [ "$real" = "$root" ]; then
        printf '\033[1;33mplayground-guard:\033[0m refusing to %s the playground root itself (use the Reset button).\n' "$cmd" >&2
        return 1
    fi
    case "$real" in
        "$root"/*|/tmp/*) return 0 ;;
        *)
            printf '\033[1;33mplayground-guard:\033[0m %s blocked for "%s" — only files inside linux_playground/ or /tmp can be changed here.\n' "$cmd" "$arg" >&2
            return 1 ;;
    esac
}

pg_guard_paths() {
    local cmd="$1"; shift
    local root arg end_opts=0
    root="$(realpath -m -- "${PG_ROOT:-$HOME}")"

    for arg in "$@"; do
        if [ "$end_opts" -eq 0 ]; then
            case "$arg" in
                --) end_opts=1; continue ;;
                --target-directory=*)
                    pg_check_one_path "$cmd" "$root" "${arg#--target-directory=}" || return 1
                    continue ;;
                -t?*)
                    if [ "$cmd" = "mv" ]; then
                        pg_check_one_path "$cmd" "$root" "${arg#-t}" || return 1
                        continue
                    fi ;;
                -*) continue ;;
            esac
        fi
        pg_check_one_path "$cmd" "$root" "$arg" || return 1
    done
    return 0
}

pg_exec_real() {
    local name="$1"; shift
    local c
    for c in "/usr/bin/$name" "/bin/$name"; do
        [ -x "$c" ] && exec "$c" "$@"
    done
    echo "$name: command not found" >&2
    exit 127
}
