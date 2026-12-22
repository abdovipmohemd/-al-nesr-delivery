<?php
declare(strict_types=1);
/* النسر للتوصيل — واجهة API
   PHP 8 + PDO (MySQL/MariaDB للإنتاج، SQLite للتجربة المحلية)
   أمان: password_hash للأرقام السرية، جلسات خادم، CSRF، Prepared Statements، قفل بعد محاولات فاشلة. */

$configFile = __DIR__ . '/config.php';
$config = file_exists($configFile) ? require $configFile : [
    'db_driver' => 'sqlite',
    'db_path'   => __DIR__ . '/data/al-nesr.sqlite',
    // لا يوجد رقم أدمن افتراضي: صاحب الشركة بيختاره أول مرة ويتخزن مشفرًا في قاعدة البيانات.
    'demo_mode' => false,
    'company'   => 'النسر للتوصيل',
];

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/']);
session_start();
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24));

function db(): PDO {
    global $config;
    static $pdo = null;
    if ($pdo) return $pdo;
    if (($config['db_driver'] ?? 'sqlite') === 'mysql') {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_name']);
        $pdo = new PDO($dsn, $config['db_user'], $config['db_pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } else {
        $dir = dirname($config['db_path']);
        if (!is_dir($dir)) mkdir($dir, 0775, true);
        $pdo = new PDO('sqlite:' . $config['db_path'], null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec('PRAGMA journal_mode=WAL');
    }
    initSchema($pdo);
    return $pdo;
}

function initSchema(PDO $pdo): void {
    global $config;
    $mysql = ($config['db_driver'] ?? 'sqlite') === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $ts = $mysql ? 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP' : "TEXT DEFAULT (datetime('now'))";
    $eng = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS shops (id $pk, name VARCHAR(160) NOT NULL, phone VARCHAR(32) DEFAULT '', address VARCHAR(255) DEFAULT '', zone VARCHAR(80) DEFAULT 'المنصورة', rating DOUBLE DEFAULT 0, lat DOUBLE NULL, lng DOUBLE NULL, pin_hash VARCHAR(255) NOT NULL, is_demo INT DEFAULT 0, created_at $ts)$eng");
    $pdo->exec("CREATE TABLE IF NOT EXISTS couriers (id $pk, name VARCHAR(160) NOT NULL, phone VARCHAR(32) DEFAULT '', vehicle VARCHAR(80) DEFAULT '', zone VARCHAR(80) DEFAULT 'المنصورة', rating DOUBLE DEFAULT 0, pin_hash VARCHAR(255) NOT NULL, is_online INT DEFAULT 0, lat DOUBLE NULL, lng DOUBLE NULL, last_seen TEXT NULL, is_demo INT DEFAULT 0, created_at $ts)$eng");
    $pdo->exec("CREATE TABLE IF NOT EXISTS orders (id $pk, code VARCHAR(24) NOT NULL UNIQUE, shop_id INT NOT NULL, courier_id INT NULL, customer_name VARCHAR(160) NOT NULL, customer_phone VARCHAR(32) NOT NULL, customer_address VARCHAR(255) NOT NULL, details TEXT, cod_amount DECIMAL(10,2) DEFAULT 0, delivery_fee DECIMAL(10,2) DEFAULT 0, status VARCHAR(24) DEFAULT 'new', pickup_code VARCHAR(8) NULL, confirm_code VARCHAR(8) NULL, pickup_lat DOUBLE NULL, pickup_lng DOUBLE NULL, drop_lat DOUBLE NULL, drop_lng DOUBLE NULL, settled INT DEFAULT 0, is_demo INT DEFAULT 0, created_at $ts, updated_at $ts)$eng");
    $pdo->exec("CREATE TABLE IF NOT EXISTS events (id $pk, order_id INT NULL, type VARCHAR(40) NOT NULL, message VARCHAR(255) NOT NULL, created_at $ts)$eng");
    $pdo->exec("CREATE TABLE IF NOT EXISTS login_attempts (id $pk, attempt_key VARCHAR(120) NOT NULL, created_at $ts)$eng");
    $pdo->exec("CREATE TABLE IF NOT EXISTS settings (setting_key VARCHAR(80) PRIMARY KEY, setting_value TEXT NULL)$eng");
    foreach (['shops','couriers'] as $t) {
        try { $pdo->exec("ALTER TABLE $t ADD COLUMN zone VARCHAR(80) DEFAULT 'المنصورة'"); } catch (Throwable $e) {}
        try { $pdo->exec("ALTER TABLE $t ADD COLUMN rating DOUBLE DEFAULT 0"); } catch (Throwable $e) {}
    }
    try { $pdo->exec("ALTER TABLE orders ADD COLUMN pickup_code VARCHAR(8) NULL"); } catch (Throwable $e) {}
    // ترحيل الطلبات القديمة: كود الاستلام من المحل أرقام بس زي 444
    foreach ($pdo->query("SELECT id, pickup_code, confirm_code FROM orders WHERE pickup_code IS NULL OR pickup_code='' OR pickup_code LIKE '#%'")->fetchAll() as $row) {
        $digits = preg_replace('/\D/', '', (string)($row['pickup_code'] ?: ($row['confirm_code'] ?? '')));
        $code = str_pad(substr($digits !== '' ? $digits : (string)random_int(100, 999), -3), 3, '0', STR_PAD_LEFT);
        $pdo->prepare('UPDATE orders SET pickup_code=? WHERE id=?')->execute([$code, $row['id']]);
    }
    // بيانات المحل/المندوب التجريبية لا تُنشأ إلا في وضع التجربة الصريح.
    if (!empty($config['demo_mode']) || !empty($config['seed_demo'])) seedDemo($pdo);
}

function seedDemo(PDO $pdo): void {
    $count = (int)$pdo->query('SELECT COUNT(*) c FROM shops')->fetch()['c'];
    if ($count > 0) return;
    $ins = $pdo->prepare('INSERT INTO shops (name,phone,address,zone,rating,lat,lng,pin_hash,is_demo) VALUES (?,?,?,?,?,?,?,?,1)');
    $ins->execute(['مطعم النسر (تجريبي)', '01000000001', 'شارع الجيش، المنصورة', 'المنصورة', 4.8, 31.0409, 31.3785, password_hash('1111', PASSWORD_DEFAULT)]);
    $shopId = (int)$pdo->lastInsertId();
    $ins->execute(['محل النور (تجريبي)', '01000000002', 'شارع البحر، طلخا', 'طلخا', 4.6, 31.058, 31.360, password_hash('1111', PASSWORD_DEFAULT)]);
    $ins->execute(['محل ميت غمر (تجريبي)', '01000000003', 'وسط ميت غمر', 'ميت غمر', 4.7, 30.716, 31.260, password_hash('1111', PASSWORD_DEFAULT)]);
    $insC = $pdo->prepare('INSERT INTO couriers (name,phone,vehicle,zone,rating,pin_hash,is_online,lat,lng,is_demo) VALUES (?,?,?,?,?,?,1,?,?,1)');
    $insC->execute(['محمد أيمن (تجريبي)', '01100000001', 'موتوسيكل', 'المنصورة', 4.9, password_hash('2222', PASSWORD_DEFAULT), 31.045, 31.385]);
    $insC->execute(['أحمد سامي (تجريبي)', '01100000002', 'موتوسيكل', 'طلخا', 4.7, password_hash('2222', PASSWORD_DEFAULT), 31.055, 31.365]);
    $insC->execute(['كريم حسن (تجريبي)', '01100000003', 'موتوسيكل', 'أجا', 4.5, password_hash('2222', PASSWORD_DEFAULT), 30.94, 31.29]);
    $insO = $pdo->prepare('INSERT INTO orders (code,shop_id,customer_name,customer_phone,customer_address,details,cod_amount,delivery_fee,status,pickup_code,confirm_code,pickup_lat,pickup_lng,drop_lat,drop_lng,is_demo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)');
    $insO->execute(['DLV-1001', $shopId, 'عميل تجريبي', '01200000001', 'حي الجامعة، المنصورة', 'طلب تجريبي للعرض', 155, 35, 'new', '444', '444', 31.0409, 31.3785, 31.032, 31.365]);
}

function jsonOut($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function body(): array {
    $raw = file_get_contents('php://input');
    if (strlen($raw) > 65536) jsonOut(['error' => 'الطلب كبير جدًا'], 413);
    $d = json_decode($raw ?: '{}', true);
    return is_array($d) ? $d : [];
}
function str($v, int $max = 255): string { return mb_substr(trim((string)($v ?? '')), 0, $max); }
function num($v): float { return is_numeric($v) ? (float)$v : 0.0; }
function coord($v) { return is_numeric($v) ? (float)$v : null; }
function user(): ?array { return $_SESSION['user'] ?? null; }
function requireRole(array $roles): array {
    $u = user();
    if (!$u || !in_array($u['role'], $roles, true)) jsonOut(['error' => 'غير مصرح'], 401);
    return $u;
}
function checkCsrf(array $b): void {
    $t = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($b['_csrf'] ?? '');
    if (!hash_equals($_SESSION['csrf'] ?? '', (string)$t)) jsonOut(['error' => 'رمز الحماية غير صحيح، حدّث الصفحة'], 403);
}
function logEvent(PDO $pdo, ?int $orderId, string $type, string $msg): void {
    $pdo->prepare('INSERT INTO events (order_id,type,message) VALUES (?,?,?)')->execute([$orderId, $type, $msg]);
}
function haversine($lat1, $lng1, $lat2, $lng2): float {
    if ($lat1 === null || $lat2 === null) return 1e9;
    $r = 6371; $dLat = deg2rad($lat2 - $lat1); $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat/2)**2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng/2)**2;
    return $r * 2 * atan2(sqrt($a), sqrt(1 - $a));
}
function cleanOrder(array $o, ?array $u): array {
    foreach (['cod_amount','delivery_fee'] as $k) $o[$k] = (float)$o[$k];
    foreach (['id','shop_id','courier_id','settled','is_demo'] as $k) $o[$k] = $o[$k] === null ? null : (int)$o[$k];
    if (empty($o['pickup_code']) && !empty($o['confirm_code'])) $o['pickup_code'] = str_pad(substr(preg_replace('/\D/', '', (string)$o['confirm_code']), -3), 3, '0', STR_PAD_LEFT);
    if ($u && $u['role'] === 'courier') { unset($o['pickup_code'], $o['confirm_code']); } // كود استلام المحل ما يظهرش للطيّار
    else unset($o['confirm_code']);
    return $o;
}

function adminPinHash(PDO $pdo): ?string {
    $st = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key='admin_pin_hash'");
    $st->execute(); $v = $st->fetchColumn();
    return $v ? (string)$v : null;
}
function demoMode(): bool { global $config; return !empty($config['demo_mode']) || !empty($config['seed_demo']); }

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$pdo = db();

try {
switch ($action) {

case 'me':
    jsonOut(['user' => user(), 'csrf' => $_SESSION['csrf'], 'company' => $config['company'] ?? 'النسر للتوصيل',
             'needs_setup' => adminPinHash($pdo) === null, 'demo_mode' => demoMode()]);

case 'setup_admin': { // أول تشغيل فقط: صاحب الشركة يختار رقم الأدمن بنفسه
    if ($method !== 'POST') jsonOut(['error' => 'method'], 405);
    $b = body(); checkCsrf($b);
    if (adminPinHash($pdo) !== null) jsonOut(['error' => 'رقم الأدمن متعيّن بالفعل'], 409);
    $pin = str($b['pin'] ?? '', 64);
    if (strlen($pin) < 6) jsonOut(['error' => 'اختار رقم سري 6 خانات على الأقل'], 422);
    if (!hash_equals($pin, str($b['pin_confirm'] ?? '', 64))) jsonOut(['error' => 'الرقمين مش زي بعض'], 422);
    $pdo->prepare("INSERT INTO settings (setting_key, setting_value) VALUES ('admin_pin_hash', ?)")
        ->execute([password_hash($pin, PASSWORD_DEFAULT)]);
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['user'] = ['role' => 'admin', 'id' => 0, 'name' => 'الأدمن'];
    jsonOut(['user' => $_SESSION['user'], 'csrf' => $_SESSION['csrf']]);
}

case 'directory': // أسماء المحلات والمناديب لشاشة الدخول فقط
    $where = demoMode() ? '' : ' WHERE is_demo=0';
    $shops = $pdo->query("SELECT id,name,is_demo FROM shops$where ORDER BY name")->fetchAll();
    $couriers = $pdo->query("SELECT id,name,is_demo FROM couriers$where ORDER BY name")->fetchAll();
    jsonOut(['shops' => $shops, 'couriers' => $couriers]);

case 'login': {
    if ($method !== 'POST') jsonOut(['error' => 'method'], 405);
    $b = body(); checkCsrf($b);
    $role = str($b['role'] ?? '', 20); $id = (int)($b['id'] ?? 0); $pin = str($b['pin'] ?? '', 32);
    if (!in_array($role, ['admin','shop','courier'], true) || $pin === '') jsonOut(['error' => 'بيانات ناقصة'], 422);
    $key = $role . ':' . $id . ':' . ($_SERVER['REMOTE_ADDR'] ?? '');
    $since = date('Y-m-d H:i:s', time() - 600);
    $st = $pdo->prepare('SELECT COUNT(*) c FROM login_attempts WHERE attempt_key=? AND created_at>?');
    $st->execute([$key, $since]);
    if ((int)$st->fetch()['c'] >= 5) jsonOut(['error' => 'محاولات كتير غلط، استنى 10 دقايق'], 429);
    $ok = false; $name = 'الأدمن';
    if ($role === 'admin') {
        $hash = adminPinHash($pdo);
        if ($hash === null) jsonOut(['error' => 'لسه ما اتعيّنش رقم الأدمن، اعمل الإعداد أول مرة', 'needs_setup' => true], 409);
        $ok = password_verify($pin, $hash);
    } else {
        $table = $role === 'shop' ? 'shops' : 'couriers';
        $st = $pdo->prepare("SELECT id,name,pin_hash FROM $table WHERE id=?");
        $st->execute([$id]); $row = $st->fetch();
        if ($row && password_verify($pin, $row['pin_hash'])) { $ok = true; $name = $row['name']; }
    }
    if (!$ok) {
        $pdo->prepare('INSERT INTO login_attempts (attempt_key) VALUES (?)')->execute([$key]);
        jsonOut(['error' => 'الرقم السري غلط'], 401);
    }
    $pdo->prepare('DELETE FROM login_attempts WHERE attempt_key=?')->execute([$key]);
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['user'] = ['role' => $role, 'id' => $role === 'admin' ? 0 : $id, 'name' => $name];
    if ($role === 'courier') {
        $pdo->prepare('UPDATE couriers SET is_online=1, last_seen=? WHERE id=?')->execute([date('Y-m-d H:i:s'), $id]);
    }
    jsonOut(['user' => $_SESSION['user'], 'csrf' => $_SESSION['csrf']]);
}

case 'logout': {
    $u = user();
    if ($u && $u['role'] === 'courier') $pdo->prepare('UPDATE couriers SET is_online=0 WHERE id=?')->execute([$u['id']]);
    $_SESSION = []; session_destroy();
    jsonOut(['ok' => true]);
}

case 'create_shop': case 'create_courier': {
    requireRole(['admin']); $b = body(); checkCsrf($b);
    $name = str($b['name'] ?? '', 160); $phone = str($b['phone'] ?? '', 32); $pin = str($b['pin'] ?? '', 32);
    if ($name === '' || strlen($pin) < 4) jsonOut(['error' => 'الاسم والرقم السري (4 أرقام على الأقل) مطلوبين'], 422);
    if ($action === 'create_shop') {
        $pdo->prepare('INSERT INTO shops (name,phone,address,zone,rating,lat,lng,pin_hash) VALUES (?,?,?,?,?,?,?,?)')
            ->execute([$name, $phone, str($b['address'] ?? ''), str($b['zone'] ?? 'المنصورة', 80), max(0, min(5, num($b['rating'] ?? 0))), coord($b['lat'] ?? null), coord($b['lng'] ?? null), password_hash($pin, PASSWORD_DEFAULT)]);
    } else {
        $pdo->prepare('INSERT INTO couriers (name,phone,vehicle,zone,rating,lat,lng,pin_hash) VALUES (?,?,?,?,?,?,?,?)')
            ->execute([$name, $phone, str($b['vehicle'] ?? 'موتوسيكل', 80), str($b['zone'] ?? 'المنصورة', 80), max(0, min(5, num($b['rating'] ?? 0))), coord($b['lat'] ?? null), coord($b['lng'] ?? null), password_hash($pin, PASSWORD_DEFAULT)]);
    }
    jsonOut(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}

case 'set_pin': {
    requireRole(['admin']); $b = body(); checkCsrf($b);
    $table = ($b['kind'] ?? '') === 'shop' ? 'shops' : 'couriers';
    $pin = str($b['pin'] ?? '', 32);
    if (strlen($pin) < 4) jsonOut(['error' => 'الرقم السري قصير'], 422);
    $pdo->prepare("UPDATE $table SET pin_hash=? WHERE id=?")->execute([password_hash($pin, PASSWORD_DEFAULT), (int)$b['id']]);
    jsonOut(['ok' => true]);
}

case 'update_person': {
    requireRole(['admin']); $b = body(); checkCsrf($b);
    $kind = ($b['kind'] ?? '') === 'shop' ? 'shop' : 'courier';
    $table = $kind === 'shop' ? 'shops' : 'couriers';
    $name = str($b['name'] ?? '', 160);
    if ($name === '') jsonOut(['error' => 'الاسم مطلوب'], 422);
    $rating = max(0, min(5, num($b['rating'] ?? 0)));
    $zone = str($b['zone'] ?? 'المنصورة', 80);
    if ($kind === 'shop') {
        $pdo->prepare("UPDATE shops SET name=?,phone=?,address=?,zone=?,rating=? WHERE id=?")
            ->execute([$name, str($b['phone'] ?? '', 32), str($b['address'] ?? ''), $zone, $rating, (int)$b['id']]);
    } else {
        $pdo->prepare("UPDATE couriers SET name=?,phone=?,vehicle=?,zone=?,rating=? WHERE id=?")
            ->execute([$name, str($b['phone'] ?? '', 32), str($b['vehicle'] ?? 'موتوسيكل', 80), $zone, $rating, (int)$b['id']]);
    }
    $pin = str($b['pin'] ?? '', 32);
    if ($pin !== '') {
        if (strlen($pin) < 4) jsonOut(['error' => 'الرقم السري قصير'], 422);
        $pdo->prepare("UPDATE $table SET pin_hash=? WHERE id=?")->execute([password_hash($pin, PASSWORD_DEFAULT), (int)$b['id']]);
    }
    jsonOut(['ok' => true]);
}

case 'people': { // للأدمن والمحل: قائمة المناديب بحالتهم وموقعهم
    $u = requireRole(['admin','shop','courier']);
    $couriers = $pdo->query('SELECT id,name,phone,vehicle,zone,rating,is_online,lat,lng,last_seen,is_demo FROM couriers ORDER BY is_online DESC,name')->fetchAll();
    $shops = $pdo->query('SELECT id,name,phone,address,zone,rating,lat,lng,is_demo FROM shops ORDER BY name')->fetchAll();
    foreach ($couriers as &$c) { $c['id'] = (int)$c['id']; $c['is_online'] = (int)$c['is_online']; }
    jsonOut(['couriers' => $couriers, 'shops' => $shops]);
}

case 'orders': {
    $u = requireRole(['admin','shop','courier']);
    $sql = 'SELECT o.*, s.name shop_name, c.name courier_name FROM orders o
            JOIN shops s ON s.id=o.shop_id LEFT JOIN couriers c ON c.id=o.courier_id';
    $params = [];
    if ($u['role'] === 'shop') { $sql .= ' WHERE o.shop_id=?'; $params[] = $u['id']; }
    if ($u['role'] === 'courier') { $sql .= ' WHERE o.courier_id=?'; $params[] = $u['id']; }
    $sql .= ' ORDER BY o.id DESC LIMIT 200';
    $st = $pdo->prepare($sql); $st->execute($params);
    $orders = array_map(fn($o) => cleanOrder($o, $u), $st->fetchAll());
    $ev = $pdo->query('SELECT * FROM events ORDER BY id DESC LIMIT 30')->fetchAll();
    jsonOut(['orders' => $orders, 'events' => $ev]);
}

case 'create_order': {
    $u = requireRole(['shop']); $b = body(); checkCsrf($b);
    $cust = str($b['customer_name'] ?? '', 160); $phone = str($b['customer_phone'] ?? '', 32);
    $addr = str($b['customer_address'] ?? '', 255);
    if ($cust === '' || $phone === '' || $addr === '') jsonOut(['error' => 'اسم العميل ورقمه والعنوان مطلوبين'], 422);
    $st = $pdo->prepare('SELECT * FROM shops WHERE id=?'); $st->execute([$u['id']]); $shop = $st->fetch();
    $code = 'DLV-' . (1000 + (int)$pdo->query('SELECT COUNT(*) c FROM orders')->fetch()['c'] + 1) . '-' . random_int(10, 99);
    $pickup = (string)random_int(100, 999); // كود استلام المحل أرقام بس زي 444
    $fee = num($b['delivery_fee'] ?? 0);
    if ($fee <= 0 && $shop && $shop['lat'] !== null && coord($b['drop_lat'] ?? null) !== null) {
        $fee = round(20 + haversine((float)$shop['lat'], (float)$shop['lng'], coord($b['drop_lat']), coord($b['drop_lng'])) * 6);
    }
    $pdo->prepare('INSERT INTO orders (code,shop_id,customer_name,customer_phone,customer_address,details,cod_amount,delivery_fee,status,pickup_code,confirm_code,pickup_lat,pickup_lng,drop_lat,drop_lng) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$code, $u['id'], $cust, $phone, $addr, str($b['details'] ?? '', 1000), num($b['cod_amount'] ?? 0), $fee, 'new', $pickup, $pickup,
                   $shop['lat'] ?? null, $shop['lng'] ?? null, coord($b['drop_lat'] ?? null), coord($b['drop_lng'] ?? null)]);
    $oid = (int)$pdo->lastInsertId();
    logEvent($pdo, $oid, 'new_order', 'طلب جديد ' . $code . ' من ' . ($shop['name'] ?? ''));
    jsonOut(['ok' => true, 'id' => $oid, 'code' => $code, 'pickup_code' => $pickup, 'delivery_fee' => $fee]);
}

case 'order_action': {
    $u = requireRole(['admin','courier']); $b = body(); checkCsrf($b);
    $oid = (int)($b['id'] ?? 0); $act = str($b['act'] ?? '', 24);
    $st = $pdo->prepare('SELECT * FROM orders WHERE id=?'); $st->execute([$oid]); $o = $st->fetch();
    if (!$o) jsonOut(['error' => 'الطلب مش موجود'], 404);
    $upd = function (string $status, ?int $courierId = null) use ($pdo, $oid, $o) {
        if ($courierId !== null) $pdo->prepare('UPDATE orders SET status=?, courier_id=? WHERE id=?')->execute([$status, $courierId, $oid]);
        else $pdo->prepare('UPDATE orders SET status=? WHERE id=?')->execute([$status, $oid]);
        logEvent($pdo, $oid, $status, 'الطلب ' . $o['code'] . ': ' . $status);
    };
    if ($u['role'] === 'admin') {
        if ($act === 'accept') $upd('accepted');
        elseif ($act === 'reject') $upd('rejected');
        elseif ($act === 'assign' || $act === 'auto_assign') {
            $cid = (int)($b['courier_id'] ?? 0);
            if ($act === 'auto_assign') {
                $rows = $pdo->query('SELECT * FROM couriers WHERE is_online=1 AND lat IS NOT NULL')->fetchAll();
                $best = null; $bestD = 1e18;
                foreach ($rows as $c) {
                    $d = haversine((float)$c['lat'], (float)$c['lng'], $o['pickup_lat'] === null ? null : (float)$o['pickup_lat'], $o['pickup_lng'] === null ? null : (float)$o['pickup_lng']);
                    if ($d < $bestD) { $bestD = $d; $best = $c; }
                }
                if (!$best) jsonOut(['error' => 'مفيش مندوب متاح بموقع معروف'], 422);
                $cid = (int)$best['id'];
            }
            if ($cid <= 0) jsonOut(['error' => 'اختار مندوب'], 422);
            $upd('assigned', $cid);
            jsonOut(['ok' => true, 'courier_id' => $cid]);
        } else jsonOut(['error' => 'إجراء غير معروف'], 422);
    } else { // courier
        if ((int)$o['courier_id'] !== $u['id']) jsonOut(['error' => 'الطلب مش بتاعك'], 403);
        if ($act === 'picked') {
            $digits = preg_replace('/\D/', '', str($b['pickup_code'] ?? '', 8));
            $given = $digits !== '' ? str_pad(substr($digits, -3), 3, '0', STR_PAD_LEFT) : '';
            $expected = preg_replace('/\D/', '', (string)($o['pickup_code'] ?? ''));
            if ($expected === '' && !empty($o['confirm_code']))
                $expected = str_pad(substr(preg_replace('/\D/', '', (string)$o['confirm_code']), -3), 3, '0', STR_PAD_LEFT);
            if ($given === '' || !hash_equals($expected, $given))
                jsonOut(['error' => 'كود استلام المحل غلط'], 422);
            $upd('picked');
        }
        elseif ($act === 'delivered') $upd('delivered'); // التسليم للعميل من غير كود
        else jsonOut(['error' => 'إجراء غير معروف'], 422);
    }
    jsonOut(['ok' => true]);
}

case 'location': {
    $u = requireRole(['courier']); $b = body(); checkCsrf($b);
    $lat = coord($b['lat'] ?? null); $lng = coord($b['lng'] ?? null);
    if ($lat === null || $lng === null || abs($lat) > 90 || abs($lng) > 180) jsonOut(['error' => 'موقع غير صحيح'], 422);
    $pdo->prepare('UPDATE couriers SET lat=?, lng=?, is_online=1, last_seen=? WHERE id=?')
        ->execute([$lat, $lng, date('Y-m-d H:i:s'), $u['id']]);
    jsonOut(['ok' => true]);
}

case 'online': {
    $u = requireRole(['courier']); $b = body(); checkCsrf($b);
    $pdo->prepare('UPDATE couriers SET is_online=?, last_seen=? WHERE id=?')
        ->execute([!empty($b['online']) ? 1 : 0, date('Y-m-d H:i:s'), $u['id']]);
    jsonOut(['ok' => true]);
}

case 'stats': {
    requireRole(['admin']);
    $today = date('Y-m-d');
    $q = function (string $sql, array $p = []) use ($pdo) { $s = $pdo->prepare($sql); $s->execute($p); return $s->fetch(); };
    $settle = $pdo->query("SELECT c.id, c.name, COUNT(o.id) orders_count,
        COALESCE(SUM(CASE WHEN o.settled=0 THEN o.cod_amount ELSE 0 END),0) cash_due,
        COALESCE(SUM(o.delivery_fee),0) fees
        FROM couriers c LEFT JOIN orders o ON o.courier_id=c.id AND o.status='delivered'
        GROUP BY c.id, c.name ORDER BY cash_due DESC")->fetchAll();
    jsonOut([
        'today_orders' => (int)$q('SELECT COUNT(*) c FROM orders WHERE date(created_at)=?', [$today])['c'],
        'new_orders' => (int)$q("SELECT COUNT(*) c FROM orders WHERE status='new'")['c'],
        'active_orders' => (int)$q("SELECT COUNT(*) c FROM orders WHERE status IN ('accepted','assigned','picked')")['c'],
        'delivered' => (int)$q("SELECT COUNT(*) c FROM orders WHERE status='delivered'")['c'],
        'online_couriers' => (int)$q('SELECT COUNT(*) c FROM couriers WHERE is_online=1')['c'],
        'fees_total' => (float)$q("SELECT COALESCE(SUM(delivery_fee),0) c FROM orders WHERE status='delivered'")['c'],
        'settlement' => $settle,
    ]);
}

case 'settle': {
    requireRole(['admin']); $b = body(); checkCsrf($b);
    $pdo->prepare("UPDATE orders SET settled=1 WHERE courier_id=? AND status='delivered' AND settled=0")
        ->execute([(int)($b['courier_id'] ?? 0)]);
    jsonOut(['ok' => true]);
}

case 'simulate': { // حركة ناعمة للمناديب التجريبيين بين مناطق الدقهلية (وضع التجربة بس)
    requireRole(['admin']); $b = body(); checkCsrf($b);
    if (empty($config['demo_mode']) && empty($config['seed_demo'])) jsonOut(['error' => 'المحاكاة في وضع التجربة بس'], 403);
    $points = [[31.0409,31.3785],[31.058,31.360],[30.94,31.29],[31.22,31.35]];
    $rows = $pdo->query('SELECT id,lat,lng FROM couriers WHERE is_demo=1 AND lat IS NOT NULL')->fetchAll();
    $upd = $pdo->prepare('UPDATE couriers SET lat=?, lng=?, is_online=1, last_seen=? WHERE id=?');
    foreach ($rows as $i => $c) {
        [$tLat,$tLng] = $points[($i + (int)(time()/20)) % count($points)];
        $lat = (float)$c['lat'] + ($tLat-(float)$c['lat'])*0.08;
        $lng = (float)$c['lng'] + ($tLng-(float)$c['lng'])*0.08;
        $upd->execute([$lat, $lng, date('Y-m-d H:i:s'), $c['id']]);
    }
    jsonOut(['ok' => true]);
}

case 'report_csv': {
    requireRole(['admin']);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="al-nesr-orders.csv"');
    echo "\xEF\xBB\xBF"; // BOM عشان Excel يقرأ العربي
    $out = fopen('php://output', 'w');
    fputcsv($out, ['الكود','المحل','المندوب','العميل','الهاتف','العنوان','التحصيل','رسوم التوصيل','الحالة','اتسوى','التاريخ']);
    $rows = $pdo->query('SELECT o.*, s.name shop_name, c.name courier_name FROM orders o JOIN shops s ON s.id=o.shop_id LEFT JOIN couriers c ON c.id=o.courier_id ORDER BY o.id DESC')->fetchAll();
    foreach ($rows as $o) fputcsv($out, [$o['code'],$o['shop_name'],$o['courier_name'] ?? '',$o['customer_name'],$o['customer_phone'],$o['customer_address'],$o['cod_amount'],$o['delivery_fee'],$o['status'],$o['settled'],$o['created_at']]);
    fclose($out);
    exit;
}

default:
    jsonOut(['error' => 'إجراء غير معروف'], 404);
}
} catch (Throwable $e) {
    error_log('al-nesr api: ' . $e->getMessage());
    jsonOut(['error' => 'حصل خطأ في الخادم'], 500);
}
