#!/usr/bin/env bash
# Upload a zipped viewer folder as a Moodle "File" resource in the test course.
#   upload.sh <zipfile> [name]
# Creates the resource, or replaces its files if one of that name exists.
# The zip is unpacked into the resource; index.html (top level) is the main
# file; display mode "Open". Prints the view URL and the pluginfile URL.
set -euo pipefail
# shellcheck source-path=SCRIPTDIR source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ $# -ge 1 ] && [ $# -le 2 ] || die "usage: upload.sh <zipfile> [name]"
zip="$1"
[ -f "$zip" ] || die "no such file: $zip"
name="${2:-$(basename "$zip" .zip)}"

ctr_running "$WEB_CTR" || die "Moodle is not running; start it with up.sh"

remote_zip="/tmp/sectile-upload-$$.zip"
cleanup() { podman exec -u www-data "$WEB_CTR" rm -f "$remote_zip" >/dev/null 2>&1 || true; }
trap cleanup EXIT

push_file "$zip" "$remote_zip"
run_php upload.php "$COURSE_SHORTNAME" "$remote_zip" "$name"
