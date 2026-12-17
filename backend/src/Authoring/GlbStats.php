<?php

declare(strict_types=1);

namespace App\Authoring;

final class GlbStats
{
    public static function read(string $bytes): array
    {
        $error = new DraftError('invalid_glb', '/bytes');
        if (strlen($bytes) < 20 || substr($bytes, 0, 8) !== "glTF\x02\0\0\0" || substr($bytes, 16, 4) !== 'JSON') {
            throw $error;
        }
        $header = unpack('Vlength/Vjson', $bytes, 8);
        $end = 20 + $header['json'];
        if ($header['length'] !== strlen($bytes) || $end > strlen($bytes) || $end % 4 !== 0) {
            throw $error;
        }
        if ($end < strlen($bytes) && (substr($bytes, $end + 4, 4) !== "BIN\0"
            || $end + 8 + unpack('V', $bytes, $end)[1] !== strlen($bytes) || strlen($bytes) % 4 !== 0)) {
            throw $error;
        }
        $doc = json_decode(substr($bytes, 20, $header['json']), false, 64);
        if (($doc->asset->version ?? null) !== '2.0') {
            throw $error;
        }
        $stats = ['triangles' => 0];
        foreach (['buffers', 'images', 'accessors', 'meshes', 'materials', 'textures', 'nodes', 'skins', 'animations'] as $name) {
            $entries = $doc->$name ?? [];
            if (!is_array($entries)) {
                throw $error;
            }
            foreach ($entries as $entry) {
                if (!is_object($entry) || property_exists($entry, 'uri')) {
                    throw new DraftError('invalid_glb_resource', '/bytes/' . $name);
                }
            }
            $stats[$name] = count($entries);
        }
        foreach ($doc->meshes ?? [] as $mesh) {
            if (!is_array($mesh->primitives ?? null) || !$mesh->primitives) {
                throw $error;
            }
            foreach ($mesh->primitives as $primitive) {
                $index = $primitive->indices ?? $primitive->attributes->POSITION ?? null;
                if (!is_int($index) || !is_int($count = $doc->accessors[$index]->count ?? null) || $count < 1 || $count > 0xffffffff) {
                    throw $error;
                }
                $stats['triangles'] += match ($primitive->mode ?? 4) {
                    4 => intdiv($count, 3),
                    5, 6 => max(0, $count - 2),
                    0, 1, 2, 3 => 0,
                    default => throw $error,
                };
            }
        }
        return $stats;
    }
}
