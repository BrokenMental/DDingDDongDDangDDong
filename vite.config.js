import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    license: { fileName: 'third-party-licenses.md' },
    rolldownOptions: {
      output: {
        postBanner: '/* Third-party license notices: ../third-party-licenses.md */',
      },
    },
  },
});
