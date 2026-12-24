/** Alamat komputer ini di jaringan lokal, supaya HP dan komputer lain bisa membuka gamenya. */
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

/** Aktif di komputer sendiri. Server publik tidak boleh membocorkan alamat dalamnya, kecuali diminta dengan LAN=1. */
export const lanDefault = () => (process.env.LAN ? process.env.LAN !== '0' : process.env.NODE_ENV !== 'production');

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const VIRTUAL = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-?v|tailscale|zerotier|vpn|^(tun|tap|br-|veth|utun)/i;
const COMMON = /wi-?fi|wlan|^wl|ethernet|^(en|eth)/i;

/** Wi-Fi dan kabel lebih dulu. Adaptor buatan VPN atau mesin virtual tidak bisa dicapai perangkat lain. */
export function lanHosts(nets: NodeJS.Dict<Pick<NetworkInterfaceInfo, 'address' | 'family' | 'internal'>[]> = networkInterfaces()): string[] {
  return Object.entries(nets)
    .filter(([name]) => !VIRTUAL.test(name))
    .sort(([a], [b]) => Number(COMMON.test(b)) - Number(COMMON.test(a)))
    .flatMap(([, list]) => (list ?? []).filter((n) => !n.internal && n.family === 'IPv4' && PRIVATE.test(n.address)).map((n) => n.address));
}
export const lanUrls = (port: number) => lanHosts().map((h) => `http://${h}:${port}`);
