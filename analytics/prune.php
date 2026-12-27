<?php
// Run only from the private directory, never in public_html.
if (PHP_SAPI !== 'cli') exit(1);
$config = require (defined('DEMO_CONFIG') ? DEMO_CONFIG : __DIR__.'/blackboard-private.php');
$db = new PDO($config['dsn'], $config['user'], $config['password']);
foreach (['visitors', 'owner_access', 'intake_limits'] as $table) {
    $db->prepare("DELETE FROM $table WHERE expires <= ?")->execute([time()]);
}
