#!/usr/bin/env bash
# Log in as the student with curl and print how Moodle serves the files of an
# uploaded resource: one line per file of the zip, then Range request checks.
#   headers.sh <zipfile> <pluginfile URL of index.html>
set -euo pipefail
# shellcheck source-path=SCRIPTDIR source=../lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"

[ $# -eq 2 ] || die "usage: headers.sh <zipfile> <pluginfile URL of index.html>"
zip="$1"
base="${2%/index.html}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
jar="$work/jar"

# Moodle's login form carries a one-time logintoken that must be posted back.
token="$(curl -s -c "$jar" "$BASE_URL/login/index.php" |
    grep -o 'name="logintoken" value="[^"]*"' | head -n 1 | sed 's/.*value="//; s/"$//')"
curl -s -o /dev/null -b "$jar" -c "$jar" \
    --data-urlencode "logintoken=$token" \
    --data-urlencode "username=$STUDENT_USER" \
    --data-urlencode "password=$TEST_PASS" "$BASE_URL/login/index.php"

header() { tr -d '\r' < "$work/headers" | grep -i "^$1:" | head -n 1 | cut -d' ' -f2-; }
status() { head -n 1 "$work/headers" | cut -d' ' -f2; }

fmt='%-44s %-4s %-34s %-11s %-6s %-9s %s\n'
# shellcheck disable=SC2059
printf "$fmt" FILE CODE CONTENT-TYPE DISPOSITION RANGES LENGTH CACHE-CONTROL
unzip -Z1 "$zip" | grep -v '/$' | sed 's|^\./||' | sort | while IFS= read -r file; do
    curl -s -o /dev/null -D "$work/headers" -b "$jar" "$base/$file"
    disposition="$(header content-disposition)"
    # shellcheck disable=SC2059
    printf "$fmt" "$file" "$(status)" "$(header content-type)" "${disposition%%;*}" \
        "$(header accept-ranges)" "$(header content-length)" "$(header cache-control)"
done

range() { # <label> <range header value>
    curl -s -o "$work/body" -D "$work/headers" -b "$jar" -H "Range: $2" "$base/deck.pdf"
    printf '%-28s -> %s, Content-Range: %s, Content-Length: %s, body %s bytes\n' "$1 ($2)" \
        "$(status)" "$(header content-range)" "$(header content-length)" "$(wc -c < "$work/body")"
}
if unzip -Z1 "$zip" | grep -qx '\(\./\)\?deck.pdf'; then
    echo
    range "first KiB" "bytes=0-1023"
    range "mid-file" "bytes=700000-765535"
    range "suffix" "bytes=-1024"
    range "beyond EOF" "bytes=99999999-"
fi
