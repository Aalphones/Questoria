<?php

declare(strict_types=1);

namespace App\Authoring;

final class NumberMemoryRules
{
    private const FORMS = ['digit', 'quantity', 'fingers'];

    private static function sprite(mixed $value): bool
    {
        return is_string($value) && strlen($value) <= 255 && preg_match('/^[-A-Za-z0-9_][-A-Za-z0-9_.]*\.(png|webp)$/Di', $value) === 1;
    }

    private static function ids(mixed $list, int $min, int $max, int $cap): bool
    {
        return is_array($list) && array_is_list($list) && count($list) <= $cap && count(array_unique($list, SORT_REGULAR)) === count($list)
            && !array_any($list, static fn (mixed $n): bool => !is_int($n) || $n < $min || $n > $max);
    }

    public static function check(array $config, string $path): void
    {
        $p = $config['number_groups'];
        $forms = $p['forms'] ?? null;
        $values = $p['values'] ?? null;
        if (isset($config['pairs']) || !is_array($p) || array_diff(array_keys($p), ['version','values','forms','quantity_asset_id','finger_assets','card_back_asset_id','card_face_asset_id']) !== []
            || ($p['version'] ?? null) !== 1 || !is_array($forms) || !array_is_list($forms) || count($forms) < 2 || count($forms) > 3
            || count(array_unique($forms, SORT_REGULAR)) !== count($forms) || array_any($forms, static fn (mixed $f): bool => !in_array($f, self::FORMS, true))
            || (!isset($values['$bind']) && (!self::ids($values, 1, 20, 6) || count($values) < 3))) {
            throw new DraftError('invalid_value', "$path/number_groups");
        }
        foreach (['card_back_asset_id', 'card_face_asset_id'] as $art) {
            if (array_key_exists($art, $p) && !self::sprite($p[$art])) {
                throw new DraftError('invalid_value', "$path/number_groups/$art");
            }
        }
        if (in_array('quantity', $forms, true) ? !self::sprite($p['quantity_asset_id'] ?? null) : array_key_exists('quantity_asset_id', $p)) {
            throw new DraftError('invalid_value', "$path/number_groups/quantity_asset_id", hint: 'Ein geprüftes Mengenobjekt als Sprite.');
        }
        $fingers = $p['finger_assets'] ?? null;
        if (in_array('fingers', $forms, true) ? (!is_array($fingers) || !array_is_list($fingers) || count($fingers) !== 5 || count(array_unique($fingers, SORT_REGULAR)) !== 5 || array_any($fingers, static fn (mixed $v): bool => !self::sprite($v))) : array_key_exists('finger_assets', $p)) {
            throw new DraftError('invalid_value', "$path/number_groups/finger_assets", hint: 'Genau fünf unterschiedliche geprüfte Hände für 1–5 Finger.');
        }
    }

    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 2048) {
            return false;
        }
        $v = json_decode($raw, true);
        if (!is_array($v) || count($v) !== 6 || ($v['version'] ?? null) !== 1 || !is_string($v['key'] ?? null) || strlen($v['key']) > 128
            || !is_int($v['mistakes'] ?? null) || $v['mistakes'] < 0 || $v['mistakes'] > 9999
            || preg_match('/^-?[0-9]+\|[0-9,]+\|(?:digit|quantity|fingers)(?:,(?:digit|quantity|fingers)){1,2}$/D', $v['key']) !== 1) {
            return false;
        }
        [$seed, $valueText, $formText] = explode('|', $v['key']);
        if ((string) (int) $seed !== $seed || (int) $seed < -9007199254740991 || (int) $seed > 9007199254740991) {
            return false;
        }
        $values = explode(',', $valueText);
        $forms = explode(',', $formText);
        $n = count($values);
        $k = count($forms);
        if ($n < 3 || $n > 6 || array_any($values, static fn (string $x): bool => (string) (int) $x !== $x || (int) $x < 1 || (int) $x > 20) || count(array_unique($values)) !== $n || count(array_unique($forms)) !== $k
            || !self::ids($v['matched'] ?? null, 1, $n, $n) || !self::ids($v['seen'] ?? null, 0, $k * $n - 1, $k * $n) || !self::ids($v['open'] ?? null, 0, $k * $n - 1, $k)) {
            return false;
        }
        foreach ($v['open'] as $id) {
            if (!in_array($id, $v['seen'], true) || in_array(intdiv($id, $k) + 1, $v['matched'], true)) {
                return false;
            }
        }
        foreach ($v['matched'] as $group) {
            for ($i = 0; $i < $k; ++$i) {
                if (!in_array(($group - 1) * $k + $i, $v['seen'], true)) {
                    return false;
                }
            }
        }
        return count($v['open']) < $k || count(array_unique(array_map(static fn (int $id): int => intdiv($id, $k), $v['open']))) > 1;
    }
}
