<?php

declare(strict_types=1);

namespace App\Authoring;

/** Keep published legacy levels playable; enforce the modern presentation for new material. */
final class PlatformerPresentationRules
{
    public const PROFILE = 'multiplane_v1';

    public static function present(array $definitions): bool
    {
        if (!empty($definitions['platformer'])) {
            return true;
        }
        foreach ($definitions['mission'] ?? [] as $mission) {
            foreach ($mission['events'] ?? [] as $event) {
                if (($event['type'] ?? null) === 'platformer') {
                    return true;
                }
            }
        }
        return false;
    }

    private static function require(bool $valid, string $path, string $hint): void
    {
        if (!$valid) {
            throw new DraftError('platformer_presentation_required', $path, hint: $hint);
        }
    }

    public static function marked(array $config, string $path): void
    {
        if (($config['presentation_profile'] ?? null) !== self::PROFILE) {
            return;
        }
        $look = $config['look'];
        $layers = array_column($look['layers'] ?? [], 'background');
        self::require(count($layers) === 3 && count(array_unique($layers)) === 3, "$path/look/layers", 'Drei getrennte Hintergrundebenen: ferne, mittlere und nahe Kulisse; verschiedene registrierte Bilder.');
        $foreground = array_column($look['foreground'] ?? [], 'background');
        self::require(count(array_unique([...$layers, ...$foreground])) === count($layers) + count($foreground), "$path/look/foreground", 'Vordergrund separat freistellen und nicht als bereits vorhandene Hintergrundebene wiederholen.');
        $hero = $look['hero'];
        $run = array_column($hero['run'] ?? [], 'sprite');
        $poses = [$hero['idle']['sprite'] ?? '', $hero['jump']['sprite'] ?? '', $hero['landing']['sprite'] ?? '', ...$run];
        self::require(count($run) >= 2 && !in_array('', $poses, true) && count(array_unique($poses)) === count($poses), "$path/look/hero", 'Eigene konsistente Stand-, Lauf-, Sprung- und Landebilder; mindestens zwei verschiedene Laufphasen, keine duplizierten Platzhalter.');
        if (isset($look['terrain_chunks'])) {
            self::terrain($config, $path);
        }
        $signs = implode('', $config['level']);
        foreach (['T' => 'door', 'C' => 'checkpoint', '^' => 'gutter', 'x' => 'crate', 'l' => 'glow', 'L' => 'glow', 'o' => 'thread', '*' => 'button', '$' => 'treasure', '?' => 'box', 'M' => 'box', 'F' => 'box', 'G' => 'box', 'w' => 'critter', 'W' => 'critter'] as $sign => $tile) {
            if (str_contains($signs, $sign)) {
                self::require(isset($look['tiles'][$tile]['prop']), "$path/look/tiles/$tile/prop", 'Tatsächlich genutztes Kollisions-, Ausgangs- oder Spielelement mit passender registrierter Grafik ausstatten.');
            }
        }
        self::require(!empty($config['ambience_asset_id']), "$path/ambience_asset_id", 'Passende eigene oder freigegebene Umgebungsgeräusch-Schleife wählen.');
        foreach ($config['lines'] ?? [] as $i => $line) {
            self::require(!empty($line['audio_path']), "$path/lines/$i/audio_path", 'Tatsächliche gesprochene Zeile vertonen.');
        }
        foreach ($config['gates'] ?? [] as $i => $gate) {
            self::require(!empty($gate['question_audio_path']), "$path/gates/$i/question_audio_path", 'Aufgabenstellung am Tor vertonen.');
        }
        $p = $config['physics_profile'] ?? [];
        if (($p['version'] ?? null) === 2) {
            $motion = false;
            foreach ($p['paths'] ?? [] as $route) {
                if (count(array_unique(array_map(static fn (array $point): string => json_encode($point, JSON_THROW_ON_ERROR), $route['points']))) > 1) {
                    $motion = true;
                    break;
                }
            }
            $interactive = $motion || !empty($p['plates']) || !empty($p['switches']) || !empty($p['anchors']) || !empty($p['grips']) || !empty($p['world']['joints']) || !empty($p['fluid']['swimmer']) || !empty($p['fluid']['floaters']);
            self::require($interactive, "$path/physics_profile", 'Echte physikalisch wirksame Handlung, z.B. beweglicher Träger, Greifstelle, Druckplatte, Last oder Wasser. Keine reine Profil-Deklaration.');
            self::require(!empty($p['contact_sounds']), "$path/physics_profile/contact_sounds", 'Passende registrierte Geräusche für Kontakt, Aufprall, Gleiten oder Gelenkbewegung zu den tatsächlich verwendeten Materialien.');
        } else {
            // Legacy powers/gates cannot yet be rendered by the v2 profile. Do not lose their gameplay.
            self::require(!empty($config['gates']) || !empty($config['spells']) || preg_match('/[~uablLMFGwW]/', $signs) === 1, "$path/physics_profile", 'Neue physikalische Spielabschnitte mit Version 2 konfigurieren. Nur tatsächlich verwendete klassische Sonderkräfte und Tore bleiben im bestehenden Profil.');
        }
    }

    /** New and materially revised modern content must use the fully registered art contract. */
    private static function registered(array $config, string $path): void
    {
        self::terrain($config, $path);
        foreach (['bezel', 'knob', 'jump'] as $control) {
            self::require(!empty($config['control_art'][$control]), "$path/control_art/$control", 'Registrierte thematische Steuerungsgrafik, kein generischer Platzhalter.');
        }
        $movement = $config['physics_profile']['movement'] ?? [];
        if (($movement['tool'] ?? 'none') !== 'none' || in_array('grip', $movement['actions'] ?? [], true)) {
            self::require(!empty($config['control_art']['action']), "$path/control_art/action", 'Passendes Symbol für die tatsächlich vorhandene Kontextaktion.');
        }
    }

    /** Every static collider must be covered once by artwork registered to world coordinates. */
    private static function terrain(array $config, string $path): void
    {
        $level = $config['level'];
        $rows = count($level);
        $cols = strlen($level[0]);
        $covered = [];
        foreach ($config['look']['terrain_chunks'] ?? [] as $i => $chunk) {
            $loc = "$path/look/terrain_chunks/$i";
            $x = $chunk['x'];
            $y = $chunk['y'];
            $width = $chunk['width'];
            $height = $chunk['height'];
            $sign = $chunk['kind'] === 'solid' ? '#' : '=';
            self::require($x + $width <= $cols && $y + $height <= $rows, $loc, 'Registriertes Bild muss vollständig im Level liegen.');
            $count = 0;
            for ($row = $y; $row < $y + $height; ++$row) {
                for ($col = $x; $col < $x + $width; ++$col) {
                    if ($level[$row][$col] !== $sign) {
                        continue;
                    }
                    $key = $row * $cols + $col;
                    self::require(!isset($covered[$key]), $loc, 'Ein Kollisionsfeld nur einmal mit Terrain-Grafik belegen.');
                    $covered[$key] = true;
                    ++$count;
                }
            }
            self::require($count > 0, $loc, 'Grafik muss wenigstens ein tatsächliches Kollisionsfeld zeigen.');
        }
        foreach ($level as $row => $line) {
            for ($col = 0; $col < $cols; ++$col) {
                self::require(!in_array($line[$col], ['#', '='], true) || isset($covered[$row * $cols + $col]), "$path/look/terrain_chunks", "Kollisionsfeld ($col,$row) besitzt keine registrierte Terrain-Grafik.");
            }
        }
    }

    private static function material(array $config): string
    {
        $projection = array_intersect_key($config, array_fill_keys(['ref', 'level', 'look', 'physics_profile', 'spells', 'control_art', 'presentation_profile'], true));
        unset($projection['physics_profile']['contact_sounds']);
        foreach ($projection['look']['segments'] ?? [] as $i => $segment) {
            unset($projection['look']['segments'][$i]['name']);
        }
        foreach ($projection['spells'] ?? [] as $i => $spell) {
            unset($projection['spells'][$i]['sound']);
        }
        // Normalise map property order, never list/route order.
        $normalise = static function (mixed $value) use (&$normalise): mixed {
            if (!is_array($value)) {
                return $value;
            }
            if (!array_is_list($value)) {
                ksort($value, SORT_STRING);
            }
            foreach ($value as &$item) {
                $item = $normalise($item);
            }
            unset($item);
            return $value;
        };
        return hash('sha256', json_encode($normalise($projection), JSON_THROW_ON_ERROR));
    }

    private static function requirement(array $config, string $path): ?DraftError
    {
        if (($config['presentation_profile'] ?? null) !== self::PROFILE) {
            return new DraftError('platformer_presentation_required', "$path/presentation_profile", hint: 'Neues oder grafisch/mechanisch neu gestaltetes Produktionslevel: multiplane_v1 und die vollständige Bühnen-, Figuren- und Klangkonfiguration verwenden.');
        }
        try {
            self::registered($config, $path);
        } catch (DraftError $error) {
            return $error;
        }
        return null;
    }

    private static function audio(array $config, array $mission, array $definitions, string $world, string $path): array
    {
        if (($config['presentation_profile'] ?? null) !== self::PROFILE) {
            return [];
        }
        $root = $definitions['world'][$world] ?? [];
        $areaId = $mission['active_map_id'] ?? '';
        $area = $definitions['area'][$areaId] ?? (array_column($root['maps'] ?? [], null, 'id')[$areaId] ?? []);
        $errors = [];
        if (empty($mission['music_asset_id'] ?? $area['music_asset_id'] ?? $root['music_asset_id'] ?? null)) {
            $errors[] = new DraftError('platformer_presentation_required', "$path/music_asset_id", hint: 'Eigene oder freigegebene passende Musik an Mission, Gebiet oder Welt hinterlegen.');
        }
        $sounds = ['jump', 'land', 'mission_done'];
        if (preg_match('/[o*$?]/', implode('', $config['level']))) {
            $sounds[] = 'collect';
        }
        if (!empty($config['gates'])) {
            array_push($sounds, 'gate_right', 'gate_wrong');
        }
        if (!empty($config['physics_profile']['plates']) || !empty($config['physics_profile']['switches'])) {
            $sounds[] = 'repair';
        }
        foreach (array_unique($sounds) as $sound) {
            if (empty($root['sounds'][$sound])) {
                $errors[] = new DraftError('platformer_presentation_required', "/world/$world/sounds/$sound", hint: 'Tatsächlich genutzte Aktion mit passendem Weltgeräusch hinterlegen.');
            }
        }
        return $errors;
    }

    /** Exact release baseline: keep unchanged legacy configs, not arbitrary future bypasses. */
    public static function draft(array $definitions, array $base, string $world): array
    {
        $errors = [];
        $seen = [];
        $add = static function (?DraftError $error) use (&$errors, &$seen): void {
            if ($error !== null && !isset($seen[$error->path])) {
                $seen[$error->path] = true;
                $errors[] = $error;
            }
        };
        // A stable reused definition may gain new question-only variants on its unchanged geometry.
        foreach ($definitions['platformer'] ?? [] as $id => $definition) {
            $event = ['type' => 'platformer', 'config' => ['ref' => $id]];
            $existing = [];
            if (isset($base['platformer'][$id])) {
                foreach (DataFlow::configs($event, $base, "/platformer/$id") as $config) {
                    $existing[self::material($config)] = true;
                }
            }
            foreach (DataFlow::configs($event, $definitions, "/platformer/$id") as $path => $config) {
                if (!isset($existing[self::material($config)])) {
                    $add(self::requirement($config, $path));
                }
            }
        }
        foreach ($definitions['mission'] ?? [] as $id => $mission) {
            $existing = [];
            foreach ($base['mission'][$id]['events'] ?? [] as $event) {
                if (($event['type'] ?? null) === 'platformer') {
                    $hash = self::material($event['config']);
                    $existing[$hash] = ($existing[$hash] ?? 0) + 1;
                }
            }
            foreach ($mission['events'] ?? [] as $i => $event) {
                if (($event['type'] ?? null) !== 'platformer') {
                    continue;
                }
                $hash = self::material($event['config']);
                $reused = ($existing[$hash] ?? 0) > 0;
                if ($reused) {
                    --$existing[$hash];
                }
                foreach (DataFlow::configs($event, $definitions, "/mission/$id/events/$i") as $path => $config) {
                    if (!$reused) {
                        $add(self::requirement($config, $path));
                    }
                    foreach (self::audio($config, $mission, $definitions, $world, "/mission/$id") as $error) {
                        $add($error);
                    }
                }
            }
        }
        return $errors;
    }
}
