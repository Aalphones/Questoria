<?php

declare(strict_types=1);

namespace App\Authoring;

/** Explicit discoverability metadata only. Never copy a prompt, voice script or user data into the catalogue. */
final class AssetKeywords
{
    public const MAX_TAGS = 32;
    public const MAX_TAG_LENGTH = 72;
    public const MAX_LABEL_LENGTH = 120;
    public const MAX_QUERY_LENGTH = 160;

    // Fixed bilingual vocabulary for older generation clients, not a free-text extraction.
    private const THEMES = [
        ['wood','holz'], ['shell','muschel'], ['keycap','tastenkappe'], ['keyboard','tastatur'],
        ['stone','stein'], ['metal','metall'], ['glass','glas'], ['paper','papier'], ['fabric','stoff'],
        ['tree','baum'], ['flower','blume'], ['grass','gras'], ['water','wasser'], ['river','fluss'],
        ['mountain','berg'], ['forest','wald'], ['house','haus'], ['building','gebäude'], ['farm','bauernhof'],
        ['tractor','traktor'], ['unicorn','einhorn'], ['boat','boot'], ['vehicle','fahrzeug'],
        ['road','straße'], ['bridge','brücke'], ['door','tür'], ['window','fenster'],
        ['furniture','möbel'], ['chair','stuhl'], ['table','tisch'], ['food','essen'], ['bread','brot'],
        ['cartoon','zeichentrick'], ['isometric','isometrisch'], ['pixel art','pixelkunst'],
        ['transparent','freigestellt'], ['background','hintergrund'], ['texture','textur'], ['sprite','sprite'],
        ['rain','regen'], ['wind','wind'], ['sparkle','funkeln'], ['music','musik'], ['ambient','atmosphäre'],
        ['red','rot'], ['blue','blau'], ['green','grün'], ['yellow','gelb'], ['brown','braun'],
    ];
    private const ROLE_LABELS = [
        'map' => 'Karte', 'illustration' => 'Illustration', 'cover' => 'Titelbild', 'sprite' => 'Sprite',
        'background' => 'Hintergrund', 'answer' => 'Antwortbild', 'card' => 'Sammelkarte', 'prop' => 'Objekt',
        'level' => 'Levelbild', 'achievement' => 'Abzeichen', 'texture' => 'Textur', 'material' => 'Material',
        'conditioning' => 'Steuermaske', 'phoneme_candidate' => 'Ungeprüfte Lautprobe', 'voice' => 'Stimme', 'music' => 'Musik', 'sfx' => 'Geräusch', 'model' => 'Modell', 'scene' => 'Szene',
    ];

    public static function fold(string $value): string
    {
        $value = mb_strtolower($value, 'UTF-8');
        // Keep German transliteration and accent-free search useful without requiring intl.
        $value = strtr($value, ['ä' => 'ae','ö' => 'oe','ü' => 'ue','ß' => 'ss','é' => 'e','è' => 'e','ê' => 'e','á' => 'a','à' => 'a','â' => 'a','í' => 'i','ì' => 'i','ó' => 'o','ò' => 'o','ú' => 'u','ù' => 'u','ç' => 'c','ñ' => 'n']);
        return trim((string) preg_replace('/[^\p{L}\p{N}*?]+/u', ' ', $value));
    }

    /** @param list<string> $tags */
    public static function tags(array $tags, string $path = '/tags'): array
    {
        if (!array_is_list($tags) || count($tags) > self::MAX_TAGS) {
            throw new DraftError('invalid_keywords', $path);
        }
        $result = [];
        foreach ($tags as $tag) {
            if (!is_string($tag) || mb_strlen($tag, 'UTF-8') > self::MAX_TAG_LENGTH || preg_match('/[\p{C}*?]/u', $tag) || self::fold($tag) === '') {
                throw new DraftError('invalid_keywords', $path);
            }
            $result[self::fold($tag)] = trim($tag);
        }
        return array_values($result);
    }

    public static function label(string $label, string $path = '/label'): string
    {
        if (trim($label) === '' || mb_strlen($label, 'UTF-8') > self::MAX_LABEL_LENGTH || preg_match('/\p{C}/u', $label)) {
            throw new DraftError('invalid_keywords', $path);
        }
        return trim($label);
    }

    /** Merge explicit terms first; old Workers may send an empty tags list. Only
     * known motifs are derived from image prompts. Voice scripts are never searched. */
    public static function decoration(array $roles, array $explicit = [], ?string $label = null, ?array $input = null): array
    {
        $tags = self::tags($explicit);
        $seen = array_fill_keys(array_map(self::fold(...), $tags), true);
        $add = static function (string $tag) use (&$tags, &$seen): void {
            $key = self::fold($tag);
            if (!isset($seen[$key]) && count($tags) < self::MAX_TAGS) {
                $seen[$key] = true;
                $tags[] = $tag;
            }
        };
        if (isset($input['tags']) && is_array($input['tags'])) {
            foreach (self::tags($input['tags']) as $tag) {
                $add($tag);
            }
        }
        $label = $label ?? ($input['label'] ?? null);
        $safePrompt = ($input !== null && !in_array('voice', $roles, true)) ? self::fold((string)($input['prompt'] ?? '')) : '';
        foreach (self::THEMES as $theme) {
            foreach ($theme as $term) {
                if ($safePrompt !== '' && preg_match('/(?:^| )'.preg_quote(self::fold($term), '/').'(?: |$)/u', $safePrompt)) {
                    foreach ($theme as $variant) {
                        $add($variant);
                    }break;
                }
            }
        }
        foreach ($roles as $role) {
            $add($role);
            if (isset(self::ROLE_LABELS[$role])) {
                $add(self::ROLE_LABELS[$role]);
            }
        }
        $label = $label !== null ? self::label($label) : ($tags[0] ?? 'Medium');
        $generic = array_map(self::fold(...), [...$roles,...array_map(static fn (string $role): string => self::ROLE_LABELS[$role] ?? $role, $roles),'Medium']);
        $meaningful = !in_array(self::fold($label), $generic, true) || array_diff(array_map(self::fold(...), $tags), $generic) !== [];
        return ['tags' => $tags,'label' => $label,'needs_keywords' => !$meaningful];
    }

    public static function revision(array $metadata): string
    {
        return hash('sha256', json_encode([$metadata['label'] ?? null,$metadata['tags'] ?? []], JSON_THROW_ON_ERROR));
    }

    public static function patch(array $metadata, array $args): array
    {
        if (isset($args['expected_metadata_hash']) && !hash_equals(self::revision($metadata), $args['expected_metadata_hash'])) {
            throw new DraftError('metadata_conflict', '/expected_metadata_hash');
        }
        if (!array_intersect(['tags','add_tags','remove_tags','label'], array_keys($args))) {
            throw new DraftError('invalid_keywords', '/arguments');
        }
        if (isset($args['label'])) {
            $metadata['label'] = self::label($args['label']);
        }
        $tags = isset($args['tags']) ? self::tags($args['tags']) : array_values(array_filter($metadata['tags'] ?? [], 'is_string'));
        $remove = array_map(self::fold(...), self::tags($args['remove_tags'] ?? [], '/remove_tags'));
        $combined = [];
        foreach ([...$tags,...self::tags($args['add_tags'] ?? [], '/add_tags')] as $tag) {
            $fold = self::fold($tag);
            if (!in_array($fold, $remove, true)) {
                $combined[$fold] = $tag;
            }
        }
        $metadata['tags'] = self::tags(array_values($combined));
        if ($metadata['tags'] || isset($metadata['label'])) {
            $metadata['needs_keywords'] = false;
        }
        return $metadata;
    }

    public static function terms(string $query): array
    {
        if (mb_strlen($query, 'UTF-8') > self::MAX_QUERY_LENGTH) {
            throw new DraftError('invalid_query', '/query');
        }
        $terms = preg_split('/ +/u', self::fold($query), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if (count($terms) > 8) {
            throw new DraftError('invalid_query', '/query');
        }
        return $terms;
    }

    /** Ranking of all query terms against words in explicitly public-to-this-scope
     * metadata only; no prompt, job reference, origin or license indexed. */
    public static function score(array $item, array $terms, array $tags): ?int
    {
        $meta = $item['metadata'] ?? [];
        $labels = array_values(array_filter($meta['tags'] ?? [], 'is_string'));
        $folded = array_map(self::fold(...), $labels);
        foreach ($tags as $tag) {
            if (!in_array(self::fold($tag), $folded, true)) {
                return null;
            }
        }
        $fields = [...array_slice($labels, 0, 128),...($item['roles'] ?? []),$item['asset_id'] ?? ''];
        foreach (['label','name','title','style_id'] as $field) {
            if (is_string($meta[$field] ?? null)) {
                $fields[] = $meta[$field];
            }
        }
        $hay = implode(' ', array_map(static fn (string $field): string => self::fold(mb_substr($field, 0, 160, 'UTF-8')), $fields));
        // Bound fuzzy candidate words even with old oversized metadata.
        $words = array_slice(array_values(array_unique(preg_split('/ +/u', $hay, -1, PREG_SPLIT_NO_EMPTY) ?: [])), 0, 256);
        $total = 0;
        foreach ($terms as $term) {
            $best = 0;
            $wild = str_contains($term, '*') || str_contains($term, '?');
            $pattern = $wild ? '~^'.str_replace(['\\*','\\?'], ['.*','.'], preg_quote($term, '~')).'$~u' : null;
            foreach ($words as $word) {
                if ($wild) {
                    if (preg_match($pattern, $word)) {
                        $best = max($best, 75);
                    }continue;
                }
                if ($term === $word) {
                    $best = 100;
                    break;
                }
                if (str_starts_with($word, $term)) {
                    $best = max($best, 85);
                    continue;
                }
                if (str_contains($word, $term)) {
                    $best = max($best, 70);
                    continue;
                }
                if (strlen($term) >= 4 && strlen($term) <= 64 && strlen($word) <= 64 && abs(strlen($term) - strlen($word)) <= 2) {
                    $distance = levenshtein($term, $word);
                    if ($distance <= (strlen($term) >= 7 ? 2 : 1)) {
                        $best = max($best, 50 - $distance * 8);
                    }
                }
            }
            if ($best === 0) {
                return null;
            }
            $total += $best;
        }
        return $total;
    }
}
