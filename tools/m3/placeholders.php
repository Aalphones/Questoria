<?php

declare(strict_types=1);

// php placeholders.php <json> <zielordner>  — legt fehlende Medien als neutrale Platzhalter an.
$spec = json_decode(file_get_contents($argv[1]), true, 512, JSON_THROW_ON_ERROR);
$dir = $argv[2];
@mkdir($dir, 0777, true);
$i = 0;
foreach ($spec['media'] as $name => $role) {
    ++$i;
    $path = "$dir/$name";
    if (is_file($path)) {
        continue;
    }
    if ($role === 'voice') {
        $pcm = '';
        for ($n = 0; $n < 8000; ++$n) {
            $pcm .= pack('v', (int) (2000 * sin(2 * M_PI * 440 * $n / 16000)));
        }
        file_put_contents($path, 'RIFF' . pack('V', 36 + strlen($pcm)) . 'WAVEfmt ' . pack('VvvVVvv', 16, 1, 1, 16000, 32000, 2, 16) . 'data' . pack('V', strlen($pcm)) . $pcm);
        continue;
    }
    $image = imagecreatetruecolor(256, 256);
    imagefill($image, 0, 0, imagecolorallocate($image, (17 * $i) % 200 + 30, 125, 230 - (13 * $i) % 150));
    imagepng($image, $path);
}
echo "ok\n";
