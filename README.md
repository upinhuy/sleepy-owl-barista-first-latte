# Brewed to Perfection: A Sleepy Owl Barista's First Latte Art

[![Bounty](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)
[![Rank](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db/upinhuy/sleepy-owl-barista-first-latte/rank.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)
[![Reward](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db/upinhuy/sleepy-owl-barista-first-latte/reward.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)

A make.fun bounty entry by [@ipinchan](https://make.fun/r/hv9zk8y5) — a tiny, sleepy
owl barista in a cozy morning cafe apron, one eye half-shut and feathers slightly
ruffled, carefully pouring steamed milk into a ceramic mug to reveal a hilariously
crooked heart.

## The picture

`main.ts` draws the whole scene procedurally — no images, no dependencies, no
network — and writes one 1024×1024 PNG to `/output/entry.png`:

- a big sleepy owl in a sage apron, half-shut eye, ruffled head tufts, floating `z`s
- a steel pitcher pouring a thin stream of steamed milk into a terracotta mug
- a **very crooked heart** on the latte: tilted ~25°, one lobe big and round, the
  other small and droopy, tail veering off to the side — plus a chalkboard that
  reads "MY FIRST LATTE ART!"

## Run it

```sh
node main.ts   # writes /output/entry.png (and ./entry.png as a preview)
```

Pure Node.js standard library only (`node:fs`, `node:zlib`, `node:path`). The program
renders at 2× supersampling with its own rasterizer (ellipses, rounded rects,
polygons, thick lines), downsamples, and encodes the PNG with zlib deflate.

## Bounty

- Competition: [Brewed to Perfection: A Sleepy Owl Barista's First Latte Art](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)
- Prize pool: $2.01 · Deadline: 20 Dec 2026 07:02 WIB
- Referral: [hv9zk8y5](https://make.fun/r/hv9zk8y5)
