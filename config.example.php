<?php
// انسخ الملف ده باسم config.php وغيّر القيم قبل التشغيل الفعلي.
// على الاستضافة المشتركة: اعمل قاعدة MySQL من لوحة التحكم وحط بياناتها هنا.
return [
    // 'mysql' للإنتاج على الاستضافة، 'sqlite' للتجربة المحلية من غير MySQL
    'db_driver' => 'mysql',
    'db_host'   => 'localhost',
    'db_name'   => 'al_nesr_delivery',
    'db_user'   => 'root',
    'db_pass'   => '',
    'db_path'   => __DIR__ . '/data/al-nesr.sqlite', // لو sqlite بس

    // الرقم السري للأدمن — غيّره فورًا
    'admin_pin' => '1234',
    // بيانات تجريبية عند أول تشغيل
    'seed_demo' => true,
    // اسم الشركة
    'company'   => 'النسر للتوصيل',
];
