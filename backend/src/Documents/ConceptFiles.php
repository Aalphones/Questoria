<?php

declare(strict_types=1);

namespace App\Documents;

use App\Auth\Audit;
use App\Auth\McpAuth;
use App\Auth\Scopes;
use App\Authoring\AssetUploads;
use App\Authoring\AssetValidator;
use App\Authoring\DraftError;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Middleware\JwtAuthMiddleware;
use App\Services\ContentFileService;
use DomainException;
use PDO;
use Throwable;

/** Bilder, Töne und 3D-Modelle eines Konzepts, abgelegt außerhalb des Webroots und im Speicherkontingent des Kontos. */
final readonly class ConceptFiles
{
    public const ADDRESS_SECONDS = 600;
    public const MAX_BYTES = 20971520;
    private const ROOT = __DIR__ . '/../../storage/concepts/';
    private const PER_CONCEPT = 30;
    private const TOKEN_PURPOSE = 'concept-file';
    // SVG fehlt bewusst. Die Rolle bestimmt nur die Größengrenze, für alle Töne gilt dieselbe.
    public const ROLES = [
        'image/png' => 'illustration', 'image/jpeg' => 'illustration', 'image/webp' => 'illustration',
        'audio/mpeg' => 'sfx', 'audio/ogg' => 'sfx', 'audio/wav' => 'sfx',
        'model/gltf-binary' => 'model',
    ];
    private const EXTENSIONS = [
        'image/png' => 'png', 'image/webp' => 'webp',
        'audio/mpeg' => 'mp3', 'audio/ogg' => 'ogg', 'audio/wav' => 'wav',
        'model/gltf-binary' => 'glb',
    ];
    private const COLUMNS = "file_id, name, mime, bytes, origin, license, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at";

    private Documents $documents;

    public function __construct(private int $accountId)
    {
        $this->documents = new Documents($accountId);
    }

    public function list(string $concept): array
    {
        $this->documents->readableConcept($concept);
        return $this->documents->query(
            'SELECT ' . self::COLUMNS . " FROM document_files WHERE document_id = ? AND status = 'ready' ORDER BY created_at, file_id",
            [$concept],
        )->fetchAll();
    }

    /** Prüft und speichert vollständig vorliegende Bytes. Ohne `$mime` gilt der am Inhalt erkannte Typ. */
    public function store(string $concept, string $name, string $bytes, ?string $mime = null, ?string $origin = null, ?string $license = null): array
    {
        $this->documents->ownConcept($concept);
        $details = self::details($name, $origin, $license);
        $checked = self::check($bytes, $mime ?? AssetValidator::detect($bytes));
        $file = self::newId($checked['mime']);
        $this->place($concept, $file, $checked, function () use ($concept, $file, $checked, $details): void {
            $this->documents->query(
                "INSERT INTO document_files (file_id, document_id, name, origin, license, mime, bytes, sha256, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, UNHEX(?), 'ready', UTC_TIMESTAMP())",
                [$file, $concept, ...$details, $checked['mime'], strlen($checked['bytes']), hash('sha256', $checked['bytes'])],
            );
        });
        return $this->find($concept, $file);
    }

    /** Merkt Platz vor und liefert eine Einmaladresse. Der PUT darauf prüft und speichert ohne weiteren Aufruf. */
    public function reserve(array $grant, string $concept, string $name, string $mime, int $bytes, ?string $origin, ?string $license): array
    {
        $details = self::details($name, $origin, $license);
        $max = AssetValidator::limit(self::role($mime), $mime);
        if ($bytes > $max) {
            throw self::tooLarge($max);
        }
        $this->documents->query("DELETE FROM document_files WHERE status = 'pending' AND created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY", []);
        $file = self::newId(str_starts_with($mime, 'image/') ? AssetValidator::storedImageMime() : $mime);
        $url = $this->documents->locked(function () use ($grant, $concept, $file, $mime, $bytes, $details): string {
            $this->documents->ownConcept($concept);
            $this->requireRoom($concept, $file, $bytes);
            $key = (new McpAuth(Connection::pdo()))->issue($grant, 'upload', 'concept:write', self::ADDRESS_SECONDS);
            $this->documents->query(
                "INSERT INTO document_files (file_id, document_id, name, origin, license, mime, bytes, token_hash, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', UTC_TIMESTAMP())",
                [$file, $concept, ...$details, $mime, $bytes, hash('sha256', $key)],
            );
            return self::address('/upload/concept/' . $key);
        });
        return [
            'concept_id' => $concept, 'file_id' => $file, 'status' => 'pending', 'mime' => $mime, 'bytes' => $bytes,
            'url' => $url, 'expires_in' => self::ADDRESS_SECONDS,
        ];
    }

    /**
     * Nimmt den PUT auf eine Einmaladresse entgegen. Sie ist bereits verbraucht, ein Fehlschlag gibt den Platz frei.
     *
     * @param array{file_id: string, document_id: string, mime: string, bytes: int} $upload aus `McpAuth::consumeConceptUpload`
     */
    public function receive(array $upload): array
    {
        $file = $upload['file_id'];
        $concept = $upload['document_id'];
        try {
            $bytes = (string) file_get_contents('php://input', false, null, 0, $upload['bytes'] + 1);
            if (strlen($bytes) !== $upload['bytes']) {
                throw strlen($bytes) > $upload['bytes'] ? self::tooLarge($upload['bytes']) : new DraftError('incomplete_upload', '/bytes');
            }
            $checked = self::check($bytes, $upload['mime']);
            $this->place($concept, $file, $checked, function () use ($file, $checked): void {
                $update = $this->documents->query(
                    "UPDATE document_files SET mime = ?, bytes = ?, sha256 = UNHEX(?), token_hash = NULL, status = 'ready'
                     WHERE file_id = ? AND status = 'pending'",
                    [$checked['mime'], strlen($checked['bytes']), hash('sha256', $checked['bytes']), $file],
                );
                if (!$update->rowCount()) {
                    throw new DraftError('expired_upload', '/file_id');
                }
            });
        } catch (Throwable $error) {
            $this->documents->query("DELETE FROM document_files WHERE file_id = ? AND status = 'pending'", [$file]);
            throw $error;
        }
        return $this->find($concept, $file);
    }

    /** Datensatz und Datei entstehen gemeinsam: Scheitert der Commit, verschwindet die Datei wieder. */
    private function place(string $concept, string $file, array $checked, callable $record): void
    {
        $isWritten = false;
        try {
            $this->documents->locked(function () use ($concept, $file, $checked, $record, &$isWritten): void {
                $this->documents->ownConcept($concept);
                $this->requireRoom($concept, $file, strlen($checked['bytes']));
                $record();
                AssetUploads::write(self::ROOT . $file, $checked['bytes']);
                $isWritten = true;
            });
        } catch (Throwable $error) {
            if ($isWritten) {
                self::remove([$file]);
            }
            throw $error;
        }
    }

    private function requireRoom(string $concept, string $file, int $bytes): void
    {
        $count = $this->documents->query(
            "SELECT COUNT(*) FROM document_files WHERE document_id = ? AND file_id <> ?
             AND (status = 'ready' OR created_at > UTC_TIMESTAMP() - INTERVAL ? SECOND)",
            [$concept, $file, self::ADDRESS_SECONDS],
        )->fetchColumn();
        if ($count >= self::PER_CONCEPT) {
            throw new DraftError('limit_reached', '/concept_id', hint: 'Höchstens ' . self::PER_CONCEPT . ' Dateien je Konzept. Nicht mehr benötigte im Browser entfernen.');
        }
        if ($bytes > AssetUploads::remaining($this->accountId, $file)) {
            throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes', hint: 'Der Speicher dieses Kontos reicht nicht aus.');
        }
    }

    public function find(string $concept, string $file): array
    {
        $this->documents->readableConcept($concept);
        // Die Musterprüfung hält auch nachgestellte Leerzeichen ab, die MySQL beim Vergleich ignoriert.
        $row = preg_match('/^[a-f0-9]{32}\.[a-z0-9]{3,4}$/D', $file) ? $this->documents->query(
            'SELECT ' . self::COLUMNS . " FROM document_files WHERE document_id = ? AND file_id = ? AND status = 'ready'",
            [$concept, $file],
        )->fetch() : false;
        return $row ?: throw new DomainException('not_found');
    }

    public function bytes(array $file): string
    {
        $bytes = @file_get_contents(self::ROOT . $file['file_id']);
        return $bytes === false ? throw new DomainException('not_found') : $bytes;
    }

    /** Leseadresse für Clients ohne Sitzung. */
    public function readAddress(string $concept, string $file): string
    {
        $this->find($concept, $file);
        return self::address('/concept-files/' . JwtAuthMiddleware::fromEnvironment()->issue([
            'purpose' => self::TOKEN_PURPOSE, 'account' => $this->accountId, 'concept' => $concept, 'file' => $file,
            'exp' => time() + self::ADDRESS_SECONDS,
        ]));
    }

    /**
     * Löst eine Leseadresse auf. Das Recht am Konzept und die Kontosperre gelten zum Zeitpunkt des Abrufs.
     *
     * @return array{0: array, 1: string} Metadaten und Inhalt
     */
    public static function open(string $token): array
    {
        try {
            $claims = JwtAuthMiddleware::fromEnvironment()->verify($token);
        } catch (ApiException $error) {
            throw $error->statusCode() === 401 ? new DomainException('not_found') : $error;
        }
        // Mit demselben Schlüssel sind auch Sitzungen signiert.
        if (($claims['purpose'] ?? null) !== self::TOKEN_PURPOSE) {
            throw new DomainException('not_found');
        }
        $files = new self($claims['account']);
        // Die Adresse entsteht nur über MCP und verliert mit dem Leserecht des Kontos sofort ihre Wirkung.
        if (!Scopes::allowed($claims['account'], ['concept:read'])) {
            throw new DomainException('not_found');
        }
        $file = $files->find($claims['concept'], $claims['file']);
        return [$file, $files->bytes($file)];
    }

    /** Die Sandbox verhindert, dass eine geöffnete Datei als Seite dieser Domain läuft. */
    public static function send(array $file, string $bytes): never
    {
        header("Content-Security-Policy: default-src 'none'; sandbox");
        header("Content-Disposition: inline; filename=\"{$file['file_id']}\"; filename*=UTF-8''" . rawurlencode($file['name']));
        (new ContentFileService())->deliver($file['file_id'], $bytes, $file['mime']);
    }

    public function delete(string $concept, string $file): void
    {
        $this->documents->locked(function () use ($concept, $file): void {
            $this->documents->ownConcept($concept);
            $this->find($concept, $file);
            $this->documents->query('DELETE FROM document_files WHERE file_id = ?', [$file]);
            (new Audit(Connection::pdo()))->record($this->accountId, 'concept.file_delete', $concept . '/' . $file);
        });
        self::remove([$file]);
    }

    /** @return list<string> alle Konzeptdateien eines Kontos, vor dem Löschen des Kontos abzufragen */
    public static function ownedBy(int $account): array
    {
        return (new Documents($account))->query(
            'SELECT f.file_id FROM document_files f JOIN documents d ON d.document_id = f.document_id WHERE d.owner_id = ?',
            [$account],
        )->fetchAll(PDO::FETCH_COLUMN);
    }

    /** @param list<string> $files */
    public static function remove(array $files): void
    {
        foreach ($files as $file) {
            $path = self::ROOT . $file;
            if (is_file($path) && !@unlink($path)) {
                error_log('Konzeptdatei konnte nicht gelöscht werden');
            }
        }
    }

    private static function check(string $bytes, string $mime): array
    {
        return AssetValidator::check($bytes, $mime, self::role($mime));
    }

    private static function role(string $mime): string
    {
        return self::ROLES[$mime] ?? throw new DraftError('invalid_mime', '/mime', hint: 'Erlaubt sind PNG, JPEG, WebP, MP3, OGG, WAV und GLB.');
    }

    private static function tooLarge(int $max): DraftError
    {
        return new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes', hint: "Die Datei ist größer als $max Bytes.");
    }

    private static function newId(string $storedMime): string
    {
        return bin2hex(random_bytes(16)) . '.' . self::EXTENSIONS[$storedMime];
    }

    private static function address(string $path): string
    {
        return rtrim($_ENV['MCP_ISSUER'], '/') . $path;
    }

    /** @return array{0: string, 1: ?string, 2: ?string} Name, Herkunft, Lizenz */
    private static function details(string $name, ?string $origin, ?string $license): array
    {
        $name = trim($name);
        if ($name === '' || mb_strlen($name) > 200 || preg_match('~[\p{Cc}/\\\\]~u', $name) !== 0) {
            throw new DraftError('invalid_name', '/name', hint: 'Einen Dateinamen mit 1 bis 200 Zeichen ohne Schrägstrich angeben.');
        }
        foreach (['origin' => $origin, 'license' => $license] as $field => $value) {
            if ($value !== null && mb_strlen($value) > 2000) {
                throw new DraftError('invalid_metadata', '/' . $field, hint: 'Höchstens 2000 Zeichen angeben.');
            }
        }
        return [$name, $origin, $license];
    }
}
