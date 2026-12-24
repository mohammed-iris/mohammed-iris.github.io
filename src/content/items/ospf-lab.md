---
title: OSPF lab
seoTitle: "Interactive OSPF lab and simulator"
section: networks
group: Simulators
kind: Simulation
order: 1
summary: Adjacencies, LSA flooding and SPF, packet by packet. Twenty lessons.
status: published
updated: 2026-12-23
embed: /labs/ospf/index.html
image: ../../assets/shots/ospf.jpg
alt: Four routers after a link failure, with neighbour, link-state and routing tables
keywords: [routing, LSA, SPF, adjacency, area]
---

## What the lab shows

OSPF routers find each other with Hello packets, compare databases, and flood link-state advertisements (LSAs) until every router in an area holds the same map. Each then runs shortest path first (SPF) on that map to build its own routing table.

The lab runs those steps packet by packet, with the neighbour, link-state and routing tables beside the topology. Its twenty lessons cover adjacencies, designated routers, areas, link failures and common faults such as mismatched timers, MTU or area.

## Model

- Every hop takes 1 ms. Hello packets run every 10 s and are drawn only when something changes.
- LSA and SPF throttling use 50, 200 and 5000 ms, the usual IOS XE defaults.
- Authentication, virtual links, OSPFv3 and the 30-minute LSA refresh are not included.
