<?php

declare(strict_types=1);

namespace App\Authoring;

final class SpeechVoices
{
    public const ACTIVE = ['qwen_serena' => 'qwen3', 'piper_thorsten' => 'piper', 'piper_kerstin' => 'piper'];
    private const MALE = ['Jakob', 'Anton', 'Julian', 'Jan', 'Alexander', 'Emil', 'Ben', 'Elias', 'Felix', 'Jonas', 'Noah', 'Maximilian'];
    private const FEMALE = ['Sophie', 'Marie', 'Mia', 'Maria', 'Sophia', 'Lina', 'Lea'];

    public static function canonical(string $voice): string
    {
        return match (true) {
            in_array($voice, self::MALE, true) => 'piper_thorsten',
            in_array($voice, self::FEMALE, true) => 'qwen_serena',
            default => $voice,
        };
    }

    /** Old queued jobs are eligible only when their replacement voice is present. */
    public static function claimVoices(array $requested, array $kokoro): array
    {
        $supported = array_values(array_intersect($requested, [...array_keys(self::ACTIVE), ...$kokoro]));
        return [
            ...$supported,
            ...(in_array('piper_thorsten', $supported, true) ? self::MALE : []),
            ...(in_array('qwen_serena', $supported, true) ? self::FEMALE : []),
        ];
    }
}
