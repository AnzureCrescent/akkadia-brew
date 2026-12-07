/**
 * The drawn tile art from the design reference. Each function returns an SVG string.
 * A photo in src/assets/tiles/ (named dnd.jpg, cyberpunk.jpg or ffrpg.jpg) replaces it.
 */
const rng = (seed: number) => {
	let s = seed;
	return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const f = (v: number) => v.toFixed(1);

export function cyberpunkArt(): string {
	const r = rng(11);
	let b = '';
	let w = '';
	let rain = '';
	let x = -6;
	while (x < 406) {
		const bw = 22 + r() * 44;
		const bh = 50 + r() * 100;
		const y = 220 - bh;
		b += `<rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(bh)}" fill="${r() > 0.5 ? '#17222c' : '#10171f'}"/>`;
		for (let wy = y + 8; wy < 212; wy += 13) {
			for (let wx = x + 5; wx < x + bw - 6; wx += 9) {
				if (r() > 0.74)
					w += `<rect x="${f(wx)}" y="${f(wy)}" width="4" height="6" fill="${r() > 0.82 ? '#3fe0d0' : '#ffd23f'}" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`;
			}
		}
		x += bw + 3;
	}
	for (let i = 0; i < 44; i++) {
		const x1 = r() * 430;
		const y1 = r() * 220;
		const l = 12 + r() * 18;
		rain += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x1 - 6)}" y2="${f(y1 + l)}"/>`;
	}
	const sign = 'OPEN'
		.split('')
		.map(
			(c, i) =>
				`<text x="319" y="${52 + i * 28}" text-anchor="middle" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="21" fill="#ff3b4e">${c}</text>`,
		)
		.join('');
	return `<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="cyS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#123039"/><stop offset="1" stop-color="#0b0d10"/></linearGradient></defs><rect width="400" height="220" fill="url(#cyS)"/>${b}${w}<rect x="300" y="26" width="38" height="122" rx="4" fill="none" stroke="#ff3b4e" stroke-width="9" opacity=".22"/><rect x="300" y="26" width="38" height="122" rx="4" fill="#0d1014" stroke="#ff3b4e" stroke-width="3"/>${sign}<ellipse cx="319" cy="214" rx="120" ry="14" fill="#ff3b4e" opacity=".16"/><g stroke="#a9c1d6" stroke-width="1.2" opacity=".28">${rain}</g></svg>`;
}

export function dndArt(): string {
	type P = [number, number];
	const pts = (a: P[]) => a.map((p) => p.join(',')).join(' ');
	const V: P[] = [[250, 16], [319, 56], [319, 136], [250, 176], [181, 136], [181, 56]];
	const A: P = [250, 62];
	const B: P = [287, 127];
	const C: P = [213, 127];
	const F: [P, P, P, string][] = [
		[V[0], V[1], A, '#d6ab47'], [V[0], A, V[5], '#c3953a'], [V[1], B, A, '#e4bb58'], [V[1], V[2], B, '#b4862c'],
		[V[2], V[3], B, '#a07524'], [V[3], C, B, '#c1923a'], [V[3], V[4], C, '#96701f'], [V[4], V[5], C, '#ab7f29'],
		[V[5], A, C, '#d3a845'], [A, B, C, '#f1d07a'],
	];
	const r = rng(5);
	let dots = '';
	for (let i = 0; i < 40; i++) {
		const x = r() * 400;
		const y = r() * 220;
		const s = 2 + r() * 3;
		dots += `<path d="M${f(x)} ${f(y - s)}l${f(s)} ${f(s)}l${f(-s)} ${f(s)}l${f(-s)} ${f(-s)}z"/>`;
	}
	return `<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id="ddG" cx=".62" cy=".42" r=".75"><stop offset="0" stop-color="#a8263d"/><stop offset="1" stop-color="#3a0912"/></radialGradient></defs><rect width="400" height="220" fill="url(#ddG)"/><g fill="#e9c46a" opacity=".16">${dots}</g><ellipse cx="250" cy="192" rx="78" ry="9" fill="#000" opacity=".3"/><g stroke="#4a2c06" stroke-width="2" stroke-linejoin="round">${F.map((t) => `<polygon points="${pts(t.slice(0, 3) as P[])}" fill="${t[3]}"/>`).join('')}</g><text x="250" y="114" text-anchor="middle" font-family="Cinzel Variable,Cinzel,serif" font-weight="700" font-size="24" fill="#5e1322">20</text></svg>`;
}

export function ffrpgArt(): string {
	const r = rng(9);
	let sp = '';
	for (let i = 0; i < 16; i++) {
		const x = 20 + r() * 360;
		const y = 16 + r() * 180;
		const s = 2 + r() * 3;
		sp += `<path d="M${f(x)} ${f(y - s * 2)}Q${f(x)} ${f(y)} ${f(x + s * 2)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + s * 2)}Q${f(x)} ${f(y)} ${f(x - s * 2)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - s * 2)}Z"/>`;
	}
	type P = [number, number];
	const pts = (a: P[]) => a.map((p) => p.join(',')).join(' ');
	const T: P = [270, 16];
	const L: P = [228, 108];
	const R: P = [312, 108];
	const Bt: P = [270, 200];
	const Fc: P = [282, 116];
	return `<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="ffG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2148a6"/><stop offset="1" stop-color="#081233"/></linearGradient><radialGradient id="ffL" cx=".67" cy=".5" r=".4"><stop offset="0" stop-color="#9fe6ff" stop-opacity=".7"/><stop offset="1" stop-color="#9fe6ff" stop-opacity="0"/></radialGradient></defs><rect width="400" height="220" fill="url(#ffG)"/><rect width="400" height="220" fill="url(#ffL)"/><g fill="#fff" opacity=".7">${sp}</g><g stroke="#eafaff" stroke-width="1.5" stroke-linejoin="round"><polygon points="${pts([T, L, Fc])}" fill="#c4f0ff"/><polygon points="${pts([T, Fc, R])}" fill="#7cd3ff"/><polygon points="${pts([L, Bt, Fc])}" fill="#58b3ec"/><polygon points="${pts([Fc, Bt, R])}" fill="#3487d2"/></g><path d="M270 16L282 116" stroke="#fff" stroke-width="2.5" opacity=".85"/></svg>`;
}

export const ART: Record<string, () => string> = { cyberpunk: cyberpunkArt, dnd: dndArt, ffrpg: ffrpgArt };
