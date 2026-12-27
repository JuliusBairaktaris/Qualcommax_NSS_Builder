#!/usr/bin/env bash
# Tests for scripts/custom-request.py with a site and feeds made of files.
#
# Run with: bash scripts/tests/custom-request.test.sh

set -euo pipefail

here="$(cd "$(dirname -- "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
fail=0

check() {
  local name="$1" want="$2" got="$3"
  if [[ "$got" == "$want" ]]; then
    printf 'PASS  %s\n' "$name"
  else
    printf 'FAIL  %s\n  want: %s\n  got:  %s\n' "$name" "$want" "$got"
    fail=1
  fi
}

put() { mkdir -p "$(dirname -- "$work/$1")"; printf '%s\n' "$2" >"$work/$1"; }

put site/releases.json '{"latest": "r1", "releases": [{"tag": "r1"}]}'
put site/r1/boards.json '[{"group": "g", "profile": "p", "titles": ["Router"],
  "packages": ["base-files", "libubox20261127", "libusb-1.0-0"]}]'
put site/r1/g/profiles.json '{"arch_packages": "arch", "target": "t/s",
  "default_packages": ["base-files"], "profiles": {"p": {}}}'
for f in packages/arch/{packages,luci,routing,telephony,video} targets/t/s/packages; do
  put "feeds/$f/index.json" '{"packages": {}}'
done
put feeds/packages/arch/base/index.json '{"packages": {"libubox": "1", "libusb-1.0": "1", "libopenssl": "1", "libpython3": "1"}}'

# request <device> <packages to add>: prints the output named by $1
request() {
  python3 -c 'import json, sys
print(json.dumps({"issue": {"body": f"### Device\n\n{sys.argv[1]}\n\n### Add packages\n\n{sys.argv[2]}\n"}}))' \
    "$2" "$3" >"$work/event.json"
  : >"$work/out"
  GITHUB_EVENT_PATH="$work/event.json" GITHUB_OUTPUT="$work/out" UCI_DEFAULTS_OUT="$work/script" \
    SITE_URL="file://$work/site" FEEDS_URL="file://$work/feeds" \
    python3 "$here/../custom-request.py" >/dev/null || { echo "exit $?"; return; }
  sed -n "s/^$1=//p" "$work/out"
}

image="base-files libubox20261127 libusb-1.0-0"

check "an added package comes from the snapshot feeds" "$image tcpdump@snapshot" \
  "$(request packages g/p "tcpdump")"
check "another ABI version of a library in the image adds nothing" "$image tcpdump@snapshot" \
  "$(request packages g/p "libubox20261103 libusb-1.0-1 tcpdump")"
check "another ABI version of a library in the feeds is the feeds' one" "$image libopenssl@snapshot" \
  "$(request packages g/p "libopenssl1.1 libopenssl3")"
check "a listed name with digits stays" "$image libpython3@snapshot" \
  "$(request packages g/p "libpython3")"
check "a library no feed has stays, for apk to refuse" "$image libnone5@snapshot" \
  "$(request packages g/p "libnone5")"
check "a request without a device is refused, not failed" \
  "Device must be <group>/<profile>, as the image picker fills it in." "$(request error "" "tcpdump")"

exit "$fail"
