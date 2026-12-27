// Prueft nach dem Upload, ob der Server genau den gebauten Frontend-Stand ausliefert.
// Aufruf: node tools/deploy/verify-live.cjs <dist-ordner> <basis-adresse>
// Massstab ist die hashTable der lokalen ngsw.json: jede Datei darin wird vom Server
// geholt und per SHA1 verglichen. Exit 1, sobald eine fehlt oder abweicht.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const PARALLEL_REQUESTS = 8;
const ATTEMPTS = 2;
const TIMEOUT_MS = 30000;
const PROGRESS_STEP = 25;

async function download(url) {
    let lastError;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
        try {
            const response = await fetch(url, {
                headers: { 'Cache-Control': 'no-cache' },
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return Buffer.from(await response.arrayBuffer());
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError;
}

async function findProblem(baseUrl, path, expectedHash) {
    try {
        const content = await download(new URL(path.replace(/^\//, ''), baseUrl));
        if (createHash('sha1').update(content).digest('hex') !== expectedHash) {
            return `${path}  weicht ab`;
        }
        return null;
    } catch (error) {
        return `${path}  nicht abrufbar: ${error.message}`;
    }
}

async function main() {
    const [distFolder, publicUrl] = process.argv.slice(2);
    if (!distFolder || !publicUrl) {
        throw new Error('Aufruf: node verify-live.cjs <dist-ordner> <basis-adresse>');
    }
    const baseUrl = `${publicUrl.replace(/\/+$/, '')}/`;
    const manifest = JSON.parse(readFileSync(join(distFolder, 'ngsw.json'), 'utf8'));
    const pending = Object.entries(manifest.hashTable);
    const total = pending.length;
    const problems = [];
    let done = 0;

    async function worker() {
        while (pending.length > 0) {
            const [path, expectedHash] = pending.shift();
            const problem = await findProblem(baseUrl, path, expectedHash);
            if (problem) {
                problems.push(problem);
            }
            done += 1;
            if (done % PROGRESS_STEP === 0 || done === total) {
                console.log(`[${done}/${total}] Server mit Build vergleichen`);
            }
        }
    }

    await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));

    const liveManifest = JSON.parse((await download(new URL('ngsw.json', baseUrl))).toString('utf8'));
    if (liveManifest.timestamp !== manifest.timestamp) {
        problems.push('/ngsw.json  stammt aus einem anderen Build');
    }

    if (problems.length > 0) {
        console.error(`${problems.length} Abweichungen auf ${baseUrl}:`);
        console.error(problems.sort().join('\n'));
        process.exitCode = 1;
    } else {
        console.log(`Alle ${total} Dateien auf ${baseUrl} entsprechen dem Build.`);
    }
}

main().catch((error) => {
    console.error(`Live-Pruefung abgebrochen: ${error.message}`);
    process.exitCode = 1;
});
