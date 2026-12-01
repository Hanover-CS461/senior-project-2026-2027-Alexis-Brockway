#!/usr/bin/env bash
# The acceptance check (finish-line plan, Phase 4) — still the one-command sanity
# pass after the Nov 24, 2026 deadline.
#
# One command, eight checks, one verdict. It is deliberately read-only:
# nothing here writes to the live project, so it can be run as often as wanted,
# including after the code freeze.
#
#   ./scripts/acceptance.sh              # everything
#   ./scripts/acceptance.sh --no-suites  # skip npm test / playwright (~1 min)
#
# Pass = both suites green (no failures, at least one test each) - three 200s - both
# auth probes landing on the Pages app - last keep-alive run green. The counts are
# printed rather than compared: the suites grow, and the authenticated half
# legitimately skips in CI. This script used to hardcode 112/19 and went red the day
# the suites grew.

set -uo pipefail

SITE=https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway
APP=$SITE/app/
API=https://qsynlsbltpnhzncpqerz.supabase.co
RUN_SUITES=1
[ "${1:-}" = "--no-suites" ] && RUN_SUITES=0

ROOT=$(cd "$(dirname "$0")/.." && pwd)
APP_DIR=$ROOT/app
DATE=$(date -u +'%Y-%m-%d %H:%M UTC')

pass=0
fail=0
report() { # report <ok|bad> <label> <detail>
  if [ "$1" = ok ]; then
    pass=$((pass + 1))
    printf 'PASS  %s%s\n' "$2" "${3:+ — $3}"
  else
    fail=$((fail + 1))
    printf 'FAIL  %s%s\n' "$2" "${3:+ — $3}"
  fi
}

echo "Acceptance test — $DATE"
echo

# ---------------------------------------------------------------- 1. suites
if [ "$RUN_SUITES" = 1 ]; then
  unit_out=$(cd "$APP_DIR" && npm test 2>&1)
  unit=$(printf '%s\n' "$unit_out" | grep -oE 'Tests +[0-9]+ passed' | grep -oE '[0-9]+' | tail -1)
  unit_failed=$(printf '%s\n' "$unit_out" | grep -oE 'Tests +[0-9]+ failed' | grep -oE '[0-9]+' | tail -1)
  if [ -n "$unit_failed" ]; then
    report bad 'npm test' "$unit_failed failed"
  elif [ "${unit:-0}" -ge 1 ]; then
    report ok 'npm test' "$unit passed"
  else
    report bad 'npm test' 'no results — the suite did not run'
  fi

  # Take the LAST match: a run with failures prints partial counts first.
  e2e_out=$(cd "$APP_DIR" && npm run test:e2e 2>&1)
  e2e=$(printf '%s\n' "$e2e_out" | grep -oE '[0-9]+ passed' | grep -oE '[0-9]+' | tail -1)
  e2e_failed=$(printf '%s\n' "$e2e_out" | grep -oE '[0-9]+ failed' | grep -oE '[0-9]+' | tail -1)
  if [ -n "$e2e_failed" ]; then
    report bad 'npm run test:e2e' "$e2e_failed failed, $e2e passed"
  elif [ "${e2e:-0}" -ge 1 ]; then
    report ok 'npm run test:e2e' "$e2e passed"
  else
    report bad 'npm run test:e2e' 'no results — the suite did not run'
  fi
else
  echo 'SKIP  suites (--no-suites)'
fi

# ------------------------------------------------------------ 2. live pages
for url in "$SITE/" "$APP" "$SITE/tutorial/"; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$url")
  if [ "$code" = 200 ]; then report ok "GET ${url#*Brockway}"; else report bad "GET $url" "status $code"; fi
done

# --------------------------------------------------------- 3. auth routing
# An invalid token must bounce back to the app, with or without redirect_to.
# No email is sent. The location header is what proves the Site URL setting.
for q in "redirect_to=$APP" ""; do
  loc=$(curl -s -o /dev/null -D - "$API/auth/v1/verify?token=nope&type=recovery${q:+&$q}" \
    | grep -i '^location:' | sed 's/^[Ll]ocation: *//' | tr -d '\r')
  case "$loc" in
    "$SITE/app/"*) report ok "auth probe (${q:-no redirect_to})" "${loc%%#*}" ;;
    '') report bad "auth probe (${q:-no redirect_to})" 'no location header' ;;
    *) report bad "auth probe (${q:-no redirect_to})" "$loc" ;;
  esac
done

# ------------------------------------------------------------ 4. keep-alive
last=$(gh run list --workflow=keep-alive.yml --limit 1 --json status,conclusion,createdAt \
  -q '.[0] | "\(.conclusion) \(.createdAt)"' 2>/dev/null)
if [ "${last%% *}" = success ]; then
  report ok 'keep-alive last run' "$last"
else
  report bad 'keep-alive last run' "${last:-no runs found}"
  echo
  echo 'Note: a red or missing run means the free-tier project paused, not that'
  echo 'the app broke. Restore it in the Supabase dashboard and re-run.'
fi

# ---------------------------------------------------------------- verdict
echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ] && echo 'VERDICT: green — safe to present.' || echo 'VERDICT: red — do not present until the failures above are understood.'
exit $([ "$fail" -eq 0 ] && echo 0 || echo 1)
