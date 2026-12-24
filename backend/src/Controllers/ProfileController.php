<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Exceptions\ApiException;
use App\Http\RequestBody;
use App\Repositories\ProfileRepository;
use App\Repositories\UserRepository;
use App\Services\AvatarStorage;
use App\Validators\ProfileValidator;
use Throwable;

final readonly class ProfileController
{
    private ProfileRepository $profiles;
    private UserRepository $users;
    private int $id;

    public function __construct(array $user)
    {
        $this->profiles = new ProfileRepository();
        $this->users = new UserRepository();
        $this->id = (int) $user['id'];
    }

    public function index(): array
    {
        $row = $this->users->transaction(fn () => $this->profiles->primary($this->users->lock($this->id)));
        return ['profiles' => [$this->mapProfile($row)]];
    }

    public function update(string $profileId): array
    {
        return $this->change($profileId, RequestBody::json());
    }

    public function avatar(string $profileId): array
    {
        return $this->change($profileId, null);
    }

    private function change(string $profileId, ?array $body): array
    {
        $upload = null;
        try {
            [$profile, $previous] = $this->users->transaction(function () use ($profileId, $body, &$upload) {
                $row = $this->profiles->primary($this->users->lock($this->id));
                if ((string) $row['id'] !== $profileId) {
                    throw new ApiException(404, 'Profil nicht gefunden');
                }
                if ($body === null) {
                    $upload = AvatarStorage::upload();
                    $fields = ['avatar' => $upload];
                } else {
                    $fields = (new ProfileValidator())->validateUpdate($body, $row['avatar']);
                }
                $this->profiles->update((int) $row['id'], $this->id, $fields);
                return [$fields + $row, $row['avatar']];
            });
        } catch (Throwable $failure) {
            AvatarStorage::remove($upload);
            throw $failure;
        }
        if ($profile['avatar'] !== $previous) {
            AvatarStorage::remove($previous);
        }
        return ['profile' => $this->mapProfile($profile)];
    }

    /**
     * @param array<string, mixed> $row
     * @return array{id: int, display_name: string, avatar: string|null, selected_theme: string|null, selected_level: string|null}
     */
    private function mapProfile(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'display_name' => (string) $row['display_name'],
            'avatar' => $row['avatar'] === null ? null : (string) $row['avatar'],
            'selected_theme' => $row['selected_theme'] === null ? null : (string) $row['selected_theme'],
            'selected_level' => $row['selected_level'] === null ? null : (string) $row['selected_level'],
        ];
    }
}
