/**
 * Prepara el transbordador para la web a partir de los GLB de NASA 3D Resources
 * (https://github.com/nasa/NASA-3D-Resources):
 *   1. Une orbitador (Space Shuttle D), motores, tanque externo y SRB en UN solo GLB.
 *      Cada pieza queda como un nodo raíz con nombre: Orbiter, Engines, ExternalTank, SRB.
 *   2. Tapa el logo de NASA (no es de dominio público) en las texturas del ala y los costados.
 *   3. Poda datos sin uso (texturas JPEG duplicadas, etc.), deduplica y suelda vértices.
 *   4. Texturas a WebP y geometría con meshopt (su decodificador viene en el bundle de
 *      three; el de Draco que usa drei se descarga de un CDN, por eso no lo usamos).
 *
 * Uso:
 *   node scripts/prepare-shuttle.mjs <carpeta-con-los-glb-originales> public/models/shuttle.glb
 * Archivos esperados en la carpeta: shuttle-d.glb, shuttle-d-eng.glb, external-tank.glb, srb.glb
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from "@gltf-transform/extensions";
import { dedup, mergeDocuments, meshopt, prune, textureCompress, unpartition, weld } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import { MeshoptEncoder } from "meshoptimizer";
import { createRequire } from "node:module";
import path from "node:path";

// Usamos el MISMO sharp que gltf-transform: Next trae otra versión y dos libvips
// distintas en un mismo proceso chocan ("colourspace: parameter space not set").
const fromFunctions = createRequire(import.meta.url).resolve("@gltf-transform/functions");
const sharp = createRequire(createRequire(fromFunctions).resolve("ndarray-pixels"))("sharp");

const [, , srcDir, outFile] = process.argv;
if (!srcDir || !outFile) {
  console.error("Uso: node scripts/prepare-shuttle.mjs <carpeta-originales> <salida.glb>");
  process.exit(1);
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "draco3d.decoder": await draco3d.createDecoderModule(),
    "meshopt.encoder": MeshoptEncoder,
  });

/* ── Parches para tapar logos ───────────────────────────────────────
 * Copiamos un rectángulo limpio (src) sobre el logo (dst), con bordes suavizados.
 * Coordenadas en píxeles de la textura original. */
const PATCHES = {
  wingtop: [{ dst: [30, 124, 80, 84], src: [108, 156] }],
  "side-stb": [{ dst: [84, 40, 28, 21], src: [84, 20] }],
  "side-prt": [{ dst: [87, 40, 26, 21], src: [87, 20] }],
};

async function patchImage(bytes, patches) {
  // gltf-transform devuelve Uint8Array; sharp lo tomaría como píxeles crudos. Buffer = archivo codificado.
  const image = Buffer.from(bytes);
  let img = sharp(image);
  const composites = [];
  for (const { dst, src } of patches) {
    const [x, y, w, h] = dst;
    const clean = await sharp(image)
      .ensureAlpha()
      .extract({ left: src[0], top: src[1], width: w, height: h })
      .raw()
      .toBuffer();
    // Máscara con bordes suaves (elipse difuminada) para que no se note la costura.
    const mask = await sharp(
      Buffer.from(
        `<svg width="${w}" height="${h}"><defs><filter id="b"><feGaussianBlur stdDeviation="${Math.min(w, h) * 0.05}"/></filter></defs>` +
          `<rect x="${w * 0.06}" y="${h * 0.06}" width="${w * 0.88}" height="${h * 0.88}" rx="${Math.min(w, h) * 0.25}" fill="white" filter="url(#b)"/></svg>`,
      ),
    )
      .resize(w, h)
      .extractChannel(3) // el alfa del SVG = la forma difuminada
      .raw()
      .toBuffer();
    // Aplicamos la máscara al canal alfa del parche.
    for (let i = 0; i < w * h; i++) clean[i * 4 + 3] = mask[i];
    composites.push({ input: clean, raw: { width: w, height: h, channels: 4 }, left: x, top: y });
  }
  img = img.composite(composites);
  return img.png().toBuffer();
}

async function load(file, rootName) {
  const doc = await io.read(path.join(srcDir, file));
  // Quitamos Draco del documento de entrada (la geometría ya está decodificada en memoria).
  doc.createExtension(KHRDracoMeshCompression).dispose();
  // Envolvemos la escena en un nodo raíz con nombre para encontrarlo desde el código.
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const root = doc.createNode(rootName);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    root.addChild(child);
  }
  scene.addChild(root);
  return doc;
}

const doc = await load("shuttle-d.glb", "Orbiter");

// Logos fuera.
for (const tex of doc.getRoot().listTextures()) {
  const patches = PATCHES[tex.getName()];
  const used = tex.listParents().some((p) => p.propertyType === "Material");
  if (!patches || !used) continue;
  tex.setImage(await patchImage(tex.getImage(), patches)).setMimeType("image/png");
  console.log("logo tapado en", tex.getName());
}

// Unimos las demás piezas en el mismo documento, dentro de la misma escena.
const mainScene = doc.getRoot().listScenes()[0];
for (const [file, name] of [
  ["shuttle-d-eng.glb", "Engines"],
  ["external-tank.glb", "ExternalTank"],
  ["srb.glb", "SRB"],
]) {
  const part = await load(file, name);
  const map = mergeDocuments(doc, part);
  for (const scene of part.getRoot().listScenes()) {
    const merged = map.get(scene);
    for (const child of merged.listChildren()) {
      merged.removeChild(child);
      mainScene.addChild(child);
    }
    merged.dispose();
  }
}
doc.getRoot().setDefaultScene(mainScene);

await doc.transform(
  prune(),
  dedup(),
  weld(),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 85, resize: [1024, 4096] }),
  meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  unpartition(), // un GLB solo admite un buffer: fusionamos los de cada pieza
);

await io.write(outFile, doc);
console.log("listo:", outFile);
