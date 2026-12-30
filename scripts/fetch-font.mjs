// Downloads Satoshi from Fontshare. Its license allows self-hosting but not
// sharing the files in a repository, so public/fonts is ignored by Git.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const TARGET = "public/fonts/Satoshi-Variable.woff2";
const STYLESHEET = "https://api.fontshare.com/v2/css?f[]=satoshi@1";
const WOFF2_URL = /url\('(?<url>[^']+\.woff2)'\)/u;

const download = async (url) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }
  return response;
};

if (!existsSync(TARGET)) {
  const css = await (await download(STYLESHEET)).text();
  const url = css.match(WOFF2_URL)?.groups?.url;
  if (!url) {
    throw new Error("Fontshare did not return a font address.");
  }
  const font = await download(new URL(url, STYLESHEET));
  mkdirSync("public/fonts", { recursive: true });
  writeFileSync(TARGET, Buffer.from(await font.arrayBuffer()));
  console.log("Downloaded Satoshi from Fontshare.");
}
