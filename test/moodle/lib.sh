#!/usr/bin/env bash
# Shared settings and helpers for the sectile Moodle testbed scripts.
# Sourced by up.sh, down.sh and upload.sh; not meant to be executed.
# shellcheck disable=SC2034  # variables are used by the sourcing scripts

MOODLE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Everything that is not a script lives outside the sectile repository.
TESTBED_DIR="${SECTILE_MOODLE_TESTBED:-$(cd "$MOODLE_DIR/../../.." && pwd)/.moodle-testbed}"
MOODLE_BRANCH="${SECTILE_MOODLE_BRANCH:-MOODLE_500_STABLE}"
MOODLE_SRC="$TESTBED_DIR/moodle-$MOODLE_BRANCH"
MOODLE_REPO="https://github.com/moodle/moodle.git"

HOST_PORT="${SECTILE_MOODLE_PORT:-8088}"
BASE_URL="http://localhost:$HOST_PORT"

POD="sectile-moodle"
DB_CTR="sectile-moodle-db"
WEB_CTR="sectile-moodle-web"
DB_VOL="sectile-moodle-pgdata"
DATA_VOL="sectile-moodle-data"

DB_IMAGE="docker.io/library/postgres:17"
WEB_IMAGE="docker.io/moodlehq/moodle-php-apache:8.3"

DB_NAME="moodle"
DB_USER="moodle"
DB_PASS="sectile-db-pass"

ADMIN_USER="admin"
STUDENT_USER="student"
TEST_PASS='Sectile-test1!'
COURSE_SHORTNAME="SECTILE"

log() { printf '[sectile-moodle] %s\n' "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }

ctr_exists() { podman container exists "$1"; }
ctr_running() { [ "$(podman inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = "true" ]; }

# Copy a host file into the web container as www-data (via stdin, so that it
# works regardless of where the host file lives and who owns it).
push_file() { # <host path> <container path>
    podman exec -i -u www-data "$WEB_CTR" sh -c 'cat > "$1"' sh "$2" < "$1"
}

# Run a PHP CLI script from this directory inside the web container as www-data.
run_php() { # <script name> [args...]
    local script="$1"; shift
    push_file "$MOODLE_DIR/$script" "/tmp/sectile-$script"
    podman exec -u www-data -w /var/www/html "$WEB_CTR" php "/tmp/sectile-$script" "$@"
}
