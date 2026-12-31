/* The model, the stories and the words of the page. Both drawings and the text page are made from this file. */

export const PR = 'https://github.com/openwrt/openwrt/pull/28166';

/* Airtime fairness for the built-in radio. Every text of story 3 that names it depends on this one constant. */
const AIRTIME = false;

/* Words with an explanation. In a text they are written [[word]] or [[word|text shown]]. */
export const WORDS = {
	frame: ['Frame', 'One packet as it travels on a cable or through the air, with all its headers. A full one carries about 1,500 bytes.'],
	header: ['Header', 'The first bytes of a frame. They say who sent it, who gets it and what is inside.'],
	descriptor: ['Descriptor', 'A small note about a frame: where it lies in the memory and how long it is. The hardware and the cores pass the note on, the frame stays where it is.'],
	ring: ['Ring', 'A list of descriptors that starts again at the top when it is full. One side writes, the other side reads.'],
	dma: ['DMA', 'Direct memory access. Hardware reads and writes the memory by itself, without a core.'],
	core: ['Arm core', 'One of the four processors that run Linux. In story 1 they do all the work. Every other path tries to spare them.'],
	stack: ['Network stack', 'The part of Linux that handles packets: firewall, routing, NAT, bridge, queues.'],
	driver: ['Driver', 'The part of Linux that talks to one piece of hardware.'],
	port: ['Port', 'A place where frames enter and leave the switch. A socket has one. In the new driver a Wi-Fi interface has one too.'],
	nat: ['NAT', 'The router replaces the private address of a device by its own public one, and back again for the answers.'],
	pppoe: ['PPPoE', 'A login and an extra header that many internet providers use.'],
	vlan: ['VLAN', 'A number in the header that keeps several networks apart on one cable.'],
	bridge: ['Bridge', 'Joins sockets and Wi-Fi to one network, so that devices see each other.'],
	connection: ['Connection', 'All packets between two programs, for example one download.'],
	phy: ['PHY', 'The chip that turns the signals on a cable into bits.'],
	serdes: ['SerDes', 'A fast serial line between two chips or blocks.'],
	offload: ['Offload', 'Hardware does the work instead of the Arm cores.'],
	mac80211: ['mac80211', 'The part of Linux that all common Wi-Fi drivers share. It has the queues of the stations.'],
	ath11k: ['ath11k', 'The Linux driver for the built-in Wi-Fi of this chip and for some Wi-Fi 6 cards.'],
	station: ['Station', 'A device on the Wi-Fi: a phone, a laptop, a TV.'],
	airtime: ['Airtime fairness', 'Every station gets the same time on the air. A slow device cannot hold up the fast ones.'],
	aql: ['AQL', 'Airtime queue limits. A station gets only a few milliseconds of data into the radio. The rest waits where it can still be sorted.'],
	fqcodel: ['FQ-CoDel', 'Gives every connection its own queue and keeps the waiting time short.'],
	codel: ['CoDel', 'Watches how long packets wait. If they wait too long, it tells the sender to slow down.'],
	ecn: ['ECN', 'Two bits in the IP header. The value 11 means "there is congestion, slow down". The packet still arrives.'],
	dscp: ['DSCP', 'Six bits in the IP header that say what kind of traffic a packet is, for example a call.'],
	cake: ['cake', 'The shaper of Linux that SQM uses. It keeps the line short of full and shares it fairly.'],
	shaper: ['Shaper', 'Sends a little slower than the line, so that packets wait in the router, where they can be sorted, and not in the modem.'],
	sparse: ['Sparse flow', 'A connection that sends only now and then, such as a call, a game or a name lookup.'],
	skb: ['skb', 'The packet structure of the Linux network stack. Making one for every frame costs time.'],
	xdp: ['XDP frame', 'A very small packet structure of Linux. It sits in front of the data in the same memory.'],
	mesh: ['Mesh (802.11s)', 'Routers that talk to each other over Wi-Fi and pass frames on.'],
	firmware: ['Firmware', 'A program that runs inside a piece of hardware, not in Linux.'],
	ce: ['Copy engine', 'A small helper in the Wi-Fi block. It works through a list of orders of the kind "copy these bytes from here to there".'],
	interrupt: ['Interrupt', 'A signal of the hardware that wakes a core.'],
	register: ['Register', 'A small memory cell of the hardware at a fixed address. Writing to it changes what the hardware does.'],
	hostapd: ['hostapd', 'The program that checks the Wi-Fi password.'],
	preheader: ['Preheader', '32 bytes in front of a frame in the memory. The switch and the driver tell each other there which port a frame comes from.'],
	flowtable: ['Flowtable', 'A short cut in Linux for connections it already knows.'],
};

/*
 * Blocks. x, z: place, w, d, h: size, all in the units of the model. k: kind of shape.
 * f: place in the flat drawing where it differs. l: rank of its label, 1 is always shown.
 * t: what it is. c: how to see it on a router. s: what it does in a story.
 */
const PPE_DBG = '/sys/kernel/debug/qcom-ppe/';
export const BLOCKS = {
	pc: { n: 'PC', x: -43, z: -8.5, w: 5, d: 3.4, h: 3.6, k: 'pc', l: 2, t: 'A device with a cable in a LAN socket.', c: { '*': 'ip neigh' } },
	nas: { n: 'NAS', x: -43, z: -15, w: 3.4, d: 3.4, h: 3.6, k: 'box', l: 3, t: 'A second device with a cable.', c: { '*': 'ip neigh' } },
	inet: { n: 'Internet', x: -43, z: 4, w: 5, d: 5, h: 3, k: 'globe', l: 2, t: 'Everything behind the WAN socket: the modem, the provider, the servers.', c: { '*': 'ping -c 5 openwrt.org' } },
	phone: { n: 'Phone on the Wi-Fi', x: 41, z: 0.5, w: 2.6, d: 4.6, h: 0.5, k: 'phone', l: 2, t: 'A [[station]] of the Wi-Fi.', c: { '*': 'iw dev phy0-ap0 station dump' } },
	peer: { n: 'Mesh router', x: 41, z: -10, w: 5, d: 4, h: 1.4, k: 'peer', l: 3, t: 'Another router of the [[mesh]].', c: { '*': 'iw dev phy0-mesh0 station dump' } },

	lan1: { n: 'LAN 1', x: -30.5, z: -13, w: 4.4, d: 3.4, h: 3, k: 'jack', l: 3, t: 'A socket for a network cable.', c: { '*': 'ethtool lan1' } },
	lan2: { n: 'LAN 2', x: -30.5, z: -8.5, w: 4.4, d: 3.4, h: 3, k: 'jack', l: 3, t: 'A socket for a network cable.', c: { '*': 'ethtool lan2' } },
	lan3: { n: 'LAN 3', x: -30.5, z: -4, w: 4.4, d: 3.4, h: 3, k: 'jack', l: 3, t: 'A socket for a network cable.', c: { '*': 'ethtool lan3' } },
	wan: { n: 'WAN', x: -30.5, z: 4, w: 4.4, d: 3.4, h: 3, k: 'jack', l: 2, t: 'The socket for the modem.', c: { '*': 'ethtool wan' } },
	phyl: { n: 'PHY', x: -24, z: -8.5, w: 3.6, d: 6.4, h: 0.9, k: 'chip', l: 3, t: 'The [[phy]] of the LAN sockets, a chip of its own. On many boards one chip serves all sockets.', c: { '*': 'ethtool lan1' } },
	phyw: { n: 'PHY', x: -24, z: 4, w: 3.4, d: 3.4, h: 0.9, k: 'chip', l: 3, t: 'The [[phy]] of the WAN socket.', c: { '*': 'ethtool wan' } },

	pcsl: { n: 'SerDes', x: -17.7, z: -8.5, w: 1.7, d: 6.4, h: 1, k: 'die', l: 3, t: 'The [[serdes]] between a PHY and the switch. The driver is pcs-qcom-uniphy.', c: { '*': 'ethtool lan1' } },
	pcsw: { n: 'SerDes', x: -17.7, z: 4, w: 1.7, d: 3.4, h: 1, k: 'die', l: 3, t: 'The [[serdes]] between a PHY and the switch. The driver is pcs-qcom-uniphy.', c: { '*': 'ethtool wan' } },

	ppe: { n: 'Switch (PPE)', x: -8.6, z: -1, w: 15, d: 24.4, h: 0.25, k: 'tray', l: 1, t: 'The packet engine of the chip. It is a switch that can also route, do [[nat]], add [[pppoe]] and [[vlan]] headers, and shape.', c: { '*': 'ethtool -S wan', switchdev: 'cat ' + PPE_DBG + 'resources' } },
	mac: { n: 'Ports (MAC)', x: -14.7, z: -1.5, w: 1.6, d: 19, h: 1.2, k: 'die', l: 3, t: 'One [[port]] for every socket. The MAC checks each frame and counts it.', c: { '*': 'ethtool -S wan' } },
	parser: { n: 'Parser', x: -10.6, z: -10, w: 4, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Reads the [[header|headers]] of a frame: addresses, VLAN, PPPoE, IP, ports.', c: { '*': 'ethtool -S wan', switchdev: 'ethtool -S wan | grep rx_switch_drop' } },
	acl: { n: 'Rules (ACL)', x: -5.8, z: -10, w: 4, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Compares frames with patterns. A rule can drop a frame, mark it, or choose its queue. There are 512 entries.', c: { '*': 'tc -s filter show dev lan1 ingress', switchdev: 'tc -s qdisc show dev wan' } },
	fdb: { n: 'Bridge table', x: -10.6, z: -5.4, w: 4, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Knows which device is behind which port. This is the [[bridge]] in hardware.', c: { '*': 'bridge fdb show' } },
	flow: { n: 'Flow and route tables', x: -5.8, z: -5.4, w: 4, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Knows up to 4,096 directions of [[connection|connections]]: the new addresses for [[nat]] and the way out.', c: { '*': 'grep HW_OFFLOAD /proc/net/nf_conntrack', host: 'grep -c OFFLOAD /proc/net/nf_conntrack', switchdev: 'cat ' + PPE_DBG + 'flows' } },
	queues: { n: 'Queues', x: -8.2, z: 0.4, w: 8.8, d: 4.6, h: 0.5, k: 'queues', l: 3, t: 'Frames wait here before they leave. The switch has 300 queues.', c: { '*': 'ethtool -S wan', switchdev: 'ethtool -S wan | grep tx_queue_drop' } },
	sched: { n: 'Scheduler and shaper', x: -8.2, z: 6, w: 8.8, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Decides which queue sends next and how fast.', c: { '*': 'tc -s qdisc show dev wan' } },
	vp: { n: 'CPU and Wi-Fi ports', x: -2.3, z: -1.5, w: 1.4, d: 19, h: 1.2, k: 'die', l: 3, t: 'The other side of the switch. Port 0 leads to the Arm cores. From number 64 on there are port numbers without a socket.', c: { '*': 'cat /proc/interrupts', switchdev: 'cat ' + PPE_DBG + 'resources' }, s: { switchdev: 'Every Wi-Fi interface has a port number of its own here. For the switch it is a port like lan1 or wan.' } },

	edma: { n: 'DMA engine (EDMA)', x: 3.1, z: -1, w: 6.8, d: 24.4, h: 0.25, k: 'tray', l: 1, t: 'Moves frames between the switch and the memory. It works through [[ring|rings]] of [[descriptor|descriptors]].', c: { '*': 'cat /proc/interrupts', switchdev: 'devlink health' }, s: { nss: 'Linux keeps one ring of each kind. The NSS firmware has the others.', switchdev: 'Every port has its own transmit ring. Every core has its own receive ring.' } },
	rx: { n: 'Receive rings', x: 3.1, z: -9.3, w: 3.6, d: 3.6, h: 1, k: 'ring', r: 1.65, l: 3, t: 'Frames from the switch. The engine writes the frame into the memory and a [[descriptor]] into the ring.', c: { '*': 'cat /proc/interrupts', switchdev: 'ethtool -S wan | grep host_rx' } },
	tx: { n: 'Transmit rings', x: 3.1, z: -4.4, w: 3.6, d: 3.6, h: 1, k: 'ring', r: 1.65, l: 3, t: 'Frames to the switch. The engine reads the descriptor and then fetches the frame from the memory.', c: { '*': 'cat /proc/interrupts', switchdev: 'ethtool -S wan | grep tx_ring' } },
	fill: { n: 'Fill and completion rings', x: 3.1, z: 0.5, w: 3.6, d: 3.6, h: 1, k: 'ring', r: 1.65, l: 3, t: 'Fill rings hold empty buffers for frames that arrive. Completion rings say which frames are sent, so that their memory is free again.', c: { '*': 'cat /proc/interrupts', switchdev: 'ethtool -S wan | grep host_rx_no_buffer' } },
	loop: { n: 'Loop ring', x: 3.1, z: 6.2, w: 3.6, d: 3.6, h: 1, k: 'ring', r: 1.65, l: 3, only: ['switchdev'], t: 'A transmit ring that reads the entries of a receive ring. What the switch sends into it comes straight back. The download shaper of the new driver uses it.', c: { '*': 'cat ' + PPE_DBG + 'shaper' } },

	arm: { n: 'Four Arm cores', x: 12.4, z: -10, w: 8.8, d: 7.2, h: 0.25, k: 'cores', l: 1, t: 'The processors that run Linux, and with it the web page, the VPN and everything else on the router.', c: { '*': 'top' } },
	drv: { n: 'Drivers', x: 12.4, z: -10, y: 5.4, w: 8.6, d: 6.8, h: 0.3, k: 'plate', l: 2, f: { z: -17.7, d: 2.7 }, t: 'Software on the Arm cores. One [[driver]] talks to the switch and the DMA engine, another one to the Wi-Fi.', c: { '*': 'ethtool -i wan', switchdev: 'ethtool -S wan | grep wifi_rx' }, s: { host: 'qca_edma and qca_ppe for the switch, [[ath11k]] for the Wi-Fi.', nss: 'qca-nss-drv talks to the NSS firmware.', switchdev: 'qcom-ppe for the switch, [[ath11k]] or ath10k for the Wi-Fi. They pass descriptors to each other.' } },
	m80211: { n: 'mac80211', x: 12.4, z: -10, y: 8.6, w: 8.6, d: 6.8, h: 0.3, k: 'plate', l: 2, f: { z: -21.2, d: 2.7 }, t: 'Software on the Arm cores, shared by all common Wi-Fi drivers. Every [[station]] has queues here.', c: { '*': 'cat /sys/kernel/debug/ieee80211/phy0/netdev:phy0-ap0/stations/*/aqm' }, s: { switchdev: 'It still decides who sends next and how much waits, with ' + (AIRTIME ? '[[airtime]], ' : '') + '[[aql]] and [[fqcodel]].', tried: 'The experiment went past it.', ds: 'Frames of offloaded connections do not come here.', nss: 'Frames that the firmware forwards do not come here.' } },
	stack: { n: 'Network stack', x: 12.4, z: -10, y: 11.8, w: 8.6, d: 6.8, h: 0.3, k: 'plate', l: 2, f: { z: -24.7, d: 2.7 }, t: 'Software on the Arm cores: firewall, routing, NAT, bridge. The way through it is the longest.', c: { '*': 'cat /proc/net/nf_conntrack' } },

	nss: { n: 'NSS cores', x: 11, z: 12.4, w: 7.6, d: 4.2, h: 0.25, k: 'nss', l: 1, t: 'Two extra processors for packets. They run a closed [[firmware]] of the vendor.', c: { '*': 'dmesg | grep -i nss', nss: 'cat /sys/kernel/debug/qca-nss-drv/stats/cpu_load_ubi' }, s: { host: 'Not used.', switchdev: 'Not used. The new driver leaves them off.', tried: 'Not used.' } },

	wifi: { n: 'Built-in Wi-Fi', x: 14, z: 1, w: 13.6, d: 13.8, h: 0.25, k: 'tray', l: 1, t: 'The Wi-Fi block of the chip: a ring interface to Linux, the hardware that builds and checks frames, and the radios.', c: { '*': 'iw dev' } },
	tcl: { n: 'TCL rings', x: 9.4, z: -3.7, w: 2.8, d: 2.8, h: 1, k: 'ring', r: 1.25, l: 3, t: 'The entrance for frames to send. There are three rings for Linux.', c: { '*': 'cat /sys/kernel/debug/ath11k/*/soc_dp_stats' }, s: { nss: 'The NSS firmware writes these rings.' } },
	wbm: { n: 'WBM rings', x: 9.4, z: -0.2, w: 2.8, d: 2.8, h: 1, k: 'ring', r: 1.25, l: 3, t: 'Reports of the Wi-Fi hardware: this frame is sent, its memory is free.', c: { '*': 'cat /sys/kernel/debug/ath11k/*/soc_dp_stats' }, s: { nss: 'The NSS firmware reads these rings.' } },
	reo: { n: 'REO rings', x: 9.4, z: 3.3, w: 2.8, d: 2.8, h: 1, k: 'ring', r: 1.25, l: 3, t: 'Received frames, sorted into the right order. There are four rings for Linux.', c: { '*': 'cat /sys/kernel/debug/ath11k/*/soc_dp_stats' }, s: { nss: 'The NSS firmware reads these rings.' } },
	wtx: { n: 'Send hardware', x: 14.2, z: -3.2, w: 3.8, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Turns Ethernet frames into Wi-Fi frames, packs many of them together and encrypts them.', c: { '*': 'iw dev phy0-ap0 station dump' } },
	wrx: { n: 'Receive hardware', x: 14.2, z: 2.4, w: 3.8, d: 3.4, h: 1.2, k: 'die', l: 3, t: 'Decrypts received frames and puts them into the memory.', c: { '*': 'iw dev phy0-ap0 station dump' } },
	radio: { n: 'Radios', x: 18.6, z: -0.4, w: 2.4, d: 9, h: 1.2, k: 'die', l: 3, t: 'Turn bits into radio signals and back.', c: { '*': 'iw dev phy0-ap0 survey dump' } },
	ce: { n: 'Copy engines', x: 14, z: 6.3, w: 11.8, d: 1.3, h: 0.7, k: 'ces', l: 3, t: 'Twelve [[ce|copy engines]], CE0 to CE11. ath11k sends commands to the Wi-Fi firmware through them. It has no work for the last two.', c: { '*': 'grep ce /proc/interrupts' } },
	ant: { n: 'Antennas', x: 27.5, z: -0.4, w: 6, d: 8, h: 0.9, k: 'fem', l: 2, t: 'Amplifiers and antennas on the board.', c: { '*': 'iw dev phy0-ap0 info' } },

	pcie: { n: 'PCIe', x: 18.9, z: 12.4, w: 2.4, d: 4.2, h: 1.1, k: 'die', l: 3, t: 'The slot for an extra card. The card reads and writes the memory by itself.', c: { '*': 'ls /sys/bus/pci/devices' } },
	card: { n: 'Wi-Fi card', x: 28, z: 12.4, w: 7, d: 5.4, h: 0.8, k: 'card', l: 2, nm: { ds: 'Wi-Fi 7 chip' }, t: 'A second Wi-Fi on a card, on some boards.', c: { '*': 'iw dev' }, s: { switchdev: 'ath11k, ath10k and ath10k-ct cards use the same path as the built-in radios.', ds: 'A QCN9274. Its rings and those of the DMA engine are the same memory.' } },
	ddr: { n: 'Memory (DDR)', x: 2, z: -18.3, w: 11.4, d: 3.4, h: 1, k: 'ddr', l: 1, t: 'The memory chips. Frames and rings lie here. Most of the time a frame does not move: only its [[descriptor]] goes from hand to hand.', c: { '*': 'free' } },

	p2t: { n: 'PPE2TCL ring', x: 0.6, z: 13.2, w: 2.8, d: 2.8, h: 1, k: 'ring', r: 1.25, l: 3, only: ['ds'], t: 'A ring in the memory that both sides share. The DMA engine writes it as its receive ring. The Wi-Fi chip reads it as its transmit ring.' },
	r2p: { n: 'REO2PPE ring', x: 5.2, z: 13.2, w: 2.8, d: 2.8, h: 1, k: 'ring', r: 1.25, l: 3, only: ['ds'], t: 'The same for uploads. The Wi-Fi chip writes received frames, the DMA engine reads them as frames to send.' },
	lut: { n: 'Lookup tables', x: 10.2, z: -18.3, w: 3, d: 2.4, h: 0.7, k: 'ddr', l: 3, only: ['tried'], t: 'Small tables in the memory. A copy engine cannot calculate. But it can copy from a place that depends on a number, and so look the result up.' },
};

/*
 * Stories. A step has: h, a title; t, the text; p, what moves: [path, what, who]. In a path a block
 * with - or + behind it is touched on its left or right side. what: f frame, d descriptor, i message.
 * who: h hardware, a an Arm core, n NSS. on: more blocks to light up. q: how full the queues
 * are. m: the frames get a congestion mark on the way. g: distance between them. w: who touches the
 * frame, when it is not simply the busiest of the paths.
 */
const LAN_IN = 'pc lan2 phyl pcsl mac', WAN_IN = 'inet wan phyw pcsw mac', WAN_OUT = 'mac pcsw phyw wan inet';
export const STORIES = [
{
	id: 'host', n: 'Current OpenWrt main with DSA driver', s: 'Current OpenWrt main with DSA driver',
	t: 'This is OpenWrt main today, with hardware [[offload]] turned off. The [[core|Arm cores]] route every [[frame]]. It works for everything, but a fast download keeps the cores busy. With offload on, the switch forwards wired connections. Wi-Fi still goes this way.',
	hide: ['peer', 'card'], dim: ['nss', 'ce', 'pcie'],
	tracks: [
	{ id: 'lan-wan', n: 'LAN to WAN', steps: [
		{ h: 'A frame arrives', t: 'A PC sends a [[frame]]. The [[phy]] turns the signals on the cable into bits. The switch gets the frame at a [[port]].', p: [[LAN_IN, 'f', 'h']] },
		{ h: 'The switch passes it on', t: 'With offload off the switch does not route. It sends the frame to the [[dma]] engine. The engine writes the frame into the memory and a [[descriptor]] into a receive [[ring]].', p: [['mac parser vp rx', 'f', 'h'], ['rx ddr', 'f', 'h'], ['rx arm-', 'd', 'h']] },
		{ h: 'A core takes it', t: 'An [[interrupt]] wakes an Arm core. The [[driver]] makes a packet of it and gives it to the [[stack]]. The stack checks the firewall, changes the address for [[nat]] and picks the way out.', p: [['arm- drv- stack-', 'f', 'a'], ['stack+ drv+ arm+', 'f', 'a']], on: ['ddr'] },
		{ h: 'Back to the switch', t: 'The core writes a descriptor into a transmit ring. The DMA engine fetches the frame from the memory and gives it to the switch.', p: [['arm+ tx', 'd', 'a'], ['ddr tx vp', 'f', 'h']] },
		{ h: 'Out to the internet', t: 'The switch sends the frame out of the WAN socket. This happens for every single frame, many thousand times a second.', p: [['vp queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
	] },
	{ id: 'lan-lan', n: 'LAN to LAN', steps: [
		{ h: 'A frame arrives', t: 'A PC copies a file to a NAS. Both have a cable in a LAN socket.', p: [[LAN_IN, 'f', 'h']] },
		{ h: 'The switch knows the way', t: 'Both sockets are in one [[bridge]]. The driver has told the switch about it. The switch looks up the address of the NAS in its bridge table.', p: [['mac parser fdb queues', 'f', 'h']], q: 'low' },
		{ h: 'Out of the other socket', t: 'The frame leaves by the socket of the NAS. This is the one path where no core is needed, even with offload off.', p: [['queues sched mac pcsl phyl lan1 nas', 'f', 'h']], q: 'low' },
	] },
	{ id: 'wifi-down', n: 'Wi-Fi download', steps: [
		{ h: 'From the internet', t: 'A phone downloads. The frame comes in at the WAN socket. The switch passes it to the DMA engine, which writes it into the memory.', p: [[WAN_IN + ' parser vp rx', 'f', 'h'], ['rx ddr', 'f', 'h'], ['rx arm-', 'd', 'h']] },
		{ h: 'Through the network stack', t: 'A core takes the frame. The [[stack]] undoes the [[nat]], looks for the way and finds the Wi-Fi interface.', p: [['arm- drv- stack-', 'f', 'a']], on: ['ddr'] },
		{ h: 'The queue of the phone', t: '[[mac80211]] puts the frame on the queue of the phone. [[fqcodel]] sorts what waits there by connection. But nothing keeps the queue inside the radio short: [[ath11k]] sets no limit on the time that frames wait there.', p: [['stack+ m80211+', 'f', 'a']], on: ['m80211'] },
		{ h: 'To the radio', t: '[[ath11k]] writes a descriptor into a TCL ring. The Wi-Fi hardware fetches the frame from the memory, encrypts it and sends it.', p: [['m80211+ drv+ arm+ tcl', 'd', 'a'], ['ddr wtx radio ant phone', 'f', 'h'], ['tcl wtx', 'd', 'h']] },
		{ h: 'Done', t: 'The Wi-Fi hardware reports that the frame was sent. The core frees the memory. OpenWrt reaches 910 Mbit/s this way, with 25.2 % load on all four cores together.', p: [['wtx wbm', 'd', 'h'], ['wbm arm+ drv+', 'd', 'a']] },
	] },
	{ id: 'wifi-up', n: 'Wi-Fi upload', steps: [
		{ h: 'From the air', t: 'The phone sends. The Wi-Fi hardware receives the frame, decrypts it and writes it into the memory.', p: [['phone ant radio wrx', 'f', 'h'], ['wrx ddr', 'f', 'h']] },
		{ h: 'Sorted', t: 'Frames can arrive in the wrong order over the air. The hardware sorts them and puts a [[descriptor]] into a REO ring.', p: [['wrx reo', 'd', 'h'], ['reo arm-', 'd', 'h']] },
		{ h: 'Through the network stack', t: 'A core takes the frame. ath11k and [[mac80211]] turn it into a packet, and the [[stack]] routes it.', p: [['arm- drv- m80211- stack-', 'f', 'a'], ['stack+ drv+ arm+', 'f', 'a']], on: ['ddr'] },
		{ h: 'Into the switch', t: 'The core writes a descriptor into a transmit ring. The DMA engine fetches the frame and gives it to the switch.', p: [['arm+ tx', 'd', 'a'], ['ddr tx vp', 'f', 'h']] },
		{ h: 'Out to the internet', t: 'The switch sends it out of the WAN socket. OpenWrt reaches 932 Mbit/s this way, with 23.5 % load.', p: [['vp queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
	] },
	] },
{
	id: 'nss', n: 'NSS cores', s: 'NSS cores',
	t: 'The NSS cores are two more processors in the chip, made for packets. The software of the vendor and the OpenWrt builds with NSS run a closed [[firmware]] on them. Linux gives most of the rings to this firmware.',
	hide: ['peer', 'card'], dim: ['ce', 'pcie'],
	tracks: [
	{ id: 'first', n: 'First packets', steps: [
		{ h: 'A new connection', t: 'The first packet of a [[connection]] comes in. The receive rings belong to NSS now, so NSS gets it.', p: [[LAN_IN + ' parser vp rx', 'f', 'h'], ['rx nss-', 'd', 'n']] },
		{ h: 'Not known yet', t: 'The [[firmware]] does not know this connection. It passes the packet to Linux.', p: [['nss- arm-', 'd', 'n'], ['arm- drv- stack-', 'f', 'a']] },
		{ h: 'Linux decides', t: 'The [[stack]] checks the firewall and routes the packet as usual. It goes back to the firmware, which sends it.', p: [['stack+ drv+ arm+', 'f', 'a'], ['arm+ nss+', 'd', 'a'], ['nss+ tx vp queues sched ' + WAN_OUT, 'f', 'n']] },
		{ h: 'The firmware is told', t: 'A module of the vendor, the connection manager, sees the new connection. It sends the firmware a message with the addresses and the way out.', p: [['stack+ drv+ arm+ nss+', 'i', 'a']], w: 'An Arm core sends a message. No frame is touched.' },
	] },
	{ id: 'lan-wan', n: 'LAN to WAN', steps: [
		{ h: 'A frame arrives', t: 'The next [[frame]] of the same connection comes in. The DMA engine writes it into the memory.', p: [[LAN_IN + ' parser vp rx', 'f', 'h'], ['rx ddr', 'f', 'h']] },
		{ h: 'NSS routes it', t: 'The firmware finds the connection in its list. It changes the headers for [[nat]] and adds [[pppoe]] or [[vlan]]. The Arm cores do not see the frame.', p: [['rx nss-', 'd', 'n'], ['nss+ tx', 'd', 'n']], on: ['ddr'] },
		{ h: 'Out to the internet', t: 'The DMA engine fetches the frame, and the switch sends it.', p: [['ddr tx vp', 'f', 'h'], ['vp queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
		{ h: 'Or the switch alone', t: 'The firmware can also write a wired connection into the tables of the switch. Then the switch forwards its frames, and no core of any kind is needed.', p: [[LAN_IN + ' parser flow queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
	] },
	{ id: 'wifi-down', n: 'Wi-Fi download', steps: [
		{ h: 'From the internet', t: 'The frame comes in at the WAN socket. NSS gets the [[descriptor]].', p: [[WAN_IN + ' parser vp rx', 'f', 'h'], ['rx ddr', 'f', 'h'], ['rx nss-', 'd', 'n']] },
		{ h: 'The Wi-Fi rings are theirs too', t: 'Linux has given the firmware the [[ring|rings]] of the Wi-Fi as well. NSS routes the frame and writes a descriptor into a TCL ring.', p: [['nss- tcl', 'd', 'n']], on: ['ddr'] },
		{ h: 'To the phone', t: 'The Wi-Fi hardware fetches the frame, encrypts it and sends it. The Arm cores stay free. But the frame does not pass the queues of [[mac80211]], and the program that decides is not open.', p: [['ddr wtx radio ant phone', 'f', 'h'], ['tcl wtx', 'd', 'h'], ['wtx wbm', 'd', 'h'], ['wbm nss+', 'd', 'n']] },
	] },
	{ id: 'wifi-up', n: 'Wi-Fi upload', steps: [
		{ h: 'From the air', t: 'The Wi-Fi hardware receives and decrypts the frame, and writes it into the memory.', p: [['phone ant radio wrx', 'f', 'h'], ['wrx ddr', 'f', 'h'], ['wrx reo', 'd', 'h']] },
		{ h: 'NSS routes it', t: 'NSS reads the REO ring. It finds the connection, changes the headers and writes a descriptor into a transmit ring.', p: [['reo nss-', 'd', 'n'], ['nss- tx', 'd', 'n']], on: ['ddr'] },
		{ h: 'Out to the internet', t: 'The DMA engine fetches the frame, and the switch sends it.', p: [['ddr tx vp queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
	] },
	] },
{
	id: 'switchdev', n: 'New driver with ppe-switchdev', s: 'New driver with ppe-switchdev',
	t: 'The [[driver]] of the pull request is called qcom-ppe, the project is called ppe-switchdev. The switch forwards everything it can, also for the Wi-Fi. NSS stays off. An Arm core only passes a [[descriptor]] on between the switch and the radio.',
	hide: ['peer'], dim: ['nss', 'ce'],
	tracks: [
	{ id: 'wired', n: 'LAN and WAN', steps: [
		{ h: 'A frame arrives', t: 'A PC sends a [[frame]]. The switch reads its [[header|headers]].', p: [[LAN_IN + ' parser', 'f', 'h']] },
		{ h: 'The switch knows the connection', t: 'The flow table has an entry for this [[connection]]. It holds the new address for [[nat]], the way out, the [[vlan]] and the [[pppoe]] session. The switch changes the headers itself.', p: [['parser flow queues', 'f', 'h']], q: 'low' },
		{ h: 'Out to the internet', t: 'The frame leaves by the WAN socket. No core has seen it.', p: [['queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
		{ h: 'LAN to LAN', t: 'Between two LAN sockets the bridge table is enough. The frame goes straight from one to the other.', p: [[LAN_IN + ' parser fdb queues sched mac pcsl phyl lan1 nas', 'f', 'h']], q: 'low' },
	] },
	{ id: 'wifi-down', n: 'Wi-Fi download', steps: [
		{ h: 'The switch routes', t: 'A phone downloads. The frame comes in at the WAN socket. The switch finds the connection and changes the headers, as for a wired device.', p: [[WAN_IN + ' parser flow', 'f', 'h']] },
		{ h: 'The Wi-Fi is a port', t: 'Every Wi-Fi interface has a [[port]] number in the switch. The frame goes there, through a queue for the Arm cores.', p: [['flow queues vp', 'f', 'h']], q: 'low' },
		{ h: 'Into the memory', t: 'The DMA engine writes the frame into the memory. It puts 32 bytes in front of it, the [[preheader]], and a descriptor into a receive ring. Every core has its own ring.', p: [['vp rx ddr', 'f', 'h'], ['rx arm-', 'd', 'h']] },
		{ h: 'A core passes the note on', t: 'The core reads the headers and makes a small [[xdp]] of it. It builds no [[skb]] and asks no routing table. The frame stays where it is.', p: [['arm- drv- m80211-', 'd', 'a']], on: ['ddr'], w: 'An Arm core reads the headers and passes a descriptor on.' },
		{ h: 'The queue of the phone', t: '[[mac80211]] puts it on the queue of the phone. The pull request turns on [[aql]] for the built-in radio: only a little data goes into the radio. The rest waits here, and [[fqcodel]] sorts it by connection.' + (AIRTIME ? ' [[airtime]] decides which [[station]] sends next.' : ''), p: [['m80211- m80211+', 'd', 'a']], on: ['m80211'], w: 'An Arm core sorts descriptors.' },
		{ h: 'To the radio', t: '[[ath11k]] writes a descriptor into a TCL ring. The Wi-Fi hardware fetches the frame from the memory, encrypts it and sends it.', p: [['m80211+ drv+ arm+ tcl', 'd', 'a'], ['tcl wtx', 'd', 'h'], ['ddr wtx radio ant phone', 'f', 'h']], w: 'An Arm core writes the descriptor. The frame is not touched.' },
		{ h: 'Done', t: 'The Wi-Fi hardware reports the sent frames. Their memory goes back to the DMA engine for new ones. This path reaches 928 Mbit/s with 7.8 % load. OpenWrt today needs 25.2 % for 910.', p: [['wtx wbm', 'd', 'h'], ['wbm arm+ fill', 'd', 'a']], w: 'An Arm core gives back memory, for many frames at once.' },
	] },
	{ id: 'wifi-up', n: 'Wi-Fi upload', steps: [
		{ h: 'From the air', t: 'The phone sends. The Wi-Fi hardware receives the frame, decrypts it and writes it into the memory.', p: [['phone ant radio wrx ddr', 'f', 'h'], ['wrx reo', 'd', 'h']] },
		{ h: 'Does the switch know the way?', t: 'A core reads the headers. ath11k asks the driver of the switch: is this sender known here, and does the switch know where the frame goes? The answer is kept for a second, so most frames need no search.', p: [['reo arm-', 'd', 'h'], ['arm- drv-', 'd', 'a']], on: ['ddr'], w: 'An Arm core reads the headers.' },
		{ h: 'Into the switch', t: 'The core writes a [[preheader]] that names the port of the Wi-Fi interface. Then it writes a descriptor into a transmit ring. The DMA engine fetches the frame.', p: [['drv+ arm+ tx', 'd', 'a'], ['ddr tx vp', 'f', 'h']], w: 'An Arm core copies the first bytes and writes a descriptor.' },
		{ h: 'Like from any other port', t: 'For the switch the frame has just arrived at the port of the Wi-Fi interface. It does the [[nat]], the [[pppoe]] and the [[vlan]], and sends the frame out of the WAN socket.', p: [['vp parser flow queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
		{ h: 'Or to the LAN', t: 'A frame for a wired device takes the bridge table. A frame for another Wi-Fi interface comes back by the download path. Uploads reach 940 Mbit/s with 5.9 % load. OpenWrt today needs 23.5 % for 932.', p: [['vp parser fdb queues sched mac pcsl phyl lan2 pc', 'f', 'h']], q: 'low' },
	] },
	{ id: 'mesh', n: 'Mesh', show: ['peer'], steps: [
		{ h: 'Into the mesh', t: 'A [[mesh]] interface is a port of the switch too. The switch routes the frame, and the DMA engine puts it into the memory.', p: [[WAN_IN + ' parser flow queues vp rx', 'f', 'h'], ['rx ddr', 'f', 'h'], ['rx arm-', 'd', 'h']], q: 'low' },
		{ h: 'mac80211 knows the path', t: 'Only [[mac80211]] knows which mesh router is next. It builds the mesh header. For this the frame becomes a full packet ([[skb]]).', p: [['arm- drv- m80211-', 'd', 'a'], ['m80211+ drv+ arm+ tcl', 'd', 'a'], ['ddr wtx radio ant peer', 'f', 'h']], w: 'An Arm core builds the mesh header.' },
		{ h: 'Out of the mesh', t: 'Another mesh router sends a frame that leaves the mesh here. mac80211 tells which frames these are. ath11k puts a normal Ethernet header in the place of the mesh header.', p: [['peer ant radio wrx ddr', 'f', 'h'], ['wrx reo', 'd', 'h'], ['reo arm- drv- m80211-', 'd', 'a']], w: 'An Arm core changes the header.' },
		{ h: 'Then into the switch', t: 'From here on it is like any Wi-Fi upload. A mesh router with a QCA9887 card sends 204 to 207 Mbit/s to a wired computer this way.', p: [['m80211+ drv+ arm+ tx', 'd', 'a'], ['ddr tx vp', 'f', 'h'], ['vp parser fdb queues sched mac pcsl phyl lan2 pc', 'f', 'h']], q: 'low', w: 'An Arm core writes a descriptor.' },
		{ h: 'What only travels on', t: 'Some frames just pass through this router to the next mesh router. They stay with mac80211 and do not enter the switch.', p: [['peer ant radio wrx reo arm- drv- m80211-', 'f', 'a'], ['m80211+ drv+ arm+ tcl wtx radio ant peer', 'f', 'a']] },
	] },
	{ id: 'shape-up', n: 'Shaping: upload', steps: [
		{ h: 'cake asks the switch', t: 'You set up [[cake]] as usual, for example with SQM. cake offers its settings to the driver. The driver writes them into the switch. If the switch cannot do something, cake runs in software as before.', p: [['arm- drv- drv+ sched', 'i', 'a']], w: 'An Arm core writes settings, once.', cmd: 'tc qdisc add dev wan root cake bandwidth 100mbit' },
		{ h: 'Waiting in the right place', t: 'The [[shaper]] sends a little slower than the line. So frames wait in the queues of the switch, where they can be sorted, and not in the modem.', p: [[LAN_IN + ' parser flow queues', 'f', 'h', 1.7], ['queues sched ' + WAN_OUT, 'f', 'h', 3.8]], q: 'full' },
		{ h: 'Fair for every device', t: 'A device that sends a lot gets its own set of queues. Seven devices can have one at the same time, the others share one. A PC with twenty uploads gets no more than a phone with one. A [[sparse]], such as a call, goes first.', p: [[LAN_IN + ' parser flow queues', 'f', 'h', 1.7], ['queues sched ' + WAN_OUT, 'f', 'h', 3.8]], on: ['queues'], q: 'fair' },
		{ h: 'The classes of cake', t: 'cake can sort by the [[dscp]] of a packet: bulk, best effort, video and voice. In the switch every class of a device has its own queues.', p: [['mac parser flow queues sched mac', 'f', 'h', 2.4]], on: ['queues'], q: 'class', card: 'dscp' },
		{ h: 'CoDel looks at the queues', t: 'A timer on an Arm core reads how full the queues are, up to 4,000 times a second. It does not look at frames. From this [[codel]] knows how long the frames of each device wait.', p: [['queues drv- arm-', 'i', 'a']], on: ['queues'], q: 'full', w: 'An Arm core reads counters. No frame is touched.' },
		{ h: 'A mark is set', t: 'The frames of one device wait too long. The driver turns on a rule for a moment. The switch sets the [[ecn]] bits of some of its frames to 11. The [[dscp]] stays as it is.', p: [['mac parser acl flow queues sched ' + WAN_OUT, 'f', 'h', 2.4]], m: 'acl', q: 'full', card: 'ecn' },
		{ h: 'The sender slows down', t: 'The receiver tells the sender about the mark. The sender slows down, and nothing was lost. If a connection cannot use ECN, the switch drops one frame instead.', p: [['inet wan phyw pcsw mac pcsl phyl lan2 pc', 'i', 'h', 6], [LAN_IN + ' parser flow queues sched ' + WAN_OUT, 'f', 'h', 5]], q: 'low' },
	] },
	{ id: 'shape-down', n: 'Shaping: download', steps: [
		{ h: 'The problem', t: 'A port can only slow down what it sends, not what it receives. A download has already come through the slow line when it arrives.', p: [[WAN_IN, 'f', 'h']] },
		{ h: 'First pass: route and wait', t: 'The switch routes the frame. Then the frame waits in queues at the CPU port, sorted by device. The shaper lets it go at the rate you have set.', p: [['mac parser flow queues', 'f', 'h', 1.8], ['queues sched vp', 'f', 'h', 3.8]], q: 'fair' },
		{ h: 'Once around in the DMA engine', t: 'The frame goes into the loop ring. There a transmit ring reads the entries of the receive ring. So the DMA engine sends the frame straight back into the switch. Nothing is copied and no core is asked.', p: [['vp loop', 'f', 'h', 3.8], ['loop ddr loop', 'f', 'h', 3.8], ['loop vp', 'f', 'h', 3.8]] },
		{ h: 'Second pass: deliver', t: 'The frame enters the switch a second time. Now the switch only looks up the port of the device: a LAN socket or a Wi-Fi interface.', p: [['vp parser fdb queues sched mac pcsl phyl lan2 pc', 'f', 'h', 3.8]], q: 'low' },
		{ h: 'Marks at the end', t: 'If the frames of a device wait too long, the switch marks them in the second pass. The sender gets the news at once, because the mark is set behind the queue. The [[dscp]] stays.', p: [['vp parser acl fdb queues sched mac pcsl phyl lan2 pc', 'f', 'h', 3.8]], m: 'acl', card: 'ecn' },
		{ h: 'What a core does', t: 'A timer moves three ring positions, for all frames since the last time at once. At 250/100 Mbit/s over PPPoE, eight downloads need 2.2 % load. The same cake in software needs 16.8 %. A ping takes 10.5 ms in both cases.', p: [['arm- loop', 'i', 'a', 6]], q: 'low', w: 'An Arm core moves ring positions. No frame is touched.' },
	] },
	{ id: 'stack', n: 'What Linux still does', steps: [
		{ h: 'First packets', t: 'The switch does not know a new [[connection]]. It sends the first packets to an Arm core. The [[stack]] checks the firewall and routes them.', p: [[LAN_IN + ' parser flow vp rx', 'f', 'h'], ['rx arm- drv- stack-', 'f', 'a'], ['stack+ drv+ arm+ tx', 'f', 'a'], ['tx vp queues sched ' + WAN_OUT, 'f', 'h']] },
		{ h: 'The switch learns it', t: 'The [[flowtable]] of Linux offers the connection to the driver. The driver writes it into the tables of the switch. From now on the switch does the work.', p: [['stack+ drv+ flow', 'i', 'a']], w: 'An Arm core writes one entry. No frame is touched.' },
		{ h: 'A device logs in', t: 'The login of a station goes to [[hostapd]], which checks the password. Before the login is done, no frame of the station goes into the switch.', p: [['phone ant radio wrx reo', 'f', 'h'], ['reo arm- drv- m80211- stack-', 'f', 'a']] },
		{ h: 'And the rest', t: 'Frames for everybody (multicast and broadcast), fragments and unknown addresses take the usual way through the stack. If the switch refuses a frame, it comes back as if the Wi-Fi interface had just received it.', p: [['vp rx', 'f', 'h'], ['rx arm- drv- stack-', 'f', 'a']] },
	] },
	] },
{
	id: 'ds', n: 'Newer chip: IPQ95xx', s: 'IPQ95xx',
	t: 'On the newer IPQ95xx, together with a Wi-Fi 7 chip, the switch and the Wi-Fi chip can use the same rings. The vendor calls this PPE-DS, for direct switching. IPQ807x does not have these rings.',
	hide: ['peer', 'phone', 'nss', 'wifi', 'tcl', 'wbm', 'reo', 'wtx', 'wrx', 'radio', 'ce', 'ant'], dim: [],
	tracks: [
	{ id: 'wifi-down', n: 'Wi-Fi download', steps: [
		{ h: 'The switch routes', t: 'The frame comes in at the WAN socket. The switch finds the connection and changes the headers. So far it is the same as in story 3.', p: [[WAN_IN + ' parser flow queues vp', 'f', 'h']], q: 'low' },
		{ h: 'One ring for two', t: 'The DMA engine writes the frame into the memory and a [[descriptor]] into the PPE2TCL ring. Its descriptors have 32 bytes here, and the Wi-Fi chip can read them as they are.', p: [['vp edma ddr', 'f', 'h'], ['edma p2t', 'd', 'h']] },
		{ h: 'The Wi-Fi chip takes it', t: 'The Wi-Fi chip reads the same ring as its own list of frames to send. It fetches the frame from the memory over [[pcie|PCIe]] and sends it.', p: [['p2t pcie', 'd', 'h'], ['ddr pcie card', 'f', 'h']] },
		{ h: 'What a core still does', t: 'A timer on an Arm core tells each side how far the other one is. A core also gives new empty buffers, for many frames at once. It does not look at the frames.', p: [['arm- p2t', 'i', 'a', 6], ['arm+ pcie', 'i', 'a', 6]], w: 'An Arm core moves ring positions. No frame is touched.' },
		{ h: 'The difference to story 3', t: 'Here no core passes the descriptors on. But the frame also does not pass [[mac80211]]. In story 3 a core works a little for each frame, and mac80211 still decides who sends next.', p: [['vp edma p2t pcie card', 'f', 'h']], on: ['m80211'] },
	] },
	{ id: 'wifi-up', n: 'Wi-Fi upload', steps: [
		{ h: 'From the air', t: 'The Wi-Fi chip receives a frame, decrypts it and writes it into the memory. It puts a [[descriptor]] into the REO2PPE ring.', p: [['card pcie ddr', 'f', 'h'], ['pcie r2p', 'd', 'h']] },
		{ h: 'The DMA engine reads the same ring', t: 'For the DMA engine this ring is a list of frames to send. It fetches the frame and gives it to the switch.', p: [['r2p edma', 'd', 'h'], ['ddr edma vp', 'f', 'h']] },
		{ h: 'Out to the internet', t: 'The switch routes the frame and sends it out of the WAN socket.', p: [['vp parser flow queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
	] },
	] },
{
	id: 'tried', n: 'Tried and not used', s: 'Tried, not used',
	t: 'Can IPQ807x do without any core per frame, like the newer chip? I built an experiment with parts of the Wi-Fi block that [[ath11k]] has no work for: the last two [[ce|copy engines]]. It worked. The new driver does not use it, and the last step says why.',
	hide: ['peer', 'card'], dim: ['nss', 'pcie'],
	tracks: [
	{ id: 'down', n: 'Download', steps: [
		{ h: 'Two languages', t: 'The DMA engine writes a [[descriptor]] of 8 bytes. A TCL ring wants an entry of 32 bytes. Both say where the frame is and how long it is, but in a different form. Somebody has to translate.', p: [[WAN_IN + ' parser flow queues vp rx', 'f', 'h'], ['rx ddr', 'f', 'h']], on: ['rx', 'tcl'], q: 'low' },
		{ h: 'Same number, same frame', t: 'The trick: entry 5 of every ring always belongs to buffer 5. So the entries of the TCL ring can be written once, before the first frame. Only the length changes.', p: [['arm- tcl', 'i', 'a', 6], ['arm- rx', 'i', 'a', 6]], on: ['ddr', 'tcl', 'rx'], w: 'An Arm core prepares the rings, once.' },
		{ h: 'First copy: CE11', t: 'CE11 copies the two bytes with the length from the descriptor into the TCL entry. ath11k lists this [[ce|copy engine]] as not used.', p: [['rx ce11', 'd', 'h'], ['ce11 tcl', 'd', 'h']], on: ['ddr'] },
		{ h: 'Second copy: CE10', t: 'These bytes also hold bits that the Wi-Fi would misread. CE10 looks up the clean value in a small table and copies it over. ath11k gives CE10 a ring, but nothing uses it.', p: [['lut ce10', 'd', 'h'], ['ce10 tcl', 'd', 'h']] },
		{ h: 'To the radio', t: 'The Wi-Fi hardware finds a complete entry. It fetches the frame and sends it. No core has seen the frame. A core still moved the ring positions and kept the queues short, for many frames at once.', p: [['tcl wtx', 'd', 'h'], ['ddr wtx radio ant phone', 'f', 'h']] },
		{ h: 'Why it is not used', t: 'It is a private path from ring to ring, past [[mac80211]]. Linux would not take that. And it saves little: the experiment had 4.2 % load at 948 Mbit/s in one run, the new driver has 7.8 % at 928.', p: [['rx ce11 tcl', 'd', 'h']], on: ['m80211'], card: 'load-down' },
	] },
	{ id: 'up', n: 'Upload', steps: [
		{ h: 'From the air', t: 'The Wi-Fi hardware writes received frames into the memory. Their descriptors go to the fourth REO ring, which the experiment took for itself.', p: [['phone ant radio wrx ddr', 'f', 'h'], ['wrx reo', 'd', 'h']] },
		{ h: 'First copy: CE11', t: 'CE11 copies the address of the frame from the REO entry into a transmit descriptor of the DMA engine. It also puts the length where the second copy needs it.', p: [['reo ce11', 'd', 'h'], ['ce11 tx', 'd', 'h']] },
		{ h: 'Second copy: CE10', t: 'CE10 writes the [[preheader]] in front of the frame, so that the switch knows the port. It gets the length in the right form out of two tables of 64 KB.', p: [['lut ce10', 'd', 'h'], ['ce10 tx', 'd', 'h'], ['ce10 ddr', 'd', 'h']] },
		{ h: 'Into the switch', t: 'The DMA engine finds a complete descriptor. It fetches the frame, and the switch routes it.', p: [['ddr tx vp parser flow queues sched ' + WAN_OUT, 'f', 'h']], q: 'low' },
		{ h: 'Why it is not used', t: 'The reason is the same: a private path that mainline Linux would not take. The experiment had 4.7 % load at 948 Mbit/s in one run, the new driver has 5.9 % at 940.', p: [['reo ce11 tx', 'd', 'h']], on: ['m80211'], card: 'load-up' },
	] },
	] },
];
WORDS.pcie = ['PCIe', 'The fast connection between a chip and a card.'];

/* Numbers. Every one is in the pull request, except the experiment's, which is only in story 5. */
export const NUM = {
	wifi: [
		{ n: 'Built-in radio, 160 MHz, download', main: [910, 25.2], own: [928, 7.8] },
		{ n: 'Built-in radio, 160 MHz, upload', main: [932, 23.5], own: [940, 5.9] },
		{ n: 'The same in a VLAN of the access point, download', main: null, own: [946, 7.4] },
		{ n: 'The same in a VLAN of the access point, upload', main: null, own: [938, 5.8] },
		{ n: 'QCA9887 card on PCIe, download', main: [284, 10.0], own: [287, 7.6] },
		{ n: 'QCA9887 card on PCIe, upload', main: [[311, 330], [9.3, 10.4]], own: [[304, 323], 7.3] },
	],
	cake: [
		{ n: 'Eight downloads', sw: 16.8, hw: 2.2, note: '233 Mbit/s, ping 10.5 ms' },
		{ n: 'Downloads and uploads at once', sw: 20.7, hw: 3.6, note: '231 and 89 Mbit/s, ping 10.1 ms' },
	],
	soft: [
		{ n: 'Flowtable, download', main: [311, 12.7, 15788], own: [312, 7.6, 10998] },
		{ n: 'Flowtable, upload', main: [164, 8.5, 18576], own: [163, 5.3, 13180] },
		{ n: 'Whole stack, download', main: [316, 20.1, 28288], own: [312, 16.0, 22177] },
		{ n: 'Whole stack, upload', main: [164, 13.8, 35410], own: [164, 12.7, 28230] },
	],
};
