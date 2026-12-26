<?php

declare(strict_types=1);

namespace App\Accounts;

use App\Auth\Audit;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Repositories\ProfileRepository;
use App\Repositories\UserRepository;
use App\Services\AvatarStorage;
use App\Validators\ProfileValidator;
use Throwable;

/** Änderungen am eigenen Profil. */
final class OwnProfile
{
    /**
     * @param ?string $profileId muss das eigene Profil nennen, null meint es ohne Angabe
     * @param ?array $changes Felder wie beim PATCH, null lädt stattdessen das Bild aus dem Anfragekörper hoch
     * @return array die geänderte Profilzeile
     */
    public static function change(int $userId, ?string $profileId, ?array $changes): array
    {
        $profiles = new ProfileRepository();
        $users = new UserRepository();
        $upload = null;
        try {
            [$profile, $previous] = $users->transaction(
                function () use ($profiles, $users, $userId, $profileId, $changes, &$upload) {
                    $row = $profiles->primary($users->lock($userId));
                    if ($profileId !== null && (string) $row['id'] !== $profileId) {
                        throw new ApiException(404, 'Profil nicht gefunden');
                    }
                    if ($changes === null) {
                        $upload = AvatarStorage::upload();
                        $fields = ['avatar' => $upload];
                    } else {
                        $fields = (new ProfileValidator())->validateUpdate($changes, $row['avatar']);
                    }
                    $profiles->update((int) $row['id'], $userId, $fields);
                    // Gewählte Welt und Stufe sind Spielstand und kommen nicht ins Protokoll.
                    $visible = array_intersect_key($fields, ['display_name' => true, 'avatar' => true]);
                    if (array_diff_assoc($visible, $row)) {
                        (new Audit(Connection::pdo()))->record($userId, 'profile.update', (string) $userId);
                    }
                    return [$fields + $row, $row['avatar']];
                },
            );
        } catch (Throwable $failure) {
            AvatarStorage::remove($upload);
            throw $failure;
        }
        if ($profile['avatar'] !== $previous) {
            AvatarStorage::remove($previous);
        }
        return $profile;
    }
}
