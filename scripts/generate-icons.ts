/**
 * Generates the favicon, PWA icons (incl. maskable) and the Open Graph image
 * from the logomark. Run: npm run icons
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { LOGOMARK_PATHS } from "../src/components/brand/logo";

const GREEN = "#1F4D3A";
const GOLD = "#C8962E";
const CREAM = "#FAF6EF";

function markSvg({ size, padding, background }: { size: number; padding: number; background: string | null }) {
  const inner = size - padding * 2;
  const scale = inner / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ""}
    <g transform="translate(${padding} ${padding}) scale(${scale})">
      <path d="${LOGOMARK_PATHS.shield}" fill="${GREEN}"/>
      <path d="${LOGOMARK_PATHS.leaf}" fill="${GOLD}"/>
      <path d="${LOGOMARK_PATHS.vein}" stroke="${GREEN}" stroke-width="2.2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

/** Maskable icons: white shield on green so the mark survives any mask shape (safe zone = 80%). */
function maskableSvg(size: number) {
  const padding = Math.round(size * 0.2);
  const scale = (size - padding * 2) / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" fill="${GREEN}"/>
    <g transform="translate(${padding} ${padding}) scale(${scale})">
      <path d="${LOGOMARK_PATHS.shield}" fill="${CREAM}"/>
      <path d="${LOGOMARK_PATHS.leaf}" fill="${GOLD}"/>
      <path d="${LOGOMARK_PATHS.vein}" stroke="${CREAM}" stroke-width="2.2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function ogSvg() {
  const mark = (x: number, y: number, s: number) =>
    `<g transform="translate(${x} ${y}) scale(${s / 64})"><path d="${LOGOMARK_PATHS.shield}" fill="${GREEN}"/><path d="${LOGOMARK_PATHS.leaf}" fill="${GOLD}"/><path d="${LOGOMARK_PATHS.vein}" stroke="${GREEN}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="${CREAM}"/>
    <circle cx="1080" cy="80" r="260" fill="#F3EDE2"/>
    ${mark(96, 96, 112)}
    <text x="232" y="176" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="72" fill="#1C1B18">My<tspan fill="${GOLD}">Will</tspan>App</text>
    <text x="96" y="350" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="64" fill="#1C1B18">Make sure your family finds</text>
    <text x="96" y="430" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="64" fill="${GREEN}">what you worked for.</text>
    <text x="96" y="530" font-family="Arial, sans-serif" font-size="28" fill="#6B665B">A private inventory of your assets, shared with trusted people only when it matters.</text>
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

  await png(markSvg({ size: 192, padding: 16, background: CREAM }), path.join(icons, "icon-192.png"));
  await png(markSvg({ size: 512, padding: 44, background: CREAM }), path.join(icons, "icon-512.png"));
  await png(maskableSvg(192), path.join(icons, "maskable-192.png"));
  await png(maskableSvg(512), path.join(icons, "maskable-512.png"));
  await png(markSvg({ size: 180, padding: 18, background: CREAM }), path.resolve("src/app/apple-icon.png"));
  await png(markSvg({ size: 48, padding: 2, background: null }), path.resolve("src/app/icon.png"));
  await png(ogSvg(), path.join(pub, "og.png"));
  await writeFile(path.resolve("src/app/icon.svg"), markSvg({ size: 64, padding: 0, background: null }));
  console.log("wrote src/app/icon.svg");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
