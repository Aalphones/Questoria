<?php

declare(strict_types=1);

namespace App\Authoring;

/** Reports likely missing authored art, not aesthetic quality or playability. */
final class VisualReadiness
{
    private static function art(mixed $value): bool
    {
        return (is_string($value) && preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|webp|jpe?g|avif)$/iD', $value) === 1)
            || (is_array($value) && (isset($value['$bind']) || self::art($value['$asset']['id'] ?? null)));
    }

    public static function check(array $defs): array
    {
        $warnings = [];
        $world = array_values($defs['world'] ?? [])[0] ?? [];
        $kit = $world['look']['ui_art'] ?? [];
        $panel = self::art($kit['panel_frame'] ?? null);
        $button = self::art($kit['button_surface'] ?? null);
        $check = static function (string $type, mixed $c, string $path) use (&$warnings, $kit, $panel, $button): void {
            if (!is_array($c) || isset($c['$bind'])) {
                return;
            }
            $need = static function (bool $has, string $field, string $hint) use (&$warnings, $path): void {
                if (!$has) {
                    $warnings[] = ['code' => 'visual_fallback', 'path' => "$path/$field",
                        'message' => 'Mögliche grafische Ersatzdarstellung.', 'hint' => $hint];
                }
            };
            $list = static function (mixed $rows, string $field, string $asset, string $hint) use ($need): void {
                if (!is_array($rows) || isset($rows['$bind'])) {
                    return;
                }
                foreach ($rows as $i => $row) {
                    if (is_array($row) && !isset($row['$bind'])) {
                        $need(self::art($row[$asset] ?? null), "$field/$i/$asset", $hint);
                    }
                }
            };
            $a = static fn (mixed $v): bool => self::art($v);
            $skin = $c['ui_skin'] ?? [];
            $wood = ($skin['preset'] ?? null) === 'wood';
            switch ($type) {
                case 'logic_path':
                    if (in_array($c['mode'] ?? '', ['robot', 'path'], true)) {
                        $art = $c['art'] ?? [];
                        $need($a($c['sprite'] ?? null), 'sprite', 'Freigestellte bewegte Figur für die Programmierung.');
                        if (($c['mode'] ?? '') === 'robot') {
                            $need($a($art['command_block'] ?? null), 'art/command_block', 'Ein gestalteter physischer Programmierbaustein.');
                        }
                        $board = implode('', is_array($c['board'] ?? null) ? array_filter($c['board'], 'is_string') : []);
                        foreach (['#' => ['wall'], 'G' => ['goal'], 'K' => ['key'], 'D' => ['door_closed', 'door_open'], 'X' => ['switch_off', 'switch_on']] as $symbol => $assets) {
                            if (str_contains($board, $symbol)) {
                                foreach ($assets as $asset) {
                                    $need($a($art[$asset] ?? null), 'art/'.$asset, 'Freigestelltes, passendes Spielobjekt.');
                                }
                            }
                        }
                    } elseif (($c['mode'] ?? '') === 'network') {
                        $aSet = $c['network_art'] ?? [];
                        $need($a($aSet['source'] ?? null), 'network_art/source', 'Gestaltete Energiequelle.');
                        $need($a($aSet['goal'] ?? null), 'network_art/goal', 'Gestaltetes Zielobjekt.');
                    }
                    break;
                case 'sorting':
                    if (($c['presentation'] ?? '') === 'scene' || array_filter($c['items'] ?? [], static fn ($v) => is_array($v) && self::art($v['image'] ?? null))) {
                        $list($c['categories'] ?? [], 'categories', 'container_image', 'Gestaltete Sortierbehälter statt Karten.');
                        $list($c['items'] ?? [], 'items', 'image', 'Freigestellte Gegenstände.');
                    }
                    break;
                case 'multiple_choice':
                    if (($c['presentation'] ?? '') === 'scene') {
                        $list($c['options'] ?? [], 'options', 'image', 'Bildantworten für Szenenmodus.');
                    }
                    break;
                case 'light_sequence':
                    if (!$a($c['instrument_background'] ?? null) && !in_array($c['mode'] ?? '', ['repeat', 'continue'], true)) {
                        $list($c['signals'] ?? [], 'signals', 'image', 'Instrument oder gestaltete Pads statt Kreis.');
                    }
                    break;
                case 'text_input':
                    if (($c['input_type'] ?? '') !== 'number') {
                        break;
                    }
                    $need($wood || $a($skin['frame_asset_id'] ?? null) || $panel, 'ui_skin/frame_asset_id', 'Thematischer Rahmen.');
                    if (!$wood && !$button) {
                        $all = false;
                        $keys = [];
                        foreach ($skin['keycaps'] ?? [] as $k) {
                            if (!$a($k['sprite_asset_id'] ?? null)) {
                                continue;
                            }
                            if (!isset($k['key'])) {
                                $all = true;
                            } else {
                                $keys[] = $k['key'];
                            }
                        }
                        $need($all || (!array_diff(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '-', 'erase', 'submit'], $keys)
                            && (in_array(',', $keys, true) || in_array('.', $keys, true))), 'ui_skin/keycaps', 'Tastenobjekte statt nackter CSS-Tasten.');
                    }
                    break;
                case 'number_line':
                    $need($wood || $a($skin['frame_asset_id'] ?? null) || $panel, 'ui_skin/frame_asset_id', 'Thematisch gestalteter Zahlenstrahl.');
                    break;
                case 'measuring_tool':
                    $instrument = $c['instrument'] ?? '';
                    if (in_array($instrument, ['clock', 'fill', 'thermometer', 'balance', 'ruler', 'timeline'], true)) {
                        $need($a($skin['frame_asset_id'] ?? null) || (in_array($instrument, ['ruler', 'timeline'], true) && ($wood || $panel)), 'ui_skin/frame_asset_id', 'Passendes Instrument statt gezeichneter Ersatzform.');
                        if (in_array($instrument, ['clock', 'fill', 'thermometer'], true) && $a($skin['frame_asset_id'] ?? null)) {
                            $need(isset($c['instrument_window']), 'instrument_window', 'Grafiköffnung und tatsächliche Messskala genau registrieren.');
                        }
                    }
                    break;
                case 'grid_puzzle':
                    $need($a($c['frame_asset_id'] ?? null) || $panel, 'frame_asset_id', 'Gestaltetes Spielbrett.');
                    if (($c['mode'] ?? '') !== 'slide') {
                        $list($c['palette'] ?? [], 'palette', 'sprite', 'Erkennbare Spielsteine.');
                    }
                    break;
                case 'quantity_board':
                    $list($c['groups'] ?? [], 'groups', 'image', 'Gegenstandsgrafik für Mengen.');
                    break;
                case 'platformer':
                    $look = $c['look'] ?? [];
                    $run = is_array($look['hero']['run'] ?? null) ? $look['hero']['run'] : [];
                    $need($a($look['hero']['idle']['sprite'] ?? null) || array_filter($run, static fn ($f) => self::art($f['sprite'] ?? null)) !== [], 'look/hero', 'Charakter-Sprite.');
                    $need(array_filter($look['layers'] ?? [], static fn ($f) => self::art($f['background'] ?? null)) !== [], 'look/layers', 'Illustrierte Hintergrundebene.');
                    if (isset($c['level']['$bind'])) {
                        break;
                    }
                    $signs = implode('', array_filter((array) ($c['level'] ?? []), 'is_string'));
                    foreach (['#' => 'solid', '=' => 'platform', '^' => 'gutter', 'x' => 'crate', 'lL' => 'glow', 'wW' => 'critter', '?MFG' => 'box', 'T' => 'door', 'C' => 'checkpoint', 'o' => 'thread', '*' => 'button', '$' => 'treasure'] as $s => $tile) {
                        if (strpbrk($signs, $s) !== false && ($tile !== 'solid' || empty($look['segments']))) {
                            $need($a($look['tiles'][$tile]['prop'] ?? null), 'look/tiles/'.$tile.'/prop', 'Passende Grafik für tatsächlich benutzte Kachel.');
                        }
                    }
                    break;
                case 'runner':
                    $need($a($c['player_sprite'] ?? null) || $a($c['player_animation']['idle']['sprite'] ?? null), 'player_sprite', 'Spielfigur statt Ersatzgrafik.');
                    if (($c['profile'] ?? 'ground') !== 'flight') {
                        foreach (['road_texture', 'side_texture'] as $field) {
                            $need($a($c[$field]['texture_asset_id'] ?? null), $field, 'Gestaltetes Streckenmaterial.');
                        }
                    }
                    $need(empty($c['show_piece_labels']), 'show_piece_labels', 'Labels im Spiel nur absichtlich einblenden.');
                    break;
                case 'micro_rally':
                    $course = ($c['background_mode'] ?? null) === 'course' && ($a($c['background'] ?? null) || !empty($c['background_base_tiles']));
                    $need($course || ($a($c['ground_texture']['texture_asset_id'] ?? null) && $a($c['road_texture']['texture_asset_id'] ?? null)), 'background', 'Registrierte Streckenleinwand oder Boden- und Straßenmaterial.');
                    foreach ($c['vehicles'] ?? [] as $i => $v) {
                        $need($a($v['race_sprite'] ?? null) || $a($v['sprite'] ?? null), "vehicles/$i/race_sprite", 'Autosprite in Rennansicht.');
                    }
                    foreach ($c['ramps'] ?? [] as $i => $ramp) {
                        $need($a($c['ramp_texture']['texture_asset_id'] ?? null) || $a($ramp['sprite'] ?? null), "ramps/$i", 'Rampengrafik.');
                    }
                    break;
                case 'dress_up':
                    $need($a($c['figure']['sprite'] ?? null), 'figure/sprite', 'Zusammenhängende Figur.');
                    $need($a($c['wardrobe_sprite'] ?? null) || $a($c['wardrobe_background'] ?? null), 'wardrobe_sprite', 'Gestaltete, vorzugsweise freigestellte Garderobe als Vordergrundebene.');
                    $list($c['items'] ?? [], 'items', 'sprite', 'Freigestellte Kleidung.');
                    break;
                case 'hill_climb':
                    if (($c['physics_profile'] ?? null) === 'hill-sailing-v1') {
                        $need($a($c['sailing']['hull_asset_id'] ?? null), 'sailing/hull_asset_id', 'Freigestelltes Rumpfbild.');
                    } elseif (($c['physics_profile'] ?? null) === 'hill-mount-v1') {
                        foreach (['body', 'head', 'tail', 'rider', 'fore_upper', 'fore_lower', 'fore_hoof', 'hind_upper', 'hind_lower', 'hind_hoof'] as $part) {
                            $need($a($c['rigid_mount_art'][$part]['sprite'] ?? null), "rigid_mount_art/$part/sprite", 'Registrierter separater Reittier-/Beinteil.');
                        }
                    } elseif (($c['physics_profile'] ?? null) === 'hill-rigid-v1') {
                        foreach (['body_asset_id', 'rear_tire_asset_id', 'front_tire_asset_id', 'suspension_asset_id'] as $layer) {
                            $need($a($c['rigid_vehicle_art'][$layer] ?? null), "rigid_vehicle_art/$layer", 'Passendes freigestelltes registriertes Fahrzeugteil.');
                        }
                        if (isset($c['rigid_trailer'])) {
                            foreach (['body_asset_id', 'tire_asset_id', 'suspension_asset_id'] as $layer) {
                                $need($a($c['rigid_trailer'][$layer] ?? null), "rigid_trailer/$layer", 'Passendes freigestelltes Anhängerteil.');
                            }
                        }
                        if (isset($c['rigid_rider'])) {
                            $need($a($c['rigid_rider']['sprite'] ?? null), 'rigid_rider/sprite', 'Freigestellter registrierter Fahrer.');
                        }
                    } else {
                        $need($a($c['vehicle_asset_id'] ?? null) || !empty($c['vehicle_animation']), 'vehicle_asset_id', 'Fahrzeug-Sprite.');
                    }
                    $need($a($c['background_asset_id'] ?? null), 'background_asset_id', 'Passende Umgebung.');
                    $need($a($c['terrain_texture']['texture_asset_id'] ?? null), 'terrain_texture', 'Gestaltetes Bodenmaterial.');
                    if (!empty($c['coins'])) {
                        $need($a($c['coin_sprite_asset_id'] ?? null), 'coin_sprite_asset_id', 'Gestaltetes Sammelmotiv.');
                    }
                    $need($a($c['goal_sprite_asset_id'] ?? null), 'goal_sprite_asset_id', 'Gestalteter Zielmarker.');
                    break;
                case 'squad_battle':
                    $list($c['heroes'] ?? [], 'heroes', 'sprite', 'Helden-Sprite.');
                    break;
                case 'lane_tower':
                    $list($c['defenders'] ?? [], 'defenders', 'sprite_asset_id', 'Verteidiger-Sprite.');
                    $list($c['enemies'] ?? [], 'enemies', 'sprite_asset_id', 'Gegner-Sprite.');
                    $need($a($c['tile_art']['land'] ?? null), 'tile_art/land', 'Thematisch gestaltete Spielfeldfläche.');
                    foreach (array_unique(array_column($c['terrain'] ?? [], 'kind')) as $tile) {
                        $need($a($c['tile_art'][$tile] ?? null), 'tile_art/'.$tile, 'Geländeart visuell erkennbar.');
                    }
                    break;
                case 'strategy_simulation':
                    $list($c['units'] ?? [], 'units', 'sprite_asset_id', 'Einheiten-Sprite.');
                    $list($c['buildings'] ?? [], 'buildings', 'sprite_asset_id', 'Gebäude-Sprite.');
                    $need($a($c['terrain_art']['board'] ?? null) || $a($c['terrain_art']['land'] ?? null) || array_filter($c['terrain']['tiles'] ?? [], static fn ($tile) => self::art($tile['sprite_asset_id'] ?? null)) !== [], 'terrain_art/land', 'Thematisch gestaltetes Strategiegelände.');
                    break;
                case 'card_duel':
                    $list($c['cards'] ?? [], 'cards', 'sprite', 'Kartenillustration.');
                    break;
                case 'interaction_scene':
                    $list($c['scenes'] ?? [], 'scenes', 'background', 'Szenengrafik.');
                    foreach ($c['scenes'] ?? [] as $i => $scene) {
                        $list($scene['layers'] ?? [], "scenes/$i/layers", 'sprite', 'Freigestellte Spielobjekte.');
                    }
                    foreach ($c['tools'] ?? [] as $i => $tool) {
                        if (isset($tool['sprite'])) {
                            $need($a($tool['sprite']), "tools/$i/sprite", 'Reales Werkzeug als Spielgrafik.');
                        }
                    }
                    break;
                case 'dialog':
                    foreach ($c['lines'] ?? [] as $i => $line) {
                        if (isset($line['sprite'])) {
                            $need($a($line['sprite']), "lines/$i/sprite", 'Freigestellte Figur.');
                        }
                    }
                    break;
                case 'storybook':
                    $list($c['pages'] ?? [], 'pages', 'illustration', 'Illustrierte Bildergeschichte.');
                    foreach ($c['pages'] ?? [] as $i => $page) {
                        $list($page['layers'] ?? [], "pages/$i/layers", 'sprite', 'Freigestellte animierte Bildebene.');
                        $list($page['stage']['objects'] ?? [], "pages/$i/stage/objects", 'sprite', 'Freigestelltes Schauspielobjekt.');
                        if (isset($page['stage']['background_asset_id'])) {
                            $need($a($page['stage']['background_asset_id']), "pages/$i/stage/background_asset_id", 'Separater atmosphärischer Hintergrund.');
                        }
                    }
                    break;
                case 'image_search':
                    $need($a($c['image'] ?? null), 'image', 'Vollständiges Suchbild.');
                    foreach ($c['targets'] ?? [] as $i => $target) {
                        if (isset($target['layer'])) {
                            $need($a($target['layer']['sprite'] ?? null), "targets/$i/layer/sprite", 'Reales Suchobjekt.');
                        }
                    }
                    break;
                case 'creative':
                    if (isset($c['background'])) {
                        $need($a($c['background']), 'background', 'Gestaltete Malfläche.');
                    }
                    if (($c['mode'] ?? '') === 'mix') {
                        $need($a($kit['mix_vessel'] ?? null), 'mode', 'Gestalteter Farbtopf im Weltkleid.');
                    }
                    break;
                case 'assembly_composer':
                    if (!in_array($c['mode'] ?? '', ['syllable', 'sequence'], true)) {
                        foreach ($c['parts'] ?? [] as $i => $part) {
                            $need($a($part['sprite'] ?? null) || $a($part['image'] ?? null), "parts/$i/image", 'Freigestelltes Bauteil.');
                        }
                    }
                    break;
                case 'gesture':
                    if (($c['effect']['kind'] ?? '') === 'reveal') {
                        $need($a($c['effect']['sprite'] ?? null), 'effect/sprite', 'Freigestellter Zauberfund.');
                    }
                    break;
                case 'generate':
                case 'compose':
                case 'reveal':
                    $display = $type === 'reveal' ? $c : ($c['presentation'] ?? []);
                    foreach (['covered', 'visible'] as $side) {
                        foreach ($display[$side]['items'] ?? [] as $i => $item) {
                            if (isset($item['image']) && empty($item['hidden'])) {
                                $need($a($item['image']), "$side/items/$i/image", 'Gestaltetes Präsentationsobjekt.');
                            }
                        }
                        foreach ($display[$side]['layers'] ?? [] as $i => $layer) {
                            $need($a($layer['image'] ?? null), "$side/layers/$i/image", 'Echte Bildebene der Präsentation.');
                        }
                    }
                    break;
                case 'reward':
                    if (($c['presentation'] ?? '') === 'booster') {
                        $need($a($kit['booster_pack'] ?? null), 'presentation', 'Gestaltete Booster-Verpackung im Weltkleid.');
                    }
                    break;
            }
        };
        foreach ($defs['mission'] ?? [] as $id => $mission) {
            if (isset($mission[StoryCanon::DEPRECATED])) {
                continue;
            }
            foreach ($mission['events'] ?? [] as $i => $event) {
                if (!isset($event['config']['ref'])) {
                    $check($event['type'], $event['config'] ?? [], "/mission/$id/events/$i/config");
                }
            }
        }
        foreach ($defs as $kind => $rows) {
            foreach ($rows as $id => $object) {
                if (isset($object[StoryCanon::DEPRECATED])) {
                    continue;
                }
                foreach ($object['variants'] ?? [] as $v => $cfg) {
                    $path = "/$kind/$id/variants/$v";
                    if (isset($cfg['pool'])) {
                        foreach ($cfg['pool'] as $i => $entry) {
                            $check($kind, $entry, "$path/pool/$i");
                        }
                    } elseif (isset($cfg['generated']['template'])) {
                        $check($kind, $cfg['generated']['template'], "$path/generated/template");
                    } else {
                        $check($kind, $cfg, $path);
                    }
                }
            }
        }
        foreach ($defs['world'] ?? [] as $id => $world) {
            if (isset($world['single_game'])) {
                $game = $world['single_game'];
                $check($game['kind'], $game['config'] ?? [], "/world/$id/single_game/config");
                foreach ($game['tracks'] ?? [] as $i => $track) {
                    $check($game['kind'], $track['config'] ?? [], "/world/$id/single_game/tracks/$i/config");
                }
            }
        }
        return $warnings;
    }
}
