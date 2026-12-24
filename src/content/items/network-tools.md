---
title: Network tools
seoTitle: "McastScope and MyDHCP: multicast analyser and DHCP server for Windows"
section: networks
group: Tools
kind: Windows
order: 2
summary: McastScope, a passive multicast analyser, and MyDHCP, a single-interface DHCP server.
status: published
updated: 2026-11-20
source: https://github.com/mohammed-iris/network-tools
download: https://github.com/mohammed-iris/network-tools/releases/latest
image: ../../assets/shots/mcastscope-overview.png
alt: McastScope overview with streams, IGMP querier, alarms and bandwidth
keywords: [McastScope, MyDHCP, multicast, IGMP, PIM, DHCP, RTP]
---

## McastScope

Lists every multicast stream reaching a network card: source, group, TTL, rate, and whether it is local or routed.

- RTP loss, MPEG-TS continuity errors and jitter
- IGMP and MLD queriers, PIM, OSPF, VRRP and HSRP routers
- Alarms for missing queriers, stopped streams, flooding and TTL 1 sources
- Pcap replay and export

![Multicast topology from routers and sources to groups](../../assets/shots/mcastscope-topology.png)

## MyDHCP

Serves IPv4 leases on one chosen card and ignores the rest. Each Discover, Offer, Request and Ack is logged per device.

- Pool, reservations, options and lease view
- Probe for other DHCP servers before starting
- Address ping before each offer

![MyDHCP overview](../../assets/shots/mydhcp-overview.png)

## Requirements

| | |
|---|---|
| Windows | 10 or 11, 64-bit |
| Npcap | Required by McastScope for live capture |
| Signing | Not code-signed. SmartScreen may warn on first run |
| Licence | MIT |
