import { defineConfig } from 'vite';

// Relative assets work both at the local server root and on a GitHub Pages
// project site (e.g. /music-hero/), including worker assets.
export default defineConfig({base: './'});
