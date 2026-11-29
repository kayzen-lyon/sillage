// Garde-fou : la balise minifiée doit peser 2 048 octets au plus une fois compressée (gzip).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const LIMITE = 2048;
const octets = gzipSync(readFileSync("dist/s.js")).length;
console.log(`dist/s.js : ${octets} octets en gzip (limite ${LIMITE}).`);
if (octets > LIMITE) {
  console.error("La balise dépasse la limite de poids.");
  process.exit(1);
}
