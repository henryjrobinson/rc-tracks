// The addresses of the websites come from strangers, who type them into LiveRC. One can lead to this computer or to the
// network around it, which on a GitHub runner holds its keys. So only addresses on the public internet are asked.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent } from 'undici';

const reserved = new BlockList();
// https://www.iana.org/assignments/iana-ipv4-special-registry
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4], ['168.63.129.16', 32]] as const) reserved.addSubnet(net, bits, 'ipv4');
// Parts of 2000::/3 that are for examples, or that hide another address.
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) reserved.addSubnet(net, bits, 'ipv6');
/** All public IPv6 addresses are in here. Those that hide an IPv4 address, such as ::ffff:127.0.0.1, are not. */
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !reserved.check(address, 'ipv4');
  return version === 6 && publicV6.check(address, 'ipv6') && !reserved.check(address, 'ipv6');
}

type Resolve = (host: string, options: { all: true; family?: number | 'IPv4' | 'IPv6'; hints?: number }, done: (error: NodeJS.ErrnoException | null, found: LookupAddress[]) => void) => void;

/** Gives the connection the addresses that were checked, so a name cannot change between the check and the request. */
export const makePublicLookup = (resolve: Resolve = dnsLookup): LookupFunction => (host, { all, family, hints }, done) => {
  resolve(host, { all: true, family, hints }, (error, found) => {
    if (error) return done(error, '', 0);
    // The address itself is not in the message, because the message is saved in a public file.
    if (found.length === 0 || !found.every(({ address }) => isPublicAddress(address))) return done(new Error(`${host} is not on the public internet`), '', 0);
    if (all) return done(null, found);
    return done(null, found[0].address, found[0].family);
  });
};

export const publicOnly = new Agent({ connect: { lookup: makePublicLookup() } });

/** A connection to an address in numbers never looks up a name, so that one is checked here. */
export function assertPublicUrl(url: URL): void {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(url.protocol)) throw new Error(`not a web address: ${url.href}`);
  if (url.port !== '') throw new Error(`not the usual port of a website: ${url.href}`);
  if (isIP(host) && !isPublicAddress(host)) throw new Error(`${host} is not on the public internet`);
}
