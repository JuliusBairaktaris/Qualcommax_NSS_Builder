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
trap 'rm -rf "$tmp"' EXIT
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

# The stub apk: an update fails as apk does on a feed signed with a key the image
# does not trust while $tmp/untrusted exists, a package the feeds lack fails, pbr needs ip-tiny removed in the
# same transaction (it takes ip-full, which conflicts with it), and every
# successful add is recorded.
mkdir -p "$tmp/bin" "$tmp/state"
cat >"$tmp/bin/apk" <<STUB
#!/bin/sh
if [ "\$1" = update ]; then
  [ -e "$tmp/untrusted" ] || exit 0
  echo "WARNING: updating and opening https://example/packages.adb: UNTRUSTED signature"
  exit 1
fi
shift
case " \$* " in *" kmod-ath10k-ct-smallbuffers "*) exit 1 ;; esac
case " \$* " in *" pbr "*) case " \$* " in *" !ip-tiny "*) ;; *) exit 1 ;; esac ;; esac
echo "\$*" >>"$tmp/added"
STUB
printf '#!/bin/sh\nexit 0\n' >"$tmp/bin/lock"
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

# Case 4: feeds signed with another key are named as that, and stop an update
# unless it is forced. The router's world is not on this host, so the kept
# list and the release lookup are given.
# shellcheck disable=SC2016
given='mkdir -p "$WORK"; LATEST=r2 TAG=r1 IMAGE=img SIZE=0; extras() { echo usteer; }; lookup() { :; }'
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

# Case 5: start returns at once and holds none of the caller's descriptors, or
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

# Case 6: a kernel change. The running image's kmods are built for its own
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

# Case 7: from a 6.18 image to a 7.3 one. The running image's own packages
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

exit "$fail"
