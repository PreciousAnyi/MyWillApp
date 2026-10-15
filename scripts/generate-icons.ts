import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { LOGOMARK_PATHS } from "../src/components/brand/logo";

const INK = "#18181B";
const CRIMSON = "#C0263A";
const BURGUNDY = "#7A1626";
const PAPER = "#FAFAFA";

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${CRIMSON}"/><stop offset="1" stop-color="${BURGUNDY}"/></linearGradient></defs>`;
function markSvg({ size, padding, background }: { size: number; padding: number; background: string | null }) {
  const inner = size - padding * 2;
  const scale = inner / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${GRADIENT}
    ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ""}
    <g transform="translate(${padding} ${padding}) scale(${scale})">
      <path d="${LOGOMARK_PATHS.shield}" fill="${INK}"/>
      <path d="${LOGOMARK_PATHS.leaf}" fill="url(#g)"/>
      <path d="${LOGOMARK_PATHS.vein}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function maskableSvg(size: number) {
  const padding = Math.round(size * 0.2);
  const scale = (size - padding * 2) / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${GRADIENT}
    <rect width="${size}" height="${size}" fill="${INK}"/>
    <g transform="translate(${padding} ${padding}) scale(${scale})">
      <path d="${LOGOMARK_PATHS.shield}" fill="${PAPER}"/>
      <path d="${LOGOMARK_PATHS.leaf}" fill="url(#g)"/>
      <path d="${LOGOMARK_PATHS.vein}" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function ogSvg() {
  const LIGHT = "#EDE4E5";
  const ROSE = "#F0727F";
  const mark = (x: number, y: number, s: number) =>
    `<g transform="translate(${x} ${y}) scale(${s / 64})"><path d="${LOGOMARK_PATHS.shield}" fill="${LIGHT}"/><path d="${LOGOMARK_PATHS.leaf}" fill="url(#g)"/><path d="${LOGOMARK_PATHS.vein}" stroke="${LIGHT}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    ${GRADIENT}
    <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3D0C16"/><stop offset="0.85" stop-color="#0D0809"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#bg)"/>
    ${mark(96, 96, 112)}
    <text x="232" y="176" font-family="Helvetica, Arial, sans-serif" font-weight="600" font-size="72" letter-spacing="-2" fill="${LIGHT}">My<tspan fill="${ROSE}">Will</tspan>App</text>
    <text x="96" y="350" font-family="Helvetica, Arial, sans-serif" font-weight="600" font-size="64" letter-spacing="-2" fill="${LIGHT}">Make sure your family finds</text>
    <text x="96" y="430" font-family="Helvetica, Arial, sans-serif" font-weight="600" font-size="64" letter-spacing="-2" fill="${ROSE}">what you worked for.</text>
    <text x="96" y="530" font-family="Helvetica, Arial, sans-serif" font-size="28" fill="#A8979A">A private inventory of your assets, shared with trusted people only when it matters.</text>
  </svg>`;
}

async function png(svg: string, out: string) {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
  console.log("wrote", path.relative(process.cwd(), out));
}

async function main() {
  const pub = path.resolve("public");
  const icons = path.join(pub, "icons");
  await mkdir(icons, { recursive: true });

  await png(markSvg({ size: 192, padding: 16, background: PAPER }), path.join(icons, "icon-192.png"));
  await png(markSvg({ size: 512, padding: 44, background: PAPER }), path.join(icons, "icon-512.png"));
  await png(maskableSvg(192), path.join(icons, "maskable-192.png"));
  await png(maskableSvg(512), path.join(icons, "maskable-512.png"));
  await png(markSvg({ size: 180, padding: 18, background: PAPER }), path.resolve("src/app/apple-icon.png"));
  await png(markSvg({ size: 48, padding: 2, background: null }), path.resolve("src/app/icon.png"));
  await png(ogSvg(), path.join(pub, "og.png"));
  await writeFile(path.resolve("src/app/icon.svg"), markSvg({ size: 64, padding: 0, background: null }));
  console.log("wrote src/app/icon.svg");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
