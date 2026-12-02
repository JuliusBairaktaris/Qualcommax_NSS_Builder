#!/usr/bin/env bash
# Tests for the package handling of ppe-update (devices/common/files.ppe-nss/usr/sbin).
# The apk "unable to select" report in fixtures/ is apk 3's own output; the restore
# runs against a stub apk that refuses what the feeds of a new release would.
#
# Run with: bash scripts/tests/ppe-update.test.sh

set -euo pipefail

here="$(cd "$(dirname -- "$0")" && pwd)"
script="$here/../../devices/common/files.ppe-nss/usr/sbin/ppe-update"
tmp="$(mktemp -d)"
# The start cases leave updates running that append their exit line to
# $tmp/log up to five seconds after their check: removing $tmp while one does
# fails with "Directory not empty", so the removal is tried again.
trap 'for _ in 1 2 3 4 5 6; do rm -rf "$tmp" 2>/dev/null && break; sleep 1; done; rm -rf "$tmp"' EXIT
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

# Runs ppe-update functions in sh with the stub apk first on PATH.
ppe() {
  PATH="$tmp/bin:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null \
    PPE_STATE="$tmp/state" PPE_WORK="$tmp/work" sh -c ". '$script'; $1" 2>/dev/null
}

# Case 1: the report names the packages apk cannot install, conflicts included.
got="$(ppe "unresolved '$here/fixtures/apk-unable-to-select.txt'" | tr '\n' ' ')"
check "unresolved names missing and conflicting packages" \
  "ip-full ip-tiny kmod-ath10k-ct-smallbuffers nss-firmware " "$got"

# The stub apk: an update prints $tmp/update.out and fails while that exists, as
# apk does when it cannot read a feed; it fails as apk does on the release's feed
# signed with a key the image does not trust while $tmp/untrusted exists. A
# package the feeds lack fails (ghost with apk's report), pbr needs ip-tiny
# removed in the same transaction (it takes ip-full, which conflicts with it),
# and every successful add is recorded.
mkdir -p "$tmp/bin" "$tmp/state"
cat >"$tmp/bin/apk" <<STUB
#!/bin/sh
if [ "\$1" = update ]; then
  [ -e "$tmp/update.out" ] && { cat "$tmp/update.out"; exit 1; }
  [ -e "$tmp/untrusted" ] || exit 0
  echo "WARNING: updating and opening https://example/r2/g/packages.adb: UNTRUSTED signature"
  exit 1
fi
shift
case " \$* " in *" ghost "*)
  printf 'ERROR: unable to select packages:\n  ghost (no such package):\n    required by: world[ghost]\n'
  exit 1 ;;
esac
case " \$* " in *" kmod-ath10k-ct-smallbuffers "*) exit 1 ;; esac
case " \$* " in *" pbr "*) case " \$* " in *" !ip-tiny "*) ;; *) exit 1 ;; esac ;; esac
echo "\$*" >>"$tmp/added"
STUB
# The stub lock records its calls and, as lock does, leaves a process behind
# with the caller's descriptors.
cat >"$tmp/bin/lock" <<STUB
#!/bin/sh
echo "\$*" >>"$tmp/locks"
[ "\$1" = -n ] && PATH=/usr/bin:/bin sleep 3 &
exit 0
STUB
printf '#!/bin/sh\nexit 0\n' >"$tmp/bin/logger"
chmod +x "$tmp/bin/"*

# Case 2: one package the new release lacks no longer drops the others.
printf '%s\n' '!ip-tiny' ath10k-firmware-qca9887-ct kmod-ath10k-ct-smallbuffers \
  luci-app-pbr pbr tailscale >"$tmp/state/packages"
ppe cmd_restore || true
check "restore keeps only the package that cannot be installed" \
  "kmod-ath10k-ct-smallbuffers" "$(cat "$tmp/state/packages" 2>/dev/null)"
check "restore installs the rest, pbr with its removal" \
  "!ip-tiny pbr" "$(grep -x '!ip-tiny pbr' "$tmp/added")"
check "restore installs tailscale" "1" "$(grep -cxE '(!ip-tiny )?tailscale' "$tmp/added")"

# Case 3: a list that installs in one go is cleared.
rm -f "$tmp/added"
printf '%s\n' '!ip-tiny' pbr tailscale >"$tmp/state/packages"
ppe cmd_restore
check "restore clears an installed list" "absent" \
  "$([[ -e "$tmp/state/packages" ]] && echo present || echo absent)"
check "restore installs it in one transaction" "!ip-tiny pbr tailscale" "$(cat "$tmp/added")"
check "restore lets go of its lock when it ends" \
  "-n /var/lock/ppe-update -u /var/lock/ppe-update" "$(tail -n2 "$tmp/locks" | tr '\n' ' ' | sed 's/ $//')"
# The process lock leaves behind must not keep the caller's stdout, or an ssh
# session that ran restore would not close.
printf '%s\n' tailscale >"$tmp/state/packages"
begin=$(date +%s)
ppe cmd_restore | cat
check "restore's lock does not keep the caller's stdout" "1" "$(( $(date +%s) - begin < 3 ))"

# Case 4: feeds signed with another key are named as that, and stop an update
# unless it is forced. The router's world is not on this host, so the kept
# list and the release lookup are given.
# shellcheck disable=SC2016
given='mkdir -p "$WORK"; : >"$WORK/manifest"; SITE=https://example LATEST=r2 NEWGROUP=g TAG=r1 IMAGE=img SIZE=0
  extras() { echo usteer; }; lookup() { :; }'
touch "$tmp/untrusted"
check "preflight names an untrusted feed" \
  "1 the package feeds of r2 are signed with a key this image does not trust" \
  "$(ppe "$given; preflight; echo \$? \$(cat \$WORK/check.err)")"
check "update stops on an unchecked release" "2" "$(ppe "$given; cmd_update '' ''; echo \$?" || echo $?)"
# Forced, it goes on to the memory check, which a zero-size image fails.
PATH="$tmp/bin:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null PPE_STATE="$tmp/state" PPE_WORK="$tmp/work" \
  sh -c ". '$script'; $given; cmd_update '' -f" >/dev/null 2>"$tmp/forced" || true
check "a forced update flashes without the check" \
  "the package feeds of r2 are signed with a key this image does not trust; flashing without the package check" \
  "$(grep -m1 'flashing without' "$tmp/forced")"
rm -f "$tmp/untrusted"
check "preflight passes a trusted feed" "0" "$(ppe "$given; preflight; echo \$?")"

# Case 5: a package of the image that the new image ships under another ABI
# version is no extra, and no feed of the new release has its old name. apk
# names the base: libopenssl3 provides libopenssl. A variant (dnsmasq-full), a
# package added on top of the image (libfoo3) and one the new image no longer
# ships (libbar2) stay.
printf '%s\n' libubox20261127 libopenssl3 libnghttp2-14 dnsmasq-full libbar2 >"$tmp/rom-world"
cat >"$tmp/installed" <<'DB'
P:libubox20261127
p:libubox libubox-any

P:libopenssl3
p:libopenssl libopenssl-any

P:libnghttp2-14
p:libnghttp2 libnghttp2-any

P:dnsmasq-full
p:dnsmasq

P:libbar2
p:libbar

P:libfoo3
p:libfoo
DB
printf '%s\n' libubox20261231 libopenssl4 libnghttp2-15 dnsmasq libfoo4 usteer >"$tmp/manifest"
check "extras drops the image's packages the new image ships under another ABI version" \
  "bash dnsmasq-full libbar2 !libbar2 libfoo3 " \
  "$(printf '%s\n' bash libubox20261127 '!libubox20261127' libopenssl3 libnghttp2-14 \
      dnsmasq-full libbar2 '!libbar2' libfoo3 |
    PPE_ROM_WORLD="$tmp/rom-world" PPE_APK_DB="$tmp/installed" \
      ppe "abi_renamed '$tmp/manifest'" | tr '\n' ' ')"

# Case 6: a fetch that fails says why and leaves no partial file. The stub
# uclient-fetch writes part of the file named by -O and reports as uclient-fetch
# does; without -O it writes nothing.
mkdir -p "$tmp/fast"
cat >"$tmp/fast/uclient-fetch" <<'STUB'
#!/bin/sh
out='' url=''
while [ $# -gt 0 ]; do
  case "$1" in
    -O) out=$2; shift ;;
    -T) shift ;;
    -*) ;;
    *) url=$1 ;;
  esac
  shift
done
[ -z "$out" ] || echo partial >"$out"
printf "Downloading '%s'\nConnecting to 192.0.2.1:443\nHTTP error 404\n" "$url" >&2
exit 4
STUB
printf '#!/bin/sh\necho "$*" >>%s\n' "$tmp/slept" >"$tmp/fast/sleep"
chmod +x "$tmp/fast/"*
# Runs ppe-update functions with the stub uclient-fetch and a sleep that returns at once.
fast() {
  PATH="$tmp/fast:$tmp/bin:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null \
    PPE_STATE="$tmp/state" PPE_WORK="$tmp/work" sh -c ". '$script'; $1"
}
check "fetch gives the reason uclient-fetch gave and removes the partial file" \
  "1 HTTP error 404 absent" \
  "$(fast "fetch https://example/x '$tmp/out'; echo \$? \$FETCH_ERR" 2>/dev/null) $(
    [[ -e "$tmp/out" ]] && echo present || echo absent)"

# Case 7: a feed that cannot be read stops the package check only when it may
# matter: it is the release's own, or a kept package is not found.
rm -f "$tmp/work"/missing.*
printf '%s\n' 'WARNING: updating and opening https://other/packages.adb: I/O error' \
  '1 unavailable, 0 stale; 9 distinct packages available' >"$tmp/update.out"
check "preflight passes when a feed it does not need cannot be read" \
  "0 https://other/packages.adb" \
  "$(ppe "$given; preflight; echo \$? \$(cat \$WORK/check.dead)")"
check "a feed that cannot be read is not cached as checked" "0" \
  "$(find "$tmp/work" -name 'missing.*' | wc -l | tr -d ' ')"
check "preflight cannot tell when a package is missing and a feed cannot be read" \
  "1 cannot tell whether ghost can be installed: cannot read https://other/packages.adb" \
  "$(ppe "$given; extras() { echo ghost; }; preflight; echo \$? \$(cat \$WORK/check.err)")"
printf '%s\n' 'WARNING: updating and opening https://example/r2/g/packages.adb: HTTP 404: Not Found' \
  '1 unavailable, 0 stale; 9 distinct packages available' >"$tmp/update.out"
check "preflight stops when the release's own feed cannot be read, and says why" \
  "1 cannot read the package feed of r2: HTTP 404: Not Found" \
  "$(ppe "$given; preflight; echo \$? \$(cat \$WORK/check.err)")"

# Case 8: restore waits while no feed can be read and says why, and installs
# from the feeds it can read once one can be.
printf '%s\n' 'WARNING: updating and opening https://example/r2/g/packages.adb: I/O error' \
  '1 unavailable, 0 stale; 0 distinct packages available' >"$tmp/update.out"
printf '%s\n' tailscale >"$tmp/state/packages"
rm -f "$tmp/added" "$tmp/slept"
fast cmd_restore 2>"$tmp/restore.log" && code=0 || code=$?
check "restore gives up after an hour of tries" "2 119" "$code $(wc -l <"$tmp/slept" | tr -d ' ')"
check "restore lets go of its lock when it gives up" "-u /var/lock/ppe-update" "$(tail -n1 "$tmp/locks")"
check "restore names why it gave up" \
  "no package feed can be read (https://example/r2/g/packages.adb: I/O error); the list stays in $tmp/state/packages" \
  "$(tail -n1 "$tmp/restore.log")"
check "restore logs why it waits, at the first try and every tenth" "12" \
  "$(grep -c '^waiting for the package feeds, try .*: https://example/r2/g/packages.adb: I/O error$' "$tmp/restore.log")"
check "restore leaves why it waits for LuCI" "https://example/r2/g/packages.adb: I/O error" \
  "$(cat "$tmp/work/restore.err")"
printf '%s\n' 'WARNING: updating and opening https://other/packages.adb: I/O error' \
  '1 unavailable, 0 stale; 9 distinct packages available' >"$tmp/update.out"
rm -f "$tmp/slept"
fast cmd_restore 2>"$tmp/restore.log"
check "restore installs from the feeds it can read" "tailscale absent" \
  "$(cat "$tmp/added") $([[ -e "$tmp/state/packages" ]] && echo present || echo absent)"
check "restore does not wait while a feed can be read" "absent" \
  "$([[ -e "$tmp/slept" ]] && echo present || echo absent)"
check "restore names the feed it cannot read" \
  "cannot read https://other/packages.adb; installing from the other feeds" \
  "$(grep -m1 '^cannot read' "$tmp/restore.log")"
rm -f "$tmp/update.out"

# Case 9: start returns at once and holds none of the caller's descriptors, or
# rpcd would not answer LuCI before the update ends. The reader of the pipe
# sees its end only when every writer has closed it.
begin=$(date +%s)
PPE_LOG="$tmp/log" ppe 'cmd_update() { sleep 5; }; cmd_start' | cat
check "start does not keep the caller's stdout" "1" "$(( $(date +%s) - begin < 4 ))"
check "start empties the log before it returns" "" "$(cat "$tmp/log")"
PPE_LOG="$tmp/log" ppe 'cmd_update() { die stopped; }; cmd_start'
sleep 1
check "start logs the exit status of an update that dies" "stopped exit 2" "$(tr '\n' ' ' <"$tmp/log" | sed 's/ $//')"
# The shell that starts the update has let go of both pipes by the time it
# exits, however the scheduler orders it and the update: one CPU makes the
# update run last. rpcd misses a pipe closed after the exit.
printf '#!/bin/sh\nPPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null PPE_LOG=%s . %s\ncmd_update() { sleep 1; }\ncmd_start\n' \
  "$tmp/log" "$script" >"$tmp/start"
chmod +x "$tmp/start"
check "start has closed its pipes when it exits" "0 of 200 runs left a pipe open when the command exited" \
  "$(taskset -c 0 python3 "$here/exec-eof.py" 200 "$tmp/start")"

exit "$fail"
