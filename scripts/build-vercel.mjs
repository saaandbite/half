// Writes .vercel/output (Vercel's Build Output API): the site plus one bundled function.
// Bundling here means Vercel never has to compile our TypeScript imports itself.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "vite";

const out = ".vercel/output";
rmSync(out, { recursive: true, force: true });
await build();
cpSync("dist", `${out}/static`, { recursive: true });

// Everything in static is public. Stop the deploy if a secret, or anything shaped like one, got in.
const secrets = Object.entries(process.env).filter(([k, v]) => /^(GROQ|GEMINI|CLOUDFLARE|HALF).*(KEY|TOKEN)$/.test(k) && v && v.length > 10).map(([, v]) => v);
for (const f of readdirSync(`${out}/static`, { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || !/\.(js|css|html|map|json|svg)$/.test(f.name)) continue;
  const text = readFileSync(`${f.parentPath}/${f.name}`, "utf8");
  if (secrets.some((s) => text.includes(s)) || /\bgsk_[A-Za-z0-9]{20,}|\bAIza[A-Za-z0-9_-]{30,}|\bsb_secret_[A-Za-z0-9_-]{10,}/.test(text)) throw new Error(`${f.name} contains a secret key. Nothing was deployed.`);
}

const fn = `${out}/functions/api.func`;
await build({
  configFile: false, publicDir: false,
  build: { ssr: "src/room/vercel.ts", outDir: fn, target: "node22", rollupOptions: { output: { format: "es", entryFileNames: "index.mjs" } } },
  ssr: { noExternal: true },
});
mkdirSync(fn, { recursive: true });
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2));
// Singapore, next to the database.
json(`${fn}/.vc-config.json`, { runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 60, regions: ["sin1"] });
json(`${out}/config.json`, {
  version: 3,
  routes: [
    { src: "/assets/(.*)", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
    { src: "/api/(.*)", dest: "/api" },
    { handle: "filesystem" },
  ],
});
