# KUBATONE — 3D Rubik's Cube & AI Learning Studio

An interactive, 100% offline-capable 3D Rubik's Cube Progressive Web App built with **React**, **TypeScript**, **Three.js**, and **Tailwind CSS**.

##Here my url_playlink (https://kubatone-bion.pages.dev/)
## Features

- **60fps 3D Rubik's Cube Engine**: 27 beveled cubies with glossy competition pigments, studio environment reflections, quaternion-based layer animations, and a 10-second idle showcase rotation.
- **Direct 3D & Spatial Controls**:
  - **Swipe Layer** or **Orbit Camera** toggle directly on the 3D canvas via raycasting.
  - Responsive **Control Pad** with **Beginner** (directional arrows) and **Pro** (`U, D, L, R, F, B`) notation modes.
  - Full keyboard support (`U`, `D`, `L`, `R`, `F`, `B`, plus `Shift` for prime counter-clockwise turns).
  - Real-time 3D layer highlight & directional arrow preview on hover or hint.
- **Free Play & AI Auto-Solver**:
  - Randomized 20-move scramble, live solve timer, move counter, and win banner.
  - Step-by-step AI Auto-Solve with **Pause / Resume**, **Step Forward**, and adjustable animation speed (`0.5x` – `3.0x`).
- **Interactive AI Learning Room**:
  - Structured curriculum across **Beginner** (Right/Left Trigger, Top Cross), **Intermediate** (F2L Pairing, Sune OLL), and **Advanced** (T-Perm, Y-Perm PLL).
  - Turn-by-turn coaching loop: AI demonstration -> rewind -> user turn -> validation & automatic undo on mistakes.
- **Offline-First PWA**: Installable on desktop, Android, and iOS with Service Worker precaching and synthesized Web Audio sound effects.

## Tech Stack

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Three.js](https://threejs.org/)
- [Tailwind CSS v4](https://tailwindcss.com/)
- [Lucide React](https://lucide.dev/)
- [Vite](https://vite.dev/) + [vite-plugin-pwa](https://vite-pwa-org.netlify.app/)

## Local Development

```bash
npm install
npm run dev
```

Other useful scripts:

```bash
npm run lint     # TypeScript type-checking (tsc --noEmit)
npm run build    # Production build into dist/
npm run preview  # Preview the production build locally
```

## Deploying to Cloudflare Pages

1. Push this repository to GitHub (make sure `node_modules/`, `dist/`, and `dev-dist/` are not committed).
2. In **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git**, select your repository.
3. Configure the build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Deploy and attach your custom domain in **Custom domains** — no environment variables or backend secrets are required.
