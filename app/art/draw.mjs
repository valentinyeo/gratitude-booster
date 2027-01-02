// Draws every icon and start screen of the app. Needs sharp, which the app itself doesn't: NODE_PATH=<where sharp is>/node_modules node art/draw.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const sharp = createRequire(process.env.NODE_PATH + "/")("sharp");
const INK = "#1c2344", INK2 = "#2f3a72";
const hero = `<path d="M150 272 97 203M362 272 415 203" stroke="#ff7d5c" stroke-width="34"/><circle cx="97" cy="203" r="23" fill="#d95a3d"/><circle cx="415" cy="203" r="23" fill="#d95a3d"/>
  <ellipse cx="200" cy="403" rx="38" ry="27" fill="#d95a3d"/><ellipse cx="312" cy="403" rx="38" ry="27" fill="#d95a3d"/>
  <ellipse cx="292" cy="131" rx="51" ry="23" transform="rotate(-33 292 131)" fill="#7bd389"/><circle cx="256" cy="282" r="120" fill="url(#skin)"/>
  <ellipse cx="216" cy="271" rx="16" ry="26" fill="${INK}"/><ellipse cx="296" cy="271" rx="16" ry="26" fill="${INK}"/><circle cx="221" cy="260" r="6" fill="#fff"/><circle cx="301" cy="260" r="6" fill="#fff"/>
  <ellipse cx="180" cy="308" rx="16" ry="10" fill="#ff9f92"/><ellipse cx="332" cy="308" rx="16" ry="10" fill="#ff9f92"/><path d="M225 315h62a31 27 0 0 1-62 0Z" fill="#8a2140" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>`;
const defs = `<defs><radialGradient id="skin" cx=".36" cy=".3" r=".55"><stop offset="0" stop-color="#ff9b7d"/><stop offset="1" stop-color="#ff7d5c"/></radialGradient><radialGradient id="glow"><stop offset=".62" stop-color="#ffc94d" stop-opacity=".85"/><stop offset="1" stop-color="#ffc94d" stop-opacity="0"/></radialGradient></defs>`;
const rays = Array.from({ length: 12 }, (_, i) => { const at = (k) => { const a = (i * 30 + k) * Math.PI / 180; return `${256 + 800 * Math.sin(a)} ${256 - 800 * Math.cos(a)}`; }; return `<path d="M256 256 ${at(0)} ${at(15)}Z" fill="${INK2}"/>`; }).join("");
const glow = `<circle cx="256" cy="272" r="196" fill="url(#glow)"/>`;
const svg = (body, view = "0 0 512 512") => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${defs}${body}</svg>`);
const draw = async (body, size, to, view, solid) => { const p = sharp(svg(body, view), { density: 300 }).resize(size, size); await (solid ? p.flatten({ background: INK }).removeAlpha() : p).png().toFile(to); };
const res = "android/app/src/main/res", ios = "ios/App/App/Assets.xcassets";
mkdirSync("store", { recursive: true }); mkdirSync(`${res}/drawable-nodpi`, { recursive: true });
// Android cuts its icon out of the middle two thirds, so he is drawn smaller there
const wide = "-100 -90 712 712";
await Promise.all([
  draw(`<rect width="512" height="512" fill="${INK}"/>${rays}${glow}${hero}`, 1024, `${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, undefined, true),
  draw(`<rect width="512" height="512" fill="${INK}"/>${rays}${glow}${hero}`, 512, "store/icon-512.png", undefined, true),
  draw(`<rect x="-100" y="-90" width="712" height="712" fill="${INK}"/>${rays}${glow}`, 432, `${res}/drawable-nodpi/icon_back.png`, wide, true),
  draw(hero, 432, `${res}/drawable-nodpi/icon_front.png`, wide),
  draw(hero, 768, `${res}/drawable-nodpi/icon_start.png`, "-140 -130 792 792"),
  draw(hero, 1366, `${ios}/Splash.imageset/splash.png`, "-370 -386 1252 1252"),
]);
