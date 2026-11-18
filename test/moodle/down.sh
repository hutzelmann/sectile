#!/usr/bin/env bash
# Stop the local Moodle test instance.
#   down.sh           stop the containers, keep all data
#   down.sh --purge   remove containers, volumes (database + moodledata) and the
#                     generated config.php; the Moodle source checkout is kept
set -euo pipefail
# shellcheck source-path=SCRIPTDIR source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

purge=0
case "${1:-}" in
    "") ;;
    --purge) purge=1 ;;
    *) die "usage: down.sh [--purge]" ;;
esac

if podman pod exists "$POD"; then
    log "stopping pod $POD"
    podman pod stop "$POD" >/dev/null
fi

if [ "$purge" = 1 ]; then
    if podman pod exists "$POD"; then
        log "removing pod $POD and its containers"
        podman pod rm -f "$POD" >/dev/null
    fi
    for vol in "$DB_VOL" "$DATA_VOL"; do
        if podman volume exists "$vol"; then
            log "removing volume $vol"
            podman volume rm "$vol" >/dev/null
        fi
    done
    rm -f "$MOODLE_SRC/config.php"
    log "purged (source checkout kept in $MOODLE_SRC)"
fi
