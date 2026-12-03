#!/usr/bin/env bash
#
# Runs ON THE VPS. Called by GitHub Actions over SSH on every deploy, and usable
# by hand for a rollback. Pulls the requested image tag and restarts the stack.
#
# Required environment: IMAGE_REPO, IMAGE_TAG, GHCR_USER.
# The registry token is read from stdin so it never appears in a process list:
#   echo "$TOKEN" | IMAGE_REPO=... IMAGE_TAG=... GHCR_USER=... bash deploy/vps-deploy.sh
#
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/a2matex-be-new}"
COMPOSE_FILE="${APP_DIR}/deploy/docker-compose.prod.yaml"
ENV_FILE="${APP_DIR}/.env.production"
DEPLOY_ENV_FILE="${APP_DIR}/.env.deploy"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
KEEP_IMAGES="${KEEP_IMAGES:-2}"
OPS_AGENT_CONFIG="${OPS_AGENT_CONFIG:-/etc/google-cloud-ops-agent/config.yaml}"

: "${IMAGE_REPO:?IMAGE_REPO is required}"
: "${IMAGE_TAG:?IMAGE_TAG is required}"
: "${GHCR_USER:?GHCR_USER is required}"

log() { printf '\n==> %s\n' "$1"; }

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing ${ENV_FILE}. Create it from .env.production.example first." >&2
  exit 1
fi
if grep -q 'CHANGE_ME' "$ENV_FILE"; then
  echo "${ENV_FILE} still contains CHANGE_ME placeholders." >&2
  exit 1
fi

GHCR_TOKEN="$(cat)"
if [ -z "$GHCR_TOKEN" ]; then
  echo "No registry token received on stdin." >&2
  exit 1
fi

compose() {
  docker compose --env-file "$ENV_FILE" --env-file "$DEPLOY_ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

cd "$APP_DIR"

# Remember what is currently pinned so a failed migration can restore the pin.
PREVIOUS_REPO="$(grep -E '^IMAGE_REPO=' "$DEPLOY_ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
PREVIOUS_TAG="$(grep -E '^IMAGE_TAG=' "$DEPLOY_ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
PREVIOUS_REPO="${PREVIOUS_REPO:-$IMAGE_REPO}"; PREVIOUS_TAG="${PREVIOUS_TAG:-$IMAGE_TAG}"

log "Pinning image ${IMAGE_REPO}:${IMAGE_TAG}"
printf 'IMAGE_REPO=%s\nIMAGE_TAG=%s\n' "$IMAGE_REPO" "$IMAGE_TAG" > "$DEPLOY_ENV_FILE"

log "Logging in to ghcr.io"
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null

log "Pulling images"
compose pull --quiet

# Run migrations as a one-off job BEFORE touching the running app. If this fails
# the old app and Caddy keep serving; `up` would otherwise remove the old app
# container while waiting on the migrate dependency.
log "Applying database migrations"
if ! compose run --rm migrate < /dev/null; then
  echo "Migration failed. The previous app version is still running; nothing was replaced." >&2
  printf 'IMAGE_REPO=%s\nIMAGE_TAG=%s\n' "$PREVIOUS_REPO" "$PREVIOUS_TAG" > "$DEPLOY_ENV_FILE"
  docker logout ghcr.io >/dev/null 2>&1 || true
  exit 1
fi

log "Starting stack"
compose up -d --remove-orphans

docker logout ghcr.io >/dev/null 2>&1 || true

# Permission rows are derived from the declared routes, so they go stale the moment
# a route is added. Leaving this to a human means that one day it gets skipped, and
# the symptom - every route denying everyone, including the admin - reads like a
# broken authorisation rule rather than a missed deploy step.
#
# It has to be called BY NAME. `seed-permissions` sits behind profiles: ['seed'], so
# the `up -d` above does not start it: adding it to the service list would look like
# automation and change nothing.
#
# On a database that has only just been migrated there is no admin role yet, so the
# job reports that and exits 0 (see src/seed/create-permissions.ts). The first deploy
# is expected to skip; the operator runs it once by hand after seeding roles.
#
# A failure here must not fail a deploy whose new version is already serving.
log "Syncing route permissions"
if ! compose --profile seed run --rm seed-permissions < /dev/null; then
  echo "WARNING: permission sync failed. The new version is already serving, so the" >&2
  echo "deploy is not rolled back - but routes added in this release will deny every" >&2
  echo "caller until 'npm run seed:permissions' is run by hand." >&2
fi

# The API is the only long-running process built from this image: the cron and
# consumer processes were removed with the queue (specs/002-gcp-vm-deploy).
#
# This list must stay in step with container_name in the compose file. A name left
# here after its service is gone makes every deploy wait out the full timeout and
# then report failure - AFTER the new version is already up and serving. The stack
# is fine and the pipeline is red, which is the hardest kind of failure to read.
log "Waiting for the API to report healthy"
deadline=$(( $(date +%s) + HEALTH_TIMEOUT ))
for container in a2matex-new-app; do
  while :; do
    status="$(docker inspect --format '{{.State.Health.Status}}' "$container" 2>/dev/null || echo missing)"
    if [ "$status" = "healthy" ]; then
      log "${container} is healthy"
      break
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      echo "${container} did not become healthy within ${HEALTH_TIMEOUT}s (status: ${status})." >&2
      compose ps
      docker logs --tail 50 a2matex-new-migrate 2>&1 || true
      docker logs --tail 50 "$container" 2>&1 || true
      exit 1
    fi
    sleep 3
  done
done

# The Ops Agent tails the API container's JSON log by absolute path, and Compose
# gives the container a new id whenever it is recreated, which silently stops
# collection. Rebuild the receiver path from the template and restart the agent
# only when the path actually changed. Skipped when the agent is not installed,
# and never allowed to fail a deploy that already succeeded.
if [ -d /etc/google-cloud-ops-agent ]; then
  log "Refreshing Ops Agent log path"
  {
    rendered="$(mktemp)"
    log_path="$(docker inspect --format '{{.LogPath}}' a2matex-new-app)"
    sed "s|^\( *- \).*CONTAINER_ID.*|\1${log_path}|" \
      "${APP_DIR}/deploy/google-cloud-ops-agent.yaml" >"$rendered"
    if ! sudo -n cmp -s "$rendered" "$OPS_AGENT_CONFIG"; then
      sudo -n cp "$rendered" "$OPS_AGENT_CONFIG"
      sudo -n systemctl restart google-cloud-ops-agent
    fi
    rm -f "$rendered"
  } || true
fi

log "Removing superseded images"
# `docker image prune` only drops untagged layers, but every deploy leaves a
# fully tagged ${IMAGE_REPO}:sha-* behind, which filled the disk. Keep the tag
# just deployed plus the newest KEEP_IMAGES builds so a rollback pull stays
# cheap. Cleanup must never fail a deploy that already succeeded.
{
  docker images "$IMAGE_REPO" --format '{{.CreatedAt}}\t{{.Repository}}:{{.Tag}}' \
    | sort -r | cut -f2 \
    | grep -v ':<none>$' | grep -vxF "${IMAGE_REPO}:${IMAGE_TAG}" \
    | tail -n +"$((KEEP_IMAGES + 1))" \
    | xargs -r -n1 docker image rm
  docker image prune -f
} >/dev/null 2>&1 || true

log "Deployed ${IMAGE_REPO}:${IMAGE_TAG}"
compose ps
