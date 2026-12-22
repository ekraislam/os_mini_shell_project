#!/bin/bash
# gub_info.sh — Green University of Bangladesh (GUB) Information & Faculty Directory CLI
# Course: CSE 402 (Operating Systems Lab) | Section 232-D5 | Instructor: Ms. Abida Sultana
# Public faculty & contact data sourced from green.edu.bd

G='\033[1;32m'
C='\033[1;36m'
Y='\033[1;33m'
B='\033[1;37m'
D='\033[0;90m'
R='\033[0m'

faculty_db() {
cat <<'EOF'
ADMIN|Prof. Dr. Mohammad Shorif Uddin|Vice-Chancellor|shorifuddin@green.edu.bd
ADMIN|Prof. Dr. Khawza Iftekhar Uddin Ahmed|Pro-Vice Chancellor|pro-vc@green.ac.bd
ADMIN|Prof. Dr. Md. Fayzur Rahman|Treasurer|drfayzur@eee.green.edu.bd
ADMIN|Captain (Navy) S M Salahuddin|Registrar|registrar@green.edu.bd
ADMIN|Prof. Dr. Md. Saiful Azad|Dean, Faculty of Sci & Eng|dean@fse.green.edu.bd
ADMIN|Prof. Dr. Mohammed Tareque Aziz|Dean, Green Business School|dean@bus.green.edu.bd
ADMIN|Prof. Dr. S.M. Hassan Talukder|Dean, Faculty of Law|green.edu.bd (Law Office)
CSE|Mr. Syed Ahsanul Kabir|Assoc. Prof. & Chairperson|kabir@cse.green.edu.bd
CSE|Prof. Dr. Mohammad Shorif Uddin|Professor (VC, GUB)|shorifuddin@green.edu.bd
CSE|Prof. Dr. Md. Saiful Azad|Professor & Dean, FSE|dean@fse.green.edu.bd
CSE|Dr. Md. Ahsanul Alam|Associate Professor|ahsanul@cse.green.edu.bd
CSE|Dr. Md. Faiz Al Faisal|Associate Professor|faiz@cse.green.edu.bd
CSE|Ms. Shamima Islam|Assistant Professor|shamima@cse.green.edu.bd
CSE|Dr. Umme Ruman|Assistant Professor|ruman@cse.green.edu.bd
CSE|Mr. Humayan Kabir Rana|Assistant Professor|humayan@cse.green.edu.bd
CSE|Ms. Farhana Akter Sunny|Assistant Professor|farhana@cse.green.edu.bd
CSE|Mr. Md. Monirul Islam|Assistant Professor|monir@cse.green.edu.bd
CSE|Mr. Md. Robiul Islam|Assistant Professor|robiul@cse.green.edu.bd
CSE|Ms. Tanpia Tasnim|Asst. Prof. & Prog. Coord.|tanpia@cse.green.edu.bd
CSE|Ms. Abida Sultana|Lecturer|abida@cse.green.edu.bd
CSE|Mr. Montaser Abdul Quader|Lecturer|montaser@cse.green.edu.bd
CSE|Mr. Mozdaher Abdul Quader|Lecturer|quader@cse.green.edu.bd
CSE|Mr. Shoab Alam|Lecturer|shoab@cse.green.edu.bd
CSE|Mr. Md. Zahidul Hasan|Lecturer|zahidul_hasan@cse.green.edu.bd
CSE|Ms. Sagufta Sabah Nakshi|Lecturer|sagufta@cse.green.edu.bd
CSE|Mr. Sharifur Rahman|Lecturer|sharifur@cse.green.edu.bd
CSE|Ms. Samiha Islam Tanni|Lecturer|samiha@cse.green.edu.bd
CSE|Ms. Babe Sultana|Lecturer|babe@cse.green.edu.bd
CSE|Ms. Jannatul Maowa Hasi|Lecturer|hasi@cse.green.edu.bd
CSE|Mr. Md. Atikuzzaman|Lecturer|atik@cse.green.edu.bd
CSE|Ms. Fatema Tuj Johora|Lecturer|fatema@cse.green.edu.bd
CSE|Mr. Md. Parvez Hossain|Lecturer|parvez@cse.green.edu.bd
CSE|Mr. Md. Rajibul Palas|Lecturer|rajibul@cse.green.edu.bd
CSE|Ms. Sanjida Akter|Lecturer|sanjida_akter@cse.green.edu.bd
SWE|Mr. Syed Ahsanul Kabir|Chairperson (SWE & CSE)|kabir@cse.green.edu.bd
EEE|Dr. Md. Hasan Maruf|Assoc. Prof. & Chairperson|maruf@eee.green.edu.bd
EEE|Prof. Dr. Md. Fayzur Rahman|Professor (Treasurer, GUB)|drfayzur@eee.green.edu.bd
EEE|Prof. Dr. Md. Quamrul Ahsan|Professor|advisor@eee.green.edu.bd
EEE|Dr. Md. Ahsanul Alam|Associate Professor|ahsanul@eee.green.edu.bd
EEE|Dr. Mohammed Nazmus Shakib|Associate Professor|nazmus@eee.green.edu.bd
EEE|Ms. Meherun Nesa|Assistant Professor|meherun@eee.green.edu.bd
EEE|Mr. Md. Naiemur Rahman|Lecturer|naiemur@eee.green.edu.bd
EEE|Mr. Kamran Ahmmed|Lecturer|kamran@eee.green.edu.bd
EEE|Ms. Umma Syda Akther|Lecturer|syda@eee.green.edu.bd
TEX|Prof. Dr. Nitai Chandra Sutradhar|Professor & Chairperson|chairman@tex.green.edu.bd
TEX|Dr. Jagannath Biswas|Professor|jbiswas@tex.green.edu.bd
TEX|Mr. Md. Mahbubur Rahman|Assistant Professor|mahbub@tex.green.edu.bd
TEX|Ms. Nusrat Jahan Mousumi|Lecturer|nusrat@tex.green.edu.bd
TEX|Ms. Faijun Farin|Lecturer|faijunfarin@tex.green.edu.bd
TEX|Mr. Md. Mazharul Helal|Lecturer|mazharul@tex.green.edu.bd
TEX|Ms. Mehnaz Jebin|Lecturer|mehnaz@tex.green.edu.bd
TEX|Mr. Md. Mubashwir Moshwan|Lecturer|moshwan@tex.green.edu.bd
TEX|Mr. Md. Mutasim Uddin|Lecturer|mutasim@tex.green.edu.bd
BUS|Prof. Dr. Mohammed Tareque Aziz|Professor & Dean, GBS|dean@bus.green.edu.bd
BUS|Prof. Dr. Minhaz Uddin Ahmed|Professor|minhaz@bus.green.edu.bd
BUS|Mr. Saddam H Mallik|Assistant Professor|saddamhm@bus.green.edu.bd
BUS|Mr. Md. Fakhrudoza Bari|Assistant Professor|fbari@bus.green.edu.bd
BUS|Ms. Rokeya Binte Shahid|Assistant Professor|rokeya@bus.green.edu.bd
BUS|Ms. Nusrat Jahan|Faculty Member|nusrat@bus.green.edu.bd
BUS|Ms. Laila Ferdousy|Faculty Member|laila@bus.green.edu.bd
BUS|Ms. Showkat Ara Khanam|Faculty Member|showkat@bus.green.edu.bd
LAW|Dr. Md. Arifuzzaman|Department Chairperson|green.edu.bd (Law Office)
LAW|Dr. Md. Mehedi Hasan|Faculty Member|mehedi@law.green.edu.bd
LAW|Mr. Faysal Abdullah|Lecturer|faysal@law.green.edu.bd
LAW|Ms. Mehenaj Binte Amin|Lecturer|mehenaj@law.green.edu.bd
LAW|Ms. Tanusree Devi Asha|Lecturer|asha@law.green.edu.bd
LAW|Mr. Ragib Shahriar Rafi|Lecturer|ragib@law.green.edu.bd
LAW|Mr. Md. Mutasim Billah Khandaker|Lecturer|mustasim@law.green.edu.bd
LAW|Mr. Shariful Islam|Lecturer|shariful@law.green.edu.bd
ENG|Dr. Md. Shamim Mondol|Assoc. Prof. & Chairperson|chairman@eng.green.edu.bd
ENG|Dr. Serajum Munira|Associate Professor|munira@eng.green.edu.bd
ENG|Ms. Syeda Masnuna Rumi|Assistant Professor|masnuna@eng.green.edu.bd
ENG|Mr. Mohammad Golam Mohiuddin|Assistant Professor|mohiuddin@eng.green.edu.bd
ENG|Mr. Md. Zohorul Islam|Assistant Professor|zohorul@eng.green.edu.bd
ENG|Ms. Kashfia Israt|Lecturer|kashfia@eng.green.edu.bd
ENG|Ms. Samsad Sultana|Lecturer|samsad@eng.green.edu.bd
ENG|Mr. Abdullah Bin Bashar|Lecturer|bashar@eng.green.edu.bd
ENG|Mr. Hazzaz Al Abtahee Nijhum|Lecturer|abtahee@eng.green.edu.bd
SOC|Prof. Dr. Abul Hossain|Professor & Chairperson|chairman@soc.green.edu.bd
JMC|Dr. Habib Mohammad Ali|Department Chairperson|chairman@jmc.green.edu.bd
EOF
}

show_banner() {
    printf '\n'
    printf '%b' "${G}     \\  /     ${G}GREEN UNIVERSITY OF BANGLADESH (GUB)${R}\n"
    printf '%b' "${G}    \\\\||//    ${D}A Global Higher Education Center of Excellence${R}\n"
    printf '%b' "${G}     \\||/     ${C}Permanent Campus:${R} Purbachal American City, Kanchan, Rupganj\n"
    printf '%b' "${G}      \\/      ${C}Established:${R} January 9, 2003  |  ${C}Web:${R} https://green.edu.bd\n"
    printf '%b' "${D}  ─────────────────────────────────────────────────────────────────────────${R}\n"
}

print_faculty_table() {
    local title="$1"
    local dept_filter="$2"
    printf "\n${G}=== %s ===${R}\n" "$title"
    printf "${C}%-5s | %-34s | %-26s | %s${R}\n" "DEPT" "Name" "Designation" "Official Email"
    echo "------+------------------------------------+----------------------------+------------------------------"
    faculty_db | awk -F'|' -v d="$dept_filter" '
        BEGIN { count = 0 }
        {
            if (d == "ALL" || toupper($1) == toupper(d)) {
                printf "%-5s | %-34s | %-26s | %s\n", $1, $2, $3, $4
                count++
            }
        }
        END { printf "\nTotal listed: %d member(s)  |  Full live portal: https://green.edu.bd\n", count }
    '
}

show_overview() {
    printf "\n${G}=== Green University of Bangladesh — Overview & Key Contacts ===${R}\n"
    printf "  ${B}Full Name  :${R} Green University of Bangladesh (GUB)\n"
    printf "  ${B}Founded    :${R} January 9, 2003 (UGC Approved Private University)\n"
    printf "  ${B}Motto      :${R} A Global Higher Education Center of Excellence\n"
    printf "  ${B}Campus     :${R} Purbachal American City, Kanchan, Rupganj, Narayanganj-1461\n"
    printf "  ${B}Helpline   :${R} +880 9614482482  |  Hotlines: 01324713502 - 01324713508\n"
    printf "  ${B}Emails     :${R} info@green.edu.bd | admission@green.edu.bd | registrar@green.edu.bd\n"
    printf "  ${B}Web Portals:${R} https://green.edu.bd  |  https://cse.green.edu.bd\n"
    print_faculty_table "University Leadership & Deans" "ADMIN"
}

show_departments() {
    printf "\n${G}=== GUB Faculties, Departments & Official Office Contacts ===${R}\n"
    printf "  ${C}[1] Faculty of Science & Engineering (FSE)${R} — Dean: dean@fse.green.edu.bd\n"
    printf "      - CSE  : B.Sc. in Computer Science & Engineering  (kabir@cse.green.edu.bd)\n"
    printf "      - EEE  : B.Sc. in Electrical & Electronic Eng.    (do.eee@green.edu.bd)\n"
    printf "      - SWE  : B.Sc. in Software Engineering            (kabir@cse.green.edu.bd)\n"
    printf "      - TEX  : B.Sc. in Textile Engineering             (tex-admin@green.edu.bd)\n"
    printf "      - ADS  : B.Sc. in AI & Data Science               (fse.green.edu.bd)\n"
    printf "  ${C}[2] Green Business School (GBS)${R} — Dean: dean@bus.green.edu.bd\n"
    printf "      - BUS  : BBA, MBA, EMBA                           (@bus.green.edu.bd)\n"
    printf "  ${C}[3] Faculty of Law${R} — Dean: Prof. Dr. S.M. Hassan Talukder\n"
    printf "      - LAW  : LL.B (Hons.), LL.M                       (@law.green.edu.bd)\n"
    printf "  ${C}[4] Faculty of Arts & Social Sciences (FASS)${R}\n"
    printf "      - ENG  : Dept. of English                         (do.eng@green.edu.bd)\n"
    printf "      - SOC  : Dept. of Sociology & Anthropology        (chairman@soc.green.edu.bd)\n"
    printf "      - JMC  : Dept. of Journalism & Media Comm.        (chairman@jmc.green.edu.bd)\n"
}

filter_by_dept() {
    printf "\n${C}Available Department Codes:${R} CSE, EEE, SWE, TEX, BUS, LAW, ENG, SOC, JMC, ADMIN, ALL\n"
    read -r -p "Enter department code: " dept || return 1
    dept="$(echo "$dept" | tr '[:lower:]' '[:upper:]' | xargs)"
    if [ -z "$dept" ]; then
        echo "Please enter a department code."
        return 0
    fi
    print_faculty_table "GUB Faculty Directory — $dept" "$dept"
}

search_directory() {
    printf "\n"
    read -r -p "Search teacher, dept, title, or email (e.g. Abida, Kabir, EEE, Law): " kw || return 1
    if [ -z "$kw" ]; then
        echo "Please enter a search keyword."
        return 0
    fi
    printf "\n${C}--- grep -i results for '%s' ---${R}\n" "$kw"
    printf "${C}%-5s | %-34s | %-26s | %s${R}\n" "DEPT" "Name" "Designation" "Official Email"
    echo "------+------------------------------------+----------------------------+------------------------------"
    local matches
    matches="$(faculty_db | grep -i --color=never -- "$kw")"
    if [ -z "$matches" ]; then
        echo "No matching faculty or department record found."
    else
        echo "$matches" | awk -F'|' '
            { printf "%-5s | %-34s | %-26s | %s\n", $1, $2, $3, $4; c++ }
            END { printf "\nMatched %d record(s).\n", c }
        '
    fi
}

show_os_telemetry() {
    printf "\n${G}=== CSE 402 OS Lab & Live Linux Kernel Telemetry ===${R}\n"
    printf "  ${B}Course     :${R} CSE 402 — Operating Systems Lab (Section 232-D5)\n"
    printf "  ${B}Instructor :${R} Ms. Abida Sultana  (abida@cse.green.edu.bd)\n"
    printf "  ${B}Team       :${R} Md. Ekra Islam Ohi (232002068) & Ayshi Sarkar (232002079)\n"
    printf "  ${B}CSE Accrd. :${R} Outcome-Based Education (OBE) | BAETE & BAC | Club: GUCC\n"
    printf "  ${D}-----------------------------------------------------------------------${R}\n"
    printf "  ${B}Kernel     :${R} %s\n" "$(uname -sr)"
    printf "  ${B}User / Host:${R} %s@%s\n" "$(whoami)" "$(hostname)"
    printf "  ${B}Working Dir:${R} %s\n" "$(pwd)"
    printf "  ${B}CPU / RAM  :${R} %s cores  |  %s\n" "$(nproc 2>/dev/null || echo 1)" "$(free -h 2>/dev/null | awk '/^Mem:/ {printf "%s used / %s total", $3, $2}')"
    printf "  ${B}Uptime     :${R} %s\n" "$(uptime -p 2>/dev/null || uptime)"
    if [ -x "../../minishell" ]; then
        printf "  ${B}C99 Shell  :${R} ${G}READY${R} (../../minishell compiled ELF)\n"
    else
        printf "  ${B}C99 Shell  :${R} ${Y}Run make in mini-shell/${R}\n"
    fi
}

show_banner

while true; do
    printf "\n${C}GUB Info & Faculty Directory CLI:${R}\n"
    echo "  1) About GUB, Leadership & Official Contacts"
    echo "  2) All Faculties, Departments & Office Emails"
    echo "  3) CSE Department Faculty & Emails"
    echo "  4) Filter Faculty by Department (EEE / TEX / BUS / LAW / ENG / ...)"
    echo "  5) Search Any Teacher, Dept, or Email (grep -i)"
    echo "  6) CSE 402 OS Lab Info & Live Linux Telemetry"
    echo "  0) Exit"
    if ! read -r -p "Choose [0-6]: " ch; then
        printf "\nExited GUB Info CLI.\n"
        break
    fi

    case "$ch" in
        1) show_overview ;;
        2) show_departments ;;
        3) print_faculty_table "Department of CSE — Faculty & Official Emails" "CSE" ;;
        4) filter_by_dept || break ;;
        5) search_directory || break ;;
        6) show_os_telemetry ;;
        0|q|Q)
            printf "${G}Thank you for exploring Green University of Bangladesh!${R}\n"
            break
            ;;
        *)
            printf "${Y}Invalid choice. Please enter 0-6.${R}\n"
            ;;
    esac
done
