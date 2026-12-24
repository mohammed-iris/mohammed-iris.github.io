---
title: RF Lab
seoTitle: "RF Lab: features, radio model and Docker setup"
section: apps
group: Web
kind: Web
order: 3
summary: "Radio network planning on a map: mesh, microwave and satellite."
status: published
updated: 2026-12-24
app: /rf-lab/
source: https://github.com/mohammed-iris/rf-lab
image: ../../assets/shots/rf-lab.png
alt: RF Lab map with two mesh clusters, a ground station and a command center, above the link dashboard
keywords: [MANET, LEO, GEO, simulator, SATCOM]
---

## Network

Field assets reach a command center through mesh towers, a GEO or LEO satellite, a ground station and a microwave hop. The region is fictional, 100 × 80 km, with mountains, a city, a strait and two islands.

- Data rate, packet loss, delay, jitter and SNR for every asset, with the route its traffic takes
- Links and routes that change as nodes move
- LEO passes with a countdown and the time left in view
- Rain and fog that change during a run
- The formula behind each number

## Model

Free-space and plane-earth loss, terrain line of sight with knife-edge diffraction, Fresnel clearance, city clutter, and rain loss after ITU-R P.838. Modulation steps with SNR, and links share their capacity.

Values are simplified for teaching and use generic equipment figures. Regulatory limits vary by country.

## Requirements

| | |
|---|---|
| Online | Any current browser |
| Self-hosted | Docker on a NAS, laptop or server |
| Data | None stored. Scenarios are saved as files |
