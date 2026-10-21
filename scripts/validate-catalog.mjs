import { readFile } from 'node:fs/promises';

const url = new URL('../dist/content/catalog.json', import.meta.url);
const catalog = JSON.parse(await readFile(url, 'utf8'));
const seen = new Set();
const fail = message => { throw new Error(`Invalid course catalog: ${message}`); };
if (catalog.schemaVersion !== 1) fail('schemaVersion must be 1');
if (!Array.isArray(catalog.products) || !catalog.products.length) fail('products must be a non-empty array');
for (const product of catalog.products) {
  for (const key of ['id', 'title', 'cefr']) if (!product[key]) fail(`${product.id || 'product'} is missing ${key}`);
  if (seen.has(product.id)) fail(`duplicate id ${product.id}`);
  seen.add(product.id);
  if (!Array.isArray(product.sections) || !product.sections.length) fail(`${product.id} has no sections`);
  for (const section of product.sections) {
    if (!section.id || !Array.isArray(section.units)) fail(`${product.id} has an invalid section`);
    if (seen.has(section.id)) fail(`duplicate id ${section.id}`);
    seen.add(section.id);
    for (const unit of section.units) {
      if (!unit.id || !unit.title || !Number.isInteger(unit.order)) fail(`${section.id} has an invalid unit`);
      if (seen.has(unit.id)) fail(`duplicate id ${unit.id}`);
      seen.add(unit.id);
    }
  }
}
console.log(`PASS: ${catalog.products.length} products, ${[...seen].length} stable catalog ids`);
