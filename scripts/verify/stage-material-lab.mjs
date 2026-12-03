// Stage only the source and licensed assets needed for the standalone tablet page.
import {cp, mkdir, readdir, writeFile} from "node:fs/promises";
import {resolve, join} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../../",import.meta.url));
if(!process.argv[2]) throw Error("Provide an empty staging directory.");
const target=resolve(process.argv[2]);
await mkdir(target,{recursive:true});
if((await readdir(target)).length) throw Error("The staging directory must be empty.");
async function copy(from,to=from){
  await mkdir(resolve(target,to,".."),{recursive:true});
  await cp(join(root,from),join(target,to),{recursive:true});
}
for(const file of ["package.json","package-lock.json","src/lab","docs/ASSET-LICENSES.md",
  "public/assets/models/driving-sedan.glb","public/assets/textures/gangnam-reflections.hdr",
  "public/assets/textures/pavement","public/assets/textures/facades/concrete"])await copy(file);
for(const name of ["FacadeSurfaceMaps","GraphicsQuality","PavementTextures"]) await copy("src/rendering/"+name+".ts");
await copy("sites/gangnam-material-lab/.openai",".openai");
await copy("lab.html","index.html");
await writeFile(join(target,".gitignore"),"node_modules\ndist/\n");
