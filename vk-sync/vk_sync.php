<?php
/**
 * Ферма Митяй Live — автозагрузка постов группы ВК в свою ленту новостей.
 *
 * Что делает при каждом запуске:
 *  1. Берёт последние посты группы через API ВК (сервисный ключ приложения).
 *  2. Скачивает картинки к себе на хостинг (news/img/), уже скачанные не качает повторно.
 *  3. Пишет news/news.json — его читает сайт (index.html).
 *  4. Хранит только последние N постов (по умолчанию 150): старые посты и их картинки удаляет.
 *
 * Запуск: по расписанию (cron) командой  php /путь/к/vk-sync/vk_sync.php
 * или по ссылке  https://ваш-сайт/vk-sync/vk_sync.php?key=СЕКРЕТ  (если задан secret в config.php).
 * Настройка — в config.php (пример: config.example.php). Подробно — README.md.
 */

declare(strict_types=1);
error_reporting(E_ALL);

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) fail('Нет config.php — скопируйте config.example.php в config.php и заполните.');
$cfg = array_merge([
    'token'    => '',
    'group_id' => 0,
    'keep'     => 150,
    'out_dir'  => dirname(__DIR__) . '/news',
    'url_path' => 'news',
    'secret'   => '',
    'max_px'   => 1280,
    'api'      => 'https://api.vk.com/method/',
    'v'        => '5.199',
], require $cfgFile);

// Запуск по ссылке разрешён только с секретным ключом
if (PHP_SAPI !== 'cli') {
    header('Content-Type: text/plain; charset=utf-8');
    if ($cfg['secret'] === '' || !hash_equals((string)$cfg['secret'], (string)($_GET['key'] ?? ''))) {
        http_response_code(403); exit("Доступ запрещён\n");
    }
}
if (!$cfg['token'] || !$cfg['group_id']) fail('В config.php не заполнены token или group_id.');

$keep   = max(1, (int)$cfg['keep']);
$outDir = rtrim($cfg['out_dir'], '/');
$imgDir = $outDir . '/img';
if (!is_dir($imgDir) && !mkdir($imgDir, 0755, true)) fail("Не могу создать папку $imgDir");

// Не запускаемся дважды одновременно
$lock = fopen($outDir . '/.sync.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) { say('Уже выполняется другой запуск — выходим.'); exit(0); }

/* ---------- 1. Посты из ВК ---------- */
$gid = abs((int)$cfg['group_id']);
$items = [];
for ($offset = 0; $offset < $keep; $offset += 100) {
    $r = vk('wall.get', ['owner_id' => -$gid, 'count' => min(100, $keep - $offset), 'offset' => $offset]);
    $batch = $r['items'] ?? [];
    $items = array_merge($items, $batch);
    if (count($batch) < min(100, $keep - $offset)) break;
}
// закреплённый пост приходит первым — упорядочим всё по дате
usort($items, fn($a, $b) => $b['date'] <=> $a['date']);
$seen = [];
$items = array_values(array_filter($items, function ($p) use (&$seen) {
    if (isset($seen[$p['id']]) || !empty($p['marked_as_ads'])) return false;
    return $seen[$p['id']] = true;
}));
$items = array_slice($items, 0, $keep);

/* ---------- 2. Картинки ---------- */
$posts = []; $keepFiles = []; $downloaded = 0;
foreach ($items as $p) {
    $src = $p;
    if (empty($p['attachments']) && empty($p['text']) && !empty($p['copy_history'][0])) $src = $p['copy_history'][0]; // репост
    $text = trim($p['text'] ?? '') !== '' ? $p['text'] : ($src['text'] ?? '');
    $media = [];
    foreach (($src['attachments'] ?? []) as $a) {
        $m = null;
        if ($a['type'] === 'photo') $m = ['url' => bestSize($a['photo']['sizes'] ?? [], (int)$cfg['max_px'])];
        elseif ($a['type'] === 'video') {
            $v = $a['video'];
            $m = ['url' => bestSize($v['image'] ?? [], (int)$cfg['max_px']), 'video' => "https://vk.ru/video{$v['owner_id']}_{$v['id']}"];
        } elseif ($a['type'] === 'link' && !empty($a['link']['photo'])) {
            $m = ['url' => bestSize($a['link']['photo']['sizes'] ?? [], (int)$cfg['max_px']), 'href' => $a['link']['url'] ?? ''];
        }
        if (!$m || !$m['url']) continue;
        $file = $p['id'] . '_' . count($media) . '.jpg';
        $path = "$imgDir/$file";
        if (!is_file($path) || filesize($path) === 0) {
            $data = http($m['url']);
            if ($data === null) continue; // картинку не отдали — пропускаем, попробуем в следующий раз
            file_put_contents($path, $data); $downloaded++;
        }
        $keepFiles[$file] = true;
        $size = @getimagesize($path) ?: [0, 0];
        $media[] = array_filter(['src' => $cfg['url_path'] . '/img/' . $file, 'w' => $size[0], 'h' => $size[1],
            'video' => $m['video'] ?? null, 'href' => $m['href'] ?? null]);
    }
    $posts[] = ['id' => $p['id'], 'date' => $p['date'], 'text' => $text, 'link' => "https://vk.ru/wall-{$gid}_{$p['id']}", 'media' => $media];
}

/* ---------- 3. news.json (атомарно) ---------- */
$json = json_encode(['updated' => time(), 'group' => $gid, 'posts' => $posts], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$tmp = "$outDir/news.json.tmp";
file_put_contents($tmp, $json);
rename($tmp, "$outDir/news.json");

/* ---------- 4. Удаляем всё, что старше последних $keep постов ---------- */
$removed = 0;
foreach (scandir($imgDir) as $f) {
    if ($f[0] === '.' || isset($keepFiles[$f])) continue;
    if (@unlink("$imgDir/$f")) $removed++;
}
say(sprintf('Готово: постов %d, новых картинок %d, удалено старых %d.', count($posts), $downloaded, $removed));

/* ================= помощники ================= */
function bestSize(array $sizes, int $max): ?string {
    // самый большой вариант не шире $max (экономим место), иначе самый маленький из больших
    $w = fn($s) => (int)($s['width'] ?? 0);
    usort($sizes, fn($a, $b) => $w($a) <=> $w($b));
    $pick = null;
    foreach ($sizes as $s) if ($w($s) <= $max) $pick = $s;
    $pick = $pick ?? ($sizes[0] ?? null);
    return $pick['url'] ?? $pick['src'] ?? null;
}
function vk(string $method, array $params): array {
    global $cfg;
    $url = $cfg['api'] . $method . '?' . http_build_query($params + ['access_token' => $cfg['token'], 'v' => $cfg['v']]);
    $body = http($url);
    if ($body === null) fail("ВК не ответил на $method");
    $d = json_decode($body, true);
    if (!empty($d['error'])) fail('Ошибка ВК: ' . ($d['error']['error_msg'] ?? 'неизвестно') . ' (код ' . ($d['error']['error_code'] ?? '?') . ')');
    return $d['response'] ?? [];
}
function http(string $url): ?string {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 30,
            CURLOPT_USERAGENT => 'MityaFarmNews/1.0']);
        $body = curl_exec($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
        return ($body !== false && $code < 400) ? $body : null;
    }
    $body = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 30, 'header' => "User-Agent: MityaFarmNews/1.0\r\n"]]));
    return $body === false ? null : $body;
}
function say(string $m): void { echo '[' . date('Y-m-d H:i:s') . "] $m\n"; }
function fail(string $m): void { if (PHP_SAPI !== 'cli') http_response_code(500); say('ОШИБКА: ' . $m); exit(1); }
