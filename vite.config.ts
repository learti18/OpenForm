import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// Distribute a self-contained editor that also opens directly from disk.
export default defineConfig({ plugins: [viteSingleFile()], build: { target: 'es2022' } })
