// يبني التطبيق كـ SPA ثابت (من غير سيرفر) عشان Capacitor يغلّفه جوه تطبيق الموبايل.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync } from "node:fs";

rmSync(".output", { recursive: true, force: true });

const r = spawnSync("npx", ["vite", "build"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, MOBILE_BUILD: "1" },
});
if (r.status !== 0) process.exit(r.status ?? 1);

const shell = ".output/public/_shell.html";
if (!existsSync(shell)) {
  console.error("✗ مفيش _shell.html — وضع SPA مش شغال. راجع vite.config.ts");
  process.exit(1);
}
// Capacitor بيدوّر على index.html
copyFileSync(shell, ".output/public/index.html");
console.log("✓ جاهز: .output/public/index.html");
