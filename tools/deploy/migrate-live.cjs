// Wird vom Gesamtdeploy im CI-Modus vor dem Frontend-Upload aufgerufen.
// Alle SQL-Dateien des gebauten Backends muessen vom geschuetzten Endpunkt
// als registriert/applied bestaetigt sein; keine Tokens in Argumenten/Logs.
const { readdirSync } = require('node:fs');
const { join } = require('node:path');

async function json(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(180000),
    });
    if (!response.ok) {
        throw new Error(`${url.pathname}: HTTP ${response.status}`);
    }
    try {
        return await response.json();
    } catch {
        throw new Error(`${url.pathname}: keine gueltige JSON-Antwort`);
    }
}

async function main() {
    const token = process.env.MIGRATE_TOKEN;
    if (process.env.QUESTORIA_CI_DEPLOY !== '1' || !token) {
        throw new Error('Nur im freigegebenen CI-Gesamtdeploy mit MIGRATE_TOKEN verwenden.');
    }
    const base = new URL(process.env.PUBLIC_BASE_URL);
    if (base.origin !== 'https://questoria.info' || base.pathname !== '/' ||
        base.username || base.password || base.search || base.hash ||
        process.env.API_URL_SEGMENT !== 'api') {
        throw new Error('Falsches Produktionsziel.');
    }
    const directory = join(__dirname, '../../backend/src/Migrations/sql');
    const expected = readdirSync(directory).filter(name => name.endsWith('.sql')).sort();
    if (!expected.length) {
        throw new Error('Der bereitgestellte Backend-Build enthaelt keine SQL-Migrationen.');
    }

    const report = await json(new URL('api/migrate', base), {
        method: 'POST',
        headers: { 'X-Migrate-Token': token, 'Cache-Control': 'no-cache' },
    });
    if (!Array.isArray(report.results) ||
        report.results.length !== expected.length ||
        report.results.some(entry => !entry || typeof entry.migration !== 'string' ||
            !['applied', 'skip (already applied)'].includes(entry.status))) {
        throw new Error('Der Migrationslauf hat nicht alle SQL-Dateien bestaetigt.');
    }
    const actual = report.results.map(entry => entry.migration).sort();
    if (actual.some((name, i) => name !== expected[i])) {
        throw new Error('Der Server hat andere Migrationen als der gebaute Stand bestaetigt.');
    }
    const applied = report.results.filter(entry => entry.status === 'applied').length;
    console.log(`Migrationen: ${actual.length} bestaetigt, ${applied} in diesem Aufruf angewendet.`);

    const health = await json(new URL('api/health', base), {
        headers: { 'Cache-Control': 'no-cache' },
    });
    if (health.status !== 'ok' || health.db_connected !== true ||
        typeof health.php_version !== 'string' || !health.php_version.startsWith('8.5.')) {
        throw new Error('Backend-Gesundheit oder Datenbankverbindung nicht bestaetigt.');
    }
    console.log('Backend und Datenbank erreichbar; Frontend-Upload freigegeben.');
}

main().catch(error => {
    // Weder Antwortkoerper noch Request-Header ausgeben.
    console.error(`Backend-Freigabe fehlgeschlagen: ${error.message}`);
    process.exitCode = 1;
});
