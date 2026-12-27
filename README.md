# OpenWrt images with PPE and NSS offload for IPQ807x and IPQ60xx routers

[![Build](https://img.shields.io/github/actions/workflow/status/JuliusBairaktaris/Qualcommax_NSS_Builder/build.yml?branch=main&style=flat-square&logo=github&label=Build)](https://github.com/JuliusBairaktaris/Qualcommax_NSS_Builder/actions/workflows/build.yml)
[![License](https://img.shields.io/github/license/JuliusBairaktaris/Qualcommax_NSS_Builder?style=flat-square&label=License)](LICENSE)
[![Downloads](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJuliusBairaktaris%2FQualcommax_NSS_Builder%2Fstats%2Fdownloads.json&style=flat-square)](https://github.com/JuliusBairaktaris/Qualcommax_NSS_Builder/releases)

This repository builds ready-to-flash OpenWrt sysupgrade images for 42 Qualcomm IPQ807x and 24 IPQ60xx Wi-Fi 6 devices, such as the Xiaomi AX3600, Redmi AX6, Linksys MX4300, Dynalink DL-WRX36 and GL.iNet GL-AX1800 (Flint). NAT, PPPoE, VLANs, bridging and SQM run in the switch hardware. The source is [openwrt-ppe-nss](https://github.com/JuliusBairaktaris/openwrt-ppe-nss), OpenWrt `main` on Linux 7.3.

**[Find your router and download: ppenss.github.io](https://ppenss.github.io/)**

## Which image do I need?

Every device has two images. Both forward wired traffic in the PPE, the packet engine in the SoC's switch. They differ in what forwards Wi-Fi.

| Flavour | Wi-Fi runs on | Choose it for |
|---|---|---|
| `ppe-nss` | the NSS cores, with Qualcomm's NSS firmware | the lowest CPU load, 802.11s mesh, PCIe radios, cellular modems, 464XLAT |
| `ppe-wifi-offload` | the CPU, with ath11k and airtime queue limits (AQL) | low Wi-Fi latency under load, CAKE on every flow, no NSS firmware |

The [feature table](https://github.com/JuliusBairaktaris/openwrt-ppe-nss#features) compares both with OpenWrt `main`. The [benchmarks](https://github.com/JuliusBairaktaris/openwrt-ppe-nss/wiki/Benchmarks) have throughput and router CPU.

## Install

1. Install stock OpenWrt from the [device page](https://openwrt.org/toh/start) of your router. There is no factory image here.
2. Download the sysupgrade image of your router from [ppenss.github.io](https://ppenss.github.io/) or the [releases](https://github.com/JuliusBairaktaris/Qualcommax_NSS_Builder/releases).
3. Flash it in LuCI under System → Backup / Flash Firmware.
4. Connect by cable and set up Wi-Fi under Network → Wireless. It is off and has no key after a fresh install.

If the router runs an `edma-nss` image, follow [Migrating from edma-nss](https://github.com/JuliusBairaktaris/openwrt-ppe-nss/wiki/Migrating-from-edma-nss).

## Update and add packages

- **Update:** System → Firmware update in LuCI, or `ppe-update update`. It installs the newest image of the same flavour and keeps settings and added packages. Automatic updates are off by default.
- **Kernel modules:** `apk update && apk add kmod-<name>`. Each release has its own feed with every kernel module and the target's own packages, such as `iptables-*` and `qosify`. Modules from the OpenWrt feeds do not load, because they are built for another kernel.
- **Custom image:** pick your router on [ppenss.github.io](https://ppenss.github.io/), add or leave out packages and request the build. It opens a GitHub issue, and the image is linked there after about 10 minutes.

## What the images contain

| Area | Contents |
|---|---|
| Offload | Hardware flow offloading on; IPv4/IPv6 routing, IPv4 NAT, PPPoE, 802.1Q VLAN, bridging and IGMP/MLD snooping in the PPE |
| Wi-Fi | `ppe-nss`: `kmod-nss-wifi-drv` with NSS firmware 12.5 and 11.4, on by default. `ppe-wifi-offload`: ath11k with AQL, airtime fairness and, on IPQ807x, TSO |
| SQM | `luci-app-sqm` with `hw_ppe.qos` and `ppe_cake.qos`. `ppe-wifi-offload` presets `ppe_cake.qos` on the WAN port, off until you set the rates |
| QoS | PPE QoS page in LuCI, `dcb`, `tc`, `ethtool-full`, `devlink` |
| Base | LuCI over HTTPS, OpenSSH instead of Dropbear, OpenSSL, `htop`, `iperf3`, `curl` |
| Kernel modules | WireGuard, TUN and USB storage built in |
| Diagnostics | `ppe-help` report; crash logs in `/root/pstore` on IPQ807x |
| Toolchain | GCC 15, Binutils 2.46, mold, LTO, PIE, SSP, FORTIFY_SOURCE=3, RELRO |

The first boot sets the WAN zone's input to DROP, turns on BCP38 on `wan`, redirects LuCI to HTTPS and serves NTP to the LAN. Later upgrades leave these settings as you have them.

IPTV that is routed from the WAN needs a daemon such as `igmpproxy`. Add it in the image picker, or see [Routed multicast](docs/CUSTOMIZE.md#routed-multicast).

## Supported routers

I develop and test on the Xiaomi AX3600. Reports from other boards are welcome in the [forum thread](https://forum.openwrt.org/t/qualcommax-nss-build/148529).

### IPQ807x (IPQ8070, IPQ8071, IPQ8072, IPQ8074, IPQ8174)

| Vendor | Devices |
|---|---|
| Aliyun | AP8220 |
| Arcadyan | AW1000 |
| ASUS | RT-AX89X B1, RT-AX89X B2 |
| Buffalo | WXR-5950AX12 |
| CMCC | RM2-6 |
| Compex | WPQ873 |
| Dynalink | DL-WRX36 |
| Edgecore | EAP102 |
| Edimax | CAX1800 |
| Linksys | HomeWRK, MX4200 v1, MX4200 v2, MX4300, MX5300, MX8500 |
| Netgear | RAX120v2, RBR750, RBR850, RBS750, RBS850, SXR80, SXS80, WAX218, WAX620, WAX630 |
| prpl Foundation | Haze |
| QNAP | 301w |
| Redmi | AX6 |
| Spectrum | SAX1V1K |
| TCL | LINKHUB HH500V |
| TP-Link | Deco X80-5G, EAP620 HD v1, EAP660 HD v1 |
| Xiaomi | AX3600, AX9000 |
| Yuncore | AX880 |
| Zbtlink | ZBT-Z800AX |
| ZTE | MF269 |
| Zyxel | NBG7815, NWA110AX, NWA210AX |

### IPQ60xx (IPQ6000, IPQ6010, IPQ6018)

| Vendor | Devices |
|---|---|
| 8devices | Mango-DVK |
| ALFA Network | AP120C-AX |
| Cambium Networks | XE3-4 |
| EnGenius | EWS357AP v3 |
| GL.iNet | GL-AX1800 (Flint), GL-AXT1800 (Slate AX) |
| JDCloud | RE-CS-02, RE-CS-07, RE-SS-01 |
| Link | NN6000 v1, NN6000 v2 |
| Linksys | MR7350, MR7500 |
| Netgear | RBR350, RBS350, WAX214, WAX610, WAX610Y |
| Qihoo | 360V6 |
| TP-Link | EAP610-Outdoor, EAP620 HD v2, EAP620 HD v3, EAP623-Outdoor HD v1, EAP625-Outdoor HD v1 |
| Yuncore | FAP650 |

## Build it yourself

**On GitHub:** fork this repository and run the Build workflow.

**Locally**, for the Xiaomi AX3600 and `ppe-nss`:

```sh
git clone -b ppe-nss https://github.com/JuliusBairaktaris/openwrt-ppe-nss.git openwrt
git clone https://github.com/JuliusBairaktaris/Qualcommax_NSS_Builder.git builder
cd openwrt
cp feeds.conf.default feeds.conf
echo "src-git nss https://github.com/JuliusBairaktaris/nss-packages.git;ppe-nss" >> feeds.conf
sed -i 's|^src-git luci .*|src-git luci https://github.com/JuliusBairaktaris/luci.git;luci-app-ppe-qos|' feeds.conf
./scripts/feeds update -a && ./scripts/feeds install -a
cat ../builder/devices/common/config ../builder/devices/common/config.ppe-nss \
    ../builder/devices/xiaomi_ax3600/config > .config
make defconfig && make -j"$(nproc)"
```

For `ppe-wifi-offload`, clone that branch, leave out the `nss` feed line and use `config.ppe-wifi-offload`. For another device, use its group under `devices/`.

`scripts/prepare-build.sh` does the same in CI and also copies the overlay files from `devices/*/files*` into the image. The source branches are rebased often, and `git pull` does not update them. Use `git fetch origin && git reset --hard origin/<branch>`, then run the two `feeds` commands and `make defconfig` again.

[docs/CUSTOMIZE.md](docs/CUSTOMIZE.md) covers the build options and overlays, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) the CI pipeline.

## Help and bug reports

Bugs in the firmware go to the [openwrt-ppe-nss issues](https://github.com/JuliusBairaktaris/openwrt-ppe-nss/issues), with the output of `ppe-help`; [Reporting Bugs](https://github.com/JuliusBairaktaris/openwrt-ppe-nss/wiki/Reporting-Bugs) says what to include. Bugs in the build go to the [issues here](https://github.com/JuliusBairaktaris/Qualcommax_NSS_Builder/issues). Pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgements

- [Christian Marangi (Ansuel)](https://github.com/Ansuel), [John Crispin (blogic)](https://github.com/blogic) and [Robert Marko (robimarko)](https://github.com/robimarko) for the EDMA and PPE drivers and the OpenWrt qualcommax target.
- [qosmio](https://github.com/qosmio) for NSS development, the [openwrt-ipq](https://github.com/qosmio/openwrt-ipq) tree and the NSS firmware packaging.
- [rodriguezst](https://github.com/rodriguezst) for the original [ipq807x-openwrt-builder](https://github.com/rodriguezst/ipq807x-openwrt-builder).
- The OpenWrt community in the [NSS build thread](https://forum.openwrt.org/t/qualcommax-nss-build/148529).

## Support

Donations go toward IPQ60xx and IPQ50xx test hardware: [GitHub Sponsors](https://github.com/sponsors/JuliusBairaktaris) or [PayPal](https://paypal.me/JuliusBairaktaris).

## License

[GPL-2.0](LICENSE), as OpenWrt.
