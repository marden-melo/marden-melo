// Draws the tile wall in assets/ from the public contribution calendar.
// Usage: gh auth login, then `node scripts/wall.mjs`
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const LOGIN = 'marden-melo';
const U = 24;
const OUT = new URL('../assets/', import.meta.url);

const THEMES = {
    light: { blank: '#E9EEFA', ink: '#1D4ED0', sun: '#F5B700', name: '#12297A' },
    dark: { blank: '#16213F', ink: '#5B8CFF', sun: '#FFC933', name: '#F2F5FF' }
};

// Letters use three pieces: # is a full tile, r 7 J L are quarter discs rounded at one corner.
const GLYPHS = {
    M: ['#7.r#', '#####', '#L#J#', '#...#', '#...#'],
    A: ['r##7', '#..#', '####', '#..#', '#..#'],
    R: ['###7', '#..#', '###J', '#.L7', '#..#'],
    D: ['###7', '#..#', '#..#', '#..#', '###J'],
    E: ['###', '#..', '##J', '#..', '###'],
    N: ['#7.#', '#L7#', '#.L#', '#..#', '#..#'],
    L: ['#..', '#..', '#..', '#..', '###'],
    O: ['r##7', '#..#', '#..#', '#..#', 'L##J']
};
const CORNER = { r: 0, 7: 1, J: 2, L: 3 };

// Quarter disc of radius r centred on one corner of the tile at (x, y).
export function quarter(x, y, turn, r = U) {
    const [cx, cy, x1, y1, x2, y2] = [
        [x + U, y + U, x + U - r, y + U, x + U, y + U - r],
        [x, y + U, x, y + U - r, x + r, y + U],
        [x, y, x + r, y, x, y + r],
        [x + U, y, x + U, y + r, x + U - r, y]
    ][turn];
    return `M${cx} ${cy}L${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}Z`;
}
export const square = (x, y) => `M${x} ${y}h${U}v${U}h-${U}Z`;

export function shape(rows, ox, oy) {
    let d = '';
    rows.forEach((row, r) =>
        [...row].forEach((c, i) => {
            const [x, y] = [ox + i * U, oy + r * U];
            if (c === '#') d += square(x, y);
            else if (c in CORNER) d += quarter(x, y, CORNER[c]);
        })
    );
    return d;
}

function word(text, ox, oy) {
    let [d, x] = ['', ox];
    for (const c of text) {
        if (c === ' ') x += U;
        else {
            d += shape(GLYPHS[c], x, oy);
            x += (GLYPHS[c][0].length + 1) * U;
        }
    }
    return d;
}

const level = n => (n === 0 ? 0 : n < 8 ? 1 : n < 17 ? 2 : n < 50 ? 3 : n < 150 ? 4 : 5);

// Stable pseudo-random orientation per day, so the wall never reshuffles.
function turnOf(date) {
    let h = 2166136261;
    for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return ((h >>> 13) ^ (h >>> 5)) & 3;
}

function tile(day, x, y, delay) {
    const l = level(day.contributionCount);
    if (l === 0) return '';
    const t = turnOf(day.date);
    const body = [
        `<path class="i" d="${quarter(x, y, t, U / 2)}"/>`,
        `<path class="i" d="${quarter(x, y, t, U / 2)}${quarter(x, y, (t + 2) % 4, U / 2)}"/>`,
        `<path class="i" d="${quarter(x, y, t)}"/>`,
        `<path class="i" d="${square(x, y)}"/><path class="b" d="${quarter(x, y, t, U / 2.5)}"/>`,
        `<path class="i" d="${square(x, y)}"/><path class="s" d="${quarter(x, y, t)}"/>`
    ][l - 1];
    return `<g class="t" style="animation-delay:${delay}ms">${body}</g>`;
}

function wall(weeks, ox, oy, delayFrom) {
    let [blank, tiles] = ['', ''];
    weeks.forEach((w, i) =>
        w.contributionDays.forEach(d => {
            const [x, y] = [ox + i * U, oy + d.weekday * U];
            blank += square(x, y);
            tiles += tile(d, x, y, (delayFrom + i) * 22 + d.weekday * 14);
        })
    );
    return `<path class="b" d="${blank}"/>${tiles}`;
}

function svg(w, h, theme, body) {
    const c = THEMES[theme];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Marden Melo"><style>.b{fill:${c.blank}}.i{fill:${c.ink}}.s{fill:${c.sun}}.n{fill:${c.name}}.t{transform-box:fill-box;transform-origin:center;animation:turn .7s cubic-bezier(.2,.8,.2,1) backwards}@keyframes turn{from{transform:rotate(-90deg)}}@media (prefers-reduced-motion:reduce){.t{animation:none}}</style>${body}</svg>\n`;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
    const query = `{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount weekday}}}}}}`;
    const out = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`], { encoding: 'utf8' });
    const { weeks } = JSON.parse(out).data.user.contributionsCollection.contributionCalendar;
    mkdirSync(OUT, { recursive: true });
    for (const theme of Object.keys(THEMES)) {
        const wide = `<path class="n" d="${word('MARDEN MELO', 0, 0)}"/>${wall(weeks, 0, 6 * U, 0)}`;
        writeFileSync(new URL(`wall-${theme}.svg`, OUT), svg(53 * U, 13 * U, theme, wide));
        const tall =
            `<path class="n" d="${word('MARDEN', 0, 0)}${word('MELO', 0, 6 * U)}"/>` +
            wall(weeks.slice(0, 29), 0, 12 * U, 0) +
            wall(weeks.slice(29), 0, 20 * U, 29);
        writeFileSync(new URL(`wall-mobile-${theme}.svg`, OUT), svg(29 * U, 27 * U, theme, tall));
    }
}
