#!/usr/bin/env bash
# Tests for the package handling of ppe-update (devices/common/files/usr/sbin).
# The apk "unable to select" report in fixtures/ is apk 3's own output; the restore
# runs against a stub apk that refuses what the feeds of a new release would.
#
# Run with: bash scripts/tests/ppe-update.test.sh

set -euo pipefail

here="$(cd "$(dirname -- "$0")" && pwd)"
script="$here/../../devices/common/files/usr/sbin/ppe-update"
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

# Case 5: a fetch that fails says why and leaves no partial file. The stub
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

# Case 6: a feed that cannot be read stops the package check only when it may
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

# Case 7: restore waits while no feed can be read and says why, and installs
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
printf '%s\n' 'ERROR: Unable to lock database: Resource temporarily unavailable' >"$tmp/update.out"
check "preflight stops when apk update fails without naming a feed" \
  "1 cannot read the package feeds of r2: ERROR: Unable to lock database: Resource temporarily unavailable" \
  "$(ppe "$given; preflight; echo \$? \$(cat \$WORK/check.err)")"
rm -f "$tmp/update.out"

# Case 8: start returns at once and holds none of the caller's descriptors, or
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

# Case 9: a kernel change. The running image's kmods are built for its own
# kernel and served by its own release's feed; a kmod added on top of it is
# checked against the feed of the new release, which carries the new kernel's
# build of it. The stub apk resolves a kmod only from a repository list that
# names the new release's feed and not the old one, and the new kernel's feed
# lacks kmod-gone.
root="$tmp/root"
mkdir -p "$root/etc/apk/repositories.d" "$root/etc/apk/keys" "$root/rom/etc/apk" "$tmp/bin6"
printf '%s\n' kernel kmod-ath11k-ahb >"$root/rom/etc/apk/world"
printf '%s\n' kernel kmod-ath11k-ahb kmod-gone kmod-wireguard-extra >"$root/etc/apk/world"
printf '%s\n' '# auto-generated' https://downloads.openwrt.org/snapshots/packages/aarch64_cortex-a53/base/packages.adb \
  https://site/r1/grp/packages.adb >"$root/etc/apk/repositories.d/distfeeds.list"
echo aarch64_cortex-a53 >"$root/etc/apk/arch"
cat >"$tmp/bin6/apk" <<STUB
#!/bin/sh
repos=
prev=
for a in "\$@"; do [ "\$prev" = --repositories-file ] && repos=\$a; prev=\$a; done
case " \$* " in *" --initdb "*|*" update "*) exit 0 ;; esac
grep -q '/r1/' "\$repos" && { echo 'ERROR: unable to select packages:'; echo '  kmod-wireguard-extra-6.18.66-r1:'; echo '    breaks: kernel=7.3.7~new-r1'; exit 1; }
grep -qx 'https://site/r2/grp/packages.adb' "\$repos" || exit 1
case " \$* " in *" kmod-gone "*) echo 'ERROR: unable to select packages:'; echo '  kmod-gone (no such package):'; echo '    required by: world[kmod-gone]'; exit 1 ;; esac
STUB
printf '#!/bin/sh\nexit 0\n' >"$tmp/bin6/logger"
chmod +x "$tmp/bin6/"*
# shellcheck disable=SC2016
given6='mkdir -p "$WORK"; LATEST=r2 TAG=r1 GROUP=grp NEWGROUP=grp SITE=https://site; printf "%s\n" kernel kmod-ath11k-ahb >"$WORK/manifest"'
PATH="$tmp/bin6:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null PPE_ROOT="$root" PPE_STATE="$tmp/state6" \
  PPE_WORK="$tmp/work6" sh -c ". '$script'; $given6; preflight" 2>/dev/null
check "a kernel change checks the kept kmods against the new release's feed" \
  "https://downloads.openwrt.org/snapshots/packages/aarch64_cortex-a53/base/packages.adb https://site/r2/grp/packages.adb " \
  "$(tr '\n' ' ' <"$tmp/work6/repositories")"
check "a kmod the new kernel's feed lacks is named as missing" "kmod-gone" "$(cat "$tmp/work6/missing")"

# Case 10: from a 6.18 image to a 7.3 one. The running image's own packages
# that the new image no longer has (a kmod only the old kernel builds, a
# library of an older ABI) were dropped by the new image and are not kept;
# what a custom image added (tagged @snapshot in its world), what was added
# with apk and what was removed still are.
root7="$tmp/root7"
mkdir -p "$root7/etc/apk" "$root7/rom/etc/apk"
printf '%s\n' kernel=6.18.66~old-r1 kmod-crypto-michael-mic libubus20261028 dnsmasq bash@snapshot \
  >"$root7/rom/etc/apk/world"
printf '%s\n' kernel=6.18.66~old-r1 kmod-crypto-michael-mic libubus20261028 bash tailscale '!dnsmasq' \
  >"$root7/etc/apk/world"
# shellcheck disable=SC2016
given7='mkdir -p "$WORK"; printf "%s\n" kernel libubus20261123 dnsmasq >"$WORK/manifest"'
check "a kernel change keeps only what was added or removed" "!dnsmasq bash tailscale" \
  "$(PPE_ROOT="$root7" ppe "$given7; extras" | tr '\n' ' ' | sed 's/ $//')"

# Case 11: an image reads the release list its /etc/ppe-release names (INDEX),
# so it updates within its flavour; an image without INDEX reads releases.json.
mkdir -p "$tmp/bin11"
cat >"$tmp/bin11/uclient-fetch" <<STUB
#!/bin/sh
while [ \$# -gt 1 ]; do [ "\$1" = -O ] && out=\$2; shift; done
echo "\$1" >>"$tmp/fetched11"
printf '{"latest":"r2","releases":[]}' >"\$out"
STUB
chmod +x "$tmp/bin11/uclient-fetch"
# shellcheck disable=SC2016
PATH="$tmp/bin11:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null PPE_WORK="$tmp/work11" \
  sh -c ". '$script'; TAG=r1 SITE=https://site INDEX=releases-flv.json; index; TAG=r1 SITE=https://site INDEX=; index" 2>/dev/null
check "the release list is the flavour's, or releases.json without INDEX" \
  "https://site/releases-flv.json https://site/releases.json " "$(tr '\n' ' ' <"$tmp/fetched11" 2>/dev/null)"

# Case 12: a flavour that goes on under another name. Its list names the new
# one's, and a release of the new name is newer by its time, whichever name
# sorts first.
mkdir -p "$tmp/bin12"
cat >"$tmp/bin12/uclient-fetch" <<'STUB'
#!/bin/sh
while [ $# -gt 1 ]; do [ "$1" = -O ] && out=$2; shift; done
case "$1" in
*/releases-old.json) echo '{"latest":"old-1","renamed":"releases-new.json"}' ;;
*) echo '{"latest":"new-2"}' ;;
esac >"$out"
STUB
cat >"$tmp/bin12/jsonfilter" <<'STUB'
#!/bin/sh
sed -n "s/.*\"${4#@.}\":\"\([^\"]*\)\".*/\1/p" "$2"
STUB
chmod +x "$tmp/bin12/"*
check "a renamed flavour goes on with the list of its new name" "new-2" \
  "$(PATH="$tmp/bin12:$PATH" PPE_UPDATE_LIB=1 PPE_RELEASE=/dev/null PPE_WORK="$tmp/work12" \
    sh -c ". '$script'; TAG=r1 SITE=https://site INDEX=releases-old.json; index; pick" 2>/dev/null)"
for t in 'ppe-wifi-offload-20261231T010000Z-9 ppe-switchdev-20270101T010000Z-10 newer' \
  'ppe-switchdev-20270101T010000Z-10 ppe-wifi-offload-20261231T010000Z-9 older' \
  'ppe-nss-20261231T010000Z-9 ppe-nss-20270101T010000Z-10 newer' \
  'ppe-nss-20261231T010000Z-9 ppe-nss-20261231T010000Z-9 older'; do
  read -r tag latest want <<<"$t"
  check "$latest is $want than $tag" "$want" \
    "$(ppe "TAG=$tag LATEST=$latest; if newer; then echo newer; else echo older; fi")"
done

exit "$fail"
