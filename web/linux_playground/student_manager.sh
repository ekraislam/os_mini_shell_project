#!/bin/bash
# student_manager.sh — Section D5 Student Roster & Gender Filter (CSE 402: Operating Systems Lab)
# Instructor: Abida Sultana | Green University of Bangladesh

DB_FILE="$HOME/.students_d5.db"

if [ ! -f "$DB_FILE" ]; then
    cat <<'EOF' > "$DB_FILE"
232002068|Md. Ekra Islam Ohi|Male|232-D5
232002079|Ayshi Sarkar|Female|232-D5
D5-03|Pritu|Female|232-D5
D5-04|Sanjida|Female|232-D5
D5-05|Ornob|Male|232-D5
D5-06|Raju|Male|232-D5
D5-07|Maria|Female|232-D5
D5-08|Habiba|Female|232-D5
D5-09|Sarna|Female|232-D5
D5-10|Apon|Male|232-D5
D5-11|Arafat|Male|232-D5
D5-12|Faria|Female|232-D5
D5-13|Farzana|Female|232-D5
D5-14|Munna|Male|232-D5
D5-15|Joyonto|Male|232-D5
D5-16|Mehedi|Male|232-D5
D5-17|Miraz|Male|232-D5
D5-18|Hisam|Male|232-D5
D5-19|Mahfuz|Male|232-D5
D5-20|Nayeem|Male|232-D5
D5-21|Najmuz|Male|232-D5
D5-22|Sisir|Male|232-D5
D5-23|Tanvir|Male|232-D5
EOF
fi

print_table() {
    local title="$1"
    local filter="$2"
    echo
    echo "=== $title ==="
    printf "%-10s | %-20s | %-8s | %-6s\n" "ID / Roll" "Name" "Gender" "Section"
    echo "-----------+----------------------+----------+--------"
    awk -F'|' -v f="$filter" '
        BEGIN { count = 0 }
        {
            if (f == "ALL" || tolower($3) == tolower(f)) {
                printf "%-10s | %-20s | %-8s | %-6s\n", $1, $2, $3, $4
                count++
            }
        }
        END { printf "Showing %d student(s)\n", count }
    ' "$DB_FILE"
}

show_summary() {
    echo
    echo "=== Section D5 Summary (CSE 402 · Abida Sultana) ==="
    awk -F'|' '
        BEGIN { total=0; m=0; f=0 }
        {
            total++
            if (tolower($3) == "male") m++
            else if (tolower($3) == "female") f++
        }
        END {
            printf "Course     : CSE 402 — Operating Systems Lab\n"
            printf "Instructor : Abida Sultana\n"
            printf "Total      : %d students\n", total
            printf "Male       : %d\n", m
            printf "Female     : %d\n", f
        }
    ' "$DB_FILE"
}

while true; do
    echo
    echo "=========================================================="
    echo " Section D5 Student Manager | CSE 402: Operating Systems Lab"
    echo " Instructor: Abida Sultana   | GUB Dept. of CSE"
    echo "=========================================================="
    echo "  1) List all Section D5 students"
    echo "  2) Show Male students only"
    echo "  3) Show Female students only"
    echo "  4) Section D5 Summary (Total / Male / Female)"
    echo "  5) Search student by Name or ID"
    echo "  6) Add new student"
    echo "  7) Remove student by ID"
    echo "  0) Exit"
    if ! read -r -p "Choose [0-7]: " choice; then
        echo
        echo "Exited Student Manager."
        break
    fi

    case "$choice" in
        1)
            print_table "Section 232-D5 — All Students" "ALL"
            ;;
        2)
            print_table "Section 232-D5 — Male Students" "Male"
            ;;
        3)
            print_table "Section 232-D5 — Female Students" "Female"
            ;;
        4)
            show_summary
            ;;
        5)
            read -r -p "Enter Name or ID keyword: " q || break
            echo "--- Search results ---"
            printf "%-10s | %-20s | %-8s | %-6s\n" "ID / Roll" "Name" "Gender" "Section"
            echo "-----------+----------------------+----------+--------"
            grep -i -- "$q" "$DB_FILE" | awk -F'|' '{ printf "%-10s | %-20s | %-8s | %-6s\n", $1, $2, $3, $4 }' || echo "No match found."
            ;;
        6)
            read -r -p "ID / Roll (e.g. D5-24) : " sid || break
            read -r -p "Student Name           : " sname || break
            read -r -p "Gender [M/F]           : " sgen || break
            case "$sgen" in
                m|M|male|Male) g_norm="Male" ;;
                f|F|female|Female) g_norm="Female" ;;
                *) g_norm="" ;;
            esac
            if [ -z "$sid" ] || [ -z "$sname" ] || [ -z "$g_norm" ]; then
                echo "ID, Name, and valid Gender (M/F) are required."
            elif grep -q "^${sid}|" "$DB_FILE"; then
                echo "ID $sid already exists!"
            else
                echo "${sid}|${sname}|${g_norm}|232-D5" >> "$DB_FILE"
                echo "Added $sname ($g_norm) to Section 232-D5."
            fi
            ;;
        7)
            read -r -p "Enter ID / Roll to remove: " del_id || break
            if grep -q "^${del_id}|" "$DB_FILE"; then
                grep -v "^${del_id}|" "$DB_FILE" > "${DB_FILE}.tmp" && mv "${DB_FILE}.tmp" "$DB_FILE"
                echo "Removed ID $del_id."
            else
                echo "ID '$del_id' not found."
            fi
            ;;
        0|q|Q)
            echo "Exited Student Manager."
            break
            ;;
        *)
            echo "Invalid option. Enter 0-7."
            ;;
    esac
done
