# Customizing the build

A build is set by three things:

- the inputs of each flavour's job in
  [`.github/workflows/build.yml`](../.github/workflows/build.yml);
- the shared config [`devices/common/config`](../devices/common/config),
  the flavour's `devices/common/config.<variant>` and one config per board
  group;
- the overlay files under `devices/`.

## Build parameters

Each flavour is one job in `build.yml` that calls `build-flavour.yml`:

```yaml
  ppe-nss:
    uses: ./.github/workflows/build-flavour.yml
    with:
      upstream_repo: JuliusBairaktaris/openwrt-ppe-nss   # OpenWrt source tree
      upstream_ref: ppe-nss                               # branch, tag or SHA
      nss_repo: JuliusBairaktaris/nss-packages            # nss-firmware feed; empty for none
      nss_ref: ppe-nss
      variant: ppe-nss                                    # selects config.<variant> and files.<variant>
      release_prefix: ppe-nss                             # tag = <prefix>-<timestamp>-<run id>
      devices: '["xiaomi_ax3600", "ipq807x", ...]'        # the devices/<group> directories
      feeds: |
        src-git nss https://github.com/JuliusBairaktaris/nss-packages.git;ppe-nss
        src-git luci https://github.com/JuliusBairaktaris/luci.git;luci-app-ppe-qos
```

The `ppe-wifi-offload` job builds the branch of that name with no nss feed.
`KEEP` (newest releases kept per prefix) and `PREFIXES` (every flavour's
prefix, for the site's release lists) are in the `env:` block of
`build-flavour.yml`; a new flavour adds its prefix there.

Each `FEEDS` line is added to `feeds.conf`. A line with the name of an
existing feed replaces it, which is how the luci fork with
`luci-app-qca-ppe-qos` stands in for the default luci feed. A new feed is not
bundled whole: only the packages selected in the config are built.

## Groups

The `build` job builds every group in the `devices` input:
`xiaomi_ax3600`, `ipq807x`, `ipq807x-6m-kernel`, `ipq60xx` and
`ipq60xx-6m-kernel`.

A group is one `devices/<group>/` directory. Boards of one subtarget share
a group whatever their RAM: neither branch has a compile-time memory
profile, and the boards with 512 MB or less get `zram-swap` through
`CONFIG_TARGET_DEVICE_PACKAGES_<...>="zram-swap"`. The `*-6m-kernel` groups
hold the boards whose kernel partition is under 6.5 MB, built with the
REGULAR stack protector and without Rust in the kernel, which their FIT
kernel needs to fit. The subtarget is set in each group's config, so IPQ807x
and IPQ60xx groups build side by side.

To add a board, add one line to the config of its group:

```
CONFIG_TARGET_DEVICE_qualcommax_<subtarget>_DEVICE_<board>=y
```

`CONFIG_TARGET_PER_DEVICE_ROOTFS=y` keeps each image to the packages of
its own board.

## The config

`scripts/prepare-build.sh` concatenates `devices/common/config`,
`devices/common/config.<variant>` if present and `devices/<group>/config`,
in that order; the last
file wins on a symbol set twice. Then it runs `make defconfig` and checks
that every symbol set to `y` is still set. Kconfig drops a symbol whose
dependencies are not met without a word, so a missing one fails the build.

To change the config, edit it in a real checkout and diff it back:

```sh
git clone --branch ppe-nss https://github.com/JuliusBairaktaris/openwrt-ppe-nss openwrt
cat devices/common/config devices/common/config.ppe-nss devices/xiaomi_ax3600/config > openwrt/.config
cd openwrt && make menuconfig
./scripts/diffconfig.sh > /tmp/delta.config
```

Then split the delta over `devices/common/config` and the group config.
Do not turn off a board's hardware in the shared config: `DEVICE_PACKAGES`
pulls in each board's ath10k firmware, USB and 10G PHY support, and the
boards that have that hardware need it.

## Routed multicast

Multicast inside a bridge is offloaded through switchdev with no extra
package. Routed multicast (IPTV from the WAN) needs a daemon that fills the
kernel multicast routing table, which the images do not bundle. Add
`CONFIG_PACKAGE_igmpproxy=y` (or `smcroute`) to `devices/common/config` and
ship your own `/etc/config/igmpproxy` as an overlay file. The kernel
multicast routing options are already set.

## Overlay files

Four layers are copied into the image, later ones winning:

1. `devices/common/files/`: every image
2. `devices/common/files.<variant>/`: every image of the variant
3. `devices/<group>/files/`: one group
4. `devices/<group>/files.<variant>/`: one group, one variant

Paths are kept.
`etc/uci-defaults/*` scripts run once on first boot and after each
sysupgrade; write them so that they do not overwrite a setting the user
changed. `etc/rc.local` runs on every boot.

## Schedule and triggers

```yaml
on:
  schedule:
    - cron: "0 1 * * *"
```

The daily run builds a flavour only when one of its source commits differs
from the one its latest release records. A push to `devices/`,
`scripts/prepare-build.sh` or the workflows, and a manual run,
always build. Remove the
`schedule:` block for manual builds only.

## Caches

Two GitHub Actions caches speed up builds:

- `dl-*` holds the verified source downloads, so a stalled mirror does not
  fail a build. Delete the `dl-` entries to start over.
- `ccache-<variant>-<toolchain hash>-*` holds the compiler cache. The key
  covers every toolchain input, so a toolchain change starts with an empty
  cache.
