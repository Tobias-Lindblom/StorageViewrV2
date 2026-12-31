import { fileURLToPath } from 'node:url';

const config = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: fileURLToPath(new URL('../../../', import.meta.url)) },
};

export default config;
