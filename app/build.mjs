// Makes the app's page out of the game's own page, so there is only one game. Everything it loads comes along, and nothing in it may use the internet.
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const out = "www";
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
let page = readFileSync("../site/index.html", "utf8");
// Every change has to find exactly one place, so a change in the game can't quietly slip past
const swap = (from, to) => {
  const n = page.split(from).length - 1;
  if (n !== 1) throw new Error(`found ${n} times instead of once: ${from}`);
  page = page.replace(from, () => to);
};
const own = "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'";
swap('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${own}">`);
swap("<title>Climb to the vortex</title>", "<title>Gratitude Streak</title>");
swap('<link rel="manifest" href="/app.webmanifest" crossorigin="use-credentials">\n', "");
swap('<link rel="icon" href="/icon-192.png">\n', "");
swap('<link rel="apple-touch-icon" href="/icon-192.png">\n', "");
swap('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n', "");
swap('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Averia+Sans+Libre:wght@400;700&display=swap">', '<link rel="stylesheet" href="font.css">');
swap("https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js", "./three.js");
// The game waits for this import, so what the phone kept is back before the game looks for it
swap('<script type="module">\n', '<script type="module">\nimport "./app.js";\n');
writeFileSync(`${out}/index.html`, page);

const font = "node_modules/@fontsource/averia-sans-libre";
const faces = [400, 700].map((weight) => readFileSync(`${font}/${weight}.css`, "utf8")).join("\n");
writeFileSync(`${out}/font.css`, faces.replaceAll("./files/", "").replaceAll("font-display: swap", "font-display: block"));
for (const [, file] of faces.matchAll(/files\/([\w-]+\.woff2)/g)) cpSync(`${font}/files/${file}`, `${out}/${file}`);

const js = { bundle: true, format: "esm", minify: true, target: ["es2022", "safari16"], legalComments: "none" };
await build({ ...js, stdin: { contents: 'export * from "three";', resolveDir: "." }, outfile: `${out}/three.js` });
await build({ ...js, entryPoints: ["src/app.js"], loader: { ".html": "text" }, outfile: `${out}/app.js` });
writeFileSync(`${out}/licenses.txt`, ["three", "@fontsource/averia-sans-libre", "@capacitor/core"].map((p) => `${p}\n\n${readFileSync(`node_modules/${p}/LICENSE`, "utf8")}`).join("\n\n----------\n\n"));
console.log("www is ready");
