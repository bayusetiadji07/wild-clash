import { describe, expect, it } from 'vitest';
import { bestFirst, hostUrl, invited, inviteUrl, qr } from '../src/invite.ts';

describe('undangan VS Lokal', () => {
  it('tautan dibaca kembali menjadi room yang sama', () => {
    const at = (u: string) => invited(new URL(u).search);
    expect(at(inviteUrl('http://192.168.1.5:2567', 'AB2CD'))).toEqual({ room: 'AB2CD' });
    expect(at(inviteUrl('http://192.168.1.5:2567'))).toEqual({ room: null });
    expect(invited('?room=ab2cd')).toEqual({ room: 'AB2CD' });
    expect(invited('?room=<b>')).toEqual({ room: null }); // tetap dibawa ke VS Lokal, tanpa bergabung
    expect(invited('')).toBeNull();
    expect(invited('?utm=1')).toBeNull();
  });
  it('alamat yang sedang dipakai didahulukan, urutan lain tetap', () => {
    const urls = ['http://10.0.0.2:2567', 'http://192.168.1.5:2567', 'http://172.16.0.9:2567'];
    expect(bestFirst(urls, '192.168.1.5')).toEqual([urls[1], urls[0], urls[2]]);
    expect(bestFirst(urls, 'localhost')).toEqual(urls);
  });
  it('alamat komputer yang diketik: hanya jaringan sendiri yang diterima', () => {
    for (const t of ['192.168.1.5', ' 192.168.1.5:2567 ', 'http://192.168.1.5:2567/?vs', '192,168,1,5']) expect(hostUrl(t), t).toBe('http://192.168.1.5:2567/?vs');
    expect(hostUrl('10.0.0.2:8080')).toBe('http://10.0.0.2:8080/?vs');
    for (const t of ['', 'contoh.com', '8.8.8.8', '172.32.0.1', '192.168.1', '192.168.1.999', 'javascript:alert(1)', 'http://192.168.1.5.contoh.com']) expect(hostUrl(t), t).toBeNull();
  });
  it('QR: jalur SVG menutupi tepat kotak hitamnya, dengan tepi kosong empat kotak', () => {
    const { size, d } = qr('http://192.168.100.200:2567/?room=AB2CD');
    const grid = Array.from({ length: size }, () => Array<number>(size).fill(0));
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let i = 0; i < +w; i++) grid[+y][+x + i]++;
    expect(Math.max(...grid.flat())).toBe(1);
    expect(grid.slice(4, 11).map((r) => r.slice(4, 11).join(''))).toEqual(['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']);
    expect(grid.every((r, y) => r.every((v, x) => !v || (x >= 4 && y >= 4 && x < size - 4 && y < size - 4)))).toBe(true);
  });
});
