<?php
// Docker-only fixture. The public package never includes this file.
return [
    'dsn' => 'mysql:host=db;dbname=blackboard_demo;charset=utf8mb4',
    'user' => 'demo', 'password' => 'local-only',
    'origin' => getenv('BOARD_ORIGIN'),
    'owner_hash' => hash('sha256', 'chalk'),
    'demo' => true,
];
