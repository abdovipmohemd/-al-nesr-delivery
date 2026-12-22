<?php
// انسخ الملف ده باسم config.php وحط بيانات قاعدة البيانات من لوحة تحكم الاستضافة.
// ما تشاركش config.php ولا كلمة سر قاعدة البيانات في شات أو على GitHub.
return [
    // 'mysql' للإنتاج على الاستضافة، 'sqlite' للتجربة المحلية من غير MySQL
    'db_driver' => 'mysql',
    // على InfinityFree: القيم دي من Control Panel → MySQL Databases
    // db_host بيكون شكله sqlXXX.infinityfree.com (مش localhost)
    'db_host'   => 'sqlXXX.infinityfree.com',
    'db_name'   => 'if0_XXXXXXXX_al_nesr',
    'db_user'   => 'if0_XXXXXXXX',
    'db_pass'   => 'حط-كلمة-سر-قاعدة-البيانات-هنا',
    'db_path'   => __DIR__ . '/data/al-nesr.sqlite', // لو sqlite بس

    // مفيش رقم أدمن افتراضي: أول مرة تفتح الموقع هتختار رقم الأدمن بنفسك
    // وبيتخزن مشفرًا (password_hash) في جدول settings.
    // وضع التجربة: true بيزرع محل ومندوب تجريبيين أول مرة بس. للإنتاج خليه false.
    'demo_mode' => false,
    // اسم الشركة
    'company'   => 'النسر للتوصيل',
];
