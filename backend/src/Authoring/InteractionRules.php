<?php

declare(strict_types=1);

namespace App\Authoring;

/** Referenzen der datengetriebenen Mitmach- und Prozessszene; kein Gameplay im Backend. */
final class InteractionRules
{
    private static function region(array $region, string $path): void
    {
        if ($region['x'] + $region['width'] > 1.00001 || $region['y'] + $region['height'] > 1.00001) {
            throw new DraftError('out_of_bounds', $path, hint: 'Die Fläche muss vollständig in der Szene liegen.');
        }
    }

    private static function ref(array $ids, string $key, string $path): void
    {
        if (!isset($ids[$key])) {
            throw new DraftError('missing_reference', $path);
        }
    }

    private static function condition(array $variables, array $condition, string $path): void
    {
        self::ref($variables, $condition['key'], "$path/key");
        if ($condition['min'] > $variables[$condition['key']]['max']) {
            throw new DraftError('out_of_bounds', "$path/min");
        }
    }

    /** Only explicit, authored sparse stroke masks are pixel-checked. */
    public static function sparseMasks(array $data, string $path): iterable
    {
        if (($data['gesture'] ?? null) === 'stroke' && isset($data['mask']['sprite'], $data['mask']['cells'])) {
            yield [$path . '/mask/cells', $data['mask']['sprite'], $data['mask']['cells']];
        }
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                yield from self::sparseMasks($value, $path . '/' . $key);
            }
        }
    }

    /**
     * Canonical raster alpha, not a declaration or bounding-box guess, defines
     * playable dirt. Each complete silhouette fits one six-by-six cell with a
     * transparent seam; tiny antialias (<~6% opacity) never creates a target.
     */
    public static function validateMaskCells(string $bytes, array $cells, string $path): void
    {
        $size = @getimagesizefromstring($bytes);
        if (!$size || $size[0] % 6 !== 0 || $size[1] % 6 !== 0 || $size[0] * $size[1] > 1048576) {
            throw new DraftError('invalid_value', $path, hint: 'Wischgrafik muss auf 6×6 Zellen teilbar und höchstens 1 MP groß sein.');
        }
        $im = @imagecreatefromstring($bytes);
        if ($im === false) {
            throw new DraftError('invalid_value', $path, hint: 'Wischgrafik muss ein echtes transparentes Rasterbild sein.');
        }
        imagepalettetotruecolor($im);
        $width = imagesx($im);
        $height = imagesy($im);
        $cw = intdiv($width, 6);
        $ch = intdiv($height, 6);
        $hits = array_fill(0, 36, 0);
        for ($y = 0; $y < $height; ++$y) {
            for ($x = 0; $x < $width; ++$x) {
                if ((imagecolorat($im, $x, $y) >> 24 & 127) >= 119) {
                    continue;
                }
                $cell = intdiv($y, $ch) * 6 + intdiv($x, $cw);
                ++$hits[$cell];
                if ($x % $cw === 0 || $x % $cw === $cw - 1 || $y % $ch === 0 || $y % $ch === $ch - 1) {
                    throw new DraftError('invalid_value', $path, hint: 'Schmutzflecken dürfen keine Zellgrenzen schneiden.');
                }
            }
        }
        $actual = array_keys(array_filter($hits));
        sort($cells);
        if ($actual !== $cells || array_filter($hits, static fn (int $n): bool => $n > 0 && $n < 4)) {
            throw new DraftError('invalid_value', $path, hint: 'Belegte Zellen müssen den tatsächlich sichtbaren Schmutzflecken entsprechen.');
        }
    }

    public static function config(array $c, string $path): void
    {
        if (($c['scored'] ?? false) && ($c['mode'] !== 'process' || ($c['allow_skip'] ?? false))) {
            throw new DraftError('invalid_value', "$path/scored", hint: 'Nur eine objektive Prozessaufgabe ohne Überspringen bewerten.');
        }
        $scenes = VariantRules::unique($c['scenes'], 'id', "$path/scenes");
        $tools = VariantRules::unique($c['tools'], 'id', "$path/tools");
        $variables = VariantRules::unique($c['variables'], 'id', "$path/variables");
        $actions = VariantRules::unique($c['actions'], 'id', "$path/actions");
        self::ref($scenes, $c['start_scene'], "$path/start_scene");
        foreach ($c['tools'] as $i => $tool) {
            if (isset($tool['home'])) {
                self::ref($scenes, $tool['home']['scene'], "$path/tools/$i/home/scene");
                self::region($tool['home'], "$path/tools/$i/home");
                if (!isset($tool['sprite'])) {
                    throw new DraftError('missing_reference', "$path/tools/$i/sprite");
                }
            }
        }
        foreach ($variables as $id => $variable) {
            if ($variable['initial'] > $variable['max']) {
                throw new DraftError('out_of_bounds', "$path/variables/$id/initial");
            }
        }
        $layers = [];
        $objectIds = [];
        foreach ($c['scenes'] as $i => $scene) {
            $layers[$scene['id']] = VariantRules::unique($scene['layers'], 'id', "$path/scenes/$i/layers");
            $objectIds[$scene['id']] = $layers[$scene['id']];
            if (isset($scene['stage'])) {
                if (!isset($scene['duration_ms']) || $scene['layers'] !== []) {
                    throw new DraftError('invalid_value', "$path/scenes/$i/stage", hint: 'Aktive Bühne verlangt duration_ms und eine leere layers-Liste.');
                }
                CinematicStageRules::stage($scene['stage'], $scene['duration_ms'], "$path/scenes/$i/stage");
                $objectIds[$scene['id']] = VariantRules::unique($scene['stage']['objects'], 'id', "$path/scenes/$i/stage/objects");
            }
            foreach ($scene['layers'] as $j => $layer) {
                self::region($layer, "$path/scenes/$i/layers/$j");
                if (isset($layer['attachment'])) {
                    $parent = $layer['attachment']['layer'];
                    self::ref($layers[$scene['id']], $parent, "$path/scenes/$i/layers/$j/attachment/layer");
                    if ($parent === $layer['id'] || isset($layers[$scene['id']][$parent]['attachment'])) {
                        throw new DraftError('invalid_value', "$path/scenes/$i/layers/$j/attachment/layer", hint: 'Anbauten folgen einer Grundebene ohne verschachtelte Anbauten.');
                    }
                }
                foreach ($layer['idle']['frames'] ?? [] as $k => $frame) {
                    VariantRules::unique($frame['anchors'] ?? [], 'id', "$path/scenes/$i/layers/$j/idle/frames/$k/anchors");
                }
                if (isset($layer['when'])) {
                    self::condition($variables, $layer['when'], "$path/scenes/$i/layers/$j/when");
                }
            }
        }
        // A shared recipe is visual-only. Never displace a hit surface/mask or
        // detach a named frame anchor from its parent.
        foreach ($c['scenes'] as $i => $scene) {
            foreach ($scene['layers'] as $j => $layer) {
                if (!isset($layer['motion_id'])) {
                    continue;
                }
                $conflict = isset($layer['attachment']);
                foreach ($scene['layers'] as $other) {
                    $conflict = $conflict || (($other['attachment']['layer'] ?? null) === $layer['id']);
                }
                foreach ($c['actions'] as $action) {
                    if ($action['scene'] !== $scene['id']) {
                        continue;
                    }
                    $z = $action['zone'];
                    $conflict = $conflict || ($layer['x'] < $z['x'] + $z['width'] &&
                        $layer['x'] + $layer['width'] > $z['x'] && $layer['y'] < $z['y'] + $z['height'] &&
                        $layer['y'] + $layer['height'] > $z['y']);
                }
                if ($conflict) {
                    throw new DraftError('invalid_value', "$path/scenes/$i/layers/$j/motion_id", hint: 'Motion-Rezept nur auf separater Dekoebene ohne Trefferbereich oder Anbau verwenden; Aktionsfeedback nutzt motion_id direkt auf der Aktion.');
                }
            }
        }
        $required = 0;
        foreach ($c['actions'] as $i => $a) {
            $base = "$path/actions/$i";
            $required += (int) !($a['optional'] ?? false);
            self::ref($scenes, $a['scene'], "$base/scene");
            self::ref($tools, $a['tool'], "$base/tool");
            self::region($a['zone'], "$base/zone");
            if (isset($a['zone']['object_id']) && !isset($objectIds[$a['scene']][$a['zone']['object_id']])) {
                throw new DraftError('missing_reference', "$base/zone/object_id", hint: 'Gebundene Zone verweist auf ein Objekt derselben Szene.');
            }
            if (($a['goal'] ?? 1) > ($a['gesture'] === 'stroke' ? 36 : 20)) {
                throw new DraftError('out_of_bounds', "$base/goal");
            }
            if (isset($a['mask']['cells'])) {
                $cells = $a['mask']['cells'];
                if ($a['gesture'] !== 'stroke' || !$cells || count($cells) > 36
                    || count(array_unique($cells)) !== count($cells)
                    || array_filter($cells, static fn ($cell): bool => !is_int($cell) || $cell < 0 || $cell > 35)
                    || (isset($a['goal']) && $a['goal'] !== count($cells))) {
                    throw new DraftError('invalid_value', "$base/mask/cells", hint: 'Nur tatsächlich bemalte eindeutige Wischzellen angeben; das Ziel entspricht ihrer Anzahl.');
                }
            }
            if (isset($a['next_scene'])) {
                self::ref($scenes, $a['next_scene'], "$base/next_scene");
            }
            if (isset($a['reaction'])) {
                self::ref($layers[$a['scene']], $a['reaction']['layer'], "$base/reaction/layer");
                foreach ($a['reaction']['frames'] as $j => $frame) {
                    VariantRules::unique($frame['anchors'] ?? [], 'id', "$base/reaction/frames/$j/anchors");
                }
            }
            foreach ($a['after'] ?? [] as $j => $id) {
                self::ref($actions, $id, "$base/after/$j");
            }
            foreach ($a['requires'] ?? [] as $j => $condition) {
                self::condition($variables, $condition, "$base/requires/$j");
            }
            if (isset($a['recipe'])) {
                if (isset($a['changes'])) {
                    throw new DraftError('invalid_value', "$base/recipe", hint: 'Rezept oder alte Änderungen verwenden, nicht beides.');
                }
                RecipeRules::checkScene($a['recipe'], $variables, $a['recipe_alternative'] ?? 0, "$base/recipe");
            } elseif (isset($a['recipe_alternative'])) {
                throw new DraftError('invalid_value', "$base/recipe_alternative");
            }
            foreach ($a['changes'] ?? [] as $j => $change) {
                self::ref($variables, $change['key'], "$base/changes/$j/key");
                if (abs($change['value']) > $variables[$change['key']]['max'] || ($change['mode'] === 'set' && $change['value'] < 0)) {
                    throw new DraftError('out_of_bounds', "$base/changes/$j/value");
                }
            }
            foreach ($a['mask_remove'] ?? [] as $j => $id) {
                self::ref($actions, $id, "$base/mask_remove/$j");
                $target = $actions[$id];
                $cells = $a['mask']['cells'] ?? null;
                $targetCells = $target['mask']['cells'] ?? null;
                if ($cells !== null || $targetCells !== null) {
                    if ($cells === null || $targetCells === null || array_diff($cells, $targetCells) || array_diff($targetCells, $cells)) {
                        throw new DraftError('invalid_value', "$base/mask_remove/$j", hint: 'Spülen und Schaum müssen dieselben belegten Zellen haben.');
                    }
                }
                if ($id === $a['id'] || $a['gesture'] !== 'stroke' || $target['gesture'] !== 'stroke'
                    || $target['scene'] !== $a['scene'] || $target['zone'] != $a['zone']) {
                    throw new DraftError('invalid_value', "$base/mask_remove/$j", hint: 'Masken einer identischen Fläche und Szene angeben.');
                }
            }
        }
        if ($required === 0 && $c['mode'] !== 'free') {
            throw new DraftError('missing_value', "$path/actions", hint: 'Mindestens eine Pflichtaktion angeben.');
        }
        // Optimistische Erreichbarkeit von Szenen und Abhängigkeiten; keine Zyklen in den Pflichtverweisen.
        $reachableScenes = ($c['scene_choice'] ?? false) ? array_fill_keys(array_keys($scenes), true) : [$c['start_scene'] => true];
        $done = [];
        for ($pass = 0; $pass <= count($actions); ++$pass) {
            foreach ($actions as $id => $action) {
                if (isset($reachableScenes[$action['scene']]) && !array_diff($action['after'] ?? [], array_keys($done))) {
                    $done[$id] = true;
                    if (isset($action['next_scene'])) {
                        $reachableScenes[$action['next_scene']] = true;
                    }
                }
            }
        }
        if (count($done) !== count($actions)) {
            throw new DraftError('unreachable_action', "$path/actions", hint: 'Alle Aktionen brauchen erreichbare Szenen und azyklische Vorgänger.');
        }
        // Zusätzlich prüfen, ob Ressourcenänderungen überhaupt einen regulären Abschluss zulassen.
        // Der begrenzte Zustandsraum ist ausschließlich eine Autorenprüfung, kein Spielbetrieb.
        $report = self::outcomes($c);
        if (!array_any($report['outcomes'], static fn (array $outcome): bool => !$outcome['skipped'])) {
            throw new DraftError('unreachable_action', "$path/actions", hint: $report['limited']
                ? 'Der reguläre Abschluss ist bei dieser Zustandsraumgröße nicht nachweisbar. Weniger unabhängige Mengen und Aktionen pro Szene verwenden.'
                : 'Die Aktionen und verfügbaren Zustandsänderungen lassen keinen regulären Abschluss zu.');
        }
    }

    /** Mögliche Endzustände für typisierte Missionsausgaben. Die tatsächliche Wahl bleibt im Browser. */
    public static function outcomes(array $c): array
    {
        static $cache = [];
        $hash = hash('sha256', json_encode($c, JSON_THROW_ON_ERROR));
        if (isset($cache[$hash])) {
            return $cache[$hash];
        }
        $actions = $c['actions'];
        $keys = array_column($c['variables'], 'id');
        $max = array_column($c['variables'], 'max');
        $initial = array_column($c['variables'], 'initial');
        $required = array_column(array_filter($actions, static fn (array $a): bool => !($a['optional'] ?? false)), 'id');
        $actionIds = array_column($actions, 'id');
        $queue = new \SplQueue();
        $seen = [];
        $results = [];
        $enqueue = static function (array $state) use ($queue, &$seen): void {
            $key = json_encode($state, JSON_THROW_ON_ERROR);
            if (!isset($seen[$key]) && count($seen) < 4096) {
                $seen[$key] = true;
                $queue->enqueue($state);
            }
        };
        $enqueue([$c['start_scene'], $initial, []]);
        while (!$queue->isEmpty()) {
            [$scene, $values, $done] = $queue->dequeue();
            $solved = !array_diff($required, $done);
            if ($solved || $c['mode'] === 'free' || ($c['allow_skip'] ?? false)) {
                $result = ['completed' => true, 'action_ids' => $done, 'finished_actions' => count($done),
                    'state_values' => $values, 'solved' => $solved, 'skipped' => !($solved || $c['mode'] === 'free')];
                if ($c['scored'] ?? false) {
                    $result['answer'] = array_values(array_keys(array_intersect($actionIds, $done)));
                    $result += ['correct' => true, 'attempts' => 1, 'score' => 1];
                    $results[json_encode($result, JSON_THROW_ON_ERROR)] = $result;
                    $result['correct'] = false;
                    $result['attempts'] = 2;
                    $result['score'] = 0;
                    $results[json_encode($result, JSON_THROW_ON_ERROR)] = $result;
                } else {
                    $results[json_encode($result, JSON_THROW_ON_ERROR)] = $result;
                }
                if (!$solved && ($c['allow_skip'] ?? false)) {
                    $result['skipped'] = true;
                    $results[json_encode($result, JSON_THROW_ON_ERROR)] = $result;
                }
            }
            if ($c['scene_choice'] ?? false) {
                foreach ($c['scenes'] as $s) {
                    $enqueue([$s['id'], $values, $done]);
                }
            }
            foreach ($actions as $a) {
                if ($a['scene'] !== $scene || (!($a['repeatable'] ?? false) && in_array($a['id'], $done, true))
                    || array_diff($a['after'] ?? [], $done)) {
                    continue;
                }
                foreach ($a['requires'] ?? [] as $condition) {
                    if ($values[array_search($condition['key'], $keys, true)] < $condition['min']) {
                        continue 2;
                    }
                }
                if (isset($a['recipe'])) {
                    $nextValues = RecipeRules::sceneValues($a['recipe'], $c['variables'], $values, $a['recipe_alternative'] ?? 0);
                    if ($nextValues === null) {
                        continue;
                    }
                } else {
                    $nextValues = $values;
                    foreach ($a['changes'] ?? [] as $change) {
                        $index = array_search($change['key'], $keys, true);
                        $nextValues[$index] = $change['mode'] === 'add' ? $nextValues[$index] + $change['value'] : $change['value'];
                        if ($nextValues[$index] < 0 || $nextValues[$index] > $max[$index]) {
                            continue 2;
                        }
                    }
                }
                $nextDone = array_values(array_intersect($actionIds, [...$done, $a['id']]));
                $enqueue([$a['next_scene'] ?? $scene, $nextValues, $nextDone]);
            }
        }
        // Nicht alle Varianten großer freier Szenen müssen in der Flussprüfung enumeriert werden.
        // Einen regulären Abschluss jedoch immer vor eventuell zahlreichen Skip-Ergebnissen erhalten.
        uasort($results, static fn (array $a, array $b): int => (int) $a['skipped'] <=> (int) $b['skipped']);
        $report = ['limited' => count($seen) >= 4096 || count($results) > 512, 'outcomes' => array_values(array_slice($results, 0, 512))];
        if (count($cache) >= 64) {
            array_shift($cache);
        }
        return $cache[$hash] = $report;
    }
}
