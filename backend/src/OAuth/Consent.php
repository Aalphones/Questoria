<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Exceptions\ApiException;
use App\Services\AuthService;
use PDO;

final readonly class Consent
{
    private OAuthRepository $repository;

    public function __construct(private PDO $pdo, private string $issuer)
    {
        $this->repository = new OAuthRepository($pdo);
    }

    public function begin(array $query): never
    {
        $clientId = $query['client_id'] ?? '';
        $redirect = $query['redirect_uri'] ?? '';
        $name = (new ClientRegistry($this->pdo))->validate($clientId, $redirect);
        $challenge = $query['code_challenge'] ?? '';
        if (($query['response_type'] ?? '') !== 'code' || ($query['code_challenge_method'] ?? '') !== 'S256'
            || !preg_match('/^[A-Za-z0-9_-]{43}$/D', $challenge) || strlen($query['state'] ?? '') > 500) {
            throw new OAuthError('invalid_request', 'Code mit PKCE S256 erforderlich.');
        }
        $requested = preg_split('/\s+/', trim($query['scope'] ?? implode(' ', Scopes::available())));
        if (array_diff($requested, [...Scopes::available(), 'offline_access']) || !array_intersect(Scopes::available(), $requested)) {
            throw new OAuthError('invalid_scope', 'Diese Rechte sind hier nicht verfügbar.');
        }
        $scope = implode(' ', array_diff(array_unique($requested), ['offline_access']));
        $id = bin2hex(random_bytes(16));
        $this->repository->deleteStale();
        $this->repository->insertRequest([
            'client_id' => $clientId, 'redirect_uri' => $redirect, 'challenge' => $challenge,
            'request_id' => $id, 'state' => $query['state'] ?? null, 'scope' => $scope,
            'resource' => $this->issuer . '/mcp', 'expires_seconds' => 600,
        ]);
        $this->page($id, $name, $redirect, <<<'HTML'
            <p><label>Name oder E-Mail <input type="text" name="login" autocomplete="username" required></label></p>
            <p><label>Passwort <input type="password" name="password" autocomplete="current-password" required></label></p>
            <button name="decision" value="login">Anmelden und Zugriff prüfen</button>
            HTML);
    }

    private function page(string $id, string $name, string $redirect, string $fields): never
    {
        setcookie('qst_consent', $id, [
            'path' => '/oauth/authorize', 'secure' => str_starts_with($this->issuer, 'https:'),
            'httponly' => true, 'samesite' => 'Lax', 'expires' => time() + 600,
        ]);
        header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
        header('Referrer-Policy: same-origin');
        header('Content-Type: text/html; charset=utf-8');
        $name = htmlspecialchars($name);
        $redirect = htmlspecialchars($redirect);
        echo <<<HTML
            <!doctype html><html lang="de"><meta charset="utf-8"><title>Questoria – Verbindung erlauben</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <h1>Questoria verbinden</h1>
            <p>App: <strong><bdi>$name</bdi></strong></p>
            <p>Prüfe das Ziel vor der Freigabe: <bdi>$redirect</bdi></p>
            <form method="post" action="/oauth/authorize">
            <input type="hidden" name="request_id" value="$id">
            $fields
            <button name="decision" value="deny" formnovalidate>Ablehnen</button></form></html>
            HTML;
        exit;
    }

    /** Chat-Apps fordern beim Neuverbinden nur die Rechte vom ersten Mal an. Deshalb zählt das Konto, nicht die Anfrage. */
    private function offered(int $user): array
    {
        $offered = Scopes::allowed($user, Scopes::available());
        if (!$offered) {
            throw new OAuthError('access_denied', 'Dieses Konto darf nur spielen.', 403);
        }

        return $offered;
    }

    private function choose(array $row, int $user, string $id): never
    {
        $available = $this->offered($user);
        $name = (new ClientRegistry($this->pdo))->validate($row['client_id'], $row['redirect_uri']);
        $fields = '<p>Mit deiner Zustimmung darf die App sofort alle aufgeführten Aktionen ausführen. '
            . 'Im Profil unter „Verbundene Apps“ kannst du einzelne Rechte später ausschalten.</p><ul>';
        foreach ($available as $scope) {
            $label = match ($scope) {
                Scopes::READ => 'Freigegebene Inhalte und eigene Entwürfe lesen',
                'draft:write' => 'Eigene Welten anlegen und Entwürfe ändern',
                'assets:write' => 'Medien für eigene Entwürfe hochladen, importieren und beauftragen',
                'jobs:work' => 'Aufträge dieses Kontos abholen, abschließen und als gescheitert melden',
                'preview:read' => 'Vorschauen lesen',
                'release:submit' => 'Eigene Entwürfe zur Prüfung einreichen',
                'release:publish' => 'Eingereichte Versionen für Spieler veröffentlichen',
                'release:rollback' => 'Zwischen veröffentlichten Versionen wechseln',
                'world:share' => 'Eigene Welten mit anderen Konten teilen und Freigaben ansehen',
                'world:share:revoke' => 'Freigaben eigener Welten widerrufen',
                'community:publish' => 'Eigene Welten für alle angemeldeten Konten sichtbar oder wieder privat stellen',
                'contribution:create' => 'Beiträge zu fremden Welten anlegen, die Beiträge erlauben',
                'contribution:submit' => 'Eigene Beiträge beim Owner einreichen und zurückziehen',
                'contribution:review' => 'Beiträge zu eigenen Welten ansehen und annehmen, ablehnen oder Änderungen anfordern',
                'contribution:merge' => 'Angenommene Beiträge in Entwürfe eigener Welten übernehmen',
                'concept:read' => 'Eigene Spielkonzepte und ihre Dateien lesen',
                'concept:write' => 'Eigene Spielkonzepte anlegen, ändern und Dateien hinzufügen',
                'guide:propose' => 'Änderungen an den gemeinsamen Leitfäden vorschlagen und eigene Vorschläge ansehen',
                'world:report' => 'Spielbare Welten dem Betreiber melden',
                'moderation:decide' => 'Über Meldungen entscheiden',
                'development:read' => 'Vorhaben zur Weiterentwicklung und ihren Stand lesen',
                'development:propose' => 'Vorhaben zur Weiterentwicklung vorschlagen und eigene Vorschläge ändern',
                'development:work' => 'Vorhaben zur Weiterentwicklung abholen und bearbeiten',
                'development:approve' => 'Vorhaben zur Weiterentwicklung freigeben, ablehnen und abnehmen',
                'users:manage' => 'Nutzer anlegen, ändern, sperren und löschen',
                'guide:manage' => 'Leitfäden ändern und über Vorschläge dazu entscheiden',
                Scopes::LEARNING_READ => 'Lernergebnisse und Aufgabensätze lesen',
                Scopes::LEARNING_WRITE => 'Aufgabensätze und Lernziele ändern',
            };
            $fields .= "<li>$label</li>";
        }
        $fields .= '</ul><input type="hidden" name="reviewed" value="' . htmlspecialchars(implode(' ', $available)) . '">'
            . '<button name="decision" value="allow">Zugriff erlauben</button>';
        $this->page($id, $name, $row['redirect_uri'], $fields);
    }

    public function decide(array $form): never
    {
        $id = $form['request_id'] ?? '';
        $row = $this->repository->findRequest($id);
        if (!$row || !hash_equals($_COOKIE['qst_consent'] ?? '', $id) || $row['request_id'] !== $id
            || !$row['not_expired'] || $row['status'] !== OAuthRepository::STATUS_PENDING) {
            throw new OAuthError('invalid_request', 'Anfrage ungültig oder abgelaufen.');
        }
        $result = ['state' => $row['state'], 'iss' => $this->issuer];
        $decision = $form['decision'] ?? '';
        if ($decision === 'login' && $row['user_id'] === null) {
            // Nach der Anmeldung sind Formular und Cookie des ersten Schritts ungültig.
            $nextId = bin2hex(random_bytes(16));
            try {
                $login = (new AuthService())->login(
                    $form['login'] ?? $form['email'] ?? '',
                    $form['password'] ?? '',
                    fn (int $user) => $this->repository->bindUser($row, $user, $nextId),
                );
            } catch (ApiException $error) {
                if (in_array($error->statusCode(), [403, 429], true)) {
                    throw new OAuthError('access_denied', $error->getMessage(), $error->statusCode());
                }
                throw new OAuthError('access_denied', 'Anmeldung fehlgeschlagen.', 401);
            }
            $this->choose($row, $login['user']['id'], $nextId);
        }
        if ($decision === 'allow' && $row['user_id'] !== null) {
            $user = (int) $row['user_id'];
            $granted = $this->offered($user);
            if (($form['reviewed'] ?? null) !== implode(' ', $granted)) {
                $this->choose($row, $user, $id);
            }
            $code = bin2hex(random_bytes(32));
            $this->pdo->beginTransaction();
            $success = $this->repository->transition(
                (int) $row['id'],
                OAuthRepository::STATUS_PENDING,
                OAuthRepository::STATUS_APPROVED,
                hash('sha256', $code),
                bin2hex(random_bytes(16)),
                60,
                implode(' ', $granted),
                $user,
            );
            if ($success) {
                (new Audit($this->pdo))->record($user, 'oauth.consent', 'client:' . $row['client_id']);
            }
            $this->pdo->commit();
            $result['code'] = $code;
        } else {
            $success = $this->repository->transition((int) $row['id'], OAuthRepository::STATUS_PENDING, OAuthRepository::STATUS_DENIED);
            $result['error'] = 'access_denied';
        }
        if (!$success) {
            throw new OAuthError('invalid_request', 'Anfrage schon beantwortet.');
        }
        header('Location: ' . Redirect::with($row['redirect_uri'], $result), true, 303);
        exit;
    }
}
