import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Rules for coding agents live in CLAUDE.md only, and Dependabot suggests updates.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
