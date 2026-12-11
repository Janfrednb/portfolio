// Extrae las texturas usadas de un GLB a una carpeta (para revisarlas).
// Uso: node scripts/dump-textures.mjs <entrada.glb> <carpeta-salida>
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import draco3d from "draco3dgltf";
import { MeshoptDecoder } from "meshoptimizer";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [, , input, outDir] = process.argv;
if (!input || !outDir) {
  console.error("Uso: node scripts/dump-textures.mjs <entrada.glb> <carpeta-salida>");
  process.exit(1);
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "draco3d.decoder": await draco3d.createDecoderModule(),
    "meshopt.decoder": MeshoptDecoder,
  });
await MeshoptDecoder.ready;
const doc = await io.read(input);
await mkdir(outDir, { recursive: true });

for (const tex of doc.getRoot().listTextures()) {
  const used = tex.listParents().some((p) => p.propertyType === "Material");
  if (!used) continue;
  const ext = tex.getMimeType().split("/")[1];
  const file = path.join(outDir, `${tex.getName() || "tex"}.${ext}`);
  await writeFile(file, tex.getImage());
  console.log(file, tex.getSize()?.join("x"));
}
