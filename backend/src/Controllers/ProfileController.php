<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Accounts\OwnProfile;
use App\Http\RequestBody;
use App\Repositories\ProfileRepository;
use App\Repositories\UserRepository;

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
        return ['profile' => $this->mapProfile(OwnProfile::change($this->id, $profileId, RequestBody::json()))];
    }

    public function avatar(string $profileId): array
    {
        return ['profile' => $this->mapProfile(OwnProfile::change($this->id, $profileId, null))];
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
