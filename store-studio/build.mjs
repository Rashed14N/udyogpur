import { rolldown } from 'rolldown';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryFile = path.join(__dirname, 'src', 'app.js');
const templateFile = path.join(__dirname, 'src', 'template.html');
const outFile = path.join(__dirname, 'index.html');

async function build() {
  const start = Date.now();
  const bundle = await rolldown({
    input: entryFile,
    resolve: {
      modules: [path.join(rootDir, 'node_modules'), 'node_modules'],
    },
    onwarn(warning, defaultHandler) {
      if (warning.code === 'CIRCULAR_DEPENDENCY') return;
      defaultHandler(warning);
    },
  });

  const { output } = await bundle.generate({
    format: 'iife',
    name: 'StoreStudioApp',
    minify: true,
    codeSplitting: false,
  });

  await bundle.close();

  const jsChunk = output.find((chunk) => chunk.type === 'chunk');
  if (!jsChunk) {
    throw new Error('Failed to generate JS bundle chunk.');
  }

  // Safely escape </script so the HTML parser never prematurely closes the tag.
  const safeJs = jsChunk.code.replace(/<\/script/gi, '<\\/script');

  const template = await readFile(templateFile, 'utf8');
  if (!template.includes('/*__INLINE_SCRIPT__*/')) {
    throw new Error('Template missing /*__INLINE_SCRIPT__*/ placeholder.');
  }

  const finalHtml = template.replace('/*__INLINE_SCRIPT__*/', () => safeJs);
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, finalHtml, 'utf8');

  const kb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${path.relative(rootDir, outFile)} (${kb} KB) in ${Date.now() - start} ms`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
