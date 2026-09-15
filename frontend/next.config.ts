import type { NextConfig } from "next";
import os from "node:os";

function getLocalIpAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' || (iface.family as unknown) === 4) {
        addresses.push(iface.address);
      }
    }
  }
  return Array.from(new Set(addresses));
}

const localIps = getLocalIpAddresses();

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    ...localIps,
  ],
};

export default nextConfig;
