/**
 * Writes src/components/ui/icons.tsx: only the Phosphor icons and the one style we use.
 * (The package itself sends six styles of every icon to the browser.)
 * To add an icon, put its name from phosphoricons.com in a list below and run `npm run ui-icons`.
 */
import { writeFileSync } from "node:fs";
import * as Phosphor from "@phosphor-icons/react/ssr";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const TWO_TONE = [
  "AirplaneTilt", "Bell", "BellRinging", "Briefcase", "ChatCircleText", "CheckCircle", "ClipboardText", "Clock",
  "CreditCard", "Crown", "DeviceMobile", "DoorOpen", "EnvelopeSimple", "EnvelopeSimpleOpen", "Eye", "EyeSlash",
  "FileText", "GearSix", "HandHeart", "Heartbeat", "House", "Info", "Key", "Laptop", "Lock", "MapPin", "Monitor",
  "Moon", "PaperPlaneTilt", "PencilSimple", "Phone", "Printer", "Scales", "ShieldCheck", "ShieldWarning", "Sun",
  "Trash", "User", "Users", "Wallet", "Warning", "WarningCircle", "XCircle",
];
/** Arrows, ticks and other plain signs read better as a single line. */
const LINE = [
  "ArrowCounterClockwise", "ArrowRight", "CaretDown", "CaretRight", "Check", "Circle", "ClockCounterClockwise",
  "DownloadSimple", "LinkSimple", "MagnifyingGlass", "Plus", "SignOut", "UploadSimple", "X",
];

function body(name: string, weight: "duotone" | "bold") {
  const icon = (Phosphor as unknown as Record<string, ComponentType<{ weight: string }>>)[`${name}Icon`];
  if (!icon) throw new Error(`Phosphor has no icon called ${name}`);
  return renderToStaticMarkup(createElement(icon, { weight }))
    .replace(/^<svg[^>]*>|<\/svg>$/g, "")
    .replace(/><\/path>/g, " />")
    // Phosphor's 0.2 is hard to see on our dark background.
    .replaceAll('opacity="0.2"', 'opacity="0.35"');
}

const icons = [...TWO_TONE.map((n) => [n, "duotone"] as const), ...LINE.map((n) => [n, "bold"] as const)]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([name, weight]) => `export const ${name} = /* @__PURE__ */ icon(<>${body(name, weight)}</>);`);

writeFileSync(
  "src/components/ui/icons.tsx",
  `// Made by scripts/phosphor-icons.ts. Don't edit by hand.
// Phosphor Icons (phosphoricons.com), MIT License, Copyright (c) 2020-2024 Phosphor Icons.
import type { ReactNode, SVGProps } from "react";

export type Icon = (props: SVGProps<SVGSVGElement>) => ReactNode;

const icon = (shape: ReactNode): Icon =>
  function PhosphorIcon(props) {
    return (
      <svg width={24} height={24} viewBox="0 0 256 256" fill="currentColor" aria-hidden={props["aria-label"] ? undefined : true} {...props}>
        {shape}
      </svg>
    );
  };

${icons.join("\n")}
`,
);
console.log(`${icons.length} icons written`);
